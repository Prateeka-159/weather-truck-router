import math
import requests
from django.conf import settings

api_key = settings.WEATHER_API_KEY

OSRM_URL = "https://router.project-osrm.org/route/v1/driving"


def haversine_miles(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r_miles = 3958.8
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = (
        math.sin(dphi / 2) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
    )
    return 2 * r_miles * math.asin(math.sqrt(a))


def _fetch_osrm(coords: list[tuple[float, float]], alternatives: bool = True) -> list[dict]:
    coord_str = ";".join(f"{lon},{lat}" for lat, lon in coords)
    resp = requests.get(
        f"{OSRM_URL}/{coord_str}",
        params={
            "overview": "full",
            "geometries": "geojson",
            "alternatives": "true" if alternatives else "false",
        },
        timeout=15,
    )
    resp.raise_for_status()
    return resp.json().get("routes", [])


def _offset_midpoint(origin: dict, dest: dict, side: int = 1, factor: float = 0.12) -> tuple[float, float]:
    mid_lat = (origin["lat"] + dest["lat"]) / 2
    mid_lon = (origin["lon"] + dest["lon"]) / 2
    dlat = dest["lat"] - origin["lat"]
    dlon = dest["lon"] - origin["lon"]
    # Perpendicular vector
    perp_lat = -dlon * factor * side
    perp_lon = dlat * factor * side
    return (mid_lat + perp_lat, mid_lon + perp_lon)


def get_three_routes(origin: dict, dest: dict) -> list[dict]:
    raw_routes = _fetch_osrm(
        [(origin["lat"], origin["lon"]), (dest["lat"], dest["lon"])],
        alternatives=True,
    )

    # Deduplicate by distance within 0.5%
    unique_routes = []
    seen_dists = []

    def try_add(r, label):
        dist_mi = r["distance"] / 1609.344
        if any(abs(dist_mi - s) / max(s, 1) < 0.005 for s in seen_dists):
            return False
        seen_dists.append(dist_mi)
        coords = [[lat, lon] for lon, lat in r["geometry"]["coordinates"]]
        unique_routes.append({
            "id": f"route-{len(unique_routes) + 1}",
            "name": label,
            "coordinates": coords,
            "distance_miles": round(dist_mi, 1),
            "duration_minutes": round(r["duration"] / 60.0, 1),
        })
        return True

    labels = ["Primary Highway Corridor", "Northern/Alternate Bypass", "Secondary Freight Route"]
    for idx, r in enumerate(raw_routes):
        try_add(r, labels[min(idx, 2)])
        if len(unique_routes) == 3:
            break

    # Synthesize extra routes using perpendicular midpoint detours if < 3
    for side in (1, -1, 1.8):
        if len(unique_routes) >= 3:
            break
        wp = _offset_midpoint(origin, dest, side=side, factor=0.14)
        alt = _fetch_osrm(
            [(origin["lat"], origin["lon"]), wp, (dest["lat"], dest["lon"])],
            alternatives=False,
        )
        if alt:
            try_add(alt[0], f"Alternate Corridor ({'East/North' if side > 0 else 'West/South'})")

    # Ensure strictly 3 entries if geometry is very short
    while len(unique_routes) < 3 and unique_routes:
        clone = dict(unique_routes[0])
        clone["id"] = f"route-{len(unique_routes) + 1}"
        clone["name"] = f"Backup Route {len(unique_routes) + 1}"
        unique_routes.append(clone)

    return unique_routes[:3]


def sample_checkpoints(coordinates: list[list[float]], interval_miles: float, total_duration_min: float) -> list[dict]:
    if not coordinates:
        return []

    cumulative = [0.0]
    for i in range(1, len(coordinates)):
        d = haversine_miles(
            coordinates[i - 1][0],
            coordinates[i - 1][1],
            coordinates[i][0],
            coordinates[i][1],
        )
        cumulative.append(cumulative[-1] + d)

    total_miles = cumulative[-1]
    if total_miles == 0:
        return []

    checkpoints = []
    target = 0.0
    idx = 0
    while target <= total_miles:
        while idx < len(cumulative) - 1 and cumulative[idx] < target:
            idx += 1
        fraction = target / total_miles if total_miles > 0 else 0
        checkpoints.append({
            "lat": coordinates[idx][0],
            "lon": coordinates[idx][1],
            "mile_marker": round(target, 1),
            "eta_offset_minutes": round(fraction * total_duration_min, 1),
        })
        target += interval_miles

    # Always include destination checkpoint
    if checkpoints[-1]["mile_marker"] < total_miles - 0.5:
        checkpoints.append({
            "lat": coordinates[-1][0],
            "lon": coordinates[-1][1],
            "mile_marker": round(total_miles, 1),
            "eta_offset_minutes": round(total_duration_min, 1),
        })

    return checkpoints