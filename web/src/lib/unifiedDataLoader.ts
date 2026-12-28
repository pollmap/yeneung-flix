import type {
  CoverageReport,
  Episode,
  Era,
  HubIndex,
  InitialHubData,
  PlaylistEntry,
  RelationshipCatalog,
  SearchIndexEntry,
  ShowDataset,
  ShowId,
  ShowMeta,
  Special,
} from '../types/archive';
import { ORDERED_UNIVERSE_IDS, UNIVERSE_META } from './formatters';

interface ShowDatasetIndex {
  episodesById: Map<string, Episode>;
  specialsById: Map<string, Special>;
  episodesBySpecialId: Map<string, Episode[]>;
  episodesByYear: Map<number, Episode[]>;
  playlistsById: Map<string, PlaylistEntry>;
  erasById: Map<string, Era>;
}

let cachedHub: InitialHubData | null = null;
let inFlightHub: Promise<InitialHubData> | null = null;

let cachedSearchIndex: SearchIndexEntry[] | null = null;
let inFlightSearchIndex: Promise<SearchIndexEntry[]> | null = null;

const showCache = new Map<ShowId, ShowDataset>();
const inFlightShows = new Map<ShowId, Promise<ShowDataset>>();
const showIndexCache = new WeakMap<ShowDataset, ShowDatasetIndex>();

let showSwitchGeneration = 0;

function createFallbackRelationshipCatalog(): RelationshipCatalog {
  return {
    generated_at: '',
    universes: ORDERED_UNIVERSE_IDS.map((id) => UNIVERSE_META[id]),
    relationships: [],
    cross_formats: [],
  };
}

function resolveBaseUrl(): string {
  const rawBase =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.BASE_URL === 'string'
      ? import.meta.env.BASE_URL
      : '/';
  return rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
}

function createAbortError(): Error {
  if (typeof DOMException !== 'undefined') {
    return new DOMException('요청이 취소되었습니다.', 'AbortError');
  }
  const err = new Error('요청이 취소되었습니다.');
  err.name = 'AbortError';
  return err;
}

export function isAbortError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  return (error as { name?: string }).name === 'AbortError';
}

async function fetchJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!response.ok) {
    throw new Error(`데이터를 불러오지 못했습니다 (${response.status}): ${url}`);
  }
  return (await response.json()) as T;
}

function buildShowIndex(dataset: ShowDataset): ShowDatasetIndex {
  const episodesById = new Map<string, Episode>();
  const specialsById = new Map<string, Special>();
  const episodesBySpecialId = new Map<string, Episode[]>();
  const episodesByYear = new Map<number, Episode[]>();
  const playlistsById = new Map<string, PlaylistEntry>();
  const erasById = new Map<string, Era>();

  for (const era of dataset.eras) {
    erasById.set(era.era_id, era);
  }

  for (const ep of dataset.episodes) {
    episodesById.set(ep.episode_id, ep);
    const year = Number(ep.air_date.slice(0, 4));
    if (Number.isFinite(year) && year > 0) {
      const yearList = episodesByYear.get(year);
      if (yearList) {
        yearList.push(ep);
      } else {
        episodesByYear.set(year, [ep]);
      }
    }
    if (ep.special_id) {
      const list = episodesBySpecialId.get(ep.special_id);
      if (list) {
        list.push(ep);
      } else {
        episodesBySpecialId.set(ep.special_id, [ep]);
      }
    }
  }

  for (const special of dataset.specials) {
    specialsById.set(special.special_id, special);
    if (special.episode_ids.length > 0) {
      const ordered: Episode[] = [];
      for (const epId of special.episode_ids) {
        const ep = episodesById.get(epId);
        if (ep) ordered.push(ep);
      }
      if (ordered.length > 0) {
        episodesBySpecialId.set(special.special_id, ordered);
      }
    }
  }

  for (const list of episodesBySpecialId.values()) {
    list.sort((a, b) => a.global_number - b.global_number);
  }
  for (const list of episodesByYear.values()) {
    list.sort((a, b) => a.global_number - b.global_number);
  }

  for (const pl of dataset.playlists) {
    playlistsById.set(pl.playlist_id, pl);
  }

  return {
    episodesById,
    specialsById,
    episodesBySpecialId,
    episodesByYear,
    playlistsById,
    erasById,
  };
}

function getShowIndex(dataset?: ShowDataset): ShowDatasetIndex | null {
  if (!dataset) return null;
  let idx = showIndexCache.get(dataset);
  if (!idx) {
    idx = buildShowIndex(dataset);
    showIndexCache.set(dataset, idx);
  }
  return idx;
}

