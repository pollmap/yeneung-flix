from __future__ import annotations

import re
from datetime import date, timedelta
from typing import Any

from pipeline.models import (
    CHANNEL_15YA_CHANNEL_ID,
    DIGGLE_CHANNEL_ID,
    DIGGLE_CLASSIC_CHANNEL_ID,
    PLAYABLE_STATUSES,
    TVN_D_ENT_CHANNEL_ID,
    TVN_JOY_CHANNEL_ID,
    AvailabilityStatus,
    CrossFormatId,
    ShowMeta,
)
from pipeline.shows.common import (
    classify_candidate_tier,
    crawl_youtube_sources,
    filter_valid_official_candidates,
    finalize_episodes_and_specials_with_thumbnails,
)

SHOW_ID = "njttw"

CAST_S1 = ["강호동", "이수근", "은지원", "이승기"]
CAST_S2 = ["강호동", "이수근", "은지원", "안재현"]
CAST_S3_S4 = ["강호동", "이수근", "은지원", "안재현", "규현", "송민호"]
CAST_S5_S6 = ["강호동", "이수근", "은지원", "안재현", "송민호", "피오"]
CAST_S7_S8 = ["강호동", "이수근", "은지원", "규현", "송민호", "피오"]

NON_NJTTW_SPINOFF_RE = re.compile(
    r"강식당|꽃보다\s*청춘|꽃청춘|아이스랜드|아이슬란드\s*간\s*세끼|나홀로\s*이식당|"
    r"케냐\s*간\s*세끼|출장\s*십오야|마포멋쟁이|라끼남|삼시세끼|언니네\s*산지직송|스프링\s*캠프",
    re.I,
)

ERAS_DRAFT = [
    {
        "era_id": "nj-s1",
        "name_ko": "시즌 1 (중국 시안 웹 오리진)",
        "short_label": "시즌 1 (2015)",
        "start_date": "2015-09-04",
        "end_date": "2015-10-02",
        "episode_count": 5,
        "summary_ko": "1박 2일 원년 멤버 4인(강호동·이수근·은지원·이승기)이 중국 시안으로 떠나 웹예능 신서유기 유니버스를 연 시즌 1입니다.",
        "core_cast": CAST_S1,
    },
    {
        "era_id": "nj-s2",
        "name_ko": "시즌 2 · 2.5 (청두·리장 & 신미 합류)",
        "short_label": "시즌 2 (2016)",
        "start_date": "2016-04-22",
        "end_date": "2017-01-06",
        "episode_count": 10,
        "summary_ko": "tvN 정규 편성 전환과 함께 안재현이 합류한 청두·리장 모험, 그리고 규현·송민호의 첫 만남을 담은 시즌 2.5입니다.",
        "core_cast": CAST_S3_S4,
    },
    {
        "era_id": "nj-s3",
        "name_ko": "시즌 3 (중국 구이린·샤먼 6인 출격)",
        "short_label": "시즌 3 (2017)",
        "start_date": "2017-01-08",
        "end_date": "2017-03-12",
        "episode_count": 10,
        "summary_ko": "규현·송민호 합류로 6인 체제를 완성해 부르마·무천도사 분장과 사자성어·인물퀴즈 레전드를 탄생시킨 시즌 3입니다.",
        "core_cast": CAST_S3_S4,
    },
    {
        "era_id": "nj-s4",
        "name_ko": "시즌 4 (베트남 깟바섬·사파 송가락 대첩)",
        "short_label": "시즌 4 (2017)",
        "start_date": "2017-06-13",
        "end_date": "2017-08-22",
        "episode_count": 11,
        "summary_ko": "코끼리코 송가락 사태로 제작진을 무릎 꿇리고 강식당·꽃청춘 외전을 탄생시킨 베트남 시즌 4입니다.",
        "core_cast": CAST_S3_S4,
    },
    {
        "era_id": "nj-s5",
        "name_ko": "시즌 5 (홍콩 (귀)신과 함께)",
        "short_label": "시즌 5 (2018)",
        "start_date": "2018-09-30",
        "end_date": "2018-10-28",
        "episode_count": 5,
        "summary_ko": "피오가 합류해 강시·처녀귀신 분장으로 홍콩을 누비며 먹방과 음악 퀴즈 레전드를 남긴 시즌 5입니다.",
        "core_cast": CAST_S5_S6,
    },
    {
        "era_id": "nj-s6",
        "name_ko": "시즌 6 (일본 홋카이도 거인·고요 속의 외침)",
        "short_label": "시즌 6 (2018)",
        "start_date": "2018-10-28",
        "end_date": "2018-12-02",
        "episode_count": 5,
        "summary_ko": "송민호·피오의 '고요 속의 외침'과 대게 기상 미션, 어메이징 레이스가 폭발한 시즌 6입니다.",
        "core_cast": CAST_S5_S6,
    },
    {
        "era_id": "nj-s7",
        "name_ko": "시즌 7 (국내 도사·레트로·글로벌·시네마)",
        "short_label": "시즌 7 (2019–2020)",
        "start_date": "2019-10-25",
        "end_date": "2020-01-03",
        "episode_count": 11,
        "summary_ko": "규현 복귀와 함께 국내 올로케이션으로 도사·레트로·글로벌·시네마 4단 분장쇼를 펼친 시즌 7입니다.",
        "core_cast": CAST_S7_S8,
    },
    {
        "era_id": "nj-s8",
        "name_ko": "시즌 8 (지리산·추자도 옛날옛적에)",
        "short_label": "시즌 8 (2020)",
        "start_date": "2020-10-09",
        "end_date": "2020-12-18",
        "episode_count": 11,
        "summary_ko": "흥부전과 별주부전으로 지리산과 추자도를 누비며 장학퀴즈·훈민정음 탁구 신화를 쓴 시즌 8입니다.",
        "core_cast": CAST_S7_S8,
    },
]


