import { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Play, Search, Tv, X } from 'lucide-react';
import type {
  ActiveShowFilter,
  AvailabilityStatus,
  CrossFormatId,
  HubIndex,
  ShowDataset,
  ShowId,
  ShowMeta,
  YouTubeLinkPlan,
  YouTubeUrlMode,
} from '../types/archive';
import {
  AvailabilityBadge,
  CROSS_FORMAT_META,
  SHOW_FALLBACK_META,
  resolveShowShortTitle,
} from '../lib/formatters';
import {
  applyYouTubeUrlMode,
  buildEpisodeLinkPlan,
  buildPartWatchUrl,
  buildSpecialLinkPlan,
  buildWatchVideosHttpsUrl,
  formatYouTubeExport,
  isPlayableStatus,
} from '../lib/youtubeLinker';
import { getEpisodesForSpecial } from '../lib/unifiedDataLoader';
import { CrossFormatBadge, ShowBadgePill } from './BrandAssets';
import { ThumbnailImage, getEpisodeThumbnailUrls } from './ThumbnailImage';
import type { DetailTarget } from './DetailModal';

export interface SearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  query: string;
  onQueryChange: (q: string) => void;
  shows: ShowMeta[];
  hub: HubIndex;
  loadedShows: Partial<Record<ShowId, ShowDataset>>;
  urlMode: YouTubeUrlMode;
  onEnsureShowLoaded: (showId: ShowId) => Promise<ShowDataset>;
  onOpenDetail: (target: DetailTarget) => void;
  onOpenQueueSheet: (plan: YouTubeLinkPlan, title: string) => void;
}

interface SearchHit {
  key: string;
  showId: ShowId;
  kind: 'special' | 'episode';
  titleKo: string;
  subtitleKo: string;
  airDate: string;
  availabilityStatus: AvailabilityStatus;
  crossFormat?: CrossFormatId;
  entryEpisodeId: string;
  specialId?: string | null;
  thumbnailUrl?: string | null;
  hqThumbnailUrl?: string | null;
  castMembers: string[];
  guests: string[];
  score: number;
  plan?: YouTubeLinkPlan;
  directUrl?: string | null;
}

const SHOW_ORDER: readonly ShowId[] = [
  'mudo',
  '1n2d',
  'njttw',
  'great_escape',
  'earth_arcade',
  'running_man',
];

function scoreQuery(q: string, fields: { title: string; subtitle?: string; cast?: string[]; guests?: string[]; date?: string; epNum?: number }): number {
  const needle = q.trim().toLowerCase();
  if (!needle) return 1;
  const titleLower = fields.title.toLowerCase();
  if (titleLower === needle) return 120;
  if (titleLower.startsWith(needle)) return 95;
  if (titleLower.includes(needle)) return 75;
  if (fields.epNum !== undefined && `${fields.epNum}화` === needle) return 90;
  if (fields.epNum !== undefined && String(fields.epNum) === needle) return 65;
  if (fields.cast?.some((c) => c.toLowerCase().includes(needle))) return 60;
  if (fields.guests?.some((g) => g.toLowerCase().includes(needle))) return 55;
  if (fields.subtitle?.toLowerCase().includes(needle)) return 40;
  if (fields.date?.toLowerCase().includes(needle)) return 30;
  return 0;
}

