import type {
  AvailabilityStatus,
  CanonicalTier,
  Episode,
  Special,
  YouTubeExportBundle,
  YouTubeLinkPlan,
  YouTubePart,
  YouTubePartLink,
  YouTubeQueueBatch,
  YouTubeUrlMode,
} from '../types/archive';
import { getPlaylistById } from './unifiedDataLoader';

export const MAX_WATCH_VIDEOS_BATCH = 50;

export const BANNED_BULK_PLAYLIST_IDS = new Set<string>([
  'PLg2BLEVqgZxWQ8bWjzX0TrW9zdgPI29Nb',
  'PLg2BLEVqgZxWReg_PfJcX5wx-sosjPepA',
  'PLogGic18HWgrF52xAxQPEfCj7KGggrcop',
  'PLogGic18HWgoni6Em0IAe2MoTtxzjo00C',
]);

export const PLAYABLE_STATUSES = new Set<AvailabilityStatus>([
  'full_available',
  'segmented_only',
  'official_compilation',
  'official_highlight',
  'partial_available',
]);

export const CANONICAL_PLAYABLE_TIERS = new Set<CanonicalTier>([
  'original_full_part',
  'original_single_full',
  'original_segmented_playlist',
  'official_episode_compilation',
  'official_episode_highlight',
]);

export function isPlayableStatus(status: AvailabilityStatus): boolean {
  return PLAYABLE_STATUSES.has(status);
}

export function applyYouTubeUrlMode(
  httpsUrl: string,
  urlMode: YouTubeUrlMode = 'https'
): string {
  if (urlMode !== 'android_intent') {
    return httpsUrl;
  }

  try {
    const parsed = new URL(httpsUrl);
    const isWatch = parsed.pathname === '/watch' && parsed.searchParams.has('v');
    const isPlaylist = parsed.pathname === '/playlist' && parsed.searchParams.has('list');
    // /watch_videos relies on YouTube's web HTTP 303 redirect (TLGG...) and must remain HTTPS
    if (!isWatch && !isPlaylist) {
      return httpsUrl;
    }
    const stripped = httpsUrl.replace(/^https?:\/\//i, '');
    return `intent://${stripped}#Intent;package=com.google.android.youtube;scheme=https;end`;
  } catch {
    return httpsUrl;
  }
}

export function buildPartWatchHttpsUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
}

export function buildPartWatchUrl(
  videoId: string,
  urlMode: YouTubeUrlMode = 'https'
): string {
  return applyYouTubeUrlMode(buildPartWatchHttpsUrl(videoId), urlMode);
}

export function buildPlaylistHttpsUrl(playlistId: string): string {
  return `https://www.youtube.com/playlist?list=${encodeURIComponent(playlistId)}`;
}

export function buildPlaylistItemHttpsUrl(
  videoId: string,
  playlistId: string,
  index: number
): string {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}&list=${encodeURIComponent(playlistId)}&index=${index}`;
}

export function buildWatchVideosHttpsUrl(videoIds: string[]): string {
  return `https://www.youtube.com/watch_videos?video_ids=${videoIds.map(encodeURIComponent).join(',')}`;
}

export function getSortedOriginalParts(episode: Episode): YouTubePart[] {
  const seen = new Set<string>();
  return episode.youtube.parts
    .filter((part) => {
      if (!part.video_id) return false;
      if (!CANONICAL_PLAYABLE_TIERS.has(part.tier)) return false;
      if (seen.has(part.video_id)) return false;
      seen.add(part.video_id);
      return true;
    })
    .sort((a, b) => a.part_index - b.part_index);
}

export interface PartOrdinalInfo {
  ordinal: number;
  total: number;
  rawPartIndex: number;
}

export function getPartOrdinalInfo(episode: Episode, partIndex: number): PartOrdinalInfo {
  const sortedParts = getSortedOriginalParts(episode);
  const total = sortedParts.length;
  if (total === 0) {
    return {
      ordinal: 1,
      total: 0,
      rawPartIndex: partIndex,
    };
  }
  const idx = sortedParts.findIndex((p) => p.part_index === partIndex);
  return {
    ordinal: idx >= 0 ? idx + 1 : 1,
    total,
    rawPartIndex: partIndex,
  };
}

