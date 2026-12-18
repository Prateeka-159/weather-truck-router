import React, { useEffect, useRef } from "react";
import L from "leaflet";

window.L = L;

function calcBearing(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const toDeg = (rad) => (rad * 180) / Math.PI;
  const dLon = toRad(lon2 - lon1);
  const y = Math.sin(dLon) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLon);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

function createArrowIcon(headingDeg) {
  return L.divIcon({
    className: "truck-arrow-icon",
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    html: `
      <div style="
        transform: rotate(${headingDeg}deg);
        width: 28px;
        height: 28px;
        display: flex;
        align-items: center;
        justify-content: center;
        filter: drop-shadow(0 0 6px rgba(250, 204, 21, 0.8));
      ">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="#FACC15" stroke="#0A0B0D" stroke-width="2">
          <polygon points="12,2 20,21 12,17 4,21" />
        </svg>
      </div>
    `,
  });
}

export default function RouteMap({
  data,
  activeRouteId,
  forecastHour,
  currentCoordIndex,
  livePosition,
}) {
  const mapEl = useRef(null);
  const mapRef = useRef(null);
  const routeLayerRef = useRef(null);
  const markerLayerRef = useRef(null);
  const arrowMarkerRef = useRef(null);
  const heatLayerRef = useRef(null);

  useEffect(() => {
    if (mapRef.current) return;
    mapRef.current = L.map(mapEl.current, {
      center: [39.5, -98.35],
      zoom: 4,
      zoomControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 18,
    }).addTo(mapRef.current);

    routeLayerRef.current = L.layerGroup().addTo(mapRef.current);
    markerLayerRef.current = L.layerGroup().addTo(mapRef.current);
  }, []);

  // Draw routes, split past vs remaining path, and render checkpoints ahead
  useEffect(() => {
    if (!mapRef.current || !data) return;

    routeLayerRef.current.clearLayers();
    markerLayerRef.current.clearLayers();

    const bounds = L.latLngBounds([]);

    data.routes.forEach((route) => {
      const isActive = route.id === activeRouteId;

      if (!isActive) {
        L.polyline(route.coordinates, {
          color: route.summary.overall_color,
          weight: 3,
          opacity: 0.35,
          dashArray: "6, 6",
        }).addTo(routeLayerRef.current);
        route.coordinates.forEach((pt) => bounds.extend(pt));
        return;
      }

      const coords = route.coordinates;
      const splitIdx = Math.min(Math.max(currentCoordIndex, 0), coords.length - 1);

      // Traveled (past) path in muted gray
      if (splitIdx > 0) {
        L.polyline(coords.slice(0, splitIdx + 1), {
          color: "#6b7280",
          weight: 4,
          opacity: 0.55,
          dashArray: "4, 6",
        }).addTo(routeLayerRef.current);
      }

      // Remaining (future) path in bright yellow
      if (splitIdx < coords.length - 1) {
        L.polyline(coords.slice(splitIdx), {
          color: "#FACC15",
          weight: 5,
          opacity: 0.95,
        }).addTo(routeLayerRef.current);
      }

      coords.forEach((pt) => bounds.extend(pt));

      // Calculate approximate miles already traveled
      const progressRatio = coords.length > 1 ? splitIdx / (coords.length - 1) : 0;
      const currentMile = progressRatio * route.distance_miles;

      // Render checkpoints (dim past ones, highlight remaining ones)
      route.checkpoints.forEach((cp) => {
        const isPast = cp.mile_marker < currentMile;
        const marker = L.circleMarker([cp.lat, cp.lon], {
          radius: isPast ? 4 : 6,
          fillColor: isPast ? "#4b5563" : cp.risk.color,
          color: "#0A0B0D",
          weight: 1.5,
          fillOpacity: isPast ? 0.45 : 0.95,
        });

        const overrideHtml = cp.risk.load_override_reason
          ? `<div style="color:#facc15;margin-top:4px;"><strong>Rule:</strong> ${cp.risk.load_override_reason}</div>`
          : "";

        marker.bindPopup(`
          <div style="font-size:12px;line-height:1.4;min-width:190px;">
            <strong>Mile ${cp.mile_marker} — ${cp.risk.risk_level} ${isPast ? "(Passed)" : "(Ahead)"}</strong><br/>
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
    });

    // Only fit bounds when route changes (not on every arrow step)
    if (bounds.isValid() && currentCoordIndex === 0 && !livePosition) {
      mapRef.current.fitBounds(bounds, { padding: [50, 50] });
    }
  }, [data, activeRouteId, currentCoordIndex]);

  // Update rotating truck arrow marker
  useEffect(() => {
    if (!mapRef.current || !data) return;
    const activeRoute = data.routes.find((r) => r.id === activeRouteId);
    if (!activeRoute || !activeRoute.coordinates.length) return;

    const coords = activeRoute.coordinates;
    const idx = Math.min(Math.max(currentCoordIndex, 0), coords.length - 1);
    const nextIdx = Math.min(idx + 1, coords.length - 1);

    const pos = livePosition ? [livePosition.lat, livePosition.lon] : coords[idx];
    const heading =
      livePosition?.heading != null
        ? livePosition.heading
        : calcBearing(coords[idx][0], coords[idx][1], coords[nextIdx][0], coords[nextIdx][1]);

    if (!arrowMarkerRef.current) {
      arrowMarkerRef.current = L.marker(pos, {
        icon: createArrowIcon(heading),
        zIndexOffset: 1000,
      }).addTo(mapRef.current);
    } else {
      arrowMarkerRef.current.setLatLng(pos);
      arrowMarkerRef.current.setIcon(createArrowIcon(heading));
    }
  }, [data, activeRouteId, currentCoordIndex, livePosition]);

  // Update 0-48h weather heatmap smoothly on slider change
  useEffect(() => {
    if (!mapRef.current || !data?.heatmap_frames) return;
    const frame = data.heatmap_frames[forecastHour] || [];
    let cancelled = false;

    const applyHeat = async () => {
      if (typeof L.heatLayer !== "function") {
        await import("leaflet.heat");
      }
      if (cancelled || typeof L.heatLayer !== "function") return;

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
    };

    applyHeat();
    return () => {
      cancelled = true;
    };
  }, [data, forecastHour]);

  return <div ref={mapEl} className="map-container" />;
}