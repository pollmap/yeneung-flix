import type {
  AvailabilityStatus,
  CanonicalTier,
  CoverageReport,
  CrossFormatId,
  Episode,
  Era,
  HubIndex,
  HubRandomCard,
  HubSummaryUnit,
  PlaylistEntry,
  RelationshipCatalog,
  SearchIndexEntry,
  ShowDataset,
  ShowDnaProfile,
  ShowId,
  ShowMeta,
  ShowRelationship,
  Special,
  UniverseId,
  YearShowCell,
} from '../types/archive';
import {
  ORDERED_SHOW_IDS,
  ORDERED_UNIVERSE_IDS,
  SHOW_UNIVERSE_BY_ID,
  UNIVERSE_META,
} from '../lib/formatters';
import {
  clearUnifiedCache,
  setHubForTest,
  setSearchIndexForTest,
  setShowDatasetForTest,
} from '../lib/unifiedDataLoader';

export const ALL_MOCK_SHOW_IDS: readonly ShowId[] = ORDERED_SHOW_IDS;

const SHOW_CONFIG: Record<
  ShowId,
  {
    titleKo: string;
    shortTitle: string;
    universeId: UniverseId;
    network: string;
    yearsLabel: string;
    accentColor: string;
    cast: string[];
    year: number;
    airDateBase: string;
    crossFormat: CrossFormatId;
    formatId: string;
    prefix: string;
    pad: number;
    channelId: string;
    channelName: string;
  }
