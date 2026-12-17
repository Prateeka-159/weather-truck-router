import React, { useState } from "react";

export default function ControlPanel({ onSubmit, loading }) {
  const defaultDeparture = new Date(Date.now() + 3600 * 1000)
    .toISOString()
    .slice(0, 16);

  const [origin, setOrigin] = useState("Chicago, IL");
  const [destination, setDestination] = useState("Denver, CO");
  const [departureTime, setDepartureTime] = useState(defaultDeparture);
  const [loadWeight, setLoadWeight] = useState(42000);
  const [sampleInterval, setSampleInterval] = useState(50);

  const handleForm = (e) => {
    e.preventDefault();
    onSubmit({
      origin,
      destination,
      departure_time: new Date(departureTime).toISOString(),
      load_weight: Number(loadWeight),
      sample_interval: Number(sampleInterval),
    });
  };

  return (
    <form className="form-grid" onSubmit={handleForm}>
      <div className="field">
        <label>Origin</label>
        <input
          value={origin}
          onChange={(e) => setOrigin(e.target.value)}
          placeholder="City, State"
          required
        />
      </div>

      <div className="field">
        <label>Destination</label>
        <input
          value={destination}
          onChange={(e) => setDestination(e.target.value)}
          placeholder="City, State"
          required
        />
      </div>

      <div className="field">
        <label>Departure Date & Time</label>
        <input
          type="datetime-local"
          value={departureTime}
          onChange={(e) => setDepartureTime(e.target.value)}
          required
        />
      </div>

      <div className="row-2">
        <div className="field">
          <label>Load Weight (lb)</label>
          <input
            type="number"
            min="1000"
            max="80000"
            step="500"
            value={loadWeight}
            onChange={(e) => setLoadWeight(e.target.value)}
            required
          />
        </div>

        <div className="field">
          <label>Sample Interval</label>
          <select
            value={sampleInterval}
            onChange={(e) => setSampleInterval(e.target.value)}
          >
            <option value={10}>10 miles</option>
            <option value={25}>25 miles</option>
            <option value={50}>50 miles</option>
          </select>
        </div>
      </div>

      <button className="btn-primary" type="submit" disabled={loading}>
        {loading ? "Analyzing Routes & Weather..." : "Analyze Safest Routes"}
      </button>
    </form>
  );
}