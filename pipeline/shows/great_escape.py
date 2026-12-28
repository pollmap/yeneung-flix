from __future__ import annotations

import re
from typing import Any

from pipeline.models import (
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

SHOW_ID = "great_escape"
CAST_ALL = ["강호동", "김종민", "김동현", "신동", "유병재", "피오"]

ERAS_DRAFT = [
    {
        "era_id": "ge-s1",
        "name_ko": "대탈출 시즌 1 (초대형 밀실의 서막)",
        "short_label": "시즌 1 (2018)",
        "start_date": "2018-07-01",
        "end_date": "2018-09-23",
        "episode_count": 13,
        "summary_ko": "사설 도박장부터 좀비 폐병원, 태양여고까지 국내 예능 최초 초대형 세트 방탈출 세계관을 연 첫 시즌입니다.",
        "core_cast": CAST_ALL,
    },
    {
        "era_id": "ge-s2",
        "name_ko": "대탈출 시즌 2 (확장된 세계관과 탈출 실패)",
        "short_label": "시즌 2 (2019)",
        "start_date": "2019-03-17",
        "end_date": "2019-06-09",
        "episode_count": 13,
        "summary_ko": "무간교도소 최초 탈출 실패와 희망연구소·조마테오 정신병원으로 이어지는 DTCU 세계관이 본격 구축된 시즌입니다.",
        "core_cast": CAST_ALL,
    },
    {
        "era_id": "ge-s3",
        "name_ko": "대탈출 시즌 3 (타임머신과 평행세계)",
        "short_label": "시즌 3 (2020)",
        "start_date": "2020-03-01",
        "end_date": "2020-06-14",
        "episode_count": 13,
        "summary_ko": "타임머신 연구실, 좀비 공장, 어둠의 별장, 백 투 더 경성으로 시간여행과 공포 서사를 결합한 시즌입니다.",
        "core_cast": CAST_ALL,
    },
    {
        "era_id": "ge-s4",
        "name_ko": "대탈출 시즌 4 (경성의 독립운동과 제3공업단지)",
        "short_label": "시즌 4 (2021)",
        "start_date": "2021-07-11",
        "end_date": "2021-10-03",
        "episode_count": 13,
        "summary_ko": "백 투 더 경성 파트2부터 크레이지 하우스, 제3공업단지까지 4시즌 서사를 집대성한 대장정입니다.",
        "core_cast": CAST_ALL,
    },
]

# 24 escape arcs (6 arcs per season; Ep 13 recap attached to each season's 6th arc for 52 eps / 24 arcs)
ARCS: list[dict[str, Any]] = [
    # Season 1 (2018)
    {
        "special_id": "ge-sp-s01-01-gambling",
        "season": 1,
        "era_id": "ge-s1",
        "title_ko": "사설 도박장",
        "keywords": ["사설 도박장", "사설도박장", "첫 번째 에피소드"],
        "dates": ["2018-07-01", "2018-07-08"],
        "ep_nums": [1, 2],
        "formats": ["escape_mystery"],
        "themes": ["teamwork_escape", "puzzle_deduction"],
        "mood": ["high_tension", "comfort_laugh"],
        "summary": "예고 없이 안대를 쓰고 들어간 사설 도박장에서 6인의 탈출러가 첫 협동 추리를 펼치는 대탈출의 시작입니다.",
    },
    {
        "special_id": "ge-sp-s01-02-hospital",
        "season": 1,
        "era_id": "ge-s1",
        "title_ko": "폐병원",
        "keywords": ["폐병원", "좀비 폐병원", "살아 있는 시체"],
        "dates": ["2018-07-15", "2018-07-22"],
        "ep_nums": [3, 4],
        "formats": ["escape_horror"],
        "themes": ["zombie_survival", "teamwork_escape"],
        "mood": ["high_tension", "horror_thrill"],
        "summary": "어둠 속 좀비로 가득한 폐병원에서 극한의 공포를 뚫고 열쇠와 단서를 찾아내는 레전드 호러 아크입니다.",
    },
    {
        "special_id": "ge-sp-s01-03-genebank",
        "season": 1,
        "era_id": "ge-s1",
        "title_ko": "유전자 은행",
        "keywords": ["유전자 은행", "유전자은행", "지문", "홍채"],
        "dates": ["2018-07-29", "2018-08-05"],
        "ep_nums": [5, 6],
        "formats": ["escape_mystery"],
        "themes": ["puzzle_deduction", "stealth_infiltration"],
        "mood": ["high_tension"],
        "summary": "최첨단 보안 시스템으로 무장한 유전자 은행을 뚫고 비밀 금고의 진실을 파헤치는 첩보형 탈출편입니다.",
    },
    {
        "special_id": "ge-sp-s01-04-evilprison",
        "season": 1,
        "era_id": "ge-s1",
        "title_ko": "악령 감옥",
        "keywords": ["악령 감옥", "악령감옥", "퇴마", "천해명"],
        "dates": ["2018-08-12", "2018-08-19"],
        "ep_nums": [7, 8],
        "formats": ["escape_horror"],
        "themes": ["occult_dtcu", "teamwork_escape"],
        "mood": ["horror_thrill", "high_tension"],
        "summary": "무속과 악령이 깃든 금기의 공간에서 천해명 세계관의 서막을 여는 오컬트 호러 탈출편입니다.",
    },
    {
        "special_id": "ge-sp-s01-05-bunker",
        "season": 1,
        "era_id": "ge-s1",
        "title_ko": "벙커",
        "keywords": ["벙커", "지하 벙커", "퀴즈 지옥"],
        "dates": ["2018-08-26", "2018-09-02"],
        "ep_nums": [9, 10],
        "formats": ["escape_mystery"],
        "themes": ["puzzle_deduction", "teamwork_escape"],
        "mood": ["high_tension"],
        "summary": "연속 퀴즈와 정밀한 시간 제한 미션이 몰아치는 지하 벙커에서 6인의 집단 지성이 폭발하는 편입니다.",
    },
    {
        "special_id": "ge-sp-s01-06-taeyang",
        "season": 1,
        "era_id": "ge-s1",
        "title_ko": "태양여고",
        "keywords": ["태양여고", "사이비", "여고생"],
        "dates": ["2018-09-09", "2018-09-16", "2018-09-23"],
        "ep_nums": [11, 12, 13],
        "formats": ["escape_horror"],
        "themes": ["occult_dtcu", "teamwork_escape"],
        "mood": ["horror_thrill", "high_tension"],
        "summary": "사이비 교단이 지배하는 태양여고의 비밀을 파헤치고 여고생들을 구출하는 시즌 1 피날레 및 스페셜 총결산입니다.",
    },
    # Season 2 (2019)
    {
        "special_id": "ge-sp-s02-01-mirae",
        "season": 2,
        "era_id": "ge-s2",
        "title_ko": "미래대학교",
        "keywords": ["미래대학교", "미래대", "타임머신"],
        "dates": ["2019-03-17", "2019-03-24"],
        "ep_nums": [1, 2],
        "formats": ["escape_mystery"],
        "themes": ["puzzle_deduction", "teamwork_escape"],
        "mood": ["high_tension", "comfort_laugh"],
        "summary": "실종된 시간여행자를 찾아 미래대학교 캠퍼스 곳곳에 숨겨진 암호를 해독하는 시즌 2 포문 아크입니다.",
    },
    {
        "special_id": "ge-sp-s02-02-buam",
        "season": 2,
        "era_id": "ge-s2",
        "title_ko": "부암동 저택",
        "keywords": ["부암동", "저택", "어둠의 별장", "악령", "감금된 동료"],
        "dates": ["2019-03-31", "2019-04-07"],
        "ep_nums": [3, 4],
        "formats": ["escape_horror"],
        "themes": ["occult_dtcu", "teamwork_escape"],
        "mood": ["horror_thrill", "high_tension"],
        "summary": "암흑 속 저택에서 흩어진 멤버들이 어둠과 공포를 이겨내고 서로를 구출하는 극한 협동 탈출입니다.",
    },
    {
        "special_id": "ge-sp-s02-03-mugan",
        "season": 2,
        "era_id": "ge-s2",
        "title_ko": "무간 교도소",
        "keywords": ["무간 교도소", "무간교도소", "탈출 실패", "유일하게 탈출 실패"],
        "dates": ["2019-04-14", "2019-04-21"],
        "ep_nums": [5, 6],
        "formats": ["escape_mystery"],
        "themes": ["stealth_infiltration", "teamwork_escape"],
        "mood": ["high_tension", "chaotic_absurd"],
        "summary": "대탈출 역사상 최초로 탈출 실패를 기록하며 거대한 충격을 안긴 정교한 교도소 잠입·탈옥극입니다.",
    },
    {
        "special_id": "ge-sp-s02-04-heemang",
        "season": 2,
        "era_id": "ge-s2",
        "title_ko": "희망연구소",
        "keywords": ["희망연구소", "희망 연구소", "좀비"],
        "dates": ["2019-04-28", "2019-05-05"],
        "ep_nums": [7, 8],
        "formats": ["escape_horror"],
        "themes": ["zombie_survival", "teamwork_escape"],
        "mood": ["high_tension", "horror_thrill"],
        "summary": "폐병원과 이어지는 좀비 유니버스의 핵심 연구시설에서 생존자들과 함께 탈출로를 개척하는 편입니다.",
    },
    {
        "special_id": "ge-sp-s02-05-joma",
        "season": 2,
        "era_id": "ge-s2",
        "title_ko": "조마테오 정신병원",
        "keywords": ["조마테오", "정신병원", "무속인"],
        "dates": ["2019-05-12", "2019-05-19"],
        "ep_nums": [9, 10],
        "formats": ["escape_horror"],
        "themes": ["occult_dtcu", "teamwork_escape"],
        "mood": ["horror_thrill", "high_tension"],
        "summary": "천해명의 악령 세계관과 정신병원의 기괴한 서사가 맞물리며 역대급 공포를 선사한 편입니다.",
    },
    {
        "special_id": "ge-sp-s02-06-murder",
        "season": 2,
        "era_id": "ge-s2",
        "title_ko": "살인 감옥",
        "keywords": ["살인 감옥", "살인감옥", "전기톱", "문제적 남자", "뇌섹남"],
        "dates": ["2019-05-26", "2019-06-02", "2019-06-09"],
        "ep_nums": [11, 12, 13],
        "formats": ["escape_mystery"],
        "themes": ["puzzle_deduction", "teamwork_escape"],
        "mood": ["high_tension"],
        "summary": "《문제적 남자》 뇌섹남 3인방과의 공조로 살인마가 도사리는 감옥을 돌파한 시즌 2 피날레 및 스페셜입니다.",
    },
    # Season 3 (2020)
    {
        "special_id": "ge-sp-s03-01-timemachine",
        "season": 3,
        "era_id": "ge-s3",
        "title_ko": "타임머신 연구실",
        "keywords": ["타임머신 연구실", "타임머신", "김태임"],
        "dates": ["2020-03-01", "2020-03-08"],
        "ep_nums": [1, 2],
        "formats": ["escape_mystery"],
        "themes": ["time_travel_dtcu", "puzzle_deduction"],
        "mood": ["high_tension"],
        "summary": "김태임 박사가 개발한 타임머신을 타고 시공간을 넘나드는 시즌 3의 장대한 오프닝 아크입니다.",
    },
    {
        "special_id": "ge-sp-s03-02-zombiefactory",
        "season": 3,
        "era_id": "ge-s3",
        "title_ko": "좀비 공장",
        "keywords": ["좀비 공장", "좀비공장", "좀비와의 전쟁", "좀비 유니버스"],
        "dates": ["2020-03-15", "2020-03-22"],
        "ep_nums": [3, 4],
        "formats": ["escape_horror"],
        "themes": ["zombie_survival", "teamwork_escape"],
        "mood": ["high_tension", "horror_thrill"],
        "summary": "좀비가 대량 생산되는 공장의 심장부로 잠입해 타이밍과 협동으로 생환하는 블록버스터 탈출편입니다.",
    },
    {
        "special_id": "ge-sp-s03-03-darkvilla",
        "season": 3,
        "era_id": "ge-s3",
        "title_ko": "어둠의 별장",
        "keywords": ["어둠의 별장", "영혼들의 원한", "음산한 분위기"],
        "dates": ["2020-03-29", "2020-04-05"],
        "ep_nums": [5, 6],
        "formats": ["escape_horror"],
        "themes": ["occult_dtcu", "teamwork_escape"],
        "mood": ["horror_thrill", "high_tension"],
        "summary": "완전 암흑 속 별장에서 영혼들의 원한을 풀며 공포를 극복해야 하는 시즌 3의 고난도 호러 아크입니다.",
    },
    {
        "special_id": "ge-sp-s03-04-achaland",
        "season": 3,
        "era_id": "ge-s3",
        "title_ko": "아차랜드",
        "keywords": ["아차랜드", "놀이공원", "실종"],
        "dates": ["2020-05-03", "2020-05-10"],
        "ep_nums": [7, 8],
        "formats": ["escape_mystery"],
        "themes": ["puzzle_deduction", "stealth_infiltration"],
        "mood": ["high_tension", "horror_thrill"],
        "summary": "폐쇄된 놀이공원 아차랜드에서 연쇄 실종의 배후와 기괴한 어트랙션의 비밀을 밝혀내는 편입니다.",
    },
    {
        "special_id": "ge-sp-s03-05-breadfactory",
        "season": 3,
        "era_id": "ge-s3",
        "title_ko": "빵 공장",
        "keywords": ["빵 공장", "빵공장", "레인보우 홀덤"],
        "dates": ["2020-05-17", "2020-05-24"],
        "ep_nums": [9, 10],
        "formats": ["escape_mystery"],
        "themes": ["puzzle_deduction", "teamwork_escape"],
        "mood": ["high_tension", "comfort_laugh"],
        "summary": "평범한 빵 공장 지하에 숨겨진 불법 게임장과 레인보우 홀덤의 트릭을 역전하는 두뇌 게임 탈출입니다.",
    },
    {
        "special_id": "ge-sp-s03-06-kyungsung1",
        "season": 3,
        "era_id": "ge-s3",
        "title_ko": "백 투 더 경성",
        "keywords": ["백 투 더 경성", "경성", "독립 운동", "독립운동"],
        "dates": ["2020-05-31", "2020-06-07", "2020-06-14"],
        "ep_nums": [11, 12, 13],
        "formats": ["escape_adventure"],
        "themes": ["time_travel_dtcu", "teamwork_escape"],
        "mood": ["touching_warm", "high_tension"],
        "summary": "타임머신을 타고 일제강점기 경성으로 이동해 독립운동 비밀 거점을 사수하는 시즌 3 대서사 피날레입니다.",
    },
    # Season 4 (2021)
    {
        "special_id": "ge-sp-s04-01-kyungsung2",
        "season": 4,
        "era_id": "ge-s4",
        "title_ko": "백 투 더 경성 파트2",
        "keywords": ["백 투 더 경성", "경성 파트2"],
        "dates": ["2021-07-11", "2021-07-18"],
        "ep_nums": [1, 2],
        "formats": ["escape_adventure"],
        "themes": ["time_travel_dtcu", "teamwork_escape"],
        "mood": ["touching_warm", "high_tension"],
        "summary": "시즌 3 마지막 장면에서 직결되어 경성의 독립운동을 완수하고 현대로 복귀하는 시즌 4 오프닝입니다.",
    },
    {
        "special_id": "ge-sp-s04-02-luckyland",
        "season": 4,
        "era_id": "ge-s4",
        "title_ko": "럭키랜드",
        "keywords": ["럭키랜드", "도박", "카지노"],
        "dates": ["2021-07-25", "2021-08-01"],
        "ep_nums": [3, 4],
        "formats": ["escape_mystery"],
        "themes": ["puzzle_deduction", "stealth_infiltration"],
        "mood": ["high_tension"],
        "summary": "초호화 밀실 공간 럭키랜드에서 겹겹이 쌓인 자물쇠와 심리전을 돌파하는 클래식 방탈출편입니다.",
    },
    {
        "special_id": "ge-sp-s04-03-crazyhouse",
        "season": 4,
        "era_id": "ge-s4",
        "title_ko": "크레이지 하우스",
        "keywords": ["크레이지 하우스", "크레이지하우스", "양지원"],
        "dates": ["2021-08-08", "2021-08-15"],
        "ep_nums": [5, 6],
        "formats": ["escape_horror"],
        "themes": ["puzzle_deduction", "teamwork_escape"],
        "mood": ["high_tension", "horror_thrill"],
        "summary": "기괴한 저택 크레이지 하우스에서 예측 불가한 공간 변형과 트릭을 파훼하는 고난도 탈출편입니다.",
    },
    {
        "special_id": "ge-sp-s04-04-jeoksong",
        "season": 4,
        "era_id": "ge-s4",
        "title_ko": "적송 교도소",
        "keywords": ["적송 교도소", "적송교도소", "좀비가 가득한 교도소"],
        "dates": ["2021-08-22", "2021-08-29"],
        "ep_nums": [7, 8],
        "formats": ["escape_horror"],
        "themes": ["zombie_survival", "teamwork_escape"],
        "mood": ["high_tension", "horror_thrill"],
        "summary": "좀비 사태로 봉쇄된 적송 교도소에서 죄수들과 대치하며 탈출 경로를 뚫는 긴장감 최고조의 아크입니다.",
    },
    {
        "special_id": "ge-sp-s04-05-sky",
        "season": 4,
        "era_id": "ge-s4",
        "title_ko": "하늘에 쉼터",
        "keywords": ["하늘에 쉼터", "청소년 쉼터", "쉼터 원장", "사이비 종교"],
        "dates": ["2021-09-05", "2021-09-12"],
        "ep_nums": [9, 10],
        "formats": ["escape_horror"],
        "themes": ["occult_dtcu", "teamwork_escape"],
        "mood": ["horror_thrill", "high_tension"],
        "summary": "태양여고와 연결되는 사이비 집단 '하늘에 쉼터'의 추악한 실체를 폭로하고 생존자들을 구출하는 편입니다.",
    },
    {
        "special_id": "ge-sp-s04-06-3rd",
        "season": 4,
        "era_id": "ge-s4",
        "title_ko": "제3공업단지",
        "keywords": ["제3공업단지", "공업단지", "마지막", "복습"],
        "dates": ["2021-09-19", "2021-09-26", "2021-10-03"],
        "ep_nums": [11, 12, 13],
        "formats": ["escape_adventure"],
        "themes": ["time_travel_dtcu", "teamwork_escape"],
        "mood": ["high_tension", "touching_warm"],
        "summary": "거대 악의 조직과 맞서는 제3공업단지 최후의 탈출과 4개 시즌을 갈무리하는 스페셜 에피소드입니다.",
    },
]

SEASON_YEARS = {1: 2018, 2: 2019, 3: 2020, 4: 2021}
SEASON_LABELS = {1: "시즌 1", 2: "시즌 2", 3: "시즌 3", 4: "시즌 4"}


def _episode_ontology_and_cross_formats(
    arc: dict[str, Any],
    ep_num: int,
) -> tuple[list[str], list[str], list[str]]:
    formats = list(arc["formats"])
    themes = list(arc["themes"])
    cross = [CrossFormatId.CHASE_MYSTERY.value]

    sp_id = arc["special_id"]
    if ep_num == 13:
        if "special_recap" not in formats:
            formats.append("special_recap")
        if "season_recap" not in themes:
            themes.append("season_recap")
        cross.append(CrossFormatId.TALK_SPECIAL.value)
        return formats, themes, cross

    if sp_id in {
        "ge-sp-s01-06-taeyang",
        "ge-sp-s02-04-heemang",
        "ge-sp-s03-01-timemachine",
        "ge-sp-s03-06-kyungsung1",
        "ge-sp-s04-01-kyungsung2",
        "ge-sp-s04-05-sky",
        "ge-sp-s04-06-3rd",
    }:
        cross.append(CrossFormatId.LONG_CHALLENGE.value)

    if sp_id in {
        "ge-sp-s01-05-bunker",
        "ge-sp-s02-06-murder",
        "ge-sp-s03-05-breadfactory",
    }:
        if "game_quiz" not in themes:
            themes.append("game_quiz")
        cross.append(CrossFormatId.GAME_QUIZ.value)

    if sp_id in {
        "ge-sp-s01-01-gambling",
        "ge-sp-s01-06-taeyang",
        "ge-sp-s02-03-mugan",
        "ge-sp-s03-06-kyungsung1",
        "ge-sp-s04-01-kyungsung2",
    }:
        if "roleplay_infiltration" not in themes:
            themes.append("roleplay_infiltration")
        cross.append(CrossFormatId.SKIT_OFFICE.value)

    return formats, themes, cross


def _build_draft_catalog() -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    episodes_draft: list[dict[str, Any]] = []
    specials_draft: list[dict[str, Any]] = []
    global_no = 0

    for arc in ARCS:
        season = arc["season"]
        ep_ids: list[str] = []
        sp_cross_freq: dict[str, int] = {}
        for idx_in_arc, (ep_num, air_date) in enumerate(zip(arc["ep_nums"], arc["dates"])):
            global_no += 1
            ep_id = f"ge-s{season:02d}-e{ep_num:02d}"
            ep_ids.append(ep_id)
            part_label = "스페셜" if ep_num == 13 else f"{idx_in_arc + 1}부"
            title_ko = f"{arc['title_ko']} ({part_label})"
            ep_formats, ep_themes, ep_cross = _episode_ontology_and_cross_formats(arc, ep_num)
            for cf in ep_cross:
                sp_cross_freq[cf] = sp_cross_freq.get(cf, 0) + 1
            episodes_draft.append(
                {
                    "episode_id": ep_id,
                    "global_number": global_no,
                    "era_id": arc["era_id"],
                    "season_number": season,
                    "season_label": SEASON_LABELS[season],
                    "episode_number": ep_num,
                    "air_date": air_date,
                    "title_ko": title_ko,
                    "title_en": f"The Great Escape S{season} Ep.{ep_num}",
                    "ko_source": "curated_ko",
                    "special_id": arc["special_id"],
                    "synopsis_ko": f"《대탈출》 시즌 {season} {ep_num}화. {arc['summary']}",
                    "filming_locations": [arc["title_ko"]],
                    "cast_members": list(CAST_ALL),
                    "guests": ["김일중", "신아영"] if season == 2 and ep_num in (11, 12) else [],
                    "runtime_min_est": 75,
                    "ontology": {
                        "format": ep_formats,
                        "themes": ep_themes,
                        "members_focus": ["group_all"],
                        "mood": arc["mood"],
                        "viewing_context": (
                            ["highlight_clip"]
                            if ep_num == 13
                            else (["binge_arc", "first_timer_pick"] if season in (1, 3) else ["binge_arc"])
                        ),
                        "intensity": "medium_engage" if ep_num == 13 else "high_focus",
                    },
                    "cross_formats": ep_cross,
                    "relations": {
                        "prev_episode_id": None,
                        "next_episode_id": None,
                        "sequel_ids": [],
                        "related_special_ids": [],
                    },
                    "sub_themes": ep_themes,
                    "signature_moment_ko": f"{arc['title_ko']} 단서 해독 및 전원 탈출 작전",
                    "_arc_keywords": arc["keywords"],
                    "_arc_title": arc["title_ko"],
                    "special_playlist_id": (
                        "PLvDaoEdHc685sE6yHXAD7jXn2e0bWVQ6E"
                        if arc["special_id"] == "ge-sp-s02-01-mirae"
                        else None
                    ),
                }
            )

        sp_cross = [
            k
            for k, _ in sorted(
                sp_cross_freq.items(),
                key=lambda item: (0 if item[0] == CrossFormatId.CHASE_MYSTERY.value else 1, -item[1]),
            )
        ]
        specials_draft.append(
            {
                "special_id": arc["special_id"],
                "title_ko": f"{arc['title_ko']} (시즌 {season})",
                "summary_ko": arc["summary"],
                "era_id": arc["era_id"],
                "episode_ids": ep_ids,
                "start_date": arc["dates"][0],
                "end_date": arc["dates"][-1],
                "ontology": {
                    "format": arc["formats"],
                    "themes": arc["themes"],
                    "members_focus": ["group_all"],
                    "mood": arc["mood"],
                    "viewing_context": ["binge_arc"],
                    "intensity": "high_focus",
                },
                "cross_formats": sp_cross,
                "playlist_id": (
                    "PLvDaoEdHc685sE6yHXAD7jXn2e0bWVQ6E"
                    if arc["special_id"] == "ge-sp-s02-01-mirae"
                    else None
                ),
                "special_type": "multi_arc",
                "entry_episode_id": ep_ids[0],
            }
        )

    for idx, ep in enumerate(episodes_draft):
        ep["relations"]["prev_episode_id"] = episodes_draft[idx - 1]["episode_id"] if idx > 0 else None
        ep["relations"]["next_episode_id"] = (
            episodes_draft[idx + 1]["episode_id"] if idx + 1 < len(episodes_draft) else None
        )

    return episodes_draft, specials_draft


def _extract_season_hint(title: str) -> int | None:
    if re.search(r"대탈출\s*4|GreatEscape4|시즌\s*4", title, re.I):
        return 4
    if re.search(r"대탈출\s*3|GreatEscape3|시즌\s*3", title, re.I):
        return 3
    if re.search(r"대탈출\s*2|GreatEscape2|시즌\s*2", title, re.I):
        return 2
    if re.search(r"\[#?대탈출\]|대탈출\s*1|GreatEscape1", title, re.I):
        return 1
    return None


def _match_great_escape_videos(
    episodes_draft: list[dict[str, Any]],
    candidates: list[dict[str, Any]],
) -> dict[str, list[dict[str, Any]]]:
    """
    Match Diggle / Diggle Classic 100-150m full-story compilations & tvN Joy summaries
    to the 52 episodes / 24 arcs while respecting season boundaries (e.g. 어둠의 별장 S2 vs S3).
    """
    # Filter candidates to Great Escape only
    ge_candidates = [
        c
        for c in candidates
        if re.search(r"대탈출|Great\s*Escape|탈출러|DTCU|무간교도소|폐병원|태양여고|조마테오|아차랜드|제3공업단지|크레이지\s*하우스|럭키랜드|적송", c["title"], re.I)
    ]

    matched_by_ep: dict[str, list[dict[str, Any]]] = {}

    for arc in ARCS:
        season = arc["season"]
        keywords = arc["keywords"]
        ep_ids = [f"ge-s{season:02d}-e{n:02d}" for n in arc["ep_nums"]]

        scored: list[tuple[float, dict[str, Any]]] = []
        for cand in ge_candidates:
            title = cand["title"]
            dur = cand["duration_sec"]
            if dur < 600:
                continue

            kw_hits = sum(1 for kw in keywords if kw.lower() in title.lower())
            if kw_hits == 0:
                continue

            s_hint = _extract_season_hint(title)
            if s_hint is not None and s_hint != season:
                # Special case: 백 투 더 경성 spans S3 finale & S4 premiere
                if not ("경성" in arc["title_ko"] and season in (3, 4) and s_hint in (3, 4)):
                    continue

            # Disambiguate S1 vs S3 어둠의 별장 / 부암동 저택
            if arc["special_id"] == "ge-sp-s02-02-buam" and s_hint == 3:
                continue
            if arc["special_id"] == "ge-sp-s03-03-darkvilla" and s_hint in (1, 2):
                continue
            # Prevent S4 Kyungsung Part 2 from matching unrelated S4 arcs (e.g., 태양여고+하늘에쉼터)
            if arc["special_id"] == "ge-sp-s04-01-kyungsung2":
                if re.search(r"태양\s*여고|하늘에\s*쉼터|학교와\s*쉼터|럭키랜드|크레이지\s*하우스|적송\s*교도소|제3공업단지", title, re.I):
                    continue
                if s_hint is not None and s_hint != 4:
                    continue

            score = kw_hits * 10.0
            if s_hint == season:
                score += 12.0
            if cand["channel_id"] in (DIGGLE_CHANNEL_ID, DIGGLE_CLASSIC_CHANNEL_ID):
                score += 8.0
            if dur >= 4500:  # 75m+ full story compilation!
                score += 20.0
            elif dur >= 2400:
                score += 12.0
            if "먹방" in title or "하이라이트 모음" in title:
                score -= 6.0

            scored.append((score, cand))

        scored.sort(key=lambda x: (-x[0], -x[1]["duration_sec"]))
        if scored:
            # Take top compilation
            best_score, best = scored[0]
            tier = classify_candidate_tier(best["duration_sec"])
            part_dict = {
                "video_id": best["video_id"] if "video_id" in best else best["id"],
                "title": best["title"],
                "channel_id": best["channel_id"],
                "channel_name": best["channel_name"],
                "duration_sec": best["duration_sec"],
                "tier": tier.value,
                "match_confidence": min(0.99, round(0.78 + min(best_score, 30.0) / 150.0, 2)),
                "match_reason": f"official_{best['channel_name']}_arc_match:{arc['title_ko']}",
            }
            for ep_id in ep_ids:
                matched_by_ep[ep_id] = [dict(part_dict)]
            continue

        # Multi-part segmented_only fallback for arcs lacking a >=600s compilation
        # (e.g., ge-s02-e01/02 미래대학교 via 티비냥 playlist, ge-s04-e01/02 백 투 더 경성 파트2 via tvN Joy clips)
        date_by_ep = dict(zip(arc["ep_nums"], arc["dates"]))
        for ep_num in arc["ep_nums"]:
            ep_id = f"ge-s{season:02d}-e{ep_num:02d}"
            yymmdd = date_by_ep[ep_num].replace("-", "")[2:]
            seg_cands: list[dict[str, Any]] = []
            for cand in ge_candidates:
                t = cand["title"]
                dur = cand["duration_sec"]
                if dur < 120 or dur >= 600:
                    continue
                if re.search(r"내친나똑|예고|티저|하이라이트\s*모음", t, re.I):
                    continue
                s_hint = _extract_season_hint(t)
                if s_hint is not None and s_hint != season:
                    continue
                # Must match this exact broadcast date YYMMDD or exact arc+EP number
                has_date = bool(re.search(rf"(?<!\d){yymmdd}(?!\d)", t))
                m_ep = re.search(r"EP\.?\s*(\d{1,2})\b", t, re.I)
                has_ep = bool(m_ep and int(m_ep.group(1)) == ep_num and any(kw.lower() in t.lower() for kw in keywords))
                if arc["special_id"] == "ge-sp-s02-01-mirae":
                    if not (has_date and ("미래대" in t or "첫 방송" in t)):
                        continue
                elif arc["special_id"] == "ge-sp-s04-01-kyungsung2":
                    if not (has_date or has_ep):
                        continue
                    if re.search(r"태양\s*여고|하늘에\s*쉼터|럭키랜드|크레이지\s*하우스|적송\s*교도소|제3공업단지", t, re.I):
                        continue
                elif not (has_date and any(kw.lower() in t.lower() for kw in keywords)):
                    continue
                seg_cands.append(cand)

            # Sort chronologically by playlist_index or clip #NN or title
            seg_cands.sort(
                key=lambda c: (
                    c.get("_playlist_index") or 9999,
                    c["title"],
                )
            )
            if len(seg_cands) >= 2 and sum(c["duration_sec"] for c in seg_cands) >= 1800:
                matched_by_ep[ep_id] = [
                    {
                        "video_id": c["id"],
                        "title": c["title"],
                        "channel_id": c["channel_id"],
                        "channel_name": c["channel_name"],
                        "duration_sec": c["duration_sec"],
                        "tier": CanonicalTier.ORIGINAL_SEGMENTED_PLAYLIST.value,
                        "match_confidence": 0.90,
                        "match_reason": f"official_segmented_arc_ep:{arc['title_ko']}_{yymmdd}",
                    }
                    for c in seg_cands
                ]

    return matched_by_ep


def build_great_escape(
    *,
    skip_crawl: bool = False,
    probe_thumbnails_live: bool = True,
) -> dict[str, Any]:
    episodes_draft, specials_draft = _build_draft_catalog()

    channel_searches = [
        ("ge_diggle_main", DIGGLE_CHANNEL_ID, "디글 :Diggle", "대탈출", 120),
        ("ge_diggle_s2", DIGGLE_CHANNEL_ID, "디글 :Diggle", "대탈출2", 80),
        ("ge_diggle_s3", DIGGLE_CHANNEL_ID, "디글 :Diggle", "대탈출3", 80),
        ("ge_diggle_s4", DIGGLE_CHANNEL_ID, "디글 :Diggle", "대탈출4", 80),
        ("ge_diggle_cl_main", DIGGLE_CLASSIC_CHANNEL_ID, "디글 클래식 :Diggle Classic", "대탈출", 120),
        ("ge_diggle_cl_s2", DIGGLE_CLASSIC_CHANNEL_ID, "디글 클래식 :Diggle Classic", "대탈출2", 60),
        ("ge_diggle_cl_s3", DIGGLE_CLASSIC_CHANNEL_ID, "디글 클래식 :Diggle Classic", "대탈출3", 60),
        ("ge_diggle_cl_s4", DIGGLE_CLASSIC_CHANNEL_ID, "디글 클래식 :Diggle Classic", "대탈출4", 60),
        ("ge_tvnjoy_main", TVN_JOY_CHANNEL_ID, "tvN Joy", "대탈출", 120),
        ("ge_tvnd_main", TVN_D_ENT_CHANNEL_ID, "tvN D ENT", "대탈출", 100),
    ]
    # Add targeted arc searches on Diggle for any specific arcs
    for idx, arc in enumerate(ARCS):
        channel_searches.append(
            (f"ge_arc_diggle_{idx:02d}", DIGGLE_CHANNEL_ID, "디글 :Diggle", f"대탈출 {arc['title_ko']}", 20)
        )
        channel_searches.append(
            (f"ge_arc_tvnjoy_{idx:02d}", TVN_JOY_CHANNEL_ID, "tvN Joy", f"대탈출 {arc['title_ko']}", 20)
        )
    channel_searches.append(
        ("ge_diggle_mirae", DIGGLE_CHANNEL_ID, "디글 :Diggle", "미래대학교", 20)
    )
    playlists = [
        ("ge_pl_diggle_cl_mirae", "PLvDaoEdHc685sE6yHXAD7jXn2e0bWVQ6E", DIGGLE_CLASSIC_CHANNEL_ID, "디글 클래식 :Diggle Classic"),
        ("ge_pl_joy_s4", "PLgbB1gJhmG7ADWexzZ3sTWtvxsBLFDbGs", TVN_JOY_CHANNEL_ID, "tvN Joy"),
        ("ge_pl_diggle_s4", "PLm24nddeR_-I9NtQlWRTNJlfOyD9Zw6PE", DIGGLE_CHANNEL_ID, "디글 :Diggle"),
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
        skip_crawl=skip_crawl,
    )
    matched_by_ep = _match_great_escape_videos(episodes_draft, valid_candidates)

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

    show_meta = ShowMeta(
        show_id=SHOW_ID,
        title_ko="대탈출",
        short_title="대탈출",
        network="tvN",
        years_label="2018–2021",
        accent_color="#F5C518",
        logo_path="brand/great_escape.png",
        episode_count=len(eps),
        special_count=len(sps),
        playable_count=playable_count,
        full_or_compilation_count=full_or_comp,
        summary_ko="초대형 세트와 치밀한 세계관(DTCU)으로 한국형 어드벤처 방탈출 예능을 개척한 시즌 1~4 52화·24아크입니다.",
        signature_cast=CAST_ALL,
        default_tier_note_ko="디글·디글 클래식 100~150분 풀스토리 합본 및 tvN 공식 회차별 분할 재생 연결",
        format_labels={
            "escape_mystery": "밀실 추리·두뇌 탈출",
            "escape_horror": "공포·좀비·오컬트 탈출",
            "escape_adventure": "시공간·대형 서사 탈출",
            "special_recap": "시즌 총결산·스페셜",
        },
        mood_labels={
            "high_tension": "도파민·긴장감",
            "horror_thrill": "공포·서스펜스",
            "comfort_laugh": "유쾌한 팀케미",
            "chaotic_absurd": "대환장·멘붕",
            "touching_warm": "감동·서사 몰입",
        },
        theme_labels={
            "teamwork_escape": "협동·전원 탈출",
            "puzzle_deduction": "암호 해독·추리",
            "zombie_survival": "좀비 유니버스",
            "occult_dtcu": "천해명·오컬트 세계관",
            "stealth_infiltration": "잠입·첩보 미션",
            "time_travel_dtcu": "타임머신·경성 서사",
            "game_quiz": "퀴즈 지옥·두뇌 게임",
            "roleplay_infiltration": "시대극·잠입 역할 몰입",
            "season_recap": "비하인드·총결산",
        },
    )
    bundle["show_meta"] = show_meta
    return bundle
