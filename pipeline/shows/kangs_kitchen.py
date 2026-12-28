from __future__ import annotations

import re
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

SHOW_ID = "kangs_kitchen"

CAST_S1 = ["강호동", "이수근", "은지원", "안재현", "송민호"]
CAST_S2 = ["강호동", "이수근", "은지원", "안재현", "송민호", "피오"]
CAST_S3 = ["강호동", "이수근", "은지원", "안재현", "규현", "송민호", "피오"]
CAST_SIGNATURE = ["강호동", "이수근", "은지원", "안재현", "규현", "송민호", "피오"]

NON_KK_EXCLUDE_RE = re.compile(
    r"나홀로\s*이식당|Lee'?s\s*Kitchen|아이스랜드|아이슬란드\s*간\s*세끼|Iceland\s*in\s*Three\s*Meals|"
    r"케냐\s*간\s*세끼|Three\s*Idiots\s*in\s*Kenya|삼시세끼|ThreeMealsADay|라끼남|Rakkinam|"
    r"마포멋쟁이|MINO's\s*Pilot|Food,\s*Vibe|출장|나불나불|"
    r"\[#?신서유기[5678]?\]|NewJourneyToTheWest|New\s*Journey\s*to\s*the\s*West",
    re.I,
)

ERAS_DRAFT = [
    {
        "era_id": "kk-s1",
        "name_ko": "시즌 1 · 제주 월령리 강식당 (2017–2018)",
        "short_label": "시즌 1 제주 (2017)",
        "start_date": "2017-12-05",
        "end_date": "2018-01-09",
        "episode_count": 6,
        "summary_ko": "신서유기4 공약에서 탄생한 직계 외전! 제주 월령리에서 강호동까스를 앞세워 5인이 좌충우돌 영업에 도전한 시즌 1입니다.",
        "core_cast": CAST_S1,
    },
    {
        "era_id": "kk-s2",
        "name_ko": "시즌 2 · 경주 화랑교육원 강볶이 (2019)",
        "short_label": "시즌 2 강볶이 (2019)",
        "start_date": "2019-05-31",
        "end_date": "2019-07-05",
        "episode_count": 6,
        "summary_ko": "피오 합류와 함께 경주에서 가락국수·짜장 떡볶이·김치밥이 피오씁니다·팥빙수로 대성황을 이룬 시즌 2입니다.",
        "core_cast": CAST_S2,
    },
    {
        "era_id": "kk-s3",
        "name_ko": "시즌 3 · 경주 강핏자 & 규현 합류 (2019)",
        "short_label": "시즌 3 강핏자 (2019)",
        "start_date": "2019-07-05",
        "end_date": "2019-08-02",
        "episode_count": 5,
        "summary_ko": "소집해제 직후 합류한 '조삐에로' 규현의 60cm 화덕피자와 함께 간판을 강핏자로 바꾼 시즌 3입니다.",
        "core_cast": CAST_S3,
    },
]

