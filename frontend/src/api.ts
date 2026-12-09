export interface Feature {
  lat: number;
  lon: number;
  id: number | null;
}

export interface DatasetResponse {
  dataset: string;
  dataset_key: string;
  source_url: string;
  description: string;
  count: number;
  features: Feature[];
  disclaimer: string;
  coverage_note: string;
}

export interface MetaResponse {
  key: string;
  label: string;
  description: string;
  source_url: string;
  socrata_uid: string;
  api_endpoint: string;
  disclaimer: string;
  coverage_note: string;
}

const API_BASE = '/api';

export async function fetchDatasets(): Promise<{key: string; label: string; description: string; source_url: string}[]> {
  const r = await fetch(`${API_BASE}/datasets`);
  if (!r.ok) throw new Error('Failed to fetch datasets');
  return r.json();
}

export async function fetchData(
  key: string,
  opts?: { limit?: number; bbox?: string }
): Promise<DatasetResponse> {
  const params = new URLSearchParams();
  if (opts?.limit) params.set('limit', String(opts.limit));
  if (opts?.bbox) params.set('bbox', opts.bbox);
  const r = await fetch(`${API_BASE}/data/${key}?${params.toString()}`);
  if (!r.ok) throw new Error(`Failed to fetch ${key}`);
  return r.json();
}

export async function fetchMeta(key: string): Promise<MetaResponse> {
  const r = await fetch(`${API_BASE}/meta/${key}`);
  if (!r.ok) throw new Error(`Failed to fetch meta ${key}`);
  return r.json();
}
