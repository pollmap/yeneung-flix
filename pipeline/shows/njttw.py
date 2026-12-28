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


def _nj_episode_ontology_and_cross(
    season_key: str,
    title_ko: str,
) -> tuple[list[str], list[str], list[str]]:
    is_special = bool(re.search(r"감독판|미방분|프리퀄|단합대회", title_ko))
    fmts: list[str] = ["talk_special" if is_special else "travel_game"]
    if re.search(r"퀴즈|외침|말해요|게임|탁구|족구|배드민턴|기상\s*미션|드래곤볼|줄넘기|마피아|좀비|송가락|경매|고깔|방울|대결|사수", title_ko):
        fmts.append("game_quiz")
    if re.search(r"추격전|좀비|방울|어메이징\s*레이스|마피아|숨기기|사수전|레이스", title_ko):
        fmts.append("chase_mission")
    if re.search(r"분장|도사|레트로|글로벌|시네마|흥부전|별주부전|귀신|강시|부르마|크리링|저팔계|삼장법사|발연기", title_ko):
        fmts.append("skit_costume")
    if re.search(r"음악|OST|노래", title_ko):
        fmts.append("music_quiz")

    themes: list[str] = []
    if re.search(r"드래곤볼|성구|용신|미션|레이스", title_ko):
        themes.append("dragon_ball_quest")
    if re.search(r"기상\s*미션|모닝|아침|숨기기|사수", title_ko):
        themes.append("morning_mission")
    if re.search(r"분장|캐릭터|부르마|크리링|피콜로|강시|귀신|도사|레트로|시네마|흥부전|별주부전|삼장법사|저팔계", title_ko):
        themes.append("character_costume")
    if re.search(r"퀴즈|외침|말해요|송가락|고깔|탁구|줄넘기|게임", title_ko):
        themes.append("game_quiz")
    if re.search(r"먹방|야시장|딤섬|훠궈|쌀국수|라면|특산물|대게|해산물|계란|나나매점", title_ko):
        themes.append("food_mukbang")
    if is_special or "비하인드" in title_ko:
        themes.append("director_cut")
    if not themes:
        themes.append("dragon_ball_quest")

    cross: list[str] = []
    if is_special:
        cross.append(CrossFormatId.TALK_SPECIAL.value)
        cross.append(CrossFormatId.TRAVEL_SURVIVAL.value)
    else:
        cross.append(CrossFormatId.TRAVEL_SURVIVAL.value)

    if re.search(
        r"퀴즈|외침|말해요|게임|기상\s*미션|송가락|고깔|탁구|족구|배드민턴|줄넘기|마피아|좀비|경매|드래곤볼|오답",
        title_ko,
    ):
        if CrossFormatId.GAME_QUIZ.value not in cross:
            cross.append(CrossFormatId.GAME_QUIZ.value)
    if re.search(r"추격전|마피아|좀비|어메이징\s*레이스|방울|레이스|사수|숨기기|탐험", title_ko):
        cross.append(CrossFormatId.CHASE_MYSTERY.value)
    if re.search(r"분장|도사|레트로|시네마|흥부전|별주부전|발연기|귀신|강시|조은사이", title_ko):
        cross.append(CrossFormatId.SKIT_OFFICE.value)
    if re.search(r"음악\s*퀴즈|OST|노래", title_ko):
        cross.append(CrossFormatId.MUSIC_FESTIVAL.value)
    if re.search(r"7성구|대첩|용신|파이널|병마용", title_ko):
        cross.append(CrossFormatId.LONG_CHALLENGE.value)
    if not is_special and re.search(r"출정식|비하인드|오답\s*모음|파산\s*위기", title_ko):
        cross.append(CrossFormatId.TALK_SPECIAL.value)
    if season_key == "2p5" and CrossFormatId.GAME_QUIZ.value not in cross:
        cross.append(CrossFormatId.GAME_QUIZ.value)

    return fmts, themes, cross