# 17 authentic episodes: S1 (6), S2 (6), S3 (5)
EPISODES_SPEC: list[tuple[int, int, str, str, str, str, list[str], list[str], list[str]]] = [
    # Season 1 (제주 월령리, 6화)
    (1, 1, "2017-12-05", "제주 월령리 강식당 개업과 대왕 강호동까스 첫 도전", "제주 월령리", "신서유기4 송가락 공약으로 시작된 강식당! 400g 대왕 돈까스와 5인의 첫 영업 준비기입니다.", ["백종원", "첫", "개업", "돈까스", "1 day of business", "falling apart"], ["백종원"], ["skit_office"]),
    (1, 2, "2017-12-12", "손님 폭주와 백종원 사부님의 비법 전수·주방 대혼란", "제주 월령리", "밀려드는 주문 속에 멘탈이 흔들리는 강사장과 주방을 구원하는 백종원의 특급 솔루션입니다.", ["백종원", "혼꾸녕", "해피 키친", "돈까스"], ["백종원"], ["skit_office", "game_quiz"]),
    (1, 3, "2017-12-19", "신메뉴 라면·삼겹살 김밥과 나영석 PD 일일 알바 긴급 투입", "제주 월령리", "송민호의 서울 스케줄 공백을 채우기 위해 나영석 PD가 노예(?) 설거지 알바로 투입됩니다.", ["은지원 화남", "이수근", "나영석", "만능캐"], ["나영석 PD"], ["skit_office", "game_quiz"]),
    (1, 4, "2017-12-26", "단체 손님 쇄도와 제주 탕수육·이수근 N잡러 대활약", "제주 월령리", "홀 서빙과 주방 보조, 설거지를 동시에 소화하는 이수근과 화기애애한 제주 영업 4일차입니다.", ["이수근", "만능캐", "은지원", "강식당"], [], ["skit_office"]),
    (1, 5, "2018-01-02", "마지막 영업의 감동과 총 매출 정산", "제주 월령리", "영업 마지막 날까지 땀 흘린 멤버들이 첫 시즌의 수익과 회식을 나누는 피날레입니다.", ["강식당", "백종원", "이수근", "정산"], [], ["talk_special", "game_quiz"]),
    (1, 6, "2018-01-09", "감독판 — 꽃청춘 위너 & 강식당 미방분 총집합", "제주·서울", "본방에 담지 못한 주방 비하인드와 송민호·강식당 멤버들의 미공개 에피소드입니다.", ["감독판", "미방분", "비하인드", "강식당"], [], ["talk_special", "game_quiz"]),

    # Season 2 (경주 강볶이, 6화)
    (2, 1, "2019-05-31", "경주 강볶이 개업! 강호동 가락국수와 김치밥이 피오씁니다", "경주 화랑교육원", "분식으로 종목을 바꾼 강볶이 개업! 백종원의 점검과 안재현 짜장 떡볶이·피오 김치밥이 첫선을 보입니다.", ["분식", "190531", "영업 1일차", "시작합니다", "짜장 떡볶이"], ["백종원"], ["skit_office", "game_quiz"]),
    (2, 2, "2019-06-07", "강호동의 눈물 코피와 백종원 사부님의 가락국수 긴급 점검", "경주 화랑교육원", "연이은 주문 실수에 코피까지 흘린 강호동과 백종원 선생님의 제육·국수 특훈입니다.", ["코피", "nosebleed", "제육 어묵", "본사 점검", "강호동 전담반"], ["백종원"], ["skit_office"]),
    (2, 3, "2019-06-14", "니가 비비바락 국수 개시와 백종원 신메뉴 전수", "경주 화랑교육원", "비 오는 날 냉국수 개시 난관과 새 메뉴 니가 비비바락 국수·계란 튀김이 폭발적 반응을 얻습니다.", ["니가비비", "니가 비비", "냉국수", "190614", "계란 튀김"], ["백종원"], ["skit_office", "game_quiz"]),
    (2, 4, "2019-06-21", "영업 3일차 강식당 없는 이수근과 나노 알바생 출격", "경주 화랑교육원", "이수근 부재의 공포와 메인 PD 나영석이 '나노' 알바생으로 끌려 들어온 대혼란의 주방입니다.", ["나노", "without Lee Soo-geun", "파스타", "쓰담쓰담", "회식"], [], ["skit_office", "game_quiz"]),
    (2, 5, "2019-06-28", "아이스 꽃동심·드랍 더 비트 사건의 진범 추적", "경주 화랑교육원", "하수구를 막히게 한 비트 껍질 사건의 범인을 찾는 주방 추리극과 꼬마 손님들의 먹방입니다.", ["드랍 더 비트", "비트사건", "아이스 꽃동심", "꽃동심"], [], ["chase_mystery", "skit_office", "game_quiz"]),
    (2, 6, "2019-07-05", "강볶이 마지막 영업과 뜻밖의 밤샘 리모델링 대소동", "경주 화랑교육원", "사장님 강호동 몰래 밤새 간판을 강볶이에서 강핏자로 바꾼 제작진의 서프라이즈입니다.", ["리모델링", "강핏자로 바뀐", "전 메뉴", "강식당2"], [], ["talk_special", "skit_office"]),

    # Season 3 (경주 강핏자, 5화)
    (3, 1, "2019-07-05", "조삐에로 규현 전격 합류! 하루아침에 바뀐 간판 '강핏자'", "경주 화랑교육원", "소집해제 당일 경주로 소환된 규현이 화덕피자 셰프로 데뷔하며 강식당 3가 개막합니다.", ["조삐에로", "무한 피자", "first", "리모델링", "반죽 타임"], [], ["skit_office", "game_quiz"]),
    (3, 2, "2019-07-12", "화덕피자 조셰프의 무한 반죽 지옥과 강불고기 파스타", "경주 화랑교육원", "강호동의 파스타와 규현의 초대형 60cm 피자 반죽, 제작진 먹방 사육이 시작됩니다.", ["호동이형 피자", "empty oven", "반죽", "로제 파스타", "알바 브이로그"], [], ["skit_office"]),
    (3, 3, "2019-07-19", "강호동 20년 팬 어머님과의 눈물 만남과 주방 토크", "경주 화랑교육원", "20년 동안 강호동 만나기가 버킷리스트였던 손님과의 감동적인 만남이 주방을 눈물바다로 만듭니다.", ["20년", "버킷리스트", "오열", "특별한 손님"], [], ["talk_special", "skit_office"]),
    (3, 4, "2019-07-26", "제작진 몸무게 확대범 검거(?)와 마지막 영업의 브레이크 타임", "경주 화랑교육원", "남은 음식 처리반 제작진과 지친 직원들의 길바닥 취침·브레이크 타임 폭소 에피소드입니다.", ["확대범", "길바닥 취침", "마지막 영업", "예민함 MAX"], [], ["skit_office", "game_quiz"]),
    (3, 5, "2019-08-02", "강식당 3 피날레 — 최종 정산과 아이슬란드 간 세끼 공약 탄생", "경주·서울", "강식당 최종 수익 정산과 함께 멤버들의 말실수로 '아이슬란드 간 세끼' 외전이 탄생합니다.", ["정산", "아이슬란드 간 세끼", "까불지 말자", "final episode"], [], ["talk_special", "game_quiz"]),
]

