import type {
  AvailabilityStatus,
  CrossFormatId,
  Episode,
  HubAtlasOverview,
  HubIndex,
  HubSummaryUnit,
  ShowDataset,
  ShowId,
  ShowMeta,
  Special,
} from '../types/archive';
import { CROSS_FORMAT_META, SHOW_FALLBACK_META, resolveShowShortTitle } from './formatters';
import { resolveSpecialEntry } from './seriesEntry';
import { getEpisodesForSpecial } from './unifiedDataLoader';
import { PLAYABLE_STATUSES } from './youtubeLinker';

export const UNIFIED_START_YEAR = 2005;
export const UNIFIED_END_YEAR = 2026;
const TIMELINE_START_MS = Date.UTC(2005, 0, 1);
const TIMELINE_END_MS = Date.UTC(2027, 0, 1);
const TIMELINE_SPAN_MS = TIMELINE_END_MS - TIMELINE_START_MS;

export const ALL_SHOW_IDS: readonly ShowId[] = [
  'mudo',
  '1n2d',
  'njttw',
  'great_escape',
  'earth_arcade',
  'running_man',
];

export const ALL_CROSS_FORMAT_IDS: readonly CrossFormatId[] = [
  'chase_mystery',
  'travel_survival',
  'music_festival',
  'skit_office',
  'game_quiz',
  'long_challenge',
  'talk_special',
];

export interface UnifiedStreamPoint {
  year: number;
  totalEpisodes: number;
  playableEpisodes: number;
  showCounts: Record<ShowId, number>;
  formatCounts: Record<string, number>;
}

export interface RadarAxisPoint {
  key: string;
  labelKo: string;
  value: number;
  rawLabel: string;
}

export interface UnifiedRadarSeries {
  id: string;
  showId: ShowId;
  labelKo: string;
  subtitleKo: string;
  color: string;
  availabilityStatus: AvailabilityStatus;
  representativeEpisodeId: string;
  specialId?: string;
  axes: RadarAxisPoint[];
}

export type ExplorerYAxisMetric = 'duration_min' | 'episode_count' | 'intensity_score';

export interface UnifiedExplorerDatum {
  id: string;
  showId: ShowId;
  kind: 'special' | 'episode';
  titleKo: string;
  dateStr: string;
  year: number;
  xPct: number;
  jitterX: number;
  jitterY: number;
  durationMin: number;
  episodeCount: number;
  partsCount: number;
  intensityScore: number;
  crossFormat: CrossFormatId;
  primaryFormat: string;
  availabilityStatus: AvailabilityStatus;
  entryEpisodeId: string;
  specialId?: string;
}

export interface UnifiedLineageMilestone {
  id: string;
  showId: ShowId;
  titleKo: string;
  year: number;
  airDate: string;
  positionPct: number;
  lane: 0 | 1;
  entryEpisodeId: string;
  specialId?: string | null;
  availabilityStatus: AvailabilityStatus;
  episodeCount: number;
  noteKo?: string;
}

export interface UnifiedLineageTrack {
  trackId: string;
  showId: ShowId;
  labelKo: string;
  descriptionKo: string;
  color: string;
  milestones: UnifiedLineageMilestone[];
}

export interface UnifiedContactItem {
  id: string;
  showId: ShowId;
  kind: 'special' | 'episode';
  titleKo: string;
  yearLabel: string;
  airDate: string;
  availabilityStatus: AvailabilityStatus;
  crossFormat: CrossFormatId;
  entryEpisodeId: string;
  specialId?: string | null;
  thumbnailUrl?: string | null;
  hqThumbnailUrl?: string | null;
  episode?: Episode;
}

export interface UnifiedLineageAndContactSheet {
  lineageTracks: UnifiedLineageTrack[];
  contactSheet: UnifiedContactItem[];
}

export const SINGLE_SHOW_RADAR_AXES: ReadonlyArray<{ key: string; labelKo: string }> = [
  { key: 'chase_mystery', labelKo: '추격·방탈출·두뇌' },
  { key: 'travel_survival', labelKo: '여행·야생·복불복' },
  { key: 'music_skit', labelKo: '음악·콩트·무대' },
  { key: 'game_quiz', labelKo: '게임·퀴즈·미션' },
  { key: 'intensity_tension', labelKo: '몰입·승부 강도' },
  { key: 'arc_scale', labelKo: '연작·분량 스케일' },
];

const SERIES_PALETTE = [
  '#E50914',
  '#F5C518',
  '#60A5FA',
  '#46D369',
  '#FB923C',
  '#2DD4BF',
];

export function isAtlasPlayableStatus(status: AvailabilityStatus): boolean {
  return PLAYABLE_STATUSES.has(status);
}

