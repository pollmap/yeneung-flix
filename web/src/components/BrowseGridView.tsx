import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Loader2, RotateCcw, X } from 'lucide-react';
import type {
  ActiveShowFilter,
  ActiveUniverseFilter,
  AvailabilityStatus,
  BrowseFilterState,
  BrowseSortMode,
  CrossFormatId,
  Episode,
  Era,
  RelationshipCatalog,
  ShowDataset,
  ShowId,
  ShowMeta,
  Special,
  YouTubeLinkPlan,
  YouTubeUrlMode,
} from '../types/archive';
import { isOriginalFullPlayable } from '../lib/seriesEntry';
import {
  ORDERED_SHOW_IDS,
  ORDERED_UNIVERSE_IDS,
  SHOW_FALLBACK_META,
  buildOntologyLabelMap,
  getShowIdsInUniverse,
  resolveUniverseMeta,
} from '../lib/formatters';
import { BrowseTimelineStrip } from './BrowseTimelineStrip';
import { EpisodeGuideRow } from './EpisodeGuideRow';
import { SpecialsBrowseView, countMatchingSpecialsForScope } from './SpecialsBrowseView';
import type { DetailTarget } from './DetailModal';

export interface BrowseGridViewProps {
  shows: ShowMeta[];
  loadedShows: Partial<Record<ShowId, ShowDataset>>;
  activeShow: ActiveShowFilter;
  activeUniverse?: ActiveUniverseFilter;
  relationships?: RelationshipCatalog | null;
  loadingShowId?: ShowId | null;
  errorShowId?: ShowId | null;
  onRetryShow?: (showId: ShowId) => void;
  onSelectShow: (showId: ActiveShowFilter) => void;
  onSelectUniverse?: (universeId: ActiveUniverseFilter) => void;
  mode: 'specials' | 'episodes';
  filters: BrowseFilterState;
  urlMode: YouTubeUrlMode;
  onFiltersChange: (next: BrowseFilterState) => void;
  onOpenDetail: (target: DetailTarget) => void;
  onOpenQueueSheet: (plan: YouTubeLinkPlan, title: string) => void;
  onSwitchMode?: (nextMode: 'specials' | 'episodes') => void;
  otherTabMatchCount?: number;
}

export const DEFAULT_BROWSE_FILTERS: BrowseFilterState = {
  query: '',
  showId: 'all',
  eraId: '',
  year: null,
  crossFormat: '',
  format: '',
  mood: '',
  onlyFullAvailable: false,
  specialScope: 'multi',
  sort: 'chronological',
};

const PAGE_SIZE = 30;

