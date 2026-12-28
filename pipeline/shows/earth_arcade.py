from __future__ import annotations

import re
from datetime import date, timedelta
from typing import Any

from pipeline.models import (
    CHANNEL_15YA_CHANNEL_ID,
    DIGGLE_CHANNEL_ID,
    PLAYABLE_STATUSES,
    TVN_D_ENT_CHANNEL_ID,
    TVN_JOY_CHANNEL_ID,
    AvailabilityStatus,
    CanonicalTier,
    CrossFormatId,
    ShowMeta,
)
from pipeline.shows.common import (
    classify_candidate_tier,
    crawl_youtube_sources,
    filter_valid_official_candidates,
    finalize_episodes_and_specials_with_thumbnails,
)

SHOW_ID = "earth_arcade"
EA_NON_EPISODE_RE = re.compile(
    r"리뷰\s*라이브|Chattering\s+with\s+Nah|Clamoring\s+with\s+Nah|와글와글|나불나불|출장\s*십오야",
    re.I,
)
CAST_ALL = ["이은지", "미미", "이영지", "안유진"]

ERAS_DRAFT = [
    {
        "era_id": "ea-s1",
        "name_ko": "지구오락실 시즌 1 (태국 방콕·꼬사무이)",
        "short_label": "시즌 1 (2022)",
        "start_date": "2022-06-24",
        "end_date": "2022-09-16",
        "episode_count": 12,
        "summary_ko": "옥황상제의 도망친 달토끼 토롱이를 잡기 위해 태국 방콕과 꼬사무이로 떠난 4명의 지구 용사 첫 모험입니다.",
        "core_cast": CAST_ALL,
    },
    {
        "era_id": "ea-s2",
        "name_ko": "지구오락실 시즌 2 (핀란드·발리)",
        "short_label": "시즌 2 (2023)",
        "start_date": "2023-05-12",
        "end_date": "2023-07-28",
        "episode_count": 12,
        "summary_ko": "겨울왕국 핀란드 헬싱키·로바니에미와 휴양지 인도네시아 발리를 오가며 K-드라마 멀티버스로 확장된 시즌입니다.",
        "core_cast": CAST_ALL,
    },
    {
        "era_id": "ea-ttbb",
        "name_ko": "지락이의 뛰뛰빵빵 (가평 스핀오프)",
        "short_label": "뛰뛰빵빵 (2024)",
        "start_date": "2024-05-24",
        "end_date": "2024-06-21",
        "episode_count": 5,
        "summary_ko": "운전면허를 딴 안유진의 핸들과 지락이들의 100% 셀프 기획으로 가평으로 떠난 3박 4일 힐링 여행 스핀오프입니다.",
        "core_cast": CAST_ALL,
    },
    {
        "era_id": "ea-s3",
        "name_ko": "지구오락실 시즌 3 (아부다비·포르투갈)",
        "short_label": "시즌 3 (2025)",
        "start_date": "2025-04-25",
        "end_date": "2025-07-11",
        "episode_count": 12,
        "summary_ko": "사막의 도시 아부다비와 대서양의 포르투갈을 누비며 옥황상제의 법인카드를 훔친 토롱이를 추적하는 시즌 3입니다.",
        "core_cast": CAST_ALL,
    },
]

S1_TITLES = [
    ("방콕에 나타난 달토끼 토롱이와 첫 랜덤 플레이 댄스", "태국 방콕", ["travel_game", "torong_chase"]),
    ("방콕 시장 먹방과 훈민정음 제기차기 대란", "태국 방콕", ["game_quiz", "food_mukbang"]),
    ("토롱이 첫 검거 대작전과 야시장 질주", "태국 방콕", ["torong_chase", "team_chaos"]),
    ("꼬사무이 입성과 끝없는 인물·음악 퀴즈", "태국 꼬사무이", ["game_quiz", "travel_game"]),
    ("꼬사무이 풀빌라 기상 미션과 배신 게임", "태국 꼬사무이", ["morning_mission", "team_chaos"]),
    ("꼬사무이 해변 워터 게임과 랜덤 댄스 폭주", "태국 꼬사무이", ["random_dance", "game_quiz"]),
    ("고요 속의 외침 대환장 파티와 야식 복불복", "태국 꼬사무이", ["game_quiz", "food_mukbang"]),
    ("토롱이 2차 추격전과 마사지·디저트 쟁탈전", "태국 꼬사무이", ["torong_chase", "travel_game"]),
    ("과일 숨기기 기상 미션과 세대 공감 음악 퀴즈", "태국 꼬사무이", ["morning_mission", "random_dance"]),
    ("방콕 복귀전과 제작진 항복 선언 랜덤 댄스", "태국 방콕", ["random_dance", "team_chaos"]),
    ("시즌 1 미공개 하드털이 (1) — 토롱이 비하인드", "태국 방콕·꼬사무이", ["team_chaos", "game_quiz"]),
    ("시즌 1 감독판 피날레 — 지구 용사들의 귀환", "서울·태국", ["team_chaos", "random_dance"]),
]

