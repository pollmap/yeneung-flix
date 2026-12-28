import { useEffect, useState } from 'react';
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
  UNIFIED_END_YEAR,
  UNIFIED_START_YEAR,
  isAtlasPlayableStatus,
} from '../../lib/atlasVizData';
import {
  ORDERED_UNIVERSE_IDS,
  SHOW_FALLBACK_META,
  UNIVERSE_META,
  getShowIdsInUniverse,
  resolveUniverseMeta,
} from '../../lib/formatters';
import { getCachedHubSync } from '../../lib/unifiedDataLoader';
import { TemporalStreamMatrix } from './TemporalStreamMatrix';
import { DnaRadarViz } from './DnaRadarViz';
import { RelationshipExplorerViz } from './RelationshipExplorerViz';
import { MultidimExplorerViz } from './MultidimExplorerViz';
import { LineageContactAtlas } from './LineageContactAtlas';
import type { DetailTarget } from '../DetailModal';

export interface UnifiedAtlasSectionProps {
  hub: HubIndex;
  shows: ShowMeta[];
  relationships?: RelationshipCatalog | null;
  loadedShow: ShowDataset | null;
  activeUniverse?: ActiveUniverseFilter;
  urlMode: YouTubeUrlMode;
  onOpenDetail: (target: DetailTarget) => void;
  onOpenQueueSheet: (plan: YouTubeLinkPlan, title: string) => void;
  onSelectYearFilter: (showId: ShowId, year: number) => void;
  onSelectShow?: (showId: ShowId) => void;
}

const CHAPTER_NAV_ITEMS = [
  { id: 'atlas-sec-stream', num: '01', label: '21년 연대기 (2005–2026)' },
  { id: 'atlas-sec-radar', num: '02', label: '12대 예능 DNA 레이더' },
  { id: 'atlas-sec-relationships', num: '03', label: '연결 계보 · 세계관 관계도' },
  { id: 'atlas-sec-explorer', num: '04', label: '4차원 탐색기 · 35mm 스틸' },
] as const;