function emptyShowCounts(): Record<ShowId, number> {
  return {
    mudo: 0,
    '1n2d': 0,
    njttw: 0,
    great_escape: 0,
    earth_arcade: 0,
    running_man: 0,
  };
}

function parseDateToXPct(dateStr?: string | null): number {
  if (!dateStr || typeof dateStr !== 'string') return 0;
  const trimmed = dateStr.trim();
  if (!trimmed) return 0;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (!match) {
    const yearMatch = /^(\d{4})/.exec(trimmed);
    if (!yearMatch) return 0;
    const ms = Date.UTC(Number(yearMatch[1]), 6, 1);
    const pct = ((ms - TIMELINE_START_MS) / TIMELINE_SPAN_MS) * 100;
    return Number.isFinite(pct) ? Math.max(0, Math.min(100, Math.round(pct * 100) / 100)) : 0;
  }
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const ms = Date.UTC(year, month, day);
  const rawPct = ((ms - TIMELINE_START_MS) / TIMELINE_SPAN_MS) * 100;
  return Number.isFinite(rawPct) ? Math.max(0, Math.min(100, Math.round(rawPct * 100) / 100)) : 0;
}

function getEpisodeDurationMin(ep: Episode): number {
  const partSec = ep.youtube.parts.reduce((sum, p) => sum + (p.duration_sec || 0), 0);
  if (partSec > 0) {
    return Math.round((partSec / 60) * 10) / 10;
  }
  return ep.runtime_min_est > 0 ? ep.runtime_min_est : 65;
}

function computeEpisodeIntensityScore(ep: Episode): number {
  const o = ep.ontology;
  const moods = new Set(o.mood);
  const themes = new Set(o.themes);
  const vcs = new Set(o.viewing_context);
  const cross = new Set(ep.cross_formats);
  const base =
    o.intensity === 'high_focus' ? 82 : o.intensity === 'medium_engage' ? 56 : 32;
  const mod =
    (moods.has('high_tension') || moods.has('mystery_thrill') ? 8 : 0) +
    (cross.has('chase_mystery') ? 6 : 0) +
    (vcs.has('binge_arc') ? 4 : 0) +
    (themes.has('ice_water_penalty') || themes.has('puzzle_deduction') ? 4 : 0) -
    (moods.has('comfort_laugh') ? 6 : 0) -
    (vcs.has('meal_companion') ? 5 : 0);
  return Math.max(12, Math.min(98, base + mod));
}

export function buildUnifiedStreamData(
  hub?: HubIndex | null,
  loadedShow?: ShowDataset | null
): UnifiedStreamPoint[] {
  const pointsByYear = new Map<number, UnifiedStreamPoint>();
  for (let y = UNIFIED_START_YEAR; y <= UNIFIED_END_YEAR; y += 1) {
    pointsByYear.set(y, {
      year: y,
      totalEpisodes: 0,
      playableEpisodes: 0,
      showCounts: emptyShowCounts(),
      formatCounts: {},
    });
  }

  if (loadedShow) {
    for (const ep of loadedShow.episodes) {
      const year = Number(ep.air_date.slice(0, 4));
      const pt = pointsByYear.get(year);
      if (!pt) continue;
      pt.totalEpisodes += 1;
      pt.showCounts[loadedShow.show_id] = (pt.showCounts[loadedShow.show_id] ?? 0) + 1;
      if (isAtlasPlayableStatus(ep.youtube.availability_status)) {
        pt.playableEpisodes += 1;
      }
      const primaryCross = ep.cross_formats[0] ?? 'talk_special';
      pt.formatCounts[primaryCross] = (pt.formatCounts[primaryCross] ?? 0) + 1;
    }
    return Array.from(pointsByYear.values());
  }

  const cells = hub?.atlas_overview?.year_show_matrix ?? [];
  for (const cell of cells) {
    const pt = pointsByYear.get(cell.year);
    if (!pt) continue;
    pt.totalEpisodes += cell.episode_count;
    pt.playableEpisodes += cell.playable_count;
    pt.showCounts[cell.show_id] = (pt.showCounts[cell.show_id] ?? 0) + cell.episode_count;
    for (const [fmt, cnt] of Object.entries(cell.format_counts ?? {})) {
      pt.formatCounts[fmt] = (pt.formatCounts[fmt] ?? 0) + cnt;
    }
  }

  return Array.from(pointsByYear.values());
}