SEASON_CAST_MAP = {1: CAST_S1, 2: CAST_S2, 3: CAST_S3}
SEASON_LABEL_MAP = {1: "시즌 1 (제주)", 2: "시즌 2 (경주 강볶이)", 3: "시즌 3 (경주 강핏자)"}
ERA_ID_MAP = {1: "kk-s1", 2: "kk-s2", 3: "kk-s3"}
SP_INFO = {
    1: ("kk-sp-s01", "강식당 시즌 1 · 제주 월령리 강호동까스 (6부작)", "신서유기4 송가락 공약에서 탄생한 제주 월령리 강식당 시즌 1 전체 영업 아크입니다."),
    2: ("kk-sp-s02", "강식당 시즌 2 · 경주 강볶이 대작전 (6부작)", "피오 합류와 가락국수·짜장떡볶이·김치밥으로 경주 화랑교육원을 사로잡은 시즌 2입니다."),
    3: ("kk-sp-s03", "강식당 시즌 3 · 조삐에로 규현의 강핏자 (5부작)", "규현 합류로 강핏자로 변신해 60cm 피자와 감동·웃음의 피날레를 장식한 시즌 3입니다."),
}


def _build_draft_catalog() -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    episodes_draft: list[dict[str, Any]] = []
    special_buckets: dict[int, list[dict[str, Any]]] = {1: [], 2: [], 3: []}

    for g_idx, (season, ep_num, air_date, title_ko, location, summary, match_kws, guests, cross_extra) in enumerate(EPISODES_SPEC, start=1):
        ep_id = f"kk-s{season:02d}-e{ep_num:02d}"
        sp_id = SP_INFO[season][0]
        cross = [CrossFormatId.TRAVEL_SURVIVAL.value, CrossFormatId.LONG_CHALLENGE.value]
        for c in cross_extra:
            if c not in cross:
                cross.append(c)

        themes = ["food_mukbang", "teamwork_kitchen", "spinoff_arc"]
        if season == 1:
            themes.append("jeju_island")
        else:
            themes.append("gyeongju_hanok")
        if ep_num == 1:
            themes.append("grand_opening")
        if "백종원" in (guests or []) or "백종원" in summary:
            themes.append("chef_mentoring")
        if any(k in title_ko for k in ("정산", "피날레", "감독판", "마지막")):
            themes.append("finale_settlement")
        if any(k in title_ko for k in ("규현", "나영석", "나노")):
            themes.append("cast_chemistry")
        if any(k in title_ko for k in ("비트", "눈물")):
            themes.append("kitchen_special_event")

        fmt = ["restaurant_variety", "cooking_business"]
        if "백종원" in (guests or []) or "백종원" in summary:
            fmt = ["chef_mentoring_show", "restaurant_variety", "cooking_business"]
        elif any(k in title_ko for k in ("정산", "피날레", "감독판", "마지막")):
            fmt = ["settlement_special", "restaurant_variety", "cooking_business"]

        if any(k in f"{title_ko} {summary}" for k in ("눈물", "20년", "감동")):
            mood = ["touching_warm", "comfort_laugh"]
        elif any(k in f"{title_ko} {summary}" for k in ("코피", "폭주", "대혼란", "공포", "취침", "화남")):
            mood = ["chaotic_absurd", "comfort_laugh"]
        else:
            mood = ["comfort_laugh", "healing_kitchen"]

        ep_dict = {
            "episode_id": ep_id,
            "global_number": g_idx,
            "era_id": ERA_ID_MAP[season],
            "season_number": season,
            "season_label": SEASON_LABEL_MAP[season],
            "episode_number": ep_num,
            "air_date": air_date,
            "title_ko": title_ko,
            "title_en": f"Kang's Kitchen S{season} Ep.{ep_num}",
            "ko_source": "curated_ko",
            "special_id": sp_id,
            "synopsis_ko": f"《강식당》 {SEASON_LABEL_MAP[season]} {ep_num}화({location}). {summary}",
            "filming_locations": [location],
            "cast_members": list(SEASON_CAST_MAP[season]),
            "guests": list(guests),
            "runtime_min_est": 80,
            "ontology": {
                "format": fmt,
                "themes": themes,
                "members_focus": ["group_all"],
                "mood": mood,
                "viewing_context": ["meal_companion", "binge_arc", "first_timer_pick" if ep_num == 1 else "comfort_watch"],
                "intensity": "background_easy",
            },
            "cross_formats": cross,
            "relations": {
                "prev_episode_id": None,
                "next_episode_id": None,
                "sequel_ids": [],
                "related_special_ids": [],
            },
            "sub_themes": list(themes[:4]),
            "signature_moment_ko": title_ko,
            "_match_kws": match_kws,
        }
        episodes_draft.append(ep_dict)
        special_buckets[season].append(ep_dict)

    for idx, ep in enumerate(episodes_draft):
        ep["relations"]["prev_episode_id"] = episodes_draft[idx - 1]["episode_id"] if idx > 0 else None
        ep["relations"]["next_episode_id"] = episodes_draft[idx + 1]["episode_id"] if idx + 1 < len(episodes_draft) else None

    specials_draft: list[dict[str, Any]] = []
    for season in (1, 2, 3):
        eps = special_buckets[season]
        sp_id, sp_title, sp_summary = SP_INFO[season]
        cf_freq: dict[str, int] = {}
        for e in eps:
            for cf in e["cross_formats"]:
                cf_freq[cf] = cf_freq.get(cf, 0) + 1
        sp_cross = [
            k
            for k, _ in sorted(
                cf_freq.items(),
                key=lambda item: (0 if item[0] == CrossFormatId.TRAVEL_SURVIVAL.value else 1, -item[1]),
            )
        ]
        sp_fmt: list[str] = []
        sp_themes: list[str] = []
        sp_mood: list[str] = []
        for e in eps:
            for k in e["ontology"]["format"]:
                if k not in sp_fmt:
                    sp_fmt.append(k)
            for k in e["ontology"]["themes"]:
                if k not in sp_themes:
                    sp_themes.append(k)
            for k in e["ontology"]["mood"]:
                if k not in sp_mood:
                    sp_mood.append(k)
        specials_draft.append(
            {
                "special_id": sp_id,
                "title_ko": sp_title,
                "summary_ko": sp_summary,
                "era_id": ERA_ID_MAP[season],
                "episode_ids": [e["episode_id"] for e in eps],
                "start_date": eps[0]["air_date"],
                "end_date": eps[-1]["air_date"],
                "ontology": {
                    "format": sp_fmt[:3],
                    "themes": sp_themes[:4],
                    "members_focus": ["group_all"],
                    "mood": sp_mood[:3],
                    "viewing_context": ["meal_companion", "binge_arc"],
                    "intensity": "background_easy",
                },
                "cross_formats": sp_cross,
                "special_type": "multi_arc",
                "entry_episode_id": eps[0]["episode_id"],
            }
        )

    return episodes_draft, specials_draft