export function UnifiedAtlasSection({
  hub,
  shows,
  relationships,
  loadedShow,
  activeUniverse = 'all',
  urlMode,
  onOpenDetail,
  onOpenQueueSheet,
  onSelectYearFilter,
  onSelectShow,
}: UnifiedAtlasSectionProps) {
  const [activeChapterId, setActiveChapterId] = useState<string>('atlas-sec-stream');

  const resolvedRelationships: RelationshipCatalog =
    relationships ??
    getCachedHubSync()?.relationships ?? {
      generated_at: '',
      universes: ORDERED_UNIVERSE_IDS.map((id) => UNIVERSE_META[id]),
      relationships: [],
      cross_formats: [],
    };

  useEffect(() => {
    if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') {
      return;
    }

    const targets = CHAPTER_NAV_ITEMS.map((item) => document.getElementById(item.id)).filter(
      (el): el is HTMLElement => Boolean(el)
    );
    if (targets.length === 0) return;

    const visibleRatios = new Map<string, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            visibleRatios.set(entry.target.id, entry.intersectionRatio);
          } else {
            visibleRatios.delete(entry.target.id);
          }
        }
        if (visibleRatios.size > 0) {
          let bestId = '';
          let bestRatio = -1;
          for (const item of CHAPTER_NAV_ITEMS) {
            const ratio = visibleRatios.get(item.id);
            if (ratio !== undefined && ratio > bestRatio) {
              bestRatio = ratio;
              bestId = item.id;
            }
          }
          if (bestId) {
            setActiveChapterId(bestId);
          }
        }
      },
      {
        rootMargin: '-18% 0px -55% 0px',
        threshold: [0.05, 0.25, 0.5],
      }
    );

    for (const el of targets) {
      observer.observe(el);
    }

    return () => {
      observer.disconnect();
    };
  }, []);

  const scopedShows =
    !loadedShow && activeUniverse !== 'all'
      ? shows.filter((s) =>
          getShowIdsInUniverse(activeUniverse, shows, resolvedRelationships).includes(s.show_id)
        )
      : shows;

  const totalEpisodes = loadedShow
    ? loadedShow.episodes.length
    : scopedShows.reduce((sum, s) => sum + s.episode_count, 0);
  const totalSpecials = loadedShow
    ? loadedShow.specials.length
    : scopedShows.reduce((sum, s) => sum + s.special_count, 0);
  const playableTotal = loadedShow
    ? loadedShow.episodes.filter((ep) => isAtlasPlayableStatus(ep.youtube.availability_status))
        .length
    : scopedShows.reduce((sum, s) => sum + s.playable_count, 0);

  const showMeta = loadedShow
    ? shows.find((s) => s.show_id === loadedShow.show_id)
    : undefined;
  const fallbackMeta = loadedShow ? SHOW_FALLBACK_META[loadedShow.show_id] : undefined;
  const universeMeta =
    !loadedShow && activeUniverse !== 'all'
      ? resolveUniverseMeta(activeUniverse, resolvedRelationships)
      : null;

  const handleJump = (sectionId: string) => {
    setActiveChapterId(sectionId);
    const el = document.getElementById(sectionId);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <section
      aria-label="예능플릭스 통합 아틀라스 2005–2026"
      data-testid="unified-atlas-section"
      className="scroll-mt-16 md:scroll-mt-20 border-t border-[rgba(245,242,235,0.12)] bg-[#141414] mt-4"
    >
      <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-10 pt-8 sm:pt-10 pb-6">
        <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-2 max-w-[780px]">
            <p className="text-[11px] font-bold tracking-[0.18em] uppercase text-[#E50914] tabular-nums">
              {loadedShow
                ? `${showMeta?.short_title ?? fallbackMeta?.shortTitle} ATLAS · ${showMeta?.years_label ?? fallbackMeta?.yearsLabel}`
                : universeMeta
                  ? `${universeMeta.short_title} UNIVERSE ATLAS · ${UNIFIED_START_YEAR}–${UNIFIED_END_YEAR}`
                  : `YENEUNGFLIX UNIFIED ATLAS · ${UNIFIED_START_YEAR}–${UNIFIED_END_YEAR}`}
            </p>
            <h2 className="text-[22px] sm:text-[28px] lg:text-[32px] font-black text-[#F5F2EB] tracking-tight leading-[1.18] break-keep">
              {loadedShow
                ? `${showMeta?.title_ko ?? fallbackMeta?.titleKo} ${totalEpisodes}화 · ${totalSpecials}개 특집 아카이브 아틀라스`
                : universeMeta
                  ? `${universeMeta.title_ko} ${totalEpisodes.toLocaleString()}화 · ${totalSpecials.toLocaleString()}개 특집 아틀라스`
                  : `21년의 한국 예능 ${totalEpisodes.toLocaleString()}화 · ${totalSpecials.toLocaleString()}개 특집 통합 아틀라스`}
            </h2>
            <p className="text-[13.5px] sm:text-[14.5px] text-[#B3B3B3] leading-relaxed break-keep">
              {loadedShow
                ? '연도별 방영 궤적과 전 회차 편성 매트릭스, 6축 DNA 레이더, 연결 계보, 4차원 탐색기와 35mm 스틸 시트를 한 화면에서 탐색합니다.'
                : universeMeta
                  ? `${universeMeta.meaning_ko} ${universeMeta.core_dna}`
                  : '4개 유니버스 · 12대 한국 레전드 예능의 연대기·콘텐츠 DNA·세계관 연결 계보·스케일 분포·35mm 스틸을 네 가지 에디토리얼 차트로 펼칩니다.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[12px] text-[#808080] tabular-nums shrink-0">
            <div>
              <span className="block text-[10px] uppercase tracking-[0.12em]">수집 회차</span>
              <strong className="text-[18px] font-black text-[#F5F2EB]">
                {totalEpisodes.toLocaleString()}화
              </strong>
            </div>
            <div>
              <span className="block text-[10px] uppercase tracking-[0.12em]">특집·아크</span>
              <strong className="text-[18px] font-black text-[#F5F2EB]">
                {totalSpecials.toLocaleString()}편
              </strong>
            </div>
            <div>
              <span className="block text-[10px] uppercase tracking-[0.12em]">공식 재생</span>
              <strong className="text-[18px] font-black text-[#46D369]">
                {playableTotal.toLocaleString()}화
              </strong>
            </div>
          </div>
        </header>
      </div>

      <nav
        aria-label="아틀라스 장 이동"
        className="md:sticky md:top-16 z-20 bg-[#141414]/95 backdrop-blur-sm border-t border-b border-[rgba(245,242,235,0.10)]"
      >
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-10">
          <div className="flex items-center gap-1 sm:gap-2 overflow-x-auto no-scrollbar py-2">
            {CHAPTER_NAV_ITEMS.map((item) => {
              const isActive = activeChapterId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleJump(item.id)}
                  className={`shrink-0 px-3 py-1.5 rounded-[3px] text-[12px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                    isActive
                      ? 'bg-[#F5F2EB] text-[#141414]'
                      : 'text-[#B3B3B3] hover:text-[#F5F2EB] hover:bg-[#1C1C1C]'
                  }`}
                >
                  <span className={isActive ? 'text-[#E50914]' : 'text-[#808080]'}>
                    {item.num}
                  </span>
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </nav>

      <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-10">
        <div id="atlas-sec-stream" className="scroll-mt-20 md:scroll-mt-32 py-8 sm:py-10">
          <TemporalStreamMatrix
            hub={hub}
            shows={shows}
            loadedShow={loadedShow}
            activeUniverse={activeUniverse}
            relationships={resolvedRelationships}
            urlMode={urlMode}
            onOpenDetail={onOpenDetail}
            onOpenQueueSheet={onOpenQueueSheet}
            onSelectYearFilter={onSelectYearFilter}
          />
        </div>

        <div
          id="atlas-sec-radar"
          className="scroll-mt-20 md:scroll-mt-32 py-8 sm:py-10 border-t border-[rgba(245,242,235,0.10)]"
        >
          <DnaRadarViz
            hub={hub}
            shows={shows}
            loadedShow={loadedShow}
            activeUniverse={activeUniverse}
            relationships={resolvedRelationships}
            urlMode={urlMode}
            onOpenDetail={onOpenDetail}
            onOpenQueueSheet={onOpenQueueSheet}
          />
        </div>

        <div
          id="atlas-sec-relationships"
          className="scroll-mt-20 md:scroll-mt-32 py-8 sm:py-10 border-t border-[rgba(245,242,235,0.10)]"
        >
          <RelationshipExplorerViz
            hub={hub}
            shows={shows}
            relationships={resolvedRelationships}
            loadedShow={loadedShow}
            activeUniverse={activeUniverse}
            onOpenDetail={onOpenDetail}
            onSelectShow={onSelectShow}
          />
        </div>

        <div
          id="atlas-sec-explorer"
          className="scroll-mt-20 md:scroll-mt-32 py-8 sm:py-10 border-t border-[rgba(245,242,235,0.10)] space-y-10"
        >
          <MultidimExplorerViz
            hub={hub}
            shows={shows}
            loadedShow={loadedShow}
            activeUniverse={activeUniverse}
            relationships={resolvedRelationships}
            urlMode={urlMode}
            onOpenDetail={onOpenDetail}
            onOpenQueueSheet={onOpenQueueSheet}
          />

          <LineageContactAtlas
            hub={hub}
            shows={shows}
            loadedShow={loadedShow}
            activeUniverse={activeUniverse}
            relationships={resolvedRelationships}
            urlMode={urlMode}
            onOpenDetail={onOpenDetail}
            onOpenQueueSheet={onOpenQueueSheet}
          />
        </div>

        <footer className="py-5 border-t border-[rgba(245,242,235,0.10)] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#808080]">
          <span>
            자료: MBC·KBS·tvN·JTBC·SBS 공식 방영 목록 &amp; 공식 YouTube 채널 (올끌·KBS Entertain·디글·채널십오야·유 퀴즈 온 더 튜브·JTBC Voyage·SBS Catch)
          </span>
          <span className="tabular-nums">2005.04.23 – 2026</span>
        </footer>
      </div>
    </section>
  );
}

export default UnifiedAtlasSection;