S2_TITLES = [
    ("K-드라마 멀티버스 출격과 핀란드 헬싱키 입성", "핀란드 헬싱키", ["travel_game", "random_dance"]),
    ("헬싱키 사우나·설원 훈민정음과 자막 대란", "핀란드 헬싱키", ["game_quiz", "team_chaos"]),
    ("산타 마을 로바니에미와 감초 사탕 나나 매점", "핀란드 로바니에미", ["game_quiz", "food_mukbang"]),
    ("설원 썰매·얼음 낚시와 영하의 기상 미션", "핀란드 로바니에미", ["morning_mission", "travel_game"]),
    ("핀란드 토롱이 SNS 라이브 추격 대작전", "핀란드 로바니에미", ["torong_chase", "team_chaos"]),
    ("인도네시아 발리 상륙과 아이돌 세계관 퀴즈", "인도네시아 발리", ["random_dance", "game_quiz"]),
    ("발리 풀빌라 브런치 사수와 음악 퀴즈 폭주", "인도네시아 발리", ["game_quiz", "food_mukbang"]),
    ("발리 한밤의 기상 미션과 눈치 싸움 대혼란", "인도네시아 발리", ["morning_mission", "team_chaos"]),
    ("발리 릴레이 상식 퀴즈와 끝없는 오답 퍼레이드", "인도네시아 발리", ["game_quiz", "team_chaos"]),
    ("꿈빛 파티시엘 챌린지와 케이팝 댄스 파티", "인도네시아 발리", ["random_dance", "team_chaos"]),
    ("발리 토롱이 최후 결전과 명품 먹방 투어", "인도네시아 발리", ["torong_chase", "food_mukbang"]),
    ("시즌 2 감독판 — 넌센스 퀴즈와 미방분 총집합", "서울·발리", ["game_quiz", "team_chaos"]),
]

TTBB_TITLES = [
    ("가평 출격! 초보 드라이버 유진이와 셀프 여행의 시작", "경기도 가평", ["self_roadtrip", "team_chaos"]),
    ("자연과 하나 된 가평 펜션 장보기와 야외 바비큐", "경기도 가평", ["self_roadtrip", "food_mukbang"]),
    ("비 오는 날의 우당탕탕 촌캉스 풀버전 대작전", "경기도 가평", ["self_roadtrip", "game_quiz"]),
    ("너드들의 호캉스·먹방·밤샘 게임 릴레이", "경기도 가평", ["self_roadtrip", "team_chaos"]),
    ("뛰뛰빵빵 마지막 날! 체크아웃과 아쉬운 귀가길", "경기도 가평", ["self_roadtrip", "food_mukbang"]),
]

S3_TITLES = [
    ("아부다비 비밀 요원 변신과 사막 위 첫 미션", "UAE 아부다비", ["travel_game", "torong_chase"]),
    ("틈만 나면 챌린지! 도파민 폭발 음악 퀴즈", "UAE 아부다비", ["random_dance", "game_quiz"]),
    ("아부다비 디지털 디톡스와 정신줄 사수 대작전", "UAE 아부다비", ["team_chaos", "game_quiz"]),
    ("사막 오아시스 레이스와 토롱이 흔적 추적", "UAE 아부다비", ["torong_chase", "travel_game"]),
    ("막내즈 자진 입수! 아부다비 폭소 기상 미션", "UAE 아부다비", ["morning_mission", "team_chaos"]),
    ("포르투갈 리스본 입성과 숨바꼭질 추격전", "포르투갈 리스본", ["torong_chase", "travel_game"]),
    ("리스본 트램·에그타르트 먹방과 상식 대결", "포르투갈 리스본", ["food_mukbang", "game_quiz"]),
    ("포르투갈 나나 상점과 업그레이드된 난이도", "포르투갈 알부페이라", ["game_quiz", "team_chaos"]),
    ("알부페이라 해변 미션과 미미의 절대음감", "포르투갈 알부페이라", ["game_quiz", "random_dance"]),
    ("억울한 사연 속출! 끝없는 오답과 역전극", "포르투갈 알부페이라", ["team_chaos", "game_quiz"]),
    ("금지어 릴레이로 날 샌 지락이들의 대혼란", "포르투갈 알부페이라", ["game_quiz", "team_chaos"]),
    ("시즌 3 피날레 — 아부다비·포르투갈 미방분 대방출", "서울·포르투갈", ["team_chaos", "random_dance"]),
]


