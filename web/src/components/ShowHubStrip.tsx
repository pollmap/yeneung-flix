import { useEffect, useRef } from 'react';
import { AlertCircle, Loader2, RotateCcw } from 'lucide-react';
import type {
  ActiveShowFilter,
  ActiveUniverseFilter,
  RelationshipCatalog,
  ShowId,
  ShowMeta,
} from '../types/archive';
import {
  ORDERED_SHOW_IDS,
  ORDERED_UNIVERSE_IDS,
  SHOW_FALLBACK_META,
  getShowIdsInUniverse,
  resolveUniverseMeta,
} from '../lib/formatters';
import { ShowLogoImg } from './BrandAssets';

export interface ShowHubStripProps {
  shows: ShowMeta[];
  activeShow: ActiveShowFilter;
  activeUniverse?: ActiveUniverseFilter;
  relationships?: RelationshipCatalog | null;
  onSelectShow: (showId: ActiveShowFilter) => void;
  onSelectUniverse?: (universeId: ActiveUniverseFilter) => void;
  loadingShowId?: ShowId | null;
  errorShowId?: ShowId | null;
  errorMessage?: string | null;
  onRetryShow?: (showId: ShowId) => void;
}

export function ShowHubStrip({
  shows,
  activeShow,
  activeUniverse = 'all',
  relationships = null,
  onSelectShow,
  onSelectUniverse,
  loadingShowId = null,
  errorShowId = null,
  errorMessage = null,
  onRetryShow,
}: ShowHubStripProps) {
  const showMap = new Map(shows.map((s) => [s.show_id, s]));

  const visibleShowIds: readonly ShowId[] =
    activeUniverse === 'all'
      ? ORDERED_SHOW_IDS
      : getShowIdsInUniverse(activeUniverse, shows, relationships);

  const orderedShows: ShowMeta[] = visibleShowIds.map((id) => {
    const existing = showMap.get(id);
    if (existing) return existing;
    const fb = SHOW_FALLBACK_META[id];
    return {
      show_id: id,
      universe_id: fb.universeId,
      title_ko: fb.titleKo,
      short_title: fb.shortTitle,
      network: fb.network,
      years_label: fb.yearsLabel,
      accent_color: fb.accentColor,
      logo_path: `brand/${id}.png`,
      episode_count: 0,
      special_count: 0,
      playable_count: 0,
      full_or_compilation_count: 0,
      summary_ko: '',
      signature_cast: [],
      default_tier_note_ko: '',
      format_labels: {},
      mood_labels: {},
      theme_labels: {},
    };
  });

  const tileRefs = useRef<Partial<Record<ActiveShowFilter, HTMLButtonElement | null>>>({});

  useEffect(() => {
    const activeEl = tileRefs.current[activeShow];
    if (activeEl && typeof activeEl.scrollIntoView === 'function') {
      activeEl.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
        inline: 'center',
      });
    }
  }, [activeShow]);

  const totalEpisodes = orderedShows.reduce((sum, s) => sum + s.episode_count, 0);
  const activeUniverseMeta =
    activeUniverse !== 'all' ? resolveUniverseMeta(activeUniverse, relationships) : null;

  const handleSelectUniverse = (nextUniverse: ActiveUniverseFilter) => {
    if (onSelectUniverse) {
      onSelectUniverse(nextUniverse);
    } else {
      onSelectShow('all');
    }
  };

  return (
    <section
      aria-label="12대 레전드 예능 4개 유니버스 허브 선택"
      data-testid="show-hub-strip"
      className="relative z-10 max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-10 space-y-2.5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[11px] font-extrabold tracking-[0.14em] uppercase text-[#E50914] shrink-0">
            12대 예능 · 4개 유니버스
          </span>
          <span
            data-testid="universe-meaning-line"
            className="text-[12px] text-[#B3B3B3] truncate"
          >
            {activeUniverseMeta
              ? activeUniverseMeta.meaning_ko
              : '유니버스 또는 프로그램을 선택해 전용 카탈로그와 세계관 관계도를 탐색하세요'}
          </span>
        </div>
      </div>

      {/* Row 1: 4-Universe Switcher Pills */}
      <div
        role="group"
        aria-label="유니버스 필터"
        data-scroll-rail="true"
        className="w-full max-w-full overflow-x-auto no-scrollbar flex items-center gap-2 pb-0.5"
      >
        <button
          type="button"
          data-testid="universe-pill-all"
          aria-pressed={activeUniverse === 'all'}
          onClick={() => handleSelectUniverse('all')}
          className={`min-h-[34px] px-3.5 rounded-full text-[12px] font-extrabold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
            activeUniverse === 'all'
              ? 'bg-[#E50914] border-[#E50914] text-white shadow-[0_4px_14px_rgba(229,9,20,0.28)]'
              : 'bg-[#181818] border-white/12 text-[#B3B3B3] hover:bg-[#232323] hover:text-white'
          }`}
        >
          <span>전체 12예능</span>
        </button>

        {ORDERED_UNIVERSE_IDS.map((uId) => {
          const meta = resolveUniverseMeta(uId, relationships);
          const memberCount = getShowIdsInUniverse(uId, shows, relationships).length;
          const isSelected = activeUniverse === uId;
          return (
            <button
              key={uId}
              type="button"
              data-testid={`universe-pill-${uId}`}
              aria-pressed={isSelected}
              onClick={() => handleSelectUniverse(uId)}
              style={
                isSelected
                  ? {
                      borderColor: meta.accent_color,
                      backgroundColor: 'rgba(35, 35, 35, 0.96)',
                      boxShadow: `0 4px 16px ${meta.accent_color}26`,
                    }
                  : undefined
              }
              className={`min-h-[34px] px-3.5 rounded-full text-[12px] font-bold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
                isSelected
                  ? 'text-white'
                  : 'bg-[#181818] border-white/12 text-[#B3B3B3] hover:bg-[#232323] hover:text-white'
              }`}
            >
              <span
                aria-hidden="true"
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: meta.accent_color }}
              />
              <span>{meta.short_title}</span>
              <span className="text-[11px] opacity-75 tabular-nums">({memberCount})</span>
            </button>
          );
        })}
      </div>

      {/* Row 2: Show Logo Tiles (responsive full grid on desktop so all 12 shows are visible at once; swipe rail on mobile) */}
      <div
        data-scroll-rail="true"
        role="tablist"
        aria-label="예능 프로그램 허브"
        className={`w-full max-w-full overflow-x-auto md:overflow-visible no-scrollbar flex items-stretch gap-2.5 pb-1 md:grid ${
          activeUniverse === 'all'
            ? 'md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-7'
            : 'md:grid-cols-3 lg:grid-cols-5'
        }`}
      >
        <button
          ref={(el) => {
            tileRefs.current.all = el;
          }}
          type="button"
          role="tab"
          aria-selected={activeShow === 'all'}
          data-testid="show-hub-tile-all"
          onClick={() => onSelectShow('all')}
          className={`relative overflow-hidden shrink-0 min-w-[118px] md:min-w-0 px-3 py-2.5 rounded-[6px] border text-left flex flex-col justify-between gap-1 transition-all cursor-pointer ${
            activeShow === 'all'
              ? 'bg-[#232323] border-[#E50914] text-white shadow-[0_6px_20px_rgba(229,9,20,0.22)]'
              : 'bg-[#181818] border-white/10 text-[#B3B3B3] hover:bg-[#202020] hover:border-white/25 hover:text-white'
          }`}
        >
          {activeShow === 'all' && (
            <span
              aria-hidden="true"
              className="absolute top-0 inset-x-0 h-[2px]"
              style={{
                backgroundColor: activeUniverseMeta?.accent_color ?? '#E50914',
              }}
            />
          )}
          <span
            className="inline-flex items-center gap-1.5 text-[10.5px] font-extrabold tracking-wider uppercase"
            style={{ color: activeUniverseMeta?.accent_color ?? '#E50914' }}
          >
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{ backgroundColor: activeUniverseMeta?.accent_color ?? '#E50914' }}
              aria-hidden="true"
            />
            <span>{activeUniverseMeta ? 'UNIVERSE' : 'UNIFIED HUB'}</span>
          </span>
          <span className="text-[14px] sm:text-[15px] font-black text-[#F5F2EB] whitespace-nowrap">
            {activeUniverseMeta ? `${activeUniverseMeta.short_title} 전체` : '전체 12예능'}
          </span>
          <span className="text-[11px] text-[#808080] tabular-nums whitespace-nowrap">
            {totalEpisodes > 0 ? `총 ${totalEpisodes.toLocaleString()}화` : '통합 아카이브'}
          </span>
        </button>

        {orderedShows.map((show) => {
          const isActive = activeShow === show.show_id;
          const isLoading = loadingShowId === show.show_id;
          const hasError = errorShowId === show.show_id;
          const accent = show.accent_color || SHOW_FALLBACK_META[show.show_id].accentColor;

          return (
            <button
              key={show.show_id}
              ref={(el) => {
                tileRefs.current[show.show_id] = el;
              }}
              type="button"
              role="tab"
              aria-selected={isActive}
              data-testid={`show-hub-tile-${show.show_id}`}
              onClick={() => onSelectShow(show.show_id)}
              style={
                isActive
                  ? { borderColor: accent, boxShadow: `0 6px 20px ${accent}2E` }
                  : undefined
              }
              className={`group relative overflow-hidden shrink-0 min-w-[144px] md:min-w-0 px-3 py-2.5 rounded-[6px] border text-left flex flex-col justify-between gap-1.5 transition-all cursor-pointer ${
                isActive
                  ? 'bg-[#232323] text-white'
                  : 'bg-[#181818] border-white/10 text-[#B3B3B3] hover:bg-[#202020] hover:border-white/25 hover:text-white'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 inset-x-0 h-[2px]"
                  style={{ backgroundColor: accent }}
                />
              )}
              <div className="flex items-center justify-between gap-2 w-full">
                <span className="text-[10px] font-bold text-[#808080] tabular-nums whitespace-nowrap">
                  {show.network} · {show.years_label}
                </span>
                {isLoading ? (
                  <Loader2
                    className="w-3.5 h-3.5 text-[#E50914] animate-spin shrink-0"
                    aria-label="불러오는 중"
                  />
                ) : hasError ? (
                  <AlertCircle
                    className="w-3.5 h-3.5 text-[#F5C518] shrink-0"
                    aria-label="불러오기 오류"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="w-2 h-2 rounded-full shrink-0 transition-transform group-hover:scale-125"
                    style={{ backgroundColor: accent }}
                  />
                )}
              </div>

              <div className="h-9 flex items-center justify-start">
                <ShowLogoImg
                  showId={show.show_id}
                  height={32}
                  className="max-w-[120px] max-h-8 w-auto object-contain"
                />
              </div>

              <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums w-full">
                <span className="font-bold text-[#F5F2EB] truncate">{show.short_title}</span>
                {show.episode_count > 0 && (
                  <span className="text-[#808080] shrink-0">{show.episode_count}화</span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {errorShowId && errorMessage && (
        <div
          role="alert"
          data-testid="show-hub-error-banner"
          className="rounded-[6px] bg-[#241B1B] border border-[#E50914]/45 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px]"
        >
          <div className="flex items-center gap-2 text-[#F5F2EB] min-w-0">
            <AlertCircle className="w-4 h-4 text-[#E50914] shrink-0" />
            <span className="truncate">
              <strong>{SHOW_FALLBACK_META[errorShowId]?.shortTitle ?? errorShowId}</strong>{' '}
              데이터를 불러오지 못했습니다: {errorMessage}
            </span>
          </div>
          {onRetryShow && (
            <button
              type="button"
              data-testid={`retry-show-load-${errorShowId}`}
              onClick={() => onRetryShow(errorShowId)}
              className="min-h-[32px] px-3 rounded-[4px] bg-[#E50914] hover:bg-[#F6121D] text-white text-[12px] font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>다시 불러오기</span>
            </button>
          )}
        </div>
      )}
    </section>
  );
}

export default ShowHubStrip;