const CROSS_FORMAT_OPTIONS: ReadonlyArray<{ id: CrossFormatId | ''; label: string }> = [
  { id: '', label: '전체' },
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

function parseFormatTokens(formatValue: string): string[] {
  return formatValue
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function compareEpisodesBySort(a: Episode, b: Episode, sort: BrowseSortMode): number {
  if (sort === 'newest') {
    return b.global_number - a.global_number;
  }
  if (sort === 'episode_count') {
    return b.youtube.parts.length - a.youtube.parts.length || a.global_number - b.global_number;
  }
  if (sort === 'availability') {
    return (
      AVAILABILITY_RANK[b.youtube.availability_status] -
        AVAILABILITY_RANK[a.youtube.availability_status] || a.global_number - b.global_number
    );
  }
  return a.global_number - b.global_number;
}

function scoreEpisodeSearch(query: string, ep: Episode, specialTitle: string): number {
  const needle = query.trim().toLowerCase();
  if (!needle) return 0;
  const titleLower = ep.title_ko.toLowerCase();
  if (titleLower === needle) return 100;
  if (titleLower.includes(needle)) return 80;
  if (`${ep.episode_number}화` === needle || String(ep.episode_number) === needle) return 85;
  if (`${ep.global_number}화` === needle || String(ep.global_number) === needle) return 75;
  if (specialTitle.toLowerCase().includes(needle)) return 65;
  if (ep.cast_members.some((c) => c.toLowerCase().includes(needle))) return 55;
  if (ep.guests.some((g) => g.toLowerCase().includes(needle))) return 50;
  if (ep.filming_locations.some((l) => l.toLowerCase().includes(needle))) return 45;
  if (ep.synopsis_ko.toLowerCase().includes(needle)) return 35;
  if (ep.air_date.includes(needle)) return 25;
  return 0;
}

export function EpisodesGuideView({
  shows,
  loadedShows,
  activeShow,
  activeUniverse = 'all',
  relationships = null,
  loadingShowId = null,
  errorShowId = null,
  onRetryShow,
  onSelectShow,
  onSelectUniverse,
  filters,
  urlMode,
  onFiltersChange,
  onOpenDetail,
  onOpenQueueSheet,
  onSwitchMode,
  otherTabMatchCount,
}: Omit<BrowseGridViewProps, 'mode'>) {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  // In full-episode schedule mode, pick the active single show (respecting activeUniverse fallback)
  const effectiveShowId: ShowId = useMemo(() => {
    if (activeShow !== 'all') return activeShow;
    if (activeUniverse !== 'all') {
      const universeShows = getShowIdsInUniverse(activeUniverse, shows, relationships);
      const firstLoadedInUniverse = universeShows.find((id) => Boolean(loadedShows[id]));
      return firstLoadedInUniverse ?? universeShows[0] ?? 'mudo';
    }
    const firstLoaded = ORDERED_SHOW_IDS.find((id) => Boolean(loadedShows[id]));
    return firstLoaded ?? shows[0]?.show_id ?? 'mudo';
  }, [activeShow, activeUniverse, loadedShows, relationships, shows]);

  const dataset = loadedShows[effectiveShowId];
  const showMeta = useMemo(
    () => shows.find((s) => s.show_id === effectiveShowId),
    [effectiveShowId, shows]
  );

  // If user is on Episodes tab and effectiveShowId isn't loaded yet, trigger lazy load (stop retrying on error)
  useEffect(() => {
    if (!dataset && loadingShowId !== effectiveShowId && errorShowId !== effectiveShowId) {
      onSelectShow(effectiveShowId);
    }
  }, [dataset, effectiveShowId, errorShowId, loadingShowId, onSelectShow]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [filters, effectiveShowId]);

  const tagLabelMap = useMemo(
    () => buildOntologyLabelMap(showMeta, shows),
    [showMeta, shows]
  );

  const availableYears = useMemo(() => {
    if (!dataset) return [];
    const years = new Set<number>();
    for (const ep of dataset.episodes) {
      const y = Number(ep.air_date.slice(0, 4));
      if (Number.isFinite(y) && y > 0) years.add(y);
    }
    return [...years].sort((a, b) => a - b);
  }, [dataset]);

  const { specialsById, erasById, sharedVideoIds } = useMemo(() => {
    const spMap = new Map<string, Special>();
    const eraMap = new Map<string, Era>();
    const sharedVids = new Set<string>();
    if (!dataset) {
      return { specialsById: spMap, erasById: eraMap, sharedVideoIds: sharedVids };
    }
    for (const sp of dataset.specials) spMap.set(sp.special_id, sp);
    for (const era of dataset.eras) eraMap.set(era.era_id, era);

    // Detect video_ids shared across multiple episodes of the same multi-episode arc
    const vidToEps = new Map<string, Set<string>>();
    for (const ep of dataset.episodes) {
      for (const p of ep.youtube.parts) {
        if (!p.video_id) continue;
        const set = vidToEps.get(p.video_id);
        if (set) set.add(ep.episode_id);
        else vidToEps.set(p.video_id, new Set([ep.episode_id]));
      }
    }
    for (const [vid, epSet] of vidToEps.entries()) {
      if (epSet.size >= 2) sharedVids.add(vid);
    }

    return { specialsById: spMap, erasById: eraMap, sharedVideoIds: sharedVids };
  }, [dataset]);

  const normalizedQuery = filters.query.trim().toLowerCase();
  const formatTokens = useMemo(() => parseFormatTokens(filters.format), [filters.format]);

  const filteredEpisodes = useMemo(() => {
    if (!dataset) return [];
    const scored: Array<{ episode: Episode; score: number }> = [];

    for (const ep of dataset.episodes) {
      if (filters.eraId && ep.era_id !== filters.eraId) continue;
      if (filters.year && !ep.air_date.startsWith(String(filters.year))) continue;
      if (filters.crossFormat && !ep.cross_formats.includes(filters.crossFormat)) continue;
      if (
        formatTokens.length > 0 &&
        !formatTokens.some(
          (token) =>
            ep.ontology.format.includes(token) ||
            ep.cross_formats.includes(token as CrossFormatId)
        )
      ) {
        continue;
      }
      if (filters.mood && !ep.ontology.mood.includes(filters.mood)) continue;
      if (filters.onlyFullAvailable && !isOriginalFullPlayable(ep.youtube.availability_status)) {
        continue;
      }

      let score = 0;
      if (normalizedQuery) {
        const spTitle = ep.special_id ? (specialsById.get(ep.special_id)?.title_ko ?? '') : '';
        score = scoreEpisodeSearch(normalizedQuery, ep, spTitle);
        if (score <= 0) continue;
      }

      scored.push({ episode: ep, score });
    }

    scored.sort((a, b) => {
      if (normalizedQuery && b.score !== a.score) {
        return b.score - a.score;
      }
      return compareEpisodesBySort(a.episode, b.episode, filters.sort);
    });

    return scored.map((item) => item.episode);
  }, [
    dataset,
    filters.crossFormat,
    filters.eraId,
    filters.mood,
    filters.onlyFullAvailable,
    filters.sort,
    filters.year,
    formatTokens,
    normalizedQuery,
    specialsById,
  ]);

  const computedSpecialMatchCount = useMemo(() => {
    if (typeof otherTabMatchCount === 'number') return otherTabMatchCount;
    if (!dataset || !normalizedQuery) return 0;
    return countMatchingSpecialsForScope(dataset, 'all', {
      query: filters.query,
      eraId: '',
      year: null,
      crossFormat: '',
      format: '',
      mood: '',
      onlyFullAvailable: filters.onlyFullAvailable,
    });
  }, [dataset, filters.onlyFullAvailable, filters.query, normalizedQuery, otherTabMatchCount]);

  const totalItems = filteredEpisodes.length;
  const visibleEpisodes = filteredEpisodes.slice(0, visibleCount);
  const hasMore = totalItems > visibleCount;

  const hasActiveFilters = Boolean(
    filters.query.trim() ||
      filters.eraId ||
      filters.year !== null ||
      filters.crossFormat ||
      filters.format ||
      filters.mood ||
      filters.onlyFullAvailable ||
      (filters.sort !== 'chronological' && filters.sort !== 'balanced')
  );

  const updateFilter = <K extends keyof BrowseFilterState>(
    key: K,
    value: BrowseFilterState[K]
  ) => {
    onFiltersChange({ ...filters, [key]: value });
  };

  const handleResetFilters = () => {
    onFiltersChange({ ...DEFAULT_BROWSE_FILTERS, showId: effectiveShowId });
  };

  const activeMoodLabel = filters.mood ? (tagLabelMap.get(filters.mood) ?? filters.mood) : null;
  const fallbackShow = SHOW_FALLBACK_META[effectiveShowId];

  return (
    <section
      data-testid="browse-grid-view"
      className="px-3 sm:px-8 lg:px-12 pt-4 sm:pt-6 pb-10 max-w-[1600px] mx-auto space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-3 border-b border-[rgba(245,242,235,0.10)]">
        <div className="space-y-1 min-w-0">
          <p className="text-[11px] font-extrabold tracking-[0.14em] text-[#B3B3B3] uppercase">
            방송 편성표 · {showMeta?.years_label ?? fallbackShow.yearsLabel}
          </p>
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h1 className="text-xl sm:text-3xl font-black text-[#F5F2EB] tracking-tight">
              {showMeta?.short_title ?? fallbackShow.shortTitle} 전체 회차
            </h1>
            <span className="text-[12.5px] sm:text-[13.5px] font-bold text-[#9A9A9A] tabular-nums">
              {totalItems}화
            </span>
          </div>
          <p className="text-[12.5px] text-[#A0A0A0] leading-relaxed">
            {showMeta?.summary_ko ||
              '방영일순 전 회차 편성표에서 날짜·출연진·게스트·촬영지별로 찾고 단일 회차로 바로 재생합니다.'}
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

          {normalizedQuery && computedSpecialMatchCount > 0 && onSwitchMode && (
            <button
              type="button"
              onClick={() => onSwitchMode('specials')}
              data-testid="cross-tab-switch-specials"
              className="min-h-[32px] px-3 rounded-full bg-[#242424] hover:bg-[#323232] border border-[rgba(245,242,235,0.16)] text-[12px] font-bold text-[#F5F2EB] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>특집에서도 {computedSpecialMatchCount}편 검색됨</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#E50914]" />
            </button>
          )}
        </div>
      </div>

      {/* Universe & 12-Show switcher bar (never trapped inside a single universe) */}
      <div className="space-y-2">
        {onSelectUniverse && (
          <div
            role="group"
            aria-label="편성표 유니버스 전환"
            className="flex items-center sm:flex-wrap gap-1.5 overflow-x-auto sm:overflow-visible no-scrollbar pb-0.5"
          >
            <button
              type="button"
              data-testid="episodes-universe-pill-all"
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
                  data-testid={`episodes-universe-pill-${uId}`}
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
          aria-label="편성표 프로그램 선택"
          className="flex items-center sm:flex-wrap gap-1.5 overflow-x-auto sm:overflow-visible no-scrollbar pb-1"
        >
          {(activeUniverse !== 'all'
            ? getShowIdsInUniverse(activeUniverse, shows, relationships)
            : ORDERED_SHOW_IDS
          ).map((id) => {
            const meta = shows.find((s) => s.show_id === id);
            const fb = SHOW_FALLBACK_META[id];
            const active = effectiveShowId === id;
            const isLoading = loadingShowId === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectShow(id)}
                data-testid={`episodes-show-pill-${id}`}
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
                {!isLoading && meta && meta.episode_count > 0 && (
                  <span className="text-[10.5px] opacity-75 tabular-nums">
                    {meta.episode_count}화
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {!dataset ? (
        errorShowId === effectiveShowId ? (
          <div className="rounded-lg bg-[#181818] border border-[rgba(245,242,235,0.08)] p-12 text-center space-y-3">
            <p className="text-[14px] font-bold text-white">
              {showMeta?.short_title ?? fallbackShow.shortTitle} 전체 회차 편성표를 불러오지 못했습니다.
            </p>
            <button
              type="button"
              onClick={() => (onRetryShow ? onRetryShow(effectiveShowId) : onSelectShow(effectiveShowId))}
              className="min-h-[40px] px-4 rounded-[4px] bg-[#E50914] hover:bg-[#F6121D] text-white text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>다시 불러오기</span>
            </button>
          </div>
        ) : (
          <div className="rounded-lg bg-[#181818] border border-[rgba(245,242,235,0.08)] p-12 text-center space-y-3">
            <Loader2 className="w-6 h-6 text-[#E50914] animate-spin mx-auto" />
            <p className="text-[14px] font-bold text-white">
              {showMeta?.short_title ?? fallbackShow.shortTitle} 전체 회차 편성표를 불러오는 중입니다...
            </p>
          </div>
        )
      ) : (
        <>
          <div className="space-y-2.5">
            <BrowseTimelineStrip
              dataset={dataset}
              selectedYear={filters.year}
              selectedEraId={filters.eraId}
              onSelectYear={(year) => onFiltersChange({ ...filters, year, eraId: '' })}
            />

            {dataset.eras.length > 0 && (
              <div
                role="group"
                aria-label="시즌·기수별 빠른 이동"
                className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
              >
                <button
                  type="button"
                  data-testid="episode-era-pill-all"
                  onClick={() => onFiltersChange({ ...filters, eraId: '', year: null })}
                  aria-pressed={filters.eraId === '' && filters.year === null}
                  className={`min-h-[32px] px-3 rounded-full text-[11.5px] sm:text-[12px] font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    filters.eraId === '' && filters.year === null
                      ? 'bg-[#F5F2EB] text-[#141414]'
                      : 'bg-[#1C1C1C] text-[#D2D2D2] hover:bg-[#2A2A2A] hover:text-white'
                  }`}
                >
                  전체
                </button>
                {dataset.eras.map((era) => {
                  const active = filters.eraId === era.era_id && filters.year === null;
                  return (
                    <button
                      key={era.era_id}
                      type="button"
                      data-testid={`episode-era-pill-${era.era_id}`}
                      onClick={() =>
                        onFiltersChange({
                          ...filters,
                          eraId: active ? '' : era.era_id,
                          year: null,
                        })
                      }
                      aria-pressed={active}
                      className={`min-h-[32px] px-3 rounded-full text-[11.5px] sm:text-[12px] font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#F5F2EB] text-[#141414]'
                          : 'bg-[#1C1C1C] text-[#D2D2D2] hover:bg-[#2A2A2A] hover:text-white'
                      }`}
                    >
                      {era.short_label}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
              {activeMoodLabel && (
                <div className="flex flex-wrap items-center gap-1.5">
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
                </div>
              )}

              <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5 sm:gap-2">
                <select
                  aria-label="연도 선택"
                  value={filters.year !== null ? String(filters.year) : ''}
                  onChange={(e) =>
                    onFiltersChange({
                      ...filters,
                      year: e.target.value ? Number(e.target.value) : null,
                      eraId: '',
                    })
                  }
                  className="min-h-[34px] w-full sm:w-auto px-2.5 rounded-[4px] bg-[#1E1E1E] text-[#E5E5E5] text-[12px] font-semibold border-b border-[rgba(245,242,235,0.14)] focus:outline-none focus:border-[#F5F2EB]/60 cursor-pointer tabular-nums"
                >
                  <option value="">전체 연도</option>
                  {availableYears.map((y) => (
                    <option key={y} value={String(y)}>
                      {y}년
                    </option>
                  ))}
                </select>

                <select
                  aria-label="정렬 기준"
                  value={filters.sort === 'balanced' ? 'chronological' : filters.sort}
                  onChange={(e) => updateFilter('sort', e.target.value as BrowseSortMode)}
                  className="min-h-[34px] w-full sm:w-auto px-2.5 rounded-[4px] bg-[#1E1E1E] text-[#E5E5E5] text-[12px] font-semibold border-b border-[rgba(245,242,235,0.14)] focus:outline-none focus:border-[#F5F2EB]/60 cursor-pointer"
                >
                  <option value="chronological">1화부터</option>
                  <option value="newest">최신화부터</option>
                  <option value="episode_count">파트 많은 순</option>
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

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 border-b border-[rgba(245,242,235,0.08)]">
              <span className="text-[11px] font-semibold text-[#808080] shrink-0 mr-1">포맷</span>
              {CROSS_FORMAT_OPTIONS.map((opt) => {
                const active = filters.crossFormat === opt.id;
                return (
                  <button
                    key={opt.id || 'all-cross'}
                    type="button"
                    onClick={() => updateFilter('crossFormat', opt.id)}
                    data-testid={`genre-chip-${opt.id || 'all'}`}
                    aria-pressed={active}
                    className={`min-h-[30px] px-2.5 rounded-full text-[11.5px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#E50914] text-white'
                        : 'bg-[#1C1C1C] text-[#B3B3B3] hover:bg-[#2A2A2A] hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {totalItems === 0 ? (
            <div className="rounded-lg bg-[#181818] border border-[rgba(245,242,235,0.08)] p-10 text-center space-y-3">
              <p className="text-[15px] font-bold text-white">
                {filters.onlyFullAvailable &&
                dataset.episodes.every((ep) => !isOriginalFullPlayable(ep.youtube.availability_status))
                  ? `${showMeta?.short_title ?? fallbackShow.shortTitle}은 공식 합본·요약 전용 아카이브입니다.`
                  : '조건에 맞는 회차가 없습니다.'}
              </p>
              <p className="text-[13px] text-[#808080]">
                {filters.onlyFullAvailable &&
                dataset.episodes.every((ep) => !isOriginalFullPlayable(ep.youtube.availability_status))
                  ? `방송사 공식 채널에서 10~140분 합본·요약 형태로 제공됩니다. 원본 완편 필터를 해제하면 전체 ${dataset.episodes.length}화를 바로 볼 수 있습니다.`
                  : `검색어나 연도·시즌 필터를 초기화하면 전체 ${dataset.episodes.length}화 편성표를 다시 볼 수 있습니다.`}
              </p>
              <button
                type="button"
                onClick={handleResetFilters}
                className="min-h-[40px] px-4 rounded-[4px] bg-white text-[#141414] text-[13px] font-extrabold cursor-pointer"
              >
                {filters.onlyFullAvailable ? '합본·요약 포함해서 보기' : '필터 초기화'}
              </button>
            </div>
          ) : (
            <div
              data-testid="browse-episodes-list"
              className="flex flex-col divide-y divide-[rgba(245,242,235,0.08)] bg-[#161616] rounded-[6px] border border-[rgba(245,242,235,0.08)] overflow-hidden"
            >
              {visibleEpisodes.map((ep) => {
                const sp = ep.special_id ? specialsById.get(ep.special_id) : undefined;
                const isSharedArc = Boolean(
                  sp &&
                    sp.episode_count >= 2 &&
                    ep.youtube.parts.some((p) => sharedVideoIds.has(p.video_id))
                );
                return (
                  <EpisodeGuideRow
                    key={ep.episode_id}
                    episode={ep}
                    special={sp}
                    era={erasById.get(ep.era_id)}
                    shows={shows}
                    isSharedArcCompilation={isSharedArc}
                    urlMode={urlMode}
                    onOpenDetail={onOpenDetail}
                    onOpenQueueSheet={onOpenQueueSheet}
                  />
                );
              })}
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
                더 보기 ({totalItems - visibleCount}화 남음)
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

export function BrowseGridView(props: BrowseGridViewProps) {
  if (props.mode === 'specials') {
    return (
      <SpecialsBrowseView
        shows={props.shows}
        loadedShows={props.loadedShows}
        activeShow={props.activeShow}
        activeUniverse={props.activeUniverse}
        relationships={props.relationships}
        loadingShowId={props.loadingShowId}
        onSelectShow={props.onSelectShow}
        onSelectUniverse={props.onSelectUniverse}
        filters={props.filters}
        urlMode={props.urlMode}
        onFiltersChange={props.onFiltersChange}
        onOpenDetail={props.onOpenDetail}
        onOpenQueueSheet={props.onOpenQueueSheet}
        onSwitchMode={props.onSwitchMode}
        otherTabMatchCount={props.otherTabMatchCount}
      />
    );
  }

  return (
    <EpisodesGuideView
      shows={props.shows}
      loadedShows={props.loadedShows}
      activeShow={props.activeShow}
      activeUniverse={props.activeUniverse}
      relationships={props.relationships}
      loadingShowId={props.loadingShowId}
      errorShowId={props.errorShowId}
      onRetryShow={props.onRetryShow}
      onSelectShow={props.onSelectShow}
      onSelectUniverse={props.onSelectUniverse}
      filters={props.filters}
      urlMode={props.urlMode}
      onFiltersChange={props.onFiltersChange}
      onOpenDetail={props.onOpenDetail}
      onOpenQueueSheet={props.onOpenQueueSheet}
      onSwitchMode={props.onSwitchMode}
      otherTabMatchCount={props.otherTabMatchCount}
    />
  );
}

export default BrowseGridView;
