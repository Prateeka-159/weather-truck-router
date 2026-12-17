import React, { useEffect, useState } from "react";
import { planTruckRoutes } from "./api";
import ControlPanel from "./components/ControlPanel";
import RouteCards from "./components/RouteCards";
import RouteMap from "./components/RouteMap";
import TimelineSlider from "./components/TimelineSlider";

export default function App() {
  const [data, setData] = useState(null);
  const [activeRouteId, setActiveRouteId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [hour, setHour] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      setHour((h) => (h >= 48 ? 0 : h + 1));
    }, 550);
    return () => clearInterval(timer);
  }, [playing]);

  const handlePlan = async (payload) => {
    setLoading(true);
    setError("");
    setPlaying(false);
    setHour(0);
    try {
      const result = await planTruckRoutes(payload);
      setData(result);
      const best = result.routes.find((r) => r.recommended) || result.routes[0];
      setActiveRouteId(best?.id || null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <h1>DispatchWx</h1>
          <p>Weather-Aware Freight Route Optimizer</p>
        </div>

        <ControlPanel onSubmit={handlePlan} loading={loading} />

        {error && <div className="error-banner">{error}</div>}

        {data && (
          <>
            <RouteCards
              routes={data.routes}
              activeRouteId={activeRouteId}
              onSelect={setActiveRouteId}
            />

            <div className="optimizer-box">
              <h3>Departure Window Optimizer</h3>
              {data.departure_suggestions.map((s) => (
                <div
                  key={s.shift_hours}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    padding: "3px 0",
                    borderBottom: "1px solid #1f2228",
                  }}
                >
                  <span>+{s.shift_hours}h shift</span>
                  <span>
                    Risk {s.avg_risk_score}/5 ({s.severe_or_no_travel_checkpoints} critical)
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
      </aside>

      <main className="map-stage">
        <RouteMap
          data={data}
          activeRouteId={activeRouteId}
          forecastHour={hour}
        />

        <div className="legend">
          <div className="legend-row">
            <span className="swatch" style={{ background: "#22c55e" }} /> Low Risk
          </div>
          <div className="legend-row">
            <span className="swatch" style={{ background: "#facc15" }} /> Moderate
          </div>
          <div className="legend-row">
            <span className="swatch" style={{ background: "#f97316" }} /> High
          </div>
          <div className="legend-row">
            <span className="swatch" style={{ background: "#ef4444" }} /> Severe
          </div>
          <div className="legend-row">
            <span className="swatch" style={{ background: "#991b1b" }} /> No Travel
          </div>
        </div>

        {data && (
          <TimelineSlider
            hour={hour}
            setHour={setHour}
            playing={playing}
            setPlaying={setPlaying}
            departureTime={data.departure_time}
          />
        )}
      </main>
    </div>
  );
}