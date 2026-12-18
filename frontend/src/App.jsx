import React, { useEffect, useMemo, useRef, useState } from "react";
import { planTruckRoutes } from "./api";
import ControlPanel from "./components/ControlPanel";
import RouteCards from "./components/RouteCards";
import RouteMap from "./components/RouteMap";
import TimelineSlider from "./components/TimelineSlider";

function findNearestCoordIndex(coords, lat, lon) {
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < coords.length; i++) {
    const dLat = coords[i][0] - lat;
    const dLon = coords[i][1] - lon;
    const d = dLat * dLat + dLon * dLon;
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export default function App() {
  const [data, setData] = useState(null);
  const [activeRouteId, setActiveRouteId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [hour, setHour] = useState(0);
  const [playing, setPlaying] = useState(false);

  // Live navigation & simulation state
  const [currentCoordIndex, setCurrentCoordIndex] = useState(0);
  const [simulating, setSimulating] = useState(false);
  const [gpsActive, setGpsActive] = useState(false);
  const [livePosition, setLivePosition] = useState(null);
  const watchIdRef = useRef(null);

  const activeRoute = useMemo(
    () => data?.routes?.find((r) => r.id === activeRouteId) || null,
    [data, activeRouteId]
  );

  // Heatmap playback timer
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      setHour((h) => (h >= 48 ? 0 : h + 1));
    }, 550);
    return () => clearInterval(timer);
  }, [playing]);

  // Simulate Drive animation
  useEffect(() => {
    if (!simulating || !activeRoute) return;
    const total = activeRoute.coordinates.length;
    const step = Math.max(1, Math.floor(total / 400));
    const timer = setInterval(() => {
      setCurrentCoordIndex((idx) => {
        if (idx + step >= total - 1) {
          setSimulating(false);
          return total - 1;
        }
        return idx + step;
      });
    }, 350);
    return () => clearInterval(timer);
  }, [simulating, activeRoute]);

  // Cleanup Live GPS on unmount
  useEffect(() => {
    return () => {
      if (watchIdRef.current != null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const toggleLiveGps = () => {
    if (!navigator.geolocation) {
      setError("Geolocation is not supported in this browser.");
      return;
    }
    if (gpsActive) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
      setGpsActive(false);
      setLivePosition(null);
      return;
    }
    setSimulating(false);
    setGpsActive(true);
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude, longitude, heading } = pos.coords;
        setLivePosition({ lat: latitude, lon: longitude, heading });
        if (activeRoute) {
          const nearest = findNearestCoordIndex(activeRoute.coordinates, latitude, longitude);
          setCurrentCoordIndex(nearest);
        }
      },
      (err) => {
        setError(`GPS error: ${err.message}`);
        setGpsActive(false);
      },
      { enableHighAccuracy: true, maximumAge: 3000 }
    );
  };

  const handlePlan = async (payload) => {
    setLoading(true);
    setError("");
    setPlaying(false);
    setSimulating(false);
    setCurrentCoordIndex(0);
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

  // Analyze ONLY the remaining checkpoints ahead of the truck arrow
  const remainingStats = useMemo(() => {
    if (!activeRoute || !activeRoute.checkpoints.length) return null;
    const totalCoords = activeRoute.coordinates.length;
    const progress = totalCoords > 1 ? currentCoordIndex / (totalCoords - 1) : 0;
    const currentMile = progress * activeRoute.distance_miles;
    const remainingMiles = Math.max(0, activeRoute.distance_miles - currentMile);
    const interval = data?.sample_interval_miles || 25;

    const ahead = activeRoute.checkpoints.filter((cp) => cp.mile_marker >= currentMile);
    const counts = { Low: 0, Moderate: 0, High: 0, Severe: 0, "No Travel": 0 };
    let scoreSum = 0;

    ahead.forEach((cp) => {
      counts[cp.risk.risk_level] = (counts[cp.risk.risk_level] || 0) + 1;
      scoreSum += cp.risk.risk_score;
    });

    const avgRisk = ahead.length ? (scoreSum / ahead.length).toFixed(2) : "1.00";

    return {
      currentMile: currentMile.toFixed(1),
      remainingMiles: remainingMiles.toFixed(1),
      checkpointsLeft: ahead.length,
      avgRisk,
      noTravelMi: counts["No Travel"] * interval,
      severeMi: counts.Severe * interval,
      highMi: counts.High * interval,
      moderateMi: counts.Moderate * interval,
    };
  }, [activeRoute, currentCoordIndex, data]);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <h1>DispatchWx</h1>
          <p>Weather-Aware Freight Route Optimizer</p>
        </div>

        <ControlPanel onSubmit={handlePlan} loading={loading} />

        {error && <div className="error-banner">{error}</div>}

        {data && activeRoute && (
          <>
            <div className="optimizer-box">
              <h3>Live Trip Tracker (Ahead Only)</h3>
              <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
                <button
                  className="btn-primary"
                  style={{ flex: 1, padding: "7px 8px", fontSize: "0.7rem" }}
                  onClick={() => {
                    setGpsActive(false);
                    if (currentCoordIndex >= activeRoute.coordinates.length - 1) {
                      setCurrentCoordIndex(0);
                    }
                    setSimulating((s) => !s);
                  }}
                >
                  {simulating ? "Pause Drive" : "Simulate Drive"}
                </button>
                <button
                  className="btn-primary"
                  style={{
                    flex: 1,
                    padding: "7px 8px",
                    fontSize: "0.7rem",
                    background: gpsActive ? "#22c55e" : "#262930",
                    color: gpsActive ? "#0a0b0d" : "#f5f5f5",
                  }}
                  onClick={toggleLiveGps}
                >
                  {gpsActive ? "Stop GPS" : "Use Live GPS"}
                </button>
              </div>

              {remainingStats && (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, fontSize: "0.72rem" }}>
                  <div>Remaining: <strong>{remainingStats.remainingMiles} mi</strong></div>
                  <div>Avg Risk Ahead: <strong style={{ color: "#facc15" }}>{remainingStats.avgRisk}/5</strong></div>
                  <div>Checkpoints Left: <strong>{remainingStats.checkpointsLeft}</strong></div>
                  <div>Severe/NT Ahead: <strong style={{ color: "#ef4444" }}>{remainingStats.severeMi + remainingStats.noTravelMi} mi</strong></div>
                </div>
              )}
            </div>

            <RouteCards
              routes={data.routes}
              activeRouteId={activeRouteId}
              onSelect={(id) => {
                setActiveRouteId(id);
                setCurrentCoordIndex(0);
                setSimulating(false);
              }}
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
          currentCoordIndex={currentCoordIndex}
          livePosition={livePosition}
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