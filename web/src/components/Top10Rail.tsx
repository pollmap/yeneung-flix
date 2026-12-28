import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Play, Tv } from 'lucide-react';
import type {
  ActiveShowFilter,
  ActiveUniverseFilter,
  HubIndex,
  RelationshipCatalog,
  ShowDataset,
  ShowId,
  ShowMeta,
  YouTubeLinkPlan,
  YouTubeUrlMode,
} from '../types/archive';
import { resolveShowShortTitle } from '../lib/formatters';
import {
  computeTop10Ranking,
  type RankedTop10Item,
  type Top10Mode,
  type Top10Scope,
} from '../lib/top10Engine';
import { ShowBadgePill } from './BrandAssets';
import { ThumbnailImage } from './ThumbnailImage';
import { normalizeCinemaItem, type CinemaItem } from './TitleCard';
import type { DetailTarget } from './DetailModal';

export interface Top10RailProps {
  title: string;
  items?: CinemaItem[];
  hub?: HubIndex | null;
  relationships?: RelationshipCatalog | null;
  activeShow?: ActiveShowFilter;
  activeUniverse?: ActiveUniverseFilter;
  loadedShows: Partial<Record<ShowId, ShowDataset>>;
  shows: ShowMeta[];
  urlMode: YouTubeUrlMode;
  onOpenDetail: (target: DetailTarget) => void;
  onOpenQueueSheet: (plan: YouTubeLinkPlan, title: string) => void;
}