export function buildShowComparisonRadarSeries(
  hub: HubIndex,
  selectedShowIds?: readonly ShowId[],
  shows?: readonly ShowMeta[]
): UnifiedRadarSeries[] {
  const profiles = hub.atlas_overview?.show_dna_profiles ?? [];
  const profileMap = new Map(profiles.map((p) => [p.show_id, p]));

  const requested =
    selectedShowIds && selectedShowIds.length > 0
      ? selectedShowIds
      : profiles.map((p) => p.show_id);

  const targetIds = requested.length > 0 ? requested : profiles.map((p) => p.show_id);

  const result: UnifiedRadarSeries[] = [];
  targetIds.forEach((showId, idx) => {
    const profile = profileMap.get(showId);
    if (!profile) return;
    const meta = shows?.find((s) => s.show_id === showId);
    const fallback = SHOW_FALLBACK_META[showId];

    result.push({
      id: showId,
      showId,
      labelKo: meta?.short_title ?? fallback?.shortTitle ?? showId,
      subtitleKo: meta ? `${meta.network} · ${meta.years_label}` : `${fallback.network} · ${fallback.yearsLabel}`,
      color: meta?.accent_color ?? fallback?.accentColor ?? SERIES_PALETTE[idx % SERIES_PALETTE.length],
      availabilityStatus: profile.availability_status,
      representativeEpisodeId: profile.representative_episode_id,
      axes: (profile.axes ?? []).map((ax, axIdx) => {
        const raw = ax as unknown as Record<string, unknown>;
        const key =
          typeof raw.axis_id === 'string' && raw.axis_id
            ? raw.axis_id
            : typeof raw.key === 'string' && raw.key
              ? raw.key
              : `axis-${axIdx}`;
        const labelKo =
          typeof raw.label_ko === 'string' && raw.label_ko ? raw.label_ko : key;
        const numScore = Number(raw.score ?? raw.value ?? 0);
        const value = Number.isFinite(numScore)
          ? Math.max(0, Math.min(100, Math.round(numScore)))
          : 0;
        const numCount = Number(raw.count);
        const rawLabel =
          Number.isFinite(numCount)
            ? `${numCount}편`
            : typeof raw.raw_label === 'string' && raw.raw_label
              ? raw.raw_label
              : `${value}점`;
        return {
          key,
          labelKo,
          value,
          rawLabel,
        };
      }),
    });
  });

  return result;
}

function computeDnaAxesForShowGroup(
  episodes: Episode[],
  specialsById: Map<string, Special>,
  special?: Special
): RadarAxisPoint[] {
  if (episodes.length === 0) {
    return SINGLE_SHOW_RADAR_AXES.map((ax) => ({
      key: ax.key,
      labelKo: ax.labelKo,
      value: 0,
      rawLabel: '0점',
    }));
  }

  const n = episodes.length;
  let chaseSum = 0;
  let travelSum = 0;
  let musicSkitSum = 0;
  let gameSum = 0;
  let intensitySum = 0;
  let totalDurationMin = 0;
  let multiArcEpisodeCount = 0;

  for (const ep of episodes) {
    const cf = new Set(ep.cross_formats);
    const moods = new Set(ep.ontology.mood);
    const themes = new Set(ep.ontology.themes);

    chaseSum +=
      (cf.has('chase_mystery') ? 76 : 16) +
      (moods.has('high_tension') || moods.has('mystery_thrill') ? 14 : 0) +
      (themes.has('betrayal_mindgame') || themes.has('puzzle_deduction') ? 8 : 0);

    travelSum +=
      (cf.has('travel_survival') ? 78 : 14) +
      (themes.has('local_food') || themes.has('heritage_nature') ? 12 : 0) +
      (moods.has('chaotic_absurd') ? 6 : 0);

    musicSkitSum +=
      (cf.has('music_festival') ? 62 : 0) +
      (cf.has('skit_office') ? 58 : 0) +
      (cf.has('talk_special') ? 26 : 10) +
      (themes.has('parody_movie') || themes.has('nostalgia_retro') ? 12 : 0);

    gameSum +=
      (cf.has('game_quiz') ? 76 : 16) +
      (cf.has('long_challenge') ? 24 : 0) +
      (themes.has('bokbulbok_bet') || themes.has('pd_vs_cast') ? 14 : 0);

    intensitySum += computeEpisodeIntensityScore(ep);
    totalDurationMin += getEpisodeDurationMin(ep);

    const sp = ep.special_id ? specialsById.get(ep.special_id) : undefined;
    if (sp && sp.episode_count >= 2 && sp.special_type !== 'season_era') {
      multiArcEpisodeCount += 1;
    }
  }

  const clampScore = (val: number) => Math.max(0, Math.min(98, Math.round(val / n)));
  const chaseVal = clampScore(chaseSum);
  const travelVal = clampScore(travelSum);
  const musicSkitVal = clampScore(musicSkitSum);
  const gameVal = clampScore(gameSum);
  const intensityVal = clampScore(intensitySum);

  let arcVal: number;
  let arcRaw: string;
  if (special) {
    const durMin =
      special.total_duration_sec > 0
        ? Math.round((special.total_duration_sec / 60) * 10) / 10
        : Math.round(totalDurationMin * 10) / 10;
    const epCount = Math.max(1, special.episode_count || episodes.length);
    arcVal = Math.max(
      0,
      Math.min(
        98,
        Math.round(Math.sqrt(epCount / 4) * 56 + Math.min(42, (durMin / 220) * 42))
      )
    );
    arcRaw = `${epCount}부작 · ${Math.round(durMin)}분`;
  } else {
    const share = multiArcEpisodeCount / n;
    const avgDur = totalDurationMin / n;
    arcVal = Math.max(
      0,
      Math.min(98, Math.round(share * 58 + Math.min(40, (avgDur / 85) * 40)))
    );
    arcRaw = `연작 ${Math.round(share * 100)}% · 평균 ${Math.round(avgDur)}분`;
  }

  return [
    { key: 'chase_mystery', labelKo: '추격·방탈출·두뇌', value: chaseVal, rawLabel: `${chaseVal}점` },
    { key: 'travel_survival', labelKo: '여행·야생·복불복', value: travelVal, rawLabel: `${travelVal}점` },
    { key: 'music_skit', labelKo: '음악·콩트·무대', value: musicSkitVal, rawLabel: `${musicSkitVal}점` },
    { key: 'game_quiz', labelKo: '게임·퀴즈·미션', value: gameVal, rawLabel: `${gameVal}점` },
    { key: 'intensity_tension', labelKo: '몰입·승부 강도', value: intensityVal, rawLabel: `${intensityVal}점` },
    { key: 'arc_scale', labelKo: '연작·분량 스케일', value: arcVal, rawLabel: arcRaw },
  ];
}

