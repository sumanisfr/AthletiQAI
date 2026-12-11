from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple
import numpy as np

from app.config import settings
from app.scoring.normalizer import clamp, compute_improvement_pct, normalize_metric
from app.sports.derived_metrics import compute_and_validate_metrics
from app.sports.schema_loader import load_constants, load_sport_schemas


def _get_applicable_scored_metrics(
    sport: str, position: str
) -> Tuple[List[Dict[str, Any]], Dict[str, float], Dict[str, Any]]:
    schemas = load_sport_schemas()
    sport_schema = schemas["sports"][sport]

    if sport == "athletics":
        cat_weights = sport_schema["categoryWeights"]
        event_bm = sport_schema["eventBenchmarks"][position]
    else:
        cat_weights = sport_schema["categoryWeightsByPosition"][position]
        event_bm = None

    applicable: List[Dict[str, Any]] = []
    for mdef in sport_schema["metrics"]:
        positions = mdef.get("applicablePositions", ["all"])
        if "all" not in positions and position not in positions:
            continue
        if mdef.get("direction") not in ("higher_is_better", "lower_is_better"):
            continue
        if float(mdef.get("weight", 0.0)) <= 0:
            continue

        item = dict(mdef)
        if sport == "athletics" and event_bm and item["key"] == event_bm["metric"]:
            item["benchmark"] = {
                "lower": event_bm["lower"],
                "upper": event_bm["upper"],
                "source": "AthletiQ Demo Athletics Event Benchmark v1",
                "categoryLabel": position,
            }
        if item.get("benchmark"):
            applicable.append(item)

    return applicable, cat_weights, sport_schema


def score_single_observation(
    sport: str,
    position: str,
    raw_metrics: Dict[str, Any],
    min_coverage_ratio: float = 0.5,
) -> Dict[str, Any]:
    enriched, validation_errors = compute_and_validate_metrics(sport, position, raw_metrics)
    if validation_errors:
        return {
            "valid": False,
            "errors": validation_errors,
            "enriched_metrics": enriched,
            "session_performance_score": None,
            "metric_breakdown": [],
            "coverage_ratio": 0.0,
        }

    applicable, cat_weights, _ = _get_applicable_scored_metrics(sport, position)
    if not applicable:
        return {
            "valid": False,
            "errors": ["No applicable scored metrics configured"],
            "enriched_metrics": enriched,
            "session_performance_score": None,
            "metric_breakdown": [],
            "coverage_ratio": 0.0,
        }

    # Check required scorable or base metrics coverage
    total_possible_weight = 0.0
    available_weight = 0.0
    weighted_sum = 0.0
    breakdown: List[Dict[str, Any]] = []

    # Group metrics by category to apply category weights proportionally
    by_cat: Dict[str, List[Dict[str, Any]]] = {}
    for mdef in applicable:
        by_cat.setdefault(mdef["category"], []).append(mdef)

    for cat, mdefs in by_cat.items():
        cat_w = float(cat_weights.get(cat, 0.0))
        sum_inner = sum(float(m["weight"]) for m in mdefs) or 1.0
        for mdef in mdefs:
            effective_weight = cat_w * (float(mdef["weight"]) / sum_inner)
            total_possible_weight += effective_weight
            val_key = mdef.get("per90Key") or mdef.get("per36Key") or mdef["key"]
            val = enriched.get(val_key)
            if val is None and val_key != mdef["key"]:
                # Fallback if minutes threshold for per90/per36 wasn't met -> skip per-90 metric or require minutes
                val = None
            if val is None:
                continue
            bm = mdef["benchmark"]
            norm = normalize_metric(
                float(val),
                float(bm["lower"]),
                float(bm["upper"]),
                mdef["direction"],
            )
            available_weight += effective_weight
            weighted_sum += effective_weight * norm
            breakdown.append(
                {
                    "key": mdef["key"],
                    "evaluationKey": val_key,
                    "label": mdef["label"],
                    "unit": mdef["unit"],
                    "category": cat,
                    "direction": mdef["direction"],
                    "rawValue": enriched.get(mdef["key"]),
                    "evaluatedValue": float(val),
                    "normalizedScore": norm,
                    "effectiveWeight": effective_weight,
                    "benchmarkLower": float(bm["lower"]),
                    "benchmarkUpper": float(bm["upper"]),
                    "benchmarkSource": bm["source"],
                }
            )

    coverage_ratio = (
        available_weight / total_possible_weight if total_possible_weight > 0 else 0.0
    )

    if available_weight <= 0 or coverage_ratio < min_coverage_ratio:
        return {
            "valid": False,
            "errors": [
                f"Insufficient metric coverage ({coverage_ratio:.0%}); minimum {min_coverage_ratio:.0%} required"
            ],
            "enriched_metrics": enriched,
            "session_performance_score": None,
            "metric_breakdown": breakdown,
            "coverage_ratio": coverage_ratio,
        }

    session_score = weighted_sum / available_weight
    for item in breakdown:
        normalized_w = item["effectiveWeight"] / available_weight
        item["normalizedWeight"] = normalized_w
        item["contribution"] = normalized_w * item["normalizedScore"]

    return {
        "valid": True,
        "errors": [],
        "enriched_metrics": enriched,
        "session_performance_score": session_score,
        "metric_breakdown": breakdown,
        "coverage_ratio": coverage_ratio,
    }


