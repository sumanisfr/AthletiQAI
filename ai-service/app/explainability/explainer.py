from typing import Any, Dict, List


ROADMAP_SUGGESTIONS = {
    "cricket": {
        "primary": "Incorporate structured net drills targeting shot selection under simulated match pressure and rotate strike early in innings.",
        "secondary": "Add high-catch reaction drills and ground-fielding agility circuits twice weekly.",
        "impact": "Practice situation-based scenarios (powerplay/death overs) to convert starts into high-impact innings.",
        "technique": "Review video recordings with a qualified coach to refine alignment, balance, and release consistency.",
    },
    "football": {
        "primary": "Focus on role-specific positional drills (1v1 defending, finishing zones, or goalkeeper shot-stopping footwork).",
        "technical": "Run high-tempo rondo and first-touch passing progressions to raise completion accuracy under pressure.",
        "tactical": "Analyze match clips to improve off-ball scanning frequency and defensive line spacing.",
        "physical": "Include interval conditioning and deceleration/change-of-direction work.",
    },
    "basketball": {
        "primary": "Structure game-speed shooting and read-and-react pick-and-roll reps to sustain scoring and playmaking.",
        "efficiency": "Track shot selection by court zone and add fatigued free-throw routines after conditioning blocks.",
        "defense_team": "Practice closeout footwork, defensive slide angles, and weak-side help rotations.",
        "athleticism": "Add lateral plyometrics and core stability progressions supervised by a trainer.",
    },
    "athletics": {
        "event_result": "Schedule structured time trials or measured competition attempts spaced with recovery days to track progression.",
        "physical": "Balance speed-endurance or explosive power sessions with progressive load management.",
        "technique": "Record side-view form clips to review posture, arm drive, and transition mechanics with a coach.",
    },
}


def build_explanation(evaluation: Dict[str, Any]) -> Dict[str, Any]:
    """
    Produces human-readable explanations derived strictly from actual computed metrics & scores.
    """
    sport = evaluation.get("sport", "")
    position = evaluation.get("position", "")
    perf = evaluation.get("performanceScore")
    cons = evaluation.get("consistencyScore")
    imp = evaluation.get("improvementScore")
    tds = evaluation.get("talentDiscoveryScore")
    contribs: List[Dict[str, Any]] = evaluation.get("metricContributions", [])
    imp_details = evaluation.get("improvementDetails", {})
    cons_details = evaluation.get("consistencyDetails", {})
    confidence = evaluation.get("confidence", {})

    if evaluation.get("status") == "insufficient_data" or perf is None:
        return {
            "summary": (
                f"Insufficient valid data to evaluate {sport} ({position}). "
                "Add complete performance records meeting minimum metric coverage to generate an explainable evaluation."
            ),
            "topStrengths": [],
            "improvementAreas": [],
            "metricExplanations": [],
            "developmentRoadmap": [
                "Submit at least 1 complete performance record with required sport-specific metrics.",
                "Upload supporting match sheets, certificates, or video clips where available.",
            ],
            "humanJudgmentDisclaimer": (
                "AI evaluations serve strictly as decision-support for coaches and scouts and do not replace professional human judgment."
            ),
        }

    sorted_by_norm = sorted(
        contribs, key=lambda c: c["averageNormalizedScore"], reverse=True
    )
    top_strengths = [
        {
            "key": c["key"],
            "label": c["label"],
            "normalizedScore": round(c["averageNormalizedScore"], 2),
            "averageValue": round(c["averageEvaluatedValue"], 2),
            "unit": c["unit"],
            "reason": (
                f"{c['label']} averaged {c['averageEvaluatedValue']:.2f} {c['unit']} "
                f"(normalized {c['averageNormalizedScore']:.1f}/100 against prototype benchmark "
                f"[{c['benchmarkLower']}–{c['benchmarkUpper']} {c['unit']}])."
            ),
        }
        for c in sorted_by_norm[:3]
        if c["averageNormalizedScore"] >= 55.0
    ]

    weak_candidates = [
        c for c in reversed(sorted_by_norm) if c["averageNormalizedScore"] < 65.0
    ]
    improvement_areas = [
        {
            "key": c["key"],
            "label": c["label"],
            "normalizedScore": round(c["averageNormalizedScore"], 2),
            "averageValue": round(c["averageEvaluatedValue"], 2),
            "unit": c["unit"],
            "reason": (
                f"{c['label']} averaged {c['averageEvaluatedValue']:.2f} {c['unit']} "
                f"(normalized {c['averageNormalizedScore']:.1f}/100), indicating headroom relative to the upper benchmark ({c['benchmarkUpper']} {c['unit']})."
            ),
        }
        for c in weak_candidates[:3]
    ]

    summary_parts = [
        f"Performance Score is {perf:.1f}/100 across {evaluation['observationCount']} valid {sport} ({position}) observation(s)."
    ]

    if imp_details.get("available") and imp is not None:
        changes = imp_details.get("metricChanges", [])
        if changes:
            primary_change = changes[0]
            pct = primary_change.get("improvementPct")
            if pct is not None:
                verb = "improved" if pct >= 0 else "changed"
                summary_parts.append(
                    f"{primary_change['label']} {verb} from {primary_change['baselineAverage']:.2f} {primary_change['unit']} "
                    f"to {primary_change['recentAverage']:.2f} {primary_change['unit']} "
                    f"({abs(pct):.2f}% {'improvement' if pct >= 0 else 'decline'}), yielding an Improvement Score of {imp:.1f}/100."
                )
            else:
                summary_parts.append(
                    f"Improvement Score is {imp:.1f}/100 comparing {imp_details['baselineCount']} earlier and {imp_details['recentCount']} recent observations."
                )
    else:
        summary_parts.append(
            imp_details.get("reason", "More observations are needed to compute Improvement Score.")
        )

    if cons_details.get("available") and cons is not None:
        summary_parts.append(
            f"Consistency Score is {cons:.1f}/100 (MAD {cons_details['mad']:.2f} across {cons_details['observationCount']} sessions)."
        )
    else:
        summary_parts.append(
            cons_details.get("reason", "More comparable records are needed to establish consistency.")
        )

    if tds is not None:
        summary_parts.append(
            f"Composite Talent Discovery Score is {tds:.1f}/100 (50% Performance, 30% Improvement, 20% Consistency)."
        )
    else:
        summary_parts.append(
            "Talent Discovery Score is provisional because not all component scores (Performance, Improvement, Consistency) have sufficient observations."
        )

    summary_parts.append(
        f"Data confidence is {confidence.get('level', 'Low')} ({confidence.get('score', 0):.0f}/100)."
    )

    sport_tips = ROADMAP_SUGGESTIONS.get(sport, {})
    roadmap: List[str] = []
    seen_cats = set()
    for c in weak_candidates:
        cat = c["category"]
        if cat in sport_tips and cat not in seen_cats:
            roadmap.append(sport_tips[cat])
            seen_cats.add(cat)
    if not cons_details.get("available") or not imp_details.get("available"):
        roadmap.append(
            "Log at least 6 dated competition or timed trial records to unlock full Consistency and Improvement analytics."
        )
    if confidence.get("factors", {}).get("verificationRatio", 0) < 0.5:
        roadmap.append(
            "Submit official scorecards, certificates, or coach reviews for verification to increase evidence confidence."
        )
    if not roadmap:
        roadmap.append(
            "Maintain consistent competition logging and request periodic coach tactical reviews to sustain progression."
        )

    return {
        "summary": " ".join(summary_parts),
        "topStrengths": top_strengths,
        "improvementAreas": improvement_areas,
        "metricExplanations": [
            {
                "key": c["key"],
                "label": c["label"],
                "weightPct": round(c["averageWeight"] * 100.0, 2),
                "normalizedScore": round(c["averageNormalizedScore"], 2),
                "exactContribution": round(c["contribution"], 2),
            }
            for c in contribs
        ],
        "developmentRoadmap": roadmap,
        "humanJudgmentDisclaimer": (
            "AthletiQ AI is a transparent decision-support tool using demonstration benchmarks. "
            "It does not replace professional coaching, medical screening, or human scouting judgment."
        ),
    }


