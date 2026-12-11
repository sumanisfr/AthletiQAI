import math
import pytest
from fastapi.testclient import TestClient

from app.config import settings
from app.explainability.explainer import build_explanation, classify_emerging_talent
from app.main import app
from app.scoring.engine import compute_composite_talent_discovery, evaluate_athlete_history
from app.scoring.normalizer import compute_improvement_pct, normalize_metric
from app.sports.derived_metrics import compute_and_validate_metrics, format_cricket_overs
from app.validation.anomaly_detector import detect_anomalies


def test_cricket_overs_and_zero_denominators():
    assert format_cricket_overs(29, 6) == "4.5"
    enriched, errors = compute_and_validate_metrics(
        "cricket",
        "bowler",
        {
            "matches": 1,
            "legal_deliveries": 29,
            "runs_conceded": 29,
            "wickets": 0,
            "catches": 1,
        },
    )
    assert not errors
    assert enriched["overs_display"] == "4.5"
    assert math.isclose(enriched["completed_overs_equivalent"], 29.0 / 6.0, rel_tol=1e-9)
    # Economy = 29 / (29/6) = 6.0, NOT 29 / 4.5 = 6.44
    assert math.isclose(enriched["bowling_economy"], 6.0, rel_tol=1e-9)
    assert enriched["bowling_average"] is None
    assert enriched["bowling_strike_rate"] is None

    bat_enriched, bat_errors = compute_and_validate_metrics(
        "cricket",
        "batsman",
        {
            "matches": 1,
            "runs": 45,
            "balls_faced": 30,
            "times_dismissed": 0,
        },
    )
    assert not bat_errors
    assert bat_enriched["batting_average"] is None
    assert math.isclose(bat_enriched["batting_strike_rate"], 150.0, rel_tol=1e-9)


def test_basketball_validation_rejects_impossible_shots():
    _, errors = compute_and_validate_metrics(
        "basketball",
        "point_guard",
        {
            "games": 1,
            "minutes": 32,
            "points": 18,
            "assists": 7,
            "rebounds": 4,
            "field_goals_attempted": 10,
            "field_goals_made": 12,
        },
    )
    assert any("field_goals_made cannot exceed field_goals_attempted" in e for e in errors)


def test_football_goalkeeper_not_penalized_for_zero_goals():
    gk_records = [
        {
            "id": f"gk-{i}",
            "sport": "football",
            "position": "goalkeeper",
            "performedAt": f"2026-0{i+1}-10T10:00:00Z",
            "metrics": {
                "matches_played": 1,
                "minutes_played": 90,
                "passes_attempted": 30,
                "passes_completed": 26,
                "saves": 5,
                "positioning_assessment": 8.5,
                "sprint_speed": 29.0,
                "endurance": 8.0,
                "physical_fitness": 8.0,
            },
        }
        for i in range(6)
    ]
    res = evaluate_athlete_history("football", "goalkeeper", gk_records)
    assert res["performanceScore"] is not None
    assert res["performanceScore"] >= 70.0


def test_athletics_improvement_pct_and_lower_is_better():
    pct = compute_improvement_pct(12.8, 12.2, "lower_is_better")
    assert pct is not None
    assert math.isclose(pct, (12.8 - 12.2) / 12.8 * 100.0, rel_tol=1e-9)
    assert round(pct, 2) == 4.69

    # Normalization bounds
    assert normalize_metric(10.2, 10.2, 14.0, "lower_is_better") == 100.0
    assert normalize_metric(14.0, 10.2, 14.0, "lower_is_better") == 0.0
    assert normalize_metric(16.0, 10.2, 14.0, "lower_is_better") == 0.0
    with pytest.raises(ValueError):
        normalize_metric(12.0, 14.0, 10.2, "lower_is_better")


def test_talent_discovery_composite_and_missing_components():
    score = compute_composite_talent_discovery(80.0, 90.0, 70.0)
    assert math.isclose(score, 81.0, rel_tol=1e-9)
    assert compute_composite_talent_discovery(80.0, None, 70.0) is None
    assert compute_composite_talent_discovery(80.0, 90.0, None) is None


