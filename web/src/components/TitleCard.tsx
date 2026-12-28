import { useMemo } from 'react';
import { Info, Play, Tv } from 'lucide-react';
import type {
  AvailabilityStatus,
  CrossFormatId,
  HubSummaryUnit,
  SeriesEntryUnit,
  ShowDataset,
  ShowId,
  ShowMeta,
  YouTubeLinkPlan,
  YouTubeUrlMode,
} from '../types/archive';
import {
  AVAILABILITY_META,
  AvailabilityBadge,
  CROSS_FORMAT_META,
  resolveShowShortTitle,
} from '../lib/formatters';
import { buildUnitLinkPlan } from '../lib/seriesEntry';
import {
  BANNED_BULK_PLAYLIST_IDS,
  applyYouTubeUrlMode,
  buildPartWatchUrl,
  buildWatchVideosHttpsUrl,
  formatYouTubeExport,
  isPlayableStatus,
} from '../lib/youtubeLinker';
import { ShowBadgePill } from './BrandAssets';
import {
  getEpisodeThumbnailUrls,
  getSpecialPreviewThumbnails,
  ThumbnailImage,
} from './ThumbnailImage';
import type { DetailTarget } from './DetailModal';

export type CinemaItem = HubSummaryUnit | SeriesEntryUnit;

export function isSeriesEntryUnit(item: CinemaItem): item is SeriesEntryUnit {
  return 'entryEpisode' in item;
}

export interface NormalizedCinemaItem {
  id: string;
  kind: 'special' | 'episode';
  showId: ShowId;
  titleKo: string;
  summaryKo: string;
  yearLabel: string;
  airDate: string;
  availabilityStatus: AvailabilityStatus;
  crossFormat?: CrossFormatId;
  eraId: string;
  castMembers: string[];
  entryEpisodeId: string;
  specialId?: string | null;
  episodeCount: number;
  globalNumber?: number;
  thumbnailUrl?: string | null;
  hqThumbnailUrl?: string | null;
  plan: YouTubeLinkPlan;
}

