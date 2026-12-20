const CITY_COORDS = {
  delhi: [28.6139, 77.2090, "New Delhi"],
  noida: [28.5355, 77.3910, "Noida"],
  gurugram: [28.4595, 77.0266, "Gurugram"],
  chandigarh: [30.7333, 76.7794, "Chandigarh"],
  lucknow: [26.8467, 80.9462, "Lucknow"],
  jaipur: [26.9124, 75.7873, "Jaipur"],
  shimla: [31.1048, 77.1734, "Shimla"],
  amritsar: [31.6340, 74.8723, "Amritsar"],
  bengaluru: [12.9716, 77.5946, "Bengaluru"],
  mumbai: [19.0760, 72.8777, "Mumbai"],
  kolkata: [22.5726, 88.3639, "Kolkata"],
  pune: [18.5204, 73.8567, "Pune"],
};

let currentBriefing = null;
const STORAGE_KEY = "fogsafe_alerts_v1";
const API_KEY = "fogsafe_api_base";
const DEFAULT_API_BASE = "https://yofshdh5fupacoqw24yqtirlge0vvctn.lambda-url.ap-south-1.on.aws";

const $ = (id) => document.getElementById(id);

function getApiBase() {
  return (localStorage.getItem(API_KEY) || DEFAULT_API_BASE).replace(/\/+$/, "");
}

function riskClass(score) {
  if (score >= 65) return "danger";
  if (score >= 35) return "warn";
  return "";
}

function classifyFog(visM, humPct, tempC, pm25) {
  let risk = 0;
  let fog_band = "CLEAR";
  if (visM < 200) { risk += 55; fog_band = "DENSE FOG"; }
  else if (visM < 500) { risk += 40; fog_band = "THICK FOG"; }
  else if (visM < 1000) { risk += 25; fog_band = "MODERATE FOG"; }
  else if (visM < 2500) { risk += 12; fog_band = "LIGHT MIST"; }

  if (humPct >= 90) risk += 18;
  else if (humPct >= 80) risk += 10;

  if (tempC <= 8) risk += 12;
  else if (tempC <= 13) risk += 6;

  let air_band = "GOOD";
  if (pm25 >= 150) { risk += 20; air_band = "VERY POOR"; }
  else if (pm25 >= 90) { risk += 13; air_band = "POOR"; }
  else if (pm25 >= 50) { risk += 6; air_band = "MODERATE"; }

  const risk_score = Math.min(100, risk);
  const advice = risk_score >= 65
    ? "Delay non-essential travel. Use metro/rail, keep low-beam fog lights on, and wear an N95 mask."
    : risk_score >= 35
      ? "Leave 20 minutes early. Avoid highway high-speeds and limit outdoor morning exercise."
      : "Good winter commute window. Normal visibility and manageable air quality.";
  return { risk_score, fog_band, air_band, advice };
}

