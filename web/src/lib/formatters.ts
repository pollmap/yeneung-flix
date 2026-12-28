import { createElement } from 'react';
import type {
  AvailabilityStatus,
  CrossFormatId,
  Episode,
  RelationshipCatalog,
  RelationshipType,
  ShowId,
  ShowMeta,
  UniverseId,
  UniverseMeta,
} from '../types/archive';

export const ORDERED_UNIVERSE_IDS: readonly UniverseId[] = [
  'terrestrial_legends',
  'brain_mystery',
  'na_pd_universe',
  'talk_classroom',
];

export const ORDERED_SHOW_IDS: readonly ShowId[] = [
  'mudo',
  '1n2d',
  'running_man',
  'great_escape',
  'the_genius',
  'crime_scene',
  'njttw',
  'kangs_kitchen',
  'earth_arcade',
  'game_caterers',
  'you_quiz',
  'knowing_bros',
];

export const SHOW_UNIVERSE_BY_ID: Record<ShowId, UniverseId> = {
  mudo: 'terrestrial_legends',
  '1n2d': 'terrestrial_legends',
  running_man: 'terrestrial_legends',
  great_escape: 'brain_mystery',
  the_genius: 'brain_mystery',
  crime_scene: 'brain_mystery',
  njttw: 'na_pd_universe',
  kangs_kitchen: 'na_pd_universe',
  earth_arcade: 'na_pd_universe',
  game_caterers: 'na_pd_universe',
  you_quiz: 'talk_classroom',
  knowing_bros: 'talk_classroom',
};

export const UNIVERSE_META: Record<UniverseId, UniverseMeta> = {
  terrestrial_legends: {
    universe_id: 'terrestrial_legends',
    title_ko: '지상파 레전드',
    short_title: '지상파 레전드',
    accent_color: '#E50914',
    show_ids: ['mudo', '1n2d', 'running_man'],
    meaning_ko: '주말 저녁을 지배한 MBC·KBS·SBS 3대 국민 버라이어티의 황금기 계보입니다.',
    core_dna: '추격전·가요제·야생 복불복·이름표 레이스로 한국 예능 문법의 표준을 세웠습니다.',
    signature_traits: ['국민 주말 버라이어티', '추격·레이스 원조', '야외 리얼 버라이어티', '장기 프로젝트'],
  },
  brain_mystery: {
    universe_id: 'brain_mystery',
    title_ko: '두뇌 · 추리 유니버스',
    short_title: '두뇌 · 추리',
    accent_color: '#F5C518',
    show_ids: ['great_escape', 'the_genius', 'crime_scene'],
    meaning_ko: '정종연·윤현준 연출 계보가 구축한 몰입형 심리전·방탈출·살인 추리 세계관입니다.',
    core_dna: '초대형 세트와 치밀한 게임 규칙, 용의자 롤플레잉과 고밀도 단서 추리가 맞물립니다.',
    signature_traits: ['데스매치 심리전', '초대형 밀실 탈출', '롤플레잉 살인 추리', 'DTCU 세계관'],
  },
  na_pd_universe: {
    universe_id: 'na_pd_universe',
    title_ko: '나영석 유니버스',
    short_title: '나영석 유니버스',
    accent_color: '#FB923C',
    show_ids: ['njttw', 'kangs_kitchen', 'earth_arcade', 'game_caterers'],
    meaning_ko: '1박 2일 사단에서 시작해 직계 외전·출장 포맷·Z세대 차세대 팀으로 확장된 계보입니다.',
    core_dna: '드래곤볼 미션과 인물퀴즈, 공약 식당 외전, 무삭제 웹예능 호흡이 하나로 이어집니다.',
    signature_traits: ['인물·음악 퀴즈', '공약 직계 외전', '제작진 대 출연진', '해외 로드트립'],
  },
  talk_classroom: {
    universe_id: 'talk_classroom',
    title_ko: '토크 · 교실 스페셜',
    short_title: '토크 · 교실',
    accent_color: '#60A5FA',
    show_ids: ['you_quiz', 'knowing_bros'],
    meaning_ko: '레전드 게스트의 서사와 퀴즈·즉흥 교실 콩트가 어우러진 대표 밥친구 스페셜입니다.',
    core_dna: '유재석·조세호의 사람 중심 인터뷰와 강호동·이수근 형님학교의 퀴즈·전학생 토크가 공존합니다.',
    signature_traits: ['레전드 게스트 특집', '거리·스튜디오 토크', '형님학교 콩트', '밥친구 정주행'],
  },
};

