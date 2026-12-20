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

const PROFILE_CONFIG = {
  car: {
    label: { en: "Car / highway", hi: "कार / हाईवे" },
    offset: 0,
    tip: {
      high: {
        en: "Delay non-essential driving. Keep low-beam fog lights on and double following distance.",
        hi: "अनावश्यक ड्राइविंग टालें। लो-बीम फ़ॉग लाइट चालू रखें और वाहनों के बीच दोगुनी दूरी रखें।",
      },
      warn: {
        en: "Leave 20 minutes early and avoid high-speed highway stretches until visibility improves.",
        hi: "20 मिनट पहले निकलें और दृश्यता बेहतर होने तक हाईवे पर तेज़ गति से बचें।",
      },
      low: {
        en: "Safe window for normal road travel across the city.",
        hi: "सामान्य सड़क यात्रा के लिए सुरक्षित समय है।",
      },
    },
  },
  "two-wheeler": {
    label: { en: "Two-wheeler", hi: "दोपहिया" },
    offset: 10,
    tip: {
      high: {
        en: "Avoid riding in dense fog. Switch to metro or bus and wear reflective gear if urgent.",
        hi: "घने कोहरे में दोपहिया न चलाएं। मेट्रो या बस का उपयोग करें और रिफ़्लेक्टिव जैकेट पहनें।",
      },
      warn: {
        en: "Use a clear visor, wear a mask, and ride under 35 km/h with dipped headlight.",
        hi: "साफ़ वाइज़र और मास्क पहनें। डिप्ड हेडलाइट के साथ 35 किमी/घंटा से कम गति रखें।",
      },
      low: {
        en: "Comfortable visibility for two-wheeler commuting.",
        hi: "दोपहिया सफ़र के लिए दृश्यता अच्छी है।",
      },
    },
  },
  school: {
    label: { en: "School bus / family", hi: "स्कूल बस / परिवार" },
    offset: 8,
    tip: {
      high: {
        en: "Expect pickup delays. Keep children indoors until the bus arrives and pack N95 masks.",
        hi: "बस आने में देरी हो सकती है। बस पहुंचने तक बच्चों को घर के अंदर रखें और मास्क साथ दें।",
      },
      warn: {
        en: "Allow 15 extra minutes for pickup and avoid waiting right beside busy road junctions.",
        hi: "पिकअप के लिए 15 मिनट अतिरिक्त रखें और व्यस्त चौराहों के किनारे खड़े न हों।",
      },
      low: {
        en: "Good morning conditions for school runs and family travel.",
        hi: "स्कूल बस और परिवार के सफ़र के लिए स्थिति अनुकूल है।",
      },
    },
  },
  sensitive: {
    label: { en: "Walking / pollution-sensitive", hi: "पैदल / संवेदनशील" },
    offset: 12,
    tip: {
      high: {
        en: "Skip outdoor morning walks today. Close windows and wear an N95 mask if stepping out.",
        hi: "आज सुबह की बाहरी सैर टालें। खिड़कियां बंद रखें और बाहर निकलें तो N95 मास्क पहनें।",
      },
      warn: {
        en: "Postpone outdoor exercise until the cleaner midday window. Stay on well-lit footpaths.",
        hi: "दोपहर के साफ़ समय तक बाहरी व्यायाम टालें और रोशन फुटपाथ का ही उपयोग करें।",
      },
      low: {
        en: "Manageable air and visibility for a short morning walk.",
        hi: "सुबह की हल्की सैर के लिए हवा और दृश्यता ठीक है।",
      },
    },
  },
};

const REPORT_LABELS = {
  dense: { en: "Dense fog reported", hi: "घना कोहरा" },
  mist: { en: "Light mist reported", hi: "हल्की धुंध" },
  clear: { en: "Clear road reported", hi: "साफ़ सड़क" },
};

let currentBriefing = null;
let selectedProfile = "car";
let selectedLang = "en";