def _build_draft_catalog() -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    episodes_draft: list[dict[str, Any]] = []
    specials_draft: list[dict[str, Any]] = []
    global_no = 0

    for spec in SEASON_SPECS:
        ep_ids: list[str] = []
        sp_cross_freq: dict[str, int] = {}
        for idx, (air_date, title_ko) in enumerate(zip(spec["dates"], spec["titles"]), start=1):
            global_no += 1
            ep_id = f"{spec['prefix']}-e{idx:02d}"
            ep_ids.append(ep_id)
            ep_fmts, ep_themes, ep_cross = _nj_episode_ontology_and_cross(spec["season_key"], title_ko)
            for cf in ep_cross:
                sp_cross_freq[cf] = sp_cross_freq.get(cf, 0) + 1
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
                        "format": ep_fmts,
                        "themes": ep_themes,
                        "members_focus": ["group_all"],
                        "mood": ["chaotic_absurd", "comfort_laugh"],
                        "viewing_context": (
                            ["highlight_clip", "meal_companion"]
                            if "감독판" in title_ko or "미방분" in title_ko
                            else ["binge_arc", "meal_companion"]
                        ),
                        "intensity": "background_easy",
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
                    "_season_key": spec["season_key"],
                    "_season_keywords": spec["keywords"],
                }
            )

        sp_cross = [
            k
            for k, _ in sorted(
                sp_cross_freq.items(),
                key=lambda item: (0 if item[0] == CrossFormatId.TRAVEL_SURVIVAL.value else 1, -item[1]),
            )
        ] or [CrossFormatId.TRAVEL_SURVIVAL.value, CrossFormatId.GAME_QUIZ.value]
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
                "cross_formats": sp_cross,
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


S3_DATE_TO_EP: dict[str, int] = {
    "170108": 1, "01/08": 1,
    "170115": 2, "01/15": 2,
    "170122": 3, "01/22": 3,
    "170129": 4, "01/29": 4,
    "170205": 5, "02/05": 5,
    "170212": 6, "02/12": 6,
    "170219": 7, "02/19": 7,
    "170226": 8, "02/26": 8,
    "170305": 9, "03/05": 9,
    "170312": 10, "03/12": 10,
}

S4_DATE_TO_EP: dict[str, int] = {
    "170613": 1, "06/13": 1,
    "170620": 2, "06/20": 2,
    "170627": 3, "06/27": 3,
    "170704": 4, "07/04": 4,
    "170711": 5, "07/11": 5,
    "170718": 6, "07/18": 6,
    "170725": 7, "07/25": 7,
    "170801": 8, "08/01": 8,
    "170808": 9, "08/08": 9,
    "170815": 10, "08/15": 10,
    "170822": 11, "08/22": 11,
}

S1_PLAYLIST_TO_EP: dict[str, int] = {
    "PLvDaoEdHc684PWbgG2QXw4GkwxOLvYEBN": 1,  # 신서유기1 1화 160408
    "PLvDaoEdHc685Tj1sVsJxf46dz4nntETLA": 2,  # 신서유기1 2화 160415
}

S3_PLAYLIST_TO_EP: dict[str, int] = {
    "PLvDaoEdHc6850nNEVZIKoeCJVS8Qo3q_u": 1,  # 신서유기3 1화 170108
    "PLvDaoEdHc684hL41bw1QhACzLaGczW8uI": 4,  # 신서유기3 4화 170129
}

S4_PLAYLIST_TO_EP: dict[str, int] = {
    "PLvDaoEdHc687_MpxouaqLen3NOiNDmO_s": 1,
    "PLvDaoEdHc686PyO3jBofxkQpMdi9970xH": 3,
    "PLvDaoEdHc687Fyg5BVhhSysUu0p37PuLK": 4,
    "PLvDaoEdHc685xHwdIXAqKgRMxgEaHqIoB": 5,
    "PLvDaoEdHc6845GWL3DMWEJqmkyg9MkAch": 6,
    "PLvDaoEdHc687ImVtsJyiBzB-UhzEGJvRE": 7,
    "PLvDaoEdHc686ykwlEgVLoCLLHr2lgdZhP": 8,
    "PLvDaoEdHc687rO551ywMJ2tinFPrP2T4z": 9,
    "PLvDaoEdHc6855RAKufLsvqcjHfY5UkZcC": 10,
}


