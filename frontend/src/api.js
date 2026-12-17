const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:8000/api";

export async function planTruckRoutes(payload) {
  const res = await fetch(`${API_BASE}/routes/plan/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || "Failed to calculate routes.");
  }
  return data;
}