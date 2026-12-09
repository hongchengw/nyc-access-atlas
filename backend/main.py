from fastapi import FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware
from httpx import AsyncClient
from datetime import datetime, timezone

app = FastAPI(
    title="NYC Access Atlas API",
    description="Backend for NYC pedestrian accessibility data explorer.",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

SODA_BASE = "https://data.cityofnewyork.us/resource"
CLIENT = AsyncClient(timeout=30.0)

# Real NYC Open Data dataset identifiers.
# These datasets expose coordinates via the_geom GeoJSON Point
# and/or dedicated point_x/point_y or latitude/longitude fields.
DATASETS = {
    "aps": {
        "id": "de3m-c5p4",
        "label": "Accessible Pedestrian Signals (APS)",
        "description": (
            "Locations of Accessible Pedestrian Signals (APS) — audible and vibro-tactile "
            "crosswalk signals installed by NYC DOT to assist blind or low-vision pedestrians."
        ),
        "source_url": "https://data.cityofnewyork.us/Transportation/Accessible-Pedestrian-Signal-Locations/de3m-c5p4",
        "select": "the_geom,location,point_x,point_y,date_insta,boroname",
    },
    "ramps": {
        "id": "ufzp-rrqu",
        "label": "Pedestrian Ramps",
        "description": (
            "Corner pedestrian ramp locations as surveyed or constructed by NYC DOT. "
            "A recorded ramp location does not guarantee full ADA compliance or "
            "a fully accessible crossing at that corner."
        ),
        "source_url": "https://data.cityofnewyork.us/Transportation/Pedestrian-Ramp-Locations/ufzp-rrqu",
        "select": "the_geom,rampid,cornerid,borough,stname1,geocyclora,curb_reveal",
    },
}

LIMITS = {
    "aps": 8000,
    "ramps": 25000,
}


def extract_coords(row: dict, dataset_key: str):
    """Return (lat, lon, id) from a Socrata GeoJSON row or fallback numeric fields."""
    geom = row.get("the_geom") or {}
    coords = geom.get("coordinates")
    if isinstance(coords, list) and len(coords) >= 2:
        lon, lat = coords[0], coords[1]
        try:
            lat_f = float(lat)
            lon_f = float(lon)
        except (TypeError, ValueError):
            return None, None, None
        else:
            record_id = None
            if dataset_key == "aps":
                record_id = row.get("location")
            elif dataset_key == "ramps":
                record_id = row.get("rampid") or row.get("cornerid")
            return lat_f, lon_f, record_id
    for lat_key in ("latitude", "point_y", "lat"):
        for lon_key in ("longitude", "point_x", "lon"):
            try:
                lat = row.get(lat_key)
                lon = row.get(lon_key)
                if lat is not None and lon is not None:
                    return float(lat), float(lon), None
            except (TypeError, ValueError):
                continue
    return None, None, None


@app.get("/health")
async def health():
    return {"status": "ok", "time": datetime.now(timezone.utc).isoformat()}


@app.get("/datasets")
async def list_datasets():
    return [
        {
            "key": k,
            "label": v["label"],
            "description": v["description"],
            "source_url": v["source_url"],
        }
        for k, v in DATASETS.items()
    ]


@app.get("/data/{dataset_key}")
async def get_dataset(
    dataset_key: str,
    bbox: str = Query(
        default=None,
        description="Bounding box: minLon,minLat,maxLon,maxLat",
    ),
    limit: int = Query(default=2000, ge=1, le=25000),
):
    if dataset_key not in DATASETS:
        return {"error": f"Unknown dataset: {dataset_key}"}

    ds = DATASETS[dataset_key]
    cap = LIMITS.get(dataset_key, 25000)
    if limit > cap:
        limit = cap

    params = {
        "$limit": limit,
        "$select": ds.get("select", "the_geom,location"),
        "$where": "the_geom IS NOT NULL",
    }

    if bbox:
        try:
            parts = [x.strip() for x in bbox.split(",")]
            min_lon, min_lat, max_lon, max_lat = [float(x) for x in parts]
        except Exception:
            return {"error": "Invalid bbox. Use: minLon,minLat,maxLon,maxLat"}
        if not (
            -180 <= min_lon <= 180
            and -90 <= min_lat <= 90
            and -180 <= max_lon <= 180
            and -90 <= max_lat <= 90
            and min_lon <= max_lon
            and min_lat <= max_lat
        ):
            return {"error": "Invalid bbox. Use: minLon,minLat,maxLon,maxLat"}
        spatial = (
            f"within_box(the_geom, {min_lat}, {min_lon}, {max_lat}, {max_lon})"
        )
        params["$where"] = f"({params['$where']}) AND {spatial}"

    url = f"{SODA_BASE}/{ds['id']}.json"

    try:
        resp = await CLIENT.get(url, params=params)
        resp.raise_for_status()
        rows = resp.json()
    except Exception as e:
        return {"error": f"Upstream fetch failed: {e}"}

    features = []
    for row in rows:
        lat, lon, record_id = extract_coords(row, dataset_key)
        if lat is None or lon is None:
            continue
        try:
            features.append(
                {
                    "lat": lat,
                    "lon": lon,
                    "id": record_id,
                }
            )
        except (TypeError, ValueError):
            continue

    return {
        "dataset": ds["label"],
        "dataset_key": dataset_key,
        "source_url": ds["source_url"],
        "description": ds["description"],
        "count": len(features),
        "features": features,
        "disclaimer": (
            "These data show known equipment or assessed ramp locations. "
            "They do not guarantee ADA compliance, current condition, or that a "
            "complete accessible route exists between two points."
        ),
        "coverage_note": (
            "Coverage and collection dates vary by dataset and location. The ramp "
            "records were captured in 2018–2019 and this dataset is marked historical; "
            "the APS dataset is updated monthly. Check each source page for details."
        ),
    }


@app.get("/meta/{dataset_key}")
async def dataset_meta(dataset_key: str):
    if dataset_key not in DATASETS:
        return {"error": f"Unknown dataset: {dataset_key}"}
    ds = DATASETS[dataset_key]
    return {
        "key": dataset_key,
        "label": ds["label"],
        "description": ds["description"],
        "source_url": ds["source_url"],
        "socrata_uid": ds["id"],
        "api_endpoint": f"{SODA_BASE}/{ds['id']}.json",
        "disclaimer": (
            "These data show known equipment or assessed ramp locations. "
            "They do not guarantee ADA compliance, current condition, or that a "
            "complete accessible route exists between two points."
        ),
        "coverage_note": (
            "Coverage and collection dates vary by dataset and location. The ramp "
            "records were captured in 2018–2019 and this dataset is marked historical; "
            "the APS dataset is updated monthly. Check each source page for details."
        ),
    }
