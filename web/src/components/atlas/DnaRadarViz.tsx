import { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Info, Play, Tv } from 'lucide-react';
import type {
  ActiveUniverseFilter,
  HubIndex,
  RelationshipCatalog,
  ShowDataset,
  ShowId,
  ShowMeta,
  YouTubeLinkPlan,
  YouTubeUrlMode,
} from '../../types/archive';
import {
  ALL_SHOW_IDS,
  buildShowArchiveAverageDna,
  buildShowComparisonRadarSeries,
  buildSingleShowRadarSeries,
  type UnifiedRadarSeries,
} from '../../lib/atlasVizData';
import { getEpisodesForSpecial, getPlaylistById } from '../../lib/unifiedDataLoader';
import {
  AvailabilityBadge,
  SHOW_FALLBACK_META,
  getShowIdsInUniverse,
  resolveShowShortTitle,
} from '../../lib/formatters';
import { buildOrderedSpecialArc } from '../../lib/seriesEntry';
import { buildEpisodeLinkPlan, buildHubUnitPlan, buildSpecialLinkPlan } from '../../lib/youtubeLinker';
import { ShowBadgePill } from '../BrandAssets';
import { ThumbnailImage, getEpisodeThumbnailUrls } from '../ThumbnailImage';
import type { DetailTarget } from '../DetailModal';

export interface DnaRadarVizProps {
  hub: HubIndex;
  shows: ShowMeta[];
  loadedShow: ShowDataset | null;
  activeUniverse?: ActiveUniverseFilter;
  relationships?: RelationshipCatalog | null;
  urlMode: YouTubeUrlMode;
  onOpenDetail: (target: DetailTarget) => void;
  onOpenQueueSheet: (plan: YouTubeLinkPlan, title: string) => void;
}

type SingleRadarMode = 'eras' | 'specials';

const RADAR_W = 560;
const RADAR_H = 406;
const CX = 280;
const CY = 203;
const MAX_R = 104;
const RINGS = [25, 50, 75, 100] as const;

function polarPoint(angleRad: number, value: number): { x: number; y: number } {
  const safeAngle = Number.isFinite(angleRad) ? angleRad : 0;
  const safeVal = Number.isFinite(value) ? value : 0;
  const r = (Math.max(0, Math.min(100, safeVal)) / 100) * MAX_R;
  return {
    x: Math.round((CX + Math.cos(safeAngle) * r) * 100) / 100,
    y: Math.round((CY + Math.sin(safeAngle) * r) * 100) / 100,
  };
}

function polarVertexLabelPoint(angleRad: number, value: number): { x: number; y: number } {
  const safeAngle = Number.isFinite(angleRad) ? angleRad : 0;
  const safeVal = Number.isFinite(value) ? value : 0;
  const r = (Math.max(0, Math.min(100, safeVal)) / 100) * MAX_R;
  const labelR = r < 18 ? r + 10 : r - 12;
  return {
    x: Math.round((CX + Math.cos(safeAngle) * labelR) * 100) / 100,
    y: Math.round((CY + Math.sin(safeAngle) * labelR) * 100) / 100,
  };
}

function getLabelPlacement(angleRad: number): {
  x: number;
  y: number;
  anchor: 'start' | 'middle' | 'end';
} {
  const safeAngle = Number.isFinite(angleRad) ? angleRad : 0;
  const r = MAX_R + 20;
  const cosA = Math.cos(safeAngle);
  const sinA = Math.sin(safeAngle);
  const baseX = Math.round((CX + cosA * r) * 100) / 100;
  const baseY = Math.round((CY + sinA * r) * 100) / 100;
  if (Math.abs(cosA) < 0.22) {
    return {
      x: baseX,
      y: sinA < 0 ? baseY - 8 : baseY + 14,
      anchor: 'middle',
    };
  }
  if (cosA > 0) {
    return { x: baseX + 8, y: baseY + 4, anchor: 'start' };
  }
  return { x: baseX - 8, y: baseY + 4, anchor: 'end' };
}