export function formatYouTubeExport(videoIds: string[]): YouTubeExportBundle {
  const uniqueIds: string[] = [];
  const seen = new Set<string>();
  for (const id of videoIds) {
    if (id && !seen.has(id)) {
      seen.add(id);
      uniqueIds.push(id);
    }
  }

  const urls = uniqueIds.map((id) => buildPartWatchHttpsUrl(id));
  const watchVideosUrls: string[] = [];
  for (let i = 0; i < uniqueIds.length; i += MAX_WATCH_VIDEOS_BATCH) {
    const chunk = uniqueIds.slice(i, i + MAX_WATCH_VIDEOS_BATCH);
    watchVideosUrls.push(buildWatchVideosHttpsUrl(chunk));
  }

  return {
    videoIds: uniqueIds,
    idsNewline: uniqueIds.join('\n'),
    idsComma: uniqueIds.join(','),
    urlsNewline: urls.join('\n'),
    watchVideosUrls,
  };
}

function toPartLinks(
  episodes: Episode[],
  urlMode: YouTubeUrlMode,
  skipPartKeys?: Set<string>,
  startPartIndex?: number
): YouTubePartLink[] {
  const links: YouTubePartLink[] = [];
  const seenVideoIds = new Set<string>();

  for (const ep of episodes) {
    const parts = getSortedOriginalParts(ep);
    for (const part of parts) {
      if (startPartIndex !== undefined && part.part_index < startPartIndex) {
        continue;
      }
      const key = `${ep.episode_id}:${part.part_index}`;
      if (skipPartKeys?.has(key)) {
        continue;
      }
      if (seenVideoIds.has(part.video_id)) {
        continue;
      }
      seenVideoIds.add(part.video_id);

      const httpsUrl = buildPartWatchHttpsUrl(part.video_id);
      links.push({
        episodeId: ep.episode_id,
        episodeTitle: ep.title_ko,
        globalNumber: ep.global_number,
        partIndex: part.part_index,
        videoId: part.video_id,
        title: part.title,
        durationSec: part.duration_sec,
        httpsUrl,
        url: applyYouTubeUrlMode(httpsUrl, urlMode),
      });
    }
  }

  return links;
}

function buildQueueBatches(
  partLinks: YouTubePartLink[],
  urlMode: YouTubeUrlMode,
  labelPrefix = '큐',
  maxPerBatch = MAX_WATCH_VIDEOS_BATCH
): YouTubeQueueBatch[] {
  const chunkSize = Math.max(1, Math.min(maxPerBatch, MAX_WATCH_VIDEOS_BATCH));
  const batches: YouTubeQueueBatch[] = [];

  for (let i = 0; i < partLinks.length; i += chunkSize) {
    const slice = partLinks.slice(i, i + chunkSize);
    const batchIndex = Math.floor(i / chunkSize) + 1;
    const videoIds = slice.map((item) => item.videoId);
    const episodeIds: string[] = [];
    const epSeen = new Set<string>();
    for (const item of slice) {
      if (!epSeen.has(item.episodeId)) {
        epSeen.add(item.episodeId);
        episodeIds.push(item.episodeId);
      }
    }

    const firstNum = slice[0].globalNumber;
    const lastNum = slice[slice.length - 1].globalNumber;
    const rangeLabel = firstNum === lastNum ? `${firstNum}화` : `${firstNum}~${lastNum}화`;
    const label = `${labelPrefix} ${batchIndex} · ${rangeLabel} (${videoIds.length}편)`;

    const httpsUrl = buildWatchVideosHttpsUrl(videoIds);
    batches.push({
      batchIndex,
      label,
      videoIds,
      episodeIds,
      httpsUrl,
      url: applyYouTubeUrlMode(httpsUrl, urlMode),
      partLinks: slice,
    });
  }

  return batches;
}

function createUnavailablePlan(noteKo: string): YouTubeLinkPlan {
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
    noteKo,
  };
}

function resolveChannelLabel(parts: YouTubePart[]): string {
  const name = parts.find((p) => p.channel_name?.trim())?.channel_name.trim();
  return name ? `${name} 공식 YouTube 채널` : '공식 YouTube 채널';
}

export interface EpisodeLinkOptions {
  startPartIndex?: number;
  urlMode?: YouTubeUrlMode;
}