def _weekly_dates(start: date, count: int, skip_dates: set[date] | None = None) -> list[str]:
    out: list[str] = []
    cur = start
    skips = skip_dates or set()
    while len(out) < count:
        if cur not in skips:
            out.append(cur.isoformat())
        cur += timedelta(days=7)
    return out


def _ea_episode_ontology_and_cross(
    season_key: int | str,
    title_ko: str,
    themes: list[str],
) -> tuple[list[str], list[str], list[str]]:
    is_ttbb = season_key == "sp"
    fmts: list[str] = ["self_roadtrip" if is_ttbb else "travel_game"]
    if "game_quiz" in themes or re.search(r"퀴즈|외침|제기차기|게임|공기놀이|금지어|대결|마피아", title_ko):
        fmts.append("game_quiz")
    if "random_dance" in themes or re.search(r"랜덤|댄스|음악|절대음감|콘서트|챌린지", title_ko):
        if "music_quiz" not in fmts:
            fmts.append("music_quiz")
    if "torong_chase" in themes or re.search(r"토롱이|추격|검거|숨바꼭질|추적", title_ko):
        if "chase_mission" not in fmts:
            fmts.append("chase_mission")
    if re.search(r"감독판|하드털이|미공개|미방분|피날레|비하인드", title_ko):
        if "talk_special" not in fmts:
            fmts.append("talk_special")

    cross: list[str] = [CrossFormatId.TRAVEL_SURVIVAL.value]
    if (
        "game_quiz" in themes
        or "random_dance" in themes
        or "morning_mission" in themes
        or re.search(r"퀴즈|외침|제기차기|게임|공기놀이|금지어|댄스|기상\s*미션|마피아|챌린지", title_ko)
    ):
        cross.append(CrossFormatId.GAME_QUIZ.value)
    if "torong_chase" in themes or re.search(r"토롱이|추격|검거|숨바꼭질|요원|스파이|추적", title_ko):
        cross.append(CrossFormatId.CHASE_MYSTERY.value)
    if "random_dance" in themes or re.search(r"랜덤|댄스|음악|절대음감|콘서트|파티시엘|케이팝", title_ko):
        cross.append(CrossFormatId.MUSIC_FESTIVAL.value)
    if re.search(r"감독판|하드털이|미공개|미방분|피날레|비하인드|체크아웃", title_ko):
        cross.append(CrossFormatId.TALK_SPECIAL.value)
    if re.search(r"멀티버스|세계관|요원|너드|촌캉스", title_ko):
        cross.append(CrossFormatId.SKIT_OFFICE.value)
    if is_ttbb or re.search(r"최후\s*결전|항복\s*선언", title_ko):
        cross.append(CrossFormatId.LONG_CHALLENGE.value)

    return fmts, list(themes), cross