export function buildHubSummaryLinkPlan(
  unit: HubSummaryUnit,
  urlMode: YouTubeUrlMode
): YouTubeLinkPlan {
  if (!isPlayableStatus(unit.availability_status)) {
    return {
      isAvailable: false,
      level: null,
      strategyLabel: 'YouTube 공식 영상 미등록',
      primaryUrl: null,
      primaryHttpsUrl: null,
      playlistId: null,
      batches: [],
      partLinks: [],
      totalVideos: 0,
      exportBundle: formatYouTubeExport([]),
      noteKo: '현재 공식 YouTube 채널에 이 회차의 검증된 영상이 확인되지 않았습니다.',
    };
  }

  const validPlaylistId =
    unit.playlist_id && !BANNED_BULK_PLAYLIST_IDS.has(unit.playlist_id)
      ? unit.playlist_id
      : null;

  if (validPlaylistId) {
    const httpsUrl = `https://www.youtube.com/playlist?list=${encodeURIComponent(validPlaylistId)}`;
    return {
      isAvailable: true,
      level: 1,
      strategyLabel: '공식 재생목록 (PL)',
      primaryHttpsUrl: httpsUrl,
      primaryUrl: applyYouTubeUrlMode(httpsUrl, urlMode),
      playlistId: validPlaylistId,
      batches: [],
      partLinks: [],
      totalVideos: Math.max(1, unit.video_ids.length),
      exportBundle: formatYouTubeExport(unit.video_ids),
      noteKo: '검증된 공식 재생목록으로 모바일 YouTube 앱에서 순서대로 재생됩니다.',
    };
  }

  if (unit.video_ids.length === 1) {
    const vid = unit.video_ids[0];
    const httpsUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(vid)}`;
    return {
      isAvailable: true,
      level: 3,
      strategyLabel: '공식 영상 바로 재생',
      primaryHttpsUrl: httpsUrl,
      primaryUrl: buildPartWatchUrl(vid, urlMode),
      playlistId: null,
      batches: [],
      partLinks: [],
      totalVideos: 1,
      exportBundle: formatYouTubeExport(unit.video_ids),
      noteKo: '공식 YouTube 채널 영상으로 모바일 YouTube 앱에서 즉시 재생됩니다.',
    };
  }

  if (unit.video_ids.length > 1) {
    const batchIds = unit.video_ids.slice(0, 50);
    const httpsUrl = buildWatchVideosHttpsUrl(batchIds);
    return {
      isAvailable: true,
      level: 2,
      strategyLabel: `연속 재생 큐 (${unit.video_ids.length}편)`,
      primaryHttpsUrl: httpsUrl,
      primaryUrl: httpsUrl,
      playlistId: null,
      batches: [],
      partLinks: [],
      totalVideos: unit.video_ids.length,
      exportBundle: formatYouTubeExport(unit.video_ids),
      noteKo: '공식 YouTube 연속 재생 큐로 연결됩니다.',
    };
  }

  return {
    isAvailable: false,
    level: null,
    strategyLabel: 'YouTube 공식 영상 미등록',
    primaryUrl: null,
    primaryHttpsUrl: null,
    playlistId: null,
    batches: [],
    partLinks: [],
    totalVideos: 0,
    exportBundle: formatYouTubeExport([]),
    noteKo: '재생 가능한 공식 영상 ID가 확인되지 않았습니다.',
  };
}

export function normalizeCinemaItem(
  item: CinemaItem,
  loadedShows: Partial<Record<ShowId, ShowDataset>>,
  urlMode: YouTubeUrlMode
): NormalizedCinemaItem {
  if (isSeriesEntryUnit(item)) {
    const ds = loadedShows[item.showId];
    const plan = buildUnitLinkPlan(item, urlMode, ds);
    const epThumb = getEpisodeThumbnailUrls(item.entryEpisode);
    const fallbackPreview =
      !epThumb.thumbnailUrl && item.special
        ? getSpecialPreviewThumbnails(item.special, item.orderedArc)[0]
        : undefined;

    return {
      id: item.id,
      kind: item.kind,
      showId: item.showId,
      titleKo: item.title_ko,
      summaryKo: item.summary_ko,
      yearLabel: item.yearLabel,
      airDate: item.entryEpisode.air_date,
      availabilityStatus: item.availability_status,
      crossFormat: item.crossFormats[0],
      eraId: item.eraId,
      castMembers: item.castMembers,
      entryEpisodeId: item.entryEpisode.episode_id,
      specialId: item.special?.special_id ?? item.entryEpisode.special_id,
      episodeCount: item.orderedArc.length,
      globalNumber: item.entryEpisode.global_number,
      thumbnailUrl:
        epThumb.thumbnailUrl ?? item.special?.thumbnail_url ?? fallbackPreview?.thumbnailUrl,
      hqThumbnailUrl: epThumb.hqThumbnailUrl ?? fallbackPreview?.hqThumbnailUrl,
      plan,
    };
  }

  // If the show is already loaded, prefer live Episode/Special thumbnails & plan when available
  const ds = loadedShows[item.show_id];
  const ep = ds?.episodes.find((e) => e.episode_id === item.entry_episode_id);
  const epThumb = ep ? getEpisodeThumbnailUrls(ep) : null;

  return {
    id: item.id,
    kind: item.kind,
    showId: item.show_id,
    titleKo: item.title_ko,
    summaryKo: item.summary_ko,
    yearLabel: item.year_label,
    airDate: item.air_date,
    availabilityStatus: item.availability_status,
    crossFormat: item.cross_formats[0],
    eraId: item.era_id,
    castMembers: item.cast_members,
    entryEpisodeId: item.entry_episode_id,
    specialId: item.special_id,
    episodeCount: item.episode_count,
    globalNumber: ep?.global_number,
    thumbnailUrl: item.thumbnail_url ?? epThumb?.thumbnailUrl,
    hqThumbnailUrl: item.hq_thumbnail_url ?? epThumb?.hqThumbnailUrl,
    plan: buildHubSummaryLinkPlan(item, urlMode),
  };
}

export interface TitleCardProps {
  item: CinemaItem;
  loadedShows: Partial<Record<ShowId, ShowDataset>>;
  shows: ShowMeta[];
  urlMode: YouTubeUrlMode;
  onOpenDetail: (target: DetailTarget) => void;
  onOpenQueueSheet: (plan: YouTubeLinkPlan, title: string) => void;
  variant?: 'rail' | 'grid';
  cardTestId?: string;
  playTestId?: string;
  detailTestId?: string;
  castTestId?: string;
  showCast?: boolean;
  hideShowBadge?: boolean;
}

export function TitleCard({
  item,
  loadedShows,
  shows,
  urlMode,
  onOpenDetail,
  onOpenQueueSheet,
  variant = 'rail',
  cardTestId,
  playTestId,
  detailTestId,
  castTestId,
  showCast = false,
  hideShowBadge = false,
}: TitleCardProps) {
  const norm = useMemo(
    () => normalizeCinemaItem(item, loadedShows, urlMode),
    [item, loadedShows, urlMode]
  );

  const isMultiEpisodeSpecial = norm.kind === 'special' && norm.episodeCount >= 2;
  const requiresBatchSheet = norm.plan.batches.length > 1;
  const availabilityMeta =
    AVAILABILITY_META[norm.availabilityStatus] ?? AVAILABILITY_META.unavailable_on_youtube;
  const showShort = resolveShowShortTitle(norm.showId, shows);
  const crossLabel = norm.crossFormat ? CROSS_FORMAT_META[norm.crossFormat]?.shortKo : undefined;

  const metaLabel = isMultiEpisodeSpecial
    ? `${showShort} · ${norm.yearLabel} · ${norm.episodeCount}화`
    : norm.globalNumber
      ? `${showShort} · ${norm.yearLabel} · ${norm.globalNumber}화`
      : `${showShort} · ${norm.yearLabel}`;

  const detailTarget: DetailTarget = {
    showId: norm.showId,
    episodeId: norm.entryEpisodeId,
    previewTitle: norm.titleKo,
    specialId: norm.specialId,
  };

  const resolvedCardTestId = cardTestId ?? `title-card-${norm.showId}-${norm.id}`;
  const resolvedPlayTestId = playTestId ?? `title-card-play-${norm.showId}-${norm.id}`;
  const resolvedDetailTestId = detailTestId ?? `title-card-detail-${norm.showId}-${norm.id}`;

  const renderThumbnailArtwork = () => (
    <button
      type="button"
      onClick={() => onOpenDetail(detailTarget)}
      aria-label={`${norm.titleKo} 상세 정보 보기`}
      className="w-full h-full block text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F5F2EB]/70 cursor-pointer"
    >
      <ThumbnailImage
        thumbnailUrl={norm.thumbnailUrl}
        hqThumbnailUrl={norm.hqThumbnailUrl}
        alt={`${norm.titleKo} 썸네일`}
        badge={
          isMultiEpisodeSpecial
            ? `${norm.episodeCount}화`
            : norm.globalNumber
              ? `${norm.globalNumber}화`
              : showShort
        }
        placeholderTitle={norm.titleKo}
        placeholderSubtitle={norm.yearLabel}
        showId={norm.showId}
        crossFormatId={norm.crossFormat}
        className="rounded-none"
      />
    </button>
  );

  const renderCircularPlayAction = (sizeCls: string, testId?: string) => {
    if (norm.plan.isAvailable && norm.plan.primaryUrl) {
      if (requiresBatchSheet) {
        return (
          <button
            type="button"
            data-testid={testId}
            onClick={() => onOpenQueueSheet(norm.plan, norm.titleKo)}
            aria-label={`${norm.titleKo} 재생 큐 열기`}
            className={`${sizeCls} rounded-full bg-white/95 hover:bg-white text-[#141414] flex items-center justify-center shadow-md transition-transform active:scale-95 shrink-0 cursor-pointer`}
          >
            <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
          </button>
        );
      }
      return (
        <a
          href={norm.plan.primaryUrl}
          target="_blank"
          rel="noopener noreferrer"
          data-testid={testId}
          aria-label={`${norm.titleKo} YouTube 재생`}
          className={`${sizeCls} rounded-full bg-white/95 hover:bg-white text-[#141414] flex items-center justify-center shadow-md transition-transform active:scale-95 shrink-0`}
        >
          <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
        </a>
      );
    }

    return (
      <span
        aria-label={`${norm.titleKo} 원본 미등록`}
        className={`${sizeCls} rounded-full bg-black/75 text-[#808080] flex items-center justify-center shrink-0`}
      >
        <Tv className="w-3 h-3" />
      </span>
    );
  };

  if (variant === 'grid') {
    return (
      <article
        data-testid={resolvedCardTestId}
        className="group bg-[#181818] hover:bg-[#202020] rounded-[4px] overflow-hidden flex flex-col transition-colors duration-200 border-b border-[rgba(245,242,235,0.08)]"
      >
        <div className="relative aspect-video w-full overflow-hidden bg-[#181818]">
          {renderThumbnailArtwork()}

          {isMultiEpisodeSpecial && (
            <div className="pointer-events-none absolute top-1.5 left-1.5 flex items-center gap-1.5 px-1.5 py-0.5 rounded-[3px] bg-[#141414]/90 border border-white/15 backdrop-blur-sm">
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full bg-[#E50914] shrink-0"
              />
              <span className="text-[10px] font-bold text-white leading-none tabular-nums">
                {norm.episodeCount}부작
              </span>
            </div>
          )}

          {!hideShowBadge && (
            <div className="pointer-events-none absolute top-1.5 right-1.5">
              <ShowBadgePill showId={norm.showId} label={showShort} size="sm" onMedia />
            </div>
          )}

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[#181818] to-transparent"
          />
        </div>

        <div className="p-3.5 pt-2 flex-1 flex flex-col justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#B3B3B3] tabular-nums truncate">
                {metaLabel}
              </span>
              <AvailabilityBadge status={norm.availabilityStatus} />
            </div>

            <h3 className="text-[15px] font-bold text-[#F5F2EB] leading-snug line-clamp-1 break-keep">
              {norm.titleKo}
            </h3>

            {showCast && norm.castMembers.length > 0 && (
              <p
                data-testid={castTestId}
                className="text-[12px] text-[#808080] leading-snug break-keep"
              >
                {norm.castMembers.join(', ')}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2">
            {norm.plan.isAvailable && norm.plan.primaryUrl ? (
              requiresBatchSheet ? (
                <button
                  type="button"
                  onClick={() => onOpenQueueSheet(norm.plan, norm.titleKo)}
                  data-testid={resolvedPlayTestId}
                  className="flex-1 min-w-0 min-h-[38px] px-3 rounded-[4px] bg-white hover:bg-white/90 text-[#141414] text-[12px] font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                  <span className="truncate">재생</span>
                </button>
              ) : (
                <a
                  href={norm.plan.primaryUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid={resolvedPlayTestId}
                  className="flex-1 min-w-0 min-h-[38px] px-3 rounded-[4px] bg-white hover:bg-white/90 text-[#141414] text-[12px] font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                  <span className="truncate">재생</span>
                </a>
              )
            ) : (
              <span className="flex-1 min-w-0 min-h-[38px] px-3 rounded-[4px] bg-[#262626] text-[#808080] text-[12px] font-semibold inline-flex items-center justify-center">
                미등록
              </span>
            )}

            <button
              type="button"
              onClick={() => onOpenDetail(detailTarget)}
              data-testid={resolvedDetailTestId}
              aria-label={`${norm.titleKo} 상세 정보`}
              className="min-h-[38px] px-3 rounded-[4px] bg-[#2E2E2E] hover:bg-[#3E3E3E] text-white text-[12px] font-semibold inline-flex items-center justify-center gap-1 shrink-0 transition-colors cursor-pointer"
            >
              <Info className="w-3.5 h-3.5" />
              <span>상세</span>
            </button>
          </div>
        </div>
      </article>
    );
  }

  return (
    <article
      data-testid={resolvedCardTestId}
      className="group nf-card-zoom relative w-[220px] sm:w-[250px] lg:w-[270px] shrink-0 snap-start"
    >
      <div className="relative aspect-video w-full rounded-[4px] overflow-hidden bg-[#181818] shadow-[0_6px_18px_rgba(0,0,0,0.45)]">
        {renderThumbnailArtwork()}

        {isMultiEpisodeSpecial && (
          <div className="pointer-events-none absolute top-1.5 left-1.5 flex items-center gap-1.5 px-1.5 py-0.5 rounded-[3px] bg-[#141414]/90 border border-white/15 backdrop-blur-sm">
            <span
              aria-hidden="true"
              className="w-1.5 h-1.5 rounded-full bg-[#E50914] shrink-0"
            />
            <span className="text-[10px] font-bold text-white leading-none tabular-nums">
              {norm.episodeCount}부작
            </span>
          </div>
        )}

        {!hideShowBadge && (
          <div className="pointer-events-none absolute top-1.5 right-1.5">
            <ShowBadgePill showId={norm.showId} label={showShort} size="sm" onMedia />
          </div>
        )}

        <div className="nf-touch-quickplay absolute bottom-1.5 right-1.5 z-10 items-center justify-center">
          {renderCircularPlayAction('w-7 h-7')}
        </div>

        <div className="nf-card-hover-overlay pointer-events-none absolute inset-0 bg-gradient-to-t from-[#141414]/95 via-[#141414]/45 to-transparent flex flex-col justify-end p-2.5">
          <div className="pointer-events-auto flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {renderCircularPlayAction('w-8 h-8', resolvedPlayTestId)}
              <button
                type="button"
                onClick={() => onOpenDetail(detailTarget)}
                data-testid={resolvedDetailTestId}
                aria-label={`${norm.titleKo} 상세 정보`}
                className="w-8 h-8 rounded-full border border-white/50 bg-[#181818]/85 hover:border-white hover:bg-white/15 text-white flex items-center justify-center transition-colors shrink-0 cursor-pointer"
              >
                <Info className="w-3.5 h-3.5" />
              </button>
            </div>
            <span
              className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-[2px] bg-black/75"
              style={{ color: availabilityMeta.color }}
            >
              {availabilityMeta.label}
            </span>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => onOpenDetail(detailTarget)}
        className="w-full text-left mt-1.5 px-0.5 focus:outline-none cursor-pointer"
      >
        <h3 className="text-[13px] font-bold text-[#E5E5E5] group-hover:text-white leading-snug line-clamp-1 transition-colors">
          {norm.titleKo}
        </h3>
        <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-[#808080] tabular-nums">
          <span
            aria-hidden="true"
            className="w-1.5 h-1.5 rounded-full shrink-0"
            style={{ backgroundColor: availabilityMeta.color }}
          />
          <span className="truncate">
            {metaLabel}
            {crossLabel ? ` · ${crossLabel}` : ''}
          </span>
        </div>
      </button>
    </article>
  );
}

export default TitleCard;