export const RELATIONSHIP_TYPE_META: Record<
  RelationshipType,
  { labelKo: string; color: string; softBg: string }
> = {
  spinoff_direct: {
    labelKo: '직계 외전',
    color: '#FB923C',
    softBg: 'rgba(251, 146, 60, 0.16)',
  },
  pd_lineage: {
    labelKo: 'PD 계보',
    color: '#F5C518',
    softBg: 'rgba(245, 197, 24, 0.16)',
  },
  genre_twin: {
    labelKo: '장르 쌍둥이',
    color: '#818CF8',
    softBg: 'rgba(129, 140, 248, 0.16)',
  },
  cast_bridge: {
    labelKo: '출연진 가교',
    color: '#46D369',
    softBg: 'rgba(70, 211, 105, 0.16)',
  },
  format_dna: {
    labelKo: '포맷 연결',
    color: '#60A5FA',
    softBg: 'rgba(96, 165, 250, 0.16)',
  },
};

export const AVAILABILITY_META: Record<
  AvailabilityStatus,
  { label: string; color: string; bg: string; border: string }
> = {
  full_available: {
    label: '원본 완편',
    color: '#46D369',
    bg: 'rgba(70, 211, 105, 0.14)',
    border: 'rgba(70, 211, 105, 0.32)',
  },
  segmented_only: {
    label: '분할 재생목록',
    color: '#60A5FA',
    bg: 'rgba(96, 165, 250, 0.14)',
    border: 'rgba(96, 165, 250, 0.32)',
  },
  official_compilation: {
    label: '공식 합본',
    color: '#38BDF8',
    bg: 'rgba(56, 189, 248, 0.14)',
    border: 'rgba(56, 189, 248, 0.32)',
  },
  official_highlight: {
    label: '공식 요약',
    color: '#FB923C',
    bg: 'rgba(251, 146, 60, 0.14)',
    border: 'rgba(251, 146, 60, 0.32)',
  },
  partial_available: {
    label: '부분 업로드',
    color: '#F5C518',
    bg: 'rgba(245, 197, 24, 0.14)',
    border: 'rgba(245, 197, 24, 0.32)',
  },
  unavailable_on_youtube: {
    label: 'YouTube 미등록',
    color: '#9CA3AF',
    bg: 'rgba(255, 255, 255, 0.08)',
    border: 'rgba(255, 255, 255, 0.16)',
  },
};

export const CROSS_FORMAT_META: Record<
  CrossFormatId,
  { id: CrossFormatId; labelKo: string; shortKo: string; color: string; softBg: string }