def _weekly(start: date, count: int, skip: set[date] | None = None) -> list[str]:
    out: list[str] = []
    cur = start
    skips = skip or set()
    while len(out) < count:
        if cur not in skips:
            out.append(cur.isoformat())
        cur += timedelta(days=7)
    return out


SEASON_SPECS: list[dict[str, Any]] = [
    {
        "season_key": "1",
        "season_num": 1,
        "season_label": "시즌 1 (중국 시안)",
        "era_id": "nj-s1",
        "prefix": "nj-s01",
        "cast": CAST_S1,
        "location": "중국 산시성 시안",
        "dates": _weekly(date(2015, 9, 4), 5),
        "titles": [
            "전설의 시작 — 삼장법사 레이스와 시안 출국",
            "모닝 기상 미션과 시안 성벽 추격전",
            "삼장법사 이승기와 첫 드래곤볼 미션",
            "시안 야시장 먹방과 저팔계·사오정 대환장",
            "병마용 대탐험과 시즌 1 용신 소환 피날레",
        ],
        "sp_id": "nj-sp-s01-xian",
        "sp_title": "시즌 1 중국 시안 편",
        "sp_summary": "강호동·이수근·은지원·이승기가 중국 시안에서 삼장법사와 요괴들로 변신해 드래곤볼을 모으는 웹 원조 시즌입니다.",
        "keywords": ["시안", "이승기", "삼장법사", "신서유기1"],
    },
    {
        "season_key": "2",
        "season_num": 2,
        "season_label": "시즌 2 (중국 청두·리장)",
        "era_id": "nj-s2",
        "prefix": "nj-s02",
        "cast": CAST_S2,
        "location": "중국 청두·리장",
        "dates": _weekly(date(2016, 4, 22), 9),
        "titles": [
            "새 요괴 안재현 합류와 청두 출정식",
            "자신의 죄를 고백해야 맞히는 퀴즈와 청두 첫날 밤",
            "브랜드 퀴즈와 훠궈 사수 대작전",
            "리장 옥룡설산 앞 기상 미션과 방구 대란",
            "천년 고성 리장 추격전과 마피아 게임",
            "바나나·과일 지키기 기상 미션 대참사",
            "리장 4인방의 드래곤볼 7성구 도전기",
            "차마고도 여정과 족구·배드민턴 설욕전",
            "시즌 2 감독판 — 미공개 비하인드 대방출",
        ],
        "sp_id": "nj-sp-s02-chengdu",
        "sp_title": "시즌 2 중국 청두·리장 편",
        "sp_summary": "안재현의 전격 합류와 함께 청두와 윈난성 리장을 누비며 TV 정규 편성에 안착한 시즌 2입니다.",
        "keywords": ["신서유기2", "안재현", "청두", "리장", "꺼지방구", "본인의 죄"],
    },
    {
        "season_key": "2p5",
        "season_num": 2,
        "season_label": "시즌 2.5 (프리퀄)",
        "era_id": "nj-s2",
        "prefix": "nj-s02p5",
        "cast": CAST_S3_S4,
        "location": "경기도 가평",
        "dates": ["2017-01-06"],
        "titles": ["신서유기 2.5 — 규현·송민호 합류 단합대회 프리퀄"],
        "sp_id": "nj-sp-s02p5-prequel",
        "sp_title": "시즌 2.5 6인 완전체 프리퀄",
        "sp_summary": "규현과 송민호가 새로 합류해 기존 4인과 첫 호흡을 맞추며 시즌 3을 준비한 가평 프리퀄입니다.",
        "keywords": ["신서유기2.5", "신서유기3", "단합대회", "규현", "송민호"],
    },
    {
        "season_key": "3",
        "season_num": 3,
        "season_label": "시즌 3 (중국 구이린·샤먼)",
        "era_id": "nj-s3",
        "prefix": "nj-s03",
        "cast": CAST_S3_S4,
        "location": "중국 구이린·샤먼",
        "dates": _weekly(date(2017, 1, 8), 10),
        "titles": [
            "부르마·무천도사·손오공 6인 캐릭터 대전과 구이린 출국",
            "구이린 산수 속 첫 인물 퀴즈와 고요 속의 외침",
            "조정뱅이 규현의 기상 미션과 와인 수난기",
            "송모지리 송민호의 탄생과 사자성어 대란",
            "구이린 야시장 먹방과 단체 줄넘기 드래곤볼",
            "샤먼 이동과 바닷가 별장 기상 미션 전쟁",
            "고깔 고깔 대작전의 서막과 미친 팀워크",
            "샤먼 토루에서의 음악 퀴즈와 세대 차이 폭소",
            "마지막 드래곤볼 7성구 대첩과 용신 강림",
            "시즌 3 감독판 — 레전드 미공개 에필로그",
        ],
        "sp_id": "nj-sp-s03-guilin",
        "sp_title": "시즌 3 구이린·샤먼 6인 출격",
        "sp_summary": "규현·송민호가 합류해 부르마·무천도사 캐릭터 분장과 사자성어·인물퀴즈 레전드를 탄생시킨 시즌 3입니다.",
        "keywords": ["신서유기3", "구이린", "샤먼", "고깔", "송민호", "규현"],
    },
    {
        "season_key": "4",
        "season_num": 4,
        "season_label": "시즌 4 (베트남 깟바섬·사파)",
        "era_id": "nj-s4",
        "prefix": "nj-s04",
        "cast": CAST_S3_S4,
        "location": "베트남 하이퐁·깟바섬·사파",
        "dates": _weekly(date(2017, 6, 13), 11),
        "titles": [
            "지옥의 묵시록 — 크리링·피콜로 분장과 하노이 입성",
            "베트남 쌀국수 쟁탈전과 줄줄이 말해요 대혼란",
            "전설의 송가락 사태 — 라보르기니·포르쉐 코끼리코 회전",
            "제작진 파산 위기! 알래스카와 외제차 공약 파기 협상",
            "깟바섬 리조트 기상 미션과 숨겨진 물건 사수전",
            "매운 떡볶이·부침개 스피드 먹방과 배신 릴레이",
            "해변 좀비 게임과 고깔 축구 대참사",
            "고원 도시 사파 행 야간 기차와 좌석 쟁탈 미션",
            "사파 판시판 산자락의 안개 속 최종 퀴즈쇼",
            "신묘한 힘과 함께한 최종 드래곤볼 대역전",
            "시즌 4 감독판 — 외전(꽃청춘·강식당) 탄생 비화",
        ],
        "sp_id": "nj-sp-s04-vietnam",
        "sp_title": "시즌 4 베트남 송가락 대첩",
        "sp_summary": "코끼리코 송가락 사태로 제작진을 무릎 꿇린 전설의 회차와 깟바섬·사파 좀비·고깔 게임을 담은 시즌 4입니다.",
        "keywords": ["신서유기4", "베트남", "송가락", "좀비", "고깔", "깟바"],
    },
    {
        "season_key": "5",
        "season_num": 5,
        "season_label": "시즌 5 ((귀)신과 함께)",
        "era_id": "nj-s5",
        "prefix": "nj-s05",
        "cast": CAST_S5_S6,
        "location": "중국 홍콩",
        "dates": _weekly(date(2018, 9, 30), 5),
        "titles": [
            "강시·처녀귀신·드라큘라 귀신 총집합과 피오 합류",
            "홍콩 딤섬·야시장 먹방과 영화 OST 퀴즈",
            "빅사이즈 송민호의 아침 기상 미션 수난기",
            "홍콩 야경 유람선과 침사추이 인물 퀴즈 대참사",
            "홍콩에서 홋카이도로 — 시즌 5 파이널 & 시즌 6 개막",
        ],
        "sp_id": "nj-sp-s05-hongkong",
        "sp_title": "시즌 5 홍콩 (귀)신과 함께",
        "sp_summary": "피오가 합류해 각종 귀신 분장으로 홍콩을 누비며 먹방과 음악 퀴즈 레전드를 남긴 시즌 5입니다.",
        "keywords": ["신서유기5", "홍콩", "귀신", "피오", "줄줄이 말해요"],
    },
    {
        "season_key": "6",
        "season_num": 6,
        "season_label": "시즌 6 (거인 홋카이도)",
        "era_id": "nj-s6",
        "prefix": "nj-s06",
        "cast": CAST_S5_S6,
        "location": "일본 홋카이도",
        "dates": ["2018-10-28", "2018-11-04", "2018-11-11", "2018-11-18", "2018-12-02"],
        "titles": [
            "거인 농부들! 홋카이도 상륙과 특산물 경매 게임",
            "전설의 고요 속의 외침 — 송민호·피오 10년 절친 대폭발",
            "어메이징 레이스 — 2인 1조 짝꿍 미션과 삿포로 대결",
            "홋카이도 대게 숨기기 기상 미션과 김밥 0^ㄱ",
            "시즌 6 감독판 — 홋카이도 미공개 게임 대방출",
        ],
        "sp_id": "nj-sp-s06-hokkaido",
        "sp_title": "시즌 6 홋카이도 고요 속의 외침",
        "sp_summary": "송민호·피오의 '고요 속의 외침'과 홋카이도 특산물·대게 기상 미션이 탄생한 초고밀도 웃음 시즌 6입니다.",
        "keywords": ["신서유기6", "홋카이도", "고요 속의 외침", "김밥", "대게", "어메이징"],
    },
    {
        "season_key": "7",
        "season_num": 7,
        "season_label": "시즌 7 (도사·레트로·글로벌)",
        "era_id": "nj-s7",
        "prefix": "nj-s07",
        "cast": CAST_S7_S8,
        "location": "충남 계룡산·경기 양주·강원 고성",
        "dates": _weekly(date(2019, 10, 25), 11),
        "titles": [
            "도사 특집 — 무릎팍도사 강호동과 규현의 화려한 복귀",
            "계룡산 3종 경기와 사자성어·이어 말하기 참사",
            "도사 기상 미션과 송민호의 규현 노래 오답 사건",
            "레트로 특집 — 90년대 세기말 스타 분장 총출동",
            "고깔 대작전과 야식 먹방 라면 쟁탈전",
            "글로벌 특집 — 팬더·자유의 여신상·클레오파트라 분장쇼",
            "고성 바닷가 레이스와 배드민턴·탁구 설욕전",
            "영화 OST 퀴즈와 조은사이 발연기 레전드",
            "시네마 특집 — 어벤져스·조커 분장과 기상 미션 대란",
            "최종 드래곤볼 대방출 — 신서유기 7 용신 소환전",
            "시즌 7 감독판 — 미방분과 오답 모음 대방출",
        ],
        "sp_id": "nj-sp-s07-homecoming",
        "sp_title": "시즌 7 도사·레트로·시네마",
        "sp_summary": "규현 복귀와 함께 국내에서 도사·레트로·글로벌·시네마 4단 변신 분장쇼를 펼친 시즌 7 11부작입니다.",
        "keywords": ["신서유기7", "도사", "레트로", "조은사이", "OST", "규현 노래"],
    },
    {
        "season_key": "8",
        "season_num": 8,
        "season_label": "시즌 8 (옛날옛적에)",
        "era_id": "nj-s8",
        "prefix": "nj-s08",
        "cast": CAST_S7_S8,
        "location": "지리산·제주 추자도",
        "dates": _weekly(date(2020, 10, 9), 11),
        "titles": [
            "흥부전 특집 — 박·제비·놀부 분장과 지리산 입성",
            "모교 명예 걸고 펼친 치열한 장학퀴즈와 나PD 멱살잡이",
            "고운 우리말 지키기 훈민정음 탁구 대결",
            "나나매점 오픈과 계란 파티·기상 미션 대혼란",
            "바다의 신 특집 — 추자도 상륙과 강호동 목에 방울 달기",
            "케이크 숨기기 은지원 vs 고양이의 예측 불가 변수",
            "고길동이 둘리를 낳으시고 — 레전드 인물 퀴즈 오답 축제",
            "추자도 해산물 사수전과 튜브 쟁탈 기상 미션",
            "이어 말하기 지옥과 2연속 땡 강호동 절규 사건",
            "용왕님·심청이·별주부전 최종 드래곤볼 미션",
            "시즌 8 미방분 스페셜 — 본방에 못 담은 오답 전체 공개",
        ],
        "sp_id": "nj-sp-s08-folktale",
        "sp_title": "시즌 8 지리산·추자도 옛날옛적에",
        "sp_summary": "흥부전과 별주부전으로 지리산과 추자도를 누비며 장학퀴즈·훈민정음 탁구·인물퀴즈 신화를 쓴 시즌 8입니다.",
        "keywords": ["신서유기8", "흥부전", "추자도", "훈민정음", "계란", "장학퀴즈", "방울", "고둘리", "미방분"],
    },
]


