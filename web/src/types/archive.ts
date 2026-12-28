export type ShowId =
  | 'mudo'
  | '1n2d'
  | 'running_man'
  | 'great_escape'
  | 'the_genius'
  | 'crime_scene'
  | 'njttw'
  | 'kangs_kitchen'
  | 'earth_arcade'
  | 'game_caterers'
  | 'you_quiz'
  | 'knowing_bros';

export type UniverseId =
  | 'terrestrial_legends'
  | 'brain_mystery'
  | 'na_pd_universe'
  | 'talk_classroom';

export type ActiveShowFilter = 'all' | ShowId;
export type ActiveUniverseFilter = 'all' | UniverseId;

export type AvailabilityStatus =
  | 'full_available'
  | 'segmented_only'
  | 'official_compilation'
  | 'official_highlight'
  | 'partial_available'
  | 'unavailable_on_youtube';

export type CanonicalTier =
  | 'original_full_part'
  | 'original_single_full'
  | 'original_segmented_playlist'
  | 'official_episode_compilation'
  | 'official_episode_highlight'
  | 'edited_highlight'
  | 'edited_compilation'
  | 'unavailable';

export type CrossFormatId =
  | 'chase_mystery'
  | 'travel_survival'
  | 'music_festival'
  | 'skit_office'
  | 'game_quiz'
  | 'long_challenge'
  | 'talk_special';

export type KoSource =
  | 'youtube_official'
  | 'kowiki'
  | 'curated_ko'
  | 'enwiki_localized';

export type PlaylistKind =
  | 'official_special'
  | 'official_monthly'
  | 'official_episode_segmented'
  | 'curated_official_special';

export type SpecialType = 'multi_arc' | 'season_era' | 'single_classic';

export type RelationshipType =
  | 'spinoff_direct'
  | 'pd_lineage'
  | 'genre_twin'
  | 'cast_bridge'
  | 'format_dna';

export interface UniverseMeta {
  universe_id: UniverseId;
  title_ko: string;
  short_title: string;
  accent_color: string;
  show_ids: ShowId[];
  meaning_ko: string;
  core_dna: string;
  signature_traits: string[];
}

export interface BridgeEpisodeRef {
  show_id: ShowId;
  episode_id: string;
  special_id?: string | null;
  title_ko: string;
  role_ko: string;
}

export interface ShowRelationship {
  id: string;
  from_show_id: ShowId;
  to_show_id: ShowId;
  relation_type: RelationshipType;
  relation_label_ko: string;
  bidirectional: boolean;
  strength: number;
  title_ko: string;
  meaning_ko: string;
  shared_people: string[];
  bridge_episodes: BridgeEpisodeRef[];
}

export interface RelationshipCatalog {
  generated_at: string;
  universes: UniverseMeta[];
  relationships: ShowRelationship[];
  cross_formats?: CrossFormatMeta[];
}

export interface SearchIndexEntry {
  id: string;
  kind: 'special' | 'episode';
  show_id: ShowId;
  special_id?: string | null;
  title_ko: string;
  episode_number?: number | null;
  air_date: string;
  availability_status: AvailabilityStatus;
  duration_sec: number;
  cross_formats: CrossFormatId[];
  cast_members: string[];
  guests: string[];
  themes: string[];
  locations: string[];
  primary_video_id?: string | null;
  thumbnail_url?: string | null;
  hq_thumbnail_url?: string | null;
}

export interface ShowMeta {
  show_id: ShowId;
  universe_id?: UniverseId;
  title_ko: string;
  short_title: string;
  network: string;
  years_label: string;
  accent_color: string;
  logo_path: string;
  episode_count: number;
  special_count: number;
  playable_count: number;
  full_or_compilation_count: number;
  summary_ko: string;
  signature_cast: string[];
  default_tier_note_ko: string;
  format_labels: Record<string, string>;
  mood_labels: Record<string, string>;
  theme_labels: Record<string, string>;
}

export interface CrossFormatMeta {
  id: CrossFormatId;
  label_ko: string;
  short_ko: string;
  color: string;
  meaning_ko?: string;
}

export interface Era {
  show_id: ShowId;
  era_id: string;
  name_ko: string;
  short_label: string;
  start_date: string;
  end_date: string;
  episode_count: number;
  summary_ko: string;
  core_cast: string[];
}

export interface SubArcChapter {
  chapter_id: string;
  title_ko: string;
  episode_ids: string[];
  summary_ko: string;
}

export interface EpisodeOntology {
  format: string[];
  themes: string[];
  members_focus: string[];
  mood: string[];
  viewing_context: string[];
  intensity: string;
}

export interface EpisodeRelations {
  prev_episode_id: string | null;
  next_episode_id: string | null;
  sequel_ids: string[];
  related_special_ids: string[];
}