function pickRepresentativeEpisode(episodes: Episode[]): Episode | undefined {
  if (episodes.length === 0) return undefined;
  const sorted = [...episodes].sort((a, b) => a.global_number - b.global_number);
  return (
    sorted.find((e) => e.youtube.availability_status === 'full_available' && Boolean(e.thumbnail_url)) ??
    sorted.find((e) => isAtlasPlayableStatus(e.youtube.availability_status) && Boolean(e.thumbnail_url)) ??
    sorted.find((e) => isAtlasPlayableStatus(e.youtube.availability_status)) ??
    sorted[0]
  );
}

function deriveGroupAvailabilityStatus(episodes: Episode[]): AvailabilityStatus {
  if (episodes.length === 0) return 'unavailable_on_youtube';
  const full = episodes.filter((e) => e.youtube.availability_status === 'full_available').length;
  const seg = episodes.filter(
    (e) =>
      e.youtube.availability_status === 'full_available' ||
      e.youtube.availability_status === 'segmented_only'
  ).length;
  const comp = episodes.filter(
    (e) =>
      e.youtube.availability_status === 'full_available' ||
      e.youtube.availability_status === 'segmented_only' ||
      e.youtube.availability_status === 'official_compilation'
  ).length;
  const playable = episodes.filter((e) =>
    isAtlasPlayableStatus(e.youtube.availability_status)
  ).length;
  if (full / episodes.length >= 0.65) return 'full_available';
  if (seg / episodes.length >= 0.65) return 'segmented_only';
  if (comp / episodes.length >= 0.65) return 'official_compilation';
  if (playable > 0) return 'partial_available';
  return 'unavailable_on_youtube';
}

export function buildShowArchiveAverageDna(dataset: ShowDataset): RadarAxisPoint[] {
  const specialsById = new Map(dataset.specials.map((sp) => [sp.special_id, sp]));
  return computeDnaAxesForShowGroup(dataset.episodes, specialsById);
}

