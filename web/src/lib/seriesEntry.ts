import type {
  AvailabilityStatus,
  CrossFormatId,
  Episode,
  Era,
  SeriesEntryResolution,
  SeriesEntryUnit,
  ShowDataset,
  Special,
  YouTubeLinkPlan,
  YouTubeUrlMode,
} from '../types/archive';
import {
  getEpisodeById,
  getEpisodesForSpecial,
  getPlaylistById,
  getSpecialById,
} from './unifiedDataLoader';
import {
  buildEpisodeLinkPlan,
  buildSpecialLinkPlan,
  getPartOrdinalInfo,
  getSortedOriginalParts,
  isPlayableStatus,
  type PartOrdinalInfo,
} from './youtubeLinker';

export { getPartOrdinalInfo, type PartOrdinalInfo };
export type { SeriesEntryResolution, SeriesEntryUnit };

/**
 * Returns true ONLY for Tier 1 unedited full VOD ('full_available')
 * and Tier 2A unedited multi-part segmented playlist ('segmented_only').
 */
export function isOriginalFullPlayable(status: AvailabilityStatus): boolean {
  return status === 'full_available' || status === 'segmented_only';
}

export function isAnyPlayableStatus(status: AvailabilityStatus): boolean {
  return isPlayableStatus(status);
}

function collectCastMembersFromEpisodes(episodes: Episode[]): string[] {
  const seen = new Set<string>();
  const members: string[] = [];
  for (const ep of episodes) {
    for (const rawName of ep.cast_members ?? []) {
      const name = rawName.trim();
      if (name && !seen.has(name)) {
        seen.add(name);
        members.push(name);
      }
    }
  }
  return members;
}

function formatSpecialYearLabel(special: Special, entryEpisode: Episode): string {
  const startYear = special.start_date?.slice(0, 4) ?? '';
  const endYear = special.end_date?.slice(0, 4) ?? '';
  if (startYear && endYear) {
    return startYear === endYear ? startYear : `${startYear}~${endYear}`;
  }
  return startYear || endYear || entryEpisode.air_date.slice(0, 4);
}

export function buildOrderedSpecialArc(
  special: Special,
  specialEpisodes: Episode[],
  dataset?: ShowDataset
): Episode[] {
  const seen = new Set<string>();
  const sorted: Episode[] = [];

  for (const ep of [...specialEpisodes].sort((a, b) => a.global_number - b.global_number)) {
    if (!seen.has(ep.episode_id)) {
      seen.add(ep.episode_id);
      sorted.push(ep);
    }
  }

  if (special.entry_episode_id) {
    const entryEp =
      sorted.find((ep) => ep.episode_id === special.entry_episode_id) ??
      getEpisodeById(special.entry_episode_id, dataset);
    if (entryEp) {
      return [entryEp, ...sorted.filter((ep) => ep.episode_id !== entryEp.episode_id)];
    }
  }

  return sorted;
}

export function resolveSpecialEntry(
  special: Special,
  specialEpisodes: Episode[],
  dataset?: ShowDataset
): SeriesEntryResolution {
  const orderedArc = buildOrderedSpecialArc(special, specialEpisodes, dataset);
  const firstEpisode = orderedArc[0];
  const entryParts = firstEpisode ? getSortedOriginalParts(firstEpisode) : [];
  const entryPartIndex = entryParts[0]?.part_index;

  const isEntryOriginalFull = Boolean(
    firstEpisode && isOriginalFullPlayable(firstEpisode.youtube.availability_status)
  );
  const isEntryPlayable = Boolean(
    firstEpisode &&
      isAnyPlayableStatus(firstEpisode.youtube.availability_status) &&
      (entryParts.length > 0 || Boolean(firstEpisode.youtube.episode_playlist_id))
  );

  return {
    special,
    orderedArc,
    firstEpisode,
    entryEpisode: firstEpisode,
    entryPartIndex,
    totalCount: orderedArc.length,
    activeEpisode: firstEpisode,
    isMultiPart: orderedArc.length >= 2 || special.episode_count >= 2,
    isEntryPlayable,
    isEntryOriginalFull,
  };
}

export function resolveEpisodeSeriesEntry(
  episode: Episode,
  dataset: ShowDataset
): SeriesEntryResolution | null {
  if (!episode.special_id) return null;
  const special = getSpecialById(episode.special_id, dataset);
  if (!special) return null;
  const spEpisodes = getEpisodesForSpecial(special.special_id, dataset);
  return resolveSpecialEntry(special, spEpisodes, dataset);
}

export function buildUnitLinkPlan(
  unit: SeriesEntryUnit,
  urlMode: YouTubeUrlMode = 'https',
  dataset?: ShowDataset
): YouTubeLinkPlan {
  if (unit.kind === 'special' && unit.special && unit.orderedArc.length >= 2) {
    const isReverseOrder = Boolean(
      unit.special.playlist_id &&
        getPlaylistById(unit.special.playlist_id, dataset)?.is_reverse_order
    );
    return buildSpecialLinkPlan(unit.special, unit.orderedArc, {
      urlMode,
      isReverseOrder,
    });
  }
  return buildEpisodeLinkPlan(unit.entryEpisode, { urlMode });
}

function mergeCrossFormats(
  specialFormats?: CrossFormatId[],
  episodeFormats?: CrossFormatId[]
): CrossFormatId[] {
  const seen = new Set<CrossFormatId>();
  const merged: CrossFormatId[] = [];
  for (const f of specialFormats ?? []) {
    if (!seen.has(f)) {
      seen.add(f);
      merged.push(f);
    }
  }
  for (const f of episodeFormats ?? []) {
    if (!seen.has(f)) {
      seen.add(f);
      merged.push(f);
    }
  }
  return merged;
}