export interface YouTubePart {
  video_id: string;
  part_index: number;
  special_playlist_index?: number | null;
  title: string;
  channel_id: string;
  channel_name: string;
  duration_sec: number;
  tier: CanonicalTier;
  match_confidence: number;
  match_reason: string;
  thumbnail_url?: string | null;
  hq_thumbnail_url?: string | null;
}

export interface EpisodeYouTubeInfo {
  availability_status: AvailabilityStatus;
  canonical_tier: CanonicalTier;
  episode_playlist_id: string | null;
  special_playlist_id: string | null;
  parts: YouTubePart[];
  dedup_removed_count: number;
  compilation_scope_ko?: string | null;
}

export interface Episode {
  show_id: ShowId;
  episode_id: string;
  global_number: number;
  era_id: string;
  season_number: number;
  season_label: string;
  episode_number: number;
  air_date: string;
  title_ko: string;
  title_en: string;
  ko_source: KoSource;
  special_id: string | null;
  synopsis_ko: string;
  synopsis_en: string;
  filming_locations: string[];
  cast_members: string[];
  guests: string[];
  runtime_min_est: number;
  ontology: EpisodeOntology;
  cross_formats: CrossFormatId[];
  relations: EpisodeRelations;
  youtube: EpisodeYouTubeInfo;
  thumbnail_url?: string | null;
  hq_thumbnail_url?: string | null;
  sub_themes?: string[];
  signature_moment_ko?: string | null;
}

export interface Special {
  show_id: ShowId;
  special_id: string;
  title_ko: string;
  summary_ko: string;
  era_id: string;
  episode_ids: string[];
  episode_count: number;
  start_date: string;
  end_date: string;
  ontology: EpisodeOntology;
  cross_formats: CrossFormatId[];
  playlist_id: string | null;
  availability_status: AvailabilityStatus;
  total_original_parts: number;
  total_duration_sec: number;
  thumbnail_url?: string | null;
  preview_thumbnails?: string[] | null;
  preview_hq_thumbnails?: string[] | null;
  special_type?: SpecialType;
  entry_episode_id?: string | null;
  co_aired_special_ids?: string[];
  series_group_id?: string | null;
  series_group_label?: string | null;
  sub_themes?: string[];
  signature_quotes?: string[];
  related_special_ids?: string[];
  sequel_special_ids?: string[];
  sub_arc_chapters?: SubArcChapter[];
}

export interface PlaylistEntry {
  show_id?: ShowId;
  playlist_id: string;
  title: string;
  channel_id: string;
  channel_name: string;
  kind: PlaylistKind;
  verified_official_only: boolean;
  special_id: string | null;
  episode_id: string | null;
  video_ids: string[];
  item_count: number;
  total_duration_sec: number;
  is_reverse_order?: boolean;
}

export interface ThumbnailProbeStats {
  verified_live_count: number;
  optimistic_fallback_count: number;
  maxres_count: number;
  sd_count: number;
  hq_count: number;
  mq_count: number;
  rejected_count?: number;
}

export interface CoverageReport {
  show_id?: ShowId;
  generated_at: string;
  total_episodes: number;
  status_counts: Record<AvailabilityStatus, number>;
  tier_counts: Record<CanonicalTier, number>;
  total_youtube_videos_scanned: number;
  unique_catalog_videos: number;
  dedup_removed_total: number;
  excluded_edited_count: number;
  excluded_live_or_invalid_count: number;
  unmatched_episode_ids: string[];
  ko_source_counts: Record<KoSource, number>;
  thumbnail_probe_stats?: ThumbnailProbeStats;
}

export interface ShowDataset {
  show_id: ShowId;
  meta?: ShowMeta;
  episodes: Episode[];
  specials: Special[];
  eras: Era[];
  playlists: PlaylistEntry[];
  coverageReport: CoverageReport;
}

export interface HubSummaryUnit {
  id: string;
  kind: 'special' | 'episode';
  show_id: ShowId;
  title_ko: string;
  summary_ko: string;
  year_label: string;
  air_date: string;
  availability_status: AvailabilityStatus;
  canonical_tier: CanonicalTier;
  cross_formats: CrossFormatId[];
  primary_format: string;
  era_id: string;
  cast_members: string[];
  entry_episode_id: string;
  episode_count: number;
  total_duration_sec: number;
  thumbnail_url?: string | null;
  hq_thumbnail_url?: string | null;
  special_id?: string | null;
  playlist_id?: string | null;
  video_ids: string[];
}

export interface HubRandomCard {
  id: string;
  kind: 'special' | 'episode';
  show_id: ShowId;
  title_ko: string;
  year_label: string;
  air_date: string;
  availability_status: AvailabilityStatus;
  cross_formats: CrossFormatId[];
  primary_format: string;
  era_id: string;
  entry_episode_id: string;
  special_id?: string | null;
  thumbnail_url?: string | null;
  watch_video_id?: string | null;
}

