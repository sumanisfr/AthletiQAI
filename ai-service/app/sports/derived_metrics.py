from typing import Any, Dict, List, Optional, Tuple
from app.sports.schema_loader import load_sport_schemas


def format_cricket_overs(legal_deliveries: int, deliveries_per_over: int = 6) -> str:
    overs = legal_deliveries // deliveries_per_over
    balls = legal_deliveries % deliveries_per_over
    return f"{overs}.{balls}"


def compute_and_validate_metrics(
    sport: str,
    position: str,
    raw_metrics: Dict[str, Any],
) -> Tuple[Dict[str, Any], List[str]]:
    """
    Validates sport-specific invariants and computes derived metrics with full precision.
    Returns (enriched_metrics, validation_errors).
    """
    schemas = load_sport_schemas()
    sport_schema = schemas["sports"].get(sport)
    if not sport_schema:
        return {}, [f"Unsupported sport: {sport}"]

    valid_positions = {p["id"] for p in sport_schema["positions"]}
    if position not in valid_positions:
        return {}, [f"Unsupported position/event '{position}' for sport '{sport}'"]

    errors: List[str] = []
    metrics = dict(raw_metrics)

    # Generic schema bounds check
    metric_defs = {m["key"]: m for m in sport_schema["metrics"]}
    for key, value in list(metrics.items()):
        if value is None or key not in metric_defs:
            continue
        mdef = metric_defs[key]
        dtype = mdef["dataType"]
        if dtype == "string":
            continue
        try:
            num = float(value)
        except (TypeError, ValueError):
            errors.append(f"Metric '{key}' must be numeric")
            continue
        if dtype == "integer" and not float(num).is_integer():
            errors.append(f"Metric '{key}' must be an integer")
        if mdef["min"] is not None and num < mdef["min"]:
            errors.append(f"Metric '{key}' ({num}) is below minimum {mdef['min']}")
        if mdef["max"] is not None and num > mdef["max"]:
            errors.append(f"Metric '{key}' ({num}) exceeds maximum {mdef['max']}")
        metrics[key] = int(num) if dtype == "integer" and float(num).is_integer() else num

    if sport == "cricket":
        deliveries_per_over = int(sport_schema.get("deliveriesPerOver", 6))
        runs = metrics.get("runs")
        balls_faced = metrics.get("balls_faced")
        times_dismissed = metrics.get("times_dismissed")
        legal_deliveries = metrics.get("legal_deliveries")
        runs_conceded = metrics.get("runs_conceded")
        wickets = metrics.get("wickets")

        if runs is not None and times_dismissed is not None:
            metrics["batting_average"] = (
                runs / times_dismissed if times_dismissed > 0 else None
            )
        if runs is not None and balls_faced is not None:
            metrics["batting_strike_rate"] = (
                (runs / balls_faced) * 100.0 if balls_faced > 0 else None
            )
        if legal_deliveries is not None:
            completed_overs = legal_deliveries / float(deliveries_per_over)
            metrics["completed_overs_equivalent"] = completed_overs
            metrics["overs_display"] = format_cricket_overs(
                int(legal_deliveries), deliveries_per_over
            )
            if runs_conceded is not None:
                metrics["bowling_economy"] = (
                    runs_conceded / completed_overs if completed_overs > 0 else None
                )
            if wickets is not None:
                metrics["bowling_strike_rate"] = (
                    legal_deliveries / wickets if wickets > 0 else None
                )
        if runs_conceded is not None and wickets is not None:
            metrics["bowling_average"] = (
                runs_conceded / wickets if wickets > 0 else None
            )
        catches = metrics.get("catches") or 0
        run_outs = metrics.get("run_outs") or 0
        stumpings = metrics.get("stumpings") or 0
        if any(k in metrics for k in ("catches", "run_outs", "stumpings")):
            metrics["dismissals"] = catches + run_outs + stumpings

    elif sport == "football":
        passes_att = metrics.get("passes_attempted")
        passes_comp = metrics.get("passes_completed")
        if passes_att is not None and passes_comp is not None:
            if passes_comp > passes_att:
                errors.append("passes_completed cannot exceed passes_attempted")
            else:
                metrics["passing_accuracy"] = (
                    (passes_comp / passes_att) * 100.0 if passes_att > 0 else None
                )
        shots = metrics.get("shots")
        sot = metrics.get("shots_on_target")
        if shots is not None and sot is not None and sot > shots:
            errors.append("shots_on_target cannot exceed shots")

        minutes = metrics.get("minutes_played")
        if minutes is not None and minutes >= 30:
            factor = 90.0 / float(minutes)
            for mdef in sport_schema["metrics"]:
                p90_key = mdef.get("per90Key")
                if p90_key and metrics.get(mdef["key"]) is not None:
                    metrics[p90_key] = float(metrics[mdef["key"]]) * factor

    elif sport == "basketball":
        fga = metrics.get("field_goals_attempted")
        fgm = metrics.get("field_goals_made")
        tpa = metrics.get("three_pointers_attempted")
        tpm = metrics.get("three_pointers_made")
        fta = metrics.get("free_throws_attempted")
        ftm = metrics.get("free_throws_made")

        if fga is not None and fgm is not None and fgm > fga:
            errors.append("field_goals_made cannot exceed field_goals_attempted")
        if tpa is not None and tpm is not None and tpm > tpa:
            errors.append("three_pointers_made cannot exceed three_pointers_attempted")
        if fta is not None and ftm is not None and ftm > fta:
            errors.append("free_throws_made cannot exceed free_throws_attempted")
        if fga is not None and tpa is not None and tpa > fga:
            errors.append("three_pointers_attempted cannot exceed field_goals_attempted")
        if fgm is not None and tpm is not None and tpm > fgm:
            errors.append("three_pointers_made cannot exceed field_goals_made")

        points = metrics.get("points")
        if points is not None and fga is not None:
            denom = 2.0 * (float(fga) + 0.44 * float(fta or 0))
            metrics["true_shooting_pct"] = (
                (float(points) / denom) * 100.0 if denom > 0 else None
            )

        minutes = metrics.get("minutes")
        if minutes is not None and minutes >= 10:
            factor = 36.0 / float(minutes)
            for mdef in sport_schema["metrics"]:
                p36_key = mdef.get("per36Key")
                if p36_key and metrics.get(mdef["key"]) is not None:
                    metrics[p36_key] = float(metrics[mdef["key"]]) * factor

    elif sport == "athletics":
        pos_meta = next(p for p in sport_schema["positions"] if p["id"] == position)
        primary_key = pos_meta["primaryMetric"]
        if metrics.get(primary_key) is None:
            errors.append(f"Athletics event '{position}' requires '{primary_key}'")
        elif float(metrics[primary_key]) <= 0:
            errors.append(f"Metric '{primary_key}' must be strictly positive")

    return metrics, errors
