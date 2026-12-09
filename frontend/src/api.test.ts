import { describe, it, expect, vi } from 'vitest'

const originalFetch = globalThis.fetch;

describe('api', () => {
  it('builds a dataset list', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [{ key: 'aps', label: 'APS', description: 'd', source_url: 'u' }],
    });
    const { fetchDatasets } = await import('./api');
    const ds = await fetchDatasets();
    expect(ds).toHaveLength(1);
    expect(ds[0].key).toBe('aps');
  });

  it('builds a data request URL with params', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ dataset_key: 'aps', count: 1, features: [], disclaimer: 'x', coverage_note: 'y' }),
    });
    const { fetchData } = await import('./api');
    await fetchData('aps', { limit: 10, bbox: '-74.02,40.70,-73.97,40.72' });
    const url = (globalThis.fetch as any).mock.calls[0][0] as string;
    expect(url).toContain('/api/data/aps');
    expect(url).toContain('limit=10');
    expect(url).toContain('bbox=');
  });
});