function raceWithSignal<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) {
    return Promise.reject(createAbortError());
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      reject(createAbortError());
    };
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (err) => {
        signal.removeEventListener('abort', onAbort);
        reject(err);
      }
    );
  });
}

export async function loadInitialHub(forceReload = false): Promise<InitialHubData> {
  if (!forceReload && cachedHub) {
    return cachedHub;
  }
  if (!forceReload && inFlightHub) {
    return inFlightHub;
  }

  const base = resolveBaseUrl();
  const dataPrefix = `${base}data`;

  inFlightHub = (async () => {
    try {
      const [shows, hub, relationships] = await Promise.all([
        fetchJson<ShowMeta[]>(`${dataPrefix}/shows.json`),
        fetchJson<HubIndex>(`${dataPrefix}/hub_index.json`),
        fetchJson<RelationshipCatalog>(`${dataPrefix}/relationships.json`),
      ]);
      const payload: InitialHubData = { shows, hub, relationships };
      cachedHub = payload;
      return payload;
    } finally {
      inFlightHub = null;
    }
  })();

  return inFlightHub;
}

export async function loadSearchIndex(
  options?: { signal?: AbortSignal; forceReload?: boolean }
): Promise<SearchIndexEntry[]> {
  const signal = options?.signal;
  if (signal?.aborted) {
    throw createAbortError();
  }

  const forceReload = options?.forceReload ?? false;
  if (!forceReload && cachedSearchIndex) {
    return cachedSearchIndex;
  }
  if (!forceReload && inFlightSearchIndex) {
    return raceWithSignal(inFlightSearchIndex, signal);
  }

  const base = resolveBaseUrl();
  const url = `${base}data/search_index.json`;

  const fetchPromise = (async () => {
    try {
      const raw = await fetchJson<SearchIndexEntry[] | { items?: SearchIndexEntry[] }>(url);
      const normalized = Array.isArray(raw) ? raw : Array.isArray(raw?.items) ? raw.items : [];
      cachedSearchIndex = normalized;
      return normalized;
    } finally {
      inFlightSearchIndex = null;
    }
  })();

  inFlightSearchIndex = fetchPromise;
  return raceWithSignal(fetchPromise, signal);
}

export async function loadShowDataset(
  showId: ShowId,
  options?: { signal?: AbortSignal; forceReload?: boolean }
): Promise<ShowDataset> {
  const signal = options?.signal;
  if (signal?.aborted) {
    throw createAbortError();
  }

  const forceReload = options?.forceReload ?? false;
  if (!forceReload) {
    const cached = showCache.get(showId);
    if (cached) {
      return cached;
    }
    const existing = inFlightShows.get(showId);
    if (existing) {
      return raceWithSignal(existing, signal);
    }
  }

  const base = resolveBaseUrl();
  const showPrefix = `${base}data/shows/${encodeURIComponent(showId)}`;

  const fetchPromise = (async () => {
    try {
      const [episodes, specials, eras, playlists, coverageReport] = await Promise.all([
        fetchJson<Episode[]>(`${showPrefix}/episodes.json`),
        fetchJson<Special[]>(`${showPrefix}/specials.json`),
        fetchJson<Era[]>(`${showPrefix}/eras.json`),
        fetchJson<PlaylistEntry[]>(`${showPrefix}/playlists.json`),
        fetchJson<CoverageReport>(`${showPrefix}/coverage_report.json`),
      ]);

      const meta = cachedHub?.shows.find((s) => s.show_id === showId);
      const dataset: ShowDataset = {
        show_id: showId,
        meta,
        episodes,
        specials,
        eras,
        playlists,
        coverageReport,
      };
      showCache.set(showId, dataset);
      showIndexCache.set(dataset, buildShowIndex(dataset));
      return dataset;
    } finally {
      inFlightShows.delete(showId);
    }
  })();

  inFlightShows.set(showId, fetchPromise);
  return raceWithSignal(fetchPromise, signal);
}

export function prefetchShowDataset(showId: ShowId): void {
  if (showCache.has(showId) || inFlightShows.has(showId)) {
    return;
  }
  void loadShowDataset(showId).catch(() => {
    // Prefetch failures are non-fatal; explicit load will handle/retry
  });
}

export async function retryShowLoad(
  showId: ShowId,
  options?: { signal?: AbortSignal }
): Promise<ShowDataset> {
  showCache.delete(showId);
  inFlightShows.delete(showId);
  return loadShowDataset(showId, { signal: options?.signal, forceReload: true });
}

