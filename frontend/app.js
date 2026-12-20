const CITY_COORDS = {
  delhi: [28.6139, 77.2090, "New Delhi"],
  noida: [28.5355, 77.3910, "Noida"],
  gurugram: [28.4595, 77.0266, "Gurugram"],
  chandigarh: [30.7333, 76.7794, "Chandigarh"],
  ambala: [30.3782, 76.7767, "Ambala"],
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
  elderly: {
    label: { en: "Elderly / walking", hi: "बुज़ुर्ग / पैदल" },
    offset: 12,
    tip: {
      high: {
        en: "Avoid early morning walks in low visibility and cold damp air. Wait for warmer daylight.",
        hi: "कम दृश्यता और ठंडी नम हवा में सुबह की सैर टालें। धूप निकलने का इंतज़ार करें।",
      },
      warn: {
        en: "Stay on well-lit footpaths, wear reflective clothing, and carry warm layers.",
        hi: "रोशन फुटपाथ का उपयोग करें, हल्के चमकीले कपड़े पहनें और गर्म परत रखें।",
      },
      low: {
        en: "Comfortable conditions for a calm morning walk.",
        hi: "सुबह की शांत सैर के लिए मौसम अनुकूल है।",
      },
    },
  },
  sensitive: {
    label: { en: "Pollution-sensitive", hi: "प्रदूषण-संवेदनशील" },
    offset: 14,
    tip: {
      high: {
        en: "Skip outdoor exercise today. Keep windows closed and wear an N95 mask outdoors.",
        hi: "आज बाहरी व्यायाम टालें। खिड़कियां बंद रखें और बाहर निकलते समय N95 मास्क पहनें।",
      },
      warn: {
        en: "Postpone outdoor activity until midday when PM2.5 usually dips.",
        hi: "दोपहर तक बाहरी गतिविधि टालें जब PM2.5 सामान्यतः कम होता है।",
      },
      low: {
        en: "Air quality is relatively manageable for short trips.",
        hi: "छोटी यात्राओं के लिए हवा अपेक्षाकृत ठीक है।",
      },
    },
  },
};

const REPORT_LABELS = {
  dense: { en: "Dense fog reported", hi: "घना कोहरा", delta: 8 },
  mist: { en: "Light mist reported", hi: "हल्की धुंध", delta: 3 },
  hazard: { en: "Hazardous road reported", hi: "ख़तरनाक सड़क", delta: 10 },
  clear: { en: "Clear road reported", hi: "साफ़ सड़क", delta: -4 },
};

let currentBriefing = null;
let currentRoute = null;
let cachedReports = [];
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

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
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