def _build_draft_catalog() -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    s1_dates = _weekly_dates(date(2022, 6, 24), 12, skip_dates={date(2022, 9, 9)})
    s2_dates = _weekly_dates(date(2023, 5, 12), 12)
    ttbb_dates = _weekly_dates(date(2024, 5, 24), 5)
    s3_dates = _weekly_dates(date(2025, 4, 25), 12)

    specs: list[tuple[int | str, str, str, list[str], list[tuple[str, str, list[str]]], str]] = [
        (1, "ea-s1", "시즌 1", s1_dates, S1_TITLES, "ea-s01"),
        (2, "ea-s2", "시즌 2", s2_dates, S2_TITLES, "ea-s02"),
        ("sp", "ea-ttbb", "뛰뛰빵빵 (스핀오프)", ttbb_dates, TTBB_TITLES, "ea-sp"),
        (3, "ea-s3", "시즌 3", s3_dates, S3_TITLES, "ea-s03"),
    ]

    episodes_draft: list[dict[str, Any]] = []
    specials_draft: list[dict[str, Any]] = []
    global_no = 0

    special_arc_groups = [
        ("ea-sp-s01-bangkok", "시즌 1 태국 방콕 편", "ea-s1", [f"ea-s01-e{i:02d}" for i in range(1, 5)], s1_dates[0], s1_dates[3], ["travel_game", "game_quiz"], "옥황상제의 도망친 달토끼 토롱이를 찾아 태국 방콕으로 떠난 시즌 1 전반부 모험입니다."),
        ("ea-sp-s01-samui", "시즌 1 태국 꼬사무이 편", "ea-s1", [f"ea-s01-e{i:02d}" for i in range(5, 13)], s1_dates[4], s1_dates[11], ["travel_game", "random_dance"], "꼬사무이 풀빌라와 해변을 무대로 펼쳐진 기상 미션·랜덤 댄스·감독판 총결산입니다."),
        ("ea-sp-s02-finland", "시즌 2 핀란드 편", "ea-s2", [f"ea-s02-e{i:02d}" for i in range(1, 6)], s2_dates[0], s2_dates[4], ["travel_game", "game_quiz"], "눈 덮인 헬싱키와 로바니에미 산타 마을에서 펼쳐진 K-드라마 멀티버스 전반부입니다."),
        ("ea-sp-s02-bali", "시즌 2 인도네시아 발리 편", "ea-s2", [f"ea-s02-e{i:02d}" for i in range(6, 13)], s2_dates[5], s2_dates[11], ["travel_game", "random_dance"], "휴양지 발리에서 폭발한 케이팝 댄스·상식 퀴즈·감독판 피날레 아크입니다."),
        ("ea-sp-ttbb-gapyeong", "지락이의 뛰뛰빵빵 (완편 5부작)", "ea-ttbb", [f"ea-sp-e{i:02d}" for i in range(1, 6)], ttbb_dates[0], ttbb_dates[4], ["self_roadtrip", "travel_game"], "안유진의 첫 운전과 멤버 4인의 100% 셀프 여행을 채널십오야 71~121분 무삭제 완편으로 담은 스핀오프입니다."),
        ("ea-sp-s03-abudhabi", "시즌 3 아부다비 편", "ea-s3", [f"ea-s03-e{i:02d}" for i in range(1, 6)], s3_dates[0], s3_dates[4], ["travel_game", "torong_chase"], "아부다비 사막과 도시를 누비며 비밀 요원으로 활약한 시즌 3 전반부 아크입니다."),
        ("ea-sp-s03-portugal", "시즌 3 포르투갈 편", "ea-s3", [f"ea-s03-e{i:02d}" for i in range(6, 13)], s3_dates[5], s3_dates[11], ["travel_game", "game_quiz"], "리스본과 알부페이라에서 펼쳐진 추격전·나나 상점·금지어 대혼란 피날레입니다."),
    ]
    ep_to_sp: dict[str, str] = {}
    for sp_id, _, _, eids, *_ in special_arc_groups:
        for eid in eids:
            ep_to_sp[eid] = sp_id

    for season_key, era_id, season_label, dates, titles, prefix in specs:
        season_num = 4 if season_key == "sp" else int(season_key)
        for ep_num, (air_date, (title_ko, location, themes)) in enumerate(zip(dates, titles), start=1):
            global_no += 1
            ep_id = f"{prefix}-e{ep_num:02d}"
            is_ttbb = season_key == "sp"
            ep_fmts, ep_themes, ep_cross = _ea_episode_ontology_and_cross(season_key, title_ko, themes)
            episodes_draft.append(
                {
                    "episode_id": ep_id,
                    "global_number": global_no,
                    "era_id": era_id,
                    "season_number": season_num,
                    "season_label": season_label,
                    "episode_number": ep_num,
                    "air_date": air_date,
                    "title_ko": title_ko,
                    "title_en": f"Earth Arcade {season_label} Ep.{ep_num}",
                    "ko_source": "curated_ko",
                    "special_id": ep_to_sp[ep_id],
                    "synopsis_ko": f"《{'지락이의 뛰뛰빵빵' if is_ttbb else '뿅뿅 지구오락실'}》 {season_label} {ep_num}화({location}). {title_ko}.",
                    "filming_locations": [location],
                    "cast_members": list(CAST_ALL),
                    "guests": [],
                    "runtime_min_est": 90 if is_ttbb else 85,
                    "ontology": {
                        "format": ep_fmts,
                        "themes": ep_themes,
                        "members_focus": ["group_all"],
                        "mood": ["comfort_laugh", "chaotic_absurd"],
                        "viewing_context": ["first_timer_pick", "meal_companion"] if is_ttbb else ["binge_arc", "meal_companion"],
                        "intensity": "background_easy" if is_ttbb else "medium_engage",
                    },
                    "cross_formats": ep_cross,
                    "relations": {
                        "prev_episode_id": None,
                        "next_episode_id": None,
                        "sequel_ids": [],
                        "related_special_ids": [],
                    },
                    "sub_themes": ep_themes,
                    "signature_moment_ko": title_ko,
                }
            )

    ep_cross_map = {ep["episode_id"]: ep["cross_formats"] for ep in episodes_draft}
    for sp_id, title_ko, era_id, eids, s_date, e_date, themes, summary in special_arc_groups:
        cf_freq: dict[str, int] = {}
        for eid in eids:
            for cf in ep_cross_map.get(eid) or []:
                cf_freq[cf] = cf_freq.get(cf, 0) + 1
        sp_cross = [
            k
            for k, _ in sorted(
                cf_freq.items(),
                key=lambda item: (0 if item[0] == CrossFormatId.TRAVEL_SURVIVAL.value else 1, -item[1]),
            )
        ] or [CrossFormatId.TRAVEL_SURVIVAL.value, CrossFormatId.GAME_QUIZ.value]
        specials_draft.append(
            {
                "special_id": sp_id,
                "title_ko": title_ko,
                "summary_ko": summary,
                "era_id": era_id,
                "episode_ids": eids,
                "start_date": s_date,
                "end_date": e_date,
                "ontology": {
                    "format": ["self_roadtrip" if sp_id == "ea-sp-ttbb-gapyeong" else "travel_game", "game_quiz"],
                    "themes": themes,
                    "members_focus": ["group_all"],
                    "mood": ["comfort_laugh", "chaotic_absurd"],
                    "viewing_context": ["binge_arc", "first_timer_pick"],
                    "intensity": "medium_engage",
                },
                "cross_formats": sp_cross,
                "special_type": "multi_arc",
                "entry_episode_id": eids[0],
            }
        )

    for idx, ep in enumerate(episodes_draft):
        ep["relations"]["prev_episode_id"] = episodes_draft[idx - 1]["episode_id"] if idx > 0 else None
        ep["relations"]["next_episode_id"] = (
            episodes_draft[idx + 1]["episode_id"] if idx + 1 < len(episodes_draft) else None
        )

    return episodes_draft, specials_draft


