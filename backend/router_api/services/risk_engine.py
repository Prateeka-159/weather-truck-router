from dataclasses import dataclass

RISK_LEVELS = ["Low", "Moderate", "High", "Severe", "No Travel"]
RISK_SCORE = {
    "Low": 1,
    "Moderate": 2,
    "High": 3,
    "Severe": 4,
    "No Travel": 5,
}
RISK_COLOR = {
    "Low": "#22C55E",
    "Moderate": "#FACC15",
    "High": "#F97316",
    "Severe": "#EF4444",
    "No Travel": "#991B1B",
}


def _classify_wind(wind_mph: float) -> str:
    if wind_mph >= 55:
        return "No Travel"
    if wind_mph >= 45:
        return "Severe"
    if wind_mph >= 35:
        return "High"
    if wind_mph >= 25:
        return "Moderate"
    return "Low"


def _classify_rain(rain_in_hr: float) -> str:
    if rain_in_hr > 1.00:
        return "No Travel"
    if rain_in_hr >= 0.50:
        return "Severe"
    if rain_in_hr >= 0.25:
        return "High"
    if rain_in_hr >= 0.10:
        return "Moderate"
    return "Low"


def _classify_snow(snow_in_hr: float) -> str:
    if snow_in_hr > 3.0:
        return "No Travel"
    if snow_in_hr >= 2.0:
        return "Severe"
    if snow_in_hr >= 1.0:
        return "High"
    if snow_in_hr >= 0.5:
        return "Moderate"
    return "Low"


def evaluate_checkpoint_risk(
    wind_mph: float,
    rain_in_hr: float,
    snow_in_hr: float,
    load_weight_lb: float,
) -> dict:
    wind_risk = _classify_wind(wind_mph)
    rain_risk = _classify_rain(rain_in_hr)
    snow_risk = _classify_snow(snow_in_hr)

    # Base risk is the worst of the three weather conditions
    base_risk = max(
        [wind_risk, rain_risk, snow_risk],
        key=lambda r: RISK_SCORE[r],
    )

    final_risk = base_risk
    load_override_reason = None

    # Load Rules
    if wind_mph >= 55:
        final_risk = "No Travel"
        load_override_reason = "Wind >= 55 mph: No Travel for any load"
    elif 45 <= wind_mph < 55 and load_weight_lb > 30000:
        final_risk = "No Travel"
        load_override_reason = (
            f"Wind {wind_mph:.1f} mph + Load {int(load_weight_lb):,} lb (>30,000 lb) -> No Travel"
        )
    elif 35 <= wind_mph < 45 and load_weight_lb > 40000:
        if RISK_SCORE[final_risk] < RISK_SCORE["Severe"]:
            final_risk = "Severe"
            load_override_reason = (
                f"Wind {wind_mph:.1f} mph + Load {int(load_weight_lb):,} lb (>40,000 lb) -> Severe"
            )

    return {
        "risk_level": final_risk,
        "risk_score": RISK_SCORE[final_risk],
        "color": RISK_COLOR[final_risk],
        "breakdown": {
            "wind": wind_risk,
            "rain": rain_risk,
            "snow": snow_risk,
        },
        "load_override_reason": load_override_reason,
    }


def summarize_route_risk(checkpoints: list[dict], sample_interval_miles: float, duration_min: float) -> dict:
    if not checkpoints:
        return {
            "no_travel_miles": 0.0,
            "severe_miles": 0.0,
            "high_miles": 0.0,
            "moderate_miles": 0.0,
            "low_miles": 0.0,
            "avg_risk_score": 1.0,
            "overall_risk": "Low",
            "duration_minutes": round(duration_min, 1),
        }

    counts = {lvl: 0 for lvl in RISK_LEVELS}
    total_score = 0
    for cp in checkpoints:
        lvl = cp["risk"]["risk_level"]
        counts[lvl] += 1
        total_score += cp["risk"]["risk_score"]

    # Approximate miles represented by each checkpoint interval
    no_travel_miles = round(counts["No Travel"] * sample_interval_miles, 1)
    severe_miles = round(counts["Severe"] * sample_interval_miles, 1)
    high_miles = round(counts["High"] * sample_interval_miles, 1)
    moderate_miles = round(counts["Moderate"] * sample_interval_miles, 1)
    low_miles = round(counts["Low"] * sample_interval_miles, 1)

    avg_score = round(total_score / len(checkpoints), 2)
    if counts["No Travel"] > 0:
        overall = "No Travel"
    elif counts["Severe"] > 0:
        overall = "Severe"
    elif counts["High"] > 0:
        overall = "High"
    elif counts["Moderate"] > 0:
        overall = "Moderate"
    else:
        overall = "Low"

    return {
        "no_travel_miles": no_travel_miles,
        "severe_miles": severe_miles,
        "high_miles": high_miles,
        "moderate_miles": moderate_miles,
        "low_miles": low_miles,
        "avg_risk_score": avg_score,
        "overall_risk": overall,
        "overall_color": RISK_COLOR[overall],
        "duration_minutes": round(duration_min, 1),
    }


def recommend_routes(routes: list[dict]) -> list[dict]:
    """
    Sort routes according to assignment specification:
    1. Fewest No Travel miles (implicit safety priority) & Severe miles
    2. Fewest High miles
    3. Lowest average risk
    4. Shortest travel time
    """
    ranked = sorted(
        routes,
        key=lambda r: (
            r["summary"]["no_travel_miles"],
            r["summary"]["severe_miles"],
            r["summary"]["high_miles"],
            r["summary"]["avg_risk_score"],
            r["summary"]["duration_minutes"],
        ),
    )
    for idx, route in enumerate(ranked):
        route["rank"] = idx + 1
        route["recommended"] = idx == 0
    return ranked