def _build_draft_catalog() -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    episodes_draft: list[dict[str, Any]] = []
    specials_draft: list[dict[str, Any]] = []
    global_no = 0

    for spec in SEASON_SPECS:
        ep_ids: list[str] = []
        for idx, (air_date, title_ko) in enumerate(zip(spec["dates"], spec["titles"]), start=1):
            global_no += 1
            ep_id = f"{spec['prefix']}-e{idx:02d}"
            ep_ids.append(ep_id)
            episodes_draft.append(
                {
                    "episode_id": ep_id,
                    "global_number": global_no,
                    "era_id": spec["era_id"],
                    "season_number": spec["season_num"],
                    "season_label": spec["season_label"],
                    "episode_number": idx,
                    "air_date": air_date,
                    "title_ko": title_ko,
                    "title_en": f"New Journey to the West {spec['season_label']} Ep.{idx}",
                    "ko_source": "curated_ko",
                    "special_id": spec["sp_id"],
                    "synopsis_ko": f"《신서유기》 {spec['season_label']} {idx}화({spec['location']}). {title_ko}.",
                    "filming_locations": [spec["location"]],
                    "cast_members": list(spec["cast"]),
                    "guests": [],
                    "runtime_min_est": 35 if spec["season_key"] in ("1", "2p5") else 80,
                    "ontology": {
                        "format": ["travel_game", "game_quiz"],
                        "themes": ["dragon_ball_quest", "morning_mission", "character_costume"],
                        "members_focus": ["group_all"],
                        "mood": ["chaotic_absurd", "comfort_laugh"],
                        "viewing_context": ["binge_arc", "meal_companion"],
                        "intensity": "background_easy",
                    },
                    "cross_formats": [CrossFormatId.TRAVEL_SURVIVAL.value, CrossFormatId.GAME_QUIZ.value],
                    "relations": {
                        "prev_episode_id": None,
                        "next_episode_id": None,
                        "sequel_ids": [],
                        "related_special_ids": [],
                    },
                    "sub_themes": ["dragon_ball_quest", "game_quiz"],
                    "signature_moment_ko": title_ko,
                    "_season_key": spec["season_key"],
                    "_season_keywords": spec["keywords"],
                }
            )

        specials_draft.append(
            {
                "special_id": spec["sp_id"],
                "title_ko": spec["sp_title"],
                "summary_ko": spec["sp_summary"],
                "era_id": spec["era_id"],
                "episode_ids": ep_ids,
                "start_date": spec["dates"][0],
                "end_date": spec["dates"][-1],
                "ontology": {
                    "format": ["travel_game", "game_quiz"],
                    "themes": ["dragon_ball_quest", "morning_mission"],
                    "members_focus": ["group_all"],
                    "mood": ["chaotic_absurd", "comfort_laugh"],
                    "viewing_context": ["binge_arc", "first_timer_pick"],
                    "intensity": "background_easy",
                },
                "cross_formats": [CrossFormatId.TRAVEL_SURVIVAL.value, CrossFormatId.GAME_QUIZ.value],
                "special_type": "multi_arc" if len(ep_ids) >= 2 else "single_classic",
                "entry_episode_id": ep_ids[0],
            }
        )

    for idx, ep in enumerate(episodes_draft):
        ep["relations"]["prev_episode_id"] = episodes_draft[idx - 1]["episode_id"] if idx > 0 else None
        ep["relations"]["next_episode_id"] = (
            episodes_draft[idx + 1]["episode_id"] if idx + 1 < len(episodes_draft) else None
        )

    return episodes_draft, specials_draft