def _parse_ea_season_and_ep(title: str) -> tuple[str | None, int | None]:
    # Check spinoff 뛰뛰빵빵 first
    if re.search(r"뛰뛰빵빵|Vroom\s*Vroom", title, re.I):
        m_ep = re.search(r"(?:EP\.?|Episode)\s*0?([1-5])\b", title, re.I)
        if m_ep and re.search(r"full", title, re.I):
            return "sp", int(m_ep.group(1))
        return None, None

    # Regular seasons 1, 2, 3 (prefer explicit season marker, then broadcast date YYMMDD)
    season_num: int | None = None
    if re.search(r"지구오락실\s*3|Earth\s*Arcade\s*3|(?:tvN\s*)?25\d{4}", title, re.I):
        season_num = 3
    elif re.search(r"지구오락실\s*2|Earth\s*Arcade\s*2|(?:tvN\s*)?23\d{4}", title, re.I):
        season_num = 2
    elif re.search(r"지구오락실\b|Earth\s*Arcade\b|(?:tvN\s*)?22\d{4}", title, re.I):
        season_num = 1

    if season_num is None:
        return None, None

    m_ep = re.search(r"(?:EP\.?|#)\s*0?(\d{1,2})\b|\b(\d{1,2})화", title, re.I)
    if m_ep:
        ep_val = int(m_ep.group(1) or m_ep.group(2))
        if 1 <= ep_val <= 12:
            return str(season_num), ep_val

    return str(season_num), None


EA_THEME_KEYWORDS: dict[str, list[str]] = {
    "torong_chase": ["토롱이", "검거", "포획", "추격", "라이브", "추적"],
    "random_dance": ["랜플댄", "랜덤", "댄스", "케이팝", "K-POP", "파티시엘", "챌린지", "콘서트"],
    "game_quiz": ["퀴즈", "외침", "제기", "훈민정음", "딸기", "금지어", "공기", "상식", "오답"],
    "morning_mission": ["기상", "자네 지금", "숨기기", "입수", "아침"],
    "food_mukbang": ["먹방", "시장", "브런치", "야식", "한 쌈", "에그타르트"],
}


EA_SEMANTIC_ALIASES: dict[str, list[str]] = {
    "훈민정음": ["hunminjeongeum", "no foreign languages"],
    "제기차기": ["jegi", "훈민정음"],
    "먹방": ["food", "먹방", "korean food"],
    "라이브": ["라이브", "인★"],
    "SNS": ["인★", "라이브", "sns"],
    "딸기": ["strawberry"],
    "토롱이": ["torong", "토롱이"],
    "검거": ["catch torong", "포획", "검거", "잡혀버린"],
    "하드털이": ["비하인드", "미공개"],
    "감독판": ["미방분", "비하인드"],
}


