import React, { useEffect, useRef } from "react";
import L from "leaflet";
window.L = L;
import("leaflet.heat");

export default function RouteMap({ data, activeRouteId, forecastHour }) {
  const mapEl = useRef(null);
  const mapRef = useRef(null);
  const routeLayerRef = useRef(null);
  const markerLayerRef = useRef(null);
  const heatLayerRef = useRef(null);

  useEffect(() => {
    if (mapRef.current) return;
    mapRef.current = L.map(mapEl.current, {
      center: [39.5, -98.35],
      zoom: 4,
      zoomControl: true,
    });

    L.tileLayer(
      "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
      {
        attribution: "&copy; OpenStreetMap &copy; CARTO",
        maxZoom: 18,
      }
    ).addTo(mapRef.current);

    routeLayerRef.current = L.layerGroup().addTo(mapRef.current);
    markerLayerRef.current = L.layerGroup().addTo(mapRef.current);
  }, []);

  // Draw routes & checkpoints
  useEffect(() => {
    if (!mapRef.current || !data) return;

    routeLayerRef.current.clearLayers();
    markerLayerRef.current.clearLayers();

    const bounds = L.latLngBounds([]);

    data.routes.forEach((route) => {
      const isActive = route.id === activeRouteId;
      const line = L.polyline(route.coordinates, {
        color: isActive ? "#FACC15" : route.summary.overall_color,
        weight: isActive ? 5 : 3,
        opacity: isActive ? 0.95 : 0.45,
        dashArray: route.recommended ? null : "6, 6",
      });
      line.addTo(routeLayerRef.current);
      route.coordinates.forEach((pt) => bounds.extend(pt));

      if (isActive) {
        route.checkpoints.forEach((cp) => {
          const marker = L.circleMarker([cp.lat, cp.lon], {
            radius: 6,
            fillColor: cp.risk.color,
            color: "#0A0B0D",
            weight: 1.5,
            fillOpacity: 0.95,
          });

          const overrideHtml = cp.risk.load_override_reason
            ? `<div style="color:#facc15;margin-top:4px;"><strong>Rule:</strong> ${cp.risk.load_override_reason}</div>`
            : "";

          marker.bindPopup(`
            <div style="font-size:12px;line-height:1.4;min-width:190px;">
              <strong>Mile ${cp.mile_marker} — ${cp.risk.risk_level}</strong><br/>
              ETA: ${new Date(cp.eta_iso).toLocaleString()}<br/>
              Wind: ${cp.weather.wind_mph} mph<br/>
              Rain: ${cp.weather.rain_in_hr} in/hr<br/>
              Snow: ${cp.weather.snow_in_hr} in/hr<br/>
              Temp: ${cp.weather.temp_f} °F
              ${overrideHtml}
            </div>
          `);
          marker.addTo(markerLayerRef.current);
        });
      }
    });

    if (bounds.isValid()) {
      mapRef.current.fitBounds(bounds, { padding: [50, 50] });
    }
  }, [data, activeRouteId]);

  // Update 0-48h weather heatmap smoothly on slider change
  useEffect(() => {
    if (!mapRef.current || !data?.heatmap_frames) return;
    const frame = data.heatmap_frames[forecastHour] || [];

    if (!heatLayerRef.current) {
      heatLayerRef.current = L.heatLayer(frame, {
        radius: 34,
        blur: 24,
        maxZoom: 10,
        gradient: {
          0.2: "#22c55e",
          0.4: "#facc15",
          0.6: "#f97316",
          0.8: "#ef4444",
          1.0: "#991b1b",
        },
      }).addTo(mapRef.current);
    } else {
      heatLayerRef.current.setLatLngs(frame);
    }
  }, [data, forecastHour]);

  return <div ref={mapEl} className="map-container" />;
}