export function buildEpisodeLinkPlan(
  episode: Episode,
  options: EpisodeLinkOptions = {}
): YouTubeLinkPlan {
  const urlMode = options.urlMode ?? 'https';
  const sortedParts = getSortedOriginalParts(episode);
  const allPartLinks = toPartLinks([episode], urlMode);
  const filteredPartLinks =
    options.startPartIndex !== undefined
      ? toPartLinks([episode], urlMode, undefined, options.startPartIndex)
      : allPartLinks;
  const activePartLinks = filteredPartLinks.length > 0 ? filteredPartLinks : allPartLinks;

  // Level 1: ONLY single-episode `episode_playlist_id` (and never banned bulk playlists).
  const rawEpPlaylistId = episode.youtube.episode_playlist_id;
  const epPlaylistId =
    rawEpPlaylistId && !BANNED_BULK_PLAYLIST_IDS.has(rawEpPlaylistId) ? rawEpPlaylistId : null;

  if (epPlaylistId) {
    let primaryHttpsUrl = buildPlaylistHttpsUrl(epPlaylistId);
    if (options.startPartIndex !== undefined) {
      const targetPos = sortedParts.findIndex((p) => p.part_index === options.startPartIndex);
      if (targetPos >= 0) {
        const targetPart = sortedParts[targetPos];
        primaryHttpsUrl = buildPlaylistItemHttpsUrl(
          targetPart.video_id,
          epPlaylistId,
          targetPos + 1
        );
      }
    }

    return {
      isAvailable: true,
      level: 1,
      strategyLabel: '공식 회차 재생목록 (PL)',
      primaryHttpsUrl,
      primaryUrl: applyYouTubeUrlMode(primaryHttpsUrl, urlMode),
      playlistId: epPlaylistId,
      batches: [],
      partLinks: activePartLinks,
      totalVideos: activePartLinks.length,
      exportBundle: formatYouTubeExport(activePartLinks.map((p) => p.videoId)),
      noteKo: '단일 회차 전용 공식 재생목록으로 모바일 YouTube 앱에서 바로 이어서 재생됩니다.',
    };
  }

  if (activePartLinks.length === 0) {
    return createUnavailablePlan(
      '현재 공식 YouTube 채널에 이 회차의 검증된 영상이 확인되지 않았습니다.'
    );
  }

  const status = episode.youtube.availability_status;
  const channelLabel = resolveChannelLabel(sortedParts);

  if (activePartLinks.length === 1) {
    const single = activePartLinks[0];
    if (status === 'official_highlight') {
      return {
        isAvailable: true,
        level: 3,
        strategyLabel: '공식 요약 바로 재생',
        primaryHttpsUrl: single.httpsUrl,
        primaryUrl: single.url,
        playlistId: null,
        batches: buildQueueBatches(activePartLinks, urlMode, '큐'),
        partLinks: activePartLinks,
        totalVideos: 1,
        exportBundle: formatYouTubeExport([single.videoId]),
        noteKo: '공식 YouTube 채널의 회차 요약 영상으로 모바일 YouTube 앱에서 즉시 재생됩니다.',
      };
    }

    if (status === 'partial_available') {
      return {
        isAvailable: true,
        level: 3,
        strategyLabel: '부분 업로드 영상 재생',
        primaryHttpsUrl: single.httpsUrl,
        primaryUrl: single.url,
        playlistId: null,
        batches: buildQueueBatches(activePartLinks, urlMode, '큐'),
        partLinks: activePartLinks,
        totalVideos: 1,
        exportBundle: formatYouTubeExport([single.videoId]),
        noteKo: '공식 YouTube 채널에 확인된 검증 파트를 순서대로 재생합니다.',
      };
    }

    const isCompilation = status === 'official_compilation';
    return {
      isAvailable: true,
      level: 3,
      strategyLabel: isCompilation ? '공식 합본 바로 재생' : '원본 단일 영상 바로 재생',
      primaryHttpsUrl: single.httpsUrl,
      primaryUrl: single.url,
      playlistId: null,
      batches: buildQueueBatches(activePartLinks, urlMode, '큐'),
      partLinks: activePartLinks,
      totalVideos: 1,
      exportBundle: formatYouTubeExport([single.videoId]),
      noteKo: isCompilation
        ? `${channelLabel}의 에피소드 합본 영상으로 iOS·Android YouTube 앱에서 즉시 재생됩니다.`
        : '단일 원본 영상으로 iOS·Android YouTube 앱에서 즉시 재생됩니다.',
    };
  }

  // Level 2: Multiple parts -> watch_videos dynamic queue + Level 3 fallback links
  const batches = buildQueueBatches(activePartLinks, urlMode, '큐');
  const firstBatch = batches[0];

  if (status === 'official_highlight') {
    return {
      isAvailable: true,
      level: 2,
      strategyLabel: '공식 요약 바로 재생',
      primaryHttpsUrl: firstBatch.httpsUrl,
      primaryUrl: firstBatch.url,
      playlistId: null,
      batches,
      partLinks: activePartLinks,
      totalVideos: activePartLinks.length,
      exportBundle: formatYouTubeExport(activePartLinks.map((p) => p.videoId)),
      noteKo: '공식 YouTube 채널의 회차 요약 영상으로 모바일 YouTube 앱에서 즉시 재생됩니다.',
    };
  }

  if (status === 'partial_available') {
    return {
      isAvailable: true,
      level: 2,
      strategyLabel: '부분 업로드 영상 재생',
      primaryHttpsUrl: firstBatch.httpsUrl,
      primaryUrl: firstBatch.url,
      playlistId: null,
      batches,
      partLinks: activePartLinks,
      totalVideos: activePartLinks.length,
      exportBundle: formatYouTubeExport(activePartLinks.map((p) => p.videoId)),
      noteKo: '공식 YouTube 채널에 확인된 검증 파트를 순서대로 재생합니다.',
    };
  }

  return {
    isAvailable: true,
    level: 2,
    strategyLabel: `공식 ${activePartLinks.length}편 연속 큐`,
    primaryHttpsUrl: firstBatch.httpsUrl,
    primaryUrl: firstBatch.url,
    playlistId: null,
    batches,
    partLinks: activePartLinks,
    totalVideos: activePartLinks.length,
    exportBundle: formatYouTubeExport(activePartLinks.map((p) => p.videoId)),
    noteKo:
      'iOS Safari에서 임시 큐(TLGG)가 첫 편만 재생될 경우 아래 파트별 개별 링크(1편, 2편...)를 순서대로 여세요.',
  };
}

