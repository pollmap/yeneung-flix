import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  beginShowRequestGeneration,
  clearUnifiedCache,
  getCachedHubSync,
  getCachedSearchIndexSync,
  getCachedShowDatasetSync,
  isAbortError,
  isCurrentShowRequestGeneration,
  loadInitialHub,
  loadSearchIndex,
  loadShowDataset,
  retryShowLoad,
} from '../lib/unifiedDataLoader';
import {
  buildMockShowDataset,
  getMockHubIndex,
  getMockRelationshipCatalog,
  getMockSearchIndex,
  getMockShowsMeta,
} from './testDataset';

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('unifiedDataLoader (Tier 1 3-file hub + Tier 1.5 search index + Tier 2 lazy show loading)', () => {
  beforeEach(() => {
    clearUnifiedCache();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    clearUnifiedCache();
  });

  it('loads shows.json, hub_index.json, and relationships.json once, caches, and deduplicates in-flight calls', async () => {
    const shows = getMockShowsMeta();
    const hub = getMockHubIndex();
    const relationships = getMockRelationshipCatalog();

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/data/shows.json')) return jsonResponse(shows);
      if (url.endsWith('/data/hub_index.json')) return jsonResponse(hub);
      if (url.endsWith('/data/relationships.json')) return jsonResponse(relationships);
      return jsonResponse({}, 404);
    });
    vi.stubGlobal('fetch', fetchMock);

    const [first, second] = await Promise.all([loadInitialHub(), loadInitialHub()]);
    expect(first.shows).toHaveLength(12);
    expect(first.relationships.universes).toHaveLength(4);
    expect(first.relationships.relationships.length).toBeGreaterThanOrEqual(14);
    expect(second).toBe(first);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(getCachedHubSync()).toBe(first);

    // Subsequent cached call hits zero network requests
    const third = await loadInitialHub();
    expect(third).toBe(first);
    expect(fetchMock).toHaveBeenCalledTimes(3);

    // forceReload re-fetches all 3 Tier-1 files
    const fourth = await loadInitialHub(true);
    expect(fourth.shows).toHaveLength(12);
    expect(fetchMock).toHaveBeenCalledTimes(6);
  });

  it('loads search_index.json once via loadSearchIndex with caching and deduplication', async () => {
    const entries = getMockSearchIndex();
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/data/search_index.json')) return jsonResponse(entries);
      return jsonResponse({}, 404);
    });
    vi.stubGlobal('fetch', fetchMock);

    expect(getCachedSearchIndexSync()).toBeNull();
    const [a, b] = await Promise.all([loadSearchIndex(), loadSearchIndex()]);
    expect(a).toHaveLength(entries.length);
    expect(b).toBe(a);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(getCachedSearchIndexSync()).toBe(a);

    const c = await loadSearchIndex();
    expect(c).toBe(a);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('lazy-loads a show dataset with in-flight deduplication and per-show caching', async () => {
    const shows = getMockShowsMeta();
    const hub = getMockHubIndex();
    const relationships = getMockRelationshipCatalog();
    const ge = buildMockShowDataset('great_escape');

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/data/shows.json')) return jsonResponse(shows);
      if (url.endsWith('/data/hub_index.json')) return jsonResponse(hub);
      if (url.endsWith('/data/relationships.json')) return jsonResponse(relationships);
      if (url.endsWith('/data/shows/great_escape/episodes.json')) return jsonResponse(ge.episodes);
      if (url.endsWith('/data/shows/great_escape/specials.json')) return jsonResponse(ge.specials);
      if (url.endsWith('/data/shows/great_escape/eras.json')) return jsonResponse(ge.eras);
      if (url.endsWith('/data/shows/great_escape/playlists.json')) return jsonResponse(ge.playlists);
      if (url.endsWith('/data/shows/great_escape/coverage_report.json')) {
        return jsonResponse(ge.coverageReport);
      }
      return jsonResponse({}, 404);
    });
    vi.stubGlobal('fetch', fetchMock);

    await loadInitialHub();
    expect(getCachedShowDatasetSync('great_escape')).toBeUndefined();

    const [a, b] = await Promise.all([
      loadShowDataset('great_escape'),
      loadShowDataset('great_escape'),
    ]);
    expect(a).toBe(b);
    expect(a.show_id).toBe('great_escape');
    expect(a.meta?.short_title).toBe('대탈출');
    // 3 initial hub calls + 5 show calls (deduplicated)
    expect(fetchMock).toHaveBeenCalledTimes(8);

    const cached = await loadShowDataset('great_escape');
    expect(cached).toBe(a);
    expect(fetchMock).toHaveBeenCalledTimes(8);
  });

  it('handles AbortSignal cleanly without breaking concurrent or subsequent requests', async () => {
    const ge = buildMockShowDataset('great_escape');
    let releaseFetch!: () => void;
    const gate = new Promise<void>((resolve) => {
      releaseFetch = resolve;
    });

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      await gate;
      const url = String(input);
      if (url.endsWith('/episodes.json')) return jsonResponse(ge.episodes);
      if (url.endsWith('/specials.json')) return jsonResponse(ge.specials);
      if (url.endsWith('/eras.json')) return jsonResponse(ge.eras);
      if (url.endsWith('/playlists.json')) return jsonResponse(ge.playlists);
      if (url.endsWith('/coverage_report.json')) return jsonResponse(ge.coverageReport);
      return jsonResponse({}, 404);
    });
    vi.stubGlobal('fetch', fetchMock);

    const controller = new AbortController();
    const abortedPromise = loadShowDataset('great_escape', { signal: controller.signal });
    const survivorPromise = loadShowDataset('great_escape');

    controller.abort();
    await expect(abortedPromise).rejects.toSatisfy((err: unknown) => isAbortError(err));

    releaseFetch();
    const survivor = await survivorPromise;
    expect(survivor.show_id).toBe('great_escape');
  });

  it('tracks rapid show switching generations to guard against stale responses', () => {
    const gen1 = beginShowRequestGeneration();
    expect(isCurrentShowRequestGeneration(gen1)).toBe(true);

    const gen2 = beginShowRequestGeneration();
    expect(isCurrentShowRequestGeneration(gen1)).toBe(false);
    expect(isCurrentShowRequestGeneration(gen2)).toBe(true);
  });

  it('recovers cleanly via retryShowLoad after a failed network fetch', async () => {
    const ea = buildMockShowDataset('earth_arcade');
    let shouldFail = true;

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (shouldFail) {
        return jsonResponse({ error: 'temporary failure' }, 503);
      }
      if (url.endsWith('/episodes.json')) return jsonResponse(ea.episodes);
      if (url.endsWith('/specials.json')) return jsonResponse(ea.specials);
      if (url.endsWith('/eras.json')) return jsonResponse(ea.eras);
      if (url.endsWith('/playlists.json')) return jsonResponse(ea.playlists);
      if (url.endsWith('/coverage_report.json')) return jsonResponse(ea.coverageReport);
      return jsonResponse({}, 404);
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(loadShowDataset('earth_arcade')).rejects.toThrow(/503/);
    expect(getCachedShowDatasetSync('earth_arcade')).toBeUndefined();

    shouldFail = false;
    const recovered = await retryShowLoad('earth_arcade');
    expect(recovered.show_id).toBe('earth_arcade');
    expect(getCachedShowDatasetSync('earth_arcade')).toBe(recovered);
  });
});