def classify_emerging_talent(
    evaluation: Dict[str, Any],
    exposure: Dict[str, Any],
) -> Dict[str, Any]:
    """
    Separates exposure from athletic ability. Missing exposure stays 'unknown' (never assumed low).
    """
    perf = evaluation.get("performanceScore")
    imp = evaluation.get("improvementScore")
    cons = evaluation.get("consistencyScore")
    obs = evaluation.get("observationCount", 0)

    if perf is None or obs < 3:
        return {
            "category": "needs_more_evidence",
            "label": "Needs More Evidence",
            "reasons": ["Fewer than 3 valid comparable performance records available."],
            "exposureStatus": exposure.get("status", "unknown"),
        }

    competitions_documented = exposure.get("documentedCompetitions")
    opportunities_received = exposure.get("opportunitiesReceived")
    self_reported_exposure = exposure.get("selfReportedExposure")

    has_exposure_data = (
        competitions_documented is not None
        or opportunities_received is not None
        or (self_reported_exposure is not None and self_reported_exposure != "unknown")
    )
    limited_exposure = False
    if has_exposure_data:
        low_opp = opportunities_received is not None and opportunities_received <= 1
        low_comp = competitions_documented is not None and competitions_documented <= 4
        low_self = self_reported_exposure == "low"
        limited_exposure = low_opp or low_comp or low_self
        exposure_status = "limited" if limited_exposure else "established"
    else:
        exposure_status = "unknown"

    reasons: List[str] = []
    if perf >= 62.0 and (imp is not None and imp >= 58.0) and limited_exposure:
        reasons.append(
            f"Strong performance ({perf:.1f}/100) and positive improvement ({imp:.1f}/100) with limited prior professional exposure."
        )
        return {
            "category": "emerging_talent",
            "label": "Emerging Talent",
            "reasons": reasons,
            "exposureStatus": exposure_status,
        }

    if imp is not None and imp >= 62.0:
        reasons.append(
            f"Measured improvement score of {imp:.1f}/100 across earlier vs recent records."
        )
        return {
            "category": "rapidly_improving",
            "label": "Rapidly Improving",
            "reasons": reasons,
            "exposureStatus": exposure_status,
        }

    if perf >= 72.0:
        reasons.append(f"High sport-specific performance score ({perf:.1f}/100).")
        return {
            "category": "high_performance",
            "label": "High Performance",
            "reasons": reasons,
            "exposureStatus": exposure_status,
        }

    if cons is not None and cons >= 75.0:
        reasons.append(
            f"Consistent performance delivery ({cons:.1f}/100 consistency across {obs} observations)."
        )
        return {
            "category": "consistent_performer",
            "label": "Consistent Performer",
            "reasons": reasons,
            "exposureStatus": exposure_status,
        }

    return {
        "category": "needs_more_evidence" if obs < 6 else "consistent_performer",
        "label": "Needs More Evidence" if obs < 6 else "Developing Performer",
        "reasons": [
            f"{obs} observation(s) evaluated; {'additional history needed for consistency/improvement trends.' if obs < 6 else 'steady baseline profile.'}"
        ],
        "exposureStatus": exposure_status,
    }
