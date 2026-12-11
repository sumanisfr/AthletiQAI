from typing import Optional


def clamp(value: float, low: float = 0.0, high: float = 100.0) -> float:
    return max(low, min(high, value))


def normalize_metric(
    value: float,
    lower_benchmark: float,
    upper_benchmark: float,
    direction: str,
) -> float:
    """
    Normalizes a raw metric to [0, 100] using versioned benchmarks.
    Validates benchmark range strictly before calculation.
    """
    if upper_benchmark <= lower_benchmark:
        raise ValueError(
            f"Invalid benchmark range: upper ({upper_benchmark}) must be > lower ({lower_benchmark})"
        )

    span = upper_benchmark - lower_benchmark
    if direction == "higher_is_better":
        raw = 100.0 * (value - lower_benchmark) / span
    elif direction == "lower_is_better":
        raw = 100.0 * (upper_benchmark - value) / span
    else:
        raise ValueError(f"Unsupported normalization direction: {direction}")

    return clamp(raw, 0.0, 100.0)


def compute_improvement_pct(
    baseline_value: float,
    recent_value: float,
    direction: str,
) -> Optional[float]:
    """
    Computes direction-corrected percentage improvement.
    Returns None when baseline_value is zero (callers should report absolute change).
    """
    if baseline_value == 0:
        return None
    if direction == "higher_is_better":
        return ((recent_value - baseline_value) / abs(baseline_value)) * 100.0
    if direction == "lower_is_better":
        return ((baseline_value - recent_value) / abs(baseline_value)) * 100.0
    return None
