import { createElement } from 'react';
import type {
  AvailabilityStatus,
  CrossFormatId,
  Episode,
  ShowId,
  ShowMeta,
} from '../types/archive';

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
  { shortTitle: string; titleKo: string; network: string; yearsLabel: string; accentColor: string }
> = {
  mudo: {
    shortTitle: '무한도전',
    titleKo: '무한도전',
    network: 'MBC',
    yearsLabel: '2005–2018',
    accentColor: '#E50914',
  },
  '1n2d': {
    shortTitle: '1박 2일 S1',
    titleKo: '1박 2일 시즌 1',
    network: 'KBS',
    yearsLabel: '2007–2012',
    accentColor: '#38BDF8',
  },
  njttw: {
    shortTitle: '신서유기',
    titleKo: '신서유기',
    network: 'tvN',
    yearsLabel: '2015–2020',
    accentColor: '#FB923C',
  },
  great_escape: {
    shortTitle: '대탈출',
    titleKo: '대탈출',
    network: 'tvN',
    yearsLabel: '2018–2021',
    accentColor: '#F5C518',
  },
  earth_arcade: {
    shortTitle: '지구오락실',
    titleKo: '뿅뿅 지구오락실',
    network: 'tvN',
    yearsLabel: '2022–2025',
    accentColor: '#EC4899',
  },
  running_man: {
    shortTitle: '런닝맨',
    titleKo: '런닝맨',
    network: 'SBS',
    yearsLabel: '2010–2026',
    accentColor: '#A855F7',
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

  // Viewing context (5)
  meal_companion: '밥친구 1편',
  binge_arc: '주말 정주행 장편',
  late_night_chill: '심야·잔잔한 감상',
  first_timer_pick: '입문자 추천',
  deep_fan_cut: '골수팬 명작',

  // Intensity (3)
  background_easy: '틀어두고 보기 좋음',
  medium_engage: '가볍게 집중',
  high_focus: '고몰입 추리·레이스',

  // Common moods
  high_tension: '긴장·승부',
  comfort_laugh: '밥친구·웃음',
  chaotic_absurd: '대환장·몸개그',
  touching_warm: '감동·울컥',
  nostalgic: '추억·레트로',
  mystery_thrill: '미스터리·몰입',
  bright_energy: '텐션·에너지',

  // Common formats (mudo + 1n2d + new 4 shows)
  chase: '추격전·심리전',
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

  // Common member focus tags
  group_all: '단체 케미',
  ob_yb: 'OB·YB 대결',
  seopseop_line: '섭섭당 라인',
  hawasu: '하와수 콤비',
  nomad_chul: '사기꾼 라인',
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
};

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
