import { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, ChevronLeft, ChevronRight, Info, Play, Tv } from 'lucide-react';
import type {
  ActiveShowFilter,
  ActiveUniverseFilter,
  CrossFormatId,
  HubIndex,
  RelationshipCatalog,
  ShowDataset,
  ShowMeta,
  YouTubeLinkPlan,
  YouTubeUrlMode,
} from '../../types/archive';
import {
  ALL_CROSS_FORMAT_IDS,
  ALL_SHOW_IDS,
  buildUnifiedExplorerData,
  isAtlasPlayableStatus,
  type ExplorerYAxisMetric,
  type UnifiedExplorerDatum,
} from '../../lib/atlasVizData';
import { getEpisodesForSpecial, getPlaylistById } from '../../lib/unifiedDataLoader';
import {
  AvailabilityBadge,
  CROSS_FORMAT_META,
  SHOW_FALLBACK_META,
  SHOW_UNIVERSE_BY_ID,
  UNIVERSE_META,
  getShowIdsInUniverse,
  resolveShowShortTitle,
} from '../../lib/formatters';
import { buildOrderedSpecialArc } from '../../lib/seriesEntry';
import { buildEpisodeLinkPlan, buildHubUnitPlan, buildSpecialLinkPlan } from '../../lib/youtubeLinker';
import { CrossFormatBadge, ShowBadgePill } from '../BrandAssets';
import { ThumbnailImage, getEpisodeThumbnailUrls } from '../ThumbnailImage';
import type { DetailTarget } from '../DetailModal';

export interface MultidimExplorerVizProps {
  hub: HubIndex;
  shows: ShowMeta[];
  loadedShow: ShowDataset | null;
  activeUniverse?: ActiveUniverseFilter;
  relationships?: RelationshipCatalog | null;
  urlMode: YouTubeUrlMode;
  onOpenDetail: (target: DetailTarget) => void;
  onOpenQueueSheet: (plan: YouTubeLinkPlan, title: string) => void;
}

type ExplorerDatasetMode = 'specials' | 'episodes';
type ExplorerColorMode = 'format' | 'show' | 'universe';

const SVG_W = 880;
const SVG_H = 386;
const PAD_L = 58;
const PAD_R = 24;
const PAD_T = 26;
const PAD_B = 42;
const PLOT_W = SVG_W - PAD_L - PAD_R;
const PLOT_H = SVG_H - PAD_T - PAD_B;

const YEAR_TICKS = [2005, 2008, 2011, 2014, 2017, 2020, 2023, 2026] as const;

function formatAxisMetricValue(datum: UnifiedExplorerDatum, metric: ExplorerYAxisMetric): number {
  if (metric === 'duration_min') return datum.durationMin;
  if (metric === 'episode_count') {
    return datum.kind === 'episode' ? Math.max(1, datum.partsCount) : datum.episodeCount;
  }
  return datum.intensityScore;
}

