import type {
  AvailabilityStatus,
  CrossFormatId,
  Episode,
  HubIndex,
  RelationshipCatalog,
  RelationshipType,
  ShowDataset,
  ShowId,
  ShowMeta,
  ShowRelationship,
  Special,
} from '../types/archive';
import {
  CROSS_FORMAT_META,
  RELATIONSHIP_TYPE_META,
  buildOntologyLabelMap,
} from './formatters';
import { buildSeriesEntryUnits } from './seriesEntry';
import { isPlayableStatus } from './youtubeLinker';

export interface RecommendationMatch {
  showId: ShowId;
  episodeId: string;
  specialId?: string | null;
  titleKo: string;
  yearLabel: string;
  availabilityStatus: AvailabilityStatus;
  thumbnailUrl?: string | null;
  hqThumbnailUrl?: string | null;
  score: number;
  reasonTags: string[];
  reasonKo: string;
}

export interface RecommendationInput {
  sourceEpisode: Episode;
  sourceSpecial?: Special;
  loadedShows: Partial<Record<ShowId, ShowDataset>>;
  hub: HubIndex;
  relationships: RelationshipCatalog;
  shows?: ShowMeta[];
  limit?: number;
}

interface CandidateItem {
  dedupeKey: string;
  showId: ShowId;
  episodeId: string;
  specialId?: string | null;
  titleKo: string;
  yearLabel: string;
  availabilityStatus: AvailabilityStatus;
  thumbnailUrl?: string | null;
  hqThumbnailUrl?: string | null;
  people: string[];
  crossFormats: CrossFormatId[];
  themes: string[];
  moods: string[];
  viewingContexts: string[];
  isBridge?: boolean;
  bridgeRoleKo?: string;
}

const RELATION_WEIGHT: Record<RelationshipType, number> = {
  spinoff_direct: 5.5,
  pd_lineage: 4.5,
  genre_twin: 4.5,
  cast_bridge: 4.0,
  format_dna: 3.0,
};

function intersectStrings(a: Iterable<string>, bSet: Set<string>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of a) {
    const trimmed = item.trim();
    if (trimmed && bSet.has(trimmed) && !seen.has(trimmed)) {
      seen.add(trimmed);
      out.push(trimmed);
    }
  }
  return out;
}

function relationshipMatchesPair(
  rel: ShowRelationship,
  sourceShow: ShowId,
  targetShow: ShowId
): boolean {
  if (rel.from_show_id === sourceShow && rel.to_show_id === targetShow) return true;
  if (rel.bidirectional && rel.to_show_id === sourceShow && rel.from_show_id === targetShow) {
    return true;
  }
  // Even non-bidirectional links still form an editorial bridge if viewing the target show
  if (rel.to_show_id === sourceShow && rel.from_show_id === targetShow) return true;
  return false;
}