def _ea_semantic_score(ep: dict[str, Any], cand: dict[str, Any], is_exact_ep: bool) -> float:
    title = cand["title"]
    t_low = title.lower()
    score = 26.0 if is_exact_ep else 0.0

    # Episode title token overlap + English/Korean semantic aliases
    raw_tokens = re.split(r"[\s·—,\-()]+", ep["title_ko"])
    tokens = [
        tok for tok in raw_tokens
        if len(tok) >= 2 and tok not in ("시즌", "미공개", "하드털이", "피날레", "감독판", "지구", "대작전", "전쟁", "첫")
    ]
    for tok in tokens:
        if tok.lower() in t_low:
            score += 20.0
        elif tok in EA_SEMANTIC_ALIASES and any(al in t_low for al in EA_SEMANTIC_ALIASES[tok]):
            score += 18.0

    # Theme keyword overlap
    for th in (ep["ontology"]["themes"] or []):
        for kw in EA_THEME_KEYWORDS.get(th, []):
            if kw.lower() in t_low:
                score += 10.0

    # Modest bonus for exact episode YYMMDD air date
    yymmdd = ep["air_date"].replace("-", "")[2:]
    if re.search(rf"(?<!\d){yymmdd}(?!\d)", title):
        score += 8.0

    # Slight penalty for kiss-scene parody if episode isn't about drama parody
    if "키스씬" in title and "토롱이" in ep["title_ko"]:
        score -= 18.0

    if cand["duration_sec"] >= 2400:
        score += 6.0
    if "highlight" in t_low:
        score += 3.0
    return score


def _match_earth_arcade_videos(
    episodes_draft: list[dict[str, Any]],
    candidates: list[dict[str, Any]],
) -> dict[str, list[dict[str, Any]]]:
    matched_by_ep: dict[str, list[dict[str, Any]]] = {}

    # 1. Exact full uncut match for 지락이의 뛰뛰빵빵 Ep 1-5 on 채널십오야
    ttbb_cands: dict[int, list[dict[str, Any]]] = {i: [] for i in range(1, 6)}
    season_ep_cands: dict[tuple[int, int], list[dict[str, Any]]] = {}
    season_general_cands: dict[int, list[dict[str, Any]]] = {1: [], 2: [], 3: []}

    for cand in candidates:
        title = cand["title"]
        dur = cand["duration_sec"]
        ch_id = cand["channel_id"]
        vid = cand["id"]

        if re.search(r"뛰뛰빵빵|Vroom\s*Vroom", title, re.I) and "YUJIN" not in title:
            m_ep = re.search(r"(?:EP\.?|Episode)\s*0?([1-5])\b", title, re.I)
            if m_ep and re.search(r"full", title, re.I) and ch_id == CHANNEL_15YA_CHANNEL_ID and dur >= 3600:
                ttbb_cands[int(m_ep.group(1))].append(cand)
            continue

        if not re.search(r"지구오락실|Earth\s*Arcade|지락이", title, re.I):
            continue

        s_key, ep_num = _parse_ea_season_and_ep(title)
        if s_key in ("1", "2", "3"):
            s_num = int(s_key)
            if ep_num is not None:
                season_ep_cands.setdefault((s_num, ep_num), []).append(cand)
            else:
                season_general_cands[s_num].append(cand)

    # Assign 뛰뛰빵빵 Ep 1-5 (full_available, original_single_full)
    for ep_num in range(1, 6):
        ep_id = f"ea-sp-e{ep_num:02d}"
        cands = sorted(ttbb_cands[ep_num], key=lambda c: -c["duration_sec"])
        if cands:
            best = cands[0]
            matched_by_ep[ep_id] = [
                {
                    "video_id": best["id"],
                    "title": best["title"],
                    "channel_id": best["channel_id"],
                    "channel_name": best["channel_name"],
                    "duration_sec": best["duration_sec"],
                    "tier": CanonicalTier.ORIGINAL_SINGLE_FULL.value,
                    "match_confidence": 0.99,
                    "match_reason": f"channel_15ya_full_uncut:ttbb_ep{ep_num}",
                }
            ]

    # Assign S1-S3: prefer semantically closest unused >=600s video (exact EP or strong topic match),
    # then multi-part segmented_only (>=1800s total), never reusing a <2400s video across S1-S3 episodes.
    used_single_vids: set[str] = set()
    for ep in episodes_draft:
        ep_id = ep["episode_id"]
        if ep["season_number"] == 4:
            continue
        s_num = ep["season_number"]
        ep_num = ep["episode_number"]
        ep_cands = list(season_ep_cands.get((s_num, ep_num), []))
        gen_cands = list(season_general_cands.get(s_num, []))

        # Candidate pool: exact EP >= 600s, plus topic-strong season-general >= 600s (no conflicting EP number)
        long_pool: list[tuple[float, dict[str, Any], str]] = []
        for c in ep_cands:
            if c["duration_sec"] >= 600 and c["id"] not in used_single_vids:
                sc = _ea_semantic_score(ep, c, is_exact_ep=True)
                long_pool.append((sc, c, f"official_s{s_num}_ep{ep_num}_match"))
        for c in gen_cands:
            if c["duration_sec"] >= 600 and c["id"] not in used_single_vids:
                sc = _ea_semantic_score(ep, c, is_exact_ep=False)
                # Only allow general video to beat exact EP if it has strong semantic overlap (>= 22)
                if sc >= 22.0 or not any(ec["duration_sec"] >= 600 and ec["id"] not in used_single_vids for ec in ep_cands):
                    long_pool.append((sc, c, f"official_s{s_num}_topic_match"))

        long_pool.sort(key=lambda x: (-x[0], -x[1]["duration_sec"]))
        if long_pool:
            _, chosen, reason = long_pool[0]
            used_single_vids.add(chosen["id"])
            tier = classify_candidate_tier(chosen["duration_sec"])
            matched_by_ep[ep_id] = [
                {
                    "video_id": chosen["id"],
                    "title": chosen["title"],
                    "channel_id": chosen["channel_id"],
                    "channel_name": chosen["channel_name"],
                    "duration_sec": chosen["duration_sec"],
                    "tier": tier.value,
                    "match_confidence": 0.94,
                    "match_reason": reason,
                }
            ]
            continue

        # Multi-part segmented_only exception: 2+ official parts from same episode totaling >= 1800s
        seg_cands = sorted(
            [c for c in ep_cands if c["duration_sec"] >= 180 and c["id"] not in used_single_vids],
            key=lambda c: -c["duration_sec"],
        )
        if len(seg_cands) >= 2 and sum(c["duration_sec"] for c in seg_cands[:6]) >= 1800:
            picked = seg_cands[:6]
            parts_out = []
            for c in picked:
                used_single_vids.add(c["id"])
                parts_out.append(
                    {
                        "video_id": c["id"],
                        "title": c["title"],
                        "channel_id": c["channel_id"],
                        "channel_name": c["channel_name"],
                        "duration_sec": c["duration_sec"],
                        "tier": CanonicalTier.ORIGINAL_SEGMENTED_PLAYLIST.value,
                        "match_confidence": 0.88,
                        "match_reason": f"official_s{s_num}_ep{ep_num}_multipart_segmented",
                    }
                )
            matched_by_ep[ep_id] = parts_out
            continue

    return matched_by_ep