> = {
  mudo: {
    titleKo: '무한도전',
    shortTitle: '무한도전',
    universeId: 'terrestrial_legends',
    network: 'MBC',
    yearsLabel: '2005–2018',
    accentColor: '#E50914',
    cast: ['유재석', '박명수', '정준하', '정형돈', '노홍철', '하하'],
    year: 2011,
    airDateBase: '2011-06-11',
    crossFormat: 'music_festival',
    formatId: 'music_festival_format',
    prefix: 'ic-s03-e',
    pad: 3,
    channelId: 'UChY4PXxJI0aJYsGT1X6INWA',
    channelName: '올끌 (All of MBClassic)',
  },
  '1n2d': {
    titleKo: '1박 2일 시즌 1',
    shortTitle: '1박 2일 S1',
    universeId: 'terrestrial_legends',
    network: 'KBS',
    yearsLabel: '2007–2012',
    accentColor: '#38BDF8',
    cast: ['강호동', '이수근', '은지원', '김종민', '이승기', '엄태웅'],
    year: 2009,
    airDateBase: '2009-02-01',
    crossFormat: 'travel_survival',
    formatId: 'bokbulbok_survival',
    prefix: '1n2d-s01-e',
    pad: 3,
    channelId: 'UCK1sVuXaDvJeNwl9noN5nOA',
    channelName: 'KBS Entertain',
  },
  running_man: {
    titleKo: '런닝맨',
    shortTitle: '런닝맨',
    universeId: 'terrestrial_legends',
    network: 'SBS',
    yearsLabel: '2010–2026',
    accentColor: '#A855F7',
    cast: ['유재석', '지석진', '김종국', '하하', '송지효', '이광수', '개리'],
    year: 2011,
    airDateBase: '2011-12-25',
    crossFormat: 'chase_mystery',
    formatId: 'nametag_elimination',
    prefix: 'rm-s01-e',
    pad: 3,
    channelId: 'UC3re3ueOE_6VZK85zlEUWFA',
    channelName: 'SBS Catch',
  },
  great_escape: {
    titleKo: '대탈출',
    shortTitle: '대탈출',
    universeId: 'brain_mystery',
    network: 'tvN',
    yearsLabel: '2018–2021',
    accentColor: '#F5C518',
    cast: ['강호동', '김종민', '김동현', '신동', '유병재', '피오'],
    year: 2018,
    airDateBase: '2018-07-01',
    crossFormat: 'chase_mystery',
    formatId: 'escape_mystery',
    prefix: 'ge-s01-e',
    pad: 2,
    channelId: 'UCWYzc_p0GgfCepIWDHGFmEg',
    channelName: '디글 :Diggle',
  },
  the_genius: {
    titleKo: '더 지니어스',
    shortTitle: '더 지니어스',
    universeId: 'brain_mystery',
    network: 'tvN',
    yearsLabel: '2013–2015',
    accentColor: '#10B981',
    cast: ['홍진호', '이상민', '장동민', '오현민', '김경훈'],
    year: 2013,
    airDateBase: '2013-04-26',
    crossFormat: 'chase_mystery',
    formatId: 'survival_deathmatch',
    prefix: 'tg-s01-e',
    pad: 2,
    channelId: 'UCWYzc_p0GgfCepIWDHGFmEg',
    channelName: '디글 :Diggle',
  },
  crime_scene: {
    titleKo: '크라임씬',
    shortTitle: '크라임씬',
    universeId: 'brain_mystery',
    network: 'JTBC',
    yearsLabel: '2014–2017',
    accentColor: '#818CF8',
    cast: ['박지윤', '홍진호', '장진', '장동민', '김지훈'],
    year: 2015,
    airDateBase: '2015-04-01',
    crossFormat: 'chase_mystery',
    formatId: 'crime_roleplay',
    prefix: 'cs-s02-e',
    pad: 2,
    channelId: 'UCF3UEVPt5zZTlBVJwDG317g',
    channelName: 'JTBC Voyage',
  },
  njttw: {
    titleKo: '신서유기',
    shortTitle: '신서유기',
    universeId: 'na_pd_universe',
    network: 'tvN',
    yearsLabel: '2015–2020',
    accentColor: '#FB923C',
    cast: ['강호동', '이수근', '은지원', '안재현', '규현', '송민호'],
    year: 2017,
    airDateBase: '2017-06-13',
    crossFormat: 'game_quiz',
    formatId: 'dragonball_mission',
    prefix: 'nj-s04-e',
    pad: 2,
    channelId: 'UCWYzc_p0GgfCepIWDHGFmEg',
    channelName: '디글 :Diggle',
  },
  kangs_kitchen: {
    titleKo: '강식당',
    shortTitle: '강식당',
    universeId: 'na_pd_universe',
    network: 'tvN',
    yearsLabel: '2017–2019',
    accentColor: '#84CC16',
    cast: ['강호동', '이수근', '은지원', '안재현', '송민호', '피오'],
    year: 2017,
    airDateBase: '2017-12-05',
    crossFormat: 'travel_survival',
    formatId: 'kitchen_spinoff',
    prefix: 'kk-s01-e',
    pad: 2,
    channelId: 'UCWYzc_p0GgfCepIWDHGFmEg',
    channelName: '디글 :Diggle',
  },
  earth_arcade: {
    titleKo: '뿅뿅 지구오락실',
    shortTitle: '지구오락실',
    universeId: 'na_pd_universe',
    network: 'tvN',
    yearsLabel: '2022–2025',
    accentColor: '#EC4899',
    cast: ['이은지', '미미', '이영지', '안유진'],
    year: 2024,
    airDateBase: '2024-05-24',
    crossFormat: 'travel_survival',
    formatId: 'spin_off_healing',
    prefix: 'ea-sp-e',
    pad: 2,
    channelId: 'UCQ2O-iftmnlfrBuNsUUTofQ',
    channelName: '채널십오야',
  },
  game_caterers: {
    titleKo: '출장 십오야',
    shortTitle: '출장 십오야',
    universeId: 'na_pd_universe',
    network: 'tvN / 채널십오야',
    yearsLabel: '2021–2025',
    accentColor: '#2DD4BF',
    cast: ['나영석 PD', '신효정 PD'],
    year: 2022,
    airDateBase: '2022-07-15',
    crossFormat: 'game_quiz',
    formatId: 'agency_caterers',
    prefix: 'gc-s02-e',
    pad: 2,
    channelId: 'UCQ2O-iftmnlfrBuNsUUTofQ',
    channelName: '채널십오야',
  },
  you_quiz: {
    titleKo: '유 퀴즈 온 더 블럭',
    shortTitle: '유 퀴즈',
    universeId: 'talk_classroom',
    network: 'tvN',
    yearsLabel: '2018–2026',
    accentColor: '#60A5FA',
    cast: ['유재석', '조세호'],
    year: 2021,
    airDateBase: '2021-03-24',
    crossFormat: 'talk_special',
    formatId: 'street_interview',
    prefix: 'yq-s01-e',
    pad: 3,
    channelId: 'UC920m3pMPH45qztdhppZhwA',
    channelName: '유 퀴즈 온 더 튜브',
  },
  knowing_bros: {
    titleKo: '아는 형님',
    shortTitle: '아는 형님',
    universeId: 'talk_classroom',
    network: 'JTBC',
    yearsLabel: '2015–2026',
    accentColor: '#F43F5E',
    cast: ['강호동', '이수근', '김희철', '서장훈', '민경훈', '이상민', '김영철'],
    year: 2019,
    airDateBase: '2019-05-11',
    crossFormat: 'skit_office',
    formatId: 'classroom_skit',
    prefix: 'kb-s01-e',
    pad: 3,
    channelId: 'UCF3UEVPt5zZTlBVJwDG317g',
    channelName: 'JTBC Voyage',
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
  return `${cfg.prefix}${String(num).padStart(cfg.pad, '0')}`;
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
    durationSec?: number;
    compilationScopeKo?: string | null;
    episodePlaylistId?: string | null;
    specialPlaylistId?: string | null;
    crossFormat?: CrossFormatId;
  }
): Episode {
  const cfg = SHOW_CONFIG[showId];
  const epId = makeEpId(showId, num);
  const tier = statusToTier(options.status);
  const vid =
    options.videoId ??
    `${showId.replace('_', '').slice(0, 4)}v${String(num).padStart(6, '0')}`
      .slice(0, 11)
      .padEnd(11, 'x');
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
      compilation_scope_ko: options.compilationScopeKo ?? null,
      parts: isAvail
        ? [
            {
              video_id: vid,
              part_index: 1,
              title: `[${cfg.titleKo}] ${options.titleKo}`,
              channel_id: cfg.channelId,
              channel_name: cfg.channelName,
              duration_sec: options.durationSec ?? 4200,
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
  const vidBase = showId.replace(/_/g, '').slice(0, 4).padEnd(4, 'x');

  const ep1 = makeEpisode(showId, 1, {
    specialId: spMultiId,
    titleKo: `${cfg.shortTitle} 레전드 특집 1부`,
    airDate: cfg.airDateBase,
    status: 'full_available',
    guests: ['아이유'],
    videoId: `${vidBase}0000001`.slice(0, 11),
  });

  const ep2 = makeEpisode(showId, 2, {
    specialId: spMultiId,
    titleKo: `${cfg.shortTitle} 레전드 특집 2부`,
    airDate: cfg.airDateBase.slice(0, 8) + '15',
    status:
      showId === 'great_escape' || showId === 'crime_scene'
        ? 'official_compilation'
        : 'full_available',
    guests: ['아이유'],
    durationSec: showId === 'crime_scene' ? 72000 : 4200,
    compilationScopeKo:
      showId === 'crime_scene' ? '시즌 2 전체 합본 (해당 사건 포함)' : null,
    videoId:
      showId === 'great_escape'
        ? ep1.youtube.parts[0].video_id
        : `${vidBase}0000002`.slice(0, 11),
  });

  const ep3 = makeEpisode(showId, 3, {
    specialId: spSingleId,
    titleKo: `${cfg.shortTitle} 단편 명작`,
    airDate: `${cfg.year}-09-10`,
    status: showId === 'njttw' ? 'official_highlight' : 'partial_available',
    videoId: `${vidBase}0000003`.slice(0, 11),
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
    universe_id: cfg.universeId,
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

export function getMockRelationshipCatalog(): RelationshipCatalog {
  const datasets = new Map<ShowId, ShowDataset>(
    ALL_MOCK_SHOW_IDS.map((id) => [id, buildMockShowDataset(id)])
  );
  const bridge = (sid: ShowId, roleKo: string) => {
    const ds = datasets.get(sid)!;
    const ep = ds.episodes[0];
    return {
      show_id: sid,
      episode_id: ep.episode_id,
      special_id: ep.special_id,
      title_ko: ep.title_ko,
      role_ko: roleKo,
    };
  };

  const relationships: ShowRelationship[] = [
    {
      id: 'rel-njttw-kangs_kitchen-spinoff',
      from_show_id: 'njttw',
      to_show_id: 'kangs_kitchen',
      relation_type: 'spinoff_direct',
      relation_label_ko: '직계 외전',
      bidirectional: false,
      strength: 5,
      title_ko: '신서유기 공약에서 출발한 직계 외전 식당',
      meaning_ko: '신서유기4 드래곤볼 미션 공약에서 탄생해 제주·경주 실제 식당 영업으로 이어졌습니다.',
      shared_people: ['나영석 PD', '신효정 PD', '강호동', '이수근', '은지원'],
      bridge_episodes: [
        bridge('njttw', '공약 탄생 회차'),
        bridge('kangs_kitchen', '제주 월령리 첫 영업'),
      ],
    },
    {
      id: 'rel-1n2d-njttw-pd',
      from_show_id: '1n2d',
      to_show_id: 'njttw',
      relation_type: 'pd_lineage',
      relation_label_ko: 'PD 계보',
      bidirectional: false,
      strength: 5,
      title_ko: '나영석 사단 야생 복불복의 해외 원정 계승',
      meaning_ko: '1박 2일 시즌 1 제작진과 원년 멤버들이 해외 웹예능으로 다시 뭉친 계보입니다.',
      shared_people: ['나영석 PD', '강호동', '이수근', '은지원'],
      bridge_episodes: [bridge('1n2d', '원조 복불복 회차'), bridge('njttw', '첫 해외 출정')],
    },
    {
      id: 'rel-njttw-game_caterers-pd',
      from_show_id: 'njttw',
      to_show_id: 'game_caterers',
      relation_type: 'pd_lineage',
      relation_label_ko: 'PD 계보',
      bidirectional: false,
      strength: 5,
      title_ko: '인물퀴즈·땡 게임의 출장 포맷 확장',
      meaning_ko: '신서유기의 게임 문법이 타 기획사와 드라마 팀을 찾아가는 출장 십오야로 진화했습니다.',
      shared_people: ['나영석 PD', '신효정 PD'],
      bridge_episodes: [bridge('game_caterers', '출장 십오야 대표 특집')],
    },
    {
      id: 'rel-game_caterers-earth_arcade-pd',
      from_show_id: 'game_caterers',
      to_show_id: 'earth_arcade',
      relation_type: 'pd_lineage',
      relation_label_ko: 'PD 계보',
      bidirectional: false,
      strength: 4,
      title_ko: '채널십오야 차세대 Z세대 유니버스',
      meaning_ko: '무삭제 숏폼 호흡과 4인방의 텐션이 결합한 차세대 나영석 유니버스 연결입니다.',
      shared_people: ['나영석 PD'],
      bridge_episodes: [bridge('earth_arcade', '지락실 대표 회차')],
    },
    {
      id: 'rel-the_genius-great_escape-pd',
      from_show_id: 'the_genius',
      to_show_id: 'great_escape',
      relation_type: 'pd_lineage',
      relation_label_ko: 'PD 계보',
      bidirectional: false,
      strength: 5,
      title_ko: '정종연 PD 두뇌 게임에서 초대형 방탈출로',
      meaning_ko: '더 지니어스의 치밀한 게임 설계가 초대형 물리 세트 어드벤처 대탈출로 확장됐습니다.',
      shared_people: ['정종연 PD'],
      bridge_episodes: [bridge('the_genius', '정종연 규칙 설계 원점'), bridge('great_escape', '첫 밀실 탈출')],
    },
    {
      id: 'rel-great_escape-crime_scene-twin',
      from_show_id: 'great_escape',
      to_show_id: 'crime_scene',
      relation_type: 'genre_twin',
      relation_label_ko: '장르 쌍둥이',
      bidirectional: true,
      strength: 5,
      title_ko: '초대형 밀실 탈출과 롤플레잉 추리의 양대 축',
      meaning_ko: '물리적 세트 몰입과 살인 사건 용의자 심문이 추리 예능의 두 축을 이룹니다.',
      shared_people: ['추리 예능 연출 문법'],
      bridge_episodes: [bridge('crime_scene', '대표 추리 사건')],
    },
    {
      id: 'rel-the_genius-crime_scene-cast',
      from_show_id: 'the_genius',
      to_show_id: 'crime_scene',
      relation_type: 'cast_bridge',
      relation_label_ko: '출연진 가교',
      bidirectional: true,
      strength: 5,
      title_ko: '홍진호·장동민이 넘나든 두뇌 추리 승부',
      meaning_ko: '더 지니어스 우승자 홍진호·장동민이 크라임씬에서도 핵심 플레이어로 활약했습니다.',
      shared_people: ['홍진호', '장동민'],
      bridge_episodes: [bridge('the_genius', '지니어스 심리전'), bridge('crime_scene', '크라임씬 대결')],
    },
    {
      id: 'rel-mudo-running_man-cast',
      from_show_id: 'mudo',
      to_show_id: 'running_man',
      relation_type: 'cast_bridge',
      relation_label_ko: '출연진 가교',
      bidirectional: true,
      strength: 5,
      title_ko: '유재석·하하가 이끈 추격전과 이름표 레이스',
      meaning_ko: '무한도전 추격전 호흡을 일요일 야외 액션 레이스로 확장한 지상파 황금기 가교입니다.',
      shared_people: ['유재석', '하하'],
      bridge_episodes: [bridge('mudo', '무도 대표 추격전'), bridge('running_man', '런닝맨 레이스')],
    },
    {
      id: 'rel-mudo-you_quiz-cast',
      from_show_id: 'mudo',
      to_show_id: 'you_quiz',
      relation_type: 'cast_bridge',
      relation_label_ko: '출연진 가교',
      bidirectional: true,
      strength: 4,
      title_ko: '유재석·조세호의 사람 중심 토크 계승',
      meaning_ko: '유재석·조세호 콤비 호흡이 시민 인터뷰와 스튜디오 토크로 이어졌습니다.',
      shared_people: ['유재석', '조세호'],
      bridge_episodes: [bridge('you_quiz', '유 퀴즈 대표 회차')],
    },
    {
      id: 'rel-1n2d-knowing_bros-cast',
      from_show_id: '1n2d',
      to_show_id: 'knowing_bros',
      relation_type: 'cast_bridge',
      relation_label_ko: '출연진 가교',
      bidirectional: true,
      strength: 4,
      title_ko: '강호동·이수근의 야생 형님 호흡과 교실 콩트',
      meaning_ko: '1박 2일 시절의 즉흥 티키타카가 토요일 교실 콩트와 전학생 토크로 정착했습니다.',
      shared_people: ['강호동', '이수근'],
      bridge_episodes: [bridge('knowing_bros', '아는 형님 대표 전학생')],
    },
    {
      id: 'rel-1n2d-great_escape-cast',
      from_show_id: '1n2d',
      to_show_id: 'great_escape',
      relation_type: 'cast_bridge',
      relation_label_ko: '출연진 가교',
      bidirectional: true,
      strength: 4,
      title_ko: '강호동·김종민 복불복 파트너에서 탈출러로',
      meaning_ko: '1박 2일에서 다진 강호동·김종민의 호흡이 밀실 탈출 팀워크로 재회했습니다.',
      shared_people: ['강호동', '김종민'],
      bridge_episodes: [bridge('great_escape', '강호동·김종민 탈출 콤비')],
    },
    {
      id: 'rel-game_caterers-earth_arcade-format',
      from_show_id: 'game_caterers',
      to_show_id: 'earth_arcade',
      relation_type: 'format_dna',
      relation_label_ko: '포맷 연결',
      bidirectional: true,
      strength: 4,
      title_ko: '인물퀴즈·음악퀴즈·랜덤댄스 제작진 대결 문법',
      meaning_ko: '빠른 템포의 퀴즈와 제작진 대 출연진 심리전이 공통 포맷으로 작동합니다.',
      shared_people: ['나영석 PD'],
      bridge_episodes: [bridge('game_caterers', '랜덤 댄스·인물 퀴즈')],
    },
    {
      id: 'rel-knowing_bros-earth_arcade-format',
      from_show_id: 'knowing_bros',
      to_show_id: 'earth_arcade',
      relation_type: 'format_dna',
      relation_label_ko: '포맷 연결',
      bidirectional: true,
      strength: 3,
      title_ko: '고요 속의 외침·음악 퀴즈 세대 교차',
      meaning_ko: '음악 믹스 퀴즈와 즉흥 예능감 대결이 세대를 넘어 맞닿아 있습니다.',
      shared_people: ['예능 퀴즈 문법'],
      bridge_episodes: [bridge('knowing_bros', '음악 퀴즈 대결')],
    },
    {
      id: 'rel-running_man-great_escape-format',
      from_show_id: 'running_man',
      to_show_id: 'great_escape',
      relation_type: 'format_dna',
      relation_label_ko: '포맷 연결',
      bidirectional: true,
      strength: 3,
      title_ko: '좀비·타임슬립·잠입 대형 미션 연결',
      meaning_ko: '장르물 서사와 대규모 미션 세트가 결합된 몰입형 특집 계보입니다.',
      shared_people: ['대형 미션 서사'],
      bridge_episodes: [bridge('running_man', '초능력·좀비 레이스')],
    },
  ];

  return {
    generated_at: '2026-12-28T00:00:00Z',
    universes: ORDERED_UNIVERSE_IDS.map((id) => UNIVERSE_META[id]),
    relationships,
    cross_formats: [],
  };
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

  const extraUnits: HubSummaryUnit[] = datasets.map((ds) => {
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

  const secondUnits: HubSummaryUnit[] = datasets.map((ds) => {
    const ep = ds.episodes[1];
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

  // 36 top10 candidates across all 12 shows
  const top10Units = [...heroCandidates, ...secondUnits, ...extraUnits];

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
        { axis_id: 'chase_mystery', label_ko: '추격·방탈출', score: 40 + (idx % 6) * 8, count: 10 },
        { axis_id: 'travel_survival', label_ko: '여행·생존', score: 75 - (idx % 6) * 5, count: 12 },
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

  const contactSheet: HubSummaryUnit[] = datasets.map((ds) => ({
    ...heroCandidates.find((h) => h.show_id === ds.show_id)!,
    id: `${ds.show_id}-cs-1`,
  }));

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
        subtitle_ko: '대탈출·더 지니어스·크라임씬·런닝맨 대표 추격전',
        cross_format_filter: 'chase_mystery',
        show_filter: null,
        items: heroCandidates,
      },
      {
        rail_id: 'travel-survival',
        title_ko: '여행·야생 생존·복불복',
        subtitle_ko: '1박 2일·신서유기·강식당·지구오락실 로드트립',
        cross_format_filter: 'travel_survival',
        show_filter: null,
        items: [...heroCandidates].reverse(),
      },
    ],
    random_pool: randomPool,
    atlas_overview: {
      year_show_matrix: yearShowMatrix,
      show_dna_profiles: showDnaProfiles,
      contact_sheet: contactSheet,
    },
  };
}

export function getMockSearchIndex(): SearchIndexEntry[] {
  const entries: SearchIndexEntry[] = [];
  for (const showId of ALL_MOCK_SHOW_IDS) {
    const ds = buildMockShowDataset(showId);
    for (const sp of ds.specials) {
      const ep0 = ds.episodes.find((e) => e.special_id === sp.special_id) ?? ds.episodes[0];
      entries.push({
        id: sp.special_id,
        kind: 'special',
        show_id: showId,
        special_id: sp.special_id,
        title_ko: sp.title_ko,
        episode_number: null,
        air_date: sp.start_date,
        availability_status: sp.availability_status,
        duration_sec: sp.total_duration_sec,
        cross_formats: sp.cross_formats,
        cast_members: ep0?.cast_members ?? [],
        guests: ep0?.guests ?? [],
        themes: sp.ontology.themes,
        locations: ep0?.filming_locations ?? [],
        primary_video_id: ep0?.youtube.parts[0]?.video_id ?? null,
        thumbnail_url: sp.thumbnail_url ?? ep0?.thumbnail_url ?? null,
        hq_thumbnail_url: ep0?.hq_thumbnail_url ?? null,
      });
    }
    for (const ep of ds.episodes) {
      entries.push({
        id: ep.episode_id,
        kind: 'episode',
        show_id: showId,
        special_id: ep.special_id,
        title_ko: ep.title_ko,
        episode_number: ep.episode_number,
        air_date: ep.air_date,
        availability_status: ep.youtube.availability_status,
        duration_sec: ep.youtube.parts[0]?.duration_sec ?? 4200,
        cross_formats: ep.cross_formats,
        cast_members: ep.cast_members,
        guests: ep.guests,
        themes: ep.ontology.themes,
        locations: ep.filming_locations,
        primary_video_id: ep.youtube.parts[0]?.video_id ?? null,
        thumbnail_url: ep.thumbnail_url,
        hq_thumbnail_url: ep.hq_thumbnail_url,
      });
    }
  }
  return entries;
}

export function installAllTestDatasets(): {
  shows: ShowMeta[];
  hub: HubIndex;
  relationships: RelationshipCatalog;
  searchIndex: SearchIndexEntry[];
  datasets: Record<ShowId, ShowDataset>;
} {
  clearUnifiedCache();
  const shows = getMockShowsMeta();
  const hub = getMockHubIndex();
  const relationships = getMockRelationshipCatalog();
  const searchIndex = getMockSearchIndex();
  setHubForTest(shows, hub, relationships);
  setSearchIndexForTest(searchIndex);
  const datasets = {} as Record<ShowId, ShowDataset>;
  for (const id of ALL_MOCK_SHOW_IDS) {
    const ds = buildMockShowDataset(id);
    datasets[id] = ds;
    setShowDatasetForTest(id, ds);
  }
  return { shows, hub, relationships, searchIndex, datasets };
}

export { SHOW_UNIVERSE_BY_ID };