def _parse_nj_season_ep(title: str) -> tuple[str | None, int | None]:
    s_key: str | None = None
    for pat, k in [
        (r"신서유기\s*2\.5", "2p5"),
        (r"신서유기\s*8(?!\d)|tvnbros8|Journey\s*to\s*the\s*West\s*8(?!\d)", "8"),
        (r"신서유기\s*7(?!\d)|tvNbros7|Journey\s*to\s*the\s*West\s*7(?!\d)", "7"),
        (r"신서유기\s*6(?!\d)|Journey\s*to\s*the\s*West\s*6(?!\d)", "6"),
        (r"신서유기\s*5(?!\d)|tvnbros5|Journey\s*to\s*the\s*West\s*5(?!\d)", "5"),
        (r"신서유기\s*4(?!\d)|Journey\s*to\s*the\s*West\s*4(?!\d)", "4"),
        (r"신서유기\s*3(?!\d)|Journey\s*to\s*the\s*West\s*3(?!\d)", "3"),
        (r"신서유기\s*2(?!\d)|Journey\s*to\s*the\s*West\s*2(?!\d)", "2"),
        (r"신서유기\s*1(?!\d)|이승기|시안", "1"),
    ]:
        if re.search(pat, title, re.I):
            s_key = k
            break

    m_ep = re.search(r"(?:EP\.?|/)\s*0?(\d{1,2})\s*(?:화|\b)", title, re.I)
    ep_num = int(m_ep.group(1)) if m_ep else None
    return s_key, ep_num