def compute_composite_talent_discovery(
    performance_score: Optional[float],
    improvement_score: Optional[float],
    consistency_score: Optional[float],
) -> Optional[float]:
    if (
        performance_score is None
        or improvement_score is None
        or consistency_score is None
    ):
        return None
    constants = load_constants()
    weights = constants["scoringConfig"]["talentDiscoveryWeights"]
    composite = (
        float(weights["performance"]) * performance_score
        + float(weights["improvement"]) * improvement_score
        + float(weights["consistency"]) * consistency_score
    )
    return clamp(composite, 0.0, 100.0)


def evaluate_athlete_history(
    sport: str,
    position: str,
    records: List[Dict[str, Any]],
    min_consistency_obs: Optional[int] = None,
    min_improvement_obs_per_period: Optional[int] = None,
) -> Dict[str, Any]:
    """
    Deterministic, reproducible evaluation across an athlete's comparable sport/position records.
    """
    constants = load_constants()
    schemas = load_sport_schemas()
    min_cons = (
        min_consistency_obs
        if min_consistency_obs is not None
        else settings.min_consistency_obs
    )
    min_imp = (
        min_improvement_obs_per_period
        if min_improvement_obs_per_period is not None
        else settings.min_improvement_obs_per_period
    )

    comparable = [
        r
        for r in records
        if r.get("sport") == sport
        and r.get("position") == position
        and r.get("status", "active") != "archived"
    ]
    comparable.sort(key=lambda r: str(r.get("performedAt", "")))

    scored_sessions: List[Dict[str, Any]] = []
    invalid_records: List[Dict[str, Any]] = []

    for rec in comparable:
        res = score_single_observation(
            sport,
            position,
            rec.get("metrics", {}),
            min_coverage_ratio=settings.min_metrics_coverage_ratio,
        )
        if res["valid"]:
            scored_sessions.append(
                {
                    "recordId": str(rec.get("id", "")),
                    "version": rec.get("version", 1),
                    "performedAt": rec.get("performedAt"),
                    "verificationCategory": rec.get("verificationCategory", "self_reported"),
                    "verificationStatus": rec.get("verificationStatus", "pending_review"),
                    "score": res["session_performance_score"],
                    "coverageRatio": res["coverage_ratio"],
                    "metricBreakdown": res["metric_breakdown"],
                    "enrichedMetrics": res["enriched_metrics"],
                }
            )
        else:
            invalid_records.append(
                {
                    "recordId": str(rec.get("id", "")),
                    "errors": res["errors"],
                }
            )

    if not scored_sessions:
        return {
            "status": "insufficient_data",
            "sport": sport,
            "position": position,
            "formulaVersion": constants["scoringConfig"]["formulaVersion"],
            "benchmarkVersion": schemas["benchmarkVersion"],
            "benchmarkDisclaimer": schemas["benchmarkDisclaimer"],
            "observationCount": 0,
            "performanceScore": None,
            "consistencyScore": None,
            "improvementScore": None,
            "talentDiscoveryScore": None,
            "confidence": {
                "level": "Low",
                "score": 0.0,
                "reasons": ["No valid comparable performance records available for this sport/position."],
            },
            "sessionHistory": [],
            "metricContributions": [],
            "improvementDetails": {"available": False, "reason": "No valid observations."},
            "consistencyDetails": {"available": False, "reason": "No valid observations."},
            "invalidRecords": invalid_records,
            "inputRecordVersions": [],
        }

    # Recent window for current Performance Score (up to latest 3 valid observations)
    recent_window = scored_sessions[-min(3, len(scored_sessions)) :]
    performance_score = float(np.mean([s["score"] for s in recent_window]))

    # Exact average metric contributions over the recent window
    agg_contrib: Dict[str, Dict[str, Any]] = {}
    window_len = float(len(recent_window))
    for s in recent_window:
        for item in s["metricBreakdown"]:
            key = item["key"]
            if key not in agg_contrib:
                agg_contrib[key] = {
                    "key": key,
                    "label": item["label"],
                    "unit": item["unit"],
                    "category": item["category"],
                    "direction": item["direction"],
                    "benchmarkLower": item["benchmarkLower"],
                    "benchmarkUpper": item["benchmarkUpper"],
                    "benchmarkSource": item["benchmarkSource"],
                    "evaluatedValues": [],
                    "normalizedScores": [],
                    "contributions": [],
                    "weights": [],
                }
            agg_contrib[key]["evaluatedValues"].append(item["evaluatedValue"])
            agg_contrib[key]["normalizedScores"].append(item["normalizedScore"])
            agg_contrib[key]["contributions"].append(item["contribution"])
            agg_contrib[key]["weights"].append(item["normalizedWeight"])

    metric_contributions = []
    for key, info in agg_contrib.items():
        metric_contributions.append(
            {
                "key": key,
                "label": info["label"],
                "unit": info["unit"],
                "category": info["category"],
                "direction": info["direction"],
                "averageEvaluatedValue": float(np.mean(info["evaluatedValues"])),
                "averageNormalizedScore": float(np.mean(info["normalizedScores"])),
                "averageWeight": float(np.sum(info["weights"]) / window_len),
                "contribution": float(np.sum(info["contributions"]) / window_len),
                "benchmarkLower": info["benchmarkLower"],
                "benchmarkUpper": info["benchmarkUpper"],
                "benchmarkSource": info["benchmarkSource"],
            }
        )
    metric_contributions.sort(key=lambda x: x["contribution"], reverse=True)

    # Consistency Score (requires >= min_cons observations)
    session_scores = np.array([s["score"] for s in scored_sessions], dtype=float)
    if len(scored_sessions) >= min_cons:
        median_score = float(np.median(session_scores))
        mad = float(np.median(np.abs(session_scores - median_score)))
        consistency_score: Optional[float] = clamp(100.0 - 2.0 * mad, 0.0, 100.0)
        consistency_details = {
            "available": True,
            "observationCount": len(scored_sessions),
            "dateRange": {
                "from": scored_sessions[0]["performedAt"],
                "to": scored_sessions[-1]["performedAt"],
            },
            "medianScore": median_score,
            "mad": mad,
            "note": "Consistency reflects score stability across sessions; a consistently low score can yield high consistency despite low performance.",
            "limitations": [],
        }
    else:
        consistency_score = None
        consistency_details = {
            "available": False,
            "observationCount": len(scored_sessions),
            "requiredObservations": min_cons,
            "reason": f"At least {min_cons} comparable observations are required for Consistency Score (currently {len(scored_sessions)}).",
        }

    # Improvement Score (requires >= min_imp per period -> 2 * min_imp total)
    if len(scored_sessions) >= 2 * min_imp:
        half = len(scored_sessions) // 2
        baseline_sessions = scored_sessions[:half]
        recent_sessions = scored_sessions[half:]
        baseline_perf = float(np.mean([s["score"] for s in baseline_sessions]))
        recent_perf = float(np.mean([s["score"] for s in recent_sessions]))
        norm_change = recent_perf - baseline_perf
        improvement_score: Optional[float] = clamp(
            50.0 + 2.0 * norm_change, 0.0, 100.0
        )

        # Compute raw metric percentage changes for explainability
        raw_changes: List[Dict[str, Any]] = []
        base_metrics_map: Dict[str, List[float]] = {}
        rec_metrics_map: Dict[str, List[float]] = {}
        meta_map: Dict[str, Dict[str, Any]] = {}
        for s in baseline_sessions:
            for item in s["metricBreakdown"]:
                base_metrics_map.setdefault(item["key"], []).append(item["evaluatedValue"])
                meta_map[item["key"]] = item
        for s in recent_sessions:
            for item in s["metricBreakdown"]:
                rec_metrics_map.setdefault(item["key"], []).append(item["evaluatedValue"])
                meta_map[item["key"]] = item

        for k, b_vals in base_metrics_map.items():
            if k in rec_metrics_map:
                b_mean = float(np.mean(b_vals))
                r_mean = float(np.mean(rec_metrics_map[k]))
                direction = meta_map[k]["direction"]
                pct = compute_improvement_pct(b_mean, r_mean, direction)
                raw_changes.append(
                    {
                        "key": k,
                        "label": meta_map[k]["label"],
                        "unit": meta_map[k]["unit"],
                        "direction": direction,
                        "baselineAverage": b_mean,
                        "recentAverage": r_mean,
                        "absoluteChange": r_mean - b_mean,
                        "improvementPct": pct,
                    }
                )

        improvement_details = {
            "available": True,
            "baselineCount": len(baseline_sessions),
            "recentCount": len(recent_sessions),
            "baselinePerformanceScore": baseline_perf,
            "recentPerformanceScore": recent_perf,
            "normalizedPerformanceChange": norm_change,
            "metricChanges": raw_changes,
            "note": "50 indicates no net change; >50 indicates improvement and <50 indicates decline.",
        }
    else:
        improvement_score = None
        improvement_details = {
            "available": False,
            "observationCount": len(scored_sessions),
            "requiredObservations": 2 * min_imp,
            "reason": f"At least {min_imp} observations in each of earlier and recent periods ({2 * min_imp} total) are required for Improvement Score.",
        }

    talent_discovery_score = compute_composite_talent_discovery(
        performance_score, improvement_score, consistency_score
    )

    status = (
        "complete"
        if talent_discovery_score is not None
        else "provisional"
    )

    # Confidence indicator (strictly independent of athletic ability & does not penalize unverified athletes' raw scores)
    avg_coverage = float(np.mean([s["coverageRatio"] for s in scored_sessions]))
    verified_count = sum(
        1
        for s in scored_sessions
        if s["verificationCategory"] != "self_reported"
        and s["verificationStatus"] == "approved"
    )
    verified_ratio = verified_count / float(len(scored_sessions))
    obs_factor = min(1.0, len(scored_sessions) / 8.0)

    recency_factor = 0.7
    latest_str = scored_sessions[-1].get("performedAt")
    if latest_str:
        try:
            latest_dt = datetime.fromisoformat(str(latest_str).replace("Z", "+00:00"))
            if latest_dt.tzinfo is None:
                latest_dt = latest_dt.replace(tzinfo=timezone.utc)
            days_old = max(0, (datetime.now(timezone.utc) - latest_dt).days)
            recency_factor = 1.0 if days_old <= 60 else (0.75 if days_old <= 180 else 0.45)
        except ValueError:
            pass

    conf_score = 100.0 * (
        0.35 * avg_coverage
        + 0.30 * obs_factor
        + 0.20 * recency_factor
        + 0.15 * verified_ratio
    )
    conf_level = "High" if conf_score >= 75 else ("Moderate" if conf_score >= 45 else "Low")
    conf_reasons = [
        f"Metric coverage averages {avg_coverage:.0%} across {len(scored_sessions)} valid observation(s).",
        f"{verified_count} of {len(scored_sessions)} observations carry approved third-party/official verification.",
        "Benchmark reliability: Prototype demonstration benchmarks (not official governing-body standards).",
    ]
    if len(scored_sessions) < min_cons:
        conf_reasons.append(
            f"Fewer than {min_cons} observations limit longitudinal reliability."
        )

    return {
        "status": status,
        "sport": sport,
        "position": position,
        "formulaVersion": constants["scoringConfig"]["formulaVersion"],
        "benchmarkVersion": schemas["benchmarkVersion"],
        "benchmarkDisclaimer": schemas["benchmarkDisclaimer"],
        "observationCount": len(scored_sessions),
        "performanceScore": performance_score,
        "consistencyScore": consistency_score,
        "improvementScore": improvement_score,
        "talentDiscoveryScore": talent_discovery_score,
        "confidence": {
            "level": conf_level,
            "score": conf_score,
            "factors": {
                "metricCoverage": avg_coverage,
                "observationFactor": obs_factor,
                "recencyFactor": recency_factor,
                "verificationRatio": verified_ratio,
            },
            "reasons": conf_reasons,
        },
        "sessionHistory": [
            {
                "recordId": s["recordId"],
                "performedAt": s["performedAt"],
                "score": s["score"],
                "verificationCategory": s["verificationCategory"],
                "verificationStatus": s["verificationStatus"],
            }
            for s in scored_sessions
        ],
        "metricContributions": metric_contributions,
        "improvementDetails": improvement_details,
        "consistencyDetails": consistency_details,
        "invalidRecords": invalid_records,
        "inputRecordVersions": [
            {"recordId": s["recordId"], "version": s["version"]}
            for s in scored_sessions
        ],
    }