export function computeRecommendations({
  sourceEpisode,
  sourceSpecial,
  loadedShows,
  hub,
  relationships,
  shows,
  limit = 6,
}: RecommendationInput): RecommendationMatch[] {
  const sourceShowId = sourceEpisode.show_id;
  const sourceSpecialId = sourceSpecial?.special_id ?? sourceEpisode.special_id;
  const labelMap = buildOntologyLabelMap(
    shows?.find((s) => s.show_id === sourceShowId),
    shows
  );

  const sourcePeopleSet = new Set<string>(
    [...sourceEpisode.cast_members, ...sourceEpisode.guests]
      .map((s) => s.trim())
      .filter(Boolean)
  );
  const sourceCrossSet = new Set<CrossFormatId>([
    ...sourceEpisode.cross_formats,
    ...(sourceSpecial?.cross_formats ?? []),
  ]);
  const sourceThemeSet = new Set<string>([
    ...sourceEpisode.ontology.themes,
    ...(sourceSpecial?.ontology.themes ?? []),
  ]);
  const sourceMoodSet = new Set<string>([
    ...sourceEpisode.ontology.mood,
    ...(sourceSpecial?.ontology.mood ?? []),
  ]);
  const sourceContextSet = new Set<string>([
    ...sourceEpisode.ontology.viewing_context,
    ...(sourceSpecial?.ontology.viewing_context ?? []),
  ]);

  const relsByPartnerShow = new Map<ShowId, ShowRelationship[]>();
  const bridgeByEpKey = new Map<string, { rel: ShowRelationship; roleKo: string }>();

  for (const rel of relationships.relationships ?? []) {
    if (rel.from_show_id !== sourceShowId && rel.to_show_id !== sourceShowId) continue;
    const partnerShow =
      rel.from_show_id === sourceShowId ? rel.to_show_id : rel.from_show_id;
    if (relationshipMatchesPair(rel, sourceShowId, partnerShow)) {
      const list = relsByPartnerShow.get(partnerShow) ?? [];
      list.push(rel);
      relsByPartnerShow.set(partnerShow, list);

      for (const br of rel.bridge_episodes ?? []) {
        if (br.show_id !== sourceShowId || br.episode_id !== sourceEpisode.episode_id) {
          bridgeByEpKey.set(`${br.show_id}:${br.episode_id}`, {
            rel,
            roleKo: br.role_ko,
          });
        }
      }
    }
  }

  const candidateMap = new Map<string, CandidateItem>();
  const isExcludedSelf = (showId: ShowId, episodeId: string, specialId?: string | null) => {
    if (showId !== sourceShowId) return false;
    if (episodeId === sourceEpisode.episode_id) return true;
    if (sourceSpecialId && specialId && specialId === sourceSpecialId) return true;
    return false;
  };

  // 1. Candidates from loaded ShowDatasets
  for (const [sid, ds] of Object.entries(loadedShows) as Array<[ShowId, ShowDataset | undefined]>) {
    if (!ds) continue;
    const units = buildSeriesEntryUnits(ds, { requireAnyPlayable: true });
    for (const unit of units) {
      const spId = unit.special?.special_id ?? unit.entryEpisode.special_id;
      if (isExcludedSelf(sid, unit.entryEpisode.episode_id, spId)) continue;
      const key = `${sid}:${unit.entryEpisode.episode_id}`;
      if (candidateMap.has(key)) continue;

      const people = Array.from(
        new Set([...unit.castMembers, ...unit.entryEpisode.guests].map((s) => s.trim()).filter(Boolean))
      );
      const themes = Array.from(
        new Set([
          ...unit.entryEpisode.ontology.themes,
          ...(unit.special?.ontology.themes ?? []),
        ])
      );
      const moods = Array.from(
        new Set([
          ...unit.entryEpisode.ontology.mood,
          ...(unit.special?.ontology.mood ?? []),
        ])
      );
      const viewingContexts = Array.from(
        new Set([
          ...unit.viewingContexts,
          ...unit.entryEpisode.ontology.viewing_context,
        ])
      );

      candidateMap.set(key, {
        dedupeKey: key,
        showId: sid,
        episodeId: unit.entryEpisode.episode_id,
        specialId: spId ?? null,
        titleKo: unit.title_ko,
        yearLabel: unit.yearLabel,
        availabilityStatus: unit.availability_status,
        thumbnailUrl: unit.entryEpisode.thumbnail_url ?? unit.special?.thumbnail_url ?? null,
        hqThumbnailUrl: unit.entryEpisode.hq_thumbnail_url ?? null,
        people,
        crossFormats: unit.crossFormats,
        themes,
        moods,
        viewingContexts,
      });
    }
  }

  // 2. Cross-show candidates from HubIndex (especially for unloaded shows)
  const showMetaMap = new Map<ShowId, ShowMeta>((shows ?? []).map((s) => [s.show_id, s]));
  const hubUnits = [
    ...(hub.top10_units ?? []),
    ...(hub.hero_candidates ?? []),
    ...(hub.themed_rails ?? []).flatMap((r) => r.items),
    ...(hub.atlas_overview?.contact_sheet ?? []),
  ];

  for (const unit of hubUnits) {
    if (!isPlayableStatus(unit.availability_status)) continue;
    if (isExcludedSelf(unit.show_id, unit.entry_episode_id, unit.special_id)) continue;
    const key = `${unit.show_id}:${unit.entry_episode_id}`;
    if (candidateMap.has(key)) continue;

    const metaCast = showMetaMap.get(unit.show_id)?.signature_cast ?? [];
    candidateMap.set(key, {
      dedupeKey: key,
      showId: unit.show_id,
      episodeId: unit.entry_episode_id,
      specialId: unit.special_id ?? null,
      titleKo: unit.title_ko,
      yearLabel: unit.year_label || (unit.air_date || '').slice(0, 4),
      availabilityStatus: unit.availability_status,
      thumbnailUrl: unit.thumbnail_url ?? null,
      hqThumbnailUrl: unit.hq_thumbnail_url ?? null,
      people: unit.cast_members.length > 0 ? unit.cast_members : metaCast,
      crossFormats: unit.cross_formats,
      themes: [],
      moods: [],
      viewingContexts: [],
    });
  }

  for (const card of hub.random_pool ?? []) {
    if (!isPlayableStatus(card.availability_status)) continue;
    if (isExcludedSelf(card.show_id, card.entry_episode_id, card.special_id)) continue;
    const key = `${card.show_id}:${card.entry_episode_id}`;
    if (candidateMap.has(key)) continue;

    const metaCast = showMetaMap.get(card.show_id)?.signature_cast ?? [];
    candidateMap.set(key, {
      dedupeKey: key,
      showId: card.show_id,
      episodeId: card.entry_episode_id,
      specialId: card.special_id ?? null,
      titleKo: card.title_ko,
      yearLabel: card.year_label || (card.air_date || '').slice(0, 4),
      availabilityStatus: card.availability_status,
      thumbnailUrl: card.thumbnail_url ?? null,
      hqThumbnailUrl: null,
      people: metaCast,
      crossFormats: card.cross_formats,
      themes: [],
      moods: [],
      viewingContexts: [],
    });
  }

  // 3. Ensure relationship bridge_episodes are always present as high-signal candidates
  for (const [epKey, { rel, roleKo }] of bridgeByEpKey.entries()) {
    const existing = candidateMap.get(epKey);
    if (existing) {
      existing.isBridge = true;
      existing.bridgeRoleKo = roleKo;
      continue;
    }

    const br = rel.bridge_episodes.find((b) => `${b.show_id}:${b.episode_id}` === epKey);
    if (!br) continue;
    if (isExcludedSelf(br.show_id, br.episode_id, br.special_id)) continue;

    const ds = loadedShows[br.show_id];
    const ep = ds?.episodes.find((e) => e.episode_id === br.episode_id);
    const meta = showMetaMap.get(br.show_id);

    candidateMap.set(epKey, {
      dedupeKey: epKey,
      showId: br.show_id,
      episodeId: br.episode_id,
      specialId: br.special_id ?? ep?.special_id ?? null,
      titleKo: ep?.title_ko ?? br.title_ko,
      yearLabel: ep ? ep.air_date.slice(0, 4) : (meta?.years_label ?? ''),
      availabilityStatus: ep?.youtube.availability_status ?? 'full_available',
      thumbnailUrl: ep?.thumbnail_url ?? null,
      hqThumbnailUrl: ep?.hq_thumbnail_url ?? null,
      people: ep ? [...ep.cast_members, ...ep.guests] : (meta?.signature_cast ?? []),
      crossFormats: ep?.cross_formats ?? [],
      themes: ep?.ontology.themes ?? [],
      moods: ep?.ontology.mood ?? [],
      viewingContexts: ep?.ontology.viewing_context ?? [],
      isBridge: true,
      bridgeRoleKo: roleKo,
    });
  }

  // Score every candidate
  const scored: RecommendationMatch[] = [];
  for (const cand of candidateMap.values()) {
    let score = 0;
    const reasonTags: string[] = [];

    const sharedPeople = intersectStrings(cand.people, sourcePeopleSet);
    if (sharedPeople.length > 0) {
      score += sharedPeople.length * 4.0;
      reasonTags.push(`공통 출연진 ${sharedPeople.slice(0, 2).join('·')}`);
    }

    const sharedCross = cand.crossFormats.filter((cf) => sourceCrossSet.has(cf));
    if (sharedCross.length > 0) {
      score += sharedCross.length * 3.0;
      const cfLabel = CROSS_FORMAT_META[sharedCross[0]]?.shortKo ?? sharedCross[0];
      reasonTags.push(cfLabel);
    }

    const sharedThemes = intersectStrings(cand.themes, sourceThemeSet);
    if (sharedThemes.length > 0) {
      score += sharedThemes.length * 2.5;
      reasonTags.push(labelMap.get(sharedThemes[0]) ?? sharedThemes[0]);
    }

    const sharedMoods = intersectStrings(cand.moods, sourceMoodSet);
    if (sharedMoods.length > 0) {
      score += sharedMoods.length * 2.0;
      reasonTags.push(labelMap.get(sharedMoods[0]) ?? sharedMoods[0]);
    }

    const sharedContexts = intersectStrings(cand.viewingContexts, sourceContextSet);
    if (sharedContexts.length > 0) {
      score += sharedContexts.length * 1.5;
      reasonTags.push(labelMap.get(sharedContexts[0]) ?? sharedContexts[0]);
    }

    if (cand.showId !== sourceShowId) {
      const rels = relsByPartnerShow.get(cand.showId) ?? [];
      if (rels.length > 0) {
        const bestRel = [...rels].sort(
          (a, b) => RELATION_WEIGHT[b.relation_type] - RELATION_WEIGHT[a.relation_type]
        )[0];
        score += RELATION_WEIGHT[bestRel.relation_type];
        const relLabel =
          bestRel.relation_label_ko ||
          RELATIONSHIP_TYPE_META[bestRel.relation_type]?.labelKo ||
          '연결 계보';
        reasonTags.push(relLabel);
      }
    }

    const bridgeInfo = bridgeByEpKey.get(cand.dedupeKey);
    if (cand.isBridge || bridgeInfo) {
      score += 4.0;
      if (bridgeInfo?.roleKo) {
        reasonTags.unshift(bridgeInfo.roleKo);
      }
    }

    if (score <= 0) continue;

    if (cand.availabilityStatus === 'full_available') score += 1.5;
    else if (cand.availabilityStatus === 'official_compilation') score += 1.0;

    const dedupedTags = Array.from(new Set(reasonTags)).slice(0, 3);
    const reasonKo =
      dedupedTags.length > 0
        ? dedupedTags.join(' · ')
        : cand.showId === sourceShowId
          ? '같은 프로그램 추천 연작'
          : '연결 계보 추천 회차';

    scored.push({
      showId: cand.showId,
      episodeId: cand.episodeId,
      specialId: cand.specialId,
      titleKo: cand.titleKo,
      yearLabel: cand.yearLabel,
      availabilityStatus: cand.availabilityStatus,
      thumbnailUrl: cand.thumbnailUrl,
      hqThumbnailUrl: cand.hqThumbnailUrl,
      score: Math.round(score * 10) / 10,
      reasonTags: dedupedTags,
      reasonKo,
    });
  }

  scored.sort((a, b) => b.score - a.score || a.episodeId.localeCompare(b.episodeId));

  const crossShowPool = scored.filter((item) => item.showId !== sourceShowId);
  const sameShowPool = scored.filter((item) => item.showId === sourceShowId);

  const selected: RecommendationMatch[] = [];
  const usedKeys = new Set<string>();
  const countPerShow = new Map<ShowId, number>();

  const tryPick = (item: RecommendationMatch, maxPerShow: number): boolean => {
    const key = `${item.showId}:${item.episodeId}`;
    if (usedKeys.has(key)) return false;
    const count = countPerShow.get(item.showId) ?? 0;
    if (count >= maxPerShow) return false;
    usedKeys.add(key);
    countPerShow.set(item.showId, count + 1);
    selected.push(item);
    return true;
  };

  // Guarantee at least 3 cross-show recommendations when strong cross-show signals exist
  const minCrossTarget = Math.min(crossShowPool.length, Math.min(3, Math.ceil(limit / 2)));
  for (const item of crossShowPool) {
    if (selected.length >= minCrossTarget) break;
    tryPick(item, 2);
  }

  // Reserve up to 2 same-show picks if available, then fill best overall up to limit
  for (const item of sameShowPool) {
    if (selected.length >= limit) break;
    if ((countPerShow.get(sourceShowId) ?? 0) >= 2) break;
    tryPick(item, 2);
  }

  for (const item of scored) {
    if (selected.length >= limit) break;
    tryPick(item, 2);
  }

  // Fallback fill if strict per-show cap leaves slots open
  for (const item of scored) {
    if (selected.length >= limit) break;
    tryPick(item, limit);
  }

  return selected.sort((a, b) => b.score - a.score).slice(0, limit);
}