async function resolveCityCoords(cityQuery) {
  const key = cityQuery.trim().toLowerCase();
  if (CITY_COORDS[key]) {
    const [lat, lon, city] = CITY_COORDS[key];
    return { lat, lon, city };
  }
  const geoRes = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityQuery)}&count=1&language=en`);
  const geo = await geoRes.json();
  if (!geo.results?.length) throw new Error(`City not found: ${cityQuery}. Try Delhi, Lucknow, or Chandigarh.`);
  return { lat: geo.results[0].latitude, lon: geo.results[0].longitude, city: geo.results[0].name };
}

async function fetchPointConditions(lat, lon) {
  const [wRes, aRes] = await Promise.all([
    fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,visibility,wind_speed_10m&hourly=temperature_2m,relative_humidity_2m,visibility&forecast_days=1&timezone=Asia%2FKolkata`),
    fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=pm2_5,us_aqi&hourly=pm2_5&forecast_days=1&timezone=Asia%2FKolkata`),
  ]);
  return { weather: await wRes.json(), aq: await aRes.json() };
}

async function fetchDirectBriefing(cityQuery) {
  const { lat, lon, city } = await resolveCityCoords(cityQuery);
  const { weather, aq } = await fetchPointConditions(lat, lon);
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

function getCommunityDelta(cityName) {
  const key = (cityName || "").toLowerCase();
  const cityReports = cachedReports.filter((r) => (r.city || "").toLowerCase() === key).slice(0, 3);
  if (!cityReports.length) return { delta: 0, count: 0 };
  const raw = cityReports.reduce((sum, r) => sum + (REPORT_LABELS[r.type]?.delta || 0), 0);
  return { delta: Math.max(-6, Math.min(12, Math.round(raw / cityReports.length))), count: cityReports.length };
}

function updateDecisionBanner() {
  if (!currentBriefing) return;
  const c = currentBriefing.current;
  const bw = currentBriefing.best_window;
  const profile = PROFILE_CONFIG[selectedProfile];
  const comm = getCommunityDelta(currentBriefing.city);
  const blendedRisk = Math.max(0, Math.min(100, c.risk_score + comm.delta));
  const adjustedScore = Math.min(100, blendedRisk + profile.offset);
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
  $("risk-score").textContent = `${blendedRisk}/100`;

  const noteEl = $("community-adjust-note");
  if (comm.count > 0 && comm.delta !== 0) {
    const sign = comm.delta > 0 ? `+${comm.delta}` : `${comm.delta}`;
    noteEl.textContent = selectedLang === "hi"
      ? `पूर्वानुमान ${c.risk_score} ${sign} समुदाय रिपोर्ट = ${blendedRisk}/100`
      : `Forecast ${c.risk_score} ${sign} from ${comm.count} local report${comm.count === 1 ? "" : "s"} = ${blendedRisk}/100`;
    noteEl.classList.remove("hidden");
  } else {
    noteEl.classList.add("hidden");
  }
}

function buildLocalAdvisor() {
  const c = currentBriefing.current;
  const bw = currentBriefing.best_window;
  const dur = currentRoute ? currentRoute.estimated_duration_min + currentRoute.fog_delay_min : 35;
  const prof = PROFILE_CONFIG[selectedProfile].label[selectedLang];
  if (selectedLang === "hi") {
    return `${currentBriefing.city} में आपकी ~${dur} मिनट की ${prof} यात्रा के लिए ${bw.time} IST सबसे संतुलित समय है। अभी दृश्यता ${c.visibility_m} मीटर, PM2.5 ${c.pm25} µg/m³ और तापमान ${c.temp_c}°C है (जोखिम ${c.risk_score}/100); इस खिड़की तक रुकने से देरी और प्रदूषण जोखिम कम होगा।`;
  }
  return `For your ~${dur}-minute ${prof} commute in ${currentBriefing.city}, ${bw.time} IST offers the safest balance. Current visibility is ${c.visibility_m} m with PM2.5 at ${c.pm25} µg/m³ and ${c.temp_c}°C air (risk ${c.risk_score}/100); waiting for the lower-risk window cuts both exposure and fog delay.`;
}

async function loadAdvisor() {
  if (!currentBriefing) return;
  const c = currentBriefing.current;
  const duration_min = currentRoute ? currentRoute.estimated_duration_min + currentRoute.fog_delay_min : 35;
  $("advisor-factors").textContent = `Visibility ${c.visibility_m} m · PM2.5 ${c.pm25} µg/m³ · ${c.temp_c}°C · ~${duration_min} min`;
  const base = getApiBase();
  if (base) {
    try {
      const r = await fetch(`${base}/api/advisor`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          city: currentBriefing.city,
          best_time: currentBriefing.best_window.time,
          risk_score: c.risk_score,
          visibility_m: c.visibility_m,
          pm25: c.pm25,
          temp_c: c.temp_c,
          duration_min,
          profile: PROFILE_CONFIG[selectedProfile].label.en,
          lang: selectedLang,
        }),
      });
      const data = await r.json();
      if (data && data.explanation) {
        $("advisor-text").textContent = data.explanation;
        $("advisor-engine").textContent = data.engine.startsWith("amazon-bedrock")
          ? "Amazon Bedrock"
          : "Bilingual advisor (Bedrock-ready fallback)";
        return;
      }
    } catch {
      // Fallback below
    }
  }
  $("advisor-text").textContent = buildLocalAdvisor();
  $("advisor-engine").textContent = "Bilingual advisor (Bedrock-ready fallback)";
}

function renderRoute(route) {
  currentRoute = route;
  $("route-meta").textContent = `${route.distance_km} km · ~${route.estimated_duration_min} min (+${route.fog_delay_min} min fog buffer)`;
  const worst = route.worst_segment;
  $("route-status").textContent = `Most hazardous stretch: ${worst.label} (risk ${worst.risk_score}/100, ${worst.fog_band}, visibility ${worst.visibility_m} m).`;

  const wrap = $("route-segments");
  wrap.innerHTML = "";
  wrap.classList.remove("hidden");
  for (const seg of route.segments) {
    const isWorst = seg.label === worst.label && worst.risk_score >= 35;
    const card = document.createElement("div");
    card.className = `segment-card ${isWorst ? "worst" : ""}`.trim();

    const head = document.createElement("div");
    head.className = "segment-head";
    const title = document.createElement("span");
    title.className = "segment-title";
    title.textContent = seg.label;
    const pill = document.createElement("span");
    pill.className = `pill ${riskClass(seg.risk_score)}`.trim();
    pill.textContent = seg.fog_band;
    head.append(title, pill);

    const score = document.createElement("div");
    score.className = "segment-score";
    score.textContent = `${seg.risk_score}/100`;

    const meta = document.createElement("div");
    meta.className = "meta";
    meta.textContent = `Vis ${seg.visibility_m} m · PM2.5 ${seg.pm25} µg/m³ · ${seg.temp_c}°C`;

    card.append(head, score, meta);
    wrap.appendChild(card);
  }
  loadAdvisor();
}

async function loadRoute(origin, destination) {
  $("route-status").textContent = `Checking fog along ${origin} → ${destination}…`;
  try {
    const base = getApiBase();
    if (base) {
      try {
        const r = await fetch(`${base}/api/route?origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(destination)}`);
        const j = await r.json();
        if (j && Array.isArray(j.segments) && j.worst_segment) {
          renderRoute(j);
          return;
        }
      } catch {
        // Fallback below
      }
    }
    const o = await resolveCityCoords(origin);
    const d = await resolveCityCoords(destination);
    const midLat = (o.lat + d.lat) / 2;
    const midLon = (o.lon + d.lon) / 2;
    const distance_km = Number(haversineKm(o.lat, o.lon, d.lat, d.lon).toFixed(1));
    const estimated_duration_min = Math.max(12, Math.round((distance_km / 38) * 60));

    const pts = [
      { label: o.city, lat: o.lat, lon: o.lon },
      { label: `${o.city}–${d.city} midpoint`, lat: midLat, lon: midLon },
      { label: d.city, lat: d.lat, lon: d.lon },
    ];
    const results = await Promise.all(pts.map((p) => fetchPointConditions(p.lat, p.lon)));
    const segments = pts.map((p, i) => {
      const cw = results[i].weather.current || {};
      const ca = results[i].aq.current || {};
      const vis_m = Number(cw.visibility ?? 10000);
      const hum = Number(cw.relative_humidity_2m ?? 0);
      const temp_c = Number(cw.temperature_2m ?? 0);
      const pm25 = Number(ca.pm2_5 ?? 0);
      const cls = classifyFog(vis_m, hum, temp_c, pm25);
      return {
        label: p.label,
        visibility_m: Math.round(vis_m),
        temp_c: Number(temp_c.toFixed(1)),
        pm25: Number(pm25.toFixed(1)),
        risk_score: cls.risk_score,
        fog_band: cls.fog_band,
      };
    });
    const worst_segment = segments.reduce((a, b) => (b.risk_score > a.risk_score ? b : a), segments[0]);
    const fog_delay_min = worst_segment.risk_score >= 65 ? 20 : worst_segment.risk_score >= 35 ? 10 : 0;
    renderRoute({ origin: o.city, destination: d.city, distance_km, estimated_duration_min, fog_delay_min, worst_segment, segments });
  } catch (err) {
    $("route-status").textContent = `Unable to check route. ${err.message}`;
  }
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

  loadReports();
  updateDecisionBanner();
  loadAdvisor();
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
        // Fallback below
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
    const contactText = a.contact ? ` · Notify ${a.contact}` : "";
    body.textContent = `Trigger risk ≥ ${a.threshold_risk} · ${a.note}${contactText}`;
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
      // Fallback below
    }
  }
  renderAlerts(JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"));
}

function getLocalReports() {
  return JSON.parse(localStorage.getItem(REPORTS_KEY) || "[]");
}

function renderReports(items) {
  cachedReports = items;
  const activeCity = (currentBriefing?.city || $("city-input").value || "New Delhi").toLowerCase();
  const reports = items.filter((r) => (r.city || "").toLowerCase() === activeCity);
  $("report-count").textContent = reports.length === 1 ? "1 report today" : `${reports.length} reports today`;

  const list = $("reports-list");
  list.innerHTML = "";
  for (const r of reports.slice(0, 5)) {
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
  updateDecisionBanner();
}

async function loadReports() {
  const city = currentBriefing?.city || $("city-input").value || "New Delhi";
  const base = getApiBase();
  if (base) {
    try {
      const r = await fetch(`${base}/api/reports?city=${encodeURIComponent(city)}`);
      const d = await r.json();
      if (Array.isArray(d.reports)) {
        const merged = [...d.reports, ...getLocalReports().filter((x) => !x.alert_id)].slice(0, 30);
        renderReports(merged);
        return;
      }
    } catch {
      // Fallback below
    }
  }
  renderReports(getLocalReports());
}

document.querySelectorAll(".report-btn").forEach((btn) => {
  btn.addEventListener("click", async () => {
    const city = currentBriefing?.city || $("city-input").value.trim() || "New Delhi";
    const time = new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
    const entry = { city, type: btn.dataset.report, time };
    const base = getApiBase();
    let synced = false;
    if (base) {
      try {
        const r = await fetch(`${base}/api/reports`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(entry),
        });
        const d = await r.json();
        if (d && d.report) synced = true;
      } catch {
        // Fallback below
      }
    }
    const items = [entry, ...getLocalReports()].slice(0, 25);
    localStorage.setItem(REPORTS_KEY, JSON.stringify(items));
    $("report-msg").textContent = synced
      ? `Thanks — report for ${city} saved and blended into live risk.`
      : `Thanks — report for ${city} logged on this device and blended into live risk.`;
    loadReports();
  });
});

/* Snowfall particle canvas */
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
if (snowEnabled) snowRaf = requestAnimationFrame(tickSnow);

$("snow-toggle").addEventListener("click", () => {
  snowEnabled = !snowEnabled;
  syncSnowButton();
  if (snowEnabled && !snowRaf) snowRaf = requestAnimationFrame(tickSnow);
});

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
    if (sleighRaf) { cancelAnimationFrame(sleighRaf); sleighRaf = null; }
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

$("route-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const origin = $("route-origin").value.trim() || "Delhi";
  const dest = $("route-dest").value.trim() || "Noida";
  loadRoute(origin, dest);
});

document.querySelectorAll(".route-presets button").forEach((btn) => {
  btn.addEventListener("click", () => {
    $("route-origin").value = btn.dataset.origin;
    $("route-dest").value = btn.dataset.dest;
    loadRoute(btn.dataset.origin, btn.dataset.dest);
  });
});

document.querySelectorAll(".profile-chips button").forEach((btn) => {
  btn.addEventListener("click", () => {
    selectedProfile = btn.dataset.profile;
    document.querySelectorAll(".profile-chips button").forEach((b) => {
      b.setAttribute("aria-pressed", String(b === btn));
    });
    updateDecisionBanner();
    loadAdvisor();
  });
});

document.querySelectorAll(".lang-toggle button").forEach((btn) => {
  btn.addEventListener("click", () => {
    selectedLang = btn.dataset.lang;
    document.querySelectorAll(".lang-toggle button").forEach((b) => {
      b.setAttribute("aria-pressed", String(b === btn));
    });
    updateDecisionBanner();
    renderReports(cachedReports);
    loadAdvisor();
  });
});

$("refresh-advisor").addEventListener("click", () => loadAdvisor());

$("copy-briefing").addEventListener("click", async () => {
  if (!currentBriefing) return;
  const c = currentBriefing.current;
  const headline = $("decision-headline").textContent;
  const text = `FogSafe Morning Briefing — ${currentBriefing.city}\nDecision: ${headline}\nRisk: ${c.risk_score}/100 (${c.fog_band})\nVisibility: ${c.visibility_m} m | Temp: ${c.temp_c}°C | PM2.5: ${c.pm25} µg/m³ (${c.air_band})\nBest departure window: ${currentBriefing.best_window.time} IST\nAdvisor: ${$("advisor-text").textContent}`;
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
    contact: $("alert-contact").value.trim(),
    note: $("alert-note").value.trim(),
  };
  const base = getApiBase();
  if (base) {
    try {
      const r = await fetch(`${base}/api/alerts`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const d = await r.json();
      if (d && d.alert) {
        $("alert-msg").textContent = d.alert.sns_notified
          ? "Alert saved to AWS Lambda and confirmation sent via SNS."
          : "Alert saved to AWS Lambda and synced.";
        loadAlerts();
        return;
      }
    } catch {
      // Fallback below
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
loadRoute("Delhi", "Noida");