export function DnaRadarViz({
  hub,
  shows,
  loadedShow,
  activeUniverse = 'all',
  relationships = null,
  urlMode,
  onOpenDetail,
  onOpenQueueSheet,
}: DnaRadarVizProps) {
  const [selectedCrossShows, setSelectedCrossShows] = useState<ShowId[]>([
    'mudo',
    'the_genius',
    'njttw',
  ]);
  const [focusedCrossShow, setFocusedCrossShow] = useState<ShowId>('mudo');

  useEffect(() => {
    if (loadedShow) return;
    if (activeUniverse === 'all') {
      setSelectedCrossShows(['mudo', 'the_genius', 'njttw']);
      setFocusedCrossShow('mudo');
      return;
    }
    const universeShows = getShowIdsInUniverse(activeUniverse, shows, relationships);
    if (universeShows.length > 0) {
      const maxRadarOverlays = 3;
      setSelectedCrossShows(universeShows.slice(0, maxRadarOverlays));
      setFocusedCrossShow(universeShows[0]);
    }
  }, [activeUniverse, loadedShow, relationships, shows]);

  const [singleMode, setSingleMode] = useState<SingleRadarMode>('eras');
  const [selectedSingleIds, setSelectedSingleIds] = useState<string[]>([]);
  const [focusedSingleId, setFocusedSingleId] = useState<string>('');

  // Cross-show radar series (all 6 shows available for toggle, up to 3 active on the polygon)
  const allCrossSeries = useMemo(() => {
    const seen = new Set<string>();
    const list: UnifiedRadarSeries[] = [];
    for (const id of ALL_SHOW_IDS) {
      const items = buildShowComparisonRadarSeries(hub, [id], shows);
      for (const item of items) {
        if (!seen.has(item.id)) {
          seen.add(item.id);
          list.push(item);
        }
      }
    }
    return list;
  }, [hub, shows]);

  // Single-show radar series
  const singleEraSeries = useMemo(
    () => (loadedShow ? buildSingleShowRadarSeries(loadedShow, 'eras') : []),
    [loadedShow]
  );
  const singleSpecialSeries = useMemo(
    () => (loadedShow ? buildSingleShowRadarSeries(loadedShow, 'specials') : []),
    [loadedShow]
  );

  const singleAllSeries = singleMode === 'eras' ? singleEraSeries : singleSpecialSeries;

  useEffect(() => {
    if (!loadedShow) return;
    if (singleAllSeries.length > 0) {
      const defaults =
        singleAllSeries.length <= 3
          ? singleAllSeries.map((s) => s.id)
          : [
              singleAllSeries[0].id,
              singleAllSeries[Math.floor(singleAllSeries.length / 2)].id,
              singleAllSeries[singleAllSeries.length - 1].id,
            ];
      setSelectedSingleIds(defaults);
      setFocusedSingleId(defaults[0]);
    } else {
      setSelectedSingleIds([]);
      setFocusedSingleId('');
    }
  }, [loadedShow?.show_id, singleMode, singleAllSeries]);

  const allSeries: UnifiedRadarSeries[] = loadedShow ? singleAllSeries : allCrossSeries;
  const activeIds: string[] = loadedShow ? selectedSingleIds : selectedCrossShows;
  const focusedId: string = loadedShow ? focusedSingleId : focusedCrossShow;

  const activeSeriesList = useMemo(() => {
    const valid = allSeries.filter((s) => activeIds.includes(s.id));
    return valid.length > 0 ? valid : allSeries.slice(0, 1);
  }, [activeIds, allSeries]);

  const focusedSeries = useMemo(() => {
    return (
      activeSeriesList.find((s) => s.id === focusedId) ??
      allSeries.find((s) => s.id === focusedId) ??
      activeSeriesList[0]
    );
  }, [activeSeriesList, allSeries, focusedId]);

  // Average DNA reference values
  const averageByAxis = useMemo(() => {
    if (loadedShow) {
      const avg = buildShowArchiveAverageDna(loadedShow);
      return new Map<string, number>(avg.map((ax) => [ax.key, ax.value]));
    }
    const map = new Map<string, number>();
    const countMap = new Map<string, number>();
    for (const s of allCrossSeries) {
      for (const ax of s.axes) {
        map.set(ax.key, (map.get(ax.key) ?? 0) + ax.value);
        countMap.set(ax.key, (countMap.get(ax.key) ?? 0) + 1);
      }
    }
    const avgMap = new Map<string, number>();
    for (const [k, sum] of map.entries()) {
      avgMap.set(k, Math.round(sum / Math.max(1, countMap.get(k) ?? 1)));
    }
    return avgMap;
  }, [allCrossSeries, loadedShow]);

  const toggleSeries = (id: string) => {
    if (!loadedShow) {
      const showId = id as ShowId;
      const isSelected = selectedCrossShows.includes(showId);
      if (isSelected) {
        if (focusedSeries?.id === showId && selectedCrossShows.length > 1) {
          const next = selectedCrossShows.filter((s) => s !== showId);
          setSelectedCrossShows(next);
          setFocusedCrossShow(next[next.length - 1]);
        } else {
          setFocusedCrossShow(showId);
        }
        return;
      }
      if (selectedCrossShows.length >= 3) {
        const replaceTarget =
          selectedCrossShows.find((s) => s !== focusedSeries?.id) ?? selectedCrossShows[0];
        setSelectedCrossShows([
          ...selectedCrossShows.filter((s) => s !== replaceTarget),
          showId,
        ]);
      } else {
        setSelectedCrossShows([...selectedCrossShows, showId]);
      }
      setFocusedCrossShow(showId);
      return;
    }

    const isSelected = selectedSingleIds.includes(id);
    if (isSelected) {
      if (focusedSeries?.id === id && selectedSingleIds.length > 1) {
        const next = selectedSingleIds.filter((s) => s !== id);
        setSelectedSingleIds(next);
        setFocusedSingleId(next[next.length - 1]);
      } else {
        setFocusedSingleId(id);
      }
      return;
    }
    if (selectedSingleIds.length >= 3) {
      const replaceTarget =
        selectedSingleIds.find((s) => s !== focusedSeries?.id) ?? selectedSingleIds[0];
      setSelectedSingleIds([...selectedSingleIds.filter((s) => s !== replaceTarget), id]);
    } else {
      setSelectedSingleIds([...selectedSingleIds, id]);
    }
    setFocusedSingleId(id);
  };

  // Resolve representative episode & play plan when loadedShow is available
  const repEpisode = useMemo(() => {
    if (!focusedSeries) return undefined;
    if (loadedShow && loadedShow.show_id === focusedSeries.showId) {
      return loadedShow.episodes.find(
        (ep) => ep.episode_id === focusedSeries.representativeEpisodeId
      );
    }
    return undefined;
  }, [focusedSeries, loadedShow]);

  const focusedSpecial = useMemo(() => {
    if (!loadedShow || !focusedSeries?.specialId) return undefined;
    return loadedShow.specials.find((sp) => sp.special_id === focusedSeries.specialId);
  }, [focusedSeries?.specialId, loadedShow]);

  const orderedArc = useMemo(() => {
    if (!loadedShow || !focusedSpecial) return [];
    const spEps = getEpisodesForSpecial(focusedSpecial.special_id, loadedShow);
    return buildOrderedSpecialArc(focusedSpecial, spEps, loadedShow);
  }, [focusedSpecial, loadedShow]);

  const isMultiSpecial = Boolean(focusedSpecial && orderedArc.length >= 2);

  const hubCandidateForSeries = useMemo(() => {
    if (!focusedSeries) return null;
    const allUnits = [
      ...(hub.top10_units ?? []),
      ...(hub.hero_candidates ?? []),
      ...(hub.themed_rails ?? []).flatMap((r) => r.items),
      ...(hub.atlas_overview?.contact_sheet ?? []),
    ];
    return (
      allUnits.find(
        (u) =>
          u.show_id === focusedSeries.showId &&
          u.entry_episode_id === focusedSeries.representativeEpisodeId
      ) ??
      allUnits.find(
        (u) => u.show_id === focusedSeries.showId && Boolean(u.thumbnail_url)
      ) ??
      allUnits.find((u) => u.show_id === focusedSeries.showId) ??
      null
    );
  }, [focusedSeries, hub]);

  const hubRandomForSeries = useMemo(() => {
    if (!focusedSeries) return null;
    const pool = hub.random_pool ?? [];
    return (
      pool.find(
        (r) =>
          r.show_id === focusedSeries.showId &&
          r.entry_episode_id === focusedSeries.representativeEpisodeId
      ) ??
      pool.find(
        (r) => r.show_id === focusedSeries.showId && Boolean(r.watch_video_id)
      ) ??
      null
    );
  }, [focusedSeries, hub.random_pool]);

  const playPlan = useMemo(() => {
    if (loadedShow && isMultiSpecial && focusedSpecial) {
      const isReverseOrder = Boolean(
        focusedSpecial.playlist_id &&
          getPlaylistById(focusedSpecial.playlist_id, loadedShow)?.is_reverse_order
      );
      return buildSpecialLinkPlan(focusedSpecial, orderedArc, { urlMode, isReverseOrder });
    }
    if (repEpisode) {
      return buildEpisodeLinkPlan(repEpisode, { urlMode });
    }
    if (!loadedShow && focusedSeries) {
      return (
        buildHubUnitPlan({
          titleKo: hubCandidateForSeries?.title_ko ?? focusedSeries.labelKo,
          videoIds: hubCandidateForSeries?.video_ids,
          playlistId: hubCandidateForSeries?.playlist_id,
          watchVideoId: hubRandomForSeries?.watch_video_id,
          availabilityStatus:
            hubCandidateForSeries?.availability_status ??
            hubRandomForSeries?.availability_status ??
            focusedSeries.availabilityStatus,
          urlMode,
        }) ?? null
      );
    }
    return null;
  }, [
    focusedSeries,
    focusedSpecial,
    hubCandidateForSeries,
    hubRandomForSeries,
    isMultiSpecial,
    loadedShow,
    orderedArc,
    repEpisode,
    urlMode,
  ]);

  const repThumb = useMemo(() => {
    if (repEpisode) return getEpisodeThumbnailUrls(repEpisode);
    if (!focusedSeries) return null;
    if (hubCandidateForSeries) {
      return {
        thumbnailUrl: hubCandidateForSeries.thumbnail_url ?? null,
        hqThumbnailUrl: hubCandidateForSeries.hq_thumbnail_url ?? null,
      };
    }
    if (hubRandomForSeries?.thumbnail_url) {
      return {
        thumbnailUrl: hubRandomForSeries.thumbnail_url,
        hqThumbnailUrl: null,
      };
    }
    return null;
  }, [focusedSeries, hubCandidateForSeries, hubRandomForSeries, repEpisode]);

  const axesMeta = focusedSeries?.axes ?? allSeries[0]?.axes ?? [];
  const axisCount = Math.max(1, axesMeta.length);
  const axisAngles = axesMeta.map((_, idx) => -Math.PI / 2 + (idx * 2 * Math.PI) / axisCount);

  const orderedActiveSeries = useMemo(() => {
    if (!focusedSeries) return activeSeriesList;
    return [
      ...activeSeriesList.filter((s) => s.id !== focusedSeries.id),
      focusedSeries,
    ];
  }, [activeSeriesList, focusedSeries]);

  return (
    <div data-testid="atlas-dna-radar" className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5 max-w-[740px]">
          <p className="text-[11px] font-bold tracking-[0.14em] uppercase text-[#808080]">
            02 · CONTENT DNA RADAR · {axesMeta.length || 6} AXES
          </p>
          <h3 className="text-[18px] sm:text-[22px] font-black text-[#F5F2EB] tracking-tight leading-snug break-keep">
            {loadedShow
              ? `${resolveShowShortTitle(loadedShow.show_id, shows)} ${axesMeta.length || 6}축 콘텐츠 DNA 레이더`
              : '02 12대 예능 콘텐츠 DNA 레이더'}
          </h3>
          <p className="text-[13px] text-[#B3B3B3] leading-relaxed break-keep">
            {loadedShow
              ? '최대 3개의 시즌·기수 또는 대표 특집을 겹쳐 성격을 비교하고, 프로그램 평균 대비 편차를 읽습니다.'
              : '최대 3개 프로그램을 겹쳐 7대 포맷·콘텐츠 DNA를 비교하고, 각 프로그램 대표 회차로 바로 이동합니다.'}
          </p>
        </div>

        {loadedShow && (
          <div
            role="group"
            aria-label="레이더 비교 대상 전환"
            className="inline-flex items-center self-start md:self-auto border border-[rgba(245,242,235,0.16)] rounded-[3px] p-0.5 shrink-0"
          >
            <button
              type="button"
              data-testid="atlas-radar-mode-eras"
              aria-pressed={singleMode === 'eras'}
              onClick={() => setSingleMode('eras')}
              className={`px-3.5 py-1.5 rounded-[2px] text-[12px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                singleMode === 'eras'
                  ? 'bg-[#F5F2EB] text-[#141414]'
                  : 'text-[#B3B3B3] hover:text-[#F5F2EB]'
              }`}
            >
              시즌·기수 비교
            </button>
            <button
              type="button"
              data-testid="atlas-radar-mode-specials"
              aria-pressed={singleMode === 'specials'}
              onClick={() => setSingleMode('specials')}
              className={`px-3.5 py-1.5 rounded-[2px] text-[12px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                singleMode === 'specials'
                  ? 'bg-[#F5F2EB] text-[#141414]'
                  : 'text-[#B3B3B3] hover:text-[#F5F2EB]'
              }`}
            >
              대표 특집 DNA
            </button>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-bold text-[#808080] mr-1 tabular-nums">
          중첩 비교 ({activeSeriesList.length}/3):
        </span>
        {allSeries.map((s) => {
          const isSelected = activeSeriesList.some((a) => a.id === s.id);
          const isFocused = focusedSeries?.id === s.id;
          return (
            <button
              key={s.id}
              type="button"
              data-testid={`radar-toggle-${s.id}`}
              aria-pressed={isSelected}
              onClick={() => toggleSeries(s.id)}
              className={`px-2.5 py-1 rounded-[3px] text-[12px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                isFocused
                  ? 'bg-[#F5F2EB] text-[#141414]'
                  : isSelected
                    ? 'text-[#F5F2EB] border border-[rgba(245,242,235,0.22)] border-b-2'
                    : 'text-[#808080] border border-[rgba(245,242,235,0.08)] hover:text-[#F5F2EB] hover:border-[rgba(245,242,235,0.22)]'
              }`}
              style={isSelected && !isFocused ? { borderBottomColor: s.color } : undefined}
            >
              <span
                aria-hidden="true"
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: s.color }}
              />
              <span>{s.labelKo}</span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center border-t border-b border-[rgba(245,242,235,0.10)] py-4">
        <div className="lg:col-span-6 py-1 px-1">
          <svg
            viewBox={`0 0 ${RADAR_W} ${RADAR_H}`}
            role="img"
            aria-label={`${axesMeta.length || 6}축 콘텐츠 DNA 레이더 차트`}
            className="w-full h-auto max-h-[380px] mx-auto select-none block"
          >
            {RINGS.map((ringVal) => {
              if (axisAngles.length < 3) return null;
              const pts = axisAngles.map((ang) => polarPoint(ang, ringVal));
              const d =
                pts
                  .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x} ${p.y}`)
                  .join(' ') + ' Z';
              return (
                <path
                  key={`ring-${ringVal}`}
                  d={d}
                  fill="none"
                  stroke={
                    ringVal === 100
                      ? 'rgba(245,242,235,0.22)'
                      : 'rgba(245,242,235,0.12)'
                  }
                  strokeWidth={1}
                  strokeDasharray="2 3"
                />
              );
            })}

            {axisAngles.map((ang, idx) => {
              const end = polarPoint(ang, 100);
              return (
                <line
                  key={`spoke-${idx}`}
                  x1={CX}
                  y1={CY}
                  x2={end.x}
                  y2={end.y}
                  stroke="rgba(245,242,235,0.10)"
                  strokeWidth={1}
                />
              );
            })}

            {RINGS.map((ringVal) => {
              const pt = polarPoint(-Math.PI / 2, ringVal);
              const topVertexPos =
                focusedSeries && focusedSeries.axes[0]
                  ? polarVertexLabelPoint(axisAngles[0], focusedSeries.axes[0].value)
                  : null;
              const collidesWithTopLabel =
                topVertexPos !== null && Math.abs(pt.y - topVertexPos.y) < 14;
              return (
                <text
                  key={`tick-${ringVal}`}
                  x={pt.x + 5}
                  y={pt.y + 3}
                  fill="#808080"
                  fontSize={9}
                  opacity={collidesWithTopLabel ? 0 : 1}
                  className="tabular-nums pointer-events-none"
                >
                  {ringVal}
                </text>
              );
            })}

            {orderedActiveSeries.map((series) => {
              if (series.axes.length < 3 || axisAngles.length < 3) return null;
              const isFocused = series.id === focusedSeries?.id;
              const pts = series.axes.map((ax, i) =>
                polarPoint(axisAngles[i % axisAngles.length] ?? 0, ax.value)
              );
              const pathD =
                pts
                  .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x} ${p.y}`)
                  .join(' ') + ' Z';

              return (
                <g
                  key={`poly-${series.id}`}
                  onClick={() =>
                    loadedShow
                      ? setFocusedSingleId(series.id)
                      : setFocusedCrossShow(series.showId)
                  }
                  className="cursor-pointer"
                >
                  <path
                    d={pathD}
                    fill={series.color}
                    fillOpacity={isFocused ? 0.22 : 0.05}
                    stroke={series.color}
                    strokeWidth={isFocused ? 2.2 : 1.5}
                    strokeOpacity={isFocused ? 1 : 0.65}
                    strokeLinejoin="round"
                  />
                  {pts.map((p, i) => (
                    <circle
                      key={`dot-${series.id}-${i}`}
                      cx={p.x}
                      cy={p.y}
                      r={isFocused ? 3.5 : 2.2}
                      fill={series.color}
                      stroke="#141414"
                      strokeWidth={1}
                    />
                  ))}
                  {isFocused &&
                    series.axes.map((ax, i) => {
                      const labelPos = polarVertexLabelPoint(
                        axisAngles[i % axisAngles.length] ?? 0,
                        ax.value
                      );
                      const safeVal = Number.isFinite(ax.value) ? Math.round(ax.value) : 0;
                      return (
                        <text
                          key={`vlabel-${series.id}-${ax.key}`}
                          x={labelPos.x}
                          y={labelPos.y + 3}
                          textAnchor="middle"
                          fill="#F5F2EB"
                          stroke="#141414"
                          strokeWidth={3}
                          paintOrder="stroke"
                          fontSize={10}
                          fontWeight={800}
                          className="tabular-nums pointer-events-none"
                        >
                          {safeVal}
                        </text>
                      );
                    })}
                </g>
              );
            })}

            {axesMeta.map((ax, idx) => {
              const pos = getLabelPlacement(axisAngles[idx] ?? 0);
              return (
                <text
                  key={`label-${ax.key}`}
                  x={pos.x}
                  y={pos.y}
                  textAnchor={pos.anchor}
                  fill="#E5E2DA"
                  fontSize={11.5}
                  fontWeight={700}
                  className="pointer-events-none"
                >
                  {ax.labelKo}
                </text>
              );
            })}
          </svg>
        </div>

        {focusedSeries && (
          <div className="lg:col-span-6 space-y-4 lg:border-l border-[rgba(245,242,235,0.10)] lg:pl-6">
            {activeSeriesList.length > 1 && (
              <div className="flex flex-wrap items-center gap-2 pb-2 border-b border-[rgba(245,242,235,0.08)]">
                {activeSeriesList.map((s) => {
                  const isFoc = s.id === focusedSeries.id;
                  return (
                    <button
                      key={`legend-${s.id}`}
                      type="button"
                      onClick={() =>
                        loadedShow
                          ? setFocusedSingleId(s.id)
                          : setFocusedCrossShow(s.showId)
                      }
                      className={`inline-flex items-center gap-1.5 text-[11.5px] px-2 py-0.5 rounded-[3px] transition-colors cursor-pointer ${
                        isFoc
                          ? 'bg-[#262626] text-[#F5F2EB] font-extrabold'
                          : 'text-[#808080] hover:text-[#D2D2D2]'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: s.color }}
                      />
                      <span>{s.labelKo}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center gap-3.5">
              {repThumb && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenDetail({
                      showId: focusedSeries.showId,
                      episodeId: focusedSeries.representativeEpisodeId,
                      previewTitle: focusedSeries.labelKo,
                      specialId: focusedSeries.specialId,
                    })
                  }
                  aria-label={`${focusedSeries.labelKo} 대표 회차 상세`}
                  className="w-full sm:w-44 shrink-0 block focus:outline-none cursor-pointer"
                >
                  <ThumbnailImage
                    key={`${focusedSeries.showId}-${focusedSeries.representativeEpisodeId}`}
                    thumbnailUrl={repThumb.thumbnailUrl}
                    hqThumbnailUrl={repThumb.hqThumbnailUrl}
                    alt={focusedSeries.labelKo}
                    badge={SHOW_FALLBACK_META[focusedSeries.showId]?.shortTitle}
                    placeholderTitle={focusedSeries.labelKo}
                    placeholderSubtitle={focusedSeries.subtitleKo}
                    showId={focusedSeries.showId}
                  />
                </button>
              )}

              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <ShowBadgePill showId={focusedSeries.showId} size="sm" />
                  <h4 className="text-[16px] sm:text-[18px] font-black text-[#F5F2EB] break-keep">
                    {focusedSeries.labelKo}
                  </h4>
                  <AvailabilityBadge status={focusedSeries.availabilityStatus} />
                </div>
                <p className="text-[12px] text-[#B3B3B3] tabular-nums">
                  {focusedSeries.subtitleKo}
                </p>
                {repEpisode && (
                  <p className="text-[11.5px] text-[#808080] truncate">
                    대표 회차: {repEpisode.episode_number}화 · {repEpisode.title_ko}
                  </p>
                )}
              </div>
            </div>

            <div className="divide-y divide-[rgba(245,242,235,0.06)] border-t border-b border-[rgba(245,242,235,0.10)]">
              <div className="flex items-center justify-between py-1.5 text-[10.5px] text-[#808080] tabular-nums">
                <span>{axesMeta.length || 6}축 지표</span>
                <span>점수 · 평균 대비(세로선)</span>
              </div>
              {focusedSeries.axes.map((ax) => {
                const rawVal = Number.isFinite(ax.value) ? ax.value : 0;
                const avgVal = averageByAxis.get(ax.key) ?? 0;
                const delta = rawVal - avgVal;
                const deltaStr = delta > 0 ? `+${delta}` : `${delta}`;
                const deltaColor =
                  delta >= 8
                    ? 'text-[#46D369]'
                    : delta <= -8
                      ? 'text-[#E50914]'
                      : 'text-[#B3B3B3]';

                return (
                  <div key={`bar-${ax.key}`} className="py-2 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[11.5px]">
                      <span className="font-semibold text-[#D2D2D2]">{ax.labelKo}</span>
                      <span className="inline-flex items-center gap-2 tabular-nums">
                        <span className="text-[10.5px] text-[#808080]">({ax.rawLabel})</span>
                        <strong className="text-[#F5F2EB] font-extrabold">{rawVal}</strong>
                        <span className={`font-extrabold text-[11px] min-w-[30px] text-right ${deltaColor}`}>
                          {deltaStr}
                        </span>
                      </span>
                    </div>
                    <div className="relative h-2.5 flex items-center">
                      <div className="w-full h-px bg-[rgba(245,242,235,0.16)]" />
                      <span
                        aria-hidden="true"
                        title={`평균 ${avgVal}점`}
                        className="absolute top-0 bottom-0 w-px bg-[#808080]"
                        style={{ left: `${avgVal}%` }}
                      />
                      <span
                        aria-hidden="true"
                        className="absolute h-[3px] rounded-full opacity-75"
                        style={{
                          left: `${Math.min(avgVal, rawVal)}%`,
                          width: `${Math.abs(rawVal - avgVal)}%`,
                          backgroundColor: focusedSeries.color,
                        }}
                      />
                      <span
                        aria-hidden="true"
                        className="absolute w-2 h-2 rounded-full -translate-x-1/2 border border-[#141414]"
                        style={{
                          left: `${rawVal}%`,
                          backgroundColor: focusedSeries.color,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {focusedSeries.representativeEpisodeId && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    onOpenDetail({
                      showId: focusedSeries.showId,
                      episodeId: focusedSeries.representativeEpisodeId,
                      previewTitle: focusedSeries.labelKo,
                      specialId: focusedSeries.specialId,
                    })
                  }
                  className="min-h-[36px] px-3.5 rounded-[4px] bg-[#242424] hover:bg-[#323232] text-[#F5F2EB] text-[12px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Info className="w-3.5 h-3.5" />
                  <span>대표 회차 상세 보기</span>
                </button>

                {playPlan && playPlan.isAvailable && playPlan.primaryUrl ? (
                  playPlan.batches.length > 1 ? (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenQueueSheet(
                          playPlan,
                          focusedSpecial?.title_ko ?? repEpisode?.title_ko ?? focusedSeries.labelKo
                        )
                      }
                      className="min-h-[36px] px-4 rounded-[4px] bg-[#E50914] hover:bg-[#F6121D] text-white text-[12px] font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>{isMultiSpecial ? '1화부터 바로 재생' : '재생'}</span>
                    </button>
                  ) : (
                    <a
                      href={playPlan.primaryUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[36px] px-4 rounded-[4px] bg-[#E50914] hover:bg-[#F6121D] text-white text-[12px] font-extrabold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>{isMultiSpecial ? '1화부터 바로 재생' : '재생'}</span>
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
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default DnaRadarViz;