def _extract_kk_season(title: str) -> int | None:
    if re.search(r"강식당\s*3|Kang'?s?\s*Kitchen\s*3|Strong\s*Kitchen\s*3", title, re.I):
        return 3
    if re.search(r"강식당\s*2|Kang'?s?\s*Kitchen\s*2|Strong\s*Kitchen\s*2|190[56]\d\d", title, re.I):
        return 2
    if re.search(r"강식당\s*1|강식당\]|Kang'?s?\s*Kitchen\b|KangKitchen\b", title, re.I):
        return 1
    return None


def _match_kangs_kitchen_videos(
    episodes_draft: list[dict[str, Any]],
    candidates: list[dict[str, Any]],
) -> dict[str, list[dict[str, Any]]]:
    kk_cands = [
        c
        for c in candidates
        if c["duration_sec"] >= 600
        and re.search(r"강식당|Kang'?s?\s*Kitchen|KangKitchen|Strong\s*Kitchen", c["title"], re.I)
        and not NON_KK_EXCLUDE_RE.search(c["title"])
    ]

    used_vids: set[str] = set()
    matched_by_ep: dict[str, list[dict[str, Any]]] = {}

    # Score every (ep, cand) pair and greedily assign unique 1:1 matches
    pairs: list[tuple[float, dict[str, Any], dict[str, Any]]] = []
    for ep in episodes_draft:
        season = ep["season_number"]
        for cand in kk_cands:
            t = cand["title"]
            s_hint = _extract_kk_season(t)
            if s_hint is not None and s_hint != season:
                continue

            kw_hits = sum(1 for kw in ep["_match_kws"] if kw.lower() in t.lower())
            if s_hint == season and kw_hits > 0:
                score = 25.0 + kw_hits * 14.0
            elif s_hint == season:
                score = 12.0
            elif season == 1 and s_hint is None and kw_hits > 0:
                score = 10.0 + kw_hits * 12.0
            else:
                continue

            # Prefer 15-60m videos
            if 900 <= cand["duration_sec"] <= 3800:
                score += 6.0
            pairs.append((score, ep, cand))

    pairs.sort(key=lambda x: (-x[0], -x[2]["duration_sec"]))
    for sc, ep, cand in pairs:
        ep_id = ep["episode_id"]
        vid = cand["id"]
        if ep_id in matched_by_ep or vid in used_vids:
            continue
        used_vids.add(vid)
        tier = classify_candidate_tier(cand["duration_sec"])
        matched_by_ep[ep_id] = [
            {
                "video_id": vid,
                "title": cand["title"],
                "channel_id": cand["channel_id"],
                "channel_name": cand["channel_name"],
                "duration_sec": cand["duration_sec"],
                "tier": tier.value,
                "match_confidence": min(0.97, round(0.76 + sc / 100.0, 2)),
                "match_reason": f"official_kk_s{ep['season_number']}_unique_match",
            }
        ]

    return matched_by_ep


