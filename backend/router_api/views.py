from datetime import datetime, timedelta, timezone
from dateutil import parser as date_parser
from rest_framework.decorators import api_view
from rest_framework.response import Response
from rest_framework import status

from .services.geocoding import geocode_place
from .services.routing import get_three_routes, sample_checkpoints
from .services.weather import fetch_batch_weather, get_weather_at_time, extract_48h_heatmap_grid
from .services.risk_engine import evaluate_checkpoint_risk, summarize_route_risk, recommend_routes


@api_view(["GET"])
def health_check(request):
    return Response({"status": "ok", "service": "weather-aware-truck-routing"})


@api_view(["POST"])
def plan_routes(request):
    origin_text = request.data.get("origin", "").strip()
    dest_text = request.data.get("destination", "").strip()
    departure_str = request.data.get("departure_time")
    load_weight_lb = float(request.data.get("load_weight", 35000))
    sample_interval = int(request.data.get("sample_interval", 25))

    if not origin_text or not dest_text:
        return Response(
            {"error": "Both origin and destination are required."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    if sample_interval not in (10, 25, 50):
        sample_interval = 25

    try:
        departure_dt = date_parser.isoparse(departure_str) if departure_str else datetime.now(timezone.utc)
        if departure_dt.tzinfo is None:
            departure_dt = departure_dt.replace(tzinfo=timezone.utc)
    except Exception:
        departure_dt = datetime.now(timezone.utc)

    try:
        origin = geocode_place(origin_text)
        dest = geocode_place(dest_text)
        raw_routes = get_three_routes(origin, dest)
    except Exception as exc:
        return Response({"error": str(exc)}, status=status.HTTP_502_BAD_GATEWAY)

    # Sample checkpoints for all 3 routes
    all_points = []
    route_checkpoint_slices = []
    for r in raw_routes:
        cps = sample_checkpoints(r["coordinates"], sample_interval, r["duration_minutes"])
        start_idx = len(all_points)
        all_points.extend([(cp["lat"], cp["lon"]) for cp in cps])
        route_checkpoint_slices.append((r, cps, start_idx, len(all_points)))

    try:
        weather_data = fetch_batch_weather(all_points)
    except Exception as exc:
        return Response({"error": f"Weather API failed: {exc}"}, status=status.HTTP_502_BAD_GATEWAY)

    enriched_routes = []
    heatmap_frames = []

    for route, cps, start_idx, end_idx in route_checkpoint_slices:
        w_slice = weather_data[start_idx:end_idx]
        evaluated_cps = []

        for cp, w_obj in zip(cps, w_slice):
            eta_dt = departure_dt + timedelta(minutes=cp["eta_offset_minutes"])
            w = get_weather_at_time(w_obj, eta_dt)
            risk = evaluate_checkpoint_risk(
                w["wind_mph"],
                w["rain_in_hr"],
                w["snow_in_hr"],
                load_weight_lb,
            )
            evaluated_cps.append({
                **cp,
                "eta_iso": eta_dt.isoformat(),
                "weather": w,
                "risk": risk,
            })

        summary = summarize_route_risk(evaluated_cps, sample_interval, route["duration_minutes"])
        enriched_routes.append({
            **route,
            "checkpoints": evaluated_cps,
            "summary": summary,
        })

    ranked_routes = recommend_routes(enriched_routes)

    # Build 0-48h heatmap frames using combined checkpoints across all routes
    all_cps_flat = []
    for r in ranked_routes:
        all_cps_flat.extend(r["checkpoints"])
    heatmap_frames = extract_48h_heatmap_grid(
        [cp for _, cps, _, _ in route_checkpoint_slices for cp in cps],
        weather_data,
        departure_dt,
        load_weight_lb,
        evaluate_checkpoint_risk,
    )

    # Smart Departure Optimizer: test +2h, +4h, +6h, +12h on recommended route
    best_route_cps, best_route_w = route_checkpoint_slices[0][1], weather_data[
        route_checkpoint_slices[0][2] : route_checkpoint_slices[0][3]
    ]
    departure_suggestions = []
    for shift_h in (0, 2, 4, 6, 12):
        test_dt = departure_dt + timedelta(hours=shift_h)
        scores = []
        severe_or_nt = 0
        for cp, w_obj in zip(best_route_cps, best_route_w):
            eta = test_dt + timedelta(minutes=cp["eta_offset_minutes"])
            w = get_weather_at_time(w_obj, eta)
            rk = evaluate_checkpoint_risk(w["wind_mph"], w["rain_in_hr"], w["snow_in_hr"], load_weight_lb)
            scores.append(rk["risk_score"])
            if rk["risk_level"] in ("Severe", "No Travel"):
                severe_or_nt += 1
        departure_suggestions.append({
            "shift_hours": shift_h,
            "departure_iso": test_dt.isoformat(),
            "avg_risk_score": round(sum(scores) / max(len(scores), 1), 2),
            "severe_or_no_travel_checkpoints": severe_or_nt,
        })

    return Response({
        "origin": origin,
        "destination": dest,
        "departure_time": departure_dt.isoformat(),
        "load_weight_lb": load_weight_lb,
        "sample_interval_miles": sample_interval,
        "routes": ranked_routes,
        "heatmap_frames": heatmap_frames,
        "departure_suggestions": departure_suggestions,
    })