> = {
  chase_mystery: {
    id: 'chase_mystery',
    labelKo: '추격·방탈출·두뇌 심리전',
    shortKo: '추격·방탈출',
    color: '#E50914',
    softBg: 'rgba(229, 9, 20, 0.18)',
  },
  travel_survival: {
    id: 'travel_survival',
    labelKo: '여행·야생 생존·복불복',
    shortKo: '여행·생존',
    color: '#2DD4BF',
    softBg: 'rgba(45, 212, 191, 0.16)',
  },
  music_festival: {
    id: 'music_festival',
    labelKo: '가요제·콘서트·무대',
    shortKo: '가요제·무대',
    color: '#F5C518',
    softBg: 'rgba(245, 197, 24, 0.16)',
  },
  skit_office: {
    id: 'skit_office',
    labelKo: '콩트·무한상사·상황극',
    shortKo: '콩트·상황극',
    color: '#FB923C',
    softBg: 'rgba(251, 146, 60, 0.16)',
  },
  game_quiz: {
    id: 'game_quiz',
    labelKo: '게임·퀴즈·인물·미션',
    shortKo: '게임·퀴즈',
    color: '#60A5FA',
    softBg: 'rgba(96, 165, 250, 0.16)',
  },
  long_challenge: {
    id: 'long_challenge',
    labelKo: '장기 프로젝트·대형 미션',
    shortKo: '장기 프로젝트',
    color: '#46D369',
    softBg: 'rgba(70, 211, 105, 0.16)',
  },
  talk_special: {
    id: 'talk_special',
    labelKo: '토크·연말·스페셜·멤버십',
    shortKo: '토크·스페셜',
    color: '#38BDF8',
    softBg: 'rgba(56, 189, 248, 0.16)',
  },
};

export const SHOW_FALLBACK_META: Record<
  ShowId,
  {
    shortTitle: string;
    titleKo: string;
    network: string;
    yearsLabel: string;
    accentColor: string;
    universeId: UniverseId;
  }
> = {
  mudo: {
    shortTitle: '무한도전',
    titleKo: '무한도전',
    network: 'MBC',
    yearsLabel: '2005–2018',
    accentColor: '#E50914',
    universeId: 'terrestrial_legends',
  },
  '1n2d': {
    shortTitle: '1박 2일 S1',
    titleKo: '1박 2일 시즌 1',
    network: 'KBS',
    yearsLabel: '2007–2012',
    accentColor: '#38BDF8',
    universeId: 'terrestrial_legends',
  },
  running_man: {
    shortTitle: '런닝맨',
    titleKo: '런닝맨',
    network: 'SBS',
    yearsLabel: '2010–2026',
    accentColor: '#A855F7',
    universeId: 'terrestrial_legends',
  },
  great_escape: {
    shortTitle: '대탈출',
    titleKo: '대탈출',
    network: 'tvN',
    yearsLabel: '2018–2021',
    accentColor: '#F5C518',
    universeId: 'brain_mystery',
  },
  the_genius: {
    shortTitle: '더 지니어스',
    titleKo: '더 지니어스',
    network: 'tvN',
    yearsLabel: '2013–2015',
    accentColor: '#10B981',
    universeId: 'brain_mystery',
  },
  crime_scene: {
    shortTitle: '크라임씬',
    titleKo: '크라임씬',
    network: 'JTBC',
    yearsLabel: '2014–2017',
    accentColor: '#818CF8',
    universeId: 'brain_mystery',
  },
  njttw: {
    shortTitle: '신서유기',
    titleKo: '신서유기',
    network: 'tvN',
    yearsLabel: '2015–2020',
    accentColor: '#FB923C',
    universeId: 'na_pd_universe',
  },
  kangs_kitchen: {
    shortTitle: '강식당',
    titleKo: '강식당',
    network: 'tvN',
    yearsLabel: '2017–2019',
    accentColor: '#84CC16',
    universeId: 'na_pd_universe',
  },
  earth_arcade: {
    shortTitle: '지구오락실',
    titleKo: '뿅뿅 지구오락실',
    network: 'tvN',
    yearsLabel: '2022–2025',
    accentColor: '#EC4899',
    universeId: 'na_pd_universe',
  },
  game_caterers: {
    shortTitle: '출장 십오야',
    titleKo: '출장 십오야',
    network: 'tvN / 채널십오야',
    yearsLabel: '2021–2025',
    accentColor: '#2DD4BF',
    universeId: 'na_pd_universe',
  },
  you_quiz: {
    shortTitle: '유 퀴즈',
    titleKo: '유 퀴즈 온 더 블럭',
    network: 'tvN',
    yearsLabel: '2018–2026',
    accentColor: '#60A5FA',
    universeId: 'talk_classroom',
  },
  knowing_bros: {
    shortTitle: '아는 형님',
    titleKo: '아는 형님',
    network: 'JTBC',
    yearsLabel: '2015–2026',
    accentColor: '#F43F5E',
    universeId: 'talk_classroom',
  },
};