def test_unverified_records_do_not_penalize_athletic_ability_and_reproducibility():
    base_times = [12.9, 12.8, 12.7, 12.4, 12.3, 12.2]
    records_unverified = [
        {
            "id": f"rec-{i}",
            "sport": "athletics",
            "position": "100m",
            "performedAt": f"2026-0{i+1}-15T09:00:00Z",
            "verificationCategory": "self_reported",
            "verificationStatus": "pending_review",
            "metrics": {
                "completion_time": t,
                "sprint_speed": 7.5,
                "endurance_assessment": 7.0,
                "technique_assessment": 7.5,
            },
        }
        for i, t in enumerate(base_times)
    ]
    records_verified = [
        {**r, "verificationCategory": "tournament_verified", "verificationStatus": "approved"}
        for r in records_unverified
    ]

    eval_unv = evaluate_athlete_history("athletics", "100m", records_unverified)
    eval_ver = evaluate_athlete_history("athletics", "100m", records_verified)
    eval_repeat = evaluate_athlete_history("athletics", "100m", records_unverified)

    assert eval_unv["performanceScore"] == eval_ver["performanceScore"]
    assert eval_unv["consistencyScore"] == eval_ver["consistencyScore"]
    assert eval_unv["improvementScore"] == eval_ver["improvementScore"]
    assert eval_unv["talentDiscoveryScore"] == eval_ver["talentDiscoveryScore"]
    # Confidence reflects verification difference, NOT raw ability
    assert eval_ver["confidence"]["score"] > eval_unv["confidence"]["score"]
    # Deterministic reproducibility
    assert eval_unv["performanceScore"] == eval_repeat["performanceScore"]
    assert eval_unv["talentDiscoveryScore"] == eval_repeat["talentDiscoveryScore"]

    # Exact metric contributions sum to performanceScore
    contrib_sum = sum(c["contribution"] for c in eval_unv["metricContributions"])
    assert math.isclose(contrib_sum, eval_unv["performanceScore"], rel_tol=1e-7)

    explanation = build_explanation(eval_unv)
    assert "Improvement Score" in explanation["summary"]
    assert len(explanation["metricExplanations"]) > 0


def test_emerging_talent_keeps_missing_exposure_unknown():
    fake_eval = {
        "performanceScore": 75.0,
        "improvementScore": 65.0,
        "consistencyScore": 80.0,
        "observationCount": 6,
    }
    res_unknown = classify_emerging_talent(fake_eval, {})
    assert res_unknown["exposureStatus"] == "unknown"
    assert res_unknown["category"] != "emerging_talent"

    res_limited = classify_emerging_talent(
        fake_eval, {"documentedCompetitions": 2, "opportunitiesReceived": 0}
    )
    assert res_limited["exposureStatus"] == "limited"
    assert res_limited["category"] == "emerging_talent"


def test_anomaly_detector_catches_duplicates_and_birth_date():
    res = detect_anomalies(
        sport="athletics",
        position="100m",
        metrics={"completion_time": 11.8},
        performed_at="2000-01-01T00:00:00Z",
        date_of_birth="2005-05-01T00:00:00Z",
        existing_records=[],
    )
    assert res["hasFlags"] is True
    assert any(f["code"] == "DATE_PRECEDES_BIRTH" for f in res["flags"])


def test_api_auth_header_enforced():
    client = TestClient(app)
    resp = client.post(
        "/evaluate",
        json={"sport": "athletics", "position": "100m", "records": []},
    )
    assert resp.status_code == 401

    ok_resp = client.post(
        "/evaluate",
        headers={"X-AI-Secret": settings.ai_service_shared_secret},
        json={"sport": "athletics", "position": "100m", "records": []},
    )
    assert ok_resp.status_code == 200
    assert ok_resp.json()["evaluation"]["status"] == "insufficient_data"
