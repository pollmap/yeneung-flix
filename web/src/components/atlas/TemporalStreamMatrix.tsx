import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, Info, Play, Tv } from 'lucide-react';
import type {
  ActiveUniverseFilter,
  AvailabilityStatus,
  CrossFormatId,
  Episode,
  HubIndex,
  RelationshipCatalog,
  ShowDataset,
  ShowId,
  ShowMeta,
  Special,
  YouTubeLinkPlan,
  YouTubeUrlMode,
} from '../../types/archive';
import {
  ALL_CROSS_FORMAT_IDS,
  ALL_SHOW_IDS,
  UNIFIED_END_YEAR,
  UNIFIED_START_YEAR,
  buildUnifiedStreamData,
  isAtlasPlayableStatus,
  type UnifiedStreamPoint,
} from '../../lib/atlasVizData';
import {
  AvailabilityBadge,
  CROSS_FORMAT_META,
  ORDERED_UNIVERSE_IDS,
  SHOW_FALLBACK_META,
  getShowIdsInUniverse,
  resolveShowShortTitle,
  resolveUniverseMeta,
} from '../../lib/formatters';
import { buildEpisodeLinkPlan } from '../../lib/youtubeLinker';
import { ShowBadgePill } from '../BrandAssets';
import { ThumbnailImage, getEpisodeThumbnailUrls } from '../ThumbnailImage';
import type { DetailTarget } from '../DetailModal';

export interface TemporalStreamMatrixProps {
  hub: HubIndex;
  shows: ShowMeta[];
  loadedShow: ShowDataset | null;
  activeUniverse?: ActiveUniverseFilter;
  relationships?: RelationshipCatalog | null;
  urlMode: YouTubeUrlMode;
  onOpenDetail: (target: DetailTarget) => void;
  onOpenQueueSheet: (plan: YouTubeLinkPlan, title: string) => void;
  onSelectYearFilter: (showId: ShowId, year: number) => void;
}

type StreamViewMode = 'show' | 'universe' | 'format' | 'coverage';
type MatrixColorMode = 'format' | 'status';

const STATUS_ATLAS_PALETTE: Record<
  AvailabilityStatus,
  { labelKo: string; color: string; border?: string }
> = {
  full_available: { labelKo: '원본 완편', color: '#46D369' },
  segmented_only: { labelKo: '분할 재생목록', color: '#60A5FA' },
  official_compilation: { labelKo: '공식 합본', color: '#38BDF8' },
  official_highlight: { labelKo: '공식 요약', color: '#FB923C' },
  partial_available: { labelKo: '부분 업로드', color: '#F5C518' },
  unavailable_on_youtube: {
    labelKo: '미등록',
    color: '#333333',
    border: 'rgba(245, 242, 235, 0.22)',
  },
};

const SVG_W = 880;
const SVG_H = 278;
const PAD_L = 40;
const PAD_R = 24;
const PAD_T = 40;
const PAD_B = 34;
const PLOT_W = SVG_W - PAD_L - PAD_R;
const PLOT_H = SVG_H - PAD_T - PAD_B;

interface Pt {
  x: number;
  y: number;
}

function buildSmoothCurveSegments(pts: Pt[]): string[] {
  if (pts.length === 0) return [];
  if (pts.length === 1) return [`M${pts[0].x} ${pts[0].y}`];
  const n = pts.length;
  const dx: number[] = [];
  const slopes: number[] = [];
  for (let i = 0; i < n - 1; i += 1) {
    const d = Math.max(1e-6, pts[i + 1].x - pts[i].x);
    dx.push(d);
    slopes.push((pts[i + 1].y - pts[i].y) / d);
  }
  const tangents: number[] = new Array(n).fill(0);
  tangents[0] = slopes[0];
  tangents[n - 1] = slopes[n - 2];
  for (let i = 1; i < n - 1; i += 1) {
    if (slopes[i - 1] * slopes[i] <= 0) {
      tangents[i] = 0;
    } else {
      tangents[i] = (slopes[i - 1] + slopes[i]) / 2;
    }
  }
  for (let i = 0; i < n - 1; i += 1) {
    if (Math.abs(slopes[i]) < 1e-6) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
    } else {
      const a = tangents[i] / slopes[i];
      const b = tangents[i + 1] / slopes[i];
      const h = Math.hypot(a, b);
      if (h > 3) {
        const t = 3 / h;
        tangents[i] = t * a * slopes[i];
        tangents[i + 1] = t * b * slopes[i];
      }
    }
  }

  const segs: string[] = [`M${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`];
  for (let i = 0; i < n - 1; i += 1) {
    const step = dx[i] / 3;
    const c1x = pts[i].x + step;
    const c1y = pts[i].y + tangents[i] * step;
    const c2x = pts[i + 1].x - step;
    const c2y = pts[i + 1].y - tangents[i + 1] * step;
    segs.push(
      `C${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${pts[i + 1].x.toFixed(1)} ${pts[i + 1].y.toFixed(1)}`
    );
  }
  return segs;
}

function buildSmoothAreaPath(topPts: Pt[], bottomPts: Pt[]): string {
  if (topPts.length === 0 || bottomPts.length === 0) return '';
  const topCmds = buildSmoothCurveSegments(topPts);
  const revBottom = [...bottomPts].reverse();
  const bottomCmds = buildSmoothCurveSegments(revBottom);
  const bottomTail = bottomCmds.slice(1).join(' ');
  return `${topCmds.join(' ')} L${revBottom[0].x.toFixed(1)} ${revBottom[0].y.toFixed(1)} ${bottomTail} Z`;
}

