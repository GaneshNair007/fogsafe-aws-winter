"""FogSafe — AWS Lambda handler for winter fog, visibility, and air-quality commute planning.

Uses free, keyless Open-Meteo Weather & Air Quality APIs.
Supports Amazon DynamoDB (when ALERTS_TABLE is set) with an in-memory fallback for local runs.
Deploy directly via AWS SAM (`template.yaml`) or paste into AWS Lambda Console (Python 3.12).
"""

from __future__ import annotations

import json
import os
import urllib.parse
import urllib.request
import uuid
from datetime import datetime, timezone
from typing import Any

CITY_COORDS: dict[str, tuple[float, float, str]] = {
    "delhi": (28.6139, 77.2090, "New Delhi"),
    "noida": (28.5355, 77.3910, "Noida"),
    "gurugram": (28.4595, 77.0266, "Gurugram"),
    "chandigarh": (30.7333, 76.7794, "Chandigarh"),
    "lucknow": (26.8467, 80.9462, "Lucknow"),
    "jaipur": (26.9124, 75.7873, "Jaipur"),
    "amritsar": (31.6340, 74.8723, "Amritsar"),
    "bengaluru": (12.9716, 77.5946, "Bengaluru"),
    "mumbai": (19.0760, 72.8777, "Mumbai"),
    "kolkata": (22.5726, 88.3639, "Kolkata"),
    "pune": (18.5204, 73.8567, "Pune"),
}

_LOCAL_ALERTS: list[dict[str, Any]] = []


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


def classify_fog_risk(visibility_m: float, humidity_pct: float, temp_c: float, pm25: float) -> dict[str, Any]:
    """Compute a deterministic fog & commute safety score (0-100, higher = more risk)."""
    risk = 0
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
        band = "CLEAR"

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
        "air_band": air_band,
        "advice": advice,
    }


def find_best_window(hourly: list[dict[str, Any]]) -> dict[str, Any]:
    """Pick the lowest-risk departure hour from the next 12 forecast hours."""
    if not hourly:
        return {"time": "N/A", "risk_score": 0, "visibility_m": 0, "pm25": 0}
    best = min(hourly, key=lambda h: (h["risk_score"], -h["visibility_m"]))
    return best


def get_briefing(city_query: str) -> dict[str, Any]:
    key = (city_query or "delhi").strip().lower()
    if key in CITY_COORDS:
        lat, lon, display_name = CITY_COORDS[key]
    else:
        geo_url = (
            "https://geocoding-api.open-meteo.com/v1/search?"
            + urllib.parse.urlencode({"name": city_query.strip(), "count": 1, "language": "en"})
        )
        geo = _fetch_json(geo_url)
        results = geo.get("results") or []
        if not results:
            raise ValueError(f"City not found: {city_query}")
        lat = float(results[0]["latitude"])
        lon = float(results[0]["longitude"])
        display_name = str(results[0]["name"])

    weather_url = (
        "https://api.open-meteo.com/v1/forecast?"
        + urllib.parse.urlencode(
            {
                "latitude": lat,
                "longitude": lon,
                "current": "temperature_2m,relative_humidity_2m,visibility,wind_speed_10m",
                "hourly": "temperature_2m,relative_humidity_2m,visibility",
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

    weather = _fetch_json(weather_url)
    aq = _fetch_json(aq_url)
    cur_w = weather.get("current") or {}
    cur_aq = aq.get("current") or {}

    temp_c = float(cur_w.get("temperature_2m") or 0.0)
    humidity = float(cur_w.get("relative_humidity_2m") or 0.0)
    visibility_m = float(cur_w.get("visibility") or 10000.0)
    wind_kmh = float(cur_w.get("wind_speed_10m") or 0.0)
    pm25 = float(cur_aq.get("pm2_5") or 0.0)
    aqi = int(cur_aq.get("us_aqi") or 0)

    current_risk = classify_fog_risk(visibility_m, humidity, temp_c, pm25)

    times = (weather.get("hourly") or {}).get("time") or []
    temps = (weather.get("hourly") or {}).get("temperature_2m") or []
    hums = (weather.get("hourly") or {}).get("relative_humidity_2m") or []
    vis_list = (weather.get("hourly") or {}).get("visibility") or []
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
        p_m = float(pm_list[idx]) if idx < len(pm_list) and pm_list[idx] is not None else pm25
        cls = classify_fog_risk(v_m, h_p, t_c, p_m)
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


def _save_alert(payload: dict[str, Any]) -> dict[str, Any]:
    item = {
        "alert_id": str(uuid.uuid4())[:8],
        "city": str(payload.get("city") or "New Delhi")[:60],
        "leave_time": str(payload.get("leave_time") or "08:00")[:16],
        "threshold_risk": max(10, min(100, int(payload.get("threshold_risk") or 50))),
        "note": str(payload.get("note") or "Morning commute fog check")[:120],
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    table_name = os.getenv("ALERTS_TABLE", "").strip()
    if table_name:
        import boto3  # Imported lazily so local runs work without boto3

        dynamodb = boto3.resource("dynamodb")
        dynamodb.Table(table_name).put_item(Item=item)
        item["storage"] = f"dynamodb:{table_name}"
    else:
        _LOCAL_ALERTS.insert(0, item)
        del _LOCAL_ALERTS[20:]
        item["storage"] = "local-memory"
    return item


def _list_alerts() -> list[dict[str, Any]]:
    table_name = os.getenv("ALERTS_TABLE", "").strip()
    if table_name:
        import boto3

        dynamodb = boto3.resource("dynamodb")
        resp = dynamodb.Table(table_name).scan(Limit=20)
        return sorted(resp.get("Items", []), key=lambda x: x.get("created_at", ""), reverse=True)
    return list(_LOCAL_ALERTS)


def lambda_handler(event: dict[str, Any], _context: Any = None) -> dict[str, Any]:
    """AWS Lambda HTTP API v2 / Function URL entrypoint."""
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
            return _response(200, get_briefing(city))

        if path.endswith("/api/alerts") and method == "POST":
            body_raw = event.get("body") or "{}"
            payload = json.loads(body_raw) if isinstance(body_raw, str) else body_raw
            return _response(201, {"alert": _save_alert(payload)})

        if path.endswith("/api/alerts") and method == "GET":
            return _response(200, {"alerts": _list_alerts()})

        return _response(404, {"error": f"Route not found: {method} {path}"})
    except ValueError as exc:
        return _response(400, {"error": str(exc)})
    except Exception as exc:  # pragma: no cover - defensive runtime guard
        return _response(500, {"error": f"Internal error: {type(exc).__name__}"})