async function fetchDirectBriefing(cityQuery) {
  const key = cityQuery.trim().toLowerCase();
  let lat, lon, city;
  if (CITY_COORDS[key]) {
    [lat, lon, city] = CITY_COORDS[key];
  } else {
    const geoRes = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityQuery)}&count=1&language=en`);
    const geo = await geoRes.json();
    if (!geo.results?.length) throw new Error(`City not found: ${cityQuery}`);
    lat = geo.results[0].latitude;
    lon = geo.results[0].longitude;
    city = geo.results[0].name;
  }

  const [wRes, aRes] = await Promise.all([
    fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,visibility,wind_speed_10m&hourly=temperature_2m,relative_humidity_2m,visibility&forecast_days=1&timezone=Asia%2FKolkata`),
    fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=pm2_5,us_aqi&hourly=pm2_5&forecast_days=1&timezone=Asia%2FKolkata`),
  ]);
  const weather = await wRes.json();
  const aq = await aRes.json();
  const cw = weather.current || {};
  const ca = aq.current || {};

  const temp_c = Number(cw.temperature_2m ?? 0);
  const humidity_pct = Number(cw.relative_humidity_2m ?? 0);
  const visibility_m = Number(cw.visibility ?? 10000);
  const wind_kmh = Number(cw.wind_speed_10m ?? 0);
  const pm25 = Number(ca.pm_2_5 ?? ca.pm2_5 ?? 0);
  const us_aqi = Math.round(Number(ca.us_aqi ?? 0));
  const curCls = classifyFog(visibility_m, humidity_pct, temp_c, pm25);

  const times = weather.hourly?.time || [];
  const hourly = times.slice(0, 12).map((t, idx) => {
    const tc = Number(weather.hourly.temperature_2m?.[idx] ?? temp_c);
    const hp = Number(weather.hourly.relative_humidity_2m?.[idx] ?? humidity_pct);
    const vm = Number(weather.hourly.visibility?.[idx] ?? visibility_m);
    const pm = Number(aq.hourly?.pm2_5?.[idx] ?? pm25);
    const cls = classifyFog(vm, hp, tc, pm);
    return { time: t.slice(-5), temp_c: Number(tc.toFixed(1)), humidity_pct: Math.round(hp), visibility_m: Math.round(vm), pm25: Number(pm.toFixed(1)), risk_score: cls.risk_score, fog_band: cls.fog_band };
  });

  const best_window = hourly.reduce((a, b) => (b.risk_score < a.risk_score || (b.risk_score === a.risk_score && b.visibility_m > a.visibility_m) ? b : a), hourly[0] || { time: "N/A", risk_score: 0, visibility_m: 0, pm25: 0 });
  return {
    city,
    aws_backend: "Direct Open-Meteo (AWS Lambda ap-south-1 fallback)",
    current: { temp_c: Number(temp_c.toFixed(1)), humidity_pct: Math.round(humidity_pct), visibility_m: Math.round(visibility_m), wind_kmh: Number(wind_kmh.toFixed(1)), pm25: Number(pm25.toFixed(1)), us_aqi, ...curCls },
    best_window,
    hourly,
  };
}

function renderBriefing(data) {
  currentBriefing = data;
  $("dashboard").classList.remove("hidden");
  document.querySelectorAll(".reveal").forEach((el) => el.classList.add("visible"));
  const c = data.current;
  $("status-bar").textContent = `Live winter briefing · ${data.city}`;
  $("risk-score").textContent = `${c.risk_score}/100`;
  const pill = $("fog-band");
  pill.textContent = c.fog_band;
  pill.className = `pill ${riskClass(c.risk_score)}`;
  $("advice").textContent = c.advice;
  $("visibility").textContent = c.visibility_m >= 1000 ? `${(c.visibility_m / 1000).toFixed(1)} km` : `${c.visibility_m} m`;
  $("humidity").textContent = `Humidity ${c.humidity_pct}%`;
  $("temp").textContent = `${c.temp_c}°C`;
  $("wind").textContent = `Wind ${c.wind_kmh} km/h`;
  $("pm25").textContent = `${c.pm25} µg/m³`;
  $("air-band").textContent = `${c.air_band} · US AQI ${c.us_aqi}`;
  $("backend-badge").textContent = data.aws_backend || "AWS Lambda";

  $("best-time").textContent = `${data.best_window.time} IST`;
  $("best-detail").textContent = `Lowest risk ${data.best_window.risk_score}/100 · Visibility ${data.best_window.visibility_m} m · PM2.5 ${data.best_window.pm25} µg/m³`;

  const tl = $("timeline");
  tl.innerHTML = "";
  for (const h of data.hourly) {
    const col = document.createElement("div");
    col.className = "bar-col";
    const pct = Math.max(10, h.risk_score);
    col.innerHTML = `<div>${h.risk_score}</div><div class="bar-wrap"><div class="bar ${riskClass(h.risk_score)}" style="height:${pct}%"></div></div><div class="bar-time">${h.time}</div>`;
    tl.appendChild(col);
  }
}

async function loadBriefing(city) {
  $("status-bar").textContent = `Fetching live winter visibility & PM2.5 for ${city}…`;
  try {
    const base = getApiBase();
    let data = null;
    if (base) {
      try {
        const res = await fetch(`${base}/api/briefing?city=${encodeURIComponent(city)}`);
        const json = await res.json();
        if (json && json.current && Array.isArray(json.hourly)) {
          data = json;
        }
      } catch {
        // Fallback below if Lambda endpoint is stubbed/unreachable
      }
    }
    if (!data) data = await fetchDirectBriefing(city);
    if (data.error) throw new Error(data.error);
    renderBriefing(data);
  } catch (err) {
    $("status-bar").textContent = `Could not load briefing: ${err.message}`;
  }
}

function renderAlerts(alerts) {
  const list = $("alerts-list");
  list.innerHTML = "";
  if (!alerts.length) {
    list.innerHTML = `<li class="meta">No alerts saved yet.</li>`;
    return;
  }
  for (const a of alerts) {
    const li = document.createElement("li");
    li.className = "alert-item";
    const title = document.createElement("strong");
    title.textContent = `${a.city} · ${a.leave_time} IST`;
    const body = document.createElement("div");
    body.className = "meta";
    body.textContent = `Trigger risk ≥ ${a.threshold_risk} · ${a.note}`;
    li.append(title, body);
    list.appendChild(li);
  }
}

async function loadAlerts() {
  const base = getApiBase();
  if (base) {
    try {
      const resp = await fetch(`${base}/api/alerts`);
      const data = await resp.json();
      if (Array.isArray(data.alerts)) {
        renderAlerts(data.alerts);
        return;
      }
    } catch {
      // Fallback to local alerts
    }
  }
  renderAlerts(JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"));
}

/* Snowfall particle canvas */
let snowEnabled = true;
const canvas = $("snow-canvas");
const ctx = canvas.getContext("2d");
let flakes = [];

function resizeSnow() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  flakes = Array.from({ length: 85 }, () => ({
    x: Math.random() * canvas.width,
    y: Math.random() * canvas.height,
    r: 1 + Math.random() * 2.8,
    speed: 0.4 + Math.random() * 1.1,
    drift: Math.random() * Math.PI * 2,
    alpha: 0.25 + Math.random() * 0.55,
  }));
}

function tickSnow() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (snowEnabled) {
    for (const f of flakes) {
      f.y += f.speed;
      f.drift += 0.012;
      f.x += Math.sin(f.drift) * 0.45;
      if (f.y > canvas.height) { f.y = -6; f.x = Math.random() * canvas.width; }
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(247, 241, 227, ${f.alpha})`;
      ctx.fill();
    }
  }
  requestAnimationFrame(tickSnow);
}