export function beginShowRequestGeneration(): number {
  showSwitchGeneration += 1;
  return showSwitchGeneration;
}

export function isCurrentShowRequestGeneration(generation: number): boolean {
  return generation === showSwitchGeneration;
}

export function getCachedHubSync(): InitialHubData | null {
  return cachedHub;
}

export function getCachedSearchIndexSync(): SearchIndexEntry[] | null {
  return cachedSearchIndex;
}

export function getCachedShowDatasetSync(showId: ShowId): ShowDataset | undefined {
  return showCache.get(showId);
}

export function loadAllLoadedDatasets(): ShowDataset[] {
  return Array.from(showCache.values());
}

export function setHubForTest(
  shows: ShowMeta[],
  hub: HubIndex,
  relationships?: RelationshipCatalog
): void {
  cachedHub = {
    shows,
    hub,
    relationships: relationships ?? createFallbackRelationshipCatalog(),
  };
  inFlightHub = null;
}

export function setSearchIndexForTest(entries: SearchIndexEntry[]): void {
  cachedSearchIndex = entries;
  inFlightSearchIndex = null;
}

export function setShowDatasetForTest(showId: ShowId, dataset: ShowDataset): void {
  const normalized: ShowDataset = {
    ...dataset,
    show_id: showId,
    meta: dataset.meta ?? cachedHub?.shows.find((s) => s.show_id === showId),
  };
  showCache.set(showId, normalized);
  inFlightShows.delete(showId);
  showIndexCache.set(normalized, buildShowIndex(normalized));
}

export function clearUnifiedCache(): void {
  cachedHub = null;
  inFlightHub = null;
  cachedSearchIndex = null;
  inFlightSearchIndex = null;
  showCache.clear();
  inFlightShows.clear();
  showSwitchGeneration = 0;
}

export function getShowMetaById(showId: ShowId): ShowMeta | undefined {
  return cachedHub?.shows.find((s) => s.show_id === showId);
}

export function getEpisodeById(episodeId: string, dataset?: ShowDataset): Episode | undefined {
  if (dataset) {
    return getShowIndex(dataset)?.episodesById.get(episodeId);
  }
  for (const ds of showCache.values()) {
    const found = getShowIndex(ds)?.episodesById.get(episodeId);
    if (found) return found;
  }
  return undefined;
}

export function getSpecialById(specialId: string, dataset?: ShowDataset): Special | undefined {
  if (dataset) {
    return getShowIndex(dataset)?.specialsById.get(specialId);
  }
  for (const ds of showCache.values()) {
    const found = getShowIndex(ds)?.specialsById.get(specialId);
    if (found) return found;
  }
  return undefined;
}

export function getEpisodesForSpecial(specialId: string, dataset?: ShowDataset): Episode[] {
  if (dataset) {
    const found = getShowIndex(dataset)?.episodesBySpecialId.get(specialId);
    return found ? [...found] : [];
  }
  for (const ds of showCache.values()) {
    const found = getShowIndex(ds)?.episodesBySpecialId.get(specialId);
    if (found) return [...found];
  }
  return [];
}

export function getPlaylistById(
  playlistId: string,
  dataset?: ShowDataset
): PlaylistEntry | undefined {
  if (dataset) {
    return getShowIndex(dataset)?.playlistsById.get(playlistId);
  }
  for (const ds of showCache.values()) {
    const found = getShowIndex(ds)?.playlistsById.get(playlistId);
    if (found) return found;
  }
  return undefined;
}

export function getEraById(eraId: string, dataset?: ShowDataset): Era | undefined {
  if (dataset) {
    return getShowIndex(dataset)?.erasById.get(eraId);
  }
  for (const ds of showCache.values()) {
    const found = getShowIndex(ds)?.erasById.get(eraId);
    if (found) return found;
  }
  return undefined;
}

export function getEpisodesByYear(year: number, dataset?: ShowDataset): Episode[] {
  if (dataset) {
    const found = getShowIndex(dataset)?.episodesByYear.get(year);
    return found ? [...found] : [];
  }
  const merged: Episode[] = [];
  for (const ds of showCache.values()) {
    const found = getShowIndex(ds)?.episodesByYear.get(year);
    if (found) merged.push(...found);
  }
  return merged;
}

export function getEntryEpisodeForSpecial(
  special: Special,
  dataset?: ShowDataset
): Episode | undefined {
  if (special.entry_episode_id) {
    const entry = getEpisodeById(special.entry_episode_id, dataset);
    if (entry) return entry;
  }
  const eps = getEpisodesForSpecial(special.special_id, dataset);
  return eps[0];
}
