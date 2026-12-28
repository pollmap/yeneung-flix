import type {
  AvailabilityStatus,
  CanonicalTier,
  CoverageReport,
  CrossFormatId,
  Episode,
  Era,
  HubIndex,
  HubLineageTrack,
  HubRandomCard,
  HubSummaryUnit,
  PlaylistEntry,
  ShowDataset,
  ShowDnaProfile,
  ShowId,
  ShowMeta,
  Special,
  YearShowCell,
} from '../types/archive';
import {
  clearUnifiedCache,
  setHubForTest,
  setShowDatasetForTest,
} from '../lib/unifiedDataLoader';

export const ALL_MOCK_SHOW_IDS: readonly ShowId[] = [
  'mudo',
  '1n2d',
  'njttw',
  'great_escape',
  'earth_arcade',
  'running_man',
];

const SHOW_CONFIG: Record<
  ShowId,
  {
    titleKo: string;
    shortTitle: string;
    network: string;
    yearsLabel: string;
    accentColor: string;
    cast: string[];
    year: number;
    airDateBase: string;
    crossFormat: CrossFormatId;
    formatId: string;
    prefix: string;
    channelId: string;
    channelName: string;
  }
> = {
  mudo: {
    titleKo: '무한도전',
    shortTitle: '무한도전',
    network: 'MBC',
    yearsLabel: '2005–2018',
    accentColor: '#E50914',
    cast: ['유재석', '박명수', '정준하', '정형돈', '노홍철', '하하'],
    year: 2011,
    airDateBase: '2011-06-11',
    crossFormat: 'music_festival',
    formatId: 'music_festival_format',
    prefix: 'ic-s03-e',
    channelId: 'UChY4PXxJI0aJYsGT1X6INWA',
    channelName: '올끌 (All of MBClassic)',
  },
  '1n2d': {
    titleKo: '1박 2일 시즌 1',
    shortTitle: '1박 2일 S1',
    network: 'KBS',
    yearsLabel: '2007–2012',
    accentColor: '#38BDF8',
    cast: ['강호동', '이수근', '은지원', '김종민', '이승기', '엄태웅'],
    year: 2009,
    airDateBase: '2009-02-01',
    crossFormat: 'travel_survival',
    formatId: 'bokbulbok_survival',
    prefix: '1n2d-s01-e',
    channelId: 'UCK1sVuXaDvJeNwl9noN5nOA',
    channelName: 'KBS Entertain',
  },
  njttw: {
    titleKo: '신서유기',
    shortTitle: '신서유기',
    network: 'tvN',
    yearsLabel: '2015–2020',
    accentColor: '#FB923C',
    cast: ['강호동', '이수근', '은지원', '안재현', '규현', '송민호'],
    year: 2017,
    airDateBase: '2017-06-13',
    crossFormat: 'game_quiz',
    formatId: 'dragonball_mission',
    prefix: 'nj-s04-e',
    channelId: 'UCWYzc_p0GgfCepIWDHGFmEg',
    channelName: '디글 :Diggle',
  },
  great_escape: {
    titleKo: '대탈출',
    shortTitle: '대탈출',
    network: 'tvN',
    yearsLabel: '2018–2021',
    accentColor: '#F5C518',
    cast: ['강호동', '김종민', '김동현', '신동', '유병재', '피오'],
    year: 2018,
    airDateBase: '2018-07-01',
    crossFormat: 'chase_mystery',
    formatId: 'escape_mystery',
    prefix: 'ge-s01-e',
    channelId: 'UCWYzc_p0GgfCepIWDHGFmEg',
    channelName: '디글 :Diggle',
  },
  earth_arcade: {
    titleKo: '뿅뿅 지구오락실',
    shortTitle: '지구오락실',
    network: 'tvN',
    yearsLabel: '2022–2025',
    accentColor: '#EC4899',
    cast: ['이은지', '미미', '이영지', '안유진'],
    year: 2024,
    airDateBase: '2024-05-24',
    crossFormat: 'travel_survival',
    formatId: 'spin_off_healing',
    prefix: 'ea-sp-e',
    channelId: 'UCQ2O-iftmnlfrBuNsUUTofQ',
    channelName: '채널십오야',
  },
  running_man: {
    titleKo: '런닝맨',
    shortTitle: '런닝맨',
    network: 'SBS',
    yearsLabel: '2010–2026',
    accentColor: '#A855F7',
    cast: ['유재석', '지석진', '김종국', '하하', '송지효', '이광수', '개리'],
    year: 2011,
    airDateBase: '2011-12-25',
    crossFormat: 'chase_mystery',
    formatId: 'nametag_elimination',
    prefix: 'rm-s01-e',
    channelId: 'UC3re3ueOE_6VZK85zlEUWFA',
    channelName: 'SBS Catch',
  },
};

