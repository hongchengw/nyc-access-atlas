# NYC Access Atlas

Interactive map for exploring NYC pedestrian accessibility datasets.

## Quick start

**Requirements:** Python 3.9+ and Node.js 18+.

In one terminal, start the API:

```bash
cd backend
python -m venv .venv
source .venv/bin/activate       # Windows: .venv\\Scripts\\activate
python -m pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

In a second terminal, start the map:

```bash
cd frontend
npm install
npm run dev
```

Open <http://localhost:5173>. Vite forwards `/api` requests to the Python API on port 8000. NYC Open Data and the map basemap require an internet connection. No account, password, or API key is needed.

## What the map shows

The map displays source locations from these NYC Department of Transportation datasets:

| Layer | Dataset | What the published source says |
|---|---|---|
| Accessible Pedestrian Signals | [NYC Open Data: de3m-c5p4](https://data.cityofnewyork.us/Transportation/Accessible-Pedestrian-Signal-Locations/de3m-c5p4) | Audible and vibrotactile pedestrian-signal locations; dataset marked monthly. |
| Pedestrian Ramps | [NYC Open Data: ufzp-rrqu](https://data.cityofnewyork.us/Transportation/Pedestrian-Ramp-Locations/ufzp-rrqu) | Surveyed ramp locations; records were collected in 2018–2019 and the source is marked historical. |

You can toggle layers and focus the map on a bounding box. Selecting a point shows its source identifier and coordinates. Source links, collection/update caveats, and limitations are included in the app.

> **Important:** Locations on this map do not establish current condition, ADA compliance, or that a complete accessible route exists. NYC DOT specifically says ramp measurements alone are not a compliance determination; some locations require further analysis and site inspection. This is a data-exploration demo, not an accessibility certification, route planner, or substitute for official information.

## How it works

- **Frontend:** React and TypeScript render an interactive Leaflet map. Vite serves the development app and proxies `/api` requests to FastAPI.
- **Backend:** FastAPI queries NYC Open Data's public Socrata API, validates request bounds, extracts coordinates, and returns a small JSON feature format. The backend applies per-dataset record limits.
- **Data freshness:** Data are requested live; the prototype does not cache them. Availability, coverage, and freshness depend on the city datasets. See the linked source pages for the latest metadata.
- **No secrets:** The project uses public endpoints without API keys or user accounts.

More implementation choices and tradeoffs are documented in [`ARCHITECTURE.md`](ARCHITECTURE.md).

## Tests and production build

```bash
# Backend tests (from backend/, with its virtual environment active)
pytest -q

# Frontend tests and production build (from frontend/)
npm test
npm run build
```

## Current limitations

- Bounding-box search validates coordinate ranges and ordering before querying Socrata.
- The map makes live upstream requests and has no cache or offline mode.
- Points are displayed individually; high-density areas may become crowded.
- No accessibility scoring, compliance assessment, or routing is attempted.

NYC Access Atlas is an independent portfolio project. It is not affiliated with NYC DOT.
