import { useEffect, useMemo, useState, type SyntheticEvent } from 'react';
import type { CrossFormatId, Episode, ShowId, Special, YouTubePart } from '../types/archive';
import { getSortedOriginalParts } from '../lib/youtubeLinker';
import { ArchivalCover } from './BrandAssets';

export interface ThumbnailPair {
  thumbnailUrl: string;
  hqThumbnailUrl: string | null;
}

export function deriveMaxresThumbnailUrl(videoId: string): string {
  return `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/maxresdefault.jpg`;
}

export function deriveSdThumbnailUrl(videoId: string): string {
  return `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/sddefault.jpg`;
}

export function deriveHqThumbnailUrl(videoId: string): string {
  return `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`;
}

export function extractVideoIdFromThumbnailUrl(url?: string | null): string | null {
  if (!url) return null;
  const match = url.match(/\/vi(?:_webp)?\/([^/?#]+)\/[^/?#]+(?:\?.*)?$/i);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

export function deriveSdFromThumbnailUrl(url?: string | null): string | null {
  if (!url) return null;
  if (/\/(maxresdefault|hq720|hqdefault|default)\.(jpg|webp)(\?.*)?$/i.test(url)) {
    return url.replace(
      /\/(maxresdefault|hq720|hqdefault|default)\.(jpg|webp)(\?.*)?$/i,
      '/sddefault.jpg$3'
    );
  }
  return null;
}

export function deriveHqFromThumbnailUrl(url?: string | null): string | null {
  if (!url) return null;
  if (/\/(maxresdefault|hq720|sddefault|default)\.(jpg|webp)(\?.*)?$/i.test(url)) {
    return url.replace(
      /\/(maxresdefault|hq720|sddefault|default)\.(jpg|webp)(\?.*)?$/i,
      '/hqdefault.jpg$3'
    );
  }
  return null;
}

function isBannedMqUrl(url: string): boolean {
  return /\/mqdefault\.(jpg|webp)(\?.*)?$/i.test(url);
}

/**
 * Builds the strict 3-tier YouTube thumbnail fallback ladder:
 * maxresdefault -> sddefault -> hqdefault.
 * NEVER falls back to mqdefault.jpg.
 */
export function buildThumbnailCandidateList(
  thumbnailUrl?: string | null,
  hqThumbnailUrl?: string | null
): string[] {
  const rawPrimary = thumbnailUrl?.trim() || null;
  const rawSecondary = hqThumbnailUrl?.trim() || null;
  const primary = rawPrimary && !isBannedMqUrl(rawPrimary) ? rawPrimary : null;
  const secondary = rawSecondary && !isBannedMqUrl(rawSecondary) ? rawSecondary : null;

  const seed = primary ?? secondary;
  if (!seed) return [];

  const videoId = extractVideoIdFromThumbnailUrl(seed);
  const sdUrl = videoId ? deriveSdThumbnailUrl(videoId) : deriveSdFromThumbnailUrl(seed);
  const hqUrl = videoId ? deriveHqThumbnailUrl(videoId) : deriveHqFromThumbnailUrl(seed);

  const rawCandidates: Array<string | null | undefined> = [];
  if (primary) {
    rawCandidates.push(primary);
    if (/\/(sddefault)\.(jpg|webp)/i.test(primary)) {
      rawCandidates.push(secondary, hqUrl);
    } else if (/\/(hqdefault)\.(jpg|webp)/i.test(primary)) {
      rawCandidates.push(secondary);
    } else {
      rawCandidates.push(sdUrl, secondary, hqUrl);
    }
  } else if (secondary) {
    rawCandidates.push(secondary, hqUrl);
  }

  const deduped: string[] = [];
  const seen = new Set<string>();
  for (const url of rawCandidates) {
    if (!url || isBannedMqUrl(url)) continue;
    if (seen.has(url)) continue;
    seen.add(url);
    deduped.push(url);
  }
  return deduped;
}

export function getPartThumbnailUrls(part: YouTubePart): {
  thumbnailUrl: string | null;
  hqThumbnailUrl: string | null;
} {
  const primary =
    part.thumbnail_url && !isBannedMqUrl(part.thumbnail_url)
      ? part.thumbnail_url
      : part.video_id
        ? deriveMaxresThumbnailUrl(part.video_id)
        : null;
  const hq =
    part.hq_thumbnail_url && !isBannedMqUrl(part.hq_thumbnail_url)
      ? part.hq_thumbnail_url
      : part.video_id
        ? deriveSdThumbnailUrl(part.video_id)
        : deriveSdFromThumbnailUrl(primary);
  return { thumbnailUrl: primary, hqThumbnailUrl: hq };
}

export function getEpisodeThumbnailUrls(episode: Episode): {
  thumbnailUrl: string | null;
  hqThumbnailUrl: string | null;
} {
  const sortedParts = getSortedOriginalParts(episode);
  const firstPart = sortedParts[0] ?? episode.youtube.parts[0];
  const epThumb =
    episode.thumbnail_url && !isBannedMqUrl(episode.thumbnail_url) ? episode.thumbnail_url : null;
  const partThumb =
    firstPart?.thumbnail_url && !isBannedMqUrl(firstPart.thumbnail_url)
      ? firstPart.thumbnail_url
      : null;

  const primary =
    epThumb ??
    partThumb ??
    (firstPart?.video_id ? deriveMaxresThumbnailUrl(firstPart.video_id) : null);

  const epHq =
    episode.hq_thumbnail_url && !isBannedMqUrl(episode.hq_thumbnail_url)
      ? episode.hq_thumbnail_url
      : null;
  const partHq =
    firstPart?.hq_thumbnail_url && !isBannedMqUrl(firstPart.hq_thumbnail_url)
      ? firstPart.hq_thumbnail_url
      : null;

  const hq =
    epHq ??
    partHq ??
    (firstPart?.video_id
      ? deriveSdThumbnailUrl(firstPart.video_id)
      : deriveSdFromThumbnailUrl(primary));
  return { thumbnailUrl: primary, hqThumbnailUrl: hq };
}

export function getSpecialPreviewThumbnails(
  special: Special,
  episodes: Episode[] = []
): ThumbnailPair[] {
  if (special.preview_thumbnails && special.preview_thumbnails.length > 0) {
    const pairs: ThumbnailPair[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < special.preview_thumbnails.length && pairs.length < 4; i += 1) {
      const url = special.preview_thumbnails[i];
      if (!url || isBannedMqUrl(url) || seen.has(url)) continue;
      seen.add(url);
      const rawHq = special.preview_hq_thumbnails?.[i];
      const hq =
        rawHq && !isBannedMqUrl(rawHq) ? rawHq : deriveHqFromThumbnailUrl(url);
      pairs.push({
        thumbnailUrl: url,
        hqThumbnailUrl: hq,
      });
    }
    if (pairs.length > 0) return pairs;
  }

  if (special.thumbnail_url && !isBannedMqUrl(special.thumbnail_url)) {
    return [
      {
        thumbnailUrl: special.thumbnail_url,
        hqThumbnailUrl: deriveHqFromThumbnailUrl(special.thumbnail_url),
      },
    ];
  }

  const pairs: ThumbnailPair[] = [];
  const seenUrls = new Set<string>();

  for (const ep of episodes) {
    if (pairs.length >= 4) break;
    const { thumbnailUrl, hqThumbnailUrl } = getEpisodeThumbnailUrls(ep);
    if (thumbnailUrl && !seenUrls.has(thumbnailUrl)) {
      seenUrls.add(thumbnailUrl);
      pairs.push({ thumbnailUrl, hqThumbnailUrl });
    }
  }

  if (pairs.length < 4) {
    for (const ep of episodes) {
      const parts = getSortedOriginalParts(ep);
      for (const part of parts) {
        if (pairs.length >= 4) break;
        const { thumbnailUrl, hqThumbnailUrl } = getPartThumbnailUrls(part);
        if (thumbnailUrl && !seenUrls.has(thumbnailUrl)) {
          seenUrls.add(thumbnailUrl);
          pairs.push({ thumbnailUrl, hqThumbnailUrl });
        }
      }
      if (pairs.length >= 4) break;
    }
  }

  return pairs;
}

export interface ThumbnailImageProps {
  thumbnailUrl?: string | null;
  hqThumbnailUrl?: string | null;
  alt: string;
  badge?: string;
  placeholderTitle?: string;
  placeholderSubtitle?: string;
  showId?: ShowId;
  crossFormatId?: CrossFormatId;
  className?: string;
  fillContainer?: boolean;
  compact?: boolean;
  testId?: string;
}

export function ThumbnailImage({
  thumbnailUrl,
  hqThumbnailUrl,
  alt,
  badge,
  placeholderTitle,
  placeholderSubtitle,
  showId,
  crossFormatId,
  className = '',
  fillContainer = false,
  compact = false,
  testId,
}: ThumbnailImageProps) {
  const candidates = useMemo(
    () => buildThumbnailCandidateList(thumbnailUrl, hqThumbnailUrl),
    [thumbnailUrl, hqThumbnailUrl]
  );

  const [candidateIndex, setCandidateIndex] = useState(0);
  const [imgDimensions, setImgDimensions] = useState<{ width: number; height: number } | null>(
    null
  );

  useEffect(() => {
    setCandidateIndex(0);
    setImgDimensions(null);
  }, [candidates]);

  const activeSrc = candidateIndex < candidates.length ? candidates[candidateIndex] : null;

  const advanceCandidate = () => {
    setImgDimensions(null);
    setCandidateIndex((prev) => prev + 1);
  };

  const handleLoad = (e: SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    if (img.naturalWidth > 0 && img.naturalWidth <= 120 && img.naturalHeight <= 90) {
      advanceCandidate();
      return;
    }
    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
      setImgDimensions({ width: img.naturalWidth, height: img.naturalHeight });
    }
  };

  const ratio =
    imgDimensions && imgDimensions.width > 0 && imgDimensions.height > 0
      ? imgDimensions.width / imgDimensions.height
      : null;
  const isFourByThree = ratio !== null && ratio < 1.5;

  const framingClass = fillContainer
    ? isFourByThree
      ? 'scale-[1.22] object-cover object-center'
      : 'object-cover object-center'
    : isFourByThree
      ? 'scale-[1.03] object-cover object-center'
      : 'object-cover object-center';

  const hasExplicitWidth = /(?:^|\s)(?:[a-z0-9-]+:)*w-(?!full\b)\S+/.test(className);
  const containerSizeClass = fillContainer
    ? hasExplicitWidth
      ? 'h-full'
      : 'w-full h-full'
    : hasExplicitWidth
      ? 'aspect-video'
      : 'aspect-video w-full';

  return (
    <div
      data-testid={testId}
      className={`${containerSizeClass} relative overflow-hidden bg-[#181818] ${className}`}
    >
      {activeSrc ? (
        <img
          src={activeSrc}
          alt={alt}
          loading="lazy"
          decoding="async"
          onLoad={handleLoad}
          onError={advanceCandidate}
          className={`w-full h-full block transition-transform duration-200 ${framingClass}`}
        />
      ) : (
        <ArchivalCover
          title={placeholderTitle ?? alt}
          subtitle={placeholderSubtitle}
          badge={badge}
          showId={showId}
          crossFormatId={crossFormatId}
          compact={compact}
          alt={alt}
        />
      )}
    </div>
  );
}