export interface SpecialLinkOptions {
  startFromEpisodeId?: string;
  excludeWatchedIds?: Set<string>;
  skipPartKeys?: Set<string>;
  urlMode?: YouTubeUrlMode;
  isReverseOrder?: boolean;
}

export function buildSpecialLinkPlan(
  special: Special,
  episodes: Episode[],
  options: SpecialLinkOptions = {}
): YouTubeLinkPlan {
  const urlMode = options.urlMode ?? 'https';
  const orderedEpisodes = [...episodes].sort((a, b) => a.global_number - b.global_number);

  if (special.availability_status === 'unavailable_on_youtube') {
    return createUnavailablePlan(
      '현재 공식 YouTube 채널에 이 특집의 검증된 영상이 확인되지 않았습니다.'
    );
  }

  const validSpecialPlaylistId =
    special.playlist_id && !BANNED_BULK_PLAYLIST_IDS.has(special.playlist_id)
      ? special.playlist_id
      : null;

  const playlistMeta = validSpecialPlaylistId
    ? getPlaylistById(validSpecialPlaylistId)
    : undefined;
  const isReverseOrder = options.isReverseOrder ?? playlistMeta?.is_reverse_order ?? false;

  const hasFiltering =
    Boolean(options.excludeWatchedIds && options.excludeWatchedIds.size > 0) ||
    Boolean(options.skipPartKeys && options.skipPartKeys.size > 0);

  const startIdx = options.startFromEpisodeId
    ? orderedEpisodes.findIndex((ep) => ep.episode_id === options.startFromEpisodeId)
    : -1;
  const isIntermediateStart = startIdx > 0;

  const firstEp = orderedEpisodes[0];
  const firstEpIsPlayable = Boolean(
    firstEp && PLAYABLE_STATUSES.has(firstEp.youtube.availability_status)
  );
  const firstEpFirstPart = firstEp
    ? (getSortedOriginalParts(firstEp)[0] ?? firstEp.youtube.parts[0])
    : undefined;
  const firstEpHasPlaylistIndex = Boolean(
    firstEpFirstPart &&
      firstEpFirstPart.special_playlist_index !== undefined &&
      firstEpFirstPart.special_playlist_index !== null &&
      firstEpFirstPart.special_playlist_index > 0
  );
  const laterEpHasPlaylistIndex = orderedEpisodes.slice(1).some((ep) =>
    getSortedOriginalParts(ep).some(
      (p) =>
        p.special_playlist_index !== undefined &&
        p.special_playlist_index !== null &&
        p.special_playlist_index > 0
    )
  );
  const playlistSkipsPlayablePart1 =
    firstEpIsPlayable && !firstEpHasPlaylistIndex && laterEpHasPlaylistIndex;

  if (
    validSpecialPlaylistId &&
    !hasFiltering &&
    !isReverseOrder &&
    !playlistSkipsPlayablePart1
  ) {
    const partLinks = toPartLinks(orderedEpisodes, urlMode);
    if (partLinks.length === 0) {
      return createUnavailablePlan(
        '현재 공식 YouTube 채널에 이 특집의 검증된 영상이 확인되지 않았습니다.'
      );
    }

    let primaryHttpsUrl: string | null = buildPlaylistHttpsUrl(validSpecialPlaylistId);
    if (options.startFromEpisodeId) {
      const targetEp =
        startIdx >= 0
          ? orderedEpisodes[startIdx]
          : orderedEpisodes.find((ep) => ep.episode_id === options.startFromEpisodeId);
      const firstPart = targetEp ? getSortedOriginalParts(targetEp)[0] : undefined;
      if (
        firstPart &&
        firstPart.special_playlist_index !== undefined &&
        firstPart.special_playlist_index !== null &&
        firstPart.special_playlist_index > 0
      ) {
        primaryHttpsUrl = buildPlaylistItemHttpsUrl(
          firstPart.video_id,
          validSpecialPlaylistId,
          firstPart.special_playlist_index
        );
      } else if (isIntermediateStart) {
        primaryHttpsUrl = null;
      }
    }

    if (primaryHttpsUrl) {
      return {
        isAvailable: true,
        level: 1,
        strategyLabel: '특집 공식 재생목록 (PL)',
        primaryHttpsUrl,
        primaryUrl: applyYouTubeUrlMode(primaryHttpsUrl, urlMode),
        playlistId: validSpecialPlaylistId,
        batches: [],
        partLinks,
        totalVideos: partLinks.length,
        exportBundle: formatYouTubeExport(partLinks.map((p) => p.videoId)),
        noteKo: '검증된 특집 전용 재생목록으로 모바일 YouTube 앱에서 순서대로 재생됩니다.',
      };
    }
  }

  let candidateEpisodes = orderedEpisodes;
  if (startIdx >= 0) {
    candidateEpisodes = orderedEpisodes.slice(startIdx);
  }

  return buildEpisodeQueuePlan(candidateEpisodes, {
    labelPrefix: isReverseOrder ? '방영순 특집 큐' : '특집 큐',
    urlMode,
    skipEpisodeIds: options.excludeWatchedIds,
    skipPartKeys: options.skipPartKeys,
  });
}

