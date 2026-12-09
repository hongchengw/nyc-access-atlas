import pytest
from fastapi.testclient import TestClient
from unittest.mock import patch, AsyncMock
from main import app

client = TestClient(app)

MOCK_APS = [
    {
        "the_geom": {"type": "Point", "coordinates": [-73.97, 40.72]},
        "location": "Test St and 1 Ave",
    },
]

MOCK_RAMPS = [
    {
        "the_geom": {"type": "Point", "coordinates": [-73.97, 40.72]},
        "rampid": "1001",
        "cornerid": "2001",
    },
]


class FakeResp:
    def raise_for_status(self):
        pass
    def json(self):
        return self._data
    def __init__(self, data):
        self._data = data


async def async_mock_get(url, **kwargs):
    if "de3m-c5p4" in url:
        return FakeResp(MOCK_APS)
    elif "ufzp-rrqu" in url:
        return FakeResp(MOCK_RAMPS)
    return FakeResp({"error": "not found"})


@pytest.fixture(autouse=True)
def mock_socrata():
    with patch("main.CLIENT.get", side_effect=async_mock_get):
        yield


def test_health():
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


def test_list_datasets():
    r = client.get("/datasets")
    assert r.status_code == 200
    data = r.json()
    assert any(d["key"] == "aps" for d in data)
    assert any(d["key"] == "ramps" for d in data)


def test_get_aps():
    r = client.get("/data/aps", params={"limit": 10})
    assert r.status_code == 200
    data = r.json()
    assert data["dataset_key"] == "aps"
    assert "features" in data
    assert data["count"] >= 1
    assert data["disclaimer"]
    assert data["coverage_note"]


def test_get_ramps():
    r = client.get("/data/ramps", params={"limit": 10})
    assert r.status_code == 200
    data = r.json()
    assert data["dataset_key"] == "ramps"
    assert "features" in data
    assert data["count"] >= 1


def test_unknown_dataset():
    r = client.get("/data/nope")
    assert r.status_code == 200
    assert "error" in r.json()


def test_meta():
    r = client.get("/meta/aps")
    assert r.status_code == 200
    meta = r.json()
    assert meta["key"] == "aps"
    assert "disclaimer" in meta
    assert "coverage_note" in meta


def test_bbox_filter():
    r = client.get("/data/aps", params={"bbox": "-74.02,40.70,-73.97,40.72", "limit": 5})
    assert r.status_code == 200
    data = r.json()
    assert "features" in data
    for f in data["features"]:
        assert -74.02 <= f["lon"] <= -73.97
        assert 40.70 <= f["lat"] <= 40.72


def test_invalid_bbox():
    r = client.get("/data/aps", params={"bbox": "bad,coords"})
    assert r.status_code == 200
    assert "error" in r.json()


def test_coords_extraction():
    from main import extract_coords
    lat, lon, rid = extract_coords({"the_geom": {"type": "Point", "coordinates": [-73.99, 40.73]}, "location": "Test St and 1 Ave"}, "aps")
    assert abs(lat - 40.73) < 1e-6
    assert abs(lon - (-73.99)) < 1e-6
    assert rid == "Test St and 1 Ave"

    lat, lon, rid = extract_coords({"the_geom": {"type": "Point", "coordinates": [-73.98, 40.71]}, "rampid": "1001"}, "ramps")
    assert abs(lat - 40.71) < 1e-6
    assert abs(lon - (-73.98)) < 1e-6
    assert rid == "1001"
