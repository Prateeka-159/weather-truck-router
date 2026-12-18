# DispatchWx — Weather-Aware Truck Routing & Live Risk Telemetry

**DispatchWx** is a full-stack **React + Django** logistics decision-support platform designed to help commercial truck drivers and fleet dispatchers identify the safest freight corridor by combining **real-time hourly weather forecasts**, **load-weight rollover/hazard thresholds**, **travel time**, and **dynamic in-transit risk tracking**.

---

## Table of Contents
1. [Live Links & Demo](#live-links--demo)
2. [Problem Statement & Solution](#problem-statement--solution)
3. [Key Features & Innovations](#key-features--innovations)
4. [System Architecture & Data Flow](#system-architecture--data-flow)
5. [Risk Engine & Load-Weight Rules](#risk-engine--load-weight-rules)
6. [Route Ranking Algorithm](#route-ranking-algorithm)
7. [Tech Stack](#tech-stack)
8. [Project Structure](#project-structure)
9. [Local Setup & Installation](#local-setup--installation)
10. [Environment Variables & Security](#environment-variables--security)
11. [API Documentation](#api-documentation)
12. [Deployment Guide](#deployment-guide)
13. [Known Limitations & Future Roadmap](#known-limitations--future-roadmap)

---

## Live Links & Demo
- **Deployed Frontend:** https://<your-frontend-url> *(Add Vercel/Netlify URL)*
- **Deployed Backend API:** https://<your-backend-url>/api/health/ *(Add Render/Railway URL)*
- **Loom Walkthrough (5–10 min):** https://www.loom.com/share/<your-video-id> *(Add Loom URL)*

---

## Problem Statement & Solution
Standard consumer navigation apps optimize almost exclusively for shortest distance or fastest ETA. For heavy commercial trucks (30,000–80,000 lb), high crosswinds, freezing rain, and heavy snowfall create disproportionate safety hazards such as trailer rollovers, jackknifing, and hydroplaning.

**DispatchWx** solves this by:
1. Generating **3 distinct driving corridors** between any origin and destination.
2. Calculating the truck's **exact estimated arrival time (ETA)** at evenly spaced checkpoints (`10`, `25`, or `50` miles apart).
3. Sampling the **hourly weather forecast at each checkpoint's ETA** (rather than static current weather).
4. Escalating risk levels dynamically based on **load weight** rules.
5. Providing an **interactive 0–48h weather heatmap** and a **live remaining-path risk tracker** that evaluates only the road ahead of the truck.

---

## Key Features & Innovations

### Core Capabilities
- **3-Route Generation Engine:** Uses OpenStreetMap Nominatim for geocoding and OSRM for routing. If OSRM returns fewer than 3 alternatives, the backend automatically synthesizes distinct corridors using perpendicular midpoint detour waypoints.
- **ETA-Synchronized Weather Sampling:** Batches Open-Meteo API calls (chunked up to 50 coordinates per request) to fetch 72-hour hourly wind speed (`mph`), rainfall (`in/hr`), snowfall (`in/hr`), and temperature (`°F`).
- **Load-Aware Risk Classification:** Applies the exact weather threshold matrix plus commercial truck load-weight escalation rules at every checkpoint.
- **Interactive Map Visualization:** Built with Leaflet and OpenStreetMap tiles (zero paid API keys required), displaying route polylines, dashed alternates, and clickable checkpoint popups with full meteorological telemetry.
- **Pre-Cached 0–48h Weather Heatmap:** The backend pre-computes 49 hourly heatmap frames (`+0h` to `+48h`). The React frontend swaps frames in-memory with `leaflet.heat` for smooth 60fps scrubbing and Play/Pause animation with zero network lag.

### Differentiating Innovations
- **Live Trip Tracker (Ahead-Only Risk Analysis):**
  - Renders a **custom rotating SVG directional truck arrow** aligned to the travel bearing.
  - Visually splits the active route into **traveled path (faded gray)** and **remaining path (bright yellow)**.
  - Dynamically recalculates **Remaining Miles**, **Checkpoints Left**, **Severe/No-Travel Miles Ahead**, and **Avg Risk Ahead** strictly for checkpoints ahead of the truck.
  - Supports both **real browser GPS** (`navigator.geolocation.watchPosition`) and a **Simulate Drive** mode for walkthrough demonstrations.
- **Departure Window Optimizer:** Automatically simulates shifting departure by **`+2h`, `+4h`, `+6h`, and `+12h`** along the recommended corridor so dispatchers can see whether waiting out a storm lowers average risk and critical checkpoints.
- **Load-Rule Override Auditing:** Whenever a load-weight rule escalates a checkpoint's severity beyond weather alone, the checkpoint popup displays an explicit audit explanation (e.g., `Wind 47.2 mph + Load 35,000 lb (>30,000 lb) -> No Travel`).

---

## System Architecture & Data Flow

[ React + Vite Frontend (Leaflet / leaflet.heat) ]
                  |
                  |  POST /api/routes/plan/
                  v
       [ Django 5 + DRF Backend ]
                  |
   +--------------+--------------+----------------+
   |                             |                |
   v                             v                v
[ Nominatim ]                 [ OSRM ]      [ Open-Meteo ]
(Geocoding)              (3 Route Geometries) (Batched 72h Hourly Weather)
   |                             |                |
   +--------------+--------------+----------------+
                  |
                  v
          [ risk_engine.py ]
  - Checkpoint ETA interpolation (10 / 25 / 50 mi)
  - Weather threshold + Load-weight override rules
  - Route ranking (Safety-first hierarchy)
  - 49-frame (0-48h) heatmap grid generation
  - Departure Window Optimizer (+0h/+2h/+4h/+6h/+12h)
                  |
                  v
   [ JSON Response -> React Map & Telemetry UI ]

---

## Risk Engine & Load-Weight Rules

Each checkpoint is scored independently for wind, rain, and snow. The base risk is the **worst (highest)** of the three weather conditions.

### Weather Threshold Matrix

| Condition | Low (1) | Moderate (2) | High (3) | Severe (4) | No Travel (5) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Wind Speed (mph)** | < 25 | 25 – 34 | 35 – 44 | 45 – 54 | >= 55 |
| **Rainfall (in/hr)** | < 0.10 | 0.10 – 0.25 | 0.25 – 0.50 | 0.50 – 1.00 | > 1.00 |
| **Snowfall (in/hr)** | < 0.5 | 0.5 – 1.0 | 1.0 – 2.0 | 2.0 – 3.0 | > 3.0 |

### Load-Weight Escalation Rules
- **Wind >= 55 mph** -> **No Travel** for any load weight.
- **Wind 45–54 mph AND Load > 30,000 lb** -> Escalated to **No Travel**.
- **Wind 35–44 mph AND Load > 40,000 lb** -> Escalated to **Severe** (if not already higher).

---

## Route Ranking Algorithm

Routes are sorted using a deterministic, safety-first hierarchy in `backend/router_api/services/risk_engine.py`:

1. **Fewest `No Travel` miles**
2. **Fewest `Severe` miles**
3. **Fewest `High` miles**
4. **Lowest average risk score** (`1.00` = all Low, `5.00` = all No Travel)
5. **Shortest travel time** (tie-breaker)

---

## Tech Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend** | React 18, Vite 6 | Fast component-based SPA & build tooling |
| **Mapping** | Leaflet 1.9, `leaflet.heat` | Interactive vector polylines, markers, SVG arrow & canvas heatmap |
| **Icons** | Lucide React | Minimal UI controls (Play/Pause) |
| **Backend** | Django 5, Django REST Framework | Stateless REST API with clean service separation |
| **External APIs** | Nominatim, OSRM, Open-Meteo | Zero-key public geocoding, routing & weather services |
| **CORS & Config** | `django-cors-headers`, `python-dotenv` | Cross-origin requests & secure env configuration |

---

## Project Structure

weather-truck-router/
├── .gitignore
├── README.md
├── backend/
│   ├── requirements.txt
│   ├── manage.py
│   ├── .env.example
│   ├── config/
│   │   ├── __init__.py
│   │   ├── settings.py          # Stateless DRF config, CORS, env loading
│   │   ├── urls.py              # Root URL routing (/api/)
│   │   └── wsgi.py              # WSGI entrypoint for Gunicorn
│   └── router_api/
│       ├── __init__.py
│       ├── urls.py              # /health/ and /routes/plan/
│       ├── views.py             # API orchestration & departure optimizer
│       └── services/
│           ├── __init__.py
│           ├── geocoding.py     # Nominatim address -> (lat, lon)
│           ├── routing.py       # OSRM 3-route generator & checkpoint sampler
│           ├── weather.py       # Open-Meteo batch fetcher & 48h heatmap builder
│           └── risk_engine.py   # Threshold matrix, load rules & ranking logic
└── frontend/
    ├── package.json
    ├── vite.config.js           # React JSX transform config
    ├── index.html
    └── src/
        ├── main.jsx
        ├── index.css            # High-contrast dark dispatch UI theme
        ├── api.js               # Backend fetch client
        ├── App.jsx              # State, Live GPS, Simulate Drive & ahead-only analytics
        └── components/
            ├── ControlPanel.jsx    # Origin, destination, departure, weight, interval
            ├── RouteCards.jsx      # Ranked route cards & risk mile breakdowns
            ├── RouteMap.jsx        # Leaflet map, split polyline, rotating arrow & heatmap
            └── TimelineSlider.jsx  # 0-48h forecast scrubber & Play/Pause controls

---

## Local Setup & Installation

### Prerequisites
- **Python** 3.10+
- **Node.js** 18+ and **npm**

### 1. Clone the Repository
git clone https://github.com/Prateeka-159/weather-aware-truck-routing.git
cd weather-aware-truck-routing

### 2. Start the Django Backend
cd backend
python -m venv venv
venv\Scripts\activate          # Windows (macOS/Linux: source venv/bin/activate)
pip install -r requirements.txt
python manage.py runserver 8000

Health check: http://localhost:8000/api/health/

### 3. Start the React Frontend
Open a second terminal:
cd frontend
npm install
npm run dev

Open: http://localhost:5173

---

## Environment Variables & Security
No API keys are required to run the default build because Nominatim, OSRM, Open-Meteo, and OpenStreetMap are free public endpoints. All secrets are excluded from version control via `.gitignore`.

### Backend (`backend/.env` — optional for production)
DJANGO_SECRET_KEY=<generate-with-python-secrets-token_urlsafe>
DEBUG=False

Generate a secret key locally:
python -c "import secrets; print(secrets.token_urlsafe(50))"

### Frontend (`frontend/.env`)
VITE_API_BASE=http://localhost:8000/api

Note: Never place private third-party API keys inside `frontend/.env` because all `VITE_` variables are bundled into client-side JavaScript.

---

## API Documentation

### GET /api/health/
Returns service status: {"status": "ok", "service": "weather-aware-truck-routing"}

### POST /api/routes/plan/
Computes 3 routes, evaluates weather/load risk at each checkpoint ETA, pre-caches 49 hourly heatmap frames, and returns departure window optimizations.

Request Body:
{
  "origin": "Chicago, IL",
  "destination": "Denver, CO",
  "departure_time": "2026-12-18T18:00:00Z",
  "load_weight": 42000,
  "sample_interval": 50
}

Response Highlights:
- `origin`, `destination`: Geocoded display labels and coordinates.
- `routes`: Array of 3 routes sorted by `rank` (1 = recommended), including `coordinates`, `distance_miles`, `duration_minutes`, `summary`, and `checkpoints` (with `eta_iso`, `weather`, and `load_override_reason`).
- `heatmap_frames`: 49 arrays (0..48 hours) of `[lat, lon, normalized_intensity]`.
- `departure_suggestions`: Risk comparisons for `+0h`, `+2h`, `+4h`, `+6h`, and `+12h` departure shifts.

---

## Deployment Guide

### Backend (Render / Railway)
- Root Directory: `backend/`
- Build Command: `pip install -r requirements.txt`
- Start Command: `gunicorn config.wsgi:application --bind 0.0.0.0:$PORT`
- Environment Variables: `DJANGO_SECRET_KEY`, `DEBUG=False`

### Frontend (Vercel / Netlify)
- Root Directory: `frontend/`
- Build Command: `npm run build`
- Output Directory: `dist`
- Environment Variable: `VITE_API_BASE=https://<your-deployed-backend-url>/api`

---

## Known Limitations & Future Roadmap
- **Public API Rate Limits:** Nominatim and OSRM are free community services suitable for demos; high-traffic production fleets should switch to self-hosted OSRM/Valhalla or commercial keys stored in `backend/.env`.
- **Stateless Design:** Trip history is not persisted; adding PostgreSQL/PostGIS would enable saved fleet dispatches and historical storm playback.
- **Planned Enhancements:** Address autocomplete dropdown, road-grade/bridge-clearance constraints, and automated push alerts when a storm cell intersects an active route ahead.

---

## Author
Built by **Prateeka Eswaramoorthi**
- GitHub: https://github.com/Prateeka-159
- LinkedIn: https://linkedin.com/in/prateeka-eswaramoorthi-993184332