def build_earth_arcade(
    *,
    skip_crawl: bool = False,
    probe_thumbnails_live: bool = True,
) -> dict[str, Any]:
    episodes_draft, specials_draft = _build_draft_catalog()

    channel_searches = [
        ("ea_15ya_ttbb", CHANNEL_15YA_CHANNEL_ID, "채널십오야", "뛰뛰빵빵 Full", 40),
        ("ea_15ya_main", CHANNEL_15YA_CHANNEL_ID, "채널십오야", "지구오락실", 100),
        ("ea_diggle_main", DIGGLE_CHANNEL_ID, "디글 :Diggle", "지구오락실", 150),
        ("ea_diggle_s2", DIGGLE_CHANNEL_ID, "디글 :Diggle", "지구오락실2", 80),
        ("ea_diggle_s3", DIGGLE_CHANNEL_ID, "디글 :Diggle", "지구오락실3", 80),
        ("ea_tvnd_main", TVN_D_ENT_CHANNEL_ID, "tvN D ENT", "지구오락실", 120),
        ("ea_tvnjoy_s1", TVN_JOY_CHANNEL_ID, "tvN Joy", "뿅뿅지구오락실", 120),
        ("ea_tvnjoy_s2", TVN_JOY_CHANNEL_ID, "tvN Joy", "뿅뿅지구오락실2", 120),
        ("ea_tvnjoy_s3", TVN_JOY_CHANNEL_ID, "tvN Joy", "뿅뿅지구오락실3", 120),
        ("ea_joy_torong_live", TVN_JOY_CHANNEL_ID, "tvN Joy", "토롱이 라이브", 20),
        ("ea_diggle_torong", DIGGLE_CHANNEL_ID, "디글 :Diggle", "토롱이", 40),
        ("ea_diggle_jegi", DIGGLE_CHANNEL_ID, "디글 :Diggle", "지구오락실 훈민정음", 20),
        ("ea_tvnd_torong", TVN_D_ENT_CHANNEL_ID, "tvN D ENT", "토롱이", 30),
    ]
    for ep_n in range(1, 13):
        channel_searches.append(
            (f"ea_joy_s1_ep{ep_n:02d}", TVN_JOY_CHANNEL_ID, "tvN Joy", f"지구오락실 EP.{ep_n}", 15)
        )
        channel_searches.append(
            (f"ea_joy_s2_ep{ep_n:02d}", TVN_JOY_CHANNEL_ID, "tvN Joy", f"지구오락실2 EP.{ep_n}", 15)
        )
        channel_searches.append(
            (f"ea_joy_s3_ep{ep_n:02d}", TVN_JOY_CHANNEL_ID, "tvN Joy", f"지구오락실3 EP.{ep_n}", 15)
        )

    playlists = [
        ("ea_pl_s1_joy", "PLgbB1gJhmG7ADjyNmUhWAwXPTrLflCiqv", TVN_JOY_CHANNEL_ID, "tvN Joy"),
        ("ea_pl_s2_joy", "PLgbB1gJhmG7DKBHE4h7o-q4JEsA3h91oH", TVN_JOY_CHANNEL_ID, "tvN Joy"),
        ("ea_pl_s3_joy", "PLgbB1gJhmG7C7O6A5WOqnxjXywHDav8ue", TVN_JOY_CHANNEL_ID, "tvN Joy"),
        ("ea_pl_ttbb_15ya", "PLr0T5CaHaPwVYbMcyvGZo0yPIP50T8yzM", CHANNEL_15YA_CHANNEL_ID, "채널십오야"),
        ("ea_pl_diggle_s3", "PLm24nddeR_-Jny1xmJQ9j6XAzEQeQSwuC", DIGGLE_CHANNEL_ID, "디글 :Diggle"),
    ]

    raw_entries, total_scanned, dedup_removed = crawl_youtube_sources(
        show_id=SHOW_ID,
        channel_searches=channel_searches,
        playlists=playlists,
        skip_crawl=skip_crawl,
        max_workers=4,
    )

    valid_candidates, ex_edited, ex_live = filter_valid_official_candidates(
        SHOW_ID,
        raw_entries,
        extra_exclude_re=EA_NON_EPISODE_RE,
        skip_crawl=skip_crawl,
    )
    matched_by_ep = _match_earth_arcade_videos(episodes_draft, valid_candidates)

    bundle = finalize_episodes_and_specials_with_thumbnails(
        show_id=SHOW_ID,
        episodes_draft=episodes_draft,
        specials_draft=specials_draft,
        eras_draft=ERAS_DRAFT,
        matched_parts_by_ep=matched_by_ep,
        total_scanned=total_scanned,
        unique_catalog_videos=len(raw_entries),
        dedup_removed_total=dedup_removed,
        excluded_edited_count=ex_edited,
        excluded_live_or_invalid_count=ex_live,
        probe_thumbnails_live=probe_thumbnails_live,
    )

    eps = bundle["episodes"]
    sps = bundle["specials"]
    playable_count = sum(1 for ep in eps if ep.youtube.availability_status.value in PLAYABLE_STATUSES)
    full_or_comp = sum(
        1
        for ep in eps
        if ep.youtube.availability_status
        in (AvailabilityStatus.FULL_AVAILABLE, AvailabilityStatus.OFFICIAL_COMPILATION)
    )

    bundle["show_meta"] = ShowMeta(
        show_id=SHOW_ID,
        title_ko="뿅뿅 지구오락실",
        short_title="지구오락실",
        network="tvN",
        years_label="2022–2025",
        accent_color="#EC4899",
        logo_path="brand/earth_arcade.png",
        episode_count=len(eps),
        special_count=len(sps),
        playable_count=playable_count,
        full_or_compilation_count=full_or_comp,
        summary_ko="지구로 도망친 토롱이를 잡기 위해 뭉친 이은지·미미·이영지·안유진 4인의 S1~S3 및 《지락이의 뛰뛰빵빵》 41화 아카이브입니다.",
        signature_cast=CAST_ALL,
        default_tier_note_ko="뛰뛰빵빵 1~5화 채널십오야 무삭제 완편(71~121분) + S1~S3 tvN·디글 공식 요약·분할 재생 연결",
        format_labels={
            "travel_game": "해외 로케이션·미션 여행",
            "game_quiz": "랜덤 댄스·인물·음악 퀴즈",
            "music_quiz": "랜덤 댄스·음악 퀴즈",
            "chase_mission": "토롱이 검거·추격전",
            "talk_special": "감독판·하드털이",
            "self_roadtrip": "셀프 로드트립 스핀오프",
        },
        mood_labels={
            "comfort_laugh": "유쾌한 웃음·밥친구",
            "chaotic_absurd": "텐션 폭발·대환장",
        },
        theme_labels={
            "travel_game": "해외 원정 미션",
            "torong_chase": "토롱이 검거 추격전",
            "game_quiz": "인물·음악·상식 퀴즈",
            "random_dance": "랜덤 플레이 댄스",
            "food_mukbang": "현지 먹방·브런치",
            "morning_mission": "기상 미션·눈치 싸움",
            "team_chaos": "지락이 케미·오답 축제",
            "self_roadtrip": "지락이의 뛰뛰빵빵",
        },
    )
    return bundle