export function TemporalStreamMatrix({
  hub,
  shows,
  loadedShow,
  activeUniverse = 'all',
  relationships = null,
  urlMode,
  onOpenDetail,
  onOpenQueueSheet,
  onSelectYearFilter,
}: TemporalStreamMatrixProps) {
  const [streamMode, setStreamMode] = useState<StreamViewMode>(
    loadedShow ? 'format' : 'show'
  );
  const [matrixMode, setMatrixMode] = useState<MatrixColorMode>('format');
  const [focusedLayerId, setFocusedLayerId] = useState<string | null>(null);

  useEffect(() => {
    setStreamMode(loadedShow ? 'format' : 'show');
    setFocusedLayerId(null);
  }, [loadedShow?.show_id]);

  const rawStreamData = useMemo(
    () => buildUnifiedStreamData(hub, loadedShow, activeUniverse, shows, relationships),
    [activeUniverse, hub, loadedShow, relationships, shows]
  );

  // In single-show mode, trim streamData to active broadcast years for crisp focus; in unified mode show 2005-2026
  const streamData: UnifiedStreamPoint[] = useMemo(() => {
    if (!loadedShow) return rawStreamData;
    const activeYears = rawStreamData.filter((pt) => pt.totalEpisodes > 0);
    if (activeYears.length === 0) return rawStreamData;
    const minY = activeYears[0].year;
    const maxY = activeYears[activeYears.length - 1].year;
    return rawStreamData.filter((pt) => pt.year >= minY && pt.year <= maxY);
  }, [loadedShow, rawStreamData]);

  const [focusedYear, setFocusedYear] = useState<number>(() => 2010);

  useEffect(() => {
    const activeYears = streamData.filter((pt) => pt.totalEpisodes > 0);
    if (activeYears.length > 0 && !activeYears.some((p) => p.year === focusedYear)) {
      const mid = activeYears[Math.floor(activeYears.length / 2)];
      setFocusedYear(mid.year);
    }
  }, [streamData, focusedYear]);

  // Show layers vs Universe layers vs Cross-format layers
  const activeLayers = useMemo(() => {
    if (streamMode === 'universe' && !loadedShow) {
      const targetUniverses =
        activeUniverse !== 'all' ? [activeUniverse] : ORDERED_UNIVERSE_IDS;
      return targetUniverses.map((uId) => {
        const uMeta = resolveUniverseMeta(uId, relationships);
        const memberIds = getShowIdsInUniverse(uId, shows, relationships);
        return {
          id: uId,
          labelKo: uMeta.short_title,
          color: uMeta.accent_color,
          getValue: (pt: UnifiedStreamPoint) =>
            memberIds.reduce((sum, sid) => sum + (pt.showCounts[sid] ?? 0), 0),
        };
      });
    }
    if (streamMode === 'show' && !loadedShow) {
      const targetShowIds =
        activeUniverse !== 'all'
          ? getShowIdsInUniverse(activeUniverse, shows, relationships)
          : ALL_SHOW_IDS;
      return targetShowIds.map((id) => {
        const meta = shows.find((s) => s.show_id === id);
        const fb = SHOW_FALLBACK_META[id];
        return {
          id,
          labelKo: meta?.short_title ?? fb.shortTitle,
          color: meta?.accent_color ?? fb.accentColor,
          getValue: (pt: UnifiedStreamPoint) => pt.showCounts[id] ?? 0,
        };
      });
    }
    return ALL_CROSS_FORMAT_IDS.map((cfId) => {
      const meta = CROSS_FORMAT_META[cfId];
      return {
        id: cfId,
        labelKo: meta.shortKo,
        color: meta.color,
        getValue: (pt: UnifiedStreamPoint) => pt.formatCounts[cfId] ?? 0,
      };
    });
  }, [activeUniverse, loadedShow, relationships, shows, streamMode]);

  const maxYearTotal = useMemo(
    () => Math.max(20, ...streamData.map((d) => d.totalEpisodes)),
    [streamData]
  );
  const yMax = Math.ceil(maxYearTotal / 10) * 10;

  const xForIdx = (idx: number) =>
    PAD_L + (idx / Math.max(1, streamData.length - 1)) * PLOT_W;
  const yForVal = (val: number) => PAD_T + PLOT_H - (val / yMax) * PLOT_H;

  const stackedPaths = useMemo(() => {
    const running = new Array(streamData.length).fill(0);
    return activeLayers.map((layer) => {
      const bottomPts: Pt[] = [];
      const topPts: Pt[] = [];
      streamData.forEach((pt, idx) => {
        const val = layer.getValue(pt);
        const y0 = running[idx];
        const y1 = y0 + val;
        running[idx] = y1;
        const x = xForIdx(idx);
        bottomPts.push({ x, y: yForVal(y0) });
        topPts.push({ x, y: yForVal(y1) });
      });
      return {
        layer,
        areaPath: buildSmoothAreaPath(topPts, bottomPts),
      };
    });
  }, [activeLayers, streamData, yMax]);

  const coveragePaths = useMemo(() => {
    const baselinePts: Pt[] = streamData.map((_, idx) => ({
      x: xForIdx(idx),
      y: yForVal(0),
    }));
    const totalPts: Pt[] = streamData.map((pt, idx) => ({
      x: xForIdx(idx),
      y: yForVal(pt.totalEpisodes),
    }));
    const playablePts: Pt[] = streamData.map((pt, idx) => ({
      x: xForIdx(idx),
      y: yForVal(pt.playableEpisodes),
    }));
    return {
      totalLine: buildSmoothCurveSegments(totalPts).join(' '),
      totalArea: buildSmoothAreaPath(totalPts, baselinePts),
      playableLine: buildSmoothCurveSegments(playablePts).join(' '),
      playableArea: buildSmoothAreaPath(playablePts, baselinePts),
    };
  }, [streamData, yMax]);

  const focusedStreamPoint = useMemo(
    () => streamData.find((p) => p.year === focusedYear) ?? streamData[0],
    [focusedYear, streamData]
  );

  // Single-show Episode Matrix data
  const specialsById = useMemo(() => {
    const map = new Map<string, Special>();
    if (!loadedShow) return map;
    for (const sp of loadedShow.specials) map.set(sp.special_id, sp);
    return map;
  }, [loadedShow]);

  const orderedEpisodes = useMemo(() => {
    if (!loadedShow) return [];
    return [...loadedShow.episodes].sort((a, b) => a.global_number - b.global_number);
  }, [loadedShow]);

  const episodesById = useMemo(
    () => new Map(orderedEpisodes.map((ep) => [ep.episode_id, ep])),
    [orderedEpisodes]
  );

  const matrixYears = useMemo(() => {
    if (!loadedShow) return [];
    const byYear = new Map<number, Episode[]>();
    for (const ep of orderedEpisodes) {
      const y = Number(ep.air_date.slice(0, 4));
      if (!Number.isFinite(y) || y <= 0) continue;
      const list = byYear.get(y);
      if (list) list.push(ep);
      else byYear.set(y, [ep]);
    }
    return Array.from(byYear.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([year, episodes]) => ({ year, count: episodes.length, episodes }));
  }, [loadedShow, orderedEpisodes]);

  const defaultInspectedEp = useMemo(() => {
    if (orderedEpisodes.length === 0) return null;
    return (
      orderedEpisodes.find(
        (ep) => ep.youtube.availability_status === 'full_available' && Boolean(ep.thumbnail_url)
      ) ??
      orderedEpisodes.find((ep) => isAtlasPlayableStatus(ep.youtube.availability_status)) ??
      orderedEpisodes[0]
    );
  }, [orderedEpisodes]);

  const [selectedEpisodeId, setSelectedEpisodeId] = useState<string | null>(
    () => defaultInspectedEp?.episode_id ?? null
  );
  const [hoveredEpisodeId, setHoveredEpisodeId] = useState<string | null>(null);

  useEffect(() => {
    if (selectedEpisodeId && episodesById.has(selectedEpisodeId)) return;
    setSelectedEpisodeId(defaultInspectedEp?.episode_id ?? null);
  }, [defaultInspectedEp, episodesById, selectedEpisodeId]);

  const activeEpisode = useMemo(() => {
    if (hoveredEpisodeId) {
      const hovered = episodesById.get(hoveredEpisodeId);
      if (hovered) return hovered;
    }
    if (selectedEpisodeId) {
      const selected = episodesById.get(selectedEpisodeId);
      if (selected) return selected;
    }
    return defaultInspectedEp;
  }, [defaultInspectedEp, episodesById, hoveredEpisodeId, selectedEpisodeId]);

  const activeEpisodeIndex = useMemo(() => {
    if (!activeEpisode) return -1;
    return orderedEpisodes.findIndex((ep) => ep.episode_id === activeEpisode.episode_id);
  }, [activeEpisode, orderedEpisodes]);

  const prevEpisode =
    activeEpisodeIndex > 0 ? orderedEpisodes[activeEpisodeIndex - 1] : undefined;
  const nextEpisode =
    activeEpisodeIndex >= 0 && activeEpisodeIndex < orderedEpisodes.length - 1
      ? orderedEpisodes[activeEpisodeIndex + 1]
      : undefined;

  const activeEpisodeSpecial = activeEpisode?.special_id
    ? specialsById.get(activeEpisode.special_id)
    : undefined;
  const activeEpisodePlan = useMemo(
    () => (activeEpisode ? buildEpisodeLinkPlan(activeEpisode, { urlMode }) : null),
    [activeEpisode, urlMode]
  );
  const activeEpThumb = useMemo(
    () => (activeEpisode ? getEpisodeThumbnailUrls(activeEpisode) : null),
    [activeEpisode]
  );

  // Unified mode year breakdown
  const focusedYearBreakdown = useMemo(() => {
    if (!focusedStreamPoint) return [];
    return activeLayers
      .map((layer) => ({
        id: layer.id,
        labelKo: layer.labelKo,
        color: layer.color,
        count: layer.getValue(focusedStreamPoint),
      }))
      .filter((item) => item.count > 0)
      .sort((a, b) => b.count - a.count);
  }, [activeLayers, focusedStreamPoint]);

  const focusedYearShowChips = useMemo(() => {
    if (!focusedStreamPoint) return [];
    return ALL_SHOW_IDS.map((showId) => ({
      showId,
      shortTitle: resolveShowShortTitle(showId, shows),
      count: focusedStreamPoint.showCounts[showId] ?? 0,
      accent: SHOW_FALLBACK_META[showId].accentColor,
    })).filter((s) => s.count > 0);
  }, [focusedStreamPoint, shows]);

  const focusedIdx = Math.max(
    0,
    streamData.findIndex((p) => p.year === focusedYear)
  );
  const focusedX = xForIdx(focusedIdx);
  const yTicks = useMemo(() => {
    const rawStep = Math.max(10, Math.ceil(yMax / 4 / 10) * 10);
    const ticks: number[] = [];
    for (let v = rawStep; v <= yMax; v += rawStep) {
      ticks.push(v);
    }
    if (ticks.length === 0) ticks.push(yMax);
    return ticks;
  }, [yMax]);

  return (
    <div className="space-y-10">
      <div data-testid="atlas-streamgraph" className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1.5 max-w-[760px]">
            <p className="text-[11px] font-bold tracking-[0.14em] uppercase text-[#808080] tabular-nums">
              01 · TEMPORAL STREAM · {UNIFIED_START_YEAR}–{UNIFIED_END_YEAR}
            </p>
            <h3 className="text-[18px] sm:text-[22px] font-black text-[#F5F2EB] tracking-tight leading-snug break-keep">
              {loadedShow
                ? `${resolveShowShortTitle(loadedShow.show_id, shows)} 연도별 방영 궤적 & 포맷 변화`
                : '01 21년 한국 예능 연대기 (2005–2026)'}
            </h3>
            <p className="text-[13px] text-[#B3B3B3] leading-relaxed break-keep">
              {loadedShow
                ? '포맷 범례를 눌러 특정 성격의 비중을 분리하고, 아래 전체 편성 매트릭스에서 회차별 상세와 재생으로 바로 이어집니다.'
                : '2005년 무한도전 출범부터 2026년 런닝맨·유 퀴즈·아는 형님까지 21년간 한국 예능의 세대 교체와 4개 유니버스 확장을 겹쳐 살핍니다.'}
            </p>
          </div>

          <div
            role="group"
            aria-label="연대기 그래프 보기 방식"
            className="inline-flex items-center self-start md:self-auto border border-[rgba(245,242,235,0.16)] rounded-[3px] p-0.5 shrink-0 overflow-x-auto no-scrollbar max-w-full"
          >
            {!loadedShow && (
              <>
                <button
                  type="button"
                  aria-pressed={streamMode === 'show'}
                  onClick={() => {
                    setStreamMode('show');
                    setFocusedLayerId(null);
                  }}
                  className={`px-3 py-1.5 rounded-[2px] text-[12px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    streamMode === 'show'
                      ? 'bg-[#F5F2EB] text-[#141414]'
                      : 'text-[#B3B3B3] hover:text-[#F5F2EB]'
                  }`}
                >
                  프로그램별
                </button>
                <button
                  type="button"
                  aria-pressed={streamMode === 'universe'}
                  onClick={() => {
                    setStreamMode('universe');
                    setFocusedLayerId(null);
                  }}
                  className={`px-3 py-1.5 rounded-[2px] text-[12px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    streamMode === 'universe'
                      ? 'bg-[#F5F2EB] text-[#141414]'
                      : 'text-[#B3B3B3] hover:text-[#F5F2EB]'
                  }`}
                >
                  유니버스별
                </button>
              </>
            )}
            <button
              type="button"
              aria-pressed={streamMode === 'format'}
              onClick={() => {
                setStreamMode('format');
                setFocusedLayerId(null);
              }}
              className={`px-3 py-1.5 rounded-[2px] text-[12px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                streamMode === 'format'
                  ? 'bg-[#F5F2EB] text-[#141414]'
                  : 'text-[#B3B3B3] hover:text-[#F5F2EB]'
              }`}
            >
              7대 포맷 흐름
            </button>
            <button
              type="button"
              aria-pressed={streamMode === 'coverage'}
              onClick={() => {
                setStreamMode('coverage');
                setFocusedLayerId(null);
              }}
              className={`px-3 py-1.5 rounded-[2px] text-[12px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                streamMode === 'coverage'
                  ? 'bg-[#F5F2EB] text-[#141414]'
                  : 'text-[#B3B3B3] hover:text-[#F5F2EB]'
              }`}
            >
              방영·재생 추이
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[11px] text-[#B3B3B3]">
          {streamMode !== 'coverage' ? (
            <>
              {activeLayers.map((layer) => {
                const isActive = focusedLayerId === layer.id;
                const isDimmed = Boolean(focusedLayerId && !isActive);
                return (
                  <button
                    key={layer.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() =>
                      setFocusedLayerId((prev) => (prev === layer.id ? null : layer.id))
                    }
                    className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-[3px] transition-all cursor-pointer whitespace-nowrap ${
                      isActive
                        ? 'bg-[#F5F2EB] text-[#141414] font-extrabold'
                        : isDimmed
                          ? 'opacity-45 hover:opacity-85 text-[#B3B3B3]'
                          : 'hover:bg-[rgba(245,242,235,0.06)] text-[#D2D2D2]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="w-2.5 h-2.5 rounded-[1.5px] shrink-0"
                      style={{ backgroundColor: layer.color }}
                    />
                    <span>{layer.labelKo}</span>
                  </button>
                );
              })}
              {focusedLayerId && (
                <button
                  type="button"
                  onClick={() => setFocusedLayerId(null)}
                  className="px-2 py-1 text-[10.5px] font-bold text-[#808080] hover:text-[#F5F2EB] cursor-pointer whitespace-nowrap"
                >
                  전체 해제
                </button>
              )}
            </>
          ) : (
            <>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span aria-hidden="true" className="w-3 h-0.5 bg-[#F5F2EB]" />
                <span>연간 총 방영 회차</span>
              </span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span aria-hidden="true" className="w-2.5 h-2.5 rounded-[1.5px] bg-[#46D369]" />
                <span>YouTube 공식 채널 재생 가능 회차</span>
              </span>
            </>
          )}
        </div>

        <div className="border-t border-b border-[rgba(245,242,235,0.10)] py-2.5">
          <svg
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            role="img"
            aria-label="2005년부터 2026년까지 연도별 방영 및 포맷 흐름"
            className="w-full h-auto select-none block"
          >
            {yTicks.map((val) => {
              const y = yForVal(val);
              return (
                <g key={`ygrid-${val}`}>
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
                    fill="#9A9A9A"
                    fontSize={10}
                    className="tabular-nums"
                  >
                    {val}화
                  </text>
                </g>
              );
            })}

            <text
              x={PAD_L - 8}
              y={PAD_T + PLOT_H + 3.5}
              textAnchor="end"
              fill="#9A9A9A"
              fontSize={10}
              className="tabular-nums"
            >
              0화
            </text>

            <line
              x1={PAD_L}
              y1={PAD_T + PLOT_H}
              x2={SVG_W - PAD_R}
              y2={PAD_T + PLOT_H}
              stroke="rgba(245,242,235,0.22)"
              strokeWidth={1}
            />

            {streamMode !== 'coverage' ? (
              <g>
                {stackedPaths.map(({ layer, areaPath }) => {
                  const isFocused = focusedLayerId === layer.id;
                  const fillOpacity = focusedLayerId ? (isFocused ? 0.92 : 0.18) : 0.78;
                  return (
                    <path
                      key={layer.id}
                      d={areaPath}
                      fill={layer.color}
                      fillOpacity={fillOpacity}
                      stroke={isFocused ? 'rgba(245,242,235,0.65)' : '#141414'}
                      strokeWidth={isFocused ? 1.1 : 0.8}
                      onClick={() =>
                        setFocusedLayerId((prev) => (prev === layer.id ? null : layer.id))
                      }
                      className="cursor-pointer transition-opacity"
                    />
                  );
                })}
              </g>
            ) : (
              <g>
                <path d={coveragePaths.totalArea} fill="#F5F2EB" fillOpacity={0.08} />
                <path d={coveragePaths.playableArea} fill="#46D369" fillOpacity={0.24} />
                <path d={coveragePaths.totalLine} fill="none" stroke="#F5F2EB" strokeWidth={2} />
                <path
                  d={coveragePaths.playableLine}
                  fill="none"
                  stroke="#46D369"
                  strokeWidth={2}
                />
              </g>
            )}

            <rect
              x={focusedX - 10}
              y={PAD_T - 2}
              width={20}
              height={PLOT_H + 2}
              rx={2}
              fill="#F5F2EB"
              fillOpacity={0.05}
              className="pointer-events-none"
            />
            <line
              x1={focusedX}
              y1={PAD_T - 6}
              x2={focusedX}
              y2={PAD_T + PLOT_H}
              stroke="#F5F2EB"
              strokeWidth={1.3}
              strokeDasharray="3 2"
              strokeOpacity={0.8}
              className="pointer-events-none"
            />
            <rect
              x={Math.max(PAD_L, Math.min(SVG_W - PAD_R - 46, focusedX - 23))}
              y={PAD_T - 26}
              width={46}
              height={18}
              rx={3}
              fill="#F5F2EB"
              className="pointer-events-none"
            />
            <text
              x={Math.max(PAD_L + 23, Math.min(SVG_W - PAD_R - 23, focusedX))}
              y={PAD_T - 13.5}
              textAnchor="middle"
              fill="#141414"
              fontSize={10}
              fontWeight={800}
              className="tabular-nums pointer-events-none"
            >
              {focusedYear}
            </text>

            {streamData.map((pt, idx) => {
              const x = xForIdx(idx);
              const stepW = PLOT_W / Math.max(1, streamData.length - 1);
              const isFocused = pt.year === focusedYear;
              const showYearTick =
                streamData.length <= 10 ||
                pt.year === streamData[0].year ||
                pt.year === streamData[streamData.length - 1].year ||
                pt.year % 2 === 1 ||
                isFocused;

              return (
                <g key={`stream-col-${pt.year}`}>
                  {showYearTick && (
                    <text
                      x={x}
                      y={SVG_H - 10}
                      textAnchor="middle"
                      fill={isFocused ? '#F5F2EB' : '#B3B3B3'}
                      fontSize={isFocused ? 11.5 : 10.5}
                      fontWeight={isFocused ? 800 : 600}
                      className="tabular-nums pointer-events-none"
                    >
                      {streamData.length > 12 ? `'${String(pt.year).slice(2)}` : pt.year}
                    </text>
                  )}
                  <circle
                    cx={x}
                    cy={yForVal(pt.totalEpisodes)}
                    r={isFocused ? 4.5 : 2.2}
                    fill={isFocused ? '#E50914' : '#F5F2EB'}
                    stroke="#141414"
                    strokeWidth={1}
                    className="pointer-events-none"
                  />
                  <rect
                    x={x - stepW / 2}
                    y={PAD_T - 8}
                    width={stepW}
                    height={PLOT_H + 34}
                    fill="transparent"
                    role="button"
                    tabIndex={0}
                    aria-label={`${pt.year}년 방영 ${pt.totalEpisodes}화 (재생 가능 ${pt.playableEpisodes}화)`}
                    onMouseEnter={() => setFocusedYear(pt.year)}
                    onFocus={() => setFocusedYear(pt.year)}
                    onClick={() => setFocusedYear(pt.year)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setFocusedYear(pt.year);
                      }
                    }}
                    className="cursor-pointer focus:outline-none"
                  />
                </g>
              );
            })}
          </svg>
        </div>

        {focusedStreamPoint && (
          <div className="border-b border-[rgba(245,242,235,0.10)] py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] tabular-nums">
                <span className="text-[16px] font-black text-[#F5F2EB]">
                  {focusedStreamPoint.year}년
                </span>
                <span className="text-[#B3B3B3] font-bold">
                  총 {focusedStreamPoint.totalEpisodes}화
                </span>
                <span className="text-[#46D369] font-semibold">
                  공식 재생 {focusedStreamPoint.playableEpisodes}화 (
                  {focusedStreamPoint.totalEpisodes > 0
                    ? Math.round(
                        (focusedStreamPoint.playableEpisodes / focusedStreamPoint.totalEpisodes) *
                          100
                      )
                    : 0}
                  %)
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-[#B3B3B3] tabular-nums">
                {focusedYearBreakdown.map((item) => {
                  const isDimmed = Boolean(focusedLayerId && focusedLayerId !== item.id);
                  return (
                    <span
                      key={item.id}
                      className={`inline-flex items-center gap-1 whitespace-nowrap transition-opacity ${
                        isDimmed ? 'opacity-40' : ''
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: item.color }}
                      />
                      <span>
                        {item.labelKo} {item.count}화
                      </span>
                    </span>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {focusedYearShowChips.map((chip) => (
                <button
                  key={chip.showId}
                  type="button"
                  onClick={() => onSelectYearFilter(chip.showId, focusedStreamPoint.year)}
                  className="min-h-[34px] px-3 rounded-[4px] bg-[#222222] hover:bg-[#303030] border border-white/12 text-[12px] font-bold text-[#F5F2EB] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap tabular-nums"
                >
                  <span
                    aria-hidden="true"
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: chip.accent }}
                  />
                  <span>
                    {chip.shortTitle} {focusedStreamPoint.year}년 ({chip.count}화)
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#E50914]" />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Single-show full episode matrix */}
      {loadedShow && matrixYears.length > 0 && (
        <div data-testid="atlas-broadcast-matrix" className="scroll-mt-20 md:scroll-mt-32 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="space-y-1">
              <h4 className="text-[16px] sm:text-[18px] font-extrabold text-[#F5F2EB] tracking-tight tabular-nums">
                {resolveShowShortTitle(loadedShow.show_id, shows)} {orderedEpisodes.length}화 전체 편성 매트릭스
              </h4>
              <p className="text-[12px] text-[#808080] break-keep">
                작은 사각형 하나가 한 회차입니다. 칸을 누르면 아래 탐색 바에서 바로 확인·재생하고, 연도를 누르면 해당 연도 회차 목록으로 이동합니다.
              </p>
            </div>

            <div
              role="group"
              aria-label="매트릭스 색상 기준"
              className="inline-flex items-center self-start sm:self-auto rounded-[3px] border border-[rgba(245,242,235,0.16)] p-0.5 shrink-0"
            >
              <button
                type="button"
                data-testid="atlas-matrix-mode-format"
                aria-pressed={matrixMode === 'format'}
                onClick={() => setMatrixMode('format')}
                className={`px-3 py-1.5 rounded-[3px] text-[12px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  matrixMode === 'format'
                    ? 'bg-[#F5F2EB] text-[#141414]'
                    : 'text-[#B3B3B3] hover:text-[#F5F2EB]'
                }`}
              >
                7대 포맷
              </button>
              <button
                type="button"
                data-testid="atlas-matrix-mode-status"
                aria-pressed={matrixMode === 'status'}
                onClick={() => setMatrixMode('status')}
                className={`px-3 py-1.5 rounded-[3px] text-[12px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  matrixMode === 'status'
                    ? 'bg-[#F5F2EB] text-[#141414]'
                    : 'text-[#B3B3B3] hover:text-[#F5F2EB]'
                }`}
              >
                YouTube 상태
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[11px] text-[#B3B3B3]">
            {matrixMode === 'format'
              ? ALL_CROSS_FORMAT_IDS.map((cfId) => {
                  const meta = CROSS_FORMAT_META[cfId];
                  return (
                    <span key={cfId} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                      <span
                        aria-hidden="true"
                        className="w-2.5 h-2.5 rounded-[1.5px] shrink-0"
                        style={{ backgroundColor: meta.color }}
                      />
                      <span>{meta.shortKo}</span>
                    </span>
                  );
                })
              : (
                  Object.entries(STATUS_ATLAS_PALETTE) as Array<
                    [AvailabilityStatus, { labelKo: string; color: string; border?: string }]
                  >
                ).map(([statusKey, meta]) => (
                  <span key={statusKey} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <span
                      aria-hidden="true"
                      className="w-2.5 h-2.5 rounded-[1.5px] shrink-0"
                      style={{
                        backgroundColor: meta.color,
                        boxShadow: meta.border ? `inset 0 0 0 1px ${meta.border}` : undefined,
                      }}
                    />
                    <span>{meta.labelKo}</span>
                  </span>
                ))}
          </div>

          <div
            data-testid="atlas-episode-inspector"
            className="scroll-mt-20 md:scroll-mt-32 border-t border-b border-[rgba(245,242,235,0.12)] py-4"
          >
            {activeEpisode ? (
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex flex-col sm:flex-row sm:items-center gap-3.5 min-w-0">
                  {activeEpThumb && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenDetail({
                          showId: loadedShow.show_id,
                          episodeId: activeEpisode.episode_id,
                          previewTitle: activeEpisode.title_ko,
                          specialId: activeEpisode.special_id,
                        })
                      }
                      aria-label={`${activeEpisode.title_ko} 상세 정보`}
                      className="w-full sm:w-40 shrink-0 block focus:outline-none cursor-pointer"
                    >
                      <ThumbnailImage
                        key={activeEpisode.episode_id}
                        thumbnailUrl={activeEpThumb.thumbnailUrl}
                        hqThumbnailUrl={activeEpThumb.hqThumbnailUrl}
                        alt={activeEpisode.title_ko}
                        badge={`${activeEpisode.episode_number}화`}
                        placeholderTitle={activeEpisode.title_ko}
                        placeholderSubtitle={activeEpisode.air_date}
                        showId={loadedShow.show_id}
                        crossFormatId={activeEpisode.cross_formats[0]}
                      />
                    </button>
                  )}

                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-[#B3B3B3] tabular-nums">
                      <ShowBadgePill showId={loadedShow.show_id} size="sm" />
                      <span className="font-bold text-[#F5F2EB]">
                        {activeEpisode.episode_number}화
                      </span>
                      <span aria-hidden="true" className="text-[#808080]">
                        ·
                      </span>
                      <span>{activeEpisode.air_date}</span>
                      {activeEpisodeSpecial && (
                        <>
                          <span aria-hidden="true" className="text-[#808080]">
                            ·
                          </span>
                          <span className="font-semibold text-[#F5C518]">
                            {activeEpisodeSpecial.title_ko}
                          </span>
                        </>
                      )}
                      <AvailabilityBadge status={activeEpisode.youtube.availability_status} />
                    </div>

                    <p className="text-[14.5px] sm:text-[15.5px] font-extrabold text-[#F5F2EB] leading-snug break-keep">
                      {activeEpisode.title_ko}
                    </p>

                    {activeEpisode.synopsis_ko && (
                      <p className="text-[12px] text-[#B3B3B3] leading-snug line-clamp-2 break-keep">
                        {activeEpisode.synopsis_ko}
                      </p>
                    )}

                    {activeEpisode.cast_members.length > 0 && (
                      <p className="text-[11px] text-[#808080] leading-snug break-keep">
                        출연: {activeEpisode.cast_members.join(', ')}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <div
                    role="group"
                    aria-label="인접 회차 이동"
                    className="inline-flex items-center border border-[rgba(245,242,235,0.16)] rounded-[3px]"
                  >
                    <button
                      type="button"
                      disabled={!prevEpisode}
                      onClick={() => {
                        if (!prevEpisode) return;
                        setHoveredEpisodeId(null);
                        setSelectedEpisodeId(prevEpisode.episode_id);
                        const yr = Number(prevEpisode.air_date.slice(0, 4));
                        if (Number.isFinite(yr)) setFocusedYear(yr);
                      }}
                      className="min-h-[34px] px-2.5 text-[11.5px] font-bold text-[#D2D2D2] hover:text-white disabled:opacity-35 disabled:cursor-not-allowed inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>이전 화</span>
                    </button>
                    <span
                      aria-hidden="true"
                      className="w-px h-4 bg-[rgba(245,242,235,0.14)]"
                    />
                    <button
                      type="button"
                      disabled={!nextEpisode}
                      onClick={() => {
                        if (!nextEpisode) return;
                        setHoveredEpisodeId(null);
                        setSelectedEpisodeId(nextEpisode.episode_id);
                        const yr = Number(nextEpisode.air_date.slice(0, 4));
                        if (Number.isFinite(yr)) setFocusedYear(yr);
                      }}
                      className="min-h-[34px] px-2.5 text-[11.5px] font-bold text-[#D2D2D2] hover:text-white disabled:opacity-35 disabled:cursor-not-allowed inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <span>다음 화</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    data-testid="atlas-inspector-detail-btn"
                    onClick={() =>
                      onOpenDetail({
                        showId: loadedShow.show_id,
                        episodeId: activeEpisode.episode_id,
                        previewTitle: activeEpisode.title_ko,
                        specialId: activeEpisode.special_id,
                      })
                    }
                    className="min-h-[36px] px-3 rounded-[4px] bg-[#242424] hover:bg-[#323232] text-[#F5F2EB] text-[12px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Info className="w-3.5 h-3.5" />
                    <span>상세 보기</span>
                  </button>

                  {activeEpisodePlan && activeEpisodePlan.isAvailable && activeEpisodePlan.primaryUrl ? (
                    activeEpisodePlan.batches.length > 1 ? (
                      <button
                        type="button"
                        data-testid="atlas-inspector-play-btn"
                        onClick={() => onOpenQueueSheet(activeEpisodePlan, activeEpisode.title_ko)}
                        className="min-h-[36px] px-3.5 rounded-[4px] bg-[#F5F2EB] hover:bg-white text-[#141414] text-[12px] font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>재생</span>
                      </button>
                    ) : (
                      <a
                        href={activeEpisodePlan.primaryUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-testid="atlas-inspector-play-btn"
                        className="min-h-[36px] px-3.5 rounded-[4px] bg-[#F5F2EB] hover:bg-white text-[#141414] text-[12px] font-extrabold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>재생</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </a>
                    )
                  ) : (
                    <span className="min-h-[36px] px-3 rounded-[4px] bg-[#222222] text-[#808080] text-[12px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap">
                      <Tv className="w-3.5 h-3.5" />
                      <span>미등록</span>
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-[12px] text-[#808080]">회차 칸을 선택해 상세 정보를 확인하세요.</p>
            )}
          </div>

          <div className="flex items-end gap-2 overflow-x-auto no-scrollbar pb-1 pt-1">
            {matrixYears.map((yearCol) => {
              const isHighlightedYear = yearCol.year === focusedYear;

              return (
                <div
                  key={yearCol.year}
                  className={`flex-1 min-w-[74px] flex flex-col items-stretch gap-1.5 pb-1 px-1 transition-colors ${
                    isHighlightedYear ? 'bg-[rgba(245,242,235,0.05)] rounded-[2px]' : ''
                  }`}
                >
                  <div
                    onMouseLeave={() => setHoveredEpisodeId(null)}
                    className="flex flex-wrap-reverse content-start gap-[3px]"
                  >
                    {yearCol.episodes.map((ep) => {
                      const isInspected = activeEpisode?.episode_id === ep.episode_id;
                      const cf: CrossFormatId = ep.cross_formats[0] ?? 'talk_special';
                      const fmtMeta = CROSS_FORMAT_META[cf];
                      const statusMeta =
                        STATUS_ATLAS_PALETTE[ep.youtube.availability_status] ??
                        STATUS_ATLAS_PALETTE.unavailable_on_youtube;
                      const cellColor = matrixMode === 'format' ? fmtMeta.color : statusMeta.color;
                      const needsSubtleBorder =
                        matrixMode === 'status' &&
                        ep.youtube.availability_status === 'unavailable_on_youtube';
                      const isLayerDimmed = Boolean(
                        streamMode === 'format' &&
                          matrixMode === 'format' &&
                          focusedLayerId &&
                          !ep.cross_formats.includes(focusedLayerId as CrossFormatId)
                      );

                      return (
                        <button
                          key={ep.episode_id}
                          type="button"
                          data-testid={`atlas-cell-${ep.episode_id}`}
                          aria-label={`${ep.episode_number}화 ${ep.title_ko} (${ep.air_date})`}
                          title={`${ep.episode_number}화 · ${ep.title_ko} (${ep.air_date})`}
                          onMouseEnter={() => {
                            setHoveredEpisodeId(ep.episode_id);
                            setFocusedYear(yearCol.year);
                          }}
                          onFocus={() => setSelectedEpisodeId(ep.episode_id)}
                          onClick={() => {
                            setHoveredEpisodeId(null);
                            setSelectedEpisodeId(ep.episode_id);
                            setFocusedYear(yearCol.year);
                          }}
                          className={`w-[10px] h-[10px] sm:w-[11px] sm:h-[11px] rounded-[1.5px] shrink-0 transition-all focus:outline-none cursor-pointer ${
                            isInspected
                              ? 'ring-2 ring-[#F5F2EB] ring-offset-1 ring-offset-[#141414] scale-110 z-10'
                              : isLayerDimmed
                                ? 'opacity-20 hover:opacity-80'
                                : 'hover:scale-125'
                          }`}
                          style={{
                            backgroundColor: cellColor,
                            boxShadow: needsSubtleBorder
                              ? 'inset 0 0 0 1px rgba(245, 242, 235, 0.22)'
                              : undefined,
                          }}
                        />
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    data-testid={`atlas-year-header-${yearCol.year}`}
                    onClick={() => onSelectYearFilter(loadedShow.show_id, yearCol.year)}
                    title={`${yearCol.year}년 전체 회차 보기 (${yearCol.count}화)`}
                    className="w-full text-center pt-1.5 border-t border-[rgba(245,242,235,0.14)] group cursor-pointer focus:outline-none"
                  >
                    <span
                      className={`block text-[11px] font-extrabold tabular-nums transition-colors ${
                        isHighlightedYear
                          ? 'text-[#E50914]'
                          : 'text-[#F5F2EB] group-hover:text-[#E50914]'
                      }`}
                    >
                      {yearCol.year}
                    </span>
                    <span className="block text-[10px] text-[#808080] group-hover:text-[#D2D2D2] tabular-nums transition-colors">
                      {yearCol.count}화
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export default TemporalStreamMatrix;