def _match_njttw_videos(
    episodes_draft: list[dict[str, Any]],
    candidates: list[dict[str, Any]],
) -> dict[str, list[dict[str, Any]]]:
    nj_cands = [
        c
        for c in candidates
        if re.search(r"신서유기|New\s*Journey\s*to\s*the\s*West|tvnbros", c["title"], re.I)
        and c["duration_sec"] >= 600
    ]

    by_season_ep: dict[tuple[str, int], list[dict[str, Any]]] = {}
    by_season_pool: dict[str, list[dict[str, Any]]] = {}

    for cand in nj_cands:
        s_key, ep_num = _parse_nj_season_ep(cand["title"])
        if s_key and ep_num:
            # Season 2 uses web-clip numbering (1..46화); only map 1화/2화 directly by ep_num,
            # while higher numbers route through title-keyword scoring across S2 pool.
            if s_key != "2" or ep_num <= 2:
                by_season_ep.setdefault((s_key, ep_num), []).append(cand)
        if s_key:
            by_season_pool.setdefault(s_key, []).append(cand)

    matched_by_ep: dict[str, list[dict[str, Any]]] = {}
    used_counts: dict[str, int] = {}

    def _can_use(c: dict[str, Any]) -> bool:
        cnt = used_counts.get(c["id"], 0)
        if c["duration_sec"] < 2400:
            return cnt == 0
        return cnt < 2

    # First pass: exact season + ep_num matches (e.g. tvNbros7 EP.10, 신서유기2/2화)
    # Process in deterministic order so EP.10 claims EP.10 before earlier episodes.
    for ep in episodes_draft:
        ep_id = ep["episode_id"]
        s_key = ep["_season_key"]
        ep_num = ep["episode_number"]
        exact = [
            c
            for c in by_season_ep.get((s_key, ep_num), [])
            if _can_use(c)
            and not (s_key == "2" and ep_num <= 3 and re.search(r"리장|제2\d화|제3\d화|제4\d화", c["title"]))
        ]
        exact.sort(key=lambda c: (-int(f"신서유기2/{ep_num}화" in c["title"]), -c["duration_sec"]))
        if exact:
            chosen = exact[0]
            used_counts[chosen["id"]] = used_counts.get(chosen["id"], 0) + 1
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
                    "match_reason": f"official_njttw_s{s_key}_ep{ep_num}_match",
                }
            ]

    # Second pass: title/keyword match within the exact season pool (strictly honoring reuse cap)
    for ep in episodes_draft:
        ep_id = ep["episode_id"]
        if ep_id in matched_by_ep:
            continue
        s_key = ep["_season_key"]
        if s_key == "1":
            # S1 web episodes are not uploaded to official YouTube channels
            continue

        ep_title_tokens = [
            tok for tok in re.split(r"[\s·—,\-()]+", ep["title_ko"])
            if len(tok) >= 2 and not tok.isdigit()
        ]
        pool = [c for c in by_season_pool.get(s_key, []) if _can_use(c)]
        if not pool:
            continue

        scored: list[tuple[float, dict[str, Any]]] = []
        for c in pool:
            t = c["title"]
            if s_key == "2" and ep["episode_number"] <= 3 and re.search(r"리장|제27화|제28화|제3\d화|제4\d화", t):
                # Early S2 episodes took place in Chengdu, not Lijiang
                continue
            # Avoid matching a clip with explicit different EP number onto another episode
            _, c_ep = _parse_nj_season_ep(t)
            if s_key != "2" and c_ep is not None and c_ep != ep["episode_number"]:
                continue
            hits = sum(1 for tok in ep_title_tokens if tok in t)
            unused_bonus = 20.0 if used_counts.get(c["id"], 0) == 0 else 0.0
            dur_bonus = min(c["duration_sec"] / 600.0, 10.0)
            scored.append((hits * 10.0 + unused_bonus + dur_bonus, c))

        if not scored:
            continue
        scored.sort(key=lambda x: -x[0])
        chosen = scored[0][1]
        used_counts[chosen["id"]] = used_counts.get(chosen["id"], 0) + 1
        tier = classify_candidate_tier(chosen["duration_sec"])
        matched_by_ep[ep_id] = [
            {
                "video_id": chosen["id"],
                "title": chosen["title"],
                "channel_id": chosen["channel_id"],
                "channel_name": chosen["channel_name"],
                "duration_sec": chosen["duration_sec"],
                "tier": tier.value,
                "match_confidence": 0.85,
                "match_reason": f"official_njttw_s{s_key}_topic_match",
            }
        ]

    return matched_by_ep


