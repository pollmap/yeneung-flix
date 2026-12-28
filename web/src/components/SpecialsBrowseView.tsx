import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Loader2, RotateCcw, Sparkles, X } from 'lucide-react';
import type {
  ActiveShowFilter,
  ActiveUniverseFilter,
  AvailabilityStatus,
  BrowseFilterState,
  BrowseSortMode,
  CrossFormatId,
  Episode,
  RelationshipCatalog,
  SeriesEntryUnit,
  ShowDataset,
  ShowId,
  ShowMeta,
  Special,
  SpecialScopeFilter,
  YouTubeLinkPlan,
  YouTubeUrlMode,
} from '../types/archive';
import { getEpisodesForSpecial } from '../lib/unifiedDataLoader';
import {
  getSpecialCastMembers,
  isOriginalFullPlayable,
  resolveSpecialEntry,
} from '../lib/seriesEntry';
import {
  CROSS_FORMAT_META,
  ORDERED_SHOW_IDS,
  ORDERED_UNIVERSE_IDS,
  SHOW_FALLBACK_META,
  buildOntologyLabelMap,
  getShowIdsInUniverse,
  resolveUniverseMeta,
} from '../lib/formatters';
import { SpecialSeriesCard } from './SpecialSeriesCard';
import type { DetailTarget } from './DetailModal';

export interface SpecialsBrowseViewProps {
  shows: ShowMeta[];
  loadedShows: Partial<Record<ShowId, ShowDataset>>;
  activeShow: ActiveShowFilter;
  activeUniverse?: ActiveUniverseFilter;
  relationships?: RelationshipCatalog | null;
  loadingShowId?: ShowId | null;
  onSelectShow: (showId: ActiveShowFilter) => void;
  onSelectUniverse?: (universeId: ActiveUniverseFilter) => void;
  filters: BrowseFilterState;
  urlMode: YouTubeUrlMode;
  onFiltersChange: (next: BrowseFilterState) => void;
  onOpenDetail: (target: DetailTarget) => void;
  onOpenQueueSheet: (plan: YouTubeLinkPlan, title: string) => void;
  onSwitchMode?: (nextMode: 'specials' | 'episodes') => void;
  otherTabMatchCount?: number;
}

const PAGE_SIZE = 24;

const CROSS_FORMAT_PILLS: ReadonlyArray<{ id: CrossFormatId | ''; label: string }> = [
  { id: '', label: '전체 포맷' },
  { id: 'chase_mystery', label: '추격·방탈출' },
  { id: 'travel_survival', label: '여행·야생' },
  { id: 'music_festival', label: '가요제·무대' },
  { id: 'skit_office', label: '콩트·상황극' },
  { id: 'game_quiz', label: '게임·퀴즈' },
  { id: 'long_challenge', label: '장기 프로젝트' },
  { id: 'talk_special', label: '토크·스페셜' },
];

const AVAILABILITY_RANK: Record<AvailabilityStatus, number> = {
  full_available: 6,
  segmented_only: 5,
  official_compilation: 4,
  official_highlight: 3,
  partial_available: 2,
  unavailable_on_youtube: 1,
};

export function isMultiEpisodeSpecial(sp: Special): boolean {
  return (
    sp.episode_count >= 2 ||
    Boolean(sp.entry_episode_id && !sp.episode_ids.includes(sp.entry_episode_id))
  );
}