const COMMON_ONTOLOGY_LABELS: Record<string, string> = {
  // Cross-format axes (7)
  chase_mystery: '추격·방탈출·두뇌 심리전',
  travel_survival: '여행·야생 생존·복불복',
  music_festival: '가요제·콘서트·무대',
  skit_office: '콩트·무한상사·상황극',
  game_quiz: '게임·퀴즈·인물·미션',
  long_challenge: '장기 프로젝트·대형 미션',
  talk_special: '토크·연말·스페셜·멤버십',

  // Viewing context (5) + additional picks
  meal_companion: '밥친구 픽',
  binge_arc: '연속 몰아보기',
  late_night_chill: '심야 힐링',
  first_timer_pick: '입문 추천',
  deep_fan_cut: '찐팬 추천컷',
  comfort_watch: '편하게 웃는 픽',
  guest_pick: '게스트 픽',
  high_focus_pick: '몰입 추리 픽',

  // Intensity (3)
  background_easy: '편한 정주행',
  medium_engage: '가벼운 몰입',
  high_focus: '고몰입 시청',

  // Common moods
  high_tension: '긴장·승부',
  comfort_laugh: '밥친구·웃음',
  chaotic_absurd: '대환장·몸개그',
  touching_warm: '감동·울컥',
  nostalgic: '추억·레트로',
  mystery_thrill: '미스터리·몰입',
  bright_energy: '텐션·에너지',
  brain_thrill: '두뇌·치밀함',
  healing_cozy: '힐링·정겨움',

  // Common formats across all 12 shows
  chase: '추격전·심리전',
  highlight_clip: '공식 하이라이트',
  music_festival_format: '가요제·음악',
  sitcom_skit: '무한상사·상황극',
  talk_studio: '토크·스튜디오',
  long_project: '장기 프로젝트',
  travel_variety: '여행·해외',
  physical_challenge: '극한 도전',
  calendar_annual: '달력·연말',
  documentary_empathy: '배달·역사·감동',
  bokbulbok_survival: '복불복·야생 생존',
  island_remote: '섬·오지 원정',
  city_nationwide: '전국일주·로드',
  viewer_guest: '시청자·명사 투어',
  food_harvest: '제철 식도락',
  race_chase: '레이스·추격전',
  culture_documentary: '역사·문화·다큐',
  festival_annual: '기념·연말 특집',
  escape_mystery: '밀실 방탈출',
  zombie_horror: '좀비·공포 아크',
  time_machine_universe: 'DTCU·타임머신',
  dragonball_mission: '드래곤볼·기상 미션',
  quiz_character: '인물퀴즈·이어말하기',
  overseas_roadtrip: '해외 로드트립',
  multiverse_chase: '멀티버스·토롱이 추격',
  spin_off_healing: '스핀오프·힐링 여행',
  nametag_elimination: '이름표 뜯기·초능력전',
  spy_betrayal: '스파이·배신 심리전',
  overseas_special: '글로벌·해외 특집',
  survival_deathmatch: '메인매치·데스매치',
  crime_roleplay: '살인 추리·롤플레잉',
  kitchen_spinoff: '식당·자급자족 외전',
  agency_caterers: '기획사·드라마 출장 퀴즈',
  street_interview: '사람 중심 토크·퀴즈',
  classroom_skit: '형님학교 교실 콩트·전학생',

  // Common themes
  betrayal_mindgame: '배신·두뇌싸움',
  teamwork_crisis: '협동·위기탈출',
  nostalgia_retro: '레트로·추억',
  parody_movie: '패러디·세계관',
  food_mukbang: '먹방·요리',
  audience_together: '시청자 참여',
  character_chemistry: '관계성·케미',
  history_culture: '역사·문화',
  bokbulbok_bet: '복불복·내기',
  ice_water_penalty: '입수·야외취침',
  stranded_solo: '낙오·나홀로 미션',
  team_brotherhood: '전우애·협동',
  local_food: '향토 음식·먹방',
  audience_harmony: '시청자·지역민 호흡',
  chemistry_banter: '케미·티키타카',
  heritage_nature: '국토·역사·풍경',
  puzzle_deduction: '단서 추리·암호 해독',
  set_immersion: '초대형 세트 몰입',
  multiverse_lore: '세계관 연결',
  pd_vs_cast: '제작진 대결',
  nametag_duel: '이름표 승부',
  guest_showcase: '레전드 게스트',
  political_alliance: '연합·가넷 심리전',
  clue_cross_exam: '알리바이·범인 추리',
  cooking_teamwork: '주방 호흡·신메뉴 개발',
  agency_festival: '소속사·팀워크 대항전',
  life_story_talk: '인생 이야기·인터뷰',
  school_transfer_talk: '나를 맞혀봐·즉흥 콩트',

  // Common member focus tags
  group_all: '완전체 케미',
  guest_spotlight: '게스트 집중',
  ob_yb: 'OB·YB 대결',
  seopseop_line: '섭섭당',
  hawasu: '하와수(박명수·정준하)',
  nomad_chul: '노마드 칙(노홍철)',
  yoo_jaeseok: '유재석',
  park_myungsoo: '박명수',
  jeong_junha: '정준하',
  jeong_hyungdon: '정형돈',
  no_hongchul: '노홍철',
  haha: '하하',
  gil: '길',
  junjin: '전진',
  hwang_kwanghee: '황광희',
  yang_sehyung: '양세형',
  jo_seho: '조세호',
  kang_hodong: '강호동',
  lee_soogeun: '이수근',
  eun_jiwon: '은지원',
  kim_jongmin: '김종민',
  lee_seunggi: '이승기',
  kim_c: '김C',
  mc_mong: 'MC몽',
  uhm_taewoong: '엄태웅',
  noh_hongchul: '노홍철',
  ji_sangryeol: '지상렬',
  ahn_jaehyun: '안재현',
  kyuhyun: '규현',
  song_mino: '송민호',
  po: '피오',
  kim_donghyun: '김동현',
  shindong: '신동',
  yoo_byungjae: '유병재',
  lee_eunji: '이은지',
  mimi: '미미',
  lee_youngji: '이영지',
  an_yujin: '안유진',
  ji_sukjin: '지석진',
  kim_jongkook: '김종국',
  gary: '개리',
  song_jihyo: '송지효',
  lee_kwangsoo: '이광수',
  jeon_somin: '전소민',
  yang_sechan: '양세찬',
  song_joongki: '송중기',
  hong_jinho: '홍진호',
  jang_dongmin: '장동민',
  oh_hyunmin: '오현민',
  kim_kyunghoon: '김경훈',
  lee_sangmin: '이상민',
  jang_jin: '장진',
  park_jiyoon: '박지윤',
  kim_heechul: '김희철',
  seo_janghoon: '서장훈',
  min_kyunghoon: '민경훈',
  kim_youngchul: '김영철',
  na_pd: '나영석 PD',
  jung_jongyeon: '정종연 PD',
};