const STORAGE_KEY = "fogsafe_alerts_v1";
const REPORTS_KEY = "fogsafe_reports_v1";
const API_KEY = "fogsafe_api_base";
const DEFAULT_API_BASE = "https://yofshdh5fupacoqw24yqtirlge0vvctn.lambda-url.ap-south-1.on.aws";
const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

const $ = (id) => document.getElementById(id);

function getApiBase() {
  return (localStorage.getItem(API_KEY) || DEFAULT_API_BASE).replace(/\/+$/, "");
}

function riskClass(score) {
  if (score >= 65) return "danger";
  if (score >= 35) return "warn";
  return "";
}

function bandShort(score) {
  if (score >= 65) return "High";
  if (score >= 35) return "Med";
  return "Low";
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
    if (!geo.results?.length) throw new Error(`City not found: ${cityQuery}. Try Delhi, Lucknow, or Chandigarh.`);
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
  const pm25 = Number(ca.pm2_5 ?? 0);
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
    aws_backend: "Direct Open-Meteo (AWS Lambda fallback)",
    current: { temp_c: Number(temp_c.toFixed(1)), humidity_pct: Math.round(humidity_pct), visibility_m: Math.round(visibility_m), wind_kmh: Number(wind_kmh.toFixed(1)), pm25: Number(pm25.toFixed(1)), us_aqi, ...curCls },
    best_window,
    hourly,
  };
}

function updateDecisionBanner() {
  if (!currentBriefing) return;
  const c = currentBriefing.current;
  const bw = currentBriefing.best_window;
  const profile = PROFILE_CONFIG[selectedProfile];
  const adjustedScore = Math.min(100, c.risk_score + profile.offset);
  const level = adjustedScore >= 65 ? "high" : adjustedScore >= 35 ? "warn" : "low";

  const card = $("decision-card");
  card.className = `card decision-card ${level === "high" ? "danger" : level === "warn" ? "warn" : ""}`.trim();

  $("decision-kicker").textContent = selectedLang === "hi"
    ? `${profile.label.hi} के लिए निर्णय`
    : `Commute decision · ${profile.label.en}`;

  $("decision-icon").textContent = level === "high" ? "▲" : level === "warn" ? "◆" : "●";

  if (level === "high") {
    $("decision-headline").textContent = selectedLang === "hi"
      ? `${bw.time} IST तक रुकना बेहतर है`
      : `Wait until ${bw.time} IST if possible`;
  } else if (level === "warn") {
    $("decision-headline").textContent = selectedLang === "hi"
      ? `सावधानी के साथ निकलें (${bw.time} IST सबसे साफ़)`
      : `Leave with caution (best: ${bw.time} IST)`;
  } else {
    $("decision-headline").textContent = selectedLang === "hi"
      ? `${currentBriefing.city} में अभी निकलने का अच्छा समय है`
      : `Good to go in ${currentBriefing.city}`;
  }

  $("decision-reason").textContent = profile.tip[level][selectedLang];
}

function renderBriefing(data) {
  currentBriefing = data;
  $("dashboard").classList.remove("hidden");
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
    col.setAttribute("role", "listitem");
    col.setAttribute("aria-label", `${h.time} IST: risk ${h.risk_score} out of 100 (${h.fog_band}), visibility ${h.visibility_m} metres`);
    col.title = `${h.time} IST · Risk ${h.risk_score}/100 · ${h.fog_band} · Vis ${h.visibility_m} m`;

    const scoreEl = document.createElement("div");
    scoreEl.textContent = String(h.risk_score);

    const wrap = document.createElement("div");
    wrap.className = "bar-wrap";
    const bar = document.createElement("div");
    bar.className = `bar ${riskClass(h.risk_score)}`.trim();
    bar.style.height = `${Math.max(10, h.risk_score)}%`;
    wrap.appendChild(bar);

    const timeEl = document.createElement("div");
    timeEl.className = "bar-time";
    timeEl.textContent = h.time;

    const bandEl = document.createElement("div");
    bandEl.className = "bar-band";
    bandEl.textContent = bandShort(h.risk_score);

    col.append(scoreEl, wrap, timeEl, bandEl);
    tl.appendChild(col);
  }

  document.querySelectorAll(".quick-cities button").forEach((btn) => {
    const match = btn.dataset.city.toLowerCase() === data.city.toLowerCase() ||
      (data.city === "New Delhi" && btn.dataset.city === "Delhi");
    btn.setAttribute("aria-pressed", String(match));
  });

  updateDecisionBanner();
  renderReports();
}