function statusToTier(status: AvailabilityStatus): CanonicalTier {
  switch (status) {
    case 'full_available':
      return 'original_single_full';
    case 'segmented_only':
      return 'original_segmented_playlist';
    case 'official_compilation':
      return 'official_episode_compilation';
    case 'official_highlight':
      return 'official_episode_highlight';
    case 'partial_available':
      return 'original_full_part';
    default:
      return 'unavailable';
  }
}

function makeEpId(showId: ShowId, num: number): string {
  const cfg = SHOW_CONFIG[showId];
  const pad = showId === 'great_escape' || showId === 'earth_arcade' || showId === 'njttw' ? 2 : 3;
  return `${cfg.prefix}${String(num).padStart(pad, '0')}`;
}

function makeEpisode(
  showId: ShowId,
  num: number,
  options: {
    specialId: string;
    titleKo: string;
    airDate: string;
    status: AvailabilityStatus;
    guests?: string[];
    videoId?: string;
    episodePlaylistId?: string | null;
    specialPlaylistId?: string | null;
    crossFormat?: CrossFormatId;
  }
): Episode {
  const cfg = SHOW_CONFIG[showId];
  const epId = makeEpId(showId, num);
  const tier = statusToTier(options.status);
  const vid = options.videoId ?? `${showId.slice(0, 4)}vid${String(num).padStart(4, '0')}`.slice(0, 11).padEnd(11, 'x');
  const isAvail = options.status !== 'unavailable_on_youtube';
  const thumb = isAvail ? `https://i.ytimg.com/vi/${vid}/maxresdefault.jpg` : null;
  const hqThumb = isAvail ? `https://i.ytimg.com/vi/${vid}/sddefault.jpg` : null;

  return {
    show_id: showId,
    episode_id: epId,
    global_number: num,
    era_id: `${showId}-era-1`,
    season_number: 1,
    season_label: '시즌 1',
    episode_number: num,
    air_date: options.airDate,
    title_ko: options.titleKo,
    title_en: `${showId} Episode ${num}`,
    ko_source: 'curated_ko',
    special_id: options.specialId,
    synopsis_ko: `${cfg.titleKo} ${options.titleKo} 시놉시스입니다.`,
    synopsis_en: `Synopsis for ${epId}`,
    filming_locations: ['서울 여의도'],
    cast_members: cfg.cast,
    guests: options.guests ?? [],
    runtime_min_est: 75,
    ontology: {
      format: [cfg.formatId],
      themes: ['chemistry_banter'],
      members_focus: ['group_all'],
      mood: ['chaotic_absurd'],
      viewing_context: ['meal_companion'],
      intensity: options.crossFormat === 'chase_mystery' ? 'high_focus' : 'medium_engage',
    },
    cross_formats: [options.crossFormat ?? cfg.crossFormat],
    relations: {
      prev_episode_id: num > 1 ? makeEpId(showId, num - 1) : null,
      next_episode_id: num < 4 ? makeEpId(showId, num + 1) : null,
      sequel_ids: [],
      related_special_ids: [],
    },
    thumbnail_url: thumb,
    hq_thumbnail_url: hqThumb,
    youtube: {
      availability_status: options.status,
      canonical_tier: tier,
      episode_playlist_id: options.episodePlaylistId ?? null,
      special_playlist_id: options.specialPlaylistId ?? null,
      parts: isAvail
        ? [
            {
              video_id: vid,
              part_index: 1,
              title: `[${cfg.titleKo}] ${options.titleKo}`,
              channel_id: cfg.channelId,
              channel_name: cfg.channelName,
              duration_sec: 4200,
              tier,
              match_confidence: 0.98,
              match_reason: 'mock_fixture',
              thumbnail_url: thumb ?? '',
              hq_thumbnail_url: hqThumb ?? '',
            },
          ]
        : [],
      dedup_removed_count: 0,
    },
  };
}