def build_kangs_kitchen(
    *,
    skip_crawl: bool = False,
    probe_thumbnails_live: bool = True,
) -> dict[str, Any]:
    episodes_draft, specials_draft = _build_draft_catalog()

    channel_searches = [
        ("probe_kk_diggle", DIGGLE_CHANNEL_ID, "디글 :Diggle", "강식당", 120),
        ("probe_kk_diggle_cl", DIGGLE_CLASSIC_CHANNEL_ID, "디글 클래식 :Diggle Classic", "강식당", 120),
        ("kk_diggle_s1", DIGGLE_CHANNEL_ID, "디글 :Diggle", "강식당 돈까스", 60),
        ("kk_diggle_cl_s1", DIGGLE_CLASSIC_CHANNEL_ID, "디글 클래식 :Diggle Classic", "강식당 돈까스", 60),
        ("kk_tvnjoy_s1", TVN_JOY_CHANNEL_ID, "tvN Joy", "강식당 돈까스", 60),
        ("kk_tvnd_main", TVN_D_ENT_CHANNEL_ID, "tvN D ENT", "강식당", 100),
        ("probe_kk_15ya", CHANNEL_15YA_CHANNEL_ID, "채널십오야", "강식당", 80),
    ]

    raw_entries, total_scanned, dedup_removed = crawl_youtube_sources(
        show_id=SHOW_ID,
        channel_searches=channel_searches,
        skip_crawl=skip_crawl,
        max_workers=4,
    )

    valid_candidates, ex_edited, ex_live = filter_valid_official_candidates(
        SHOW_ID,
        raw_entries,
        extra_exclude_re=NON_KK_EXCLUDE_RE,
        skip_crawl=skip_crawl,
    )
    matched_by_ep = _match_kangs_kitchen_videos(episodes_draft, valid_candidates)

    eras_draft = [dict(er) for er in ERAS_DRAFT]
    for er in eras_draft:
        er_eps = [e for e in episodes_draft if e["era_id"] == er["era_id"]]
        er["episode_count"] = len(er_eps)
        if er_eps:
            er["start_date"] = min(e["air_date"] for e in er_eps)
            er["end_date"] = max(e["air_date"] for e in er_eps)

    bundle = finalize_episodes_and_specials_with_thumbnails(
        show_id=SHOW_ID,
        episodes_draft=episodes_draft,
        specials_draft=specials_draft,
        eras_draft=eras_draft,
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
        universe_id="na_pd_universe",
        title_ko="강식당",
        short_title="강식당",
        network="tvN",
        years_label="2017–2019",
        accent_color="#84CC16",
        logo_path="brand/kangs_kitchen.png",
        episode_count=len(eps),
        special_count=len(sps),
        playable_count=playable_count,
        full_or_compilation_count=full_or_comp,
        summary_ko="《신서유기4》 송가락 공약에서 탄생한 직계 외전! 제주 월령리 강호동까스부터 경주 강볶이·강핏자까지 S1~S3 17화입니다.",
        signature_cast=CAST_SIGNATURE,
        default_tier_note_ko="디글·디글 클래식·tvN 공식 회차별 1:1 영상 연결 (이식당 분리)",
        format_labels={
            "restaurant_variety": "자급자족 식당 운영",
            "cooking_business": "대왕 요리·신메뉴 개발",
            "chef_mentoring_show": "백종원 사부 비법 전수",
            "settlement_special": "매출 정산·감독판 피날레",
        },
        mood_labels={
            "comfort_laugh": "유쾌한 밥친구 웃음",
            "chaotic_absurd": "좌충우돌 주방 대혼란",
            "touching_warm": "손님과의 따뜻한 교감",
            "healing_kitchen": "평화로운 주방 케미",
        },
        theme_labels={
            "food_mukbang": "강호동까스·화덕피자·분식",
            "teamwork_kitchen": "주방·홀 찰떡 호흡",
            "spinoff_arc": "신서유기 직계 외전",
            "jeju_island": "제주 월령리 시즌 1",
            "gyeongju_hanok": "경주 화랑교육원 시즌 2·3",
            "grand_opening": "식당 개업 첫 영업",
            "chef_mentoring": "백종원 긴급 점검·레시피",
            "finale_settlement": "최종 정산·감독판",
            "cast_chemistry": "규현·나영석 알바 합류",
            "kitchen_special_event": "주방 돌발 사건·감동 에피소드",
        },
    )
    return bundle