export function buildSeriesEntryUnits(
  dataset: ShowDataset,
  options: { requireEntryOriginalFull?: boolean; requireAnyPlayable?: boolean } = {}
): SeriesEntryUnit[] {
  const requireEntryOriginalFull = options.requireEntryOriginalFull ?? false;
  const requireAnyPlayable = options.requireAnyPlayable ?? false;

  const units: SeriesEntryUnit[] = [];
  const coveredEpisodeIds = new Set<string>();

  for (const special of dataset.specials) {
    const spEpisodes = getEpisodesForSpecial(special.special_id, dataset);
    if (spEpisodes.length === 0) continue;

    if (special.episode_count <= 1 && spEpisodes.length <= 1 && !special.entry_episode_id) {
      continue;
    }
    if (
      special.episode_count <= 1 &&
      spEpisodes.length <= 1 &&
      special.entry_episode_id === spEpisodes[0]?.episode_id
    ) {
      continue;
    }

    const resolution = resolveSpecialEntry(special, spEpisodes, dataset);
    const entryEp = resolution.entryEpisode;
    if (!entryEp) continue;

    for (const ep of spEpisodes) {
      coveredEpisodeIds.add(ep.episode_id);
    }

    if (requireEntryOriginalFull && !resolution.isEntryOriginalFull) {
      continue;
    }
    if (requireAnyPlayable && !resolution.isEntryPlayable) {
      continue;
    }

    units.push({
      kind: 'special',
      id: special.special_id,
      showId: special.show_id || entryEp.show_id || dataset.show_id,
      title_ko: special.title_ko,
      summary_ko: special.summary_ko || entryEp.synopsis_ko,
      availability_status: special.availability_status,
      yearLabel: formatSpecialYearLabel(special, entryEp),
      castMembers: collectCastMembersFromEpisodes(resolution.orderedArc),
      crossFormats: mergeCrossFormats(special.cross_formats, entryEp.cross_formats),
      primaryFormat: special.ontology.format[0] ?? entryEp.ontology.format[0],
      viewingContexts:
        special.ontology.viewing_context.length > 0
          ? special.ontology.viewing_context
          : entryEp.ontology.viewing_context,
      eraId: special.era_id || entryEp.era_id,
      special,
      orderedArc: resolution.orderedArc,
      entryEpisode: entryEp,
      resolution,
    });
  }

  for (const ep of dataset.episodes) {
    if (coveredEpisodeIds.has(ep.episode_id)) continue;
    if (requireEntryOriginalFull && !isOriginalFullPlayable(ep.youtube.availability_status)) {
      continue;
    }
    if (requireAnyPlayable && !isAnyPlayableStatus(ep.youtube.availability_status)) {
      continue;
    }

    const special = ep.special_id ? getSpecialById(ep.special_id, dataset) : undefined;
    units.push({
      kind: 'episode',
      id: ep.episode_id,
      showId: ep.show_id || dataset.show_id,
      title_ko: ep.title_ko,
      summary_ko: ep.synopsis_ko || special?.summary_ko || '',
      availability_status: ep.youtube.availability_status,
      yearLabel: ep.air_date.slice(0, 4),
      castMembers: collectCastMembersFromEpisodes([ep]),
      crossFormats: mergeCrossFormats(special?.cross_formats, ep.cross_formats),
      primaryFormat: special?.ontology.format[0] ?? ep.ontology.format[0],
      viewingContexts:
        ep.ontology.viewing_context.length > 0
          ? ep.ontology.viewing_context
          : (special?.ontology.viewing_context ?? []),
      eraId: ep.era_id,
      special,
      orderedArc: [ep],
      entryEpisode: ep,
    });
  }

  units.sort((a, b) => a.entryEpisode.global_number - b.entryEpisode.global_number);
  return units;
}

export function getSpecialCastMembers(
  special: Special,
  datasetOrEpisodes: ShowDataset | Episode[]
): string[] {
  let orderedArc: Episode[];
  if (Array.isArray(datasetOrEpisodes)) {
    const idSet = new Set(special.episode_ids);
    if (special.entry_episode_id) {
      idSet.add(special.entry_episode_id);
    }
    const matching = datasetOrEpisodes.filter(
      (ep) => ep.special_id === special.special_id || idSet.has(ep.episode_id)
    );
    orderedArc = buildOrderedSpecialArc(special, matching);
  } else {
    const spEpisodes = getEpisodesForSpecial(special.special_id, datasetOrEpisodes);
    orderedArc = buildOrderedSpecialArc(special, spEpisodes, datasetOrEpisodes);
  }

  return collectCastMembersFromEpisodes(orderedArc);
}

export function getEraCastMembers(era: Era, episodes: Episode[]): string[] {
  const seen = new Set<string>();
  const members: string[] = [];

  for (const rawName of era.core_cast ?? []) {
    const name = rawName.trim();
    if (name && !seen.has(name)) {
      seen.add(name);
      members.push(name);
    }
  }

  const eraEpisodes = episodes
    .filter((ep) => ep.era_id === era.era_id)
    .sort((a, b) => a.global_number - b.global_number);

  for (const ep of eraEpisodes) {
    for (const rawName of ep.cast_members ?? []) {
      const name = rawName.trim();
      if (name && !seen.has(name)) {
        seen.add(name);
        members.push(name);
      }
    }
  }

  return members;
}