export function MultidimExplorerViz({
  hub,
  shows,
  loadedShow,
  activeUniverse = 'all',
  relationships = null,
  urlMode,
  onOpenDetail,
  onOpenQueueSheet,
}: MultidimExplorerVizProps) {
  const specialsData = useMemo(
    () => buildUnifiedExplorerData(hub, loadedShow, 'specials', activeUniverse, shows, relationships),
    [activeUniverse, hub, loadedShow, relationships, shows]
  );
  const episodesData = useMemo(
    () => buildUnifiedExplorerData(hub, loadedShow, 'episodes', activeUniverse, shows, relationships),
    [activeUniverse, hub, loadedShow, relationships, shows]
  );

  const [mode, setMode] = useState<ExplorerDatasetMode>('specials');
  const [yMetric, setYMetric] = useState<ExplorerYAxisMetric>('duration_min');
  const [colorBy, setColorBy] = useState<ExplorerColorMode>('format');
  const [showFilter, setShowFilter] = useState<ActiveShowFilter>('all');
  const [formatFilter, setFormatFilter] = useState<CrossFormatId | 'all'>('all');
  const [selectedId, setSelectedId] = useState<string>(() => specialsData[0]?.id ?? '');

  useEffect(() => {
    setShowFilter('all');
    setFormatFilter('all');
  }, [activeUniverse, loadedShow?.show_id]);

  const rawItems = mode === 'specials' ? specialsData : episodesData;

  const filteredItems = useMemo(() => {
    return rawItems.filter((d) => {
      if (!loadedShow && showFilter !== 'all' && d.showId !== showFilter) return false;
      if (formatFilter !== 'all' && d.crossFormat !== formatFilter) return false;
      return true;
    });
  }, [formatFilter, loadedShow, rawItems, showFilter]);

  useEffect(() => {
    if (filteredItems.some((d) => d.id === selectedId)) return;
    const preferred =
      filteredItems.find((d) => isAtlasPlayableStatus(d.availabilityStatus)) ?? filteredItems[0];
    if (preferred) {
      setSelectedId(preferred.id);
    }
  }, [filteredItems, selectedId]);

  const activeDatum = useMemo(() => {
    return (
      filteredItems.find((d) => d.id === selectedId) ??
      rawItems.find((d) => d.id === selectedId) ??
      filteredItems[0]
    );
  }, [filteredItems, rawItems, selectedId]);

  const yScale = useMemo(() => {
    const vals = rawItems.map((d) => formatAxisMetricValue(d, yMetric));
    const maxVal = Math.max(10, ...vals);

    if (yMetric === 'intensity_score') {
      const ticks = [20, 40, 60, 80, 100];
      return {
        toY: (v: number) => PAD_T + PLOT_H - ((Math.max(0, Math.min(100, v)) - 10) / 90) * PLOT_H,
        ticks: ticks.map((t) => ({ value: t, label: `${t}점` })),
      };
    }

    if (yMetric === 'episode_count') {
      const maxSqrt = Math.sqrt(maxVal);
      const minSqrt = 1;
      const span = Math.max(0.5, maxSqrt - minSqrt);
      const candidateTicks = [1, 2, 3, 4, 6, 8].filter((t) => t <= maxVal + 1);
      if (candidateTicks.length === 0) candidateTicks.push(1);
      return {
        toY: (v: number) => {
          const s = Math.sqrt(Math.max(1, v));
          const norm = Math.max(0, Math.min(1, (s - minSqrt) / span));
          return PAD_T + PLOT_H - norm * PLOT_H;
        },
        ticks: candidateTicks.map((t) => ({
          value: t,
          label: mode === 'episodes' ? `${t}파트` : `${t}화`,
        })),
      };
    }

    const niceMax =
      mode === 'episodes'
        ? Math.max(120, Math.ceil(maxVal / 20) * 20)
        : Math.max(360, Math.ceil(maxVal / 60) * 60);
    const maxSqrt = Math.sqrt(niceMax);
    const baseTicks =
      mode === 'episodes' ? [15, 30, 60, 90, 120] : [45, 90, 150, 240, 360];
    const ticks = baseTicks.filter((t) => t <= niceMax);
    if (niceMax > 400) {
      ticks.push(niceMax);
    }
    return {
      toY: (v: number) => {
        const clamped = Math.max(0, Math.min(niceMax, v));
        const norm = Math.sqrt(clamped) / Math.max(1, maxSqrt);
        return PAD_T + PLOT_H - norm * PLOT_H;
      },
      ticks: ticks.map((t) => ({ value: t, label: `${t}분` })),
    };
  }, [mode, rawItems, yMetric]);

  const maxSizeSeed = useMemo(() => {
    return Math.max(
      1,
      ...rawItems.map((d) =>
        mode === 'specials'
          ? Math.max(1, d.partsCount || d.durationMin / 20)
          : Math.max(1, d.durationMin)
      )
    );
  }, [mode, rawItems]);

  const plottedBubbles = useMemo(() => {
    return filteredItems.map((d) => {
      const clampedXPct = Math.max(1.2, Math.min(98.8, d.xPct + d.jitterX));
      const x = PAD_L + (clampedXPct / 100) * PLOT_W;
      const baseY = yScale.toY(formatAxisMetricValue(d, yMetric));
      const y = Math.max(PAD_T + 8, Math.min(PAD_T + PLOT_H - 8, baseY + d.jitterY * 3.8));
      const sizeVal =
        mode === 'specials'
          ? Math.max(1, d.partsCount || d.durationMin / 20)
          : Math.max(1, d.durationMin);
      const minR = mode === 'specials' ? 4.8 : 3.4;
      const maxR = mode === 'specials' ? 15.5 : 8.8;
      const r = minR + Math.sqrt(sizeVal / maxSizeSeed) * (maxR - minR);
      return { datum: d, x, y, r: Math.round(r * 10) / 10 };
    });
  }, [filteredItems, maxSizeSeed, mode, yMetric, yScale]);

  const activeEpisode = useMemo(() => {
    if (!activeDatum || !loadedShow || loadedShow.show_id !== activeDatum.showId) return undefined;
    return loadedShow.episodes.find((ep) => ep.episode_id === activeDatum.entryEpisodeId);
  }, [activeDatum, loadedShow]);

  const activeSpecial = useMemo(() => {
    if (!activeDatum?.specialId || !loadedShow || loadedShow.show_id !== activeDatum.showId) {
      return undefined;
    }
    return loadedShow.specials.find((sp) => sp.special_id === activeDatum.specialId);
  }, [activeDatum?.showId, activeDatum?.specialId, loadedShow]);

  const activeOrderedArc = useMemo(() => {
    if (!activeSpecial || !loadedShow) return [];
    const spEps = getEpisodesForSpecial(activeSpecial.special_id, loadedShow);
    return buildOrderedSpecialArc(activeSpecial, spEps, loadedShow);
  }, [activeSpecial, loadedShow]);

  const isMultiSpecialPlay = Boolean(
    activeDatum?.kind === 'special' && activeSpecial && activeOrderedArc.length >= 2
  );

  const activeHubUnit = useMemo(() => {
    if (!activeDatum || loadedShow) return null;
    const pool = [
      ...(hub.top10_units ?? []),
      ...(hub.hero_candidates ?? []),
      ...(hub.themed_rails ?? []).flatMap((r) => r.items),
      ...(hub.atlas_overview?.contact_sheet ?? []),
    ];
    return (
      pool.find((u) => u.show_id === activeDatum.showId && u.id === activeDatum.id) ??
      pool.find(
        (u) =>
          u.show_id === activeDatum.showId &&
          u.entry_episode_id === activeDatum.entryEpisodeId
      ) ??
      null
    );
  }, [activeDatum, hub, loadedShow]);

  const activeRandomCard = useMemo(() => {
    if (!activeDatum || loadedShow) return null;
    return (
      (hub.random_pool ?? []).find(
        (r) =>
          r.show_id === activeDatum.showId &&
          (r.id === activeDatum.id || r.entry_episode_id === activeDatum.entryEpisodeId)
      ) ?? null
    );
  }, [activeDatum, hub.random_pool, loadedShow]);

  const activePlayPlan = useMemo(() => {
    if (loadedShow && isMultiSpecialPlay && activeSpecial) {
      const isReverseOrder = Boolean(
        activeSpecial.playlist_id &&
          getPlaylistById(activeSpecial.playlist_id, loadedShow)?.is_reverse_order
      );
      return buildSpecialLinkPlan(activeSpecial, activeOrderedArc, { urlMode, isReverseOrder });
    }
    if (activeEpisode) {
      return buildEpisodeLinkPlan(activeEpisode, { urlMode });
    }
    if (!loadedShow && activeDatum) {
      return (
        buildHubUnitPlan({
          titleKo: activeDatum.titleKo,
          videoIds: activeHubUnit?.video_ids,
          playlistId: activeHubUnit?.playlist_id,
          watchVideoId: activeRandomCard?.watch_video_id,
          availabilityStatus:
            activeHubUnit?.availability_status ??
            activeRandomCard?.availability_status ??
            activeDatum.availabilityStatus,
          urlMode,
        }) ?? null
      );
    }
    return null;
  }, [
    activeDatum,
    activeEpisode,
    activeHubUnit,
    activeOrderedArc,
    activeRandomCard,
    activeSpecial,
    isMultiSpecialPlay,
    loadedShow,
    urlMode,
  ]);

  const activeThumb = useMemo(() => {
    if (activeEpisode) return getEpisodeThumbnailUrls(activeEpisode);
    if (!activeDatum) return null;
    if (activeHubUnit) {
      return {
        thumbnailUrl: activeHubUnit.thumbnail_url ?? null,
        hqThumbnailUrl: activeHubUnit.hq_thumbnail_url ?? null,
      };
    }
    if (activeRandomCard?.thumbnail_url) {
      return {
        thumbnailUrl: activeRandomCard.thumbnail_url,
        hqThumbnailUrl: null,
      };
    }
    return null;
  }, [activeDatum, activeEpisode, activeHubUnit, activeRandomCard]);

  const sameYearAll = useMemo(() => {
    if (!activeDatum) return [];
    return filteredItems.filter((d) => d.year === activeDatum.year);
  }, [activeDatum, filteredItems]);

  const sameYearActiveIdx = useMemo(() => {
    if (!activeDatum) return -1;
    return sameYearAll.findIndex((d) => d.id === activeDatum.id);
  }, [activeDatum, sameYearAll]);

  const prevSameYearPeer =
    sameYearActiveIdx > 0 ? sameYearAll[sameYearActiveIdx - 1] : undefined;
  const nextSameYearPeer =
    sameYearActiveIdx >= 0 && sameYearActiveIdx < sameYearAll.length - 1
      ? sameYearAll[sameYearActiveIdx + 1]
      : undefined;

  const sameYearPeers = useMemo(() => {
    if (!activeDatum) return [];
    return sameYearAll.filter((d) => d.id !== activeDatum.id).slice(0, 5);
  }, [activeDatum, sameYearAll]);

  const activePlottedBubble = useMemo(() => {
    if (!activeDatum) return undefined;
    return plottedBubbles.find((b) => b.datum.id === activeDatum.id);
  }, [activeDatum, plottedBubbles]);

  const yAxisLabel =
    yMetric === 'duration_min'
      ? '실제 분량(분 · 제곱근 척도)'
      : yMetric === 'episode_count'
        ? mode === 'episodes'
          ? '공식 파트 수(제곱근 척도)'
          : '연작 화수(제곱근 척도)'
        : '몰입 강도 지수';

  const activeMetricTag = activeDatum
    ? yMetric === 'duration_min'
      ? `${Math.round(activeDatum.durationMin)}분`
      : yMetric === 'episode_count'
        ? activeDatum.kind === 'episode'
          ? `${Math.max(1, activeDatum.partsCount)}파트`
          : `${activeDatum.episodeCount}화`
        : `${activeDatum.intensityScore}점`
    : '';

  const visibleShowIds = useMemo(() => {
    if (activeUniverse !== 'all') {
      return getShowIdsInUniverse(activeUniverse, shows, relationships);
    }
    return [...ALL_SHOW_IDS];
  }, [activeUniverse, relationships, shows]);

  return (
    <div data-testid="atlas-4d-explorer" className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5 max-w-[740px]">
          <p className="text-[11px] font-bold tracking-[0.14em] uppercase text-[#808080] tabular-nums">
            04 · ARCHIVE DISTRIBUTION · {filteredItems.length}
            {mode === 'specials' ? '편' : '화'}
          </p>
          <h3 className="text-[18px] sm:text-[22px] font-black text-[#F5F2EB] tracking-tight leading-snug break-keep">
            {loadedShow
              ? `${resolveShowShortTitle(loadedShow.show_id, shows)} 4차원 탐색기`
              : '04 4차원 크로스쇼 탐색기'}
          </h3>
          <p className="text-[13px] text-[#B3B3B3] leading-relaxed break-keep">
            원의 가로 위치는 방영 연도(2005–2026), 세로 위치는 분량·화수·몰입 강도, 크기와 색상은 파트 수와 포맷을, 테두리는 공식 재생 상태를 뜻합니다.
          </p>
        </div>

        <div
          role="group"
          aria-label="탐색 단위 전환"
          className="inline-flex items-center self-start lg:self-auto border border-[rgba(245,242,235,0.16)] rounded-[3px] p-0.5 shrink-0"
        >
          <button
            type="button"
            aria-pressed={mode === 'specials'}
            onClick={() => setMode('specials')}
            className={`px-3 py-1.5 rounded-[2px] text-[12px] font-bold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
              mode === 'specials'
                ? 'bg-[#F5F2EB] text-[#141414]'
                : 'text-[#B3B3B3] hover:text-[#F5F2EB]'
            }`}
          >
            특집·대표작 {specialsData.length}편
          </button>
          <button
            type="button"
            aria-pressed={mode === 'episodes'}
            onClick={() => setMode('episodes')}
            className={`px-3 py-1.5 rounded-[2px] text-[12px] font-bold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
              mode === 'episodes'
                ? 'bg-[#F5F2EB] text-[#141414]'
                : 'text-[#B3B3B3] hover:text-[#F5F2EB]'
            }`}
          >
            전체 유닛 {episodesData.length}건
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[11.5px] font-bold text-[#808080] mr-0.5 whitespace-nowrap">세로축:</span>
            {(
              [
                { id: 'duration_min', label: '실제 분량(분)' },
                {
                  id: 'episode_count',
                  label: mode === 'episodes' ? '공식 파트 수' : '연작 화수',
                },
                { id: 'intensity_score', label: '몰입 강도' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={yMetric === opt.id}
                onClick={() => setYMetric(opt.id)}
                className={`px-2.5 py-1 rounded-[3px] text-[11.5px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  yMetric === opt.id
                    ? 'bg-[#E50914] text-white'
                    : 'border border-[rgba(245,242,235,0.12)] text-[#B3B3B3] hover:text-[#F5F2EB]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {!loadedShow && (
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-[11.5px] font-bold text-[#808080] mr-0.5 whitespace-nowrap">색상:</span>
              {(
                [
                  { id: 'format', label: '포맷' },
                  { id: 'show', label: '프로그램' },
                  { id: 'universe', label: '유니버스' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={colorBy === opt.id}
                  onClick={() => setColorBy(opt.id)}
                  className={`px-2.5 py-1 rounded-[3px] text-[11.5px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    colorBy === opt.id
                      ? 'bg-[#F5F2EB] text-[#141414]'
                      : 'border border-[rgba(245,242,235,0.12)] text-[#B3B3B3] hover:text-[#F5F2EB]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {!loadedShow && (
          <div className="flex items-center sm:flex-wrap gap-1.5 overflow-x-auto sm:overflow-visible no-scrollbar pb-0.5">
            <button
                type="button"
                aria-pressed={showFilter === 'all'}
                onClick={() => setShowFilter('all')}
                className={`shrink-0 px-2.5 py-1 rounded-[3px] text-[11.5px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  showFilter === 'all'
                    ? 'bg-[#F5F2EB] text-[#141414]'
                    : 'border border-[rgba(245,242,235,0.10)] text-[#B3B3B3] hover:text-[#F5F2EB]'
                }`}
              >
                {activeUniverse !== 'all' ? '유니버스 전체' : '전체 12예능'}
              </button>
              {visibleShowIds.map((id) => {
                const isSelected = showFilter === id;
                const accent = SHOW_FALLBACK_META[id].accentColor;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setShowFilter(id)}
                    className={`shrink-0 px-2.5 py-1 rounded-[3px] text-[11.5px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                      isSelected
                        ? 'bg-[#F5F2EB] text-[#141414] font-bold'
                        : 'border border-[rgba(245,242,235,0.10)] text-[#B3B3B3] hover:text-[#F5F2EB]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: accent }}
                    />
                    <span>{resolveShowShortTitle(id, shows)}</span>
                  </button>
                );
              })}
            </div>
          )}

        <div className="flex items-center sm:flex-wrap gap-1.5 overflow-x-auto sm:overflow-visible no-scrollbar pb-0.5">
          <button
            type="button"
            aria-pressed={formatFilter === 'all'}
            onClick={() => setFormatFilter('all')}
            className={`shrink-0 px-2.5 py-1 rounded-[3px] text-[11.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              formatFilter === 'all'
                ? 'bg-[#F5F2EB] text-[#141414] font-bold'
                : 'border border-[rgba(245,242,235,0.10)] text-[#B3B3B3] hover:text-[#F5F2EB]'
            }`}
          >
            전체 포맷
          </button>
          {ALL_CROSS_FORMAT_IDS.map((cfId) => {
            const meta = CROSS_FORMAT_META[cfId];
            const isSelected = formatFilter === cfId;
            return (
              <button
                key={cfId}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setFormatFilter(cfId)}
                className={`shrink-0 px-2.5 py-1 rounded-[3px] text-[11.5px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  isSelected
                    ? 'bg-[#F5F2EB] text-[#141414] font-bold'
                    : 'border border-[rgba(245,242,235,0.10)] text-[#B3B3B3] hover:text-[#F5F2EB]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: meta.color }}
                />
                <span>{meta.shortKo}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#808080] tabular-nums">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>
            <strong className="text-[#B3B3B3]">가로축:</strong> 방영 연도 (2005–2026)
          </span>
          <span>·</span>
          <span>
            <strong className="text-[#B3B3B3]">세로축:</strong> {yAxisLabel}
          </span>
          <span>·</span>
          <span>
            <strong className="text-[#B3B3B3]">원 크기:</strong>{' '}
            {mode === 'specials' ? '공식 파트 수' : '러닝타임'}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full border-[1.5px] border-[#F5F2EB]" />
            <span>실선: 공식 영상 재생 가능</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full border border-dashed border-[#808080]" />
            <span>점선: 미등록</span>
          </span>
        </div>
      </div>

      <div className="border-t border-b border-[rgba(245,242,235,0.10)] py-2.5">
        <svg
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          role="img"
          aria-label="4차원 아카이브 버블 차트"
          className="w-full h-auto select-none block"
        >
          {(() => {
            const tagCenterY = activePlottedBubble
              ? Math.max(PAD_T + 8, Math.min(PAD_T + PLOT_H - 8, activePlottedBubble.y))
              : null;
            const tagCenterX = activePlottedBubble
              ? Math.max(PAD_L + 32, Math.min(SVG_W - PAD_R - 32, activePlottedBubble.x))
              : null;

            return (
              <>
                {yScale.ticks.map((tick) => {
                  const y = yScale.toY(tick.value);
                  const overlapsYTag = tagCenterY !== null && Math.abs(y - tagCenterY) < 15;
                  return (
                    <g key={`y-${tick.value}`}>
                      <line
                        x1={PAD_L}
                        y1={y}
                        x2={SVG_W - PAD_R}
                        y2={y}
                        stroke="rgba(245,242,235,0.08)"
                        strokeWidth={1}
                      />
                      <text
                        x={PAD_L - 8}
                        y={y + 3.5}
                        textAnchor="end"
                        fill="#808080"
                        fontSize={10}
                        opacity={overlapsYTag ? 0 : 1}
                        className="tabular-nums"
                      >
                        {tick.label}
                      </text>
                    </g>
                  );
                })}

                {YEAR_TICKS.map((yr) => {
                  const pct = ((yr - 2005) / 22) * 100;
                  const x = PAD_L + (pct / 100) * PLOT_W;
                  const overlapsXTag = tagCenterX !== null && Math.abs(x - tagCenterX) < 46;
                  return (
                    <g key={`x-${yr}`}>
                      <line
                        x1={x}
                        y1={PAD_T}
                        x2={x}
                        y2={PAD_T + PLOT_H}
                        stroke="rgba(245,242,235,0.06)"
                        strokeWidth={1}
                      />
                      <text
                        x={x}
                        y={SVG_H - 12}
                        textAnchor="middle"
                        fill="#B3B3B3"
                        fontSize={10.5}
                        fontWeight={600}
                        opacity={overlapsXTag ? 0 : 1}
                        className="tabular-nums"
                      >
                        {yr}
                      </text>
                    </g>
                  );
                })}
              </>
            );
          })()}

          <line
            x1={PAD_L}
            y1={PAD_T + PLOT_H}
            x2={SVG_W - PAD_R}
            y2={PAD_T + PLOT_H}
            stroke="rgba(245,242,235,0.18)"
            strokeWidth={1}
          />

          {activePlottedBubble && activeDatum && (
            <g className="pointer-events-none">
              <line
                x1={PAD_L}
                y1={activePlottedBubble.y}
                x2={activePlottedBubble.x}
                y2={activePlottedBubble.y}
                stroke="#F5F2EB"
                strokeOpacity={0.55}
                strokeWidth={1}
                strokeDasharray="3 2"
              />
              <line
                x1={activePlottedBubble.x}
                y1={activePlottedBubble.y}
                x2={activePlottedBubble.x}
                y2={PAD_T + PLOT_H}
                stroke="#F5F2EB"
                strokeOpacity={0.55}
                strokeWidth={1}
                strokeDasharray="3 2"
              />
              <rect
                x={2}
                y={Math.max(PAD_T, Math.min(PAD_T + PLOT_H - 16, activePlottedBubble.y - 8))}
                width={PAD_L - 6}
                height={16}
                rx={2}
                fill="#F5F2EB"
              />
              <text
                x={(PAD_L - 4) / 2}
                y={Math.max(PAD_T + 11, Math.min(PAD_T + PLOT_H - 5, activePlottedBubble.y + 3))}
                textAnchor="middle"
                fill="#141414"
                fontSize={9}
                fontWeight={800}
                className="tabular-nums"
              >
                {activeMetricTag}
              </text>
              <rect
                x={Math.max(PAD_L, Math.min(SVG_W - PAD_R - 64, activePlottedBubble.x - 32))}
                y={PAD_T + PLOT_H + 4}
                width={64}
                height={16}
                rx={2}
                fill="#F5F2EB"
              />
              <text
                x={Math.max(PAD_L + 32, Math.min(SVG_W - PAD_R - 32, activePlottedBubble.x))}
                y={PAD_T + PLOT_H + 15}
                textAnchor="middle"
                fill="#141414"
                fontSize={9}
                fontWeight={800}
                className="tabular-nums"
              >
                {activeDatum.dateStr}
              </text>
            </g>
          )}

          {plottedBubbles.map(({ datum, x, y, r }) => {
            const isSelected = activeDatum?.id === datum.id;
            const fmtMeta = CROSS_FORMAT_META[datum.crossFormat] ?? CROSS_FORMAT_META.talk_special;
            const showColor = SHOW_FALLBACK_META[datum.showId]?.accentColor ?? fmtMeta.color;
            const uniColor =
              UNIVERSE_META[SHOW_UNIVERSE_BY_ID[datum.showId]]?.accent_color ?? fmtMeta.color;
            const bubbleFill =
              colorBy === 'show'
                ? showColor
                : colorBy === 'universe'
                  ? uniColor
                  : fmtMeta.color;
            const playable = isAtlasPlayableStatus(datum.availabilityStatus);

            return (
              <circle
                key={`${datum.showId}-${datum.id}`}
                data-testid={`atlas-4d-bubble-${datum.id}`}
                cx={x}
                cy={y}
                r={isSelected ? r + 2.5 : r}
                fill={bubbleFill}
                fillOpacity={isSelected ? 0.96 : 0.42}
                stroke={isSelected ? '#FFFFFF' : playable ? '#F5F2EB' : '#808080'}
                strokeOpacity={isSelected ? 1 : 0.45}
                strokeWidth={isSelected ? 2.4 : 1}
                strokeDasharray={!isSelected && !playable ? '2.5 2' : undefined}
                role="button"
                tabIndex={0}
                aria-label={`${datum.titleKo} (${datum.dateStr}, ${Math.round(datum.durationMin)}분)`}
                onMouseEnter={() => setSelectedId(datum.id)}
                onFocus={() => setSelectedId(datum.id)}
                onClick={() => setSelectedId(datum.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedId(datum.id);
                  }
                }}
                className="cursor-pointer focus:outline-none transition-opacity"
              />
            );
          })}
        </svg>
      </div>

      {activeDatum && (
        <div className="border-b border-[rgba(245,242,235,0.10)] py-4 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0">
              <button
                type="button"
                onClick={() =>
                  onOpenDetail({
                    showId: activeDatum.showId,
                    episodeId: activeDatum.entryEpisodeId,
                    previewTitle: activeDatum.titleKo,
                    specialId: activeDatum.specialId,
                  })
                }
                aria-label={`${activeDatum.titleKo} 상세 보기`}
                className="w-full sm:w-44 shrink-0 block focus:outline-none cursor-pointer"
              >
                <ThumbnailImage
                  key={`${activeDatum.showId}-${activeDatum.id}`}
                  thumbnailUrl={activeThumb?.thumbnailUrl}
                  hqThumbnailUrl={activeThumb?.hqThumbnailUrl}
                  alt={activeDatum.titleKo}
                  badge={
                    activeDatum.kind === 'special'
                      ? `${activeDatum.episodeCount}화`
                      : resolveShowShortTitle(activeDatum.showId, shows)
                  }
                  placeholderTitle={activeDatum.titleKo}
                  placeholderSubtitle={activeDatum.dateStr}
                  showId={activeDatum.showId}
                  crossFormatId={activeDatum.crossFormat}
                />
              </button>

              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-[#B3B3B3] tabular-nums">
                  <ShowBadgePill showId={activeDatum.showId} size="sm" />
                  <CrossFormatBadge crossFormatId={activeDatum.crossFormat} size="sm" />
                  <span>{activeDatum.dateStr}</span>
                  <span className="text-[#808080]">·</span>
                  <span className="text-[#F5F2EB] font-bold">
                    {Math.round(activeDatum.durationMin)}분
                  </span>
                  <span className="text-[#808080]">·</span>
                  <span>
                    {activeDatum.kind === 'special'
                      ? `${activeDatum.episodeCount}화 · 파트 ${activeDatum.partsCount}개`
                      : `파트 ${activeDatum.partsCount}개`}
                  </span>
                  <span className="text-[#808080]">·</span>
                  <span>몰입 {activeDatum.intensityScore}점</span>
                  <AvailabilityBadge status={activeDatum.availabilityStatus} />
                </div>

                <h4 className="text-[16px] sm:text-[18px] font-black text-[#F5F2EB] leading-snug break-keep">
                  {activeDatum.titleKo}
                </h4>

                {activeSpecial?.summary_ko ? (
                  <p className="text-[12px] text-[#B3B3B3] line-clamp-2 break-keep">
                    {activeSpecial.summary_ko}
                  </p>
                ) : (
                  activeEpisode?.synopsis_ko && (
                    <p className="text-[12px] text-[#B3B3B3] line-clamp-2 break-keep">
                      {activeEpisode.synopsis_ko}
                    </p>
                  )
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  onOpenDetail({
                    showId: activeDatum.showId,
                    episodeId: activeDatum.entryEpisodeId,
                    previewTitle: activeDatum.titleKo,
                    specialId: activeDatum.specialId,
                  })
                }
                className="min-h-[36px] px-3.5 rounded-[4px] bg-[#242424] hover:bg-[#323232] text-[#F5F2EB] text-[12px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Info className="w-3.5 h-3.5" />
                <span>상세 보기</span>
              </button>

              {activePlayPlan && activePlayPlan.isAvailable && activePlayPlan.primaryUrl ? (
                activePlayPlan.batches.length > 1 ? (
                  <button
                    type="button"
                    onClick={() => onOpenQueueSheet(activePlayPlan, activeDatum.titleKo)}
                    className="min-h-[36px] px-4 rounded-[4px] bg-[#E50914] hover:bg-[#F6121D] text-white text-[12px] font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>{isMultiSpecialPlay ? '1화부터 바로 재생' : '재생'}</span>
                  </button>
                ) : (
                  <a
                    href={activePlayPlan.primaryUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[36px] px-4 rounded-[4px] bg-[#E50914] hover:bg-[#F6121D] text-white text-[12px] font-extrabold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>{isMultiSpecialPlay ? '1화부터 바로 재생' : '재생'}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                )
              ) : !loadedShow ? null : (
                <span className="min-h-[36px] px-3.5 rounded-[4px] bg-[#222222] text-[#808080] text-[12px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap">
                  <Tv className="w-3.5 h-3.5" />
                  <span>원본 미등록</span>
                </span>
              )}
            </div>
          </div>

          {sameYearAll.length > 1 && (
            <div className="pt-2.5 border-t border-[rgba(245,242,235,0.08)] flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[#808080] font-semibold mr-1 tabular-nums">
                  {activeDatum.year}년 같은 연도 ({sameYearActiveIdx + 1}/{sameYearAll.length}):
                </span>
                {sameYearPeers.map((peer) => (
                  <button
                    key={`peer-${peer.showId}-${peer.id}`}
                    type="button"
                    onClick={() => setSelectedId(peer.id)}
                    className="px-2 py-0.5 rounded-[3px] border border-[rgba(245,242,235,0.12)] hover:border-[rgba(245,242,235,0.35)] text-[#D2D2D2] hover:text-white transition-colors cursor-pointer truncate max-w-[180px]"
                  >
                    {peer.titleKo}
                  </button>
                ))}
              </div>

              <div
                role="group"
                aria-label="같은 연도 탐색"
                className="inline-flex items-center border border-[rgba(245,242,235,0.16)] rounded-[3px] shrink-0"
              >
                <button
                  type="button"
                  disabled={!prevSameYearPeer}
                  onClick={() => prevSameYearPeer && setSelectedId(prevSameYearPeer.id)}
                  className="px-2 py-1 font-bold text-[#D2D2D2] hover:text-white disabled:opacity-35 disabled:cursor-not-allowed inline-flex items-center gap-0.5 cursor-pointer whitespace-nowrap"
                >
                  <ChevronLeft className="w-3 h-3" />
                  <span>이전 같은 연도</span>
                </button>
                <span
                  aria-hidden="true"
                  className="w-px h-3.5 bg-[rgba(245,242,235,0.14)]"
                />
                <button
                  type="button"
                  disabled={!nextSameYearPeer}
                  onClick={() => nextSameYearPeer && setSelectedId(nextSameYearPeer.id)}
                  className="px-2 py-1 font-bold text-[#D2D2D2] hover:text-white disabled:opacity-35 disabled:cursor-not-allowed inline-flex items-center gap-0.5 cursor-pointer whitespace-nowrap"
                >
                  <span>다음 같은 연도</span>
                  <ChevronRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default MultidimExplorerViz;
