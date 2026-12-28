import { useEffect, useMemo, useState } from 'react';
import { Info, Play } from 'lucide-react';
import type {
  ActiveUniverseFilter,
  HubIndex,
  RelationshipCatalog,
  ShowDataset,
  ShowMeta,
  YouTubeLinkPlan,
  YouTubeUrlMode,
} from '../../types/archive';
import { buildUnifiedContactSheet } from '../../lib/atlasVizData';
import { resolveShowShortTitle, resolveUniverseMeta } from '../../lib/formatters';
import { buildEpisodeLinkPlan, buildHubUnitPlan } from '../../lib/youtubeLinker';
import { CrossFormatBadge } from '../BrandAssets';
import { ThumbnailImage } from '../ThumbnailImage';
import type { DetailTarget } from '../DetailModal';

export interface LineageContactAtlasProps {
  hub: HubIndex;
  shows: ShowMeta[];
  loadedShow: ShowDataset | null;
  activeUniverse?: ActiveUniverseFilter;
  relationships?: RelationshipCatalog | null;
  urlMode: YouTubeUrlMode;
  onOpenDetail: (target: DetailTarget) => void;
  onOpenQueueSheet: (plan: YouTubeLinkPlan, title: string) => void;
}

export function LineageContactAtlas({
  hub,
  shows,
  loadedShow,
  activeUniverse = 'all',
  relationships = null,
  urlMode,
  onOpenDetail,
  onOpenQueueSheet,
}: LineageContactAtlasProps) {
  const [selectedEraId, setSelectedEraId] = useState<string>('all');

  useEffect(() => {
    setSelectedEraId('all');
  }, [loadedShow?.show_id]);

  const contactSheet = useMemo(
    () =>
      buildUnifiedContactSheet(hub, loadedShow, {
        eraId: selectedEraId === 'all' ? undefined : selectedEraId,
        limit: 12,
        activeUniverse,
        shows,
        relationships,
      }),
    [activeUniverse, hub, loadedShow, relationships, selectedEraId, shows]
  );

  const hubUnitLookup = useMemo(
    () => [
      ...(hub.top10_units ?? []),
      ...(hub.hero_candidates ?? []),
      ...(hub.themed_rails ?? []).flatMap((r) => r.items),
      ...(hub.atlas_overview?.contact_sheet ?? []),
    ],
    [hub]
  );

  const activeUniverseMeta =
    activeUniverse !== 'all' ? resolveUniverseMeta(activeUniverse, relationships) : null;

  return (
    <div data-testid="atlas-contact-sheet" className="space-y-4 pt-2">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div className="space-y-1">
          <h4 className="text-[16px] sm:text-[18px] font-extrabold text-[#F5F2EB] tracking-tight">
            35mm 스틸 컨택트 시트 ({contactSheet.length}컷)
          </h4>
          <p className="text-[12px] text-[#808080] break-keep">
            {loadedShow
              ? `${resolveShowShortTitle(loadedShow.show_id, shows)} 시즌·기수를 고르면 대표 장면 ${contactSheet.length}컷을 시간순 필름 시트로 펼쳐 봅니다.`
              : activeUniverseMeta
                ? `${activeUniverseMeta.short_title} 유니버스의 대표 장면을 35mm 필름 시트로 펼쳐 봅니다.`
                : '12대 예능을 대표하는 각 프로그램별 시그니처 12컷을 35mm 필름 시트로 펼쳐 봅니다.'}
          </p>
        </div>

        {loadedShow && loadedShow.eras.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              aria-pressed={selectedEraId === 'all'}
              onClick={() => setSelectedEraId('all')}
              className={`shrink-0 px-2.5 py-1.5 rounded-[3px] text-[11.5px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                selectedEraId === 'all'
                  ? 'bg-[#F5F2EB] text-[#141414]'
                  : 'border border-[rgba(245,242,235,0.12)] text-[#B3B3B3] hover:text-[#F5F2EB]'
              }`}
            >
              전체
            </button>
            {loadedShow.eras.map((era) => {
              const isSelected = selectedEraId === era.era_id;
              return (
                <button
                  key={era.era_id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedEraId(era.era_id)}
                  className={`shrink-0 px-2.5 py-1.5 rounded-[3px] text-[11.5px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    isSelected
                      ? 'bg-[#E50914] text-white'
                      : 'border border-[rgba(245,242,235,0.12)] text-[#B3B3B3] hover:text-[#F5F2EB]'
                  }`}
                >
                  {era.short_label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="bg-[#0D0D0D] border-t border-b border-[rgba(245,242,235,0.14)] p-2.5 sm:p-3.5">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {contactSheet.map((item, idx) => {
            const matchingHubUnit = !item.episode
              ? hubUnitLookup.find(
                  (u) =>
                    u.show_id === item.showId &&
                    (u.id === item.id || u.entry_episode_id === item.entryEpisodeId)
                )
              : undefined;
            const matchingRandomCard =
              !item.episode && !matchingHubUnit
                ? (hub.random_pool ?? []).find(
                    (r) =>
                      r.show_id === item.showId &&
                      (r.id === item.id || r.entry_episode_id === item.entryEpisodeId)
                  )
                : undefined;
            const plan = item.episode
              ? buildEpisodeLinkPlan(item.episode, { urlMode })
              : (buildHubUnitPlan({
                  titleKo: item.titleKo,
                  videoIds: matchingHubUnit?.video_ids,
                  playlistId: matchingHubUnit?.playlist_id,
                  watchVideoId: matchingRandomCard?.watch_video_id,
                  availabilityStatus: item.availabilityStatus,
                  urlMode,
                }) ?? null);
            const year = (item.airDate || item.yearLabel).slice(0, 4);
            const frameNo = `#${String(idx + 1).padStart(2, '0')}`;
            const showShort = resolveShowShortTitle(item.showId, shows);

            const target: DetailTarget = {
              showId: item.showId,
              episodeId: item.entryEpisodeId,
              previewTitle: item.titleKo,
              specialId: item.specialId,
            };

            return (
              <article
                key={`${item.showId}-${item.id}`}
                className="group bg-[#141414] border border-[rgba(245,242,235,0.08)] hover:border-[rgba(245,242,235,0.28)] transition-colors flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between px-2 py-1 border-b border-[rgba(245,242,235,0.08)] bg-[#0A0A0A] text-[10px] text-[#808080] font-mono tabular-nums">
                    <span className="font-bold text-[#F5C518]">{frameNo}</span>
                    <span className="text-[#B3B3B3] font-sans font-bold truncate px-1">
                      {showShort}
                    </span>
                    <span>{year}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenDetail(target)}
                    aria-label={`${item.titleKo} 상세 보기`}
                    className="w-full block text-left focus:outline-none cursor-pointer relative"
                  >
                    <ThumbnailImage
                      thumbnailUrl={item.thumbnailUrl}
                      hqThumbnailUrl={item.hqThumbnailUrl}
                      alt={item.titleKo}
                      badge={showShort}
                      placeholderTitle={item.titleKo}
                      placeholderSubtitle={item.airDate}
                      showId={item.showId}
                      crossFormatId={item.crossFormat}
                    />
                  </button>

                  <div className="px-2.5 pt-2 pb-1 space-y-1 min-w-0">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-[10.5px] text-[#808080] tabular-nums truncate">
                        {item.airDate || item.yearLabel}
                      </span>
                      <CrossFormatBadge crossFormatId={item.crossFormat} size="sm" />
                    </div>
                    <h5 className="text-[12.5px] font-bold text-[#F5F2EB] leading-snug line-clamp-1 break-keep">
                      {item.titleKo}
                    </h5>
                  </div>
                </div>

                <div className="px-2.5 pb-2 pt-1.5 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onOpenDetail(target)}
                    className="flex-1 min-h-[30px] px-2 rounded-[2px] border border-[rgba(245,242,235,0.14)] hover:border-[rgba(245,242,235,0.35)] text-[#F5F2EB] text-[11px] font-bold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Info className="w-3 h-3" />
                    <span>상세</span>
                  </button>

                  {plan && plan.isAvailable && plan.primaryUrl && (
                    plan.batches.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => onOpenQueueSheet(plan, item.titleKo)}
                        className="flex-1 min-w-0 min-h-[30px] px-2 rounded-[2px] bg-[#F5F2EB] hover:bg-white text-[#141414] text-[11px] font-extrabold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Play className="w-3 h-3 fill-current shrink-0" />
                        <span>재생</span>
                      </button>
                    ) : (
                      <a
                        href={plan.primaryUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 min-w-0 min-h-[30px] px-2 rounded-[2px] bg-[#F5F2EB] hover:bg-white text-[#141414] text-[11px] font-extrabold inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap"
                      >
                        <Play className="w-3 h-3 fill-current shrink-0" />
                        <span>재생</span>
                      </a>
                    )
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default LineageContactAtlas;
