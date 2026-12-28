import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type {
  ShowDataset,
  ShowId,
  ShowMeta,
  YouTubeLinkPlan,
  YouTubeUrlMode,
} from '../types/archive';
import { isSeriesEntryUnit, TitleCard, type CinemaItem } from './TitleCard';
import type { DetailTarget } from './DetailModal';

export interface ContentRailProps {
  title: string;
  subtitle?: string;
  items: CinemaItem[];
  loadedShows: Partial<Record<ShowId, ShowDataset>>;
  shows: ShowMeta[];
  urlMode: YouTubeUrlMode;
  onOpenDetail: (target: DetailTarget) => void;
  onOpenQueueSheet: (plan: YouTubeLinkPlan, title: string) => void;
  onSeeAll?: () => void;
  testId: string;
  hideShowBadge?: boolean;
}

export function ContentRail({
  title,
  subtitle,
  items,
  loadedShows,
  shows,
  urlMode,
  onOpenDetail,
  onOpenQueueSheet,
  onSeeAll,
  testId,
  hideShowBadge = false,
}: ContentRailProps) {
  const railRef = useRef<HTMLDivElement | null>(null);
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
  }, [items.length, updateScrollState]);

  if (items.length === 0) {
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
      data-testid={testId}
      className="group/row space-y-1.5 min-w-0"
    >
      <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-10 flex items-center justify-between gap-3">
        <div className="min-w-0 flex items-baseline gap-2.5">
          <h2 className="text-base sm:text-xl font-bold text-white tracking-tight truncate">
            {title}
          </h2>
          {subtitle && (
            <span className="hidden sm:inline text-xs font-medium text-[#808080] truncate">
              {subtitle}
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {scrollState.totalPages > 1 && (
            <div
              aria-hidden="true"
              className="hidden md:flex items-center gap-1"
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

          {onSeeAll && (
            <button
              type="button"
              onClick={onSeeAll}
              data-testid={`${testId}-see-all`}
              className="text-xs sm:text-[13px] font-bold text-[#B3B3B3] hover:text-white md:opacity-75 md:group-hover/row:opacity-100 focus:opacity-100 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
            >
              모두 보기 ›
            </button>
          )}
        </div>
      </div>

      <div className="nf-rail-group relative max-w-[1440px] mx-auto">
        {scrollState.canScrollLeft && (
          <button
            type="button"
            onClick={() => scrollByAmount(-1)}
            aria-label={`${title} 왼쪽으로 스크롤`}
            data-testid={`${testId}-prev`}
            className="nf-rail-arrow hidden md:flex items-center justify-center absolute left-1 top-5 bottom-12 w-10 z-20 rounded-[4px] bg-black/75 hover:bg-black/95 text-white cursor-pointer"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
        )}

        <div
          ref={railRef}
          data-scroll-rail="true"
          className="w-full max-w-full overflow-x-auto no-scrollbar snap-x snap-mandatory flex items-start gap-2.5 sm:gap-3 px-3 sm:px-6 lg:px-10 py-5 -my-3"
        >
          {items.map((item) => {
            const showId = isSeriesEntryUnit(item) ? item.showId : item.show_id;
            return (
              <TitleCard
                key={`${showId}-${item.id}`}
                item={item}
                loadedShows={loadedShows}
                shows={shows}
                urlMode={urlMode}
                onOpenDetail={onOpenDetail}
                onOpenQueueSheet={onOpenQueueSheet}
                variant="rail"
                hideShowBadge={hideShowBadge}
              />
            );
          })}
        </div>

        {scrollState.canScrollRight && (
          <button
            type="button"
            onClick={() => scrollByAmount(1)}
            aria-label={`${title} 오른쪽으로 스크롤`}
            data-testid={`${testId}-next`}
            className="nf-rail-arrow hidden md:flex items-center justify-center absolute right-1 top-5 bottom-12 w-10 z-20 rounded-[4px] bg-black/75 hover:bg-black/95 text-white cursor-pointer"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        )}
      </div>
    </section>
  );
}

export default ContentRail;
