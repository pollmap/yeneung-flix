import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, GitBranch, Info, Sparkles, Users } from 'lucide-react';
import type {
  ActiveUniverseFilter,
  HubIndex,
  RelationshipCatalog,
  RelationshipType,
  ShowDataset,
  ShowId,
  ShowMeta,
  ShowRelationship,
} from '../../types/archive';
import {
  ORDERED_SHOW_IDS,
  ORDERED_UNIVERSE_IDS,
  RELATIONSHIP_TYPE_META,
  SHOW_FALLBACK_META,
  SHOW_UNIVERSE_BY_ID,
  resolveShowShortTitle,
  resolveUniverseMeta,
} from '../../lib/formatters';
import {
  filterShowRelationships,
  getRelationshipCountByType,
} from '../../lib/atlasVizData';
import { ShowBadgePill, UniverseBadgePill } from '../BrandAssets';
import type { DetailTarget } from '../DetailModal';

export interface RelationshipExplorerVizProps {
  hub: HubIndex;
  shows: ShowMeta[];
  relationships: RelationshipCatalog;
  loadedShow: ShowDataset | null;
  activeUniverse?: ActiveUniverseFilter;
  onOpenDetail: (target: DetailTarget) => void;
  onSelectShow?: (showId: ShowId) => void;
}

const RELATION_FILTERS: ReadonlyArray<{ id: RelationshipType | 'all'; labelKo: string }> = [
  { id: 'all', labelKo: '전체 연결' },
  { id: 'pd_lineage', labelKo: 'PD 계보' },
  { id: 'spinoff_direct', labelKo: '직계 외전' },
  { id: 'cast_bridge', labelKo: '출연진 가교' },
  { id: 'genre_twin', labelKo: '장르 쌍둥이' },
  { id: 'format_dna', labelKo: '포맷 연결' },
];

const SVG_W = 880;
const SVG_H = 440;

const SHOW_ANCHORS: Record<ShowId, { x: number; y: number }> = {
  // Top-left: 지상파 레전드
  mudo: { x: 108, y: 102 },
  '1n2d': { x: 280, y: 80 },
  running_man: { x: 204, y: 168 },
  // Top-right: 두뇌 · 추리
  the_genius: { x: 562, y: 82 },
  great_escape: { x: 742, y: 112 },
  crime_scene: { x: 730, y: 204 },
  // Bottom-left: 나영석 유니버스
  njttw: { x: 120, y: 294 },
  kangs_kitchen: { x: 112, y: 382 },
  game_caterers: { x: 284, y: 292 },
  earth_arcade: { x: 282, y: 382 },
  // Bottom-right: 토크 · 교실
  you_quiz: { x: 568, y: 320 },
  knowing_bros: { x: 742, y: 356 },
};

const UNIVERSE_ZONES = [
  {
    id: 'terrestrial_legends' as const,
    x: 24,
    y: 18,
    w: 360,
    h: 192,
    labelX: 38,
    labelY: 38,
  },
  {
    id: 'brain_mystery' as const,
    x: 470,
    y: 18,
    w: 386,
    h: 222,
    labelX: 486,
    labelY: 38,
  },
  {
    id: 'na_pd_universe' as const,
    x: 24,
    y: 226,
    w: 360,
    h: 196,
    labelX: 38,
    labelY: 246,
  },
  {
    id: 'talk_classroom' as const,
    x: 470,
    y: 256,
    w: 386,
    h: 166,
    labelX: 486,
    labelY: 276,
  },
];

function buildCurvedPath(fromId: ShowId, toId: ShowId, idx: number): {
  d: string;
  midX: number;
  midY: number;
} {
  const a = SHOW_ANCHORS[fromId];
  const b = SHOW_ANCHORS[toId];
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.max(1, Math.hypot(dx, dy));
  const sign = idx % 2 === 0 ? 1 : -1;
  const bow = Math.min(44, Math.max(16, dist * 0.14)) * sign;
  const cx = (a.x + b.x) / 2 + (-dy / dist) * bow;
  const cy = (a.y + b.y) / 2 + (dx / dist) * bow;
  const midX = 0.25 * a.x + 0.5 * cx + 0.25 * b.x;
  const midY = 0.25 * a.y + 0.5 * cy + 0.25 * b.y;
  return {
    d: `M${a.x} ${a.y} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${b.x} ${b.y}`,
    midX,
    midY,
  };
}

