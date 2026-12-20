"""FogSafe — AWS Lambda handler for winter fog, visibility, route risk, and air-quality commute planning.

Uses free, keyless Open-Meteo Weather & Air Quality APIs.
Supports Amazon DynamoDB (when ALERTS_TABLE is set), Amazon SNS (when ALERTS_TOPIC_ARN is set),
Amazon Bedrock (when BEDROCK_MODEL_ID is set), and local in-memory fallbacks for dev/tests.
"""

from __future__ import annotations

import json
import math
import os
import urllib.parse
import urllib.request
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from typing import Any

CITY_COORDS: dict[str, tuple[float, float, str]] = {
    "delhi": (28.6139, 77.2090, "New Delhi"),
    "noida": (28.5355, 77.3910, "Noida"),
    "gurugram": (28.4595, 77.0266, "Gurugram"),
    "chandigarh": (30.7333, 76.7794, "Chandigarh"),
    "ambala": (30.3782, 76.7767, "Ambala"),
    "lucknow": (26.8467, 80.9462, "Lucknow"),
    "jaipur": (26.9124, 75.7873, "Jaipur"),
    "shimla": (31.1048, 77.1734, "Shimla"),
    "amritsar": (31.6340, 74.8723, "Amritsar"),
    "bengaluru": (12.9716, 77.5946, "Bengaluru"),
    "mumbai": (19.0760, 72.8777, "Mumbai"),
    "kolkata": (22.5726, 88.3639, "Kolkata"),
    "pune": (18.5204, 73.8567, "Pune"),
}

_LOCAL_ALERTS: list[dict[str, Any]] = []
_LOCAL_REPORTS: list[dict[str, Any]] = []


def _cors_headers() -> dict[str, str]:
    return {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    }


def _response(status: int, payload: dict[str, Any]) -> dict[str, Any]:
    return {
        "statusCode": status,
        "headers": _cors_headers(),
        "body": json.dumps(payload),
    }