def _parse_nj_season_ep(title: str, source_pl: str | None = None) -> tuple[str | None, int | None]:
    if source_pl in S1_PLAYLIST_TO_EP:
        return "1", S1_PLAYLIST_TO_EP[source_pl]
    if source_pl in S3_PLAYLIST_TO_EP:
        return "3", S3_PLAYLIST_TO_EP[source_pl]
    if source_pl in S4_PLAYLIST_TO_EP:
        return "4", S4_PLAYLIST_TO_EP[source_pl]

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
        (r"신서유기\s*1(?!\d)|이승기|시안|Lee\s*Su-geun|슈퍼\s*피그맨|Qin\s*Shi\s*Huang", "1"),
    ]:
        if re.search(pat, title, re.I):
            s_key = k
            break

    if source_pl == "PLZy--KiLn8Vg" and s_key is None:
        s_key = "1"

    # Broadcast date YYMMDD / MM/DD disambiguation for S3 & S4
    for dt_key, epn in S3_DATE_TO_EP.items():
        if re.search(rf"(?<!\d){re.escape(dt_key)}(?!\d)", title):
            return s_key or "3", epn
    for dt_key, epn in S4_DATE_TO_EP.items():
        if re.search(rf"(?<!\d){re.escape(dt_key)}(?!\d)", title):
            return s_key or "4", epn
    if re.search(r"(?<!\d)160408(?!\d)", title):
        return "1", 1
    if re.search(r"(?<!\d)160415(?!\d)", title):
        return "1", 2

    m_ep = re.search(r"(?:EP\.?|/)\s*0?(\d{1,2})\s*(?:화|\b)", title, re.I)
    ep_num = int(m_ep.group(1)) if m_ep else None
    return s_key, ep_num


def _clip_order_key(c: dict[str, Any]) -> tuple[int, int, str]:
    m_num = re.search(r"#(\d{1,2})\b", c["title"])
    clip_no = int(m_num.group(1)) if m_num else 999
    pl_idx = int(c.get("_playlist_index") or 9999)
    return (clip_no, pl_idx, c["title"])


