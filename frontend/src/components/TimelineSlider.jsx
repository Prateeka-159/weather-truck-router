import React from "react";
import { Pause, Play } from "lucide-react";

export default function TimelineSlider({
  hour,
  setHour,
  playing,
  setPlaying,
  departureTime,
}) {
  const forecastDate = departureTime
    ? new Date(new Date(departureTime).getTime() + hour * 3600 * 1000)
    : null;

  return (
    <div className="slider-bar">
      <button
        className="btn-primary"
        style={{ padding: "7px 10px", display: "flex", alignItems: "center", gap: 6 }}
        onClick={() => setPlaying((p) => !p)}
      >
        {playing ? <Pause size={14} /> : <Play size={14} />}
        {playing ? "Pause" : "Play"}
      </button>

      <div style={{ minWidth: 115, fontSize: "0.78rem" }}>
        <strong style={{ color: "#FACC15" }}>+{hour}h Forecast</strong>
        <div style={{ fontSize: "0.68rem", color: "#9ca3af" }}>
          {forecastDate ? forecastDate.toLocaleString() : "0-48h Heatmap"}
        </div>
      </div>

      <input
        type="range"
        min={0}
        max={48}
        value={hour}
        onChange={(e) => setHour(Number(e.target.value))}
      />
    </div>
  );
}