export function Top10Rail({
  title,
  items,
  hub,
  relationships = null,
  activeShow = 'all',
  activeUniverse = 'all',
  loadedShows,
  shows,
  urlMode,
  onOpenDetail,
  onOpenQueueSheet,
}: Top10RailProps) {
  const railRef = useRef<HTMLDivElement | null>(null);
  const [mode, setMode] = useState<Top10Mode>('daily');

  const scope: Top10Scope = useMemo(() => {
    if (activeShow !== 'all') return { kind: 'show', showId: activeShow };
    if (activeUniverse !== 'all') return { kind: 'universe', universeId: activeUniverse };
    return { kind: 'all' };
  }, [activeShow, activeUniverse]);

  const rankedItems: RankedTop10Item[] = useMemo(() => {
    if (hub) {
      return computeTop10Ranking({
        hub,
        loadedShows,
        relationships,
        mode,
        scope,
      });
    }
    return (items ?? []).slice(0, 10).map((unit, idx) => ({
      unit,
      rank: idx + 1,
      score: 100 - idx,
      rank_reason_ko:
        mode === 'daily' ? '오늘의 대표 아카이브 추천' : '역대 대표 에피소드·특집',
    }));
  }, [hub, items, loadedShows, mode, relationships, scope]);

  const [scrollState, setScrollState] = useState({
    canScrollLeft: false,
    canScrollRight: false,
    activePage: 0,
    totalPages: 1,
  });

  const updateScrollState = useCallback(() => {
    const el = railRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    const maxScroll = Math.max(0, scrollWidth - clientWidth);
    const canScrollLeft = scrollLeft > 4;
    const canScrollRight = maxScroll > 4 && scrollLeft < maxScroll - 4;
    const totalPages = clientWidth > 0 ? Math.max(1, Math.ceil(scrollWidth / clientWidth)) : 1;
    const activePage =
      maxScroll > 0
        ? Math.min(totalPages - 1, Math.round((scrollLeft / maxScroll) * (totalPages - 1)))
        : 0;

    setScrollState((prev) =>
      prev.canScrollLeft === canScrollLeft &&
      prev.canScrollRight === canScrollRight &&
      prev.activePage === activePage &&
      prev.totalPages === totalPages
        ? prev
        : { canScrollLeft, canScrollRight, activePage, totalPages }
    );
  }, []);

  useEffect(() => {
    const el = railRef.current;
    if (!el) return;
    updateScrollState();

    el.addEventListener('scroll', updateScrollState, { passive: true });
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(updateScrollState);
      observer.observe(el);
    }
    window.addEventListener('resize', updateScrollState);

    return () => {
      el.removeEventListener('scroll', updateScrollState);
      observer?.disconnect();
      window.removeEventListener('resize', updateScrollState);
    };
  }, [rankedItems.length, updateScrollState]);

  if (rankedItems.length === 0) {
    return null;
  }

  const scrollByAmount = (direction: -1 | 1) => {
    const el = railRef.current;
    if (!el) return;
    const step = Math.max(320, Math.round(el.clientWidth * 0.8));
    el.scrollBy({ left: direction * step, behavior: 'smooth' });
  };

  return (
    <section
      aria-label={title}
      data-testid="top10-rail"
      className="relative z-10 space-y-2 min-w-0"
    >
      <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-10 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center px-1.5 py-0.5 rounded-[2px] bg-[#E50914] text-white text-[10px] font-black tracking-wider leading-none shrink-0">
            TOP 10
          </span>
          <h2 className="text-base sm:text-xl font-bold text-white tracking-tight truncate">
            {title}
          </h2>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div
            role="group"
            aria-label="TOP 10 정렬 기준"
            className="inline-flex items-center rounded-[4px] bg-[#181818] border border-white/12 p-0.5"
          >
            <button
              type="button"
              data-testid="top10-mode-daily"
              aria-pressed={mode === 'daily'}
              onClick={() => setMode('daily')}
              className={`px-2.5 py-1 rounded-[3px] text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'daily'
                  ? 'bg-[#E50914] text-white'
                  : 'text-[#B3B3B3] hover:text-white'
              }`}
            >
              오늘의 TOP 10
            </button>
            <button
              type="button"
              data-testid="top10-mode-all_time"
              aria-pressed={mode === 'all_time'}
              onClick={() => setMode('all_time')}
              className={`px-2.5 py-1 rounded-[3px] text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'all_time'
                  ? 'bg-[#F5F2EB] text-[#141414]'
                  : 'text-[#B3B3B3] hover:text-white'
              }`}
            >
              역대 대표 TOP 10
            </button>
          </div>

          {scrollState.totalPages > 1 && (
            <div
              aria-hidden="true"
              className="hidden md:flex items-center gap-1 shrink-0"
            >
              {Array.from({ length: Math.min(scrollState.totalPages, 6) }).map((_, idx) => (
                <span
                  key={idx}
                  className={`h-[2px] w-3 rounded-full transition-colors ${
                    idx === scrollState.activePage ? 'bg-[#E5E5E5]' : 'bg-[#4D4D4D]'
                  }`}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="nf-rail-group relative max-w-[1440px] mx-auto">
        {scrollState.canScrollLeft && (
          <button
            type="button"
            onClick={() => scrollByAmount(-1)}
            aria-label={`${title} 왼쪽으로 스크롤`}
            className="nf-rail-arrow hidden md:flex items-center justify-center absolute left-1 top-5 bottom-10 w-10 z-20 rounded-[4px] bg-black/75 hover:bg-black/95 text-white cursor-pointer"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
        )}

        <div
          ref={railRef}
          data-scroll-rail="true"
          className="w-full max-w-full overflow-x-auto no-scrollbar snap-x snap-mandatory flex items-start gap-4 sm:gap-6 px-3 sm:px-6 lg:px-10 py-5 -my-3"
        >
          {rankedItems.map((entry) => {
            const { unit, rank, rank_reason_ko } = entry;
            const norm = normalizeCinemaItem(unit, loadedShows, urlMode);
            const showShort = resolveShowShortTitle(norm.showId, shows);
            const isMultiEpisodeSpecial = norm.kind === 'special' && norm.episodeCount >= 2;
            const requiresBatchSheet = norm.plan.batches.length > 1;
            const detailTarget: DetailTarget = {
              showId: norm.showId,
              episodeId: norm.entryEpisodeId,
              previewTitle: norm.titleKo,
              specialId: norm.specialId,
            };

            return (
              <article
                key={`${norm.showId}-${norm.id}`}
                data-testid={`top10-item-${rank}`}
                className="group nf-card-zoom shrink-0 snap-start flex flex-col items-end relative"
              >
                <div className="flex items-end">
                  <div
                    aria-hidden="true"
                    data-testid={`top10-rank-${rank}`}
                    className={`${
                      rank >= 10 ? 'w-[96px] sm:w-[120px]' : 'w-[64px] sm:w-[82px]'
                    } h-[84px] sm:h-[106px] shrink-0 -mr-3.5 sm:-mr-4 z-0 select-none pointer-events-none flex items-end justify-end`}
                  >
                    <svg
                      viewBox={rank >= 10 ? '0 0 112 100' : '0 0 76 100'}
                      preserveAspectRatio="xMaxYMax meet"
                      className="w-full h-full overflow-visible"
                    >
                      <text
                        x={rank >= 10 ? '108' : '70'}
                        y="93"
                        textAnchor="end"
                        fill="#141414"
                        stroke="#7A766E"
                        strokeWidth="2.5"
                        vectorEffect="non-scaling-stroke"
                        strokeLinejoin="round"
                        letterSpacing={rank >= 10 ? '-5' : '0'}
                        style={{
                          fontSize: '92px',
                          fontWeight: 900,
                          fontFamily:
                            '"Pretendard Variable", "Pretendard", "Netflix Sans", sans-serif',
                        }}
                      >
                        {rank}
                      </text>
                    </svg>
                  </div>

                  {/* Strictly single 16:9 still per Top 10 card (no 4-cut collage) */}
                  <div className="w-[155px] sm:w-[195px] shrink-0 relative z-10">
                    <div className="relative aspect-video w-full rounded-[4px] overflow-hidden bg-[#181818] shadow-[0_6px_18px_rgba(0,0,0,0.65)]">
                      <button
                        type="button"
                        onClick={() => onOpenDetail(detailTarget)}
                        aria-label={`TOP ${rank} ${norm.titleKo} 상세 보기`}
                        className="w-full h-full block text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F5F2EB]/70 cursor-pointer"
                      >
                        <ThumbnailImage
                          thumbnailUrl={norm.thumbnailUrl}
                          hqThumbnailUrl={norm.hqThumbnailUrl}
                          alt={`${norm.titleKo} 썸네일`}
                          badge={`TOP ${rank}`}
                          placeholderTitle={norm.titleKo}
                          placeholderSubtitle={norm.yearLabel}
                          showId={norm.showId}
                          crossFormatId={norm.crossFormat}
                          className="rounded-none"
                        />
                      </button>

                      <div className="pointer-events-none absolute top-1.5 left-1.5">
                        <ShowBadgePill showId={norm.showId} label={showShort} size="sm" onMedia />
                      </div>

                      <div className="absolute bottom-1.5 right-1.5 z-10">
                        {norm.plan.isAvailable && norm.plan.primaryUrl ? (
                          requiresBatchSheet ? (
                            <button
                              type="button"
                              data-testid={`top10-play-${rank}`}
                              onClick={() => onOpenQueueSheet(norm.plan, norm.titleKo)}
                              aria-label={`${norm.titleKo} 재생 큐 열기`}
                              className="w-7 h-7 rounded-full bg-white/95 hover:bg-white text-[#141414] flex items-center justify-center shadow-md transition-transform active:scale-95 cursor-pointer"
                            >
                              <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                            </button>
                          ) : (
                            <a
                              href={norm.plan.primaryUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              data-testid={`top10-play-${rank}`}
                              aria-label={`${norm.titleKo} YouTube 재생`}
                              className="w-7 h-7 rounded-full bg-white/95 hover:bg-white text-[#141414] flex items-center justify-center shadow-md transition-transform active:scale-95"
                            >
                              <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                            </a>
                          )
                        ) : (
                          <span
                            aria-label="원본 미등록"
                            className="w-7 h-7 rounded-full bg-black/70 text-[#808080] flex items-center justify-center"
                          >
                            <Tv className="w-3 h-3" />
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenDetail(detailTarget)}
                  className="w-[155px] sm:w-[195px] text-left mt-1.5 focus:outline-none cursor-pointer space-y-0.5"
                >
                  <p className="text-[12px] sm:text-[13px] font-bold text-[#E5E5E5] group-hover:text-white line-clamp-1 transition-colors">
                    {norm.titleKo}
                  </p>
                  <p className="text-[10.5px] text-[#808080] tabular-nums line-clamp-1">
                    {isMultiEpisodeSpecial
                      ? `${showShort} · ${norm.yearLabel} · ${norm.episodeCount}화`
                      : norm.globalNumber
                        ? `${showShort} · ${norm.yearLabel} · ${norm.globalNumber}화`
                        : `${showShort} · ${norm.yearLabel}`}
                  </p>
                  <p
                    data-testid={`top10-reason-${rank}`}
                    className="text-[10px] font-semibold text-[#B3B3B3] line-clamp-1"
                  >
                    {rank_reason_ko}
                  </p>
                </button>
              </article>
            );
          })}
        </div>

        {scrollState.canScrollRight && (
          <button
            type="button"
            onClick={() => scrollByAmount(1)}
            aria-label={`${title} 오른쪽으로 스크롤`}
            className="nf-rail-arrow hidden md:flex items-center justify-center absolute right-1 top-5 bottom-10 w-10 z-20 rounded-[4px] bg-black/75 hover:bg-black/95 text-white cursor-pointer"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        )}
      </div>
    </section>
  );
}

export default Top10Rail;