function parseFormatTokens(formatValue: string): string[] {
  return formatValue
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function scoreSpecialSearch(query: string, sp: Special, spEpisodes: Episode[]): number {
  const needle = query.trim().toLowerCase();
  if (!needle) return 0;
  const titleLower = sp.title_ko.toLowerCase();
  if (titleLower === needle) return 100;
  if (titleLower.includes(needle)) return 80;
  if (spEpisodes.some((e) => e.title_ko.toLowerCase().includes(needle))) return 65;
  if (spEpisodes.some((e) => e.cast_members.some((c) => c.toLowerCase().includes(needle)))) return 55;
  if (spEpisodes.some((e) => e.guests.some((g) => g.toLowerCase().includes(needle)))) return 50;
  if (spEpisodes.some((e) => e.filming_locations.some((loc) => loc.toLowerCase().includes(needle)))) return 45;
  if (sp.summary_ko.toLowerCase().includes(needle)) return 35;
  if (sp.start_date.includes(needle) || sp.end_date.includes(needle)) return 25;
  return 0;
}

function specialMatchesFilters(
  sp: Special,
  spEpisodes: Episode[],
  options: {
    eraId: string;
    year: number | null;
    crossFormat: CrossFormatId | '';
    formatTokens: string[];
    mood: string;
    onlyFullAvailable: boolean;
    normalizedQuery: string;
  }
): number | null {
  if (options.eraId && sp.era_id !== options.eraId) return null;
  if (options.crossFormat && !sp.cross_formats.includes(options.crossFormat)) {
    return null;
  }
  if (
    options.formatTokens.length > 0 &&
    !options.formatTokens.some(
      (token) =>
        sp.ontology.format.includes(token) ||
        sp.cross_formats.includes(token as CrossFormatId)
    )
  ) {
    return null;
  }
  if (options.mood && !sp.ontology.mood.includes(options.mood)) return null;
  if (options.onlyFullAvailable && !isOriginalFullPlayable(sp.availability_status)) {
    return null;
  }

  if (options.year) {
    const yearStr = String(options.year);
    const matchesYear =
      spEpisodes.some((ep) => ep.air_date.startsWith(yearStr)) ||
      (sp.start_date.slice(0, 4) <= yearStr && sp.end_date.slice(0, 4) >= yearStr);
    if (!matchesYear) return null;
  }

  if (options.normalizedQuery) {
    const score = scoreSpecialSearch(options.normalizedQuery, sp, spEpisodes);
    if (score <= 0) return null;
    return score;
  }

  return 0;
}

export function countMatchingSpecialsForScope(
  dataset: ShowDataset,
  scope: SpecialScopeFilter,
  filters: Pick<
    BrowseFilterState,
    'query' | 'eraId' | 'year' | 'crossFormat' | 'format' | 'mood' | 'onlyFullAvailable'
  >
): number {
  const normalizedQuery = filters.query.trim().toLowerCase();
  const formatTokens = parseFormatTokens(filters.format);
  let count = 0;

  for (const sp of dataset.specials) {
    const isMulti = isMultiEpisodeSpecial(sp);
    if (scope === 'multi' && !isMulti) continue;
    if (scope === 'single' && isMulti) continue;

    const spEpisodes = getEpisodesForSpecial(sp.special_id, dataset);
    const score = specialMatchesFilters(sp, spEpisodes, {
      eraId: filters.eraId,
      year: filters.year,
      crossFormat: filters.crossFormat,
      formatTokens,
      mood: filters.mood,
      onlyFullAvailable: filters.onlyFullAvailable,
      normalizedQuery,
    });
    if (score !== null) count += 1;
  }

  return count;
}

function specialToUnit(
  special: Special,
  spEpisodes: Episode[],
  dataset: ShowDataset,
  episodesById: Map<string, Episode>
): SeriesEntryUnit | null {
  const resolution = resolveSpecialEntry(special, spEpisodes, dataset);
  const entryEpisode =
    resolution.entryEpisode ??
    (special.entry_episode_id ? episodesById.get(special.entry_episode_id) : undefined) ??
    spEpisodes[0];
  if (!entryEpisode) return null;

  const startYear = special.start_date?.slice(0, 4) ?? '';
  const endYear = special.end_date?.slice(0, 4) ?? '';
  const yearLabel =
    startYear && endYear
      ? startYear === endYear
        ? startYear
        : `${startYear}~${endYear}`
      : startYear || endYear || entryEpisode.air_date.slice(0, 4);

  return {
    kind: 'special',
    id: special.special_id,
    showId: special.show_id || dataset.show_id,
    title_ko: special.title_ko,
    summary_ko: special.summary_ko || entryEpisode.synopsis_ko,
    availability_status: special.availability_status,
    yearLabel,
    castMembers: getSpecialCastMembers(special, spEpisodes),
    crossFormats:
      special.cross_formats.length > 0 ? special.cross_formats : entryEpisode.cross_formats,
    primaryFormat: special.ontology.format[0] ?? entryEpisode.ontology.format[0],
    viewingContexts:
      special.ontology.viewing_context.length > 0
        ? special.ontology.viewing_context
        : entryEpisode.ontology.viewing_context,
    eraId: special.era_id || entryEpisode.era_id,
    special,
    orderedArc: resolution.orderedArc.length > 0 ? resolution.orderedArc : [entryEpisode],
    entryEpisode,
    resolution,
  };
}

function compareSpecialsBySort(a: Special, b: Special, sort: BrowseSortMode): number {
  if (sort === 'newest') {
    if (b.start_date !== a.start_date) return b.start_date.localeCompare(a.start_date);
    if (b.end_date !== a.end_date) return b.end_date.localeCompare(a.end_date);
    return a.special_id.localeCompare(b.special_id);
  }
  if (sort === 'episode_count') {
    if (b.episode_count !== a.episode_count) return b.episode_count - a.episode_count;
    if (a.start_date !== b.start_date) return a.start_date.localeCompare(b.start_date);
    return a.special_id.localeCompare(b.special_id);
  }
  if (sort === 'availability') {
    const diff =
      AVAILABILITY_RANK[b.availability_status] - AVAILABILITY_RANK[a.availability_status];
    if (diff !== 0) return diff;
    if (b.episode_count !== a.episode_count) return b.episode_count - a.episode_count;
    return a.start_date.localeCompare(b.start_date);
  }
  if (a.start_date !== b.start_date) return a.start_date.localeCompare(b.start_date);
  return a.special_id.localeCompare(b.special_id);
}

export function SpecialsBrowseView({
  shows,
  loadedShows,
  activeShow,
  activeUniverse = 'all',
  relationships = null,
  loadingShowId = null,
  onSelectShow,
  onSelectUniverse,
  filters,
  urlMode,
  onFiltersChange,
  onOpenDetail,
  onOpenQueueSheet,
  onSwitchMode,
  otherTabMatchCount,
}: SpecialsBrowseViewProps) {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const scopeShowIds: readonly ShowId[] = useMemo(() => {
    if (activeUniverse !== 'all') {
      return getShowIdsInUniverse(activeUniverse, shows, relationships);
    }
    return ORDERED_SHOW_IDS;
  }, [activeUniverse, relationships, shows]);

  // Determine which loaded datasets contribute to the Specials view
  const activeDatasets: ShowDataset[] = useMemo(() => {
    if (activeShow !== 'all') {
      const ds = loadedShows[activeShow];
      return ds ? [ds] : [];
    }
    return scopeShowIds
      .map((id) => loadedShows[id])
      .filter((ds): ds is ShowDataset => Boolean(ds));
  }, [activeShow, loadedShows, scopeShowIds]);

  const singleActiveDataset = activeShow !== 'all' ? loadedShows[activeShow] : undefined;
  const activeShowMeta = useMemo(
    () =>
      activeShow !== 'all'
        ? shows.find((s) => s.show_id === activeShow)
        : undefined,
    [activeShow, shows]
  );

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [filters, activeShow]);

  const tagLabelMap = useMemo(
    () => buildOntologyLabelMap(activeShowMeta, shows),
    [activeShowMeta, shows]
  );

  const normalizedQuery = filters.query.trim().toLowerCase();
  const formatTokens = useMemo(() => parseFormatTokens(filters.format), [filters.format]);

  const {
    filteredEntries,
    multiTotalCount,
    singleTotalCount,
    totalSpecialCount,
    singleMatchesCount,
    allMatchesCount,
  } = useMemo(() => {
    const scored: Array<{ unit: SeriesEntryUnit; special: Special; dataset: ShowDataset; score: number }> = [];
    let multiTotal = 0;
    let singleTotal = 0;
    let totalSp = 0;
    let singleMatches = 0;
    let allMatches = 0;

    for (const ds of activeDatasets) {
      const epMap = new Map<string, Episode>(ds.episodes.map((e) => [e.episode_id, e]));
      for (const sp of ds.specials) {
        totalSp += 1;
        const isMulti = isMultiEpisodeSpecial(sp);
        if (isMulti) multiTotal += 1;
        else singleTotal += 1;

        const spEpisodes = getEpisodesForSpecial(sp.special_id, ds);
        const score = specialMatchesFilters(sp, spEpisodes, {
          eraId: filters.eraId,
          year: filters.year,
          crossFormat: filters.crossFormat,
          formatTokens,
          mood: filters.mood,
          onlyFullAvailable: filters.onlyFullAvailable,
          normalizedQuery,
        });
        if (score === null) continue;

        allMatches += 1;
        if (!isMulti) singleMatches += 1;

        if (filters.specialScope === 'multi' && !isMulti) continue;
        if (filters.specialScope === 'single' && isMulti) continue;

        const unit = specialToUnit(sp, spEpisodes, ds, epMap);
        if (unit) {
          scored.push({ unit, special: sp, dataset: ds, score });
        }
      }
    }

    if (filters.sort === 'balanced') {
      const buckets = new Map<ShowId, typeof scored>();
      for (const id of scopeShowIds) buckets.set(id, []);
      for (const item of scored) {
        const list = buckets.get(item.unit.showId);
        if (list) list.push(item);
      }
      for (const list of buckets.values()) {
        list.sort((a, b) => {
          if (normalizedQuery && b.score !== a.score) {
            return b.score - a.score;
          }
          return compareSpecialsBySort(a.special, b.special, 'chronological');
        });
      }
      const interleaved: typeof scored = [];
      let round = 0;
      while (true) {
        let added = false;
        for (const id of scopeShowIds) {
          const list = buckets.get(id);
          if (list && round < list.length) {
            interleaved.push(list[round]);
            added = true;
          }
        }
        if (!added) break;
        round += 1;
      }
      scored.splice(0, scored.length, ...interleaved);
    } else {
      scored.sort((a, b) => {
        if (normalizedQuery && b.score !== a.score) {
          return b.score - a.score;
        }
        return compareSpecialsBySort(a.special, b.special, filters.sort);
      });
    }

    return {
      filteredEntries: scored,
      multiTotalCount: multiTotal,
      singleTotalCount: singleTotal,
      totalSpecialCount: totalSp,
      singleMatchesCount: singleMatches,
      allMatchesCount: allMatches,
    };
  }, [
    activeDatasets,
    filters.crossFormat,
    filters.eraId,
    filters.mood,
    filters.onlyFullAvailable,
    filters.sort,
    filters.specialScope,
    filters.year,
    formatTokens,
    normalizedQuery,
    scopeShowIds,
  ]);

  const totalItems = filteredEntries.length;
  const visibleEntries = filteredEntries.slice(0, visibleCount);
  const hasMore = totalItems > visibleCount;

  const defaultSort: BrowseSortMode = activeShow === 'all' ? 'balanced' : 'chronological';

  const hasActiveFilters = Boolean(
    filters.query.trim() ||
      filters.eraId ||
      filters.year !== null ||
      filters.crossFormat ||
      filters.format ||
      filters.mood ||
      filters.onlyFullAvailable ||
      filters.specialScope !== 'multi' ||
      filters.sort !== defaultSort
  );

  const updateFilter = <K extends keyof BrowseFilterState>(
    key: K,
    value: BrowseFilterState[K]
  ) => {
    onFiltersChange({ ...filters, [key]: value });
  };

  const handleResetFilters = () => {
    onFiltersChange({
      query: '',
      showId: activeShow,
      eraId: '',
      year: null,
      crossFormat: '',
      format: '',
      mood: '',
      onlyFullAvailable: false,
      specialScope: 'multi',
      sort: defaultSort,
    });
  };

  const activeMoodLabel = filters.mood ? (tagLabelMap.get(filters.mood) ?? filters.mood) : null;
  const activeFormatLabel = useMemo(() => {
    if (formatTokens.length === 0) return null;
    return formatTokens
      .map(
        (id) =>
          CROSS_FORMAT_META[id as CrossFormatId]?.shortKo ??
          tagLabelMap.get(id) ??
          id
      )
      .join(' · ');
  }, [formatTokens, tagLabelMap]);

  const showExpandSingleBanner =
    filters.specialScope === 'multi' &&
    totalItems > 0 &&
    singleMatchesCount > 0 &&
    Boolean(
      normalizedQuery ||
        filters.crossFormat ||
        filters.format ||
        filters.mood ||
        filters.eraId
    );

  const loadedShowCount = activeDatasets.length;
  const activeUniverseMeta =
    activeUniverse !== 'all' ? resolveUniverseMeta(activeUniverse, relationships) : null;

  return (
    <section
      data-testid="specials-browse-view"
      className="px-3 sm:px-8 lg:px-12 pt-4 sm:pt-6 pb-10 max-w-[1600px] mx-auto space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-3 border-b border-[rgba(245,242,235,0.10)]">
        <div className="space-y-1 min-w-0">
          <p className="text-[11px] font-extrabold tracking-[0.14em] text-[#E50914] uppercase">
            {activeShowMeta
              ? `${activeShowMeta.short_title} · ${activeShowMeta.years_label}`
              : activeUniverseMeta
                ? `${activeUniverseMeta.short_title} 연작 · 대형 아크`
                : '12대 예능 연작 · 대형 아크'}
          </p>
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h1 className="text-xl sm:text-3xl font-black text-[#F5F2EB] tracking-tight">
              특집 컬렉션
            </h1>
            <span className="text-[12.5px] sm:text-[13.5px] font-bold text-[#9A9A9A] tabular-nums">
              {totalItems}편
            </span>
          </div>
          <p className="text-[12.5px] text-[#A0A0A0] leading-relaxed">
            여러 주에 걸쳐 이어진 대표 특집·탈출 아크·해외 원정을 묶어 항상 1화부터 정주행합니다.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {filters.query.trim() && (
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-[4px] bg-[#1D1D1D] text-[12px] text-[#D2D2D2]">
              <span>
                &ldquo;<strong className="text-[#F5F2EB]">{filters.query.trim()}</strong>&rdquo;
              </span>
              <button
                type="button"
                onClick={() => updateFilter('query', '')}
                aria-label="검색어 지우기"
                className="w-5 h-5 rounded-full bg-[#2C2C2C] hover:bg-[#3A3A3A] flex items-center justify-center text-white cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}

          {normalizedQuery && typeof otherTabMatchCount === 'number' && otherTabMatchCount > 0 && onSwitchMode && (
            <button
              type="button"
              onClick={() => onSwitchMode('episodes')}
              data-testid="cross-tab-switch-episodes"
              className="min-h-[32px] px-3 rounded-full bg-[#242424] hover:bg-[#323232] border border-[rgba(245,242,235,0.16)] text-[12px] font-bold text-[#F5F2EB] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>전체 회차에서도 {otherTabMatchCount}화 검색됨</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#E50914]" />
            </button>
          )}
        </div>
      </div>

      {/* Universe & Show filter pills */}
      <div className="space-y-2.5">
        {onSelectUniverse && (
          <div
            role="group"
            aria-label="특집 유니버스 전환"
            className="flex items-center sm:flex-wrap gap-1.5 overflow-x-auto sm:overflow-visible no-scrollbar pb-0.5"
          >
            <button
              type="button"
              data-testid="specials-universe-pill-all"
              aria-pressed={activeUniverse === 'all'}
              onClick={() => onSelectUniverse('all')}
              className={`min-h-[30px] px-3 rounded-full text-[11.5px] font-extrabold whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                activeUniverse === 'all'
                  ? 'bg-[#E50914] border-[#E50914] text-white'
                  : 'bg-[#181818] border-white/12 text-[#B3B3B3] hover:bg-[#242424] hover:text-white'
              }`}
            >
              전체 12예능
            </button>
            {ORDERED_UNIVERSE_IDS.map((uId) => {
              const uMeta = resolveUniverseMeta(uId, relationships);
              const uSelected = activeUniverse === uId;
              const uCount = getShowIdsInUniverse(uId, shows, relationships).length;
              return (
                <button
                  key={uId}
                  type="button"
                  data-testid={`specials-universe-pill-${uId}`}
                  aria-pressed={uSelected}
                  onClick={() => onSelectUniverse(uId)}
                  style={
                    uSelected
                      ? { borderColor: uMeta.accent_color, backgroundColor: '#252525' }
                      : undefined
                  }
                  className={`min-h-[30px] px-3 rounded-full text-[11.5px] font-bold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
                    uSelected
                      ? 'text-white'
                      : 'bg-[#181818] border-white/10 text-[#B3B3B3] hover:bg-[#242424] hover:text-white'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: uMeta.accent_color }}
                  />
                  <span>{uMeta.short_title}</span>
                  <span className="text-[10.5px] opacity-75 tabular-nums">({uCount})</span>
                </button>
              );
            })}
          </div>
        )}

        <div
          role="group"
          aria-label="프로그램별 특집 선택"
          className="flex items-center sm:flex-wrap gap-1.5 overflow-x-auto sm:overflow-visible no-scrollbar pb-1"
        >
          {loadedShowCount >= 2 && (
            <button
              type="button"
              onClick={() => onSelectShow('all')}
              data-testid="specials-show-pill-all"
              aria-pressed={activeShow === 'all'}
              className={`min-h-[34px] px-3.5 rounded-[4px] text-[12px] font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer border ${
                activeShow === 'all'
                  ? 'bg-[#E50914] border-[#E50914] text-white'
                  : 'bg-[#191919] border-[rgba(245,242,235,0.10)] text-[#C8C8C8] hover:bg-[#252525] hover:text-white'
              }`}
            >
              불러온 예능 전체 ({loadedShowCount})
            </button>
          )}
          {scopeShowIds.map((id) => {
            const meta = shows.find((s) => s.show_id === id);
            const fb = SHOW_FALLBACK_META[id];
            const active = activeShow === id;
            const isLoading = loadingShowId === id;
            const isLoaded = Boolean(loadedShows[id]);
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectShow(id)}
                data-testid={`specials-show-pill-${id}`}
                aria-pressed={active}
                className={`min-h-[34px] px-3.5 rounded-[4px] text-[12px] font-bold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors cursor-pointer border ${
                  active
                    ? 'bg-[#F5F2EB] border-[#F5F2EB] text-[#141414]'
                    : 'bg-[#191919] border-[rgba(245,242,235,0.10)] text-[#C8C8C8] hover:bg-[#252525] hover:text-white'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: meta?.accent_color ?? fb.accentColor }}
                />
                <span>{meta?.short_title ?? fb.shortTitle}</span>
                {isLoading && <Loader2 className="w-3 h-3 animate-spin" />}
                {!isLoading && meta && meta.special_count > 0 && (
                  <span className="text-[10.5px] opacity-75 tabular-nums">
                    {isLoaded ? meta.special_count : `${meta.special_count}편`}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Cross-format pills */}
        <div
          role="group"
          aria-label="크로스쇼 포맷 분류"
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1"
        >
          {CROSS_FORMAT_PILLS.map((pill) => {
            const active = filters.crossFormat === pill.id;
            return (
              <button
                key={pill.id || 'all-formats'}
                type="button"
                onClick={() => updateFilter('crossFormat', pill.id)}
                data-testid={`special-cross-format-${pill.id || 'all'}`}
                aria-pressed={active}
                className={`min-h-[32px] px-3 rounded-[4px] text-[11.5px] font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer border ${
                  active
                    ? 'bg-[#E50914] border-[#E50914] text-white'
                    : 'bg-[#191919] border-[rgba(245,242,235,0.10)] text-[#C8C8C8] hover:bg-[#252525] hover:text-white'
                }`}
              >
                {pill.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2 pb-2 border-b border-[rgba(245,242,235,0.08)]">
          <div className="flex flex-wrap items-center gap-1.5">
            <div
              role="group"
              aria-label="특집 구성 구분"
              className="inline-flex flex-wrap items-center gap-1"
            >
              {(
                [
                  {
                    id: 'multi',
                    label: `연작 2화+ (${multiTotalCount})`,
                    testId: 'special-scope-multi',
                  },
                  {
                    id: 'single',
                    label: `단편 특집 (${singleTotalCount})`,
                    testId: 'special-scope-single',
                  },
                  {
                    id: 'all',
                    label: `전체 ${totalSpecialCount}편`,
                    testId: 'special-scope-all',
                  },
                ] as Array<{ id: SpecialScopeFilter; label: string; testId: string }>
              ).map((scope) => {
                const active = filters.specialScope === scope.id;
                return (
                  <button
                    key={scope.id}
                    type="button"
                    onClick={() => updateFilter('specialScope', scope.id)}
                    data-testid={scope.testId}
                    aria-pressed={active}
                    className={`min-h-[32px] px-3 rounded-full text-[11.5px] sm:text-[12px] font-bold transition-colors cursor-pointer tabular-nums ${
                      active
                        ? 'bg-[#F5F2EB] text-[#141414]'
                        : 'bg-[#1D1D1D] text-[#D2D2D2] hover:bg-[#2C2C2C] hover:text-white'
                    }`}
                  >
                    {scope.label}
                  </button>
                );
              })}
            </div>

            {activeFormatLabel && (
              <span
                data-testid="active-format-filter-badge"
                className="inline-flex items-center gap-1.5 min-h-[32px] px-3 rounded-full bg-[#2A2A2A] border border-[rgba(245,242,235,0.18)] text-[#F5F2EB] text-[11.5px] font-bold"
              >
                <span>#{activeFormatLabel}</span>
                <button
                  type="button"
                  onClick={() => updateFilter('format', '')}
                  aria-label="장르 필터 해제"
                  className="hover:opacity-75 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            )}

            {activeMoodLabel && (
              <span
                data-testid="active-mood-filter-badge"
                className="inline-flex items-center gap-1.5 min-h-[32px] px-3 rounded-full bg-[#E50914] text-white text-[11.5px] font-bold"
              >
                <span>#{activeMoodLabel}</span>
                <button
                  type="button"
                  onClick={() => updateFilter('mood', '')}
                  aria-label="분위기 필터 해제"
                  data-testid="clear-mood-filter-btn"
                  className="hover:opacity-80 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5 sm:gap-2">
            {singleActiveDataset && (
              <select
                aria-label="시대·시즌 선택"
                value={filters.eraId}
                onChange={(e) => updateFilter('eraId', e.target.value)}
                className="min-h-[34px] w-full sm:w-auto px-2.5 rounded-[4px] bg-[#1E1E1E] text-[#E5E5E5] text-[12px] font-semibold border-b border-[rgba(245,242,235,0.14)] focus:outline-none focus:border-[#F5F2EB]/60 cursor-pointer"
              >
                <option value="">전체 시즌·시대</option>
                {singleActiveDataset.eras.map((era) => (
                  <option key={era.era_id} value={era.era_id}>
                    {era.short_label}
                  </option>
                ))}
              </select>
            )}

            <select
              aria-label="정렬 기준"
              value={filters.sort}
              onChange={(e) => updateFilter('sort', e.target.value as BrowseSortMode)}
              className="min-h-[34px] w-full sm:w-auto px-2.5 rounded-[4px] bg-[#1E1E1E] text-[#E5E5E5] text-[12px] font-semibold border-b border-[rgba(245,242,235,0.14)] focus:outline-none focus:border-[#F5F2EB]/60 cursor-pointer"
            >
              <option value="balanced">예능별 균형순</option>
              <option value="chronological">방영순</option>
              <option value="newest">최신순</option>
              <option value="episode_count">화수 많은 순</option>
              <option value="availability">재생 가능순</option>
            </select>

            <div className="col-span-2 sm:col-span-1 flex items-center gap-1.5 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => updateFilter('onlyFullAvailable', !filters.onlyFullAvailable)}
                data-testid="toggle-only-full"
                aria-pressed={filters.onlyFullAvailable}
                className={`flex-1 sm:flex-none min-h-[34px] px-2.5 sm:px-3 rounded-[4px] text-[11.5px] sm:text-[12px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  filters.onlyFullAvailable
                    ? 'bg-[#46D369] text-[#141414]'
                    : 'bg-[#1E1E1E] text-[#D2D2D2] hover:bg-[#2C2C2C] hover:text-white'
                }`}
              >
                원본·분할 완편만
              </button>

              <button
                type="button"
                onClick={handleResetFilters}
                data-testid="reset-filters-btn"
                disabled={!hasActiveFilters}
                aria-label="필터 초기화"
                className="min-h-[34px] px-2.5 rounded-[4px] bg-[#1E1E1E] hover:bg-[#2C2C2C] disabled:opacity-40 text-[#D2D2D2] text-[11.5px] sm:text-[12px] font-semibold inline-flex items-center justify-center gap-1 shrink-0 transition-colors cursor-pointer disabled:cursor-default whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>초기화</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {showExpandSingleBanner && (
        <div
          data-testid="specials-expand-single-banner"
          className="rounded-[5px] bg-[#1B1B1B] border border-[rgba(245,242,235,0.12)] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px]"
        >
          <span className="text-[#C8C8C8] inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#F5C518] shrink-0" />
            <span>
              단편 특집 <strong className="text-white tabular-nums">{singleMatchesCount}편</strong>도
              조건에 맞습니다.
            </span>
          </span>
          <button
            type="button"
            onClick={() => updateFilter('specialScope', 'all')}
            data-testid="expand-to-all-specials-btn"
            className="min-h-[30px] px-3 rounded-[4px] bg-[#2B2B2B] hover:bg-[#3A3A3A] text-[#F5F2EB] font-bold transition-colors cursor-pointer whitespace-nowrap"
          >
            단편 포함 전체({totalSpecialCount}편)에서 보기
          </button>
        </div>
      )}

      {loadingShowId && activeDatasets.length === 0 ? (
        <div className="rounded-lg bg-[#181818] border border-[rgba(245,242,235,0.08)] p-12 text-center space-y-3">
          <Loader2 className="w-6 h-6 text-[#E50914] animate-spin mx-auto" />
          <p className="text-[14px] font-bold text-white">특집 아카이브를 불러오는 중입니다...</p>
        </div>
      ) : totalItems === 0 ? (
        <div className="rounded-lg bg-[#181818] border border-[rgba(245,242,235,0.08)] p-10 text-center space-y-3">
          <p className="text-[15px] font-bold text-white">조건에 맞는 특집이 없습니다.</p>
          <p className="text-[13px] text-[#808080]">
            {filters.specialScope !== 'all' && allMatchesCount > 0
              ? `단편 특집을 포함한 전체 범위에는 ${allMatchesCount}편이 있습니다.`
              : '검색어나 필터를 초기화하면 전체 특집 컬렉션을 다시 볼 수 있습니다.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {filters.specialScope !== 'all' && allMatchesCount > 0 && (
              <button
                type="button"
                onClick={() => updateFilter('specialScope', 'all')}
                data-testid="empty-expand-to-all-btn"
                className="min-h-[40px] px-4 rounded-[4px] bg-[#E50914] hover:bg-[#F6121D] text-white text-[13px] font-extrabold cursor-pointer"
              >
                단편 포함 전체({totalSpecialCount}편)에서 보기
              </button>
            )}
            <button
              type="button"
              onClick={handleResetFilters}
              className="min-h-[40px] px-4 rounded-[4px] bg-white text-[#141414] text-[13px] font-extrabold cursor-pointer"
            >
              필터 초기화
            </button>
          </div>
        </div>
      ) : (
        <div
          data-testid="browse-specials-list"
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5"
        >
          {visibleEntries.map(({ unit, dataset }) => (
            <SpecialSeriesCard
              key={`${unit.showId}-${unit.id}`}
              unit={unit}
              dataset={dataset}
              shows={shows}
              urlMode={urlMode}
              onOpenDetail={onOpenDetail}
              onOpenQueueSheet={onOpenQueueSheet}
              hideShowBadge={activeShow !== 'all'}
            />
          ))}
        </div>
      )}

      {hasMore && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
            data-testid="browse-load-more-btn"
            className="min-h-[44px] px-6 rounded-[4px] bg-[#262626] hover:bg-[#343434] text-white text-[13px] font-bold transition-colors cursor-pointer tabular-nums"
          >
            더 보기 ({totalItems - visibleCount}편 남음)
          </button>
        </div>
      )}
    </section>
  );
}

export default SpecialsBrowseView;
