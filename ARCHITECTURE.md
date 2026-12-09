# Architecture and data notes

## Purpose and non-goals

NYC Access Atlas is a local, read-only map for exploring the published locations of two NYC DOT datasets. It is an independent portfolio project. It does not evaluate ADA compliance, report current field conditions, or plan or certify accessible routes.

## Structure

```text
nyc_access_atlas/
├── README.md
├── ARCHITECTURE.md
├── .gitignore
├── backend/
│   ├── main.py
│   ├── requirements.txt
│   └── test_main.py
└── frontend/
    ├── index.html
    ├── package.json
    ├── package-lock.json
    ├── vite.config.ts
    └── src/
        ├── App.tsx
        ├── api.ts
        ├── api.test.ts
        ├── index.css
        └── main.tsx
```

## Data sources and caveats

- **Accessible Pedestrian Signals (APS), dataset `de3m-c5p4`:** [NYC Open Data source page](https://data.cityofnewyork.us/Transportation/Accessible-Pedestrian-Signal-Locations/de3m-c5p4). NYC describes devices that provide audible and vibrotactile pedestrian-signal indications; the source lists a monthly update frequency.
- **Pedestrian Ramp Locations, dataset `ufzp-rrqu`:** [NYC Open Data source page](https://data.cityofnewyork.us/Transportation/Pedestrian-Ramp-Locations/ufzp-rrqu). NYC DOT describes this as historical data, last updated in 2022, with underlying ramp collection dates in 2018–2019. DOT expressly cautions that measurements alone do not decide ADA compliance; some determinations require analysis and site inspection.

The app links these sources and states their limitations. Counts are the number of records returned for the current request, not complete system-wide impact metrics. A published point does not prove that the equipment remains present, works, complies with standards, or connects to an accessible route.

## Request flow

1. React components request the dataset list and map features through the same-origin `/api` path.
2. Vite's development proxy forwards `/api` to the FastAPI server on `localhost:8000`.
3. FastAPI allows only the configured dataset keys, caps record limits, validates bounding boxes, and requests selected columns from the public Socrata JSON endpoints.
4. The backend converts GeoJSON point coordinates into `{lat, lon, id}` features and returns source and caveat metadata for the UI.
5. Leaflet renders toggleable APS and ramp layers; map markers expose source identifiers and coordinates.

No dataset credentials or user data are used. Requests are live and uncached. The development proxy is not a production deployment configuration.

## Deliberate tradeoffs

- **No routing or accessibility score:** point data do not establish connected pedestrian paths or actual compliance.
- **Live reads, no cache:** simple and reflects source availability, but a city API outage can leave the map without updated records.
- **Record caps rather than tiles:** keeps the prototype small; at broad zoom levels dense datasets can be truncated and markers can overlap.
- Manual bounding box: allows a focused dataset query without implying route navigation; user input is limited to valid longitude/latitude ranges and ordered bounds.
- **Public source endpoints:** no credentials, cloud accounts, or paid services are required. The basemap and font are third-party network resources during development.

## Verification

Backend tests mock Socrata responses to exercise API behavior deterministically. Frontend tests cover request construction. The production frontend build runs TypeScript's project checks before bundling. These tests do not replace browser usability checks or guarantee upstream data availability.

See the exact run commands in [README.md](README.md).