export function buildSingleShowRadarSeries(
  dataset: ShowDataset,
  mode: 'eras' | 'specials' = 'eras',
  specialIds?: string[]
): UnifiedRadarSeries[] {
  const specialsById = new Map(dataset.specials.map((sp) => [sp.special_id, sp]));

  if (mode === 'eras') {
    return dataset.eras.map((era, idx) => {
      const eraEps = dataset.episodes
        .filter((ep) => ep.era_id === era.era_id)
        .sort((a, b) => a.global_number - b.global_number);
      const rep = pickRepresentativeEpisode(eraEps);
      const startYear = era.start_date.slice(0, 4);
      const endYear = era.end_date.slice(0, 4);

      return {
        id: era.era_id,
        showId: dataset.show_id,
        labelKo: era.short_label || era.name_ko,
        subtitleKo: `${startYear}~${endYear} · ${eraEps.length}화`,
        color: SERIES_PALETTE[idx % SERIES_PALETTE.length],
        availabilityStatus: deriveGroupAvailabilityStatus(eraEps),
        representativeEpisodeId: rep?.episode_id ?? '',
        axes: computeDnaAxesForShowGroup(eraEps, specialsById),
      };
    });
  }

  const targetSpecials: Special[] =
    specialIds && specialIds.length > 0
      ? specialIds
          .map((id) => specialsById.get(id))
          .filter((sp): sp is Special => Boolean(sp))
      : [...dataset.specials]
          .filter((sp) => sp.episode_count >= 2 || isAtlasPlayableStatus(sp.availability_status))
          .sort(
            (a, b) =>
              b.episode_count - a.episode_count ||
              b.total_duration_sec - a.total_duration_sec ||
              a.start_date.localeCompare(b.start_date)
          )
          .slice(0, 12);

  const series: UnifiedRadarSeries[] = [];
  targetSpecials.forEach((sp, idx) => {
    const spEps = getEpisodesForSpecial(sp.special_id, dataset);
    const resolution = resolveSpecialEntry(sp, spEps, dataset);
    const entryEp = resolution.entryEpisode ?? spEps[0];
    if (!entryEp) return;
    const startYear = (sp.start_date || entryEp.air_date).slice(0, 4);

    series.push({
      id: sp.special_id,
      showId: dataset.show_id,
      labelKo: sp.title_ko,
      subtitleKo: `${startYear} · ${sp.episode_count}부작`,
      color: SERIES_PALETTE[idx % SERIES_PALETTE.length],
      availabilityStatus: sp.availability_status,
      representativeEpisodeId: entryEp.episode_id,
      specialId: sp.special_id,
      axes: computeDnaAxesForShowGroup(resolution.orderedArc, specialsById, sp),
    });
  });

  return series;
}