async function loadBriefing(city) {
  $("status-bar").textContent = `Fetching live visibility and PM2.5 for ${city}…`;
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
        // Fall back to direct Open-Meteo if Lambda endpoint is unreachable
      }
    }
    if (!data) data = await fetchDirectBriefing(city);
    if (data.error) throw new Error(data.error);
    renderBriefing(data);
  } catch (err) {
    $("status-bar").textContent = `Unable to load briefing. ${err.message}`;
  }
}

function renderAlerts(alerts) {
  const list = $("alerts-list");
  list.innerHTML = "";
  if (!alerts.length) {
    const empty = document.createElement("li");
    empty.className = "meta empty-state";
    empty.textContent = "No commute alerts yet. Set a leave time and risk threshold to plan ahead before dense fog hits.";
    list.appendChild(empty);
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
      // Fall back to device storage
    }
  }
  renderAlerts(JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"));
}

/* Community fog reports (local device persistence) */
function getReports() {
  return JSON.parse(localStorage.getItem(REPORTS_KEY) || "[]");
}

function renderReports() {
  const activeCity = (currentBriefing?.city || $("city-input").value || "New Delhi").toLowerCase();
  const reports = getReports().filter((r) => r.city.toLowerCase() === activeCity);
  $("report-count").textContent = reports.length === 1
    ? "1 local report today"
    : `${reports.length} local reports today`;

  const list = $("reports-list");
  list.innerHTML = "";
  if (!reports.length) {
    return;
  }
  for (const r of reports.slice(0, 4)) {
    const li = document.createElement("li");
    li.className = "alert-item";
    const title = document.createElement("strong");
    title.textContent = REPORT_LABELS[r.type]?.[selectedLang] || r.type;
    const body = document.createElement("div");
    body.className = "meta";
    body.textContent = `${r.city} · ${r.time}`;
    li.append(title, body);
    list.appendChild(li);
  }
}

document.querySelectorAll(".report-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const city = currentBriefing?.city || $("city-input").value.trim() || "New Delhi";
    const time = new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
    const entry = { city, type: btn.dataset.report, time };
    const items = [entry, ...getReports()].slice(0, 20);
    localStorage.setItem(REPORTS_KEY, JSON.stringify(items));
    $("report-msg").textContent = `Thanks — your visibility report for ${city} was logged on this device.`;
    renderReports();
  });
});

/* Snowfall particle canvas (honors prefers-reduced-motion) */
let snowEnabled = !prefersReducedMotion.matches;
let snowRaf = null;
const canvas = $("snow-canvas");
const ctx = canvas.getContext("2d");
let flakes = [];

function resizeSnow() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  flakes = Array.from({ length: 80 }, () => ({
    x: Math.random() * canvas.width,
    y: Math.random() * canvas.height,
    r: 1 + Math.random() * 2.6,
    speed: 0.4 + Math.random() * 1.1,
    drift: Math.random() * Math.PI * 2,
    alpha: 0.25 + Math.random() * 0.55,
  }));
}

function tickSnow() {
  if (!snowEnabled) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    snowRaf = null;
    return;
  }
  ctx.clearRect(0, 0, canvas.width, canvas.height);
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
  snowRaf = requestAnimationFrame(tickSnow);
}

function syncSnowButton() {
  const btn = $("snow-toggle");
  btn.textContent = snowEnabled ? "❄ Snow on" : "❄ Snow off";
  btn.setAttribute("aria-pressed", String(snowEnabled));
}

