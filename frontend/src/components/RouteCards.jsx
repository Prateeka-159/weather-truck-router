import React from "react";
export default function RouteCards({ routes, activeRouteId, onSelect }) {
  if (!routes.length) return null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
      {routes.map((route) => {
        const s = route.summary;
        const hrs = Math.floor(s.duration_minutes / 60);
        const mins = Math.round(s.duration_minutes % 60);

        return (
          <div
            key={route.id}
            onClick={() => onSelect(route.id)}
            className={`route-card ${activeRouteId === route.id ? "active" : ""} ${
              route.recommended ? "recommended" : ""
            }`}
          >
            <div className="card-header">
              <div className="card-title">
                #{route.rank} {route.name}
              </div>
              {route.recommended && (
                <span className="badge" style={{ background: "#FACC15" }}>
                  Best
                </span>
              )}
            </div>

            <div style={{ fontSize: "0.74rem", color: "#9ca3af" }}>
              {route.distance_miles} mi • {hrs}h {mins}m • Overall:{" "}
              <strong style={{ color: s.overall_color }}>{s.overall_risk}</strong>
            </div>

            <div className="metrics-grid">
              <div className="metric">
                <span>No Travel</span>
                <strong style={{ color: "#991b1b" }}>{s.no_travel_miles} mi</strong>
              </div>
              <div className="metric">
                <span>Severe</span>
                <strong style={{ color: "#ef4444" }}>{s.severe_miles} mi</strong>
              </div>
              <div className="metric">
                <span>High</span>
                <strong style={{ color: "#f97316" }}>{s.high_miles} mi</strong>
              </div>
              <div className="metric">
                <span>Moderate</span>
                <strong style={{ color: "#facc15" }}>{s.moderate_miles} mi</strong>
              </div>
              <div className="metric">
                <span>Low</span>
                <strong style={{ color: "#22c55e" }}>{s.low_miles} mi</strong>
              </div>
              <div className="metric">
                <span>Avg Risk</span>
                <strong>{s.avg_risk_score}/5</strong>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}