export function resolveUniverseMeta(
  universeId: UniverseId,
  relationships?: RelationshipCatalog | null
): UniverseMeta {
  const fromCatalog = relationships?.universes?.find((u) => u.universe_id === universeId);
  return fromCatalog ?? UNIVERSE_META[universeId];
}

export function resolveShowUniverseId(
  showId: ShowId,
  shows?: readonly ShowMeta[]
): UniverseId {
  const found = shows?.find((s) => s.show_id === showId);
  if (found?.universe_id) return found.universe_id;
  return SHOW_UNIVERSE_BY_ID[showId] ?? SHOW_FALLBACK_META[showId]?.universeId ?? 'terrestrial_legends';
}

export function getShowIdsInUniverse(
  universeId: UniverseId,
  shows?: readonly ShowMeta[],
  relationships?: RelationshipCatalog | null
): ShowId[] {
  const fromRel = relationships?.universes?.find((u) => u.universe_id === universeId)?.show_ids;
  if (fromRel && fromRel.length > 0) return [...fromRel];
  const fromShows = (shows ?? [])
    .filter((s) => resolveShowUniverseId(s.show_id, shows) === universeId)
    .map((s) => s.show_id);
  if (fromShows.length > 0) return fromShows;
  return [...UNIVERSE_META[universeId].show_ids];
}