export interface HubThemedRail {
  rail_id: string;
  title_ko: string;
  subtitle_ko: string;
  cross_format_filter?: CrossFormatId | null;
  show_filter?: ShowId | null;
  items: HubSummaryUnit[];
}

export interface YearShowCell {
  year: number;
  show_id: ShowId;
  episode_count: number;
  playable_count: number;
  format_counts: Record<string, number>;
}

export interface ShowDnaAxis {
  axis_id: string;
  label_ko: string;
  score: number;
  count: number;
}

export interface ShowDnaProfile {
  show_id: ShowId;
  axes: ShowDnaAxis[];
  representative_episode_id: string;
  availability_status: AvailabilityStatus;
}

export interface HubAtlasOverview {
  year_show_matrix: YearShowCell[];
  show_dna_profiles: ShowDnaProfile[];
  contact_sheet: HubSummaryUnit[];
}

export interface HubIndex {
  generated_at: string;
  cross_formats: CrossFormatMeta[];
  hero_candidates: HubSummaryUnit[];
  top10_units: HubSummaryUnit[];
  themed_rails: HubThemedRail[];
  random_pool: HubRandomCard[];
  atlas_overview: HubAtlasOverview;
}

export interface UnifiedCoverageReport {
  generated_at: string;
  total_shows: number;
  total_episodes: number;
  total_specials: number;
  total_playable_episodes: number;
  shows: Record<ShowId, CoverageReport>;
  overall_thumbnail_probe: ThumbnailProbeStats;
}

export interface InitialHubData {
  shows: ShowMeta[];
  hub: HubIndex;
  relationships: RelationshipCatalog;
}

export type NavTab = 'home' | 'specials' | 'episodes' | 'random';

export type BrowseSortMode = 'balanced' | 'chronological' | 'newest' | 'episode_count' | 'availability';

export type SpecialScopeFilter = 'all' | 'multi' | 'single';

export interface BrowseFilterState {
  query: string;
  showId: ActiveShowFilter;
  eraId: string;
  year: number | null;
  crossFormat: CrossFormatId | '';
  format: string;
  mood: string;
  onlyFullAvailable: boolean;
  specialScope: SpecialScopeFilter;
  sort: BrowseSortMode;
}

export interface SeriesEntryResolution {
  special: Special;
  orderedArc: Episode[];
  firstEpisode: Episode | undefined;
  entryEpisode: Episode | undefined;
  entryPartIndex: number | undefined;
  totalCount: number;
  activeEpisode: Episode | undefined;
  isMultiPart: boolean;
  isEntryPlayable: boolean;
  isEntryOriginalFull: boolean;
}

export interface SeriesEntryUnit {
  kind: 'special' | 'episode';
  id: string;
  showId: ShowId;
  title_ko: string;
  summary_ko: string;
  availability_status: AvailabilityStatus;
  yearLabel: string;
  castMembers: string[];
  crossFormats: CrossFormatId[];
  primaryFormat: string | undefined;
  viewingContexts: string[];
  eraId: string;
  special?: Special;
  orderedArc: Episode[];
  entryEpisode: Episode;
  resolution?: SeriesEntryResolution;
}

export interface MoodPreset {
  id: string;
  label_ko: string;
  crossFormatIds?: CrossFormatId[];
  formatIds?: string[];
  moodIds?: string[];
  viewingContextIds?: string[];
  themeIds?: string[];
}

export interface MoodRecommendation {
  kind: 'special' | 'episode';
  id: string;
  showId: ShowId;
  title_ko: string;
  summary_ko: string;
  availability_status: AvailabilityStatus;
  special?: Special;
  orderedArc: Episode[];
  entryEpisode: Episode;
  yearLabel: string;
  castMembers: string[];
  unit: SeriesEntryUnit;
}

export type YouTubeUrlMode = 'https' | 'android_intent';
export type YouTubeLinkLevel = 1 | 2 | 3;

export interface YouTubePartLink {
  episodeId: string;
  episodeTitle: string;
  globalNumber: number;
  partIndex: number;
  videoId: string;
  title: string;
  durationSec: number;
  url: string;
  httpsUrl: string;
}

export interface YouTubeQueueBatch {
  batchIndex: number;
  label: string;
  videoIds: string[];
  episodeIds: string[];
  url: string;
  httpsUrl: string;
  partLinks: YouTubePartLink[];
}

export interface YouTubeExportBundle {
  videoIds: string[];
  idsNewline: string;
  idsComma: string;
  urlsNewline: string;
  watchVideosUrls: string[];
}

export interface YouTubeLinkPlan {
  isAvailable: boolean;
  level: YouTubeLinkLevel | null;
  strategyLabel: string;
  primaryUrl: string | null;
  primaryHttpsUrl: string | null;
  playlistId: string | null;
  batches: YouTubeQueueBatch[];
  partLinks: YouTubePartLink[];
  totalVideos: number;
  exportBundle: YouTubeExportBundle;
  noteKo: string;
}