function buildHubUnitPlan(
  titleKo: string,
  videoIds: string[],
  playlistId: string | null | undefined,
  availabilityStatus: AvailabilityStatus,
  urlMode: YouTubeUrlMode
): YouTubeLinkPlan | undefined {
  if (!isPlayableStatus(availabilityStatus)) return undefined;
  if (playlistId) {
    const httpsUrl = `https://www.youtube.com/playlist?list=${encodeURIComponent(playlistId)}`;
    return {
      isAvailable: true,
      level: 1,
      strategyLabel: '특집 공식 재생목록',
      primaryHttpsUrl: httpsUrl,
      primaryUrl: applyYouTubeUrlMode(httpsUrl, urlMode),
      playlistId,
      batches: [],
      partLinks: [],
      totalVideos: Math.max(1, videoIds.length),
      exportBundle: formatYouTubeExport(videoIds),
      noteKo: '공식 YouTube 채널 재생목록으로 연결됩니다.',
    };
  }
  if (videoIds.length === 1) {
    const httpsUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(videoIds[0])}`;
    return {
      isAvailable: true,
      level: 3,
      strategyLabel: '공식 영상 바로 재생',
      primaryHttpsUrl: httpsUrl,
      primaryUrl: buildPartWatchUrl(videoIds[0], urlMode),
      playlistId: null,
      batches: [],
      partLinks: [],
      totalVideos: 1,
      exportBundle: formatYouTubeExport(videoIds),
      noteKo: `${titleKo} 공식 영상으로 즉시 연결됩니다.`,
    };
  }
  if (videoIds.length > 1) {
    const httpsUrl = buildWatchVideosHttpsUrl(videoIds.slice(0, 50));
    return {
      isAvailable: true,
      level: 2,
      strategyLabel: `연속 재생 큐 (${videoIds.length}편)`,
      primaryHttpsUrl: httpsUrl,
      primaryUrl: httpsUrl,
      playlistId: null,
      batches: [],
      partLinks: [],
      totalVideos: videoIds.length,
      exportBundle: formatYouTubeExport(videoIds),
      noteKo: '공식 YouTube 연속 재생 큐로 연결됩니다.',
    };
  }
  return undefined;
}

export function SearchModal({
  isOpen,
  onClose,
  query,
  onQueryChange,
  shows,
  hub,
  loadedShows,
  urlMode,
  onEnsureShowLoaded,
  onOpenDetail,
  onOpenQueueSheet,
}: SearchModalProps) {
  const [filterShow, setFilterShow] = useState<ActiveShowFilter>('all');
  const [loadingShowId, setLoadingShowId] = useState<ShowId | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 30);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen]);

  const handleSelectShowPill = (showId: ActiveShowFilter) => {
    setFilterShow(showId);
    if (showId !== 'all' && !loadedShows[showId]) {
      setLoadingShowId(showId);
      void onEnsureShowLoaded(showId).finally(() => {
        setLoadingShowId((cur) => (cur === showId ? null : cur));
      });
    }
  };

  const results = useMemo(() => {
    const trimmed = query.trim();
    const hits = new Map<string, SearchHit>();

    // 1. Search loaded full datasets first (higher fidelity)
    const datasetsToSearch =
      filterShow === 'all'
        ? (Object.values(loadedShows).filter(Boolean) as ShowDataset[])
        : loadedShows[filterShow]
          ? [loadedShows[filterShow]!]
          : [];

    for (const ds of datasetsToSearch) {
      for (const sp of ds.specials) {
        const spEps = getEpisodesForSpecial(sp.special_id, ds);
        const entryEp =
          (sp.entry_episode_id
            ? spEps.find((e) => e.episode_id === sp.entry_episode_id)
            : undefined) ?? spEps[0];
        if (!entryEp) continue;
        const cast = Array.from(new Set(spEps.flatMap((e) => e.cast_members)));
        const guests = Array.from(new Set(spEps.flatMap((e) => e.guests)));
        const score = scoreQuery(trimmed, {
          title: sp.title_ko,
          subtitle: sp.summary_ko,
          cast,
          guests,
          date: sp.start_date,
        });
        if (score <= 0) continue;

        const thumb = getEpisodeThumbnailUrls(entryEp);
        const plan = buildSpecialLinkPlan(sp, spEps, { urlMode });
        hits.set(`sp:${ds.show_id}:${sp.special_id}`, {
          key: `sp:${ds.show_id}:${sp.special_id}`,
          showId: ds.show_id,
          kind: 'special',
          titleKo: sp.title_ko,
          subtitleKo: `${sp.episode_count}부작 특집 · ${sp.start_date}`,
          airDate: sp.start_date,
          availabilityStatus: sp.availability_status,
          crossFormat: sp.cross_formats[0],
          entryEpisodeId: entryEp.episode_id,
          specialId: sp.special_id,
          thumbnailUrl: thumb.thumbnailUrl ?? sp.thumbnail_url,
          hqThumbnailUrl: thumb.hqThumbnailUrl,
          castMembers: cast,
          guests,
          score: score + 5,
          plan,
          directUrl: plan.primaryUrl,
        });
      }

      for (const ep of ds.episodes) {
        const score = scoreQuery(trimmed, {
          title: ep.title_ko,
          subtitle: `${ep.synopsis_ko} ${ep.filming_locations.join(' ')}`,
          cast: ep.cast_members,
          guests: ep.guests,
          date: ep.air_date,
          epNum: ep.episode_number,
        });
        if (score <= 0) continue;

        const thumb = getEpisodeThumbnailUrls(ep);
        const plan = buildEpisodeLinkPlan(ep, { urlMode });
        hits.set(`ep:${ds.show_id}:${ep.episode_id}`, {
          key: `ep:${ds.show_id}:${ep.episode_id}`,
          showId: ds.show_id,
          kind: 'episode',
          titleKo: ep.title_ko,
          subtitleKo: `${resolveShowShortTitle(ds.show_id, shows)} ${ep.episode_number}화 · ${ep.air_date}`,
          airDate: ep.air_date,
          availabilityStatus: ep.youtube.availability_status,
          crossFormat: ep.cross_formats[0],
          entryEpisodeId: ep.episode_id,
          specialId: ep.special_id,
          thumbnailUrl: thumb.thumbnailUrl,
          hqThumbnailUrl: thumb.hqThumbnailUrl,
          castMembers: ep.cast_members,
          guests: ep.guests,
          score,
          plan,
          directUrl: plan.primaryUrl,
        });
      }
    }

    // 2. Also index hub_index units for any show not yet loaded (or to boost curated highlights)
    const hubUnits = [
      ...(hub.top10_units ?? []),
      ...(hub.hero_candidates ?? []),
      ...(hub.themed_rails ?? []).flatMap((r) => r.items),
      ...(hub.atlas_overview?.contact_sheet ?? []),
    ];

    for (const unit of hubUnits) {
      if (filterShow !== 'all' && unit.show_id !== filterShow) continue;
      const dedupeKey = `${unit.kind === 'special' ? 'sp' : 'ep'}:${unit.show_id}:${unit.id}`;
      if (hits.has(dedupeKey)) continue;

      const score = scoreQuery(trimmed, {
        title: unit.title_ko,
        subtitle: unit.summary_ko,
        cast: unit.cast_members,
        date: unit.air_date || unit.year_label,
      });
      if (score <= 0) continue;

      const plan = buildHubUnitPlan(
        unit.title_ko,
        unit.video_ids,
        unit.playlist_id,
        unit.availability_status,
        urlMode
      );

      hits.set(dedupeKey, {
        key: dedupeKey,
        showId: unit.show_id,
        kind: unit.kind,
        titleKo: unit.title_ko,
        subtitleKo: `${resolveShowShortTitle(unit.show_id, shows)} · ${unit.year_label}${
          unit.episode_count >= 2 ? ` · ${unit.episode_count}부작` : ''
        }`,
        airDate: unit.air_date || unit.year_label,
        availabilityStatus: unit.availability_status,
        crossFormat: unit.cross_formats[0],
        entryEpisodeId: unit.entry_episode_id,
        specialId: unit.special_id,
        thumbnailUrl: unit.thumbnail_url,
        hqThumbnailUrl: unit.hq_thumbnail_url,
        castMembers: unit.cast_members,
        guests: [],
        score,
        plan,
        directUrl: plan?.primaryUrl,
      });
    }

    // 3. Random pool fallback for broad cross-show recall
    for (const card of hub.random_pool ?? []) {
      if (filterShow !== 'all' && card.show_id !== filterShow) continue;
      const dedupeKey = `${card.kind === 'special' ? 'sp' : 'ep'}:${card.show_id}:${card.id}`;
      if (hits.has(dedupeKey)) continue;

      const score = scoreQuery(trimmed, {
        title: card.title_ko,
        date: card.air_date || card.year_label,
      });
      if (score <= 0) continue;

      const directUrl = card.watch_video_id
        ? buildPartWatchUrl(card.watch_video_id, urlMode)
        : null;

      hits.set(dedupeKey, {
        key: dedupeKey,
        showId: card.show_id,
        kind: card.kind,
        titleKo: card.title_ko,
        subtitleKo: `${resolveShowShortTitle(card.show_id, shows)} · ${card.year_label}`,
        airDate: card.air_date || card.year_label,
        availabilityStatus: card.availability_status,
        crossFormat: card.cross_formats[0],
        entryEpisodeId: card.entry_episode_id,
        specialId: card.special_id,
        thumbnailUrl: card.thumbnail_url,
        castMembers: [],
        guests: [],
        score: score - 5,
        directUrl,
      });
    }

    return Array.from(hits.values())
      .sort((a, b) => b.score - a.score || a.airDate.localeCompare(b.airDate))
      .slice(0, 48);
  }, [filterShow, hub, loadedShows, query, shows, urlMode]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center p-0 sm:p-6 md:pt-14"
      role="dialog"
      aria-modal="true"
      aria-label="예능플릭스 통합 검색"
      data-testid="search-modal"
    >
      <div
        className="nf-fade-in fixed inset-0 bg-black/80 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="nf-modal-in relative z-10 w-full max-w-[820px] max-h-[92vh] sm:max-h-[82vh] bg-[#181818] text-white sm:rounded-xl flex flex-col overflow-hidden border border-white/12 shadow-[0_24px_64px_rgba(0,0,0,0.9)]">
        <div className="px-4 sm:px-5 py-3.5 border-b border-white/10 flex items-center gap-3 bg-[#141414]">
          <Search className="w-5 h-5 text-[#E50914] shrink-0" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="무한도전 가요제, 대탈출 좀비, 지락실, 출연진·회차 검색..."
            aria-label="6대 예능 통합 검색어"
            data-testid="search-modal-input"
            className="flex-1 min-w-0 bg-transparent text-[15px] text-white placeholder:text-[#808080] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => onQueryChange('')}
              aria-label="검색어 지우기"
              className="w-8 h-8 rounded-full bg-[#262626] hover:bg-[#363636] flex items-center justify-center text-[#B3B3B3] hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="검색 창 닫기"
            data-testid="close-search-modal-btn"
            className="w-9 h-9 rounded-full bg-[#262626] hover:bg-[#363636] flex items-center justify-center text-white shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div
          role="group"
          aria-label="검색 프로그램 필터"
          className="px-4 sm:px-5 py-2.5 border-b border-white/10 flex items-center gap-1.5 overflow-x-auto no-scrollbar bg-[#161616] shrink-0"
        >
          <button
            type="button"
            onClick={() => handleSelectShowPill('all')}
            data-testid="search-filter-all"
            aria-pressed={filterShow === 'all'}
            className={`min-h-[30px] px-3 rounded-full text-[12px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              filterShow === 'all'
                ? 'bg-[#E50914] text-white'
                : 'bg-[#232323] text-[#B3B3B3] hover:text-white'
            }`}
          >
            전체 6예능
          </button>

          {SHOW_ORDER.map((id) => {
            const active = filterShow === id;
            const meta = shows.find((s) => s.show_id === id);
            const label = meta?.short_title ?? SHOW_FALLBACK_META[id].shortTitle;
            const isLoaded = Boolean(loadedShows[id]);
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleSelectShowPill(id)}
                data-testid={`search-filter-${id}`}
                aria-pressed={active}
                className={`min-h-[30px] px-3 rounded-full text-[12px] font-bold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#F5F2EB] text-[#141414]'
                    : 'bg-[#232323] text-[#B3B3B3] hover:text-white'
                }`}
              >
                <span>{label}</span>
                {loadingShowId === id && <Loader2 className="w-3 h-3 animate-spin" />}
                {!isLoaded && loadingShowId !== id && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#808080]" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2">
          <div className="flex items-center justify-between px-1 pb-1 text-[11.5px] text-[#808080] tabular-nums">
            <span>
              {query.trim()
                ? `"${query.trim()}" 검색 결과 ${results.length}건`
                : `추천 아카이브 ${results.length}건`}
            </span>
            {filterShow !== 'all' && !loadedShows[filterShow] && (
              <span>전체 회차 색인 불러오는 중...</span>
            )}
          </div>

          {results.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <p className="text-[14px] font-bold text-white">일치하는 회차나 특집이 없습니다.</p>
              <p className="text-[12px] text-[#808080]">
                특정 프로그램 필터를 누르면 해당 프로그램의 전 회차 목록에서 바로 검색할 수 있습니다.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/8 bg-[#141414]/70 rounded-lg overflow-hidden">
              {results.map((item) => (
                <div
                  key={item.key}
                  data-testid={`search-result-${item.entryEpisodeId}`}
                  className="p-2.5 sm:p-3 hover:bg-[#202020] transition-colors flex items-center gap-3"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenDetail({
                        showId: item.showId,
                        episodeId: item.entryEpisodeId,
                        previewTitle: item.titleKo,
                        specialId: item.specialId,
                      });
                    }}
                    className="w-28 sm:w-32 shrink-0 rounded overflow-hidden cursor-pointer focus:outline-none"
                    aria-label={`${item.titleKo} 상세 보기`}
                  >
                    <ThumbnailImage
                      thumbnailUrl={item.thumbnailUrl}
                      hqThumbnailUrl={item.hqThumbnailUrl}
                      alt={item.titleKo}
                      showId={item.showId}
                      crossFormatId={item.crossFormat}
                      compact
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenDetail({
                        showId: item.showId,
                        episodeId: item.entryEpisodeId,
                        previewTitle: item.titleKo,
                        specialId: item.specialId,
                      });
                    }}
                    className="min-w-0 flex-1 text-left space-y-1 cursor-pointer focus:outline-none"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <ShowBadgePill showId={item.showId} size="sm" />
                      {item.crossFormat && (
                        <CrossFormatBadge
                          crossFormatId={item.crossFormat}
                          label={CROSS_FORMAT_META[item.crossFormat]?.shortKo}
                          size="sm"
                        />
                      )}
                      <AvailabilityBadge status={item.availabilityStatus} />
                    </div>
                    <p className="text-[14px] font-bold text-[#F5F2EB] line-clamp-1 break-keep">
                      {item.titleKo}
                    </p>
                    <p className="text-[11.5px] text-[#808080] truncate tabular-nums">
                      {item.subtitleKo}
                      {item.castMembers.length > 0 ? ` · ${item.castMembers.join(', ')}` : ''}
                    </p>
                  </button>

                  <div className="shrink-0 flex items-center gap-1.5">
                    {item.plan && item.plan.batches.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenQueueSheet(item.plan!, item.titleKo);
                        }}
                        className="min-h-[34px] px-3 rounded-[4px] bg-white hover:bg-white/90 text-[#141414] text-[12px] font-extrabold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span className="hidden sm:inline">재생</span>
                      </button>
                    ) : item.directUrl ? (
                      <a
                        href={item.directUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[34px] px-3 rounded-[4px] bg-white hover:bg-white/90 text-[#141414] text-[12px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span className="hidden sm:inline">재생</span>
                      </a>
                    ) : (
                      <span className="min-h-[34px] px-2.5 rounded-[4px] bg-[#242424] text-[#808080] text-[11px] inline-flex items-center gap-1">
                        <Tv className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default SearchModal;