def build_njttw(
    *,
    skip_crawl: bool = False,
    probe_thumbnails_live: bool = True,
) -> dict[str, Any]:
    episodes_draft, specials_draft = _build_draft_catalog()

    channel_searches = [
        ("nj_diggle_main", DIGGLE_CHANNEL_ID, "디글 :Diggle", "신서유기", 150),
        ("nj_diggle_s1", DIGGLE_CHANNEL_ID, "디글 :Diggle", "신서유기 이승기", 40),
        ("nj_diggle_s2", DIGGLE_CHANNEL_ID, "디글 :Diggle", "신서유기2", 60),
        ("nj_diggle_s3", DIGGLE_CHANNEL_ID, "디글 :Diggle", "신서유기3", 60),
        ("nj_diggle_s4", DIGGLE_CHANNEL_ID, "디글 :Diggle", "신서유기4", 60),
        ("nj_diggle_s5", DIGGLE_CHANNEL_ID, "디글 :Diggle", "신서유기5", 60),
        ("nj_diggle_s6", DIGGLE_CHANNEL_ID, "디글 :Diggle", "신서유기6", 60),
        ("nj_diggle_s7", DIGGLE_CHANNEL_ID, "디글 :Diggle", "신서유기7", 80),
        ("nj_diggle_s8", DIGGLE_CHANNEL_ID, "디글 :Diggle", "신서유기8", 80),
        ("nj_diggle_cl_main", DIGGLE_CLASSIC_CHANNEL_ID, "디글 클래식 :Diggle Classic", "신서유기", 150),
        ("nj_tvnd_main", TVN_D_ENT_CHANNEL_ID, "tvN D ENT", "신서유기", 150),
        ("nj_tvnjoy_main", TVN_JOY_CHANNEL_ID, "tvN Joy", "신서유기", 150),
        ("nj_tvnjoy_s2_ep", TVN_JOY_CHANNEL_ID, "tvN Joy", "신서유기2/2화", 40),
        ("nj_tvnjoy_s2_all", TVN_JOY_CHANNEL_ID, "tvN Joy", "신서유기2/", 80),
        ("nj_15ya_main", CHANNEL_15YA_CHANNEL_ID, "채널십오야", "신서유기", 100),
    ]
    playlists = [
        ("nj_pl_joy_s3", "PLgbB1gJhmG7Df1j2LdxV1gGVb84q8BaOK", TVN_JOY_CHANNEL_ID, "tvN Joy"),
        ("nj_pl_joy_s5", "PLgbB1gJhmG7BAE9ewcwCWq4zqC1b0UkZq", TVN_JOY_CHANNEL_ID, "tvN Joy"),
        ("nj_pl_15ya_nj", "PLr0T5CaHaPwXCI06IXUCpyKSDxZ8wqbEx", CHANNEL_15YA_CHANNEL_ID, "채널십오야"),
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
        extra_exclude_re=NON_NJTTW_SPINOFF_RE,
        skip_crawl=skip_crawl,
    )
    matched_by_ep = _match_njttw_videos(episodes_draft, valid_candidates)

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
        title_ko="신서유기",
        short_title="신서유기",
        network="tvN",
        years_label="2015–2020",
        accent_color="#3D7A8A",
        logo_path="brand/njttw.png",
        episode_count=len(eps),
        special_count=len(sps),
        playable_count=playable_count,
        full_or_compilation_count=full_or_comp,
        summary_ko="드래곤볼을 찾아 떠난 요괴들의 리얼막장 모험활극! 시즌 1(시안)부터 시즌 8(옛날옛적에)까지 전 시즌 카탈로그입니다.",
        signature_cast=["강호동", "이수근", "은지원", "안재현", "규현", "송민호", "피오", "이승기"],
        default_tier_note_ko="디글·디글 클래식·tvN D·tvN Joy 10분~2시간 공식 요약 및 합본 중심 연결 (외전 제외)",
        format_labels={
            "travel_game": "드래곤볼 원정·해외 여행",
            "game_quiz": "인물퀴즈·고요 속의 외침",
        },
        mood_labels={
            "chaotic_absurd": "대환장·오답 퍼레이드",
            "comfort_laugh": "밥친구·웃음 보장",
        },
        theme_labels={
            "dragon_ball_quest": "드래곤볼 대방출",
            "morning_mission": "기상 미션·숨기기 전쟁",
            "character_costume": "캐릭터 분장쇼",
            "game_quiz": "인물·사자성어·음악 퀴즈",
        },
    )
    return bundle
