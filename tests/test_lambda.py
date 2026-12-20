"""Unit tests for FogSafe AWS Lambda handler and fog risk scoring."""

from __future__ import annotations

import json
import sys
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

import lambda_function as lf  # noqa: E402


def test_dense_fog_risk_classification() -> None:
    res = lf.classify_fog_risk(visibility_m=120, humidity_pct=96, temp_c=5, pm25=180)
    assert res["fog_band"] == "DENSE FOG"
    assert res["air_band"] == "VERY POOR"
    assert res["risk_score"] == 100
    assert "Delay" in res["advice"]


def test_clear_morning_risk_classification() -> None:
    res = lf.classify_fog_risk(visibility_m=8000, humidity_pct=55, temp_c=20, pm25=25)
    assert res["fog_band"] == "CLEAR"
    assert res["air_band"] == "GOOD"
    assert res["risk_score"] == 0


def test_best_window_picks_lowest_risk_hour() -> None:
    hourly = [
        {"time": "06:00", "risk_score": 82, "visibility_m": 200, "pm25": 190},
        {"time": "10:00", "risk_score": 22, "visibility_m": 4000, "pm25": 60},
        {"time": "11:00", "risk_score": 22, "visibility_m": 6000, "pm25": 55},
    ]
    best = lf.find_best_window(hourly)
    assert best["time"] == "11:00"


def test_health_and_options_cors() -> None:
    opt = lf.lambda_handler({"requestContext": {"http": {"method": "OPTIONS"}}, "rawPath": "/api/briefing"})
    assert opt["statusCode"] == 204
    health = lf.lambda_handler({"requestContext": {"http": {"method": "GET"}}, "rawPath": "/health"})
    assert health["statusCode"] == 200
    assert json.loads(health["body"])["status"] == "ok"


def test_local_alerts_roundtrip_with_contact() -> None:
    lf._LOCAL_ALERTS.clear()
    post = lf.lambda_handler(
        {
            "requestContext": {"http": {"method": "POST"}},
            "rawPath": "/api/alerts",
            "body": json.dumps({
                "city": "Delhi",
                "leave_time": "07:30",
                "threshold_risk": 55,
                "contact": "commuter@example.com",
                "note": "Metro preferred",
            }),
        }
    )
    assert post["statusCode"] == 201
    get = lf.lambda_handler({"requestContext": {"http": {"method": "GET"}}, "rawPath": "/api/alerts"})
    alerts = json.loads(get["body"])["alerts"]
    assert len(alerts) == 1
    assert alerts[0]["city"] == "Delhi"
    assert alerts[0]["contact"] == "commuter@example.com"


def test_reports_roundtrip_and_hazard_type() -> None:
    lf._LOCAL_REPORTS.clear()
    post = lf.lambda_handler(
        {
            "requestContext": {"http": {"method": "POST"}},
            "rawPath": "/api/reports",
            "body": json.dumps({"city": "New Delhi", "type": "hazard", "time": "07:45"}),
        }
    )
    assert post["statusCode"] == 201
    get = lf.lambda_handler(
        {
            "requestContext": {"http": {"method": "GET"}},
            "rawPath": "/api/reports",
            "queryStringParameters": {"city": "New Delhi"},
        }
    )
    reports = json.loads(get["body"])["reports"]
    assert len(reports) == 1
    assert reports[0]["type"] == "hazard"


def test_advisor_bilingual_fallback() -> None:
    en_resp = lf.lambda_handler(
        {
            "requestContext": {"http": {"method": "POST"}},
            "rawPath": "/api/advisor",
            "body": json.dumps({
                "city": "New Delhi",
                "best_time": "10:00",
                "risk_score": 68,
                "visibility_m": 250,
                "pm25": 160,
                "temp_c": 7,
                "duration_min": 40,
                "profile": "Two-wheeler",
                "lang": "en",
            }),
        }
    )
    assert en_resp["statusCode"] == 200
    en_body = json.loads(en_resp["body"])
    assert "40-minute" in en_body["explanation"]

    hi_resp = lf.lambda_handler(
        {
            "requestContext": {"http": {"method": "POST"}},
            "rawPath": "/api/advisor",
            "body": json.dumps({
                "city": "New Delhi",
                "best_time": "10:00",
                "risk_score": 68,
                "visibility_m": 250,
                "pm25": 160,
                "temp_c": 7,
                "duration_min": 40,
                "profile": "दोपहिया",
                "lang": "hi",
            }),
        }
    )
    assert hi_resp["statusCode"] == 200
    hi_body = json.loads(hi_resp["body"])
    assert "40 मिनट" in hi_body["explanation"]


def test_briefing_route_with_stubbed_open_meteo() -> None:
    fake_weather = {
        "current": {"temperature_2m": 7.5, "relative_humidity_2m": 92, "visibility": 400, "wind_speed_10m": 4.2},
        "hourly": {
            "time": ["2026-12-21T06:00", "2026-12-21T09:00"],
            "temperature_2m": [6.0, 14.0],
            "relative_humidity_2m": [95, 70],
            "visibility": [180, 4500],
        },
    }
    fake_aq = {
        "current": {"pm2_5": 160, "us_aqi": 210},
        "hourly": {"pm2_5": [180, 75]},
    }
    with patch.object(lf, "_fetch_json", side_effect=[fake_weather, fake_aq]):
        resp = lf.lambda_handler(
            {
                "requestContext": {"http": {"method": "GET"}},
                "rawPath": "/api/briefing",
                "queryStringParameters": {"city": "delhi"},
            }
        )
    assert resp["statusCode"] == 200
    body = json.loads(resp["body"])
    assert body["city"] == "New Delhi"
    assert body["current"]["fog_band"] == "THICK FOG"
    assert body["best_window"]["time"] == "09:00"


def test_route_corridor_with_stubbed_open_meteo() -> None:
    fake_origin_w = {"current": {"temperature_2m": 9, "relative_humidity_2m": 82, "visibility": 900}}
    fake_origin_aq = {"current": {"pm2_5": 110}}
    fake_mid_w = {"current": {"temperature_2m": 7, "relative_humidity_2m": 95, "visibility": 180}}
    fake_mid_aq = {"current": {"pm2_5": 175}}
    fake_dest_w = {"current": {"temperature_2m": 10, "relative_humidity_2m": 78, "visibility": 1200}}
    fake_dest_aq = {"current": {"pm2_5": 95}}
    with patch.object(
        lf,
        "_fetch_json",
        side_effect=[fake_origin_w, fake_origin_aq, fake_mid_w, fake_mid_aq, fake_dest_w, fake_dest_aq],
    ):
        resp = lf.lambda_handler(
            {
                "requestContext": {"http": {"method": "GET"}},
                "rawPath": "/api/route",
                "queryStringParameters": {"origin": "delhi", "destination": "noida"},
            }
        )
    assert resp["statusCode"] == 200
    body = json.loads(resp["body"])
    assert len(body["segments"]) == 3
    assert "midpoint" in body["worst_segment"]["label"]
    assert body["fog_delay_min"] == 20


def test_eventbridge_scheduled_event() -> None:
    resp = lf.lambda_handler({"source": "aws.events"})
    assert resp["statusCode"] == 200
    assert "checked" in resp
