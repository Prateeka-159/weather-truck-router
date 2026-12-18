import requests
from django.conf import settings

api_key = settings.WEATHER_API_KEY

NOMINATIM_URL = "https://nominatim.openstreetmap.org/search"
HEADERS = {"User-Agent": "WeatherAwareTruckRouter/1.0"}


def geocode_place(query: str) -> dict:
    resp = requests.get(
        NOMINATIM_URL,
        params={"q": query, "format": "json", "limit": 1},
        headers=HEADERS,
        timeout=10,
    )
    resp.raise_for_status()
    data = resp.json()
    if not data:
        raise ValueError(f"Could not geocode location: '{query}'")
    item = data[0]
    return {
        "label": item["display_name"],
        "lat": float(item["lat"]),
        "lon": float(item["lon"]),
    }