resizeSnow();
syncSnowButton();
window.addEventListener("resize", resizeSnow);
if (snowEnabled) {
  snowRaf = requestAnimationFrame(tickSnow);
}

$("snow-toggle").addEventListener("click", () => {
  snowEnabled = !snowEnabled;
  syncSnowButton();
  if (snowEnabled && !snowRaf) {
    snowRaf = requestAnimationFrame(tickSnow);
  }
});

/* Scroll-linked Santa sleigh flight (only when motion is allowed) */
const sleigh = $("santa-sleigh");
let autoT = 0;
let sleighRaf = null;
function updateSleigh() {
  if (prefersReducedMotion.matches) {
    sleigh.style.transform = "translate3d(45vw, 0, 0)";
    sleighRaf = null;
    return;
  }
  const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const scrollPct = Math.min(1, window.scrollY / maxScroll);
  autoT += 0.002;
  const travel = ((scrollPct * 0.65 + (autoT % 1) * 0.35) % 1) * (window.innerWidth + 240);
  const bob = Math.sin(autoT * 14) * 6;
  sleigh.style.transform = `translate3d(${travel}px, ${bob}px, 0)`;
  sleighRaf = requestAnimationFrame(updateSleigh);
}
updateSleigh();

prefersReducedMotion.addEventListener("change", (event) => {
  if (event.matches) {
    snowEnabled = false;
    syncSnowButton();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (sleighRaf) {
      cancelAnimationFrame(sleighRaf);
      sleighRaf = null;
    }
    sleigh.style.transform = "translate3d(45vw, 0, 0)";
  } else if (!sleighRaf) {
    updateSleigh();
  }
});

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

document.querySelectorAll(".profile-chips button").forEach((btn) => {
  btn.addEventListener("click", () => {
    selectedProfile = btn.dataset.profile;
    document.querySelectorAll(".profile-chips button").forEach((b) => {
      b.setAttribute("aria-pressed", String(b === btn));
    });
    updateDecisionBanner();
  });
});

document.querySelectorAll(".lang-toggle button").forEach((btn) => {
  btn.addEventListener("click", () => {
    selectedLang = btn.dataset.lang;
    document.querySelectorAll(".lang-toggle button").forEach((b) => {
      b.setAttribute("aria-pressed", String(b === btn));
    });
    updateDecisionBanner();
    renderReports();
  });
});

$("copy-briefing").addEventListener("click", async () => {
  if (!currentBriefing) return;
  const c = currentBriefing.current;
  const headline = $("decision-headline").textContent;
  const text = `FogSafe Morning Briefing — ${currentBriefing.city}\nDecision: ${headline}\nRisk: ${c.risk_score}/100 (${c.fog_band})\nVisibility: ${c.visibility_m} m | Temp: ${c.temp_c}°C | PM2.5: ${c.pm25} µg/m³ (${c.air_band})\nBest departure window: ${currentBriefing.best_window.time} IST\nAdvice: ${$("decision-reason").textContent}`;
  try {
    await navigator.clipboard.writeText(text);
    $("copy-briefing").textContent = "Copied briefing";
    $("copy-status").textContent = "WhatsApp briefing copied to clipboard.";
  } catch {
    $("copy-briefing").textContent = "Copy unavailable";
    $("copy-status").textContent = "Clipboard access was blocked by the browser.";
  }
  setTimeout(() => { $("copy-briefing").textContent = "Copy WhatsApp briefing"; }, 2000);
});

$("alert-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const payload = {
    city: currentBriefing?.city || $("city-input").value.trim() || "Delhi",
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
        $("alert-msg").textContent = "Alert saved to AWS Lambda and synced.";
        loadAlerts();
        return;
      }
    } catch {
      // Fall back to device storage
    }
  }
  const items = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
  items.unshift(payload);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, 20)));
  $("alert-msg").textContent = "Alert saved on this device. Cloud sync is unavailable right now.";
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
