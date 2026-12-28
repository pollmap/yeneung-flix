import { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Info, Play, Tv } from 'lucide-react';
import type {
  HubIndex,
  ShowDataset,
  ShowMeta,
  YouTubeLinkPlan,
  YouTubeUrlMode,
} from '../../types/archive';
import {
  buildUnifiedLineageAndContactSheet,
  type UnifiedLineageMilestone,
  type UnifiedLineageTrack,
} from '../../lib/atlasVizData';
import { getEpisodesForSpecial, getPlaylistById } from '../../lib/unifiedDataLoader';
import { AvailabilityBadge, resolveShowShortTitle } from '../../lib/formatters';
import { buildOrderedSpecialArc } from '../../lib/seriesEntry';
import { buildEpisodeLinkPlan, buildHubUnitPlan, buildSpecialLinkPlan } from '../../lib/youtubeLinker';
import { CrossFormatBadge, ShowBadgePill } from '../BrandAssets';
import { ThumbnailImage, getEpisodeThumbnailUrls } from '../ThumbnailImage';
import type { DetailTarget } from '../DetailModal';

export interface LineageContactAtlasProps {
  hub: HubIndex;
  shows: ShowMeta[];
  loadedShow: ShowDataset | null;
  urlMode: YouTubeUrlMode;
  onOpenDetail: (target: DetailTarget) => void;
  onOpenQueueSheet: (plan: YouTubeLinkPlan, title: string) => void;
}

const AXIS_TICKS = [
  { year: 2005, pct: 0 },
  { year: 2008, pct: 13.6 },
  { year: 2011, pct: 27.3 },
  { year: 2014, pct: 40.9 },
  { year: 2017, pct: 54.5 },
  { year: 2020, pct: 68.2 },
  { year: 2023, pct: 81.8 },
  { year: 2026, pct: 95.5 },
] as const;

const MIN_SAFE_LANE_GAP_PCT = 5.6;

function computeSafeTrackPositions(milestones: UnifiedLineageMilestone[]): Map<string, number> {
  const result = new Map<string, number>();

  for (const lane of [0, 1] as const) {
    const laneItems = milestones
      .filter((m) => m.lane === lane)
      .map((m) => {
        const safePos = Number.isFinite(m.positionPct) ? m.positionPct : 50;
        return {
          id: m.id,
          pos: Math.max(2.5, Math.min(97.5, safePos)),
        };
      });

    for (let i = 1; i < laneItems.length; i += 1) {
      if (laneItems[i].pos - laneItems[i - 1].pos < MIN_SAFE_LANE_GAP_PCT) {
        laneItems[i].pos = laneItems[i - 1].pos + MIN_SAFE_LANE_GAP_PCT;
      }
    }

    if (laneItems.length > 0 && laneItems[laneItems.length - 1].pos > 97.5) {
      laneItems[laneItems.length - 1].pos = 97.5;
      for (let i = laneItems.length - 2; i >= 0; i -= 1) {
        if (laneItems[i + 1].pos - laneItems[i].pos < MIN_SAFE_LANE_GAP_PCT) {
          laneItems[i].pos = Math.max(2.5, laneItems[i + 1].pos - MIN_SAFE_LANE_GAP_PCT);
        }
      }
    }

    for (const item of laneItems) {
      result.set(item.id, Math.round(item.pos * 100) / 100);
    }
  }

  return result;
}