resizeSnow();
window.addEventListener("resize", resizeSnow);
requestAnimationFrame(tickSnow);

$("snow-toggle").addEventListener("click", () => {
  snowEnabled = !snowEnabled;
  $("snow-toggle").textContent = snowEnabled ? "❄ Snow on" : "❄ Snow off";
});

/* Scroll-linked Santa sleigh flight + gentle idle glide */
const sleigh = $("santa-sleigh");
let autoT = 0;
function updateSleigh() {
  const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const scrollPct = Math.min(1, window.scrollY / maxScroll);
  autoT += 0.0022;
  const travel = ((scrollPct * 0.65 + (autoT % 1) * 0.35) % 1) * (window.innerWidth + 240);
  const bob = Math.sin(autoT * 14) * 7;
  sleigh.style.transform = `translate3d(${travel}px, ${bob}px, 0)`;
  requestAnimationFrame(updateSleigh);
}
requestAnimationFrame(updateSleigh);

/* Scroll reveal observer */
const io = new IntersectionObserver((entries) => {
  entries.forEach((e) => {
    if (e.isIntersecting) e.target.classList.add("visible");
  });
}, { threshold: 0.08 });
document.querySelectorAll(".reveal").forEach((el) => io.observe(el));

$("city-form").addEventListener("submit", (e) => {
  e.preventDefault();
  loadBriefing($("city-input").value.trim() || "Delhi");
});

document.querySelectorAll(".quick-cities button").forEach((btn) => {
  btn.addEventListener("click", () => {
    $("city-input").value = btn.dataset.city;
    loadBriefing(btn.dataset.city);
  });
});

$("copy-briefing").addEventListener("click", async () => {
  if (!currentBriefing) return;
  const c = currentBriefing.current;
  const text = `FogSafe Morning Briefing — ${currentBriefing.city}\nRisk: ${c.risk_score}/100 (${c.fog_band})\nVisibility: ${c.visibility_m} m | Temp: ${c.temp_c}°C | PM2.5: ${c.pm25} µg/m³ (${c.air_band})\nBest departure window: ${currentBriefing.best_window.time} IST\nAdvice: ${c.advice}`;
  await navigator.clipboard.writeText(text);
  $("copy-briefing").textContent = "Copied!";
  setTimeout(() => { $("copy-briefing").textContent = "Copy WhatsApp Briefing"; }, 1800);
});

$("alert-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const payload = {
    city: currentBriefing?.city || $("city-input").value || "Delhi",
    leave_time: $("alert-time").value,
    threshold_risk: Number($("alert-threshold").value),
    note: $("alert-note").value.trim(),
  };
  const base = getApiBase();
  if (base) {
    try {
      const r = await fetch(`${base}/api/alerts`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const d = await r.json();
      if (d && d.alert) {
        $("alert-msg").textContent = "Saved to AWS Lambda / DynamoDB!";
        loadAlerts();
        return;
      }
    } catch {
      // Fallback to local
    }
  }
  const items = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
  items.unshift(payload);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, 20)));
  $("alert-msg").textContent = "Saved locally (upload fogsafe-lambda.zip to persist on AWS).";
  loadAlerts();
});

$("api-base").value = getApiBase();
$("save-api").addEventListener("click", () => {
  localStorage.setItem(API_KEY, $("api-base").value.trim());
  loadBriefing($("city-input").value.trim() || "Delhi");
  loadAlerts();
});

loadBriefing("Delhi");
loadAlerts();
