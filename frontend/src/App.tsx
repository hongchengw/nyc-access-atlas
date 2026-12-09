import { useState, useEffect, useCallback } from 'react'
import { MapContainer, TileLayer, CircleMarker, Popup, useMap } from 'react-leaflet'
import L from 'leaflet'
import { fetchData, fetchMeta, fetchDatasets, DatasetResponse, MetaResponse, Feature } from './api'

// Fix default marker icon issue in some bundlers
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

const NYC_CENTER: [number, number] = [40.7128, -74.0060];
const DEFAULT_ZOOM = 12;
const INITIAL_LIMIT = 3000;

function BboxUpdater({ bbox, onBboxChange }: { bbox: string | null; onBboxChange: (b: string) => void }) {
  const map = useMap();
  useEffect(() => {
    if (!bbox) return;
    const [minLon, minLat, maxLon, maxLat] = bbox.split(',').map(Number);
    if (!isNaN(minLon)) {
      map.fitBounds([[minLat, minLon], [maxLat, maxLon]], { maxZoom: 16, padding: [30, 30] });
    }
  }, [bbox]);
  return null;
}

function DatasetLoader({
  datasetKey,
  enabled,
  onData,
  onMeta,
  limit,
  bbox
}: {
  datasetKey: string;
  enabled: boolean;
  onData: (r: DatasetResponse) => void;
  onMeta: (r: MetaResponse) => void;
  limit: number;
  bbox: string | null;
}) {
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!enabled) {
      setLoaded(false);
      return;
    }
    let cancelled = false;
    setLoaded(false);
    Promise.all([
      fetchData(datasetKey, { limit, bbox: bbox ?? undefined }),
      fetchMeta(datasetKey),
    ]).then(([data, meta]) => {
      if (cancelled) return;
      onData(data);
      onMeta(meta);
      setLoaded(true);
    }).catch(() => {
      if (!cancelled) setLoaded(true);
    });
    return () => { cancelled = true; };
  }, [datasetKey, enabled, limit, bbox]);

  return null;
}