export interface EpisodeQueueOptions {
  labelPrefix?: string;
  urlMode?: YouTubeUrlMode;
  skipEpisodeIds?: Set<string>;
  skipPartKeys?: Set<string>;
  maxPerBatch?: number;
}

export function buildEpisodeQueuePlan(
  episodes: Episode[],
  options: EpisodeQueueOptions = {}
): YouTubeLinkPlan {
  const urlMode = options.urlMode ?? 'https';
  const filteredEpisodes = options.skipEpisodeIds
    ? episodes.filter((ep) => !options.skipEpisodeIds!.has(ep.episode_id))
    : episodes;

  const partLinks = toPartLinks(filteredEpisodes, urlMode, options.skipPartKeys);
  if (partLinks.length === 0) {
    return createUnavailablePlan(
      '선택한 조건에 해당하는 재생 가능한 YouTube 공식 영상이 없습니다.'
    );
  }

  if (partLinks.length === 1) {
    const single = partLinks[0];
    return {
      isAvailable: true,
      level: 3,
      strategyLabel: '공식 영상 바로 재생',
      primaryHttpsUrl: single.httpsUrl,
      primaryUrl: single.url,
      playlistId: null,
      batches: buildQueueBatches(
        partLinks,
        urlMode,
        options.labelPrefix ?? '큐',
        options.maxPerBatch ?? MAX_WATCH_VIDEOS_BATCH
      ),
      partLinks,
      totalVideos: 1,
      exportBundle: formatYouTubeExport([single.videoId]),
      noteKo: '공식 YouTube 채널 영상으로 모바일 YouTube 앱에서 즉시 재생됩니다.',
    };
  }

  const batches = buildQueueBatches(
    partLinks,
    urlMode,
    options.labelPrefix ?? '큐',
    options.maxPerBatch ?? MAX_WATCH_VIDEOS_BATCH
  );
  const firstBatch = batches[0];

  return {
    isAvailable: true,
    level: 2,
    strategyLabel:
      batches.length > 1
        ? `${batches.length}개 배치 큐 (${partLinks.length}편)`
        : `연속 재생 큐 (${partLinks.length}편)`,
    primaryHttpsUrl: firstBatch.httpsUrl,
    primaryUrl: firstBatch.url,
    playlistId: null,
    batches,
    partLinks,
    totalVideos: partLinks.length,
    exportBundle: formatYouTubeExport(partLinks.map((p) => p.videoId)),
    noteKo:
      batches.length > 1
        ? `YouTube 즉석 큐 상한(50편)에 맞춰 ${batches.length}개 배치로 나누었습니다. 순서대로 눌러 재생하세요.`
        : '모바일 YouTube에서 연속 큐로 실행됩니다. 필요 시 아래 개별 파트 또는 ID 복사를 이용하세요.',
  };
}

