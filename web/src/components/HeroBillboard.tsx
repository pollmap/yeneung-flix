import { useMemo, useState } from 'react';
import { Dices, Info, Play, Tv } from 'lucide-react';
import type {
  ShowDataset,
  ShowId,
  ShowMeta,
  YouTubeLinkPlan,
  YouTubeUrlMode,
} from '../types/archive';
import { AvailabilityBadge, SHOW_FALLBACK_META } from '../lib/formatters';
import { CrossFormatBadge, ShowBadgePill } from './BrandAssets';
import { ThumbnailImage } from './ThumbnailImage';
import { normalizeCinemaItem, type CinemaItem } from './TitleCard';
import type { DetailTarget } from './DetailModal';

export interface HeroBillboardProps {
  item: CinemaItem;
  loadedShows: Partial<Record<ShowId, ShowDataset>>;
  shows: ShowMeta[];
  urlMode: YouTubeUrlMode;
  onOpenDetail: (target: DetailTarget) => void;
  onOpenQueueSheet: (plan: YouTubeLinkPlan, title: string) => void;
  onShuffleNext: () => void;
}

export function HeroBillboard({
  item,
  loadedShows,
  shows,
  urlMode,
  onOpenDetail,
  onOpenQueueSheet,
  onShuffleNext,
}: HeroBillboardProps) {
  const [diceTick, setDiceTick] = useState(0);

  const norm = useMemo(
    () => normalizeCinemaItem(item, loadedShows, urlMode),
    [item, loadedShows, urlMode]
  );

  const showMeta = useMemo(
    () => shows.find((s) => s.show_id === norm.showId),
    [norm.showId, shows]
  );
  const fallback = SHOW_FALLBACK_META[norm.showId];
  const accent = showMeta?.accent_color ?? fallback?.accentColor ?? '#E50914';
  const showShort = showMeta?.short_title ?? fallback?.shortTitle ?? norm.showId;

  const isMultiEpisodeSpecial = norm.kind === 'special' && norm.episodeCount >= 2;
  const requiresBatchSheet = norm.plan.batches.length > 1;

  const handleShuffle = () => {
    setDiceTick((prev) => prev + 1);
    onShuffleNext();
  };

  const detailTarget: DetailTarget = {
    showId: norm.showId,
    episodeId: norm.entryEpisodeId,
    previewTitle: norm.titleKo,
    specialId: norm.specialId,
  };

  return (
    <section
      aria-label="대표 추천작"
      data-testid="hero-billboard"
      className="relative w-full min-h-[320px] sm:min-h-[480px] lg:min-h-[580px] flex items-end overflow-hidden bg-[#141414]"
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background: `radial-gradient(ellipse 95% 70% at 65% 24%, ${accent}2E 0%, rgba(229, 9, 20, 0.12) 38%, rgba(20, 20, 20, 0.94) 76%, #141414 100%)`,
        }}
      />

      <div key={`${norm.showId}-${norm.id}`} className="absolute inset-0 nf-hero-enter pointer-events-none">
        <div className="relative sm:absolute sm:inset-x-0 sm:top-0 aspect-[3/2] sm:aspect-video w-full overflow-hidden">
          <ThumbnailImage
            thumbnailUrl={norm.thumbnailUrl}
            hqThumbnailUrl={norm.hqThumbnailUrl}
            alt={`${norm.titleKo} 대표 배경`}
            placeholderTitle={norm.titleKo}
            placeholderSubtitle={norm.yearLabel}
            showId={norm.showId}
            crossFormatId={norm.crossFormat}
            fillContainer
            testId="hero-billboard-thumbnail"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#141414]/85 via-[#141414]/35 to-black/55"
          />
          <div
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-20 sm:h-28 bg-gradient-to-t from-[#141414] via-[#141414]/85 to-transparent"
          />
        </div>

        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-24 sm:h-32 bg-gradient-to-b from-black/80 via-black/40 to-transparent"
        />

        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#141414] via-[#141414]/55 to-transparent"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#141414]/95 via-[#141414]/65 sm:via-[#141414]/55 to-transparent"
        />
      </div>

      <div
        key={`content-${norm.showId}-${norm.id}`}
        className="relative z-10 w-full max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-10 pt-20 sm:pt-28 pb-5 sm:pb-12 lg:pb-16 nf-hero-enter"
      >
        <div className="max-w-[640px] space-y-3 sm:space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <ShowBadgePill showId={norm.showId} label={showShort} size="md" onMedia />
            {norm.crossFormat && (
              <CrossFormatBadge crossFormatId={norm.crossFormat} size="sm" onMedia />
            )}
            <span className="px-2 py-0.5 rounded-[3px] bg-[#141414]/85 border border-white/10 backdrop-blur-sm text-[11px] sm:text-[12px] font-extrabold tracking-[0.10em] text-[#F5F2EB] uppercase">
              <span
                aria-hidden="true"
                className="inline-block w-1.5 h-1.5 rounded-full bg-[#E50914] mr-1.5 align-middle"
              />
              {isMultiEpisodeSpecial ? `${norm.episodeCount}부작 특집` : '레전드 에피소드'}
            </span>
          </div>

          <h1
            data-testid="hero-title"
            className="text-[24px] min-[360px]:text-[26px] sm:text-[38px] lg:text-[46px] font-black text-[#F5F2EB] leading-[1.12] tracking-tight break-keep drop-shadow-[0_2px_14px_rgba(0,0,0,0.85)]"
          >
            {norm.titleKo}
          </h1>

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[12.5px] sm:text-[13.5px] font-semibold text-[#D2D2D2] tabular-nums">
            <AvailabilityBadge status={norm.availabilityStatus} onMedia />
            <span aria-hidden="true" className="text-[#808080]">
              ·
            </span>
            <span>{norm.yearLabel}</span>
            <span aria-hidden="true" className="text-[#808080]">
              ·
            </span>
            <span>
              {isMultiEpisodeSpecial
                ? `총 ${norm.episodeCount}화`
                : norm.globalNumber
                  ? `${showShort} ${norm.globalNumber}화`
                  : showShort}
            </span>
            {showMeta && (
              <>
                <span aria-hidden="true" className="text-[#808080]">
                  ·
                </span>
                <span className="text-[#B3B3B3]">{showMeta.network}</span>
              </>
            )}
          </div>

          {norm.summaryKo && (
            <p className="text-[13px] sm:text-[15px] text-[#E5E5E5] leading-relaxed line-clamp-2 break-keep drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)]">
              {norm.summaryKo}
            </p>
          )}

          <div className="pt-1 flex flex-wrap items-center gap-2 sm:gap-3">
            {norm.plan.isAvailable && norm.plan.primaryUrl ? (
              requiresBatchSheet ? (
                <button
                  type="button"
                  data-testid="hero-launch-link"
                  onClick={() => onOpenQueueSheet(norm.plan, norm.titleKo)}
                  className="min-h-[42px] sm:min-h-[46px] px-5 sm:px-6 rounded-[4px] bg-white hover:bg-white/85 active:scale-[0.98] text-[#141414] text-[14px] sm:text-[15px] font-extrabold inline-flex items-center justify-center gap-2 transition whitespace-nowrap shadow-lg cursor-pointer"
                >
                  <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-current shrink-0" />
                  <span>재생</span>
                </button>
              ) : (
                <a
                  href={norm.plan.primaryUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="hero-launch-link"
                  className="min-h-[42px] sm:min-h-[46px] px-5 sm:px-6 rounded-[4px] bg-white hover:bg-white/85 active:scale-[0.98] text-[#141414] text-[14px] sm:text-[15px] font-extrabold inline-flex items-center justify-center gap-2 transition whitespace-nowrap shadow-lg"
                >
                  <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-current shrink-0" />
                  <span>재생</span>
                </a>
              )
            ) : (
              <button
                type="button"
                disabled
                data-testid="hero-launch-link"
                className="min-h-[42px] sm:min-h-[46px] px-5 sm:px-6 rounded-[4px] bg-[#2B2B2B] text-[#808080] text-[14px] font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-not-allowed"
              >
                <Tv className="w-4 h-4 shrink-0" />
                <span>원본 미등록</span>
              </button>
            )}

            <button
              type="button"
              data-testid="hero-detail-btn"
              onClick={() => onOpenDetail(detailTarget)}
              className="min-h-[42px] sm:min-h-[46px] px-4 sm:px-5 rounded-[4px] bg-[#6D6D6E]/70 hover:bg-[#6D6D6E]/90 active:scale-[0.98] text-white text-[14px] sm:text-[15px] font-bold inline-flex items-center justify-center gap-2 transition whitespace-nowrap backdrop-blur-sm cursor-pointer"
            >
              <Info className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
              <span>상세 정보</span>
            </button>

            <button
              type="button"
              data-testid="hero-shuffle-btn"
              onClick={handleShuffle}
              className="min-h-[42px] sm:min-h-[46px] px-3.5 sm:px-4 rounded-[4px] bg-black/55 hover:bg-white/15 active:scale-[0.98] border border-white/30 text-white text-[13.5px] sm:text-[14.5px] font-bold inline-flex items-center justify-center gap-2 transition whitespace-nowrap backdrop-blur-sm cursor-pointer"
            >
              <Dices
                key={diceTick}
                className={`w-4 h-4 shrink-0 ${diceTick > 0 ? 'nf-dice-spin' : ''}`}
              />
              <span>다른 랜덤 화</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

export default HeroBillboard;
