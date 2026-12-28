import { useEffect, useMemo, useRef, useState } from 'react';
import { Dices, Info, Play, Shuffle, Tv } from 'lucide-react';
import type {
  ActiveShowFilter,
  ActiveUniverseFilter,
  AvailabilityStatus,
  CrossFormatId,
  HubIndex,
  HubRandomCard,
  RelationshipCatalog,
  SearchIndexEntry,
  SeriesEntryUnit,
  ShowDataset,
  ShowId,
  ShowMeta,
  UniverseId,
  YouTubeLinkPlan,
  YouTubeUrlMode,
} from '../types/archive';
import { createShuffleBag, type RandomPickable, type ShuffleBag } from '../lib/randomPicker';
import {
  buildSeriesEntryUnits,
  buildUnitLinkPlan,
  isAnyPlayableStatus,
  isOriginalFullPlayable,
} from '../lib/seriesEntry';
import { getCachedSearchIndexSync, loadSearchIndex } from '../lib/unifiedDataLoader';
import { buildPartWatchUrl } from '../lib/youtubeLinker';
import {
  AvailabilityBadge,
  CROSS_FORMAT_META,
  ORDERED_SHOW_IDS,
  ORDERED_UNIVERSE_IDS,
  SHOW_FALLBACK_META,
  getShowIdsInUniverse,
  resolveShowShortTitle,
  resolveUniverseMeta,
} from '../lib/formatters';
import { CrossFormatBadge, ShowBadgePill } from './BrandAssets';
import { ThumbnailImage, getEpisodeThumbnailUrls, getSpecialPreviewThumbnails } from './ThumbnailImage';
import type { DetailTarget } from './DetailModal';

export interface InstantRandomViewProps {
  shows: ShowMeta[];
  hub: HubIndex;
  relationships?: RelationshipCatalog | null;
  loadedShows: Partial<Record<ShowId, ShowDataset>>;
  activeShow: ActiveShowFilter;
  activeUniverse?: ActiveUniverseFilter;
  urlMode: YouTubeUrlMode;
  onOpenDetail: (target: DetailTarget) => void;
  onOpenQueueSheet: (plan: YouTubeLinkPlan, title: string) => void;
}

const PICKS_PER_SHUFFLE = 6;

const UNIVERSE_PRESET_LABELS: Record<UniverseId, string> = {
  terrestrial_legends: '지상파 레전드',
  brain_mystery: '두뇌·추리 몰아보기',
  na_pd_universe: '나영석 유니버스',
  talk_classroom: '밥친구 토크·교실',
};

interface RandomFormatPreset {
  id: string;
  labelKo: string;
  crossFormat?: CrossFormatId;
  singleEpisodeOnly?: boolean;
}

const RANDOM_FORMAT_PRESETS: readonly RandomFormatPreset[] = [
  { id: 'all', labelKo: '전체 랜덤' },
  { id: 'meal', labelKo: '밥친구 1화', singleEpisodeOnly: true },
  { id: 'chase_mystery', labelKo: '추격·방탈출', crossFormat: 'chase_mystery' },
  { id: 'travel_survival', labelKo: '여행·야생', crossFormat: 'travel_survival' },
  { id: 'music_festival', labelKo: '가요제·무대', crossFormat: 'music_festival' },
  { id: 'skit_office', labelKo: '콩트·상황극', crossFormat: 'skit_office' },
  { id: 'game_quiz', labelKo: '게임·퀴즈', crossFormat: 'game_quiz' },
  { id: 'long_challenge', labelKo: '장기 프로젝트', crossFormat: 'long_challenge' },
  { id: 'talk_special', labelKo: '토크·스페셜', crossFormat: 'talk_special' },
];

function isSeriesUnit(item: RandomPickable): item is SeriesEntryUnit {
  return 'entryEpisode' in item;
}

function getItemShowId(item: RandomPickable): ShowId {
  return isSeriesUnit(item) ? item.showId : item.show_id;
}

function getItemStatus(item: RandomPickable): AvailabilityStatus {
  return item.availability_status;
}

function getItemCrossFormats(item: RandomPickable): CrossFormatId[] {
  return isSeriesUnit(item) ? item.crossFormats : item.cross_formats;
}

