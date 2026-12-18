from datetime import datetime, timezone
import requests
from django.conf import settings

api_key = settings.WEATHER_API_KEY

OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"


def fetch_batch_weather(points: list[tuple[float, float]]) -> list[dict]:
    """
    Fetches 72-hour hourly forecast for a batch of (lat, lon) coordinates.
    Returns one dict per point with hourly arrays.
    """
    if not points:
        return []

    # Cap batch chunks to 50 points per request for reliability
    results = []
    chunk_size = 50
    for i in range(0, len(points), chunk_size):
        chunk = points[i : i + chunk_size]
        lats = ",".join(f"{lat:.4f}" for lat, _ in chunk)
        lons = ",".join(f"{lon:.4f}" for _, lon in chunk)

        resp = requests.get(
            OPEN_METEO_URL,
            params={
                "latitude": lats,
                "longitude": lons,
                "hourly": "wind_speed_10m,rain,snowfall,temperature_2m",
                "wind_speed_unit": "mph",
                "precipitation_unit": "inch",
                "temperature_unit": "fahrenheit",
                "forecast_days": 3,
                "timezone": "UTC",
            },
            timeout=20,
        )
        resp.raise_for_status()
        payload = resp.json()

        # Open-Meteo returns a single dict if only 1 coordinate, list if > 1
        if isinstance(payload, dict):
            results.append(payload)
        else:
            results.extend(payload)

    return results


def get_weather_at_time(weather_obj: dict, target_dt: datetime) -> dict:
    hourly = weather_obj.get("hourly", {})
    times = hourly.get("time", [])
    if not times:
        return {"wind_mph": 0.0, "rain_in_hr": 0.0, "snow_in_hr": 0.0, "temp_f": 60.0}

    target_utc = target_dt.astimezone(timezone.utc).replace(tzinfo=None)
    best_idx = 0
    best_diff = float("inf")

    for idx, t_str in enumerate(times):
        t_dt = datetime.fromisoformat(t_str)
        diff = abs((t_dt - target_utc).total_seconds())
        if diff < best_diff:
            best_diff = diff
            best_idx = idx

    wind = hourly.get("wind_speed_10m", [0])[best_idx] or 0.0
    rain = hourly.get("rain", [0])[best_idx] or 0.0
    snow_in = hourly.get("snowfall", [0])[best_idx] or 0.0
    temp = hourly.get("temperature_2m", [60])[best_idx] or 60.0

    return {
        "wind_mph": round(float(wind), 1),
        "rain_in_hr": round(float(rain), 3),
        "snow_in_hr": round(float(snow_in), 3),
        "temp_f": round(float(temp), 1),
    }


def extract_48h_heatmap_grid(checkpoints: list[dict], weather_objs: list[dict], start_dt: datetime, load_weight_lb: float, risk_fn) -> list[list[list[float]]]:
    """
    Returns a 49-element list (hours 0..48). Each element is a list of
    [lat, lon, intensity (0.15..1.0)] for smooth client-side Leaflet heatmap scrubbing.
    """
    from datetime import timedelta

    frames = []
    for hour in range(49):
        frame_dt = start_dt + timedelta(hours=hour)
        points = []
        for cp, w_obj in zip(checkpoints, weather_objs):
            w = get_weather_at_time(w_obj, frame_dt)
            risk = risk_fn(w["wind_mph"], w["rain_in_hr"], w["snow_in_hr"], load_weight_lb)
            # Normalize risk score (1..5) to heatmap intensity (0.15..1.0)
            intensity = round(risk["risk_score"] / 5.0, 2)
            points.append([cp["lat"], cp["lon"], intensity])
        frames.append(points)
    return frames