export default function App() {
  const [datasets, setDatasets] = useState<{key: string; label: string; source_url: string}[]>([]);
  const [activeLayers, setActiveLayers] = useState<Record<string, boolean>>({ aps: true, ramps: true });
  const [data, setData] = useState<Record<string, DatasetResponse>>({});
  const [meta, setMeta] = useState<Record<string, MetaResponse>>({});
  const [loading, setLoading] = useState(true);
  const [searchBbox, setSearchBbox] = useState('');
  const [appliedBbox, setAppliedBbox] = useState<string | null>(null);
  const [selectedCount, setSelectedCount] = useState<Record<string, number>>({});
  const [showInfo, setShowInfo] = useState(false);
  const [zoom, setZoom] = useState(DEFAULT_ZOOM);

  // Responsive limit based on zoom
  const limit = zoom < 13 ? 1500 : zoom < 15 ? 4000 : INITIAL_LIMIT;

  useEffect(() => {
    fetchDatasets()
      .then(d => { setDatasets(d); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  const handleData = useCallback((key: string) => (r: DatasetResponse) => {
    setData(prev => ({ ...prev, [key]: r }));
    setSelectedCount(prev => ({ ...prev, [key]: r.count }));
  }, []);

  const handleMeta = useCallback((key: string) => (r: MetaResponse) => {
    setMeta(prev => ({ ...prev, [key]: r }));
  }, []);

  const toggleLayer = (key: string) => {
    setActiveLayers(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const handleBboxSearch = () => {
    const parts = searchBbox.split(',').map(s => s.trim()).filter(Boolean);
    if (parts.length === 4) {
      setAppliedBbox(parts.join(','));
    }
  };

  const clearBbox = () => {
    setSearchBbox('');
    setAppliedBbox(null);
  };

  const layerColors: Record<string, string> = {
    aps: '#38bdf8',      // sky-400
    ramps: '#f472b6',    // pink-400
  };

  return (
    <div className="h-screen w-screen flex flex-col relative overflow-hidden bg-slate-950">
      {/* Header */}
      <header className="absolute top-0 left-0 right-0 z-[1000] pointer-events-none">
        <div className="flex items-start justify-between p-4">
          {/* Title card */}
          <div className="pointer-events-auto bg-slate-900/90 backdrop-blur-md border border-slate-700 rounded-xl px-4 py-3 shadow-2xl max-w-md">
            <h1 className="text-lg font-bold text-white tracking-tight leading-tight">
              NYC Access Atlas
            </h1>
            <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
              Explore accessible pedestrian infrastructure across New York City.
            </p>
            <div className="flex gap-2 mt-2">
              <button
                onClick={() => setShowInfo(!showInfo)}
                className="text-xs bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-300 px-2.5 py-1 rounded-lg transition-colors"
                aria-label="Toggle source information"
              >
                {showInfo ? 'Hide' : 'Show'} source info
              </button>
              <a
                href="https://data.cityofnewyork.us/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-300 px-2.5 py-1 rounded-lg transition-colors"
              >
                NYC Open Data
              </a>
            </div>
          </div>

          {/* Layer controls */}
          <div className="pointer-events-auto bg-slate-900/90 backdrop-blur-md border border-slate-700 rounded-xl p-2.5 shadow-2xl">
            {datasets.map(ds => (
              <button
                key={ds.key}
                onClick={() => toggleLayer(ds.key)}
                className={`layer-btn mb-1.5 last:mb-0 ${activeLayers[ds.key] ? 'active' : 'inactive'}`}
                aria-pressed={activeLayers[ds.key]}
                aria-label={`Toggle ${ds.label} layer`}
              >
                <span
                  className="w-3 h-3 rounded-full inline-block"
                  style={{ backgroundColor: layerColors[ds.key] }}
                />
                <span className="hidden sm:inline">{ds.label}</span>
                <span className="sm:hidden">{ds.key.toUpperCase()}</span>
                {selectedCount[ds.key] !== undefined && (
                  <span className="text-xs opacity-75">
                    ({selectedCount[ds.key].toLocaleString()})
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Source info panel */}
        {showInfo && (
          <div className="mx-4 mt-2 pointer-events-auto bg-slate-900/95 backdrop-blur-md border border-slate-700 rounded-xl p-4 shadow-2xl max-w-2xl">
            {datasets.map(ds => {
              const m = meta[ds.key];
              const d = data[ds.key];
              return (
                <div key={ds.key} className="mb-3 last:mb-0 border-b border-slate-800 last:border-b-0 pb-3 last:pb-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="w-3 h-3 rounded-full inline-block" style={{ backgroundColor: layerColors[ds.key] }} />
                    <h3 className="text-sm font-semibold text-white">{ds.label}</h3>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    {m ? m.description : d?.description ?? 'Loading...'}
                  </p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1.5 text-xs text-slate-500">
                    <span>Source: <a href={ds.source_url} target="_blank" rel="noopener noreferrer" className="text-sky-400 hover:underline">NYC Open Data</a></span>
                    <span>Records shown: {d ? d.count.toLocaleString() : '—'}</span>
                  </div>
                  <p className="text-xs text-amber-400/80 mt-1.5 leading-relaxed">
                    {d?.disclaimer || m?.disclaimer}
                  </p>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    {d?.coverage_note || m?.coverage_note}
                  </p>
                </div>
              );
            })}
            <p className="text-xs text-slate-500 mt-2 pt-2 border-t border-slate-800">
              NYC Access Atlas is a community exploration tool. It is not an accessibility certification, routing service, or substitute for professional assessment.
            </p>
          </div>
        )}
      </header>

      {/* Map */}
      <MapContainer
        center={NYC_CENTER}
        zoom={DEFAULT_ZOOM}
        className="h-full w-full"
        zoomControl={true}
        attributionControl={true}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
          url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
        />

        <BboxUpdater bbox={appliedBbox} onBboxChange={() => {}} />

        {/* Load datasets */}
        {datasets.map(ds => (
          <DatasetLoader
            key={ds.key}
            datasetKey={ds.key}
            enabled={activeLayers[ds.key]}
            onData={handleData(ds.key)}
            onMeta={handleMeta(ds.key)}
            limit={limit}
            bbox={appliedBbox}
          />
        ))}

        {/* Render APS */}
        {activeLayers['aps'] && data['aps']?.features.map((f: Feature) => (
          <CircleMarker
            key={`aps-${f.id}`}
            center={[f.lat, f.lon]}
            radius={4}
            pathOptions={{
              color: layerColors['aps'],
              fillColor: layerColors['aps'],
              fillOpacity: 0.7,
              weight: 1,
            }}
          >
            <Popup>
              <div className="text-slate-200">
                <strong className="text-sky-400">Accessible Pedestrian Signal</strong>
                <br />
                <span className="text-xs text-slate-400">ID: {f.id ?? '—'}</span>
                <br />
                <span className="text-xs text-slate-400">{f.lat.toFixed(5)}, {f.lon.toFixed(5)}</span>
              </div>
            </Popup>
          </CircleMarker>
        ))}

        {/* Render Ramps */}
        {activeLayers['ramps'] && data['ramps']?.features.map((f: Feature) => (
          <CircleMarker
            key={`ramps-${f.id}`}
            center={[f.lat, f.lon]}
            radius={3}
            pathOptions={{
              color: layerColors['ramps'],
              fillColor: layerColors['ramps'],
              fillOpacity: 0.6,
              weight: 1,
            }}
          >
            <Popup>
              <div className="text-slate-200">
                <strong className="text-pink-400">Pedestrian Ramp</strong>
                <br />
                <span className="text-xs text-slate-400">ID: {f.id ?? '—'}</span>
                <br />
                <span className="text-xs text-slate-400">{f.lat.toFixed(5)}, {f.lon.toFixed(5)}</span>
              </div>
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>

      {/* Bottom controls */}
      <div className="absolute bottom-4 left-4 z-[1000] flex flex-col gap-2">
        <div className="bg-slate-900/90 backdrop-blur-md border border-slate-700 rounded-xl p-3 shadow-2xl w-72">
          <label className="text-xs text-slate-400 block mb-1">
            Focus by bounding box
            <br />
            <span className="text-slate-500">minLon,minLat,maxLon,maxLat</span>
          </label>
          <div className="flex gap-1.5">
            <input
              type="text"
              value={searchBbox}
              onChange={e => setSearchBbox(e.target.value)}
              placeholder="e.g. -74.02,40.70,-73.97,40.72"
              className="flex-1 bg-slate-800 border border-slate-600 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-sky-500"
              aria-label="Bounding box coordinates"
            />
            <button
              onClick={handleBboxSearch}
              className="bg-sky-600 hover:bg-sky-500 text-white text-xs px-3 py-1.5 rounded-lg transition-colors font-medium"
              aria-label="Apply bounding box"
            >
              Go
            </button>
            {appliedBbox && (
              <button
                onClick={clearBbox}
                className="bg-slate-700 hover:bg-slate-600 text-slate-300 text-xs px-2.5 py-1.5 rounded-lg transition-colors"
                aria-label="Clear bounding box"
              >
                ✕
              </button>
            )}
          </div>
        </div>

        <div className="bg-slate-900/90 backdrop-blur-md border border-slate-700 rounded-xl px-3 py-2 shadow-2xl flex gap-3 text-xs text-slate-400">
          <span>Zoom: {zoom}</span>
          {Object.entries(selectedCount).map(([k, v]) => (
            <span key={k} style={{ color: layerColors[k] }}>
              {k}: {v.toLocaleString()}
            </span>
          ))}
        </div>
      </div>

      {/* Loading overlay */}
      {loading && (
        <div className="absolute inset-0 z-[2000] flex items-center justify-center bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-700 rounded-xl px-5 py-3 text-sm text-slate-300 shadow-2xl">
            Loading NYC Access Atlas…
          </div>
        </div>
      )}
    </div>
  );
}