export function InstantRandomView({
  shows,
  hub,
  relationships = null,
  loadedShows,
  activeShow,
  activeUniverse = 'all',
  urlMode,
  onOpenDetail,
  onOpenQueueSheet,
}: InstantRandomViewProps) {
  const [selectedShows, setSelectedShows] = useState<ShowId[]>(() => {
    if (activeShow !== 'all') return [activeShow];
    if (activeUniverse !== 'all') return getShowIdsInUniverse(activeUniverse, shows, relationships);
    return [...ORDERED_SHOW_IDS];
  });
  const [presetId, setPresetId] = useState<string>('all');
  const [onlyOriginalFull, setOnlyOriginalFull] = useState<boolean>(false);
  const [shuffleTick, setShuffleTick] = useState<number>(0);
  const [searchIndex, setSearchIndex] = useState<SearchIndexEntry[]>(
    () => getCachedSearchIndexSync() ?? []
  );

  const bagCacheRef = useRef<Map<string, ShuffleBag<RandomPickable>>>(new Map());

  useEffect(() => {
    const cached = getCachedSearchIndexSync();
    if (cached) {
      setSearchIndex(cached);
      return;
    }
    const controller = new AbortController();
    void loadSearchIndex({ signal: controller.signal })
      .then((entries) => {
        setSearchIndex(entries);
      })
      .catch(() => {
        // Fallback smoothly to hub.random_pool when offline or in unit tests
      });
    return () => controller.abort();
  }, []);

  // Build candidate pool: full SeriesEntryUnits for loaded shows, full playable searchIndex (or hub.random_pool fallback) for unloaded shows
  const fullPool = useMemo(() => {
    const items: RandomPickable[] = [];
    const loadedShowIds = new Set<ShowId>();
    const seenUnloadedKeys = new Set<string>();

    for (const showId of selectedShows) {
      const ds = loadedShows[showId];
      if (ds) {
        loadedShowIds.add(showId);
        const units = buildSeriesEntryUnits(ds, { requireAnyPlayable: true });
        items.push(...units);
      }
    }

    if (searchIndex.length > 0) {
      // Collect special IDs covered by 'special' entries so we avoid duplicate cards for multi-ep specials
      const specialEntryIds = new Set<string>();
      for (const entry of searchIndex) {
        if (!selectedShows.includes(entry.show_id) || loadedShowIds.has(entry.show_id)) continue;
        if (!isAnyPlayableStatus(entry.availability_status)) continue;
        if (entry.kind === 'special') {
          const spId = entry.special_id ?? entry.id;
          specialEntryIds.add(`${entry.show_id}:${spId}`);
          const dedupeKey = `${entry.show_id}:sp:${spId}`;
          if (seenUnloadedKeys.has(dedupeKey)) continue;
          seenUnloadedKeys.add(dedupeKey);
          items.push({
            id: spId,
            show_id: entry.show_id,
            kind: 'special',
            title_ko: entry.title_ko,
            year_label: entry.air_date ? entry.air_date.slice(0, 4) : '',
            air_date: entry.air_date,
            primary_format: entry.cross_formats[0] ?? 'talk_special',
            era_id: '',
            cross_formats: entry.cross_formats,
            availability_status: entry.availability_status,
            entry_episode_id: entry.id,
            special_id: spId,
            thumbnail_url: entry.thumbnail_url,
            watch_video_id: entry.primary_video_id,
          });
        }
      }

      for (const entry of searchIndex) {
        if (!selectedShows.includes(entry.show_id) || loadedShowIds.has(entry.show_id)) continue;
        if (!isAnyPlayableStatus(entry.availability_status)) continue;
        if (entry.kind !== 'episode') continue;
        if (entry.special_id && specialEntryIds.has(`${entry.show_id}:${entry.special_id}`)) continue;
        const dedupeKey = `${entry.show_id}:ep:${entry.id}`;
        if (seenUnloadedKeys.has(dedupeKey)) continue;
        seenUnloadedKeys.add(dedupeKey);
        items.push({
          id: entry.id,
          show_id: entry.show_id,
          kind: 'episode',
          title_ko: entry.title_ko,
          year_label: entry.air_date ? entry.air_date.slice(0, 4) : '',
          air_date: entry.air_date,
          primary_format: entry.cross_formats[0] ?? 'talk_special',
          era_id: '',
          cross_formats: entry.cross_formats,
          availability_status: entry.availability_status,
          entry_episode_id: entry.id,
          special_id: entry.special_id,
          thumbnail_url: entry.thumbnail_url,
          watch_video_id: entry.primary_video_id,
        });
      }
    }

    // Enrich / fallback with hub.random_pool when searchIndex is empty (e.g. initial paint or unit test)
    for (const card of hub.random_pool ?? []) {
      if (!selectedShows.includes(card.show_id)) continue;
      if (loadedShowIds.has(card.show_id)) continue;
      if (!isAnyPlayableStatus(card.availability_status)) continue;
      const dedupeKey = `${card.show_id}:${card.kind === 'special' ? 'sp' : 'ep'}:${
        card.kind === 'special' ? (card.special_id ?? card.id) : (card.entry_episode_id || card.id)
      }`;
      if (seenUnloadedKeys.has(dedupeKey)) continue;
      seenUnloadedKeys.add(dedupeKey);
      items.push(card);
    }

    return items;
  }, [hub.random_pool, loadedShows, searchIndex, selectedShows]);

  const filteredPool = useMemo(() => {
    const preset = RANDOM_FORMAT_PRESETS.find((p) => p.id === presetId);
    return fullPool.filter((item) => {
      if (onlyOriginalFull && !isOriginalFullPlayable(getItemStatus(item))) {
        return false;
      }
      if (preset?.crossFormat) {
        if (!getItemCrossFormats(item).includes(preset.crossFormat)) return false;
      }
      if (preset?.singleEpisodeOnly) {
        if (isSeriesUnit(item) && item.orderedArc.length >= 2) return false;
        if (!isSeriesUnit(item) && item.kind === 'special') return false;
      }
      return true;
    });
  }, [fullPool, onlyOriginalFull, presetId]);

  const bagKey = useMemo(() => {
    const showsKey = [...selectedShows].sort().join(',');
    const loadedKey = selectedShows.filter((s) => Boolean(loadedShows[s])).sort().join(',');
    return `${showsKey}|${loadedKey}|idx:${searchIndex.length > 0 ? 1 : 0}|${presetId}|${onlyOriginalFull ? 'full' : 'any'}`;
  }, [loadedShows, onlyOriginalFull, presetId, searchIndex.length, selectedShows]);

  const recommendations = useMemo(() => {
    void shuffleTick;
    let bag = bagCacheRef.current.get(bagKey);
    if (!bag) {
      bag = createShuffleBag<RandomPickable>(filteredPool);
      bagCacheRef.current.set(bagKey, bag);
    }
    return bag.drawMany(PICKS_PER_SHUFFLE);
  }, [bagKey, filteredPool, shuffleTick]);

  const handleToggleAllShows = () => {
    setSelectedShows([...ORDERED_SHOW_IDS]);
    setShuffleTick((t) => t + 1);
  };

  const handleSelectUniversePreset = (universeId: UniverseId) => {
    const ids = getShowIdsInUniverse(universeId, shows, relationships);
    setSelectedShows(ids);
    setShuffleTick((t) => t + 1);
  };

  const handleToggleSingleShow = (showId: ShowId) => {
    setSelectedShows((prev) => {
      if (prev.includes(showId)) {
        if (prev.length === 1) return prev;
        return prev.filter((id) => id !== showId);
      }
      return [...prev, showId];
    });
    setShuffleTick((t) => t + 1);
  };

  const isAllSelected = selectedShows.length === ORDERED_SHOW_IDS.length;
  const activePreset = RANDOM_FORMAT_PRESETS.find((p) => p.id === presetId);
  const drawnCount = Math.min(PICKS_PER_SHUFFLE, recommendations.length);

  return (
    <section
      data-testid="instant-random-view"
      className="px-4 sm:px-8 lg:px-12 pt-5 sm:pt-7 pb-12 max-w-[1600px] mx-auto space-y-5"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-[rgba(245,242,235,0.12)]">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-[0.14em] uppercase text-[#E50914]">
            <Dices className="w-3.5 h-3.5" />
            <span>크로스쇼 1클릭 셔플</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-[#F5F2EB] tracking-tight">
            지금 바로 1클릭 랜덤
          </h1>
          <p className="text-[13px] text-[#B3B3B3]">
            4개 유니버스 프리셋이나 12대 예능 중 원하는 조합만 골라 섞어보세요. 프로그램과 연작이 한쪽에 쏠리지 않게 중복 없이 뽑아 1화부터 연결합니다.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => {
              setOnlyOriginalFull((v) => !v);
              setShuffleTick((t) => t + 1);
            }}
            data-testid="random-only-full-toggle"
            aria-pressed={onlyOriginalFull}
            className={`min-h-[44px] px-4 rounded-[4px] text-[13px] font-semibold transition-colors cursor-pointer ${
              onlyOriginalFull
                ? 'bg-[#F5F2EB] text-[#141414]'
                : 'bg-[#1D1D1D] text-[#D2D2D2] hover:bg-[#2A2A2A] hover:text-white'
            }`}
          >
            원본·분할 완편만
          </button>

          <button
            type="button"
            onClick={() => setShuffleTick((t) => t + 1)}
            data-testid="reshuffle-mood-btn"
            className="min-h-[44px] px-5 rounded-[4px] bg-[#E50914] hover:bg-[#F6121D] text-white text-[14px] font-extrabold inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Shuffle className="w-4 h-4" />
            <span>다시 섞기</span>
          </button>
        </div>
      </div>

      {/* 4 Universe quick-select presets + 12-show multi-select pills */}
      <div className="space-y-3">
        <div
          role="group"
          aria-label="유니버스 빠른 조합"
          className="flex flex-wrap items-center gap-1.5"
        >
          <button
            type="button"
            onClick={handleToggleAllShows}
            data-testid="random-show-toggle-all"
            aria-pressed={isAllSelected}
            className={`min-h-[34px] px-3.5 rounded-full text-[12px] font-extrabold transition-colors cursor-pointer ${
              isAllSelected
                ? 'bg-[#E50914] text-white'
                : 'bg-[#1B1B1B] text-[#D2D2D2] hover:bg-[#282828] hover:text-white'
            }`}
          >
            전체 12예능
          </button>

          {ORDERED_UNIVERSE_IDS.map((uId) => {
            const meta = resolveUniverseMeta(uId, relationships);
            const uShows = getShowIdsInUniverse(uId, shows, relationships);
            const isExactUniverse =
              selectedShows.length === uShows.length &&
              uShows.every((s) => selectedShows.includes(s));

            return (
              <button
                key={uId}
                type="button"
                onClick={() => handleSelectUniversePreset(uId)}
                data-testid={`random-universe-preset-${uId}`}
                aria-pressed={isExactUniverse}
                style={
                  isExactUniverse
                    ? { borderColor: meta.accent_color, backgroundColor: '#252525' }
                    : undefined
                }
                className={`min-h-[34px] px-3.5 rounded-full text-[12px] font-bold inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
                  isExactUniverse
                    ? 'text-white'
                    : 'bg-[#181818] border-white/10 text-[#B3B3B3] hover:bg-[#242424] hover:text-white'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: meta.accent_color }}
                />
                <span>{UNIVERSE_PRESET_LABELS[uId]}</span>
              </button>
            );
          })}
        </div>

        <div
          role="group"
          aria-label="랜덤 대상 예능 개별 선택"
          className="flex flex-wrap items-center gap-1.5"
        >
          {ORDERED_SHOW_IDS.map((showId) => {
            const meta = shows.find((s) => s.show_id === showId);
            const fb = SHOW_FALLBACK_META[showId];
            const active = selectedShows.includes(showId);
            return (
              <button
                key={showId}
                type="button"
                onClick={() => handleToggleSingleShow(showId)}
                data-testid={`random-show-toggle-${showId}`}
                aria-pressed={active}
                className={`min-h-[32px] px-3 rounded-full text-[11.5px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer border ${
                  active
                    ? 'bg-[#232323] text-[#F5F2EB] border-white/30'
                    : 'bg-[#161616] text-[#787878] border-white/8 hover:text-[#D2D2D2]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{
                    backgroundColor: active ? (meta?.accent_color ?? fb.accentColor) : '#555555',
                  }}
                />
                <span>{meta?.short_title ?? fb.shortTitle}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div
            role="group"
            aria-label="포맷 · 분위기 프리셋"
            className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
          >
            {RANDOM_FORMAT_PRESETS.map((preset) => {
              const active = presetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setPresetId(preset.id);
                    setShuffleTick((t) => t + 1);
                  }}
                  data-testid={`mood-preset-${preset.id}`}
                  aria-pressed={active}
                  className={`min-h-[38px] px-3.5 rounded-full text-[12.5px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#F5F2EB] text-[#141414] font-bold'
                      : 'bg-[#1B1B1B] text-[#D2D2D2] hover:bg-[#282828] hover:text-white'
                  }`}
                >
                  {preset.labelKo}
                </button>
              );
            })}
          </div>

          <p className="text-[12px] text-[#B3B3B3] tabular-nums shrink-0">
            {activePreset ? `${activePreset.labelKo} · ` : ''}
            후보 <strong className="text-[#F5F2EB] font-bold">{filteredPool.length}</strong>편
            {drawnCount > 0 ? ` · ${drawnCount}편 추출` : ''}
          </p>
        </div>
      </div>

      {recommendations.length === 0 ? (
        <div className="bg-[#181818] border-y border-[rgba(245,242,235,0.10)] p-8 text-center space-y-3">
          <p className="text-[15px] font-bold text-[#F5F2EB]">
            선택한 조건에 맞는 재생 가능한 편이 없습니다.
          </p>
          <p className="text-[13px] text-[#8E8E8E]">
            전체 랜덤으로 돌리거나 원본 완편만 필터를 꺼서 공식 합본·요약 회차를 확인해 보세요.
          </p>
          <div className="flex items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => {
                setPresetId('all');
                setShuffleTick((t) => t + 1);
              }}
              className="min-h-[40px] px-4 rounded-[4px] bg-[#F5F2EB] text-[#141414] text-[13px] font-bold cursor-pointer"
            >
              전체 랜덤 보기
            </button>
            {onlyOriginalFull && (
              <button
                type="button"
                onClick={() => {
                  setOnlyOriginalFull(false);
                  setShuffleTick((t) => t + 1);
                }}
                className="min-h-[40px] px-4 rounded-[4px] bg-[#2A2A2A] text-white text-[13px] font-semibold cursor-pointer"
              >
                합본·요약 포함
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {recommendations.map((item, idx) => {
            const showId = getItemShowId(item);
            const showShort = resolveShowShortTitle(showId, shows);
            const ds = loadedShows[showId];
            const crossFormats = getItemCrossFormats(item);
            const primaryCross = crossFormats[0];
            const crossMeta = primaryCross ? CROSS_FORMAT_META[primaryCross] : undefined;

            let titleKo: string;
            let summaryKo: string;
            let yearLabel: string;
            let entryEpisodeId: string;
            let specialId: string | null | undefined;
            let isMultiEpisodeSpecial = false;
            let episodeCount = 1;
            let castMembers: string[] = [];
            let thumbnailUrl: string | null | undefined;
            let hqThumbnailUrl: string | null | undefined;
            let plan: YouTubeLinkPlan | null = null;
            let directPlayUrl: string | null = null;

            if (isSeriesUnit(item)) {
              titleKo = item.title_ko;
              summaryKo = item.summary_ko || `${item.entryEpisode.air_date} 방영`;
              yearLabel = item.yearLabel;
              entryEpisodeId = item.entryEpisode.episode_id;
              specialId = item.special?.special_id ?? item.entryEpisode.special_id;
              isMultiEpisodeSpecial = item.kind === 'special' && item.orderedArc.length >= 2;
              episodeCount = item.orderedArc.length;
              castMembers = item.castMembers;
              const epThumb = getEpisodeThumbnailUrls(item.entryEpisode);
              const fallback =
                !epThumb.thumbnailUrl && item.special
                  ? getSpecialPreviewThumbnails(item.special, item.orderedArc)[0]
                  : undefined;
              thumbnailUrl =
                epThumb.thumbnailUrl ?? item.special?.thumbnail_url ?? fallback?.thumbnailUrl;
              hqThumbnailUrl = epThumb.hqThumbnailUrl ?? fallback?.hqThumbnailUrl;
              plan = buildUnitLinkPlan(item, urlMode, ds);
              directPlayUrl = plan.primaryUrl;
            } else {
              const card: HubRandomCard = item;
              const showMeta = shows.find((s) => s.show_id === showId);
              titleKo = card.title_ko;
              summaryKo = `${showShort} · ${card.air_date || card.year_label} 방영`;
              yearLabel = card.year_label;
              entryEpisodeId = card.entry_episode_id;
              specialId = card.special_id;
              isMultiEpisodeSpecial = card.kind === 'special';
              castMembers = showMeta?.signature_cast ?? [];
              thumbnailUrl = card.thumbnail_url;
              directPlayUrl = card.watch_video_id
                ? buildPartWatchUrl(card.watch_video_id, urlMode)
                : null;
            }

            const isMultiBatch = Boolean(plan && plan.isAvailable && plan.batches.length > 1);
            const detailTarget: DetailTarget = {
              showId,
              episodeId: entryEpisodeId,
              previewTitle: titleKo,
              specialId,
            };

            return (
              <article
                key={`${shuffleTick}-${showId}-${item.id}`}
                data-testid={`random-rec-card-${idx + 1}`}
                style={{ animationDelay: `${idx * 45}ms` }}
                className="nf-card-enter group bg-[#181818] border-b border-[rgba(245,242,235,0.10)] rounded-[4px] overflow-hidden flex flex-col transition-colors duration-200 hover:bg-[#202020]"
              >
                <button
                  type="button"
                  onClick={() => onOpenDetail(detailTarget)}
                  className="relative w-full text-left overflow-hidden cursor-pointer focus:outline-none"
                  aria-label={`${titleKo} 상세 정보 보기`}
                >
                  <ThumbnailImage
                    thumbnailUrl={thumbnailUrl}
                    hqThumbnailUrl={hqThumbnailUrl}
                    alt={titleKo}
                    badge={isMultiEpisodeSpecial ? `${episodeCount}화` : showShort}
                    placeholderTitle={titleKo}
                    placeholderSubtitle={yearLabel}
                    showId={showId}
                    crossFormatId={primaryCross}
                  />
                  <div className="pointer-events-none absolute top-2 left-2 flex items-center gap-1.5">
                    <ShowBadgePill showId={showId} label={showShort} size="sm" onMedia />
                    {isMultiEpisodeSpecial && (
                      <span className="px-1.5 py-0.5 rounded-[2px] bg-black/75 text-[10px] font-bold text-[#F5F2EB] tabular-nums">
                        {isSeriesUnit(item) ? `${episodeCount}부작` : '특집 1화부터'}
                      </span>
                    )}
                  </div>
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[#181818] to-transparent"
                  />
                </button>

                <div className="p-4 pt-2.5 flex-1 flex flex-col justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-[12px] text-[#B3B3B3] tabular-nums min-w-0 flex-wrap">
                        <span className="font-bold text-[#F5F2EB]">{yearLabel}</span>
                        {crossMeta && (
                          <CrossFormatBadge
                            crossFormatId={primaryCross}
                            label={crossMeta.shortKo}
                            size="sm"
                          />
                        )}
                      </div>
                      <AvailabilityBadge status={getItemStatus(item)} />
                    </div>

                    <h2 className="text-[16px] font-extrabold text-[#F5F2EB] leading-snug line-clamp-1 break-keep">
                      {titleKo}
                    </h2>

                    <p className="text-[13px] text-[#B3B3B3] line-clamp-2 leading-relaxed break-keep">
                      {summaryKo}
                    </p>

                    {castMembers.length > 0 && (
                      <p
                        data-testid={`random-rec-cast-${idx + 1}`}
                        className="text-[12px] text-[#808080] leading-snug break-keep"
                      >
                        {castMembers.join(' · ')}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-[rgba(245,242,235,0.08)]">
                    {isMultiBatch && plan ? (
                      <button
                        type="button"
                        onClick={() => onOpenQueueSheet(plan, titleKo)}
                        data-testid={`random-rec-launch-${idx + 1}`}
                        className="flex-1 min-w-0 min-h-[40px] px-3 rounded-[4px] bg-white hover:bg-white/90 text-[#141414] text-[13px] font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Play className="w-4 h-4 fill-current shrink-0" />
                        <span className="truncate">바로 재생 ({plan.batches.length}묶음)</span>
                      </button>
                    ) : directPlayUrl ? (
                      <a
                        href={directPlayUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-testid={`random-rec-launch-${idx + 1}`}
                        className="flex-1 min-w-0 min-h-[40px] px-3 rounded-[4px] bg-white hover:bg-white/90 text-[#141414] text-[13px] font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Play className="w-4 h-4 fill-current shrink-0" />
                        <span className="truncate">
                          {isMultiEpisodeSpecial ? '1화부터 재생' : '바로 재생'}
                        </span>
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpenDetail(detailTarget)}
                        data-testid={`random-rec-launch-${idx + 1}`}
                        className="flex-1 min-w-0 min-h-[40px] px-3 rounded-[4px] bg-[#262626] hover:bg-[#343434] text-[#F5F2EB] text-[12px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Tv className="w-4 h-4 shrink-0" />
                        <span>상세에서 확인</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onOpenDetail(detailTarget)}
                      data-testid={`random-rec-detail-${idx + 1}`}
                      className="min-h-[40px] px-3.5 rounded-[4px] bg-[#262626] hover:bg-[#343434] text-[#F5F2EB] text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors cursor-pointer"
                    >
                      <Info className="w-4 h-4" />
                      <span>상세 보기</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default InstantRandomView;
