from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
import numpy as np

from app.sports.derived_metrics import compute_and_validate_metrics


def detect_anomalies(
    sport: str,
    position: str,
    metrics: Dict[str, Any],
    performed_at: str,
    date_of_birth: Optional[str] = None,
    existing_records: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    """
    Runs deterministic integrity & statistical anomaly flags.
    Flags NEVER constitute proof of fraud; human review is always required.
    """
    flags: List[Dict[str, str]] = []
    _, validation_errors = compute_and_validate_metrics(sport, position, metrics)
    for err in validation_errors:
        flags.append(
            {
                "code": "INVALID_MATHEMATICAL_OR_RANGE_VALUE",
                "severity": "high",
                "message": err,
            }
        )

    # Chronological checks
    try:
        perf_dt = datetime.fromisoformat(performed_at.replace("Z", "+00:00"))
        if perf_dt.tzinfo is None:
            perf_dt = perf_dt.replace(tzinfo=timezone.utc)
        now = datetime.now(timezone.utc)
        if perf_dt > now:
            flags.append(
                {
                    "code": "FUTURE_PERFORMANCE_DATE",
                    "severity": "high",
                    "message": "Performance date cannot be in the future.",
                }
            )
        if date_of_birth:
            dob_dt = datetime.fromisoformat(date_of_birth.replace("Z", "+00:00"))
            if dob_dt.tzinfo is None:
                dob_dt = dob_dt.replace(tzinfo=timezone.utc)
            if perf_dt <= dob_dt:
                flags.append(
                    {
                        "code": "DATE_PRECEDES_BIRTH",
                        "severity": "high",
                        "message": "Performance date cannot precede or equal the athlete's date of birth.",
                    }
                )
    except ValueError:
        flags.append(
            {
                "code": "INVALID_DATE_FORMAT",
                "severity": "medium",
                "message": "Could not parse performance date.",
            }
        )

    # Duplicate / suspiciously repeated submission check
    if existing_records:
        exact_dup_count = 0
        for rec in existing_records:
            if (
                rec.get("sport") == sport
                and rec.get("position") == position
                and rec.get("metrics") == metrics
            ):
                if str(rec.get("performedAt", ""))[:10] == performed_at[:10]:
                    flags.append(
                        {
                            "code": "DUPLICATE_PERFORMANCE_RECORD",
                            "severity": "high",
                            "message": "Identical sport, position, date, and metric payload already exists.",
                        }
                    )
                else:
                    exact_dup_count += 1
        if exact_dup_count >= 2:
            flags.append(
                {
                    "code": "REPEATED_IDENTICAL_METRICS",
                    "severity": "medium",
                    "message": f"Identical metric values submitted across {exact_dup_count + 1} different dates; flagged for human review.",
                }
            )

        # Statistical outlier check (robust z-score via MAD when >= 5 prior numeric entries exist)
        for key, val in metrics.items():
            if not isinstance(val, (int, float)) or isinstance(val, bool):
                continue
            hist_vals = [
                float(r["metrics"][key])
                for r in existing_records
                if r.get("sport") == sport
                and r.get("position") == position
                and isinstance(r.get("metrics", {}).get(key), (int, float))
            ]
            if len(hist_vals) >= 5:
                arr = np.array(hist_vals, dtype=float)
                med = float(np.median(arr))
                mad = float(np.median(np.abs(arr - med)))
                if mad > 0:
                    robust_z = abs(float(val) - med) / (1.4826 * mad)
                    if robust_z > 3.5:
                        flags.append(
                            {
                                "code": "STATISTICAL_OUTLIER",
                                "severity": "low",
                                "message": f"Metric '{key}' ({val}) deviates significantly from athlete's historical median ({med:.2f}). Human review recommended.",
                            }
                        )

    return {
        "hasFlags": len(flags) > 0,
        "requiresHumanReview": any(f["severity"] in ("high", "medium") for f in flags),
        "flags": flags,
        "disclaimer": "Automated anomaly flags indicate review priority only and do not constitute proof of misconduct.",
    }