export interface HubUnitPlanInput {
  titleKo: string;
  videoIds?: string[];
  playlistId?: string | null;
  watchVideoId?: string | null;
  availabilityStatus: AvailabilityStatus;
  urlMode?: YouTubeUrlMode;
}

export function buildHubUnitPlan(input: HubUnitPlanInput): YouTubeLinkPlan | undefined;
export function buildHubUnitPlan(
  titleKo: string,
  videoIds: string[],
  playlistId: string | null | undefined,
  availabilityStatus: AvailabilityStatus,
  urlMode?: YouTubeUrlMode,
  watchVideoId?: string | null
): YouTubeLinkPlan | undefined;
export function buildHubUnitPlan(
  titleOrInput: string | HubUnitPlanInput,
  videoIdsArg?: string[],
  playlistIdArg?: string | null,
  availabilityStatusArg?: AvailabilityStatus,
  urlModeArg?: YouTubeUrlMode,
  watchVideoIdArg?: string | null
): YouTubeLinkPlan | undefined {
  const input: HubUnitPlanInput =
    typeof titleOrInput === 'string'
      ? {
          titleKo: titleOrInput,
          videoIds: videoIdsArg,
          playlistId: playlistIdArg,
          availabilityStatus: availabilityStatusArg ?? 'unavailable_on_youtube',
          urlMode: urlModeArg,
          watchVideoId: watchVideoIdArg,
        }
      : titleOrInput;

  const urlMode = input.urlMode ?? 'https';
  if (!isPlayableStatus(input.availabilityStatus)) return undefined;

  const uniqueVideoIds = Array.from(
    new Set(
      [...(input.videoIds ?? []), ...(input.watchVideoId ? [input.watchVideoId] : [])].filter(
        Boolean
      )
    )
  );

  if (input.playlistId && !BANNED_BULK_PLAYLIST_IDS.has(input.playlistId)) {
    const httpsUrl = buildPlaylistHttpsUrl(input.playlistId);
    return {
      isAvailable: true,
      level: 1,
      strategyLabel: '특집 공식 재생목록',
      primaryHttpsUrl: httpsUrl,
      primaryUrl: applyYouTubeUrlMode(httpsUrl, urlMode),
      playlistId: input.playlistId,
      batches: [],
      partLinks: [],
      totalVideos: Math.max(1, uniqueVideoIds.length),
      exportBundle: formatYouTubeExport(uniqueVideoIds),
      noteKo: '공식 YouTube 채널 재생목록으로 연결됩니다.',
    };
  }

  if (uniqueVideoIds.length === 1) {
    const httpsUrl = buildPartWatchHttpsUrl(uniqueVideoIds[0]);
    return {
      isAvailable: true,
      level: 3,
      strategyLabel: '공식 영상 바로 재생',
      primaryHttpsUrl: httpsUrl,
      primaryUrl: buildPartWatchUrl(uniqueVideoIds[0], urlMode),
      playlistId: null,
      batches: [],
      partLinks: [],
      totalVideos: 1,
      exportBundle: formatYouTubeExport(uniqueVideoIds),
      noteKo: `${input.titleKo} 공식 영상으로 즉시 연결됩니다.`,
    };
  }

  if (uniqueVideoIds.length > 1) {
    const httpsUrl = buildWatchVideosHttpsUrl(uniqueVideoIds.slice(0, MAX_WATCH_VIDEOS_BATCH));
    return {
      isAvailable: true,
      level: 2,
      strategyLabel: `연속 재생 큐 (${uniqueVideoIds.length}편)`,
      primaryHttpsUrl: httpsUrl,
      primaryUrl: httpsUrl,
      playlistId: null,
      batches: [],
      partLinks: [],
      totalVideos: uniqueVideoIds.length,
      exportBundle: formatYouTubeExport(uniqueVideoIds),
      noteKo: '공식 YouTube 연속 재생 큐로 연결됩니다.',
    };
  }

  return undefined;
}