export function LineageContactAtlas({
  hub,
  shows,
  loadedShow,
  urlMode,
  onOpenDetail,
  onOpenQueueSheet,
}: LineageContactAtlasProps) {
  const [selectedEraId, setSelectedEraId] = useState<string>('all');

  useEffect(() => {
    setSelectedEraId('all');
  }, [loadedShow?.show_id]);

  const { lineageTracks, contactSheet } = useMemo(
    () =>
      buildUnifiedLineageAndContactSheet(hub, loadedShow, {
        eraId: selectedEraId === 'all' ? undefined : selectedEraId,
        limit: 12,
      }),
    [hub, loadedShow, selectedEraId]
  );

  const defaultMilestoneRef: { track: UnifiedLineageTrack; milestone: UnifiedLineageMilestone } | null =
    useMemo(() => {
      for (const track of lineageTracks) {
        if (track.milestones.length > 0) {
          return { track, milestone: track.milestones[0] };
        }
      }
      return null;
    }, [lineageTracks]);

  const [selectedMilestoneId, setSelectedMilestoneId] = useState<string | null>(
    () => defaultMilestoneRef?.milestone.id ?? null
  );

  useEffect(() => {
    const exists = lineageTracks.some((track) =>
      track.milestones.some((m) => m.id === selectedMilestoneId)
    );
    if (!exists) {
      setSelectedMilestoneId(defaultMilestoneRef?.milestone.id ?? null);
    }
  }, [defaultMilestoneRef, lineageTracks, selectedMilestoneId]);

  const selectedLineage = useMemo(() => {
    if (selectedMilestoneId) {
      for (const track of lineageTracks) {
        const match = track.milestones.find((m) => m.id === selectedMilestoneId);
        if (match) return { track, milestone: match };
      }
    }
    return defaultMilestoneRef;
  }, [defaultMilestoneRef, lineageTracks, selectedMilestoneId]);

  const selectedSpecial = useMemo(() => {
    if (!selectedLineage || !loadedShow || loadedShow.show_id !== selectedLineage.milestone.showId) {
      return undefined;
    }
    const spId = selectedLineage.milestone.specialId ?? selectedLineage.milestone.id;
    return loadedShow.specials.find((sp) => sp.special_id === spId);
  }, [loadedShow, selectedLineage]);

  const selectedEntryEpisode = useMemo(() => {
    if (!selectedLineage || !loadedShow || loadedShow.show_id !== selectedLineage.milestone.showId) {
      return undefined;
    }
    return loadedShow.episodes.find(
      (ep) => ep.episode_id === selectedLineage.milestone.entryEpisodeId
    );
  }, [loadedShow, selectedLineage]);

  const selectedOrderedArc = useMemo(() => {
    if (!loadedShow || !selectedSpecial) return [];
    const spEps = getEpisodesForSpecial(selectedSpecial.special_id, loadedShow);
    return buildOrderedSpecialArc(selectedSpecial, spEps, loadedShow);
  }, [loadedShow, selectedSpecial]);

  const hubUnitLookup = useMemo(() => {
    const units = [
      ...(hub.top10_units ?? []),
      ...(hub.hero_candidates ?? []),
      ...(hub.themed_rails ?? []).flatMap((r) => r.items),
      ...(hub.atlas_overview?.contact_sheet ?? []),
    ];
    return units;
  }, [hub]);

  const selectedHubUnit = useMemo(() => {
    if (!selectedLineage || loadedShow) return null;
    const m = selectedLineage.milestone;
    return (
      hubUnitLookup.find(
        (u) =>
          u.show_id === m.showId &&
          (u.entry_episode_id === m.entryEpisodeId ||
            (m.specialId && u.special_id === m.specialId) ||
            u.id === m.id)
      ) ??
      hubUnitLookup.find((u) => u.show_id === m.showId && Boolean(u.thumbnail_url)) ??
      null
    );
  }, [hubUnitLookup, loadedShow, selectedLineage]);

  const selectedRandomCard = useMemo(() => {
    if (!selectedLineage || loadedShow) return null;
    const m = selectedLineage.milestone;
    return (
      (hub.random_pool ?? []).find(
        (r) =>
          r.show_id === m.showId &&
          (r.entry_episode_id === m.entryEpisodeId ||
            (m.specialId && r.special_id === m.specialId) ||
            r.id === m.id)
      ) ?? null
    );
  }, [hub.random_pool, loadedShow, selectedLineage]);

  const selectedLineagePlan = useMemo(() => {
    if (!selectedLineage) return null;
    if (loadedShow) {
      if (selectedSpecial && selectedOrderedArc.length >= 2) {
        const isReverseOrder = Boolean(
          selectedSpecial.playlist_id &&
            getPlaylistById(selectedSpecial.playlist_id, loadedShow)?.is_reverse_order
        );
        return buildSpecialLinkPlan(selectedSpecial, selectedOrderedArc, {
          urlMode,
          isReverseOrder,
        });
      }
      if (selectedEntryEpisode) {
        return buildEpisodeLinkPlan(selectedEntryEpisode, { urlMode });
      }
      return null;
    }
    const m = selectedLineage.milestone;
    return (
      buildHubUnitPlan({
        titleKo: m.titleKo,
        videoIds: selectedHubUnit?.video_ids,
        playlistId: selectedHubUnit?.playlist_id,
        watchVideoId: selectedRandomCard?.watch_video_id,
        availabilityStatus:
          selectedHubUnit?.availability_status ??
          selectedRandomCard?.availability_status ??
          m.availabilityStatus,
        urlMode,
      }) ?? null
    );
  }, [
    loadedShow,
    selectedEntryEpisode,
    selectedHubUnit,
    selectedLineage,
    selectedOrderedArc,
    selectedRandomCard,
    selectedSpecial,
    urlMode,
  ]);

  const selectedThumb = useMemo(() => {
    if (selectedEntryEpisode) return getEpisodeThumbnailUrls(selectedEntryEpisode);
    if (!selectedLineage) return null;
    if (selectedHubUnit) {
      return {
        thumbnailUrl: selectedHubUnit.thumbnail_url ?? null,
        hqThumbnailUrl: selectedHubUnit.hq_thumbnail_url ?? null,
      };
    }
    if (selectedRandomCard?.thumbnail_url) {
      return {
        thumbnailUrl: selectedRandomCard.thumbnail_url,
        hqThumbnailUrl: null,
      };
    }
    return null;
  }, [selectedEntryEpisode, selectedHubUnit, selectedLineage, selectedRandomCard]);

  const arcPreviewFrames = useMemo(() => {
    if (selectedOrderedArc.length < 2) return [];
    return selectedOrderedArc.slice(0, 4).map((ep) => ({
      episode: ep,
      thumb: getEpisodeThumbnailUrls(ep),
    }));
  }, [selectedOrderedArc]);

  const safePositionsByTrack = useMemo(() => {
    const map = new Map<string, Map<string, number>>();
    for (const track of lineageTracks) {
      map.set(track.trackId, computeSafeTrackPositions(track.milestones));
    }
    return map;
  }, [lineageTracks]);

  return (
    <div className="space-y-10">
      <div data-testid="atlas-lineage-tracks" className="space-y-4">
        <div className="space-y-1.5 max-w-[740px]">
          <p className="text-[11px] font-bold tracking-[0.14em] uppercase text-[#808080]">
            04 · SIGNATURE LINEAGES &amp; CONTACT SHEET
          </p>
          <h3 className="text-[18px] sm:text-[22px] font-black text-[#F5F2EB] tracking-tight leading-snug break-keep">
            {loadedShow
              ? `${resolveShowShortTitle(loadedShow.show_id, shows)} 시그니처 계보 & 35mm 스틸 시트`
              : '04 6대 예능 시그니처 계보 & 35mm 스틸 컨택트 시트'}
          </h3>
          <p className="text-[13px] text-[#B3B3B3] leading-relaxed break-keep">
            각 계보 타임라인의 점을 누르면 대표 특집의 정보와 스틸을 미리 보고 1화부터 바로 상세 탐색할 수 있습니다.
          </p>
        </div>

        <div className="hidden sm:flex items-center gap-4 text-[10.5px] text-[#808080] tabular-nums pt-1">
          <div className="w-[165px] lg:w-[200px] shrink-0 font-semibold text-[#B3B3B3]">
            시그니처 계보
          </div>
          <div className="flex-1 px-4">
            <div className="relative h-5 border-b border-[rgba(245,242,235,0.14)]">
              {AXIS_TICKS.map((tick) => (
                <span
                  key={tick.year}
                  className="absolute bottom-1 -translate-x-1/2 whitespace-nowrap"
                  style={{ left: `${Math.max(4, Math.min(96, tick.pct))}%` }}
                >
                  {tick.year}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="divide-y divide-[rgba(245,242,235,0.08)] border-t border-b border-[rgba(245,242,235,0.10)]">
          {lineageTracks.map((track) => {
            const safePosMap = safePositionsByTrack.get(track.trackId);
            return (
              <div
                key={track.trackId}
                data-testid={`atlas-lineage-track-${track.trackId}`}
                className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 py-3.5 px-1 sm:px-2 hover:bg-[#181818]/45 transition-colors"
              >
                <div className="sm:w-[165px] lg:w-[200px] shrink-0 space-y-0.5">
                  <div className="flex items-baseline justify-between sm:justify-start gap-2">
                    <span className="text-[13px] font-extrabold text-[#F5F2EB] inline-flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: track.color }}
                      />
                      <span>{track.labelKo}</span>
                    </span>
                    <span className="text-[11px] font-semibold text-[#808080] tabular-nums">
                      {track.milestones.length}편
                    </span>
                  </div>
                  <p className="text-[11px] text-[#808080] leading-snug line-clamp-2 break-keep">
                    {track.descriptionKo}
                  </p>
                </div>

                <div className="flex-1 min-w-0 sm:px-4">
                  <div className="relative flex flex-nowrap items-center gap-2 overflow-x-auto no-scrollbar snap-x snap-mandatory py-1.5 sm:py-0 sm:overflow-visible sm:block sm:h-[84px]">
                    <div
                      aria-hidden="true"
                      className="sm:hidden absolute inset-x-0 top-1/2 -translate-y-1/2 h-px bg-[rgba(245,242,235,0.14)] pointer-events-none"
                    />
                    <div
                      aria-hidden="true"
                      className="hidden sm:block absolute inset-x-0 top-1/2 -translate-y-1/2 h-px bg-[rgba(245,242,235,0.18)]"
                    />

                    {track.milestones.map((m, idx) => {
                      const isSelected = selectedLineage?.milestone.id === m.id;
                      const isUnavailable = m.availabilityStatus === 'unavailable_on_youtube';
                      const safeRawPos = Number.isFinite(m.positionPct) ? m.positionPct : 50;
                      const clampedPct =
                        safePosMap?.get(m.id) ?? Math.max(2.5, Math.min(97.5, safeRawPos));
                      const safeYear = Number.isFinite(m.year) && m.year > 0 ? m.year : 2010;
                      const shortYear = `'${String(safeYear).slice(2)}`;
                      const calloutHorizontalClass =
                        clampedPct < 16
                          ? 'translate-x-0'
                          : clampedPct > 84
                            ? '-translate-x-full'
                            : '-translate-x-1/2';

                      let minSameLaneGap = 100;
                      for (let j = 0; j < track.milestones.length; j += 1) {
                        if (j === idx) continue;
                        const other = track.milestones[j];
                        if (other.lane === m.lane) {
                          const otherFallback = Number.isFinite(other.positionPct)
                            ? other.positionPct
                            : 50;
                          const otherPos = safePosMap?.get(other.id) ?? otherFallback;
                          minSameLaneGap = Math.min(
                            minSameLaneGap,
                            Math.abs(otherPos - clampedPct)
                          );
                        }
                      }

                      const selectedInTrack = track.milestones.find(
                        (item) => item.id === selectedLineage?.milestone.id
                      );
                      const selectedPctInTrack = selectedInTrack
                        ? (safePosMap?.get(selectedInTrack.id) ??
                          Math.max(
                            2.5,
                            Math.min(
                              97.5,
                              Number.isFinite(selectedInTrack.positionPct)
                                ? selectedInTrack.positionPct
                                : 50
                            )
                          ))
                        : null;
                      const nearSelectedCallout =
                        selectedInTrack !== undefined &&
                        selectedPctInTrack !== null &&
                        selectedInTrack.lane === m.lane &&
                        Math.abs(selectedPctInTrack - clampedPct) < 14;

                      const showDesktopYearLabel =
                        minSameLaneGap >= 6.5 && !isSelected && !nearSelectedCallout;

                      return (
                        <div key={m.id} className="contents">
                          {showDesktopYearLabel && (
                            <span
                              aria-hidden="true"
                              style={{ left: `${clampedPct}%` }}
                              className={`hidden xl:block pointer-events-none absolute -translate-x-1/2 whitespace-nowrap text-[9.5px] leading-none tabular-nums select-none ${
                                m.lane === 0 ? 'top-0.5' : 'bottom-0.5'
                              } text-[#808080]`}
                            >
                              {shortYear}
                            </span>
                          )}

                          {isSelected && (
                            <span
                              aria-hidden="true"
                              data-testid={`atlas-lineage-callout-${m.id}`}
                              style={{ left: `${clampedPct}%` }}
                              className={`hidden sm:inline-flex items-center gap-1 pointer-events-none absolute z-30 ${calloutHorizontalClass} ${
                                m.lane === 0 ? '-top-1' : '-bottom-1'
                              } px-1.5 py-0.5 rounded-[2px] bg-[#F5F2EB] text-[#141414] text-[10px] font-extrabold whitespace-nowrap shadow-sm tabular-nums`}
                            >
                              <span className="text-[#E50914]">{shortYear}</span>
                              <span className="max-w-[140px] truncate">{m.titleKo}</span>
                            </span>
                          )}

                          <button
                            type="button"
                            data-testid={`atlas-lineage-node-${m.id}`}
                            aria-pressed={isSelected}
                            aria-label={`${track.labelKo} · ${safeYear}년 ${m.titleKo}`}
                            title={`${safeYear} · ${m.titleKo}${m.episodeCount > 0 ? ` (${m.episodeCount}화)` : ''}`}
                            onClick={() => setSelectedMilestoneId(m.id)}
                            style={{ ['--node-left' as string]: `${clampedPct}%` }}
                            className={`group relative z-10 snap-start shrink-0 inline-flex items-center gap-1.5 rounded-[3px] px-2.5 py-1 text-[11px] transition-colors cursor-pointer focus:outline-none sm:absolute sm:left-[var(--node-left)] sm:-translate-x-1/2 sm:w-3 sm:h-3 sm:p-0 sm:rounded-full sm:justify-center ${
                              m.lane === 0 ? 'sm:top-[16px]' : 'sm:bottom-[16px]'
                            } ${
                              isSelected
                                ? 'bg-[#F5F2EB] text-[#141414] font-extrabold sm:bg-[#E50914] sm:ring-2 sm:ring-[#F5F2EB] sm:scale-110 sm:z-20'
                                : 'bg-[#141414] text-[#D2D2D2] border border-[rgba(245,242,235,0.20)] sm:border-[rgba(245,242,235,0.34)] hover:border-[#F5F2EB] hover:text-white'
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className={`hidden sm:block absolute left-1/2 -translate-x-1/2 w-px h-[10px] pointer-events-none ${
                                m.lane === 0 ? 'top-full' : 'bottom-full'
                              } ${
                                isSelected ? 'bg-[#F5F2EB]' : 'bg-[rgba(245,242,235,0.26)]'
                              }`}
                            />
                            <span
                              aria-hidden="true"
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                isSelected
                                  ? 'bg-[#E50914] sm:bg-[#F5F2EB]'
                                  : isUnavailable
                                    ? 'bg-[#666666]'
                                    : 'bg-[#F5C518]'
                              }`}
                            />
                            <span className="sm:hidden tabular-nums text-[10px] font-bold shrink-0">
                              {shortYear}
                            </span>
                            <span className="sm:hidden whitespace-nowrap">{m.titleKo}</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {selectedLineage && (
          <div
            data-testid="atlas-lineage-detail"
            className="border-b border-[rgba(245,242,235,0.10)] py-4 space-y-4"
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0">
                <button
                  type="button"
                  onClick={() =>
                    onOpenDetail({
                      showId: selectedLineage.milestone.showId,
                      episodeId: selectedLineage.milestone.entryEpisodeId,
                      previewTitle: selectedLineage.milestone.titleKo,
                      specialId: selectedLineage.milestone.specialId,
                    })
                  }
                  aria-label={`${selectedLineage.milestone.titleKo} 상세 보기`}
                  className="w-full sm:w-44 shrink-0 block focus:outline-none cursor-pointer"
                >
                  <ThumbnailImage
                    key={`${selectedLineage.milestone.showId}-${selectedLineage.milestone.id}`}
                    thumbnailUrl={selectedThumb?.thumbnailUrl}
                    hqThumbnailUrl={selectedThumb?.hqThumbnailUrl}
                    alt={selectedLineage.milestone.titleKo}
                    badge={
                      selectedLineage.milestone.episodeCount > 1
                        ? `${selectedLineage.milestone.episodeCount}화`
                        : `${selectedLineage.milestone.year}년`
                    }
                    placeholderTitle={selectedLineage.milestone.titleKo}
                    placeholderSubtitle={
                      selectedLineage.milestone.airDate || `${selectedLineage.milestone.year}년`
                    }
                    showId={selectedLineage.milestone.showId}
                  />
                </button>

                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-[#B3B3B3] tabular-nums">
                    <ShowBadgePill showId={selectedLineage.milestone.showId} size="sm" />
                    <span className="px-1.5 py-0.5 rounded-[2px] bg-[#242424] text-[#F5F2EB] font-bold text-[10.5px]">
                      {selectedLineage.track.labelKo}
                    </span>
                    <span>
                      {selectedLineage.milestone.airDate || `${selectedLineage.milestone.year}년`}
                    </span>
                    {selectedLineage.milestone.episodeCount > 0 && (
                      <>
                        <span aria-hidden="true" className="text-[#808080]">
                          ·
                        </span>
                        <span>{selectedLineage.milestone.episodeCount}화</span>
                      </>
                    )}
                    <AvailabilityBadge status={selectedLineage.milestone.availabilityStatus} />
                  </div>

                  <p className="text-[16px] sm:text-[18px] font-black text-[#F5F2EB] break-keep">
                    {selectedLineage.milestone.titleKo}
                  </p>

                  {(selectedSpecial?.summary_ko || selectedLineage.milestone.noteKo) && (
                    <p
                      data-testid="atlas-lineage-note"
                      className="text-[12px] text-[#B3B3B3] line-clamp-2 break-keep"
                    >
                      {selectedSpecial?.summary_ko || selectedLineage.milestone.noteKo}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  data-testid="atlas-lineage-detail-btn"
                  onClick={() =>
                    onOpenDetail({
                      showId: selectedLineage.milestone.showId,
                      episodeId: selectedLineage.milestone.entryEpisodeId,
                      previewTitle: selectedLineage.milestone.titleKo,
                      specialId: selectedLineage.milestone.specialId,
                    })
                  }
                  className="min-h-[38px] px-3.5 rounded-[4px] bg-[#242424] hover:bg-[#323232] text-[#F5F2EB] text-[12px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Info className="w-3.5 h-3.5" />
                  <span>상세 보기</span>
                </button>

                {selectedLineagePlan &&
                selectedLineagePlan.isAvailable &&
                selectedLineagePlan.primaryUrl ? (
                  selectedLineagePlan.batches.length > 1 ? (
                    <button
                      type="button"
                      data-testid="atlas-lineage-play-btn"
                      onClick={() =>
                        onOpenQueueSheet(
                          selectedLineagePlan,
                          selectedLineage.milestone.titleKo
                        )
                      }
                      className="min-h-[38px] px-4 rounded-[4px] bg-[#E50914] hover:bg-[#F6121D] text-white text-[12px] font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>1화부터 바로 재생</span>
                    </button>
                  ) : (
                    <a
                      href={selectedLineagePlan.primaryUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-testid="atlas-lineage-play-btn"
                      className="min-h-[38px] px-4 rounded-[4px] bg-[#E50914] hover:bg-[#F6121D] text-white text-[12px] font-extrabold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>1화부터 바로 재생</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </a>
                  )
                ) : !loadedShow ? null : (
                  <span className="min-h-[38px] px-3.5 rounded-[4px] bg-[#222222] text-[#808080] text-[12px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap">
                    <Tv className="w-3.5 h-3.5" />
                    <span>원본 미등록</span>
                  </span>
                )}
              </div>
            </div>

            {arcPreviewFrames.length >= 2 && (
              <div className="pt-3 border-t border-[rgba(245,242,235,0.08)] space-y-2">
                <p className="text-[11px] font-bold text-[#808080] tabular-nums">
                  연작 회차 미리보기 ({selectedOrderedArc.length}부작 중 앞 {arcPreviewFrames.length}화)
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {arcPreviewFrames.map(({ episode: arcEp, thumb }, idx) => (
                    <button
                      key={arcEp.episode_id}
                      type="button"
                      onClick={() =>
                        onOpenDetail({
                          showId: arcEp.show_id,
                          episodeId: arcEp.episode_id,
                          previewTitle: arcEp.title_ko,
                          specialId: arcEp.special_id,
                        })
                      }
                      className="group text-left focus:outline-none cursor-pointer space-y-1"
                    >
                      <ThumbnailImage
                        thumbnailUrl={thumb.thumbnailUrl}
                        hqThumbnailUrl={thumb.hqThumbnailUrl}
                        alt={arcEp.title_ko}
                        badge={`${idx + 1}부`}
                        placeholderTitle={arcEp.title_ko}
                        showId={arcEp.show_id}
                        crossFormatId={arcEp.cross_formats[0]}
                      />
                      <p className="text-[11px] text-[#B3B3B3] group-hover:text-[#F5F2EB] truncate tabular-nums transition-colors">
                        {idx + 1}부 · {arcEp.title_ko}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 35mm Contact Sheet */}
      <div data-testid="atlas-contact-sheet" className="space-y-4 pt-2">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
          <div className="space-y-1">
            <h4 className="text-[16px] sm:text-[18px] font-extrabold text-[#F5F2EB] tracking-tight">
              35mm 스틸 컨택트 시트 ({contactSheet.length}컷)
            </h4>
            <p className="text-[12px] text-[#808080] break-keep">
              {loadedShow
                ? '시즌·기수를 고르면 대표 장면 12컷을 시간순 필름 시트로 펼쳐 봅니다.'
                : '6대 예능을 대표하는 12장의 시그니처 장면을 35mm 필름 시트로 펼쳐 봅니다.'}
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
    </div>
  );
}

export default LineageContactAtlas;