export function RelationshipExplorerViz({
  shows,
  relationships,
  loadedShow,
  activeUniverse = 'all',
  onOpenDetail,
  onSelectShow,
}: RelationshipExplorerVizProps) {
  const [relationFilter, setRelationFilter] = useState<RelationshipType | 'all'>('all');
  const [focusedShowId, setFocusedShowId] = useState<ShowId | null>(
    () => loadedShow?.show_id ?? null
  );
  const [selectedRelId, setSelectedRelId] = useState<string | null>(null);

  useEffect(() => {
    if (loadedShow) {
      setFocusedShowId(loadedShow.show_id);
      setSelectedRelId(null);
    } else {
      setFocusedShowId(null);
      setSelectedRelId(null);
    }
  }, [loadedShow?.show_id]);

  const countsByType = useMemo(
    () => getRelationshipCountByType(relationships),
    [relationships]
  );

  const visibleRelationships = useMemo(() => {
    return filterShowRelationships(relationships, {
      relationType: relationFilter,
      showId: focusedShowId,
      universeId: !focusedShowId && activeUniverse !== 'all' ? activeUniverse : 'all',
    });
  }, [activeUniverse, focusedShowId, relationFilter, relationships]);

  const fallbackAllByType = useMemo(() => {
    return filterShowRelationships(relationships, {
      relationType: relationFilter,
    });
  }, [relationFilter, relationships]);

  const displayedRelationships =
    visibleRelationships.length > 0 ? visibleRelationships : fallbackAllByType;

  const activeRelationship: ShowRelationship | null = useMemo(() => {
    if (selectedRelId) {
      const exact = displayedRelationships.find((r) => r.id === selectedRelId);
      if (exact) return exact;
      const globalExact = relationships.relationships.find((r) => r.id === selectedRelId);
      if (globalExact) return globalExact;
    }
    return displayedRelationships[0] ?? relationships.relationships[0] ?? null;
  }, [displayedRelationships, relationships.relationships, selectedRelId]);

  const connectedShowSet = useMemo(() => {
    const set = new Set<ShowId>();
    if (focusedShowId) {
      set.add(focusedShowId);
      for (const rel of displayedRelationships) {
        set.add(rel.from_show_id);
        set.add(rel.to_show_id);
      }
    } else if (activeRelationship) {
      set.add(activeRelationship.from_show_id);
      set.add(activeRelationship.to_show_id);
    }
    return set;
  }, [activeRelationship, displayedRelationships, focusedShowId]);

  const totalCount = relationships.relationships.length;

  return (
    <div data-testid="atlas-relationship-explorer" className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5 max-w-[780px]">
          <p className="text-[11px] font-bold tracking-[0.14em] uppercase text-[#808080] tabular-nums">
            03 · SHOW LINEAGE &amp; UNIVERSE CONNECTIONS · {totalCount} LINKS
          </p>
          <h3 className="text-[18px] sm:text-[22px] font-black text-[#F5F2EB] tracking-tight leading-snug break-keep">
            {loadedShow
              ? `${resolveShowShortTitle(loadedShow.show_id, shows)} 연결 계보 & 세계관 관계도`
              : '03 12대 예능 연결 계보 & 세계관 관계도'}
          </h3>
          <p className="text-[13px] text-[#B3B3B3] leading-relaxed break-keep">
            직계 외전·PD 계보·출연진 가교·장르 쌍둥이·포맷 연결로 4개 유니버스와 12개 프로그램이 어떻게 맞물려 이어지는지 탐색하고, 다리 회차로 바로 이동합니다.
          </p>
        </div>

        {focusedShowId && !loadedShow && (
          <button
            type="button"
            onClick={() => {
              setFocusedShowId(null);
              setSelectedRelId(null);
            }}
            className="self-start lg:self-auto min-h-[34px] px-3 rounded-[4px] bg-[#242424] hover:bg-[#323232] border border-white/12 text-[12px] font-bold text-[#F5F2EB] cursor-pointer whitespace-nowrap"
          >
            전체 12예능 관계 보기
          </button>
        )}
      </div>

      {/* Filter pills */}
      <div
        role="group"
        aria-label="연결 성격 필터"
        className="flex flex-wrap items-center gap-1.5"
      >
        {RELATION_FILTERS.map((opt) => {
          const isSelected = relationFilter === opt.id;
          const count = opt.id === 'all' ? totalCount : countsByType[opt.id];
          const color =
            opt.id === 'all' ? '#E50914' : RELATIONSHIP_TYPE_META[opt.id].color;
          return (
            <button
              key={opt.id}
              type="button"
              data-testid={`rel-filter-${opt.id}`}
              aria-pressed={isSelected}
              onClick={() => {
                setRelationFilter(opt.id);
                setSelectedRelId(null);
              }}
              className={`min-h-[32px] px-3 rounded-full text-[12px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap border ${
                isSelected
                  ? 'bg-[#F5F2EB] border-[#F5F2EB] text-[#141414]'
                  : 'bg-[#181818] border-white/10 text-[#B3B3B3] hover:bg-[#242424] hover:text-white'
              }`}
            >
              {opt.id !== 'all' && (
                <span
                  aria-hidden="true"
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: color }}
                />
              )}
              <span>{opt.labelKo}</span>
              <span className="text-[11px] opacity-75 tabular-nums">({count})</span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Interactive Universe & Relationship Map */}
        <div className="lg:col-span-7 bg-[#0E0E0E] border border-[rgba(245,242,235,0.12)] rounded-[6px] p-2.5 sm:p-3 flex flex-col justify-between gap-3">
          <svg
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            role="img"
            aria-label="4개 유니버스와 12대 예능 세계관 관계도"
            className="w-full h-auto select-none block"
          >
            {/* 4 Universe Zones */}
            {UNIVERSE_ZONES.map((zone) => {
              const uMeta = resolveUniverseMeta(zone.id, relationships);
              const isZoneActive =
                activeUniverse === 'all' || activeUniverse === zone.id;
              return (
                <g key={zone.id} opacity={isZoneActive ? 1 : 0.45}>
                  <rect
                    x={zone.x}
                    y={zone.y}
                    width={zone.w}
                    height={zone.h}
                    rx={8}
                    fill="#141414"
                    fillOpacity={0.85}
                    stroke={uMeta.accent_color}
                    strokeOpacity={activeUniverse === zone.id ? 0.55 : 0.22}
                    strokeWidth={1.2}
                    strokeDasharray="4 3"
                  />
                  <text
                    x={zone.labelX}
                    y={zone.labelY}
                    fill={uMeta.accent_color}
                    fontSize={11}
                    fontWeight={800}
                    className="pointer-events-none"
                  >
                    {uMeta.short_title}
                  </text>
                </g>
              );
            })}

            {/* Connection Curves */}
            {displayedRelationships.map((rel, idx) => {
              const isSelected = activeRelationship?.id === rel.id;
              const typeMeta = RELATIONSHIP_TYPE_META[rel.relation_type];
              const { d } = buildCurvedPath(rel.from_show_id, rel.to_show_id, idx);
              const touchesFocus =
                !focusedShowId ||
                rel.from_show_id === focusedShowId ||
                rel.to_show_id === focusedShowId;

              return (
                <g key={rel.id}>
                  {/* Wide invisible hit target */}
                  <path
                    d={d}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={14}
                    role="button"
                    tabIndex={0}
                    aria-label={`${rel.relation_label_ko}: ${rel.title_ko}`}
                    onClick={() => setSelectedRelId(rel.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedRelId(rel.id);
                      }
                    }}
                    className="cursor-pointer focus:outline-none"
                  />
                  <path
                    d={d}
                    fill="none"
                    data-testid={`rel-link-${rel.id}`}
                    stroke={typeMeta.color}
                    strokeWidth={isSelected ? 3.2 : touchesFocus ? 1.8 : 1.1}
                    strokeOpacity={isSelected ? 1 : touchesFocus ? 0.58 : 0.22}
                    strokeDasharray={
                      rel.relation_type === 'format_dna' ? '4 3' : undefined
                    }
                    className="pointer-events-none transition-opacity"
                  />
                </g>
              );
            })}

            {/* 12 Show Station Anchors */}
            {ORDERED_SHOW_IDS.map((showId) => {
              const pos = SHOW_ANCHORS[showId];
              const meta = shows.find((s) => s.show_id === showId);
              const fb = SHOW_FALLBACK_META[showId];
              const label = meta?.short_title ?? fb.shortTitle;
              const accent = meta?.accent_color ?? fb.accentColor;
              const isFocused = focusedShowId === showId;
              const isHighlighted =
                isFocused ||
                connectedShowSet.has(showId) ||
                activeUniverse === SHOW_UNIVERSE_BY_ID[showId];

              const pillW = Math.max(92, label.length * 12 + 28);
              const pillH = 30;

              return (
                <g
                  key={showId}
                  data-testid={`rel-show-${showId}`}
                  role="button"
                  tabIndex={0}
                  aria-pressed={isFocused}
                  aria-label={`${label} 연결 관계 보기`}
                  onClick={() => {
                    setFocusedShowId((prev) =>
                      prev === showId && !loadedShow ? null : showId
                    );
                    setSelectedRelId(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setFocusedShowId((prev) =>
                        prev === showId && !loadedShow ? null : showId
                      );
                      setSelectedRelId(null);
                    }
                  }}
                  className="cursor-pointer focus:outline-none"
                  opacity={
                    focusedShowId
                      ? isHighlighted
                        ? 1
                        : 0.35
                      : activeUniverse !== 'all'
                        ? activeUniverse === SHOW_UNIVERSE_BY_ID[showId] ||
                          connectedShowSet.has(showId)
                          ? 1
                          : 0.45
                        : 1
                  }
                >
                  <rect
                    x={pos.x - pillW / 2}
                    y={pos.y - pillH / 2}
                    width={pillW}
                    height={pillH}
                    rx={6}
                    fill={isFocused ? '#F5F2EB' : '#1B1B1B'}
                    stroke={isFocused ? '#FFFFFF' : accent}
                    strokeWidth={isFocused ? 2.2 : 1.3}
                  />
                  <circle
                    cx={pos.x - pillW / 2 + 11}
                    cy={pos.y}
                    r={3.5}
                    fill={accent}
                    className="pointer-events-none"
                  />
                  <text
                    x={pos.x + 6}
                    y={pos.y + 4.5}
                    textAnchor="middle"
                    fill={isFocused ? '#141414' : '#F5F2EB'}
                    fontSize={12}
                    fontWeight={800}
                    className="pointer-events-none"
                  >
                    {label}
                  </text>
                </g>
              );
            })}
          </svg>

          {/* Compact relationship list pills for quick touch & keyboard access (wrapped on desktop so all 15 links are visible) */}
          <div
            role="list"
            aria-label="연결 계보 목록"
            className="flex items-center sm:flex-wrap gap-1.5 overflow-x-auto sm:overflow-visible no-scrollbar pt-2 border-t border-white/8"
          >
            {displayedRelationships.map((rel) => {
              const isSelected = activeRelationship?.id === rel.id;
              const typeMeta = RELATIONSHIP_TYPE_META[rel.relation_type];
              const fromShort = resolveShowShortTitle(rel.from_show_id, shows);
              const toShort = resolveShowShortTitle(rel.to_show_id, shows);
              return (
                <button
                  key={`pill-${rel.id}`}
                  type="button"
                  data-testid={`rel-item-${rel.id}`}
                  aria-pressed={isSelected}
                  onClick={() => setSelectedRelId(rel.id)}
                  className={`shrink-0 px-2.5 py-1.5 rounded-[4px] text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap border ${
                    isSelected
                      ? 'bg-[#F5F2EB] border-[#F5F2EB] text-[#141414]'
                      : 'bg-[#181818] border-white/10 text-[#D2D2D2] hover:bg-[#232323]'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: typeMeta.color }}
                  />
                  <span>
                    {fromShort} {rel.bidirectional ? '↔' : '→'} {toShort}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Editorial Inspector Panel */}
        <div
          data-testid="rel-inspector"
          className="lg:col-span-5 bg-[#161616] border border-[rgba(245,242,235,0.12)] rounded-[6px] p-4 sm:p-5 flex flex-col justify-between gap-4"
        >
          {activeRelationship ? (
            <>
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] text-[11px] font-extrabold border border-white/10"
                    style={{
                      backgroundColor:
                        RELATIONSHIP_TYPE_META[activeRelationship.relation_type]?.softBg,
                      color: RELATIONSHIP_TYPE_META[activeRelationship.relation_type]?.color,
                    }}
                  >
                    <GitBranch className="w-3.5 h-3.5 shrink-0" />
                    <span>{activeRelationship.relation_label_ko}</span>
                  </span>

                  <span className="text-[11px] font-bold text-[#F5C518] tabular-nums">
                    연결 강도 {'★'.repeat(Math.max(1, Math.min(5, activeRelationship.strength)))}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectShow?.(activeRelationship.from_show_id)}
                    className="cursor-pointer hover:opacity-85 transition-opacity"
                  >
                    <ShowBadgePill
                      showId={activeRelationship.from_show_id}
                      label={resolveShowShortTitle(activeRelationship.from_show_id, shows)}
                      size="md"
                    />
                  </button>
                  <span className="text-[#808080] font-bold text-[13px]">
                    {activeRelationship.bidirectional ? '↔' : '→'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectShow?.(activeRelationship.to_show_id)}
                    className="cursor-pointer hover:opacity-85 transition-opacity"
                  >
                    <ShowBadgePill
                      showId={activeRelationship.to_show_id}
                      label={resolveShowShortTitle(activeRelationship.to_show_id, shows)}
                      size="md"
                    />
                  </button>
                </div>

                <div className="space-y-1.5">
                  <h4 className="text-[16px] sm:text-[18px] font-black text-[#F5F2EB] leading-snug break-keep">
                    {activeRelationship.title_ko}
                  </h4>
                  <p
                    data-testid="rel-meaning-ko"
                    className="text-[13px] text-[#D2D2D2] leading-relaxed break-keep"
                  >
                    {activeRelationship.meaning_ko}
                  </p>
                </div>

                {activeRelationship.shared_people.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-white/8">
                    <div className="flex items-center gap-1.5 text-[11.5px] font-bold text-[#808080]">
                      <Users className="w-3.5 h-3.5" />
                      <span>공통 출연진·제작진</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {activeRelationship.shared_people.map((person) => (
                        <span
                          key={person}
                          className="px-2 py-0.5 rounded-[4px] bg-[#222222] border border-white/10 text-[11.5px] font-semibold text-[#F5F2EB]"
                        >
                          {person}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {activeRelationship.bridge_episodes.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-white/8">
                    <div className="flex items-center gap-1.5 text-[11.5px] font-bold text-[#808080]">
                      <Sparkles className="w-3.5 h-3.5 text-[#F5C518]" />
                      <span>다리 회차 (클릭하여 바로 상세·재생)</span>
                    </div>

                    <div className="space-y-2">
                      {activeRelationship.bridge_episodes.map((br) => (
                        <button
                          key={`${br.show_id}-${br.episode_id}`}
                          type="button"
                          data-testid={`rel-bridge-${br.show_id}-${br.episode_id}`}
                          onClick={() =>
                            onOpenDetail({
                              showId: br.show_id,
                              episodeId: br.episode_id,
                              previewTitle: br.title_ko,
                              specialId: br.special_id,
                            })
                          }
                          className="w-full text-left p-2.5 rounded-[5px] bg-[#1F1F1F] hover:bg-[#292929] border border-white/10 hover:border-white/25 transition-colors flex items-center justify-between gap-2.5 cursor-pointer"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <ShowBadgePill
                                showId={br.show_id}
                                label={resolveShowShortTitle(br.show_id, shows)}
                                size="sm"
                              />
                              <span className="text-[11px] font-semibold text-[#F5C518]">
                                {br.role_ko}
                              </span>
                            </div>
                            <p className="text-[13px] font-bold text-white truncate">
                              {br.title_ko}
                            </p>
                          </div>
                          <span className="shrink-0 inline-flex items-center gap-1 text-[11px] font-bold text-[#E5E5E5]">
                            <Info className="w-3.5 h-3.5" />
                            <ArrowRight className="w-3.5 h-3.5 text-[#E50914]" />
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-white/8 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-[#808080]">소속 유니버스</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <UniverseBadgePill
                    universeId={SHOW_UNIVERSE_BY_ID[activeRelationship.from_show_id]}
                    size="sm"
                  />
                  {SHOW_UNIVERSE_BY_ID[activeRelationship.from_show_id] !==
                    SHOW_UNIVERSE_BY_ID[activeRelationship.to_show_id] && (
                    <UniverseBadgePill
                      universeId={SHOW_UNIVERSE_BY_ID[activeRelationship.to_show_id]}
                      size="sm"
                    />
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="py-12 text-center space-y-2">
              <p className="text-[14px] font-bold text-[#F5F2EB]">
                선택한 조건의 연결 계보가 없습니다.
              </p>
              <p className="text-[12px] text-[#808080]">
                상단 연결 필터를 &lsquo;전체 연결&rsquo;로 바꾸어 12대 예능 계보를 살펴보세요.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* 4-Universe Summary Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
        {ORDERED_UNIVERSE_IDS.map((uId) => {
          const meta = resolveUniverseMeta(uId, relationships);
          return (
            <div
              key={uId}
              className="rounded-[5px] bg-[#161616] border border-white/8 p-3 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <UniverseBadgePill universeId={uId} label={meta.title_ko} size="sm" />
                <span className="text-[11px] text-[#808080] tabular-nums">
                  {meta.show_ids.length}개 예능
                </span>
              </div>
              <p className="text-[11.5px] text-[#B3B3B3] leading-relaxed line-clamp-2 break-keep">
                {meta.core_dna}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default RelationshipExplorerViz;
