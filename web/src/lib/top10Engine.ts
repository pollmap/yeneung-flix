import type {
  AvailabilityStatus,
  HubIndex,
  HubSummaryUnit,
  RelationshipCatalog,
  SeriesEntryUnit,
  ShowDataset,
  ShowId,
  UniverseId,
} from '../types/archive';
import { AVAILABILITY_META, SHOW_UNIVERSE_BY_ID } from './formatters';
import { buildSeriesEntryUnits } from './seriesEntry';
import { isPlayableStatus } from './youtubeLinker';

export type Top10Mode = 'daily' | 'all_time';

export type Top10Scope =
  | { kind: 'all' }
  | { kind: 'universe'; universeId: UniverseId }
  | { kind: 'show'; showId: ShowId };

export type Top10CinemaItem = HubSummaryUnit | SeriesEntryUnit;

export interface RankedTop10Item {
  unit: Top10CinemaItem;
  rank: number;
  score: number;
  rank_reason_ko: string;
}

export interface ComputeTop10Input {
  hub: HubIndex;
  loadedShows: Partial<Record<ShowId, ShowDataset>>;
  relationships?: RelationshipCatalog | null;
  mode: Top10Mode;
  scope: Top10Scope;
  dateSeed?: string;
}

function getLocalDateSeed(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function fnv1aHash(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function availabilityScore(status: AvailabilityStatus): number {
  switch (status) {
    case 'full_available':
      return 30;
    case 'official_compilation':
      return 24;
    case 'segmented_only':
      return 22;
    case 'official_highlight':
      return 14;
    case 'partial_available':
      return 8;
    default:
      return 0;
  }
}

function isSeriesEntry(unit: Top10CinemaItem): unit is SeriesEntryUnit {
  return 'entryEpisode' in unit;
}

function getUnitShowId(unit: Top10CinemaItem): ShowId {
  return isSeriesEntry(unit) ? unit.showId : unit.show_id;
}

function getUnitEpisodeCount(unit: Top10CinemaItem): number {
  return isSeriesEntry(unit)
    ? Math.max(1, unit.orderedArc.length)
    : Math.max(1, unit.episode_count);
}

function getUnitDurationSec(unit: Top10CinemaItem): number {
  if (isSeriesEntry(unit)) {
    if (unit.special && unit.special.total_duration_sec > 0) {
      return unit.special.total_duration_sec;
    }
    const partSec = unit.orderedArc.reduce(
      (sum, ep) => sum + ep.youtube.parts.reduce((ps, p) => ps + (p.duration_sec || 0), 0),
      0
    );
    if (partSec > 0) return partSec;
    return unit.orderedArc.reduce((sum, ep) => sum + (ep.runtime_min_est || 0) * 60, 0);
  }
  return unit.total_duration_sec || 0;
}

function getScopeShowSet(
  scope: Top10Scope,
  relationships?: RelationshipCatalog | null
): Set<ShowId> | null {
  if (scope.kind === 'all') return null;
  if (scope.kind === 'show') return new Set([scope.showId]);
  const universe = relationships?.universes?.find((u) => u.universe_id === scope.universeId);
  if (universe && universe.show_ids.length > 0) {
    return new Set(universe.show_ids);
  }
  const fallbackIds = (Object.entries(SHOW_UNIVERSE_BY_ID) as Array<[ShowId, UniverseId]>)
    .filter(([, uId]) => uId === scope.universeId)
    .map(([sId]) => sId);
  return new Set(fallbackIds);
}

function buildRankReason(
  unit: Top10CinemaItem,
  isCurated: boolean,
  mode: Top10Mode
): string {
  const parts: string[] = [];
  const statusLabel = AVAILABILITY_META[unit.availability_status]?.label ?? '공식 영상';
  parts.push(statusLabel);

  const epCount = getUnitEpisodeCount(unit);
  const durationMin = Math.round(getUnitDurationSec(unit) / 60);
  if (unit.kind === 'special' && epCount >= 2) {
    parts.push(`${epCount}부작 연작`);
  } else if (durationMin >= 85) {
    parts.push(`${durationMin}분 풀분량`);
  }

  if (mode === 'daily') {
    parts.push(isCurated ? '오늘의 대표 픽' : '오늘의 추천');
  } else {
    parts.push(isCurated ? '역대 대표 명작' : '전편 아카이브 픽');
  }

  return parts.join(' · ');
}

export function computeTop10Ranking({
  hub,
  loadedShows,
  relationships,
  mode,
  scope,
  dateSeed = getLocalDateSeed(),
}: ComputeTop10Input): RankedTop10Item[] {
  const allowedShows = getScopeShowSet(scope, relationships);

  const curatedIds = new Set<string>();
  const curatedEntryIds = new Set<string>();
  for (const unit of [...(hub.top10_units ?? []), ...(hub.hero_candidates ?? [])]) {
    curatedIds.add(`${unit.show_id}:${unit.id}`);
    if (unit.entry_episode_id) {
      curatedEntryIds.add(`${unit.show_id}:${unit.entry_episode_id}`);
    }
  }

  const candidateMap = new Map<string, Top10CinemaItem>();
  const registerCandidate = (unit: Top10CinemaItem) => {
    const showId = getUnitShowId(unit);
    if (allowedShows && !allowedShows.has(showId)) return;
    if (!isPlayableStatus(unit.availability_status)) return;
    const key = `${showId}:${unit.id}`;
    if (!candidateMap.has(key)) {
      candidateMap.set(key, unit);
    }
  };

  // Prefer full Tier-2 SeriesEntryUnits for any loaded show in scope
  const loadedShowIds = new Set<ShowId>();
  for (const [sid, ds] of Object.entries(loadedShows) as Array<[ShowId, ShowDataset | undefined]>) {
    if (!ds) continue;
    if (allowedShows && !allowedShows.has(sid)) continue;
    loadedShowIds.add(sid);
    const units = buildSeriesEntryUnits(ds, { requireAnyPlayable: true });
    for (const u of units) {
      registerCandidate(u);
    }
  }

  // Enrich with HubIndex units for unloaded shows (and curated multi-show candidates)
  const hubPools: HubSummaryUnit[] = [
    ...(hub.top10_units ?? []),
    ...(hub.hero_candidates ?? []),
    ...(hub.themed_rails ?? []).flatMap((r) => r.items),
    ...(hub.atlas_overview?.contact_sheet ?? []),
  ];
  for (const unit of hubPools) {
    if (loadedShowIds.has(unit.show_id)) continue;
    registerCandidate(unit);
  }

  const scored = Array.from(candidateMap.values()).map((unit) => {
    const showId = getUnitShowId(unit);
    const epCount = getUnitEpisodeCount(unit);
    const durationSec = getUnitDurationSec(unit);
    const entryEpId = isSeriesEntry(unit) ? unit.entryEpisode.episode_id : unit.entry_episode_id;

    const isCurated =
      curatedIds.has(`${showId}:${unit.id}`) ||
      (Boolean(entryEpId) && curatedEntryIds.has(`${showId}:${entryEpId}`));

    let score = availabilityScore(unit.availability_status);
    if (epCount >= 2 || durationSec >= 3000) score += 16;
    if (durationSec >= 2400) score += 12;
    if (isCurated) score += 20;

    if (mode === 'daily') {
      const jitter = fnv1aHash(`${dateSeed}:${showId}:${unit.id}`) % 23;
      score += jitter;
    } else {
      // Deterministic tie-breaker for all-time ranking favoring larger multi-part arcs or 60m+ complete cases
      score += Math.min(8, Math.max(epCount, Math.floor(durationSec / 1800)));
    }

    return {
      unit,
      showId,
      score,
      isCurated,
      tieKey: `${showId}:${unit.id}`,
    };
  });

  scored.sort((a, b) => b.score - a.score || a.tieKey.localeCompare(b.tieKey));

  if (scope.kind === 'show') {
    return scored.slice(0, 10).map((entry, idx) => ({
      unit: entry.unit,
      rank: idx + 1,
      score: entry.score,
      rank_reason_ko: buildRankReason(entry.unit, entry.isCurated, mode),
    }));
  }

  // Round-robin show-balanced interleaving for 'all' and 'universe' scopes:
  // ensures all shows in a Universe (e.g. 대탈출·더 지니어스·크라임씬) appear equitably in top ranks!
  const byShow = new Map<ShowId, typeof scored>();
  for (const entry of scored) {
    const list = byShow.get(entry.showId);
    if (list) list.push(entry);
    else byShow.set(entry.showId, [entry]);
  }

  const perShowCap = scope.kind === 'all' ? 2 : 4;
  const orderedShowKeys = Array.from(byShow.keys()).sort((sa, sb) => {
    const topA = byShow.get(sa)![0];
    const topB = byShow.get(sb)![0];
    if (mode === 'daily') {
      const jA = (fnv1aHash(`${dateSeed}:show:${sa}`) % 17) + topA.score;
      const jB = (fnv1aHash(`${dateSeed}:show:${sb}`) % 17) + topB.score;
      if (jB !== jA) return jB - jA;
    }
    return topB.score - topA.score || sa.localeCompare(sb);
  });

  const picked: typeof scored = [];
  const usedKeys = new Set<string>();

  for (let round = 0; round < perShowCap && picked.length < 10; round += 1) {
    for (const sid of orderedShowKeys) {
      if (picked.length >= 10) break;
      const list = byShow.get(sid);
      if (list && round < list.length) {
        const cand = list[round];
        picked.push(cand);
        usedKeys.add(cand.tieKey);
      }
    }
  }

  // Fill any remaining slots cleanly if fewer than 10 items were picked
  for (const entry of scored) {
    if (picked.length >= 10) break;
    if (!usedKeys.has(entry.tieKey)) {
      picked.push(entry);
      usedKeys.add(entry.tieKey);
    }
  }

  return picked.slice(0, 10).map((entry, idx) => ({
    unit: entry.unit,
    rank: idx + 1,
    score: entry.score,
    rank_reason_ko: buildRankReason(entry.unit, entry.isCurated, mode),
  }));
}