export function buildMockShowDataset(showId: ShowId): ShowDataset {
  const cfg = SHOW_CONFIG[showId];
  const spMultiId = `${showId}-sp-multi`;
  const spSingleId = `${showId}-sp-single`;

  const ep1 = makeEpisode(showId, 1, {
    specialId: spMultiId,
    titleKo: `${cfg.shortTitle} 레전드 특집 1부`,
    airDate: cfg.airDateBase,
    status: 'full_available',
    guests: ['아이유'],
    videoId: `${showId.replace('_', '').slice(0, 3)}00000001`.padEnd(11, 'a'),
  });

  const ep2 = makeEpisode(showId, 2, {
    specialId: spMultiId,
    titleKo: `${cfg.shortTitle} 레전드 특집 2부`,
    airDate: cfg.airDateBase.slice(0, 8) + '15',
    status: showId === 'great_escape' ? 'official_compilation' : 'full_available',
    guests: ['아이유'],
    videoId:
      showId === 'great_escape'
        ? ep1.youtube.parts[0].video_id
        : `${showId.replace('_', '').slice(0, 3)}00000002`.padEnd(11, 'b'),
  });

  const ep3 = makeEpisode(showId, 3, {
    specialId: spSingleId,
    titleKo: `${cfg.shortTitle} 단편 명작`,
    airDate: `${cfg.year}-09-10`,
    status: showId === 'njttw' ? 'official_highlight' : 'partial_available',
    videoId: `${showId.replace('_', '').slice(0, 3)}00000003`.padEnd(11, 'c'),
    crossFormat: 'game_quiz',
  });

  const ep4 = makeEpisode(showId, 4, {
    specialId: `${showId}-sp-unavail`,
    titleKo: `${cfg.shortTitle} 미등록 회차`,
    airDate: `${cfg.year}-10-01`,
    status: 'unavailable_on_youtube',
  });

  const episodes = [ep1, ep2, ep3, ep4];

  const spMulti: Special = {
    show_id: showId,
    special_id: spMultiId,
    title_ko: `${cfg.shortTitle} 대표 연작 아크`,
    summary_ko: `${cfg.titleKo}의 2부작 대표 특집입니다.`,
    era_id: `${showId}-era-1`,
    episode_ids: [ep1.episode_id, ep2.episode_id],
    episode_count: 2,
    start_date: ep1.air_date,
    end_date: ep2.air_date,
    ontology: ep1.ontology,
    cross_formats: [cfg.crossFormat],
    playlist_id: null,
    availability_status: 'full_available',
    total_original_parts: showId === 'great_escape' ? 1 : 2,
    total_duration_sec: showId === 'great_escape' ? 4200 : 8400,
    thumbnail_url: ep1.thumbnail_url,
    preview_thumbnails: ep1.thumbnail_url ? [ep1.thumbnail_url] : [],
    preview_hq_thumbnails: ep1.hq_thumbnail_url ? [ep1.hq_thumbnail_url] : [],
    special_type: 'multi_arc',
    entry_episode_id: ep1.episode_id,
    co_aired_special_ids: [],
  };

  const spSingle: Special = {
    show_id: showId,
    special_id: spSingleId,
    title_ko: ep3.title_ko,
    summary_ko: `${cfg.titleKo} 단편 특집입니다.`,
    era_id: `${showId}-era-1`,
    episode_ids: [ep3.episode_id],
    episode_count: 1,
    start_date: ep3.air_date,
    end_date: ep3.air_date,
    ontology: ep3.ontology,
    cross_formats: ['game_quiz'],
    playlist_id: null,
    availability_status: ep3.youtube.availability_status,
    total_original_parts: 1,
    total_duration_sec: 4200,
    thumbnail_url: ep3.thumbnail_url,
    preview_thumbnails: ep3.thumbnail_url ? [ep3.thumbnail_url] : [],
    preview_hq_thumbnails: ep3.hq_thumbnail_url ? [ep3.hq_thumbnail_url] : [],
    special_type: 'single_classic',
    entry_episode_id: ep3.episode_id,
    co_aired_special_ids: [],
  };

  const spUnavail: Special = {
    show_id: showId,
    special_id: `${showId}-sp-unavail`,
    title_ko: ep4.title_ko,
    summary_ko: '미등록 회차입니다.',
    era_id: `${showId}-era-1`,
    episode_ids: [ep4.episode_id],
    episode_count: 1,
    start_date: ep4.air_date,
    end_date: ep4.air_date,
    ontology: ep4.ontology,
    cross_formats: ['talk_special'],
    playlist_id: null,
    availability_status: 'unavailable_on_youtube',
    total_original_parts: 0,
    total_duration_sec: 0,
    special_type: 'single_classic',
    entry_episode_id: ep4.episode_id,
    co_aired_special_ids: [],
  };

  const era: Era = {
    show_id: showId,
    era_id: `${showId}-era-1`,
    name_ko: `${cfg.shortTitle} 황금기`,
    short_label: '전성기',
    start_date: ep1.air_date,
    end_date: ep4.air_date,
    episode_count: 4,
    summary_ko: `${cfg.titleKo} 전성기 구간입니다.`,
    core_cast: cfg.cast,
  };

  const playlists: PlaylistEntry[] = [];

  const coverageReport: CoverageReport = {
    show_id: showId,
    generated_at: '2026-12-28T00:00:00Z',
    total_episodes: 4,
    status_counts: {
      full_available: ep1.youtube.availability_status === 'full_available' ? 2 : 1,
      segmented_only: 0,
      official_compilation: ep2.youtube.availability_status === 'official_compilation' ? 1 : 0,
      official_highlight: ep3.youtube.availability_status === 'official_highlight' ? 1 : 0,
      partial_available: ep3.youtube.availability_status === 'partial_available' ? 1 : 0,
      unavailable_on_youtube: 1,
    },
    tier_counts: {
      original_full_part: ep3.youtube.availability_status === 'partial_available' ? 1 : 0,
      original_single_full: ep2.youtube.availability_status === 'full_available' ? 2 : 1,
      original_segmented_playlist: 0,
      official_episode_compilation: ep2.youtube.availability_status === 'official_compilation' ? 1 : 0,
      official_episode_highlight: ep3.youtube.availability_status === 'official_highlight' ? 1 : 0,
      edited_highlight: 0,
      edited_compilation: 0,
      unavailable: 1,
    },
    total_youtube_videos_scanned: 10,
    unique_catalog_videos: 3,
    dedup_removed_total: 1,
    excluded_edited_count: 2,
    excluded_live_or_invalid_count: 1,
    unmatched_episode_ids: [ep4.episode_id],
    ko_source_counts: {
      youtube_official: 0,
      kowiki: 0,
      curated_ko: 4,
      enwiki_localized: 0,
    },
    thumbnail_probe_stats: {
      verified_live_count: 3,
      optimistic_fallback_count: 0,
      maxres_count: 3,
      sd_count: 0,
      hq_count: 0,
      mq_count: 0,
      rejected_count: 0,
    },
  };

  return {
    show_id: showId,
    meta: buildMockShowMeta(showId),
    episodes,
    specials: [spMulti, spSingle, spUnavail],
    eras: [era],
    playlists,
    coverageReport,
  };
}