def _match_njttw_videos(
    episodes_draft: list[dict[str, Any]],
    candidates: list[dict[str, Any]],
) -> dict[str, list[dict[str, Any]]]:
    nj_cands = [
        c
        for c in candidates
        if (
            re.search(r"신서유기|New\s*Journey\s*to\s*the\s*West|tvnbros", c["title"], re.I)
            or c.get("_source_playlist_id") in (
                "PLZy--KiLn8Vg",
                "PLvDaoEdHc684FkMCJEwEhTjSrLFyyQMX4",
                "PLvDaoEdHc684PWbgG2QXw4GkwxOLvYEBN",
                "PLvDaoEdHc685Tj1sVsJxf46dz4nntETLA",
                "PLvDaoEdHc6850nNEVZIKoeCJVS8Qo3q_u",
                "PLvDaoEdHc687TsO63SNDONEkvhuG5mwi3",
                "PLvDaoEdHc684hL41bw1QhACzLaGczW8uI",
                "PLvDaoEdHc687tTGRrkCs0op7Yu0COae5W",
                "PLvDaoEdHc687_MpxouaqLen3NOiNDmO_s",
                "PLvDaoEdHc686PyO3jBofxkQpMdi9970xH",
                "PLvDaoEdHc687Fyg5BVhhSysUu0p37PuLK",
                "PLvDaoEdHc685xHwdIXAqKgRMxgEaHqIoB",
                "PLvDaoEdHc6845GWL3DMWEJqmkyg9MkAch",
                "PLvDaoEdHc687ImVtsJyiBzB-UhzEGJvRE",
                "PLvDaoEdHc686ykwlEgVLoCLLHr2lgdZhP",
                "PLvDaoEdHc687rO551ywMJ2tinFPrP2T4z",
                "PLvDaoEdHc6855RAKufLsvqcjHfY5UkZcC",
                "PLgbB1gJhmG7Df1j2LdxV1gGVb84q8BaOK",
            )
        )
        and c["duration_sec"] >= 120
    ]

    by_season_ep_long: dict[tuple[str, int], list[dict[str, Any]]] = {}
    by_season_ep_seg: dict[tuple[str, int], list[dict[str, Any]]] = {}
    by_season_pool: dict[str, list[dict[str, Any]]] = {}
    season_neutral_pool: list[dict[str, Any]] = []

    for cand in nj_cands:
        s_key, ep_num = _parse_nj_season_ep(cand["title"], cand.get("_source_playlist_id"))
        if s_key and ep_num:
            if s_key != "2" or ep_num <= 2:
                if cand["duration_sec"] >= 600:
                    by_season_ep_long.setdefault((s_key, ep_num), []).append(cand)
                else:
                    by_season_ep_seg.setdefault((s_key, ep_num), []).append(cand)
        if cand["duration_sec"] >= 600:
            if s_key:
                by_season_pool.setdefault(s_key, []).append(cand)
            else:
                # Season-neutral cross-season compilation (e.g. [#신서유기] 고깔/음악퀴즈/용볼 모음)
                season_neutral_pool.append(cand)

    matched_by_ep: dict[str, list[dict[str, Any]]] = {}
    used_counts: dict[str, int] = {}

    def _can_use(c: dict[str, Any]) -> bool:
        cnt = used_counts.get(c["id"], 0)
        if c["duration_sec"] < 2400:
            return cnt == 0
        return cnt < 2

    # Pass 1: exact season + ep_num >= 600s matches
    for ep in episodes_draft:
        ep_id = ep["episode_id"]
        s_key = ep["_season_key"]
        ep_num = ep["episode_number"]
        exact = [
            c
            for c in by_season_ep_long.get((s_key, ep_num), [])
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

    # Pass 2: exact season + ep_num ORIGINAL_SEGMENTED_PLAYLIST (e.g. S1 E01, S3 E01/E04, S4 E03..E10)
    for ep in episodes_draft:
        ep_id = ep["episode_id"]
        if ep_id in matched_by_ep:
            continue
        s_key = ep["_season_key"]
        ep_num = ep["episode_number"]
        seg_raw = [
            c
            for c in by_season_ep_seg.get((s_key, ep_num), [])
            if used_counts.get(c["id"], 0) == 0 and c["duration_sec"] >= 120
        ]
        # Deduplicate and sort chronologically
        seen_ids: set[str] = set()
        seg_cands: list[dict[str, Any]] = []
        for c in sorted(seg_raw, key=_clip_order_key):
            if c["id"] not in seen_ids:
                seen_ids.add(c["id"])
                seg_cands.append(c)

        if len(seg_cands) >= 2 and sum(c["duration_sec"] for c in seg_cands) >= 1800:
            # Cap at 16 parts per episode to keep JSON crisp
            picked = seg_cands[:16]
            if sum(c["duration_sec"] for c in picked) < 1800:
                picked = seg_cands
            for c in picked:
                used_counts[c["id"]] = used_counts.get(c["id"], 0) + 1
            matched_by_ep[ep_id] = [
                {
                    "video_id": c["id"],
                    "title": c["title"],
                    "channel_id": c["channel_id"],
                    "channel_name": c["channel_name"],
                    "duration_sec": c["duration_sec"],
                    "tier": CanonicalTier.ORIGINAL_SEGMENTED_PLAYLIST.value,
                    "match_confidence": 0.91,
                    "match_reason": f"official_njttw_s{s_key}_ep{ep_num}_segmented_playlist",
                }
                for c in picked
            ]
            # Link dedicated single-episode 티비냥 playlist if all parts share it
            pls = {c.get("_source_playlist_id") for c in picked if c.get("_source_playlist_id")}
            if len(pls) == 1:
                ep["episode_playlist_id"] = next(iter(pls))

    # Pass 3: title/keyword match within the exact season pool (plus S1 PLZy--KiLn8Vg 4 videos)
    for ep in episodes_draft:
        ep_id = ep["episode_id"]
        if ep_id in matched_by_ep:
            continue
        s_key = ep["_season_key"]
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
                continue
            _, c_ep = _parse_nj_season_ep(t, c.get("_source_playlist_id"))
            if s_key != "2" and c_ep is not None and c_ep != ep["episode_number"]:
                continue
            hits = sum(1 for tok in ep_title_tokens if tok in t)
            # S1 English title keyword bonuses
            if s_key == "1":
                if ep["episode_number"] == 5 and "Qin Shi Huang" in t:
                    hits += 3
                elif ep["episode_number"] == 4 and "슈퍼 피그맨" in t:
                    hits += 3
                elif ep["episode_number"] == 3 and "cartoon character" in t:
                    hits += 3
                elif ep["episode_number"] == 2 and "body language" in t:
                    hits += 3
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

    # Pass 4: for remaining unmatched episodes (e.g. S3 topics lacking full playlists, S2.5, S4 E11),
    # match season-neutral >=2400s official [#신서유기] topic compilations (max reuse <= 2, zero season conflicts)
    for ep in episodes_draft:
        ep_id = ep["episode_id"]
        if ep_id in matched_by_ep:
            continue
        s_key = ep["_season_key"]
        ep_title_tokens = [
            tok for tok in re.split(r"[\s·—,\-()]+", ep["title_ko"])
            if len(tok) >= 2 and not tok.isdigit() and tok not in ("시즌", "이동", "대작전", "전쟁")
        ]
        scored_neutral: list[tuple[float, dict[str, Any]]] = []
        for c in season_neutral_pool:
            if c["duration_sec"] < 2400 or not _can_use(c):
                continue
            t = c["title"]
            # Reject any compilation explicitly naming 피오/규현 conflict with S1/S2
            if s_key in ("1", "2") and re.search(r"피오|송민호|규현", t):
                continue
            hits = sum(1 for tok in ep_title_tokens if tok in t)
            # Semantic topic aliases
            if "고깔" in ep["title_ko"] and "고깔" in t:
                hits += 2
            if "음악" in ep["title_ko"] and "음악" in t:
                hits += 2
            if "기상" in ep["title_ko"] and "기상" in t:
                hits += 2
            if "인물" in ep["title_ko"] and "인물" in t:
                hits += 2
            if "드래곤볼" in ep["title_ko"] and "용볼" in t:
                hits += 2
            if "감독판" in ep["title_ko"] and re.search(r"레전드|모음|메이킹|외전", t):
                hits += 1
            if "먹방" in ep["title_ko"] and re.search(r"음식|먹방|삼겹살|라면", t):
                hits += 2
            if "줄넘기" in ep["title_ko"] and re.search(r"게임|리믹스", t):
                hits += 1
            if "프리퀄" in ep["title_ko"] and re.search(r"단합|게임|레전드", t):
                hits += 1
            if hits == 0:
                continue
            unused_bonus = 25.0 if used_counts.get(c["id"], 0) == 0 else 0.0
            scored_neutral.append((hits * 12.0 + unused_bonus + min(c["duration_sec"] / 1200.0, 6.0), c))

        if not scored_neutral:
            continue
        scored_neutral.sort(key=lambda x: -x[0])
        chosen = scored_neutral[0][1]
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
                "match_confidence": 0.80,
                "match_reason": f"official_njttw_s{s_key}_compilation_topic_match",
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
        ("nj_diggle_s3_kokkal", DIGGLE_CHANNEL_ID, "디글 :Diggle", "신서유기3 고깔", 30),
        ("nj_tvnd_s3_kokkal", TVN_D_ENT_CHANNEL_ID, "tvN D ENT", "신서유기3 고깔", 30),
        ("nj_diggle_cl_s3_kokkal", DIGGLE_CLASSIC_CHANNEL_ID, "디글 클래식 :Diggle Classic", "신서유기3 고깔", 30),
        ("nj_diggle_cl_s4_170822", DIGGLE_CLASSIC_CHANNEL_ID, "디글 클래식 :Diggle Classic", "신서유기 170822", 25),
        ("nj_tvnjoy_s4_170822", TVN_JOY_CHANNEL_ID, "tvN Joy", "신서유기 170822", 25),
    ]
    playlists = [
        ("nj_pl_joy_s3", "PLgbB1gJhmG7Df1j2LdxV1gGVb84q8BaOK", TVN_JOY_CHANNEL_ID, "tvN Joy"),
        ("nj_pl_joy_s5", "PLgbB1gJhmG7BAE9ewcwCWq4zqC1b0UkZq", TVN_JOY_CHANNEL_ID, "tvN Joy"),
        ("nj_pl_15ya_nj", "PLr0T5CaHaPwXCI06IXUCpyKSDxZ8wqbEx", CHANNEL_15YA_CHANNEL_ID, "채널십오야"),
        ("nj_pl_cl_s1_full", "PLZy--KiLn8Vg", DIGGLE_CLASSIC_CHANNEL_ID, "디글 클래식 :Diggle Classic"),
        ("nj_pl_cl_s1_e1", "PLvDaoEdHc684PWbgG2QXw4GkwxOLvYEBN", DIGGLE_CLASSIC_CHANNEL_ID, "디글 클래식 :Diggle Classic"),
        ("nj_pl_cl_s1_e2", "PLvDaoEdHc685Tj1sVsJxf46dz4nntETLA", DIGGLE_CLASSIC_CHANNEL_ID, "디글 클래식 :Diggle Classic"),
        ("nj_pl_cl_s3_e1", "PLvDaoEdHc6850nNEVZIKoeCJVS8Qo3q_u", DIGGLE_CLASSIC_CHANNEL_ID, "디글 클래식 :Diggle Classic"),
        ("nj_pl_cl_s3_e4", "PLvDaoEdHc684hL41bw1QhACzLaGczW8uI", DIGGLE_CLASSIC_CHANNEL_ID, "디글 클래식 :Diggle Classic"),
        ("nj_pl_cl_s3_zip", "PLvDaoEdHc687TsO63SNDONEkvhuG5mwi3", DIGGLE_CLASSIC_CHANNEL_ID, "디글 클래식 :Diggle Classic"),
        ("nj_pl_cl_s4_e1", "PLvDaoEdHc687_MpxouaqLen3NOiNDmO_s", DIGGLE_CLASSIC_CHANNEL_ID, "디글 클래식 :Diggle Classic"),
        ("nj_pl_cl_s4_e3", "PLvDaoEdHc686PyO3jBofxkQpMdi9970xH", DIGGLE_CLASSIC_CHANNEL_ID, "디글 클래식 :Diggle Classic"),
        ("nj_pl_cl_s4_e4", "PLvDaoEdHc687Fyg5BVhhSysUu0p37PuLK", DIGGLE_CLASSIC_CHANNEL_ID, "디글 클래식 :Diggle Classic"),
        ("nj_pl_cl_s4_e5", "PLvDaoEdHc685xHwdIXAqKgRMxgEaHqIoB", DIGGLE_CLASSIC_CHANNEL_ID, "디글 클래식 :Diggle Classic"),
        ("nj_pl_cl_s4_e6", "PLvDaoEdHc6845GWL3DMWEJqmkyg9MkAch", DIGGLE_CLASSIC_CHANNEL_ID, "디글 클래식 :Diggle Classic"),
        ("nj_pl_cl_s4_e7", "PLvDaoEdHc687ImVtsJyiBzB-UhzEGJvRE", DIGGLE_CLASSIC_CHANNEL_ID, "디글 클래식 :Diggle Classic"),
        ("nj_pl_cl_s4_e8", "PLvDaoEdHc686ykwlEgVLoCLLHr2lgdZhP", DIGGLE_CLASSIC_CHANNEL_ID, "디글 클래식 :Diggle Classic"),
        ("nj_pl_cl_s4_e9", "PLvDaoEdHc687rO551ywMJ2tinFPrP2T4z", DIGGLE_CLASSIC_CHANNEL_ID, "디글 클래식 :Diggle Classic"),
        ("nj_pl_cl_s4_e10", "PLvDaoEdHc6855RAKufLsvqcjHfY5UkZcC", DIGGLE_CLASSIC_CHANNEL_ID, "디글 클래식 :Diggle Classic"),
        ("nj_pl_cl_s4_zip", "PLvDaoEdHc687tTGRrkCs0op7Yu0COae5W", DIGGLE_CLASSIC_CHANNEL_ID, "디글 클래식 :Diggle Classic"),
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
        accent_color="#FB923C",
        logo_path="brand/njttw.png",
        episode_count=len(eps),
        special_count=len(sps),
        playable_count=playable_count,
        full_or_compilation_count=full_or_comp,
        summary_ko="드래곤볼을 찾아 떠난 요괴들의 리얼막장 모험활극! 시즌 1(시안)부터 시즌 8(옛날옛적에)까지 전 시즌 카탈로그입니다.",
        signature_cast=["강호동", "이수근", "은지원", "안재현", "규현", "송민호", "피오", "이승기"],
        default_tier_note_ko="디글·디글 클래식·tvN D·tvN Joy 10분~2시간 공식 요약·합본 및 회차별 분할 재생 연결 (외전 제외)",
        format_labels={
            "travel_game": "드래곤볼 원정·해외 여행",
            "game_quiz": "인물퀴즈·고요 속의 외침",
            "chase_mission": "추격전·어메이징 레이스·마피아",
            "skit_costume": "캐릭터 분장쇼·콩트",
            "music_quiz": "음악·OST 퀴즈",
            "talk_special": "감독판·미방분·프리퀄",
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
            "food_mukbang": "현지 먹방·라면·특산물",
            "director_cut": "감독판·미방분·비하인드",
        },
    )
    return bundle