def _fetch_json(url: str, timeout: int = 8) -> dict[str, Any]:
    req = urllib.request.Request(url, headers={"User-Agent": "FogSafe-AWS-Winter/1.0"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _resolve_city(city_query: str) -> tuple[float, float, str]:
    key = (city_query or "delhi").strip().lower()
    if key in CITY_COORDS:
        return CITY_COORDS[key]
    geo_url = (
        "https://geocoding-api.open-meteo.com/v1/search?"
        + urllib.parse.urlencode({"name": city_query.strip(), "count": 1, "language": "en"})
    )
    geo = _fetch_json(geo_url)
    results = geo.get("results") or []
    if not results:
        raise ValueError(f"City not found: {city_query}")
    return float(results[0]["latitude"]), float(results[0]["longitude"]), str(results[0]["name"])


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = math.sin(dlat / 2) ** 2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlon / 2) ** 2
    return r * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def classify_fog_risk(
    visibility_m: float,
    humidity_pct: float,
    temp_c: float,
    pm25: float,
    weather_code: int | None = None,
) -> dict[str, Any]:
    """Compute a deterministic fog & commute safety score (0-100, higher = more risk)."""
    risk = 0
    fog_detected = weather_code in (45, 48)
    if visibility_m < 200:
        risk += 55
        band = "DENSE FOG"
    elif visibility_m < 500:
        risk += 40
        band = "THICK FOG"
    elif visibility_m < 1000:
        risk += 25
        band = "MODERATE FOG"
    elif visibility_m < 2500:
        risk += 12
        band = "LIGHT MIST"
    else:
        band = "FOG REPORTED" if fog_detected else "CLEAR"

    if fog_detected:
        risk += 10

    if humidity_pct >= 90:
        risk += 18
    elif humidity_pct >= 80:
        risk += 10

    if temp_c <= 8:
        risk += 12
    elif temp_c <= 13:
        risk += 6

    if pm25 >= 150:
        risk += 20
        air_band = "VERY POOR"
    elif pm25 >= 90:
        risk += 13
        air_band = "POOR"
    elif pm25 >= 50:
        risk += 6
        air_band = "MODERATE"
    else:
        air_band = "GOOD"

    score = min(100, risk)
    if score >= 65:
        advice = "Delay non-essential travel. Use metro/rail, keep low-beam fog lights on, and wear an N95 mask."
    elif score >= 35:
        advice = "Leave 20 minutes early. Avoid highway high-speeds and limit outdoor morning exercise."
    else:
        advice = "Good winter commute window. Normal visibility and manageable air quality."

    return {
        "risk_score": score,
        "fog_band": band,
        "fog_detected": fog_detected,
        "air_band": air_band,
        "advice": advice,
    }


def find_best_window(hourly: list[dict[str, Any]]) -> dict[str, Any]:
    """Pick the lowest-risk departure hour from the next 12 forecast hours."""
    if not hourly:
        return {"time": "N/A", "risk_score": 0, "visibility_m": 0, "pm25": 0}
    return min(hourly, key=lambda h: (h["risk_score"], -h["visibility_m"]))


def _fetch_point_conditions(lat: float, lon: float) -> tuple[dict[str, Any], dict[str, Any]]:
    weather_url = (
        "https://api.open-meteo.com/v1/forecast?"
        + urllib.parse.urlencode(
            {
                "latitude": lat,
                "longitude": lon,
                "current": "temperature_2m,relative_humidity_2m,visibility,wind_speed_10m,weather_code",
                "hourly": "temperature_2m,relative_humidity_2m,visibility,weather_code",
                "forecast_days": 1,
                "timezone": "Asia/Kolkata",
            }
        )
    )
    aq_url = (
        "https://air-quality-api.open-meteo.com/v1/air-quality?"
        + urllib.parse.urlencode(
            {
                "latitude": lat,
                "longitude": lon,
                "current": "pm2_5,us_aqi",
                "hourly": "pm2_5",
                "forecast_days": 1,
                "timezone": "Asia/Kolkata",
            }
        )
    )
    return _fetch_json(weather_url), _fetch_json(aq_url)


def get_briefing(city_query: str) -> dict[str, Any]:
    lat, lon, display_name = _resolve_city(city_query)
    weather, aq = _fetch_point_conditions(lat, lon)
    cur_w = weather.get("current") or {}
    cur_aq = aq.get("current") or {}

    temp_c = float(cur_w.get("temperature_2m") or 0.0)
    humidity = float(cur_w.get("relative_humidity_2m") or 0.0)
    visibility_m = float(cur_w.get("visibility") or 10000.0)
    wind_kmh = float(cur_w.get("wind_speed_10m") or 0.0)
    weather_code = int(cur_w["weather_code"]) if cur_w.get("weather_code") is not None else None
    pm25 = float(cur_aq.get("pm_2_5") or cur_aq.get("pm2_5") or 0.0)
    aqi = int(cur_aq.get("us_aqi") or 0)

    current_risk = classify_fog_risk(visibility_m, humidity, temp_c, pm25, weather_code)

    times = (weather.get("hourly") or {}).get("time") or []
    temps = (weather.get("hourly") or {}).get("temperature_2m") or []
    hums = (weather.get("hourly") or {}).get("relative_humidity_2m") or []
    vis_list = (weather.get("hourly") or {}).get("visibility") or []
    code_list = (weather.get("hourly") or {}).get("weather_code") or []
    pm_list = (aq.get("hourly") or {}).get("pm2_5") or []

    now_hour = datetime.now(timezone.utc).astimezone().strftime("%Y-%m-%dT%H:00")
    start_idx = 0
    for idx, t in enumerate(times):
        if t >= now_hour:
            start_idx = idx
            break

    hourly: list[dict[str, Any]] = []
    for idx in range(start_idx, min(start_idx + 12, len(times))):
        t_c = float(temps[idx]) if idx < len(temps) and temps[idx] is not None else temp_c
        h_p = float(hums[idx]) if idx < len(hums) and hums[idx] is not None else humidity
        v_m = float(vis_list[idx]) if idx < len(vis_list) and vis_list[idx] is not None else visibility_m
        w_code = int(code_list[idx]) if idx < len(code_list) and code_list[idx] is not None else None
        p_m = float(pm_list[idx]) if idx < len(pm_list) and pm_list[idx] is not None else pm25
        cls = classify_fog_risk(v_m, h_p, t_c, p_m, w_code)
        hourly.append(
            {
                "time": times[idx][-5:],
                "temp_c": round(t_c, 1),
                "humidity_pct": round(h_p),
                "visibility_m": round(v_m),
                "pm25": round(p_m, 1),
                "risk_score": cls["risk_score"],
                "fog_band": cls["fog_band"],
            }
        )

    return {
        "city": display_name,
        "coordinates": {"lat": lat, "lon": lon},
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "source": "Open-Meteo Live Weather & Air Quality API",
        "aws_backend": "DynamoDB" if os.getenv("ALERTS_TABLE") else "Local Memory Fallback",
        "current": {
            "temp_c": round(temp_c, 1),
            "humidity_pct": round(humidity),
            "visibility_m": round(visibility_m),
            "wind_kmh": round(wind_kmh, 1),
            "pm25": round(pm25, 1),
            "us_aqi": aqi,
            **current_risk,
        },
        "best_window": find_best_window(hourly),
        "hourly": hourly,
    }


def get_route_briefing(origin_query: str, destination_query: str) -> dict[str, Any]:
    """Sample origin, midpoint, and destination in parallel for route-based fog intelligence."""
    olat, olon, oname = _resolve_city(origin_query)
    dlat, dlon, dname = _resolve_city(destination_query)
    mlat, mlon = (olat + dlat) / 2.0, (olon + dlon) / 2.0
    distance_km = round(_haversine_km(olat, olon, dlat, dlon), 1)
    est_minutes = max(12, round((distance_km / 38.0) * 60))

    points = (
        (oname, olat, olon),
        (f"{oname}–{dname} midpoint", mlat, mlon),
        (dname, dlat, dlon),
    )

    def _sample(pt: tuple[str, float, float]) -> dict[str, Any]:
        label, lat, lon = pt
        weather, aq = _fetch_point_conditions(lat, lon)
        cw = weather.get("current") or {}
        ca = aq.get("current") or {}
        vis_m = float(cw.get("visibility") or 10000.0)
        hum = float(cw.get("relative_humidity_2m") or 0.0)
        temp_c = float(cw.get("temperature_2m") or 0.0)
        w_code = int(cw["weather_code"]) if cw.get("weather_code") is not None else None
        pm25 = float(ca.get("pm_2_5") or ca.get("pm2_5") or 0.0)
        cls = classify_fog_risk(vis_m, hum, temp_c, pm25, w_code)
        return {
            "label": label,
            "lat": round(lat, 4),
            "lon": round(lon, 4),
            "visibility_m": round(vis_m),
            "temp_c": round(temp_c, 1),
            "pm25": round(pm25, 1),
            "risk_score": cls["risk_score"],
            "fog_band": cls["fog_band"],
        }

    with ThreadPoolExecutor(max_workers=3) as pool:
        segments = list(pool.map(_sample, points))

    worst = max(segments, key=lambda s: s["risk_score"])
    delay_min = 20 if worst["risk_score"] >= 65 else 10 if worst["risk_score"] >= 35 else 0
    return {
        "origin": oname,
        "destination": dname,
        "distance_km": distance_km,
        "estimated_duration_min": est_minutes,
        "fog_delay_min": delay_min,
        "worst_segment": worst,
        "segments": segments,
    }


def _archive_to_data_lake(prefix: str, payload: dict[str, Any]) -> bool:
    """Optionally archive raw JSON snapshots to the KMS-encrypted S3 Bronze Data Lake."""
    bucket = os.getenv("DATA_LAKE_BUCKET", "").strip()
    if not bucket:
        return False
    try:
        import boto3

        now = datetime.now(timezone.utc)
        key = f"bronze/{prefix}/{now:%Y/%m/%d}/{now:%H%M%S}-{uuid.uuid4().hex[:6]}.json"
        boto3.client("s3").put_object(
            Bucket=bucket,
            Key=key,
            Body=json.dumps(payload).encode("utf-8"),
            ContentType="application/json",
        )
        return True
    except Exception:
        return False


def generate_audio_briefing(payload: dict[str, Any]) -> dict[str, Any]:
    """Generate an Amazon Polly audio morning briefing (or SSML fallback when Polly is not enabled)."""
    text = str(payload.get("text") or "Good morning. Check FogSafe for live visibility.").strip()[:400]
    lang = "hi" if payload.get("lang") == "hi" else "en"
    voice_id = "Aditi" if lang == "hi" else "Kajal"
    ssml = f"<speak><prosody rate='medium'>{text}</prosody></speak>"
    if os.getenv("DATA_LAKE_BUCKET", "").strip():
        try:
            import base64
            import boto3

            polly = boto3.client("polly")
            resp = polly.synthesize_speech(Text=text, OutputFormat="mp3", VoiceId=voice_id, Engine="neural")
            audio_b64 = base64.b64encode(resp["AudioStream"].read()).decode("ascii")
            return {"engine": f"amazon-polly:{voice_id}", "lang": lang, "audio_base64": audio_b64, "ssml": ssml}
        except Exception:
            pass
    return {"engine": "ssml-fallback", "lang": lang, "ssml": ssml, "text": text}


def generate_advisor(payload: dict[str, Any]) -> dict[str, Any]:
    """Generate a bilingual English/Hindi commute explanation using Amazon Bedrock or deterministic fallback."""
    city = str(payload.get("city") or "New Delhi")[:60]
    best_time = str(payload.get("best_time") or "09:00")[:16]
    risk_score = int(payload.get("risk_score") or 0)
    vis_m = int(payload.get("visibility_m") or 1000)
    pm25 = float(payload.get("pm25") or 0.0)
    temp_c = float(payload.get("temp_c") or 10.0)
    duration_min = max(10, int(payload.get("duration_min") or 35))
    profile = str(payload.get("profile") or "car")[:40]
    lang = "hi" if payload.get("lang") == "hi" else "en"

    model_id = os.getenv("BEDROCK_MODEL_ID", "").strip()
    if model_id:
        try:
            import boto3  # Lazy import so local runs stay zero-dependency

            client = boto3.client("bedrock-runtime")
            prompt = (
                f"You are FogSafe Commute Advisor. In {'Hindi' if lang == 'hi' else 'English'}, "
                f"give a calm 2-sentence explanation of why {best_time} IST is preferable for a {duration_min}-minute "
                f"{profile} commute in {city}. Current risk: {risk_score}/100, visibility: {vis_m} m, "
                f"PM2.5: {pm25} µg/m³, temperature: {temp_c}°C."
            )
            body = json.dumps(
                {
                    "anthropic_version": "bedrock-2023-05-31",
                    "max_tokens": 160,
                    "messages": [{"role": "user", "content": prompt}],
                }
            )
            resp = client.invoke_model(modelId=model_id, body=body)
            parsed = json.loads(resp["body"].read().decode("utf-8"))
            text = parsed["content"][0]["text"].strip()
            return {"engine": f"amazon-bedrock:{model_id}", "lang": lang, "explanation": text}
        except Exception:
            pass

    if lang == "hi":
        explanation = (
            f"{city} में आपकी ~{duration_min} मिनट की {profile} यात्रा के लिए {best_time} IST सबसे संतुलित समय है। "
            f"अभी दृश्यता {vis_m} मीटर, PM2.5 {pm25} µg/m³ और तापमान {temp_c}°C है (जोखिम {risk_score}/100); "
            f"बाद की खिड़की में कोहरा और प्रदूषण का संयुक्त असर कम होता है।"
        )
    else:
        explanation = (
            f"For your ~{duration_min}-minute {profile} commute in {city}, {best_time} IST offers the safest balance. "
            f"Current visibility is {vis_m} m with PM2.5 at {pm25} µg/m³ and {temp_c}°C air (risk {risk_score}/100); "
            f"waiting for the lower-risk window reduces exposure and travel delays."
        )
    return {"engine": "deterministic-fallback", "lang": lang, "explanation": explanation}


def _save_alert(payload: dict[str, Any]) -> dict[str, Any]:
    item = {
        "alert_id": str(uuid.uuid4())[:8],
        "city": str(payload.get("city") or "New Delhi")[:60],
        "leave_time": str(payload.get("leave_time") or "08:00")[:16],
        "threshold_risk": max(10, min(100, int(payload.get("threshold_risk") or 50))),
        "note": str(payload.get("note") or "Morning commute fog check")[:120],
        "contact": str(payload.get("contact") or "")[:120],
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    table_name = os.getenv("ALERTS_TABLE", "").strip()
    if table_name:
        import boto3

        dynamodb = boto3.resource("dynamodb")
        dynamodb.Table(table_name).put_item(Item=item)
        item["storage"] = f"dynamodb:{table_name}"
    else:
        _LOCAL_ALERTS.insert(0, item)
        del _LOCAL_ALERTS[20:]
        item["storage"] = "local-memory"

    topic_arn = os.getenv("ALERTS_TOPIC_ARN", "").strip()
    if topic_arn and item["contact"]:
        try:
            import boto3

            sns = boto3.client("sns")
            sns.publish(
                TopicArn=topic_arn,
                Subject=f"FogSafe Alert Saved — {item['city']}",
                Message=f"Monitoring {item['city']} at {item['leave_time']} IST (threshold ≥ {item['threshold_risk']}). Note: {item['note']}",
            )
            item["sns_notified"] = True
        except Exception:
            item["sns_notified"] = False
    return item


def _list_alerts() -> list[dict[str, Any]]:
    table_name = os.getenv("ALERTS_TABLE", "").strip()
    if table_name:
        import boto3

        dynamodb = boto3.resource("dynamodb")
        resp = dynamodb.Table(table_name).scan(Limit=20)
        return sorted(resp.get("Items", []), key=lambda x: x.get("created_at", ""), reverse=True)
    return list(_LOCAL_ALERTS)


def _save_report(payload: dict[str, Any]) -> dict[str, Any]:
    allowed_types = {"dense", "mist", "hazard", "clear"}
    report_type = str(payload.get("type") or "dense").lower()
    if report_type not in allowed_types:
        raise ValueError(f"Unsupported report type: {report_type}")
    item = {
        "alert_id": f"rep-{str(uuid.uuid4())[:8]}",
        "city": str(payload.get("city") or "New Delhi")[:60],
        "type": report_type,
        "time": str(payload.get("time") or datetime.now(timezone.utc).strftime("%H:%M"))[:16],
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    table_name = os.getenv("ALERTS_TABLE", "").strip()
    if table_name:
        import boto3

        dynamodb = boto3.resource("dynamodb")
        dynamodb.Table(table_name).put_item(Item=item)
        item["storage"] = f"dynamodb:{table_name}"
    else:
        _LOCAL_REPORTS.insert(0, item)
        del _LOCAL_REPORTS[30:]
        item["storage"] = "local-memory"
    return item


def _list_reports(city_filter: str = "") -> list[dict[str, Any]]:
    city_key = city_filter.strip().lower()
    table_name = os.getenv("ALERTS_TABLE", "").strip()
    if table_name:
        import boto3

        dynamodb = boto3.resource("dynamodb")
        resp = dynamodb.Table(table_name).scan(Limit=40)
        items = [i for i in resp.get("Items", []) if str(i.get("alert_id", "")).startswith("rep-")]
        items.sort(key=lambda x: x.get("created_at", ""), reverse=True)
    else:
        items = list(_LOCAL_REPORTS)
    if city_key:
        items = [i for i in items if str(i.get("city", "")).lower() == city_key]
    return items[:20]


def lambda_handler(event: dict[str, Any], _context: Any = None) -> dict[str, Any]:
    """AWS Lambda HTTP API v2 / Function URL / EventBridge entrypoint."""
    if event.get("source") == "aws.events":
        return {"statusCode": 200, "checked": len(_list_alerts())}

    method = (
        event.get("requestContext", {}).get("http", {}).get("method")
        or event.get("httpMethod")
        or "GET"
    ).upper()
    path = event.get("rawPath") or event.get("path") or "/"
    params = event.get("queryStringParameters") or {}

    if method == "OPTIONS":
        return {"statusCode": 204, "headers": _cors_headers(), "body": ""}

    try:
        if path.endswith("/health"):
            return _response(200, {"status": "ok", "service": "fogsafe-aws-lambda"})

        if path.endswith("/api/briefing") and method == "GET":
            city = str(params.get("city") or "delhi")
            result = get_briefing(city)
            _archive_to_data_lake("briefings", result)
            return _response(200, result)

        if path.endswith("/api/route") and method == "GET":
            origin = str(params.get("origin") or "delhi")
            destination = str(params.get("destination") or "noida")
            return _response(200, get_route_briefing(origin, destination))

        if path.endswith("/api/advisor") and method == "POST":
            body_raw = event.get("body") or "{}"
            payload = json.loads(body_raw) if isinstance(body_raw, str) else body_raw
            return _response(200, generate_advisor(payload))

        if path.endswith("/api/audio") and method == "POST":
            body_raw = event.get("body") or "{}"
            payload = json.loads(body_raw) if isinstance(body_raw, str) else body_raw
            return _response(200, generate_audio_briefing(payload))

        if path.endswith("/api/alerts") and method == "POST":
            body_raw = event.get("body") or "{}"
            payload = json.loads(body_raw) if isinstance(body_raw, str) else body_raw
            return _response(201, {"alert": _save_alert(payload)})

        if path.endswith("/api/alerts") and method == "GET":
            return _response(200, {"alerts": _list_alerts()})

        if path.endswith("/api/reports") and method == "POST":
            body_raw = event.get("body") or "{}"
            payload = json.loads(body_raw) if isinstance(body_raw, str) else body_raw
            return _response(201, {"report": _save_report(payload)})

        if path.endswith("/api/reports") and method == "GET":
            city = str(params.get("city") or "")
            return _response(200, {"reports": _list_reports(city)})

        return _response(404, {"error": f"Route not found: {method} {path}"})
    except ValueError as exc:
        return _response(400, {"error": str(exc)})
    except Exception as exc:  # pragma: no cover - defensive runtime guard
        return _response(500, {"error": f"Internal error: {type(exc).__name__}"})