export function buildOntologyLabelMap(
  showMeta?: ShowMeta | null,
  allShows?: readonly ShowMeta[]
): Map<string, string> {
  const map = new Map<string, string>(Object.entries(COMMON_ONTOLOGY_LABELS));

  const mergeMeta = (meta: ShowMeta) => {
    for (const [k, v] of Object.entries(meta.format_labels ?? {})) {
      if (v) map.set(k, v);
    }
    for (const [k, v] of Object.entries(meta.mood_labels ?? {})) {
      if (v) map.set(k, v);
    }
    for (const [k, v] of Object.entries(meta.theme_labels ?? {})) {
      if (v) map.set(k, v);
    }
  };

  if (allShows) {
    for (const meta of allShows) {
      mergeMeta(meta);
    }
  }
  if (showMeta) {
    mergeMeta(showMeta);
  }

  return map;
}

export function resolveShowShortTitle(showId: ShowId, shows?: readonly ShowMeta[]): string {
  const found = shows?.find((s) => s.show_id === showId);
  if (found) return found.short_title;
  return SHOW_FALLBACK_META[showId]?.shortTitle ?? showId;
}

export function formatDurationKo(totalSec: number): string {
  if (!totalSec || totalSec <= 0) return '';
  const mins = Math.round(totalSec / 60);
  if (mins < 60) return `${mins}분`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs}시간 ${rem}분` : `${hrs}시간`;
}

export function formatEpisodeNumberLabel(episode: Episode, shows?: readonly ShowMeta[]): string {
  const showPrefix = episode.show_id ? `${resolveShowShortTitle(episode.show_id, shows)} · ` : '';
  if (episode.season_number === 1 && !episode.season_label) {
    return `${showPrefix}${episode.episode_number}화`;
  }
  const seasonLabel = episode.season_label || `시즌 ${episode.season_number}`;
  if (episode.global_number && episode.global_number !== episode.episode_number) {
    return `${showPrefix}${seasonLabel} ${episode.episode_number}화 · 통산 ${episode.global_number}화`;
  }
  return `${showPrefix}${seasonLabel} ${episode.episode_number}화`;
}

export function AvailabilityBadge({
  status,
  onMedia = false,
}: {
  status: AvailabilityStatus;
  onMedia?: boolean;
}) {
  const meta = AVAILABILITY_META[status] ?? AVAILABILITY_META.unavailable_on_youtube;
  return createElement(
    'span',
    {
      className: `inline-flex items-center px-2 py-0.5 rounded-[4px] text-[11px] font-bold border whitespace-nowrap ${
        onMedia ? 'bg-[#141414]/90 backdrop-blur-md border-white/15' : ''
      }`,
      style: {
        color: meta.color,
        backgroundColor: onMedia ? 'rgba(20, 20, 20, 0.90)' : meta.bg,
        borderColor: onMedia ? 'rgba(255, 255, 255, 0.16)' : meta.border,
      },
    },
    meta.label
  );
}