function hashStringDeterministic(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function applyDeterministicJitter(items: UnifiedExplorerDatum[]): UnifiedExplorerDatum[] {
  const buckets = new Map<string, UnifiedExplorerDatum[]>();
  for (const item of items) {
    const key = `${item.year}:${Math.round(item.durationMin / 10)}`;
    const list = buckets.get(key);
    if (list) {
      list.push(item);
    } else {
      buckets.set(key, [item]);
    }
  }

  for (const group of buckets.values()) {
    if (group.length <= 1) {
      group[0].jitterX = 0;
      group[0].jitterY = 0;
      continue;
    }
    const sorted = [...group].sort((a, b) => a.id.localeCompare(b.id));
    sorted.forEach((item, idx) => {
      const hashOffset = (hashStringDeterministic(item.id) % 360) * (Math.PI / 180);
      const angle = idx * 2.399963229728653 + hashOffset * 0.15;
      const radius = Math.min(1.4, 0.35 + Math.sqrt(idx) * 0.38);
      item.jitterX = Math.round(Math.cos(angle) * radius * 100) / 100;
      item.jitterY = Math.round(Math.sin(angle) * radius * 100) / 100;
    });
  }

  return items;
}

function computeHubUnitIntensity(unit: HubSummaryUnit): number {
  const cf = new Set(unit.cross_formats);
  if (cf.has('chase_mystery')) return 84;
  if (cf.has('long_challenge')) return 74;
  if (cf.has('game_quiz')) return 64;
  if (cf.has('music_festival')) return 60;
  if (cf.has('travel_survival')) return 56;
  if (cf.has('skit_office')) return 50;
  return 44;
}

export function buildUnifiedExplorerData(
  hub: HubIndex,
  loadedShow?: ShowDataset | null,
  mode: 'specials' | 'episodes' = 'specials'
): UnifiedExplorerDatum[] {
  if (!loadedShow) {
    const seen = new Set<string>();
    const rawUnits: HubSummaryUnit[] = [];
    const sources = [
      ...(hub.top10_units ?? []),
      ...(hub.hero_candidates ?? []),
      ...(hub.themed_rails ?? []).flatMap((r) => r.items),
      ...(hub.atlas_overview?.contact_sheet ?? []),
    ];

    for (const unit of sources) {
      const key = `${unit.show_id}:${unit.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      rawUnits.push(unit);
    }

    const filtered =
      mode === 'episodes'
        ? rawUnits
        : rawUnits.filter((u) => u.kind === 'special' || u.episode_count >= 2);
    const working = filtered.length >= 6 ? filtered : rawUnits;

    const items: UnifiedExplorerDatum[] = working.map((u) => {
      const yearPrefix = (u.year_label || '').slice(0, 4);
      const dateStr = (u.air_date && u.air_date.trim()) || (yearPrefix ? `${yearPrefix}-06-01` : '2010-06-01');
      const year = Number(dateStr.slice(0, 4)) || 2010;
      const durationMin =
        u.total_duration_sec > 0
          ? Math.max(10, Math.round((u.total_duration_sec / 60) * 10) / 10)
          : Math.max(30, u.episode_count * 65);

      return {
        id: u.id,
        showId: u.show_id,
        kind: u.kind,
        titleKo: u.title_ko,
        dateStr,
        year,
        xPct: parseDateToXPct(dateStr),
        jitterX: 0,
        jitterY: 0,
        durationMin,
        episodeCount: Math.max(1, u.episode_count),
        partsCount: Math.max(1, u.video_ids.length),
        intensityScore: computeHubUnitIntensity(u),
        crossFormat: u.cross_formats[0] ?? 'talk_special',
        primaryFormat: u.primary_format || u.cross_formats[0] || 'talk_special',
        availabilityStatus: u.availability_status,
        entryEpisodeId: u.entry_episode_id ?? u.id,
        specialId: u.special_id ?? undefined,
      };
    });

    items.sort((a, b) => a.xPct - b.xPct || a.id.localeCompare(b.id));
    return applyDeterministicJitter(items);
  }

  if (mode === 'episodes') {
    const items: UnifiedExplorerDatum[] = loadedShow.episodes.map((ep) => {
      const dateStr = ep.air_date;
      const year = Number(dateStr.slice(0, 4)) || 2010;
      return {
        id: ep.episode_id,
        showId: ep.show_id || loadedShow.show_id,
        kind: 'episode',
        titleKo: ep.title_ko,
        dateStr,
        year,
        xPct: parseDateToXPct(dateStr),
        jitterX: 0,
        jitterY: 0,
        durationMin: getEpisodeDurationMin(ep),
        episodeCount: 1,
        partsCount: ep.youtube.parts.length,
        intensityScore: computeEpisodeIntensityScore(ep),
        crossFormat: ep.cross_formats[0] ?? 'talk_special',
        primaryFormat: ep.ontology.format[0] ?? ep.cross_formats[0] ?? 'talk_special',
        availabilityStatus: ep.youtube.availability_status,
        entryEpisodeId: ep.episode_id,
        specialId: ep.special_id ?? undefined,
      };
    });
    items.sort((a, b) => a.xPct - b.xPct || a.id.localeCompare(b.id));
    return applyDeterministicJitter(items);
  }

  const items: UnifiedExplorerDatum[] = loadedShow.specials.map((sp) => {
    const spEps = getEpisodesForSpecial(sp.special_id, loadedShow);
    const resolution = resolveSpecialEntry(sp, spEps, loadedShow);
    const entryEp = resolution.entryEpisode ?? spEps[0];
    const dateStr = sp.start_date || entryEp?.air_date || '2010-01-01';
    const year = Number(dateStr.slice(0, 4)) || 2010;
    const fallbackDurationMin = spEps.reduce((sum, ep) => sum + getEpisodeDurationMin(ep), 0);
    const durationMin =
      sp.total_duration_sec > 0
        ? Math.round((sp.total_duration_sec / 60) * 10) / 10
        : Math.max(15, Math.round(fallbackDurationMin * 10) / 10);

    const episodeCount = Math.max(1, sp.episode_count || spEps.length);
    const partsCount =
      sp.total_original_parts > 0
        ? sp.total_original_parts
        : spEps.reduce((sum, ep) => sum + ep.youtube.parts.length, 0);

    const avgIntensity =
      spEps.length > 0
        ? spEps.reduce((sum, ep) => sum + computeEpisodeIntensityScore(ep), 0) / spEps.length
        : 58;
    const intensityScore = Math.max(
      12,
      Math.min(100, Math.round(avgIntensity * 0.9 + Math.min(10, episodeCount * 2)))
    );

    return {
      id: sp.special_id,
      showId: sp.show_id || loadedShow.show_id,
      kind: 'special',
      titleKo: sp.title_ko,
      dateStr,
      year,
      xPct: parseDateToXPct(dateStr),
      jitterX: 0,
      jitterY: 0,
      durationMin,
      episodeCount,
      partsCount,
      intensityScore,
      crossFormat: sp.cross_formats[0] ?? entryEp?.cross_formats[0] ?? 'talk_special',
      primaryFormat: sp.ontology.format[0] ?? entryEp?.ontology.format[0] ?? 'talk_special',
      availabilityStatus: sp.availability_status,
      entryEpisodeId: entryEp?.episode_id ?? sp.entry_episode_id ?? '',
      specialId: sp.special_id,
    };
  });

  items.sort((a, b) => a.xPct - b.xPct || a.id.localeCompare(b.id));
  return applyDeterministicJitter(items);
}

function assignMilestoneLanes<
  T extends { airDate: string; positionPct: number }
>(items: T[]): Array<T & { lane: 0 | 1 }> {
  const sorted = [...items].sort((a, b) => a.airDate.localeCompare(b.airDate));
  let lastLane0 = -999;
  let lastLane1 = -999;

  return sorted.map((item) => {
    const gap0 = item.positionPct - lastLane0;
    const gap1 = item.positionPct - lastLane1;
    const lane: 0 | 1 = gap0 >= 6 ? 0 : gap1 >= 6 ? 1 : gap0 >= gap1 ? 0 : 1;
    if (lane === 0) lastLane0 = item.positionPct;
    else lastLane1 = item.positionPct;
    return { ...item, lane };
  });
}

function buildHubContactSheet(
  atlasOverview: HubAtlasOverview,
  hub: HubIndex,
  limit: number
): UnifiedContactItem[] {
  const rawPool: HubSummaryUnit[] = [
    ...(atlasOverview.contact_sheet ?? []),
    ...(hub.top10_units ?? []),
    ...(hub.themed_rails ?? []).flatMap((r) => r.items),
  ];

  const uniqueById = new Map<string, HubSummaryUnit>();
  for (const item of rawPool) {
    if (!item.thumbnail_url || !isAtlasPlayableStatus(item.availability_status)) continue;
    const key = `${item.show_id}:${item.id}`;
    if (!uniqueById.has(key)) {
      uniqueById.set(key, item);
    }
  }

  // Round-robin pick across the 6 shows up to `limit` (default 12 -> 2 per show)
  const byShow = new Map<ShowId, HubSummaryUnit[]>();
  for (const id of ALL_SHOW_IDS) byShow.set(id, []);
  for (const unit of uniqueById.values()) {
    byShow.get(unit.show_id)?.push(unit);
  }

  const picked: UnifiedContactItem[] = [];
  const usedIds = new Set<string>();
  let round = 0;
  while (picked.length < limit && round < 10) {
    let addedInRound = false;
    for (const showId of ALL_SHOW_IDS) {
      if (picked.length >= limit) break;
      const list = byShow.get(showId) ?? [];
      if (round < list.length) {
        const u = list[round];
        const key = `${u.show_id}:${u.id}`;
        if (!usedIds.has(key)) {
          usedIds.add(key);
          picked.push({
            id: u.id,
            showId: u.show_id,
            kind: u.kind,
            titleKo: u.title_ko,
            yearLabel: u.year_label || (u.air_date || '').slice(0, 4),
            airDate: u.air_date || `${(u.year_label || '2010').slice(0, 4)}-06-01`,
            availabilityStatus: u.availability_status,
            crossFormat: u.cross_formats[0] ?? 'talk_special',
            entryEpisodeId: u.entry_episode_id ?? u.id,
            specialId: u.special_id,
            thumbnailUrl: u.thumbnail_url,
            hqThumbnailUrl: u.hq_thumbnail_url,
          });
          addedInRound = true;
        }
      }
    }
    if (!addedInRound) break;
    round += 1;
  }

  return picked;
}

export function buildUnifiedLineageAndContactSheet(
  hub: HubIndex,
  loadedShow?: ShowDataset | null,
  options: { eraId?: string; limit?: number } = {}
): UnifiedLineageAndContactSheet {
  const safeLimit = Math.max(0, Math.floor(options.limit ?? 12));

  if (!loadedShow) {
    const lineageTracks: UnifiedLineageTrack[] = (hub.atlas_overview?.lineage_tracks ?? []).map(
      (track) => {
        const rawTrack = track as unknown as Record<string, unknown>;
        const labelKo =
          (typeof rawTrack.title_ko === 'string' && rawTrack.title_ko) ||
          (typeof rawTrack.label_ko === 'string' && rawTrack.label_ko) ||
          resolveShowShortTitle(track.show_id);
        const descriptionKo =
          (typeof rawTrack.subtitle_ko === 'string' && rawTrack.subtitle_ko) ||
          (typeof rawTrack.description_ko === 'string' && rawTrack.description_ko) ||
          '';

        const rawMilestones = (track.milestones ?? []).map((m) => {
          const rawM = m as unknown as Record<string, unknown>;
          const yearNum = Number.isFinite(Number(m.year)) ? Number(m.year) : 2010;
          const airDate =
            typeof rawM.air_date === 'string' && rawM.air_date.trim()
              ? rawM.air_date.trim()
              : `${yearNum}-06-01`;
          const entryEpisodeId =
            (typeof rawM.episode_id === 'string' && rawM.episode_id) ||
            (typeof rawM.entry_episode_id === 'string' && rawM.entry_episode_id) ||
            m.id;
          const episodeCount =
            Number.isFinite(Number(rawM.episode_count)) && Number(rawM.episode_count) > 0
              ? Number(rawM.episode_count)
              : 1;
          const noteKo = typeof rawM.note_ko === 'string' ? rawM.note_ko : undefined;

          return {
            id: m.id,
            showId: (typeof rawM.show_id === 'string' ? rawM.show_id : track.show_id) as ShowId,
            titleKo: m.title_ko,
            year: yearNum,
            airDate,
            positionPct: parseDateToXPct(airDate),
            entryEpisodeId,
            specialId: m.special_id ?? null,
            availabilityStatus: m.availability_status,
            episodeCount,
            noteKo,
          };
        });
        return {
          trackId: track.track_id,
          showId: track.show_id,
          labelKo,
          descriptionKo,
          color: SHOW_FALLBACK_META[track.show_id]?.accentColor ?? '#E50914',
          milestones: assignMilestoneLanes(rawMilestones),
        };
      }
    );

    const contactSheet = buildHubContactSheet(hub.atlas_overview, hub, safeLimit);
    return { lineageTracks, contactSheet };
  }

  // Single-show mode: group specials by cross_formats (up to 4 richest format tracks)
  const formatBuckets = new Map<CrossFormatId, Special[]>();
  for (const sp of loadedShow.specials) {
    const cf = sp.cross_formats[0] ?? 'talk_special';
    const arr = formatBuckets.get(cf);
    if (arr) arr.push(sp);
    else formatBuckets.set(cf, [sp]);
  }

  const topFormats = Array.from(formatBuckets.entries())
    .sort((a, b) => b[1].length - a[1].length)
    .slice(0, 4);

  const showShort = resolveShowShortTitle(loadedShow.show_id);
  const lineageTracks: UnifiedLineageTrack[] = topFormats.map(([cf, specials]) => {
    const cfMeta = CROSS_FORMAT_META[cf];
    const sortedSpecials = [...specials]
      .sort(
        (a, b) =>
          b.episode_count - a.episode_count || a.start_date.localeCompare(b.start_date)
      )
      .slice(0, 12);

    const rawMilestones = sortedSpecials
      .map((sp) => {
        const spEps = getEpisodesForSpecial(sp.special_id, loadedShow);
        const res = resolveSpecialEntry(sp, spEps, loadedShow);
        const entryEp = res.entryEpisode ?? spEps[0];
        if (!entryEp) return null;
        const airDate = sp.start_date || entryEp.air_date;
        return {
          id: sp.special_id,
          showId: loadedShow.show_id,
          titleKo: sp.title_ko,
          year: Number(airDate.slice(0, 4)) || 2010,
          airDate,
          positionPct: parseDateToXPct(airDate),
          entryEpisodeId: entryEp.episode_id,
          specialId: sp.special_id,
          availabilityStatus: sp.availability_status,
          episodeCount: Math.max(1, sp.episode_count),
        };
      })
      .filter((m): m is NonNullable<typeof m> => Boolean(m));

    return {
      trackId: `${loadedShow.show_id}:${cf}`,
      showId: loadedShow.show_id,
      labelKo: `${showShort} · ${cfMeta.shortKo}`,
      descriptionKo: cfMeta.labelKo,
      color: cfMeta.color,
      milestones: assignMilestoneLanes(rawMilestones),
    };
  });

  // Single-show 12-cut contact sheet
  const candidates = loadedShow.episodes
    .filter((ep) => {
      if (options.eraId && options.eraId !== 'all' && ep.era_id !== options.eraId) return false;
      if (!isAtlasPlayableStatus(ep.youtube.availability_status)) return false;
      return Boolean(ep.thumbnail_url);
    })
    .sort((a, b) => a.global_number - b.global_number);

  const selectedEps: Episode[] = [];
  if (candidates.length <= safeLimit) {
    selectedEps.push(...candidates);
  } else {
    const usedIds = new Set<string>();
    const usedSpecials = new Set<string>();
    for (let slot = 0; slot < safeLimit; slot += 1) {
      const startIdx = Math.floor((slot * candidates.length) / safeLimit);
      const endIdx = Math.max(
        startIdx + 1,
        Math.floor(((slot + 1) * candidates.length) / safeLimit)
      );
      const windowEps = candidates.slice(startIdx, endIdx);
      const pick =
        windowEps.find(
          (ep) =>
            !usedIds.has(ep.episode_id) &&
            ep.youtube.availability_status === 'full_available' &&
            (!ep.special_id || !usedSpecials.has(ep.special_id))
        ) ?? windowEps.find((ep) => !usedIds.has(ep.episode_id));
      if (pick) {
        selectedEps.push(pick);
        usedIds.add(pick.episode_id);
        if (pick.special_id) usedSpecials.add(pick.special_id);
      }
    }
  }

  const contactSheet: UnifiedContactItem[] = selectedEps.map((ep) => ({
    id: ep.episode_id,
    showId: ep.show_id || loadedShow.show_id,
    kind: 'episode',
    titleKo: ep.title_ko,
    yearLabel: ep.air_date.slice(0, 4),
    airDate: ep.air_date,
    availabilityStatus: ep.youtube.availability_status,
    crossFormat: ep.cross_formats[0] ?? 'talk_special',
    entryEpisodeId: ep.episode_id,
    specialId: ep.special_id,
    thumbnailUrl: ep.thumbnail_url,
    hqThumbnailUrl: ep.hq_thumbnail_url,
    episode: ep,
  }));

  return { lineageTracks, contactSheet };
}