export function buildMockShowMeta(showId: ShowId): ShowMeta {
  const cfg = SHOW_CONFIG[showId];
  return {
    show_id: showId,
    title_ko: cfg.titleKo,
    short_title: cfg.shortTitle,
    network: cfg.network,
    years_label: cfg.yearsLabel,
    accent_color: cfg.accentColor,
    logo_path: `brand/${showId}.png`,
    episode_count: 4,
    special_count: 3,
    playable_count: 3,
    full_or_compilation_count: 2,
    summary_ko: `${cfg.titleKo} 아카이브 요약입니다.`,
    signature_cast: cfg.cast,
    default_tier_note_ko: `${cfg.channelName} 공식 영상으로 구성됩니다.`,
    format_labels: { [cfg.formatId]: cfg.shortTitle },
    mood_labels: { chaotic_absurd: '대환장 웃음' },
    theme_labels: { chemistry_banter: '멤버 케미' },
  };
}

export function getMockShowsMeta(): ShowMeta[] {
  return ALL_MOCK_SHOW_IDS.map((id) => buildMockShowMeta(id));
}

export function getMockHubIndex(): HubIndex {
  const datasets = ALL_MOCK_SHOW_IDS.map((id) => buildMockShowDataset(id));

  const heroCandidates: HubSummaryUnit[] = datasets.map((ds) => {
    const sp = ds.specials[0];
    const ep = ds.episodes[0];
    return {
      id: sp.special_id,
      kind: 'special',
      show_id: ds.show_id,
      title_ko: sp.title_ko,
      summary_ko: sp.summary_ko,
      year_label: String(SHOW_CONFIG[ds.show_id].year),
      air_date: sp.start_date,
      availability_status: sp.availability_status,
      canonical_tier: ep.youtube.canonical_tier,
      cross_formats: sp.cross_formats,
      primary_format: sp.ontology.format[0],
      era_id: sp.era_id,
      cast_members: ep.cast_members,
      entry_episode_id: ep.episode_id,
      episode_count: sp.episode_count,
      total_duration_sec: sp.total_duration_sec,
      thumbnail_url: ep.thumbnail_url,
      hq_thumbnail_url: ep.hq_thumbnail_url,
      special_id: sp.special_id,
      playlist_id: sp.playlist_id,
      video_ids: ep.youtube.parts.map((p) => p.video_id),
    };
  });

  const extraUnits: HubSummaryUnit[] = datasets.slice(0, 4).map((ds) => {
    const ep = ds.episodes[2];
    return {
      id: ep.episode_id,
      kind: 'episode',
      show_id: ds.show_id,
      title_ko: ep.title_ko,
      summary_ko: ep.synopsis_ko,
      year_label: ep.air_date.slice(0, 4),
      air_date: ep.air_date,
      availability_status: ep.youtube.availability_status,
      canonical_tier: ep.youtube.canonical_tier,
      cross_formats: ep.cross_formats,
      primary_format: ep.ontology.format[0],
      era_id: ep.era_id,
      cast_members: ep.cast_members,
      entry_episode_id: ep.episode_id,
      episode_count: 1,
      total_duration_sec: 4200,
      thumbnail_url: ep.thumbnail_url,
      hq_thumbnail_url: ep.hq_thumbnail_url,
      special_id: ep.special_id,
      playlist_id: null,
      video_ids: ep.youtube.parts.map((p) => p.video_id),
    };
  });

  const top10Units = [...heroCandidates, ...extraUnits].slice(0, 10);

  const randomPool: HubRandomCard[] = datasets.flatMap((ds) =>
    ds.episodes.slice(0, 3).map((ep, idx) => ({
      id: `${ds.show_id}-rand-${idx + 1}`,
      kind: idx === 0 ? ('special' as const) : ('episode' as const),
      show_id: ds.show_id,
      title_ko: ep.title_ko,
      year_label: ep.air_date.slice(0, 4),
      air_date: ep.air_date,
      availability_status: ep.youtube.availability_status,
      cross_formats: ep.cross_formats,
      primary_format: ep.ontology.format[0],
      era_id: ep.era_id,
      entry_episode_id: ep.episode_id,
      special_id: ep.special_id,
      thumbnail_url: ep.thumbnail_url,
      watch_video_id: ep.youtube.parts[0]?.video_id ?? null,
    }))
  );

  const yearShowMatrix: YearShowCell[] = ALL_MOCK_SHOW_IDS.map((showId) => ({
    year: SHOW_CONFIG[showId].year,
    show_id: showId,
    episode_count: 4,
    playable_count: 3,
    format_counts: { [SHOW_CONFIG[showId].crossFormat]: 4 },
  }));

  const showDnaProfiles: ShowDnaProfile[] = ALL_MOCK_SHOW_IDS.map((showId, idx) => {
    const ds = datasets[idx];
    return {
      show_id: showId,
      axes: [
        { axis_id: 'chase_mystery', label_ko: '추격·방탈출', score: 40 + idx * 8, count: 10 },
        { axis_id: 'travel_survival', label_ko: '여행·생존', score: 75 - idx * 5, count: 12 },
        { axis_id: 'music_festival', label_ko: '가요제·무대', score: 55, count: 6 },
        { axis_id: 'skit_office', label_ko: '콩트·상황극', score: 48, count: 5 },
        { axis_id: 'game_quiz', label_ko: '게임·퀴즈', score: 64, count: 9 },
        { axis_id: 'long_challenge', label_ko: '장기·도전', score: 68, count: 8 },
        { axis_id: 'talk_special', label_ko: '토크·스페셜', score: 70, count: 7 },
      ],
      representative_episode_id: ds.episodes[0].episode_id,
      availability_status: 'full_available',
    };
  });

  const lineageTracks: HubLineageTrack[] = ALL_MOCK_SHOW_IDS.map((showId, idx) => {
    const ds = datasets[idx];
    return {
      track_id: `${showId}-track`,
      show_id: showId,
      title_ko: `${SHOW_CONFIG[showId].shortTitle} 시그니처`,
      subtitle_ko: `${SHOW_CONFIG[showId].titleKo} 대표 계보입니다.`,
      milestones: [
        {
          id: ds.specials[0].special_id,
          show_id: showId,
          year: SHOW_CONFIG[showId].year,
          title_ko: ds.specials[0].title_ko,
          episode_id: ds.episodes[0].episode_id,
          special_id: ds.specials[0].special_id,
          availability_status: 'full_available',
          note_ko: '대표 연작 아크입니다.',
        },
        {
          id: ds.specials[1].special_id,
          show_id: showId,
          year: SHOW_CONFIG[showId].year,
          title_ko: ds.specials[1].title_ko,
          episode_id: ds.episodes[2].episode_id,
          special_id: ds.specials[1].special_id,
          availability_status: ds.episodes[2].youtube.availability_status,
          note_ko: '대표 단편 특집입니다.',
        },
      ],
    };
  });

  const contactSheet: HubSummaryUnit[] = datasets.flatMap((ds) => [
    {
      ...heroCandidates.find((h) => h.show_id === ds.show_id)!,
      id: `${ds.show_id}-cs-1`,
    },
    {
      ...heroCandidates.find((h) => h.show_id === ds.show_id)!,
      id: `${ds.show_id}-cs-2`,
      entry_episode_id: ds.episodes[2].episode_id,
      title_ko: ds.episodes[2].title_ko,
    },
  ]);

  return {
    generated_at: '2026-12-28T00:00:00Z',
    cross_formats: [
      { id: 'chase_mystery', label_ko: '추격·방탈출·두뇌 심리전', short_ko: '추격·방탈출', color: '#E50914' },
      { id: 'travel_survival', label_ko: '여행·야생 생존·복불복', short_ko: '여행·생존', color: '#2DD4BF' },
      { id: 'music_festival', label_ko: '가요제·콘서트·무대', short_ko: '가요제·무대', color: '#F5C518' },
      { id: 'skit_office', label_ko: '콩트·무한상사·상황극', short_ko: '콩트·상황극', color: '#FB923C' },
      { id: 'game_quiz', label_ko: '게임·퀴즈·인물·미션', short_ko: '게임·퀴즈', color: '#60A5FA' },
      { id: 'long_challenge', label_ko: '장기 프로젝트·대형 미션', short_ko: '장기 프로젝트', color: '#46D369' },
      { id: 'talk_special', label_ko: '토크·연말·스페셜·멤버십', short_ko: '토크·스페셜', color: '#38BDF8' },
    ],
    hero_candidates: heroCandidates,
    top10_units: top10Units,
    themed_rails: [
      {
        rail_id: 'chase-mystery',
        title_ko: '추격·방탈출·두뇌 심리전',
        subtitle_ko: '대탈출·런닝맨·무한도전 대표 추격전',
        cross_format_filter: 'chase_mystery',
        show_filter: null,
        items: heroCandidates,
      },
      {
        rail_id: 'travel-survival',
        title_ko: '여행·야생 생존·복불복',
        subtitle_ko: '1박 2일·지구오락실·신서유기 로드트립',
        cross_format_filter: 'travel_survival',
        show_filter: null,
        items: [...heroCandidates].reverse(),
      },
    ],
    random_pool: randomPool,
    atlas_overview: {
      year_show_matrix: yearShowMatrix,
      show_dna_profiles: showDnaProfiles,
      lineage_tracks: lineageTracks,
      contact_sheet: contactSheet,
    },
  };
}

export function installAllTestDatasets(): {
  shows: ShowMeta[];
  hub: HubIndex;
  datasets: Record<ShowId, ShowDataset>;
} {
  clearUnifiedCache();
  const shows = getMockShowsMeta();
  const hub = getMockHubIndex();
  setHubForTest(shows, hub);
  const datasets = {} as Record<ShowId, ShowDataset>;
  for (const id of ALL_MOCK_SHOW_IDS) {
    const ds = buildMockShowDataset(id);
    datasets[id] = ds;
    setShowDatasetForTest(id, ds);
  }
  return { shows, hub, datasets };
}
