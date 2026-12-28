from __future__ import annotations

import re
from typing import Any

from pipeline.models import (
    JTBC_ENT_CHANNEL_ID,
    JTBC_VOYAGE_CHANNEL_ID,
    PLAYABLE_STATUSES,
    AvailabilityStatus,
    CrossFormatId,
    ShowMeta,
)
from pipeline.shows.common import (
    classify_candidate_tier,
    crawl_youtube_sources,
    fetch_single_video_meta,
    filter_valid_official_candidates,
    finalize_episodes_and_specials_with_thumbnails,
)

SHOW_ID = "crime_scene"

CAST_S1 = ["박지윤", "전현무", "홍진호", "NS윤지"]
CAST_S2 = ["박지윤", "장진", "홍진호", "장동민", "하니"]
CAST_S3 = ["박지윤", "장진", "김지훈", "양세형", "정은지"]
CAST_SIGNATURE = ["박지윤", "장진", "홍진호", "장동민", "김지훈", "전현무", "하니", "정은지"]

NON_CS_EXCLUDE_RE = re.compile(
    r"크라임씬\s*리턴즈|아는\s*형님|냉장고를\s*부탁해|이숙캠",
    re.I,
)

ERAS_DRAFT = [
    {
        "era_id": "cs-s1",
        "name_ko": "시즌 1 · 국내 최초 RPG 추리 예능 (2014)",
        "short_label": "시즌 1 (2014)",
        "start_date": "2014-05-10",
        "end_date": "2014-07-12",
        "episode_count": 10,
        "summary_ko": "박지윤·전현무·홍진호·NS윤지가 용의자와 탐정 역할을 맡아 치열한 알리바이 검증과 범인 검거에 나선 시즌 1입니다.",
        "core_cast": ["박지윤", "전현무", "홍진호", "NS윤지", "강용석", "임방글"],
    },
    {
        "era_id": "cs-s2",
        "name_ko": "시즌 2 · 장진·장동민·하니 황금기 (2015)",
        "short_label": "시즌 2 (2015)",
        "start_date": "2015-04-08",
        "end_date": "2015-06-24",
        "episode_count": 12,
        "summary_ko": "장진 감독과 장동민·하니 합류로 메소드 연기와 정교한 트릭, 크루즈 연쇄 살인사건까지 명작을 쏟아낸 시즌 2입니다.",
        "core_cast": CAST_S2,
    },
    {
        "era_id": "cs-s3",
        "name_ko": "시즌 3 · 서사와 연기의 정점 (2017)",
        "short_label": "시즌 3 (2017)",
        "start_date": "2017-04-28",
        "end_date": "2017-07-14",
        "episode_count": 12,
        "summary_ko": "대선 후보·스타 셰프·캠핑장·과학고·호텔 살인사건 등 촘촘한 복선과 입체적 인물 관계가 돋보인 시즌 3입니다.",
        "core_cast": CAST_S3,
    },
]

# 34 authentic episodes (S1: 10, S2: 12, S3: 12)
# (season, ep_num, air_date, sp_id, case_title, title_ko, guests, location, summary, match_kws, forbidden_kws, cross_extra)
EPISODES_SPEC: list[tuple[int, int, str, str, str, str, list[str], str, str, list[str], list[str], list[str]]] = [
    # Season 1 (10 eps)
    (1, 1, "2014-05-10", "cs-sp-s01-01", "이덕만 회장 살인사건", "이덕만 회장 살인사건 (1부)", ["임방글", "헨리"], "이덕만 회장 자택", "수천억 자산가 이덕만 회장이 밀실에서 피살되며 크라임씬 첫 추리 게임이 시작됩니다.", ["이덕만", "Chairman Lee Deok-man", "140510", "140517"], ["미술실", "이팀장", "교도소", "고여사", "축구장", "여배우"], ["long_challenge"]),
    (1, 2, "2014-05-17", "cs-sp-s01-01", "이덕만 회장 살인사건", "이덕만 회장 살인사건 (2부)", ["임방글", "헨리"], "이덕만 회장 자택", "CCTV 단서와 추가 브리핑을 통해 첫 번째 진범을 지목하는 2부 결말입니다.", ["이덕만", "Chairman Lee Deok-man", "[2-1]", "140517"], ["미술실", "이팀장", "교도소", "고여사", "축구장", "여배우"], ["long_challenge"]),
    (1, 3, "2014-05-24", "cs-sp-s01-02", "미술실 살인사건", "미술실 살인사건 (1부)", ["임방글", "강민혁"], "영국 고등학교 미술실", "방과 후 고등학교 미술실에서 깨진 석고상과 함께 발견된 학생 사망 사건입니다.", ["미술실", "석고상", "140524", "140531"], ["이덕만", "이팀장", "교도소", "고여사", "축구장", "여배우"], ["long_challenge"]),
    (1, 4, "2014-05-31", "cs-sp-s01-02", "미술실 살인사건", "미술실 살인사건 (2부)", ["임방글", "강민혁"], "영국 고등학교 미술실", "추가 현장 검증에서 드러난 혈흔과 반전의 진실을 추적하는 2부입니다.", ["미술실", "[4-2]", "140531"], ["이덕만", "이팀장", "교도소", "고여사", "축구장", "여배우"], ["long_challenge"]),
    (1, 5, "2014-06-07", "cs-sp-s01-03", "이팀장 살인사건", "이팀장 살인사건 (1부)", ["강용석", "성규"], "무역회사 사무실", "무역회사 최연소 팀장이 의문의 죽음을 맞으며 사내 암투가 수면 위로 떠오릅니다.", ["이팀장", "무역회사", "140607", "140614"], ["이덕만", "미술실", "교도소", "고여사", "축구장", "여배우"], ["long_challenge"]),
    (1, 6, "2014-06-14", "cs-sp-s01-03", "이팀장 살인사건", "이팀장 살인사건 (2부)", ["강용석", "성규"], "무역회사 사무실", "화재 경보와 라이터 단서, 박지윤의 열연이 빛난 이팀장 사건 최종장입니다.", ["이팀장", "[5-3]", "[5-4]", "140614"], ["이덕만", "미술실", "교도소", "고여사", "축구장", "여배우"], ["long_challenge"]),
    (1, 7, "2014-06-21", "cs-sp-s01-04", "교도소 살인사건", "교도소 살인사건", ["강용석", "키"], "교도소 독방", "정전 중 교도소 독방에서 갱단 보스와 넘버2가 동시에 쓰러진 밀실 사건입니다.", ["교도소", "Prison Murder", "140621"], ["이덕만", "미술실", "이팀장", "고여사", "축구장", "여배우"], []),
    (1, 8, "2014-06-28", "cs-sp-s01-05", "고여사 살인사건", "고여사 살인사건", ["강용석", "소유"], "가정집", "스타 의사의 아내가 목욕가운을 입은 채 쓰러진 채 발견된 가정 내 미스터리입니다.", ["고여사", "스타 의사", "140628"], ["이덕만", "미술실", "이팀장", "교도소", "축구장", "여배우"], []),
    (1, 9, "2014-07-05", "cs-sp-s01-06", "축구장 살인사건", "축구장 살인사건", ["강용석", "하하"], "프로축구 경기장", "축구장 골대에 숨져 있는 프로축구 심판과 한 손에 쥐어진 부심기의 비밀을 파헤칩니다.", ["축구장", "Soccer Field", "140705"], ["이덕만", "미술실", "이팀장", "교도소", "고여사", "여배우"], []),
    (1, 10, "2014-07-12", "cs-sp-s01-07", "여배우 살인사건", "여배우 살인사건", ["강용석", "조갑경"], "영화 촬영장", "촬영 현장에서 벌어진 여배우 사망 사건으로 시즌 1 대단원을 장식합니다.", ["여배우", "Actress Murder", "140712"], ["이덕만", "미술실", "이팀장", "교도소", "고여사", "축구장"], ["long_challenge"]),

    # Season 2 (12 eps)
    (2, 1, "2015-04-08", "cs-sp-s02-01", "갤러리 살인사건", "갤러리 살인사건", ["김지훈"], "갤러리 전시장", "결혼식 전날 핏빛 웨딩드레스와 함께 액자 프레임에 갇혀 발견된 신부 살인사건입니다.", ["갤러리 살인사건", "웨딩드레스", "150408"], ["통닭집", "미인대회", "재벌가", "연예 기획사", "크루즈", "804호", "교차로", "산장"], []),
    (2, 2, "2015-04-15", "cs-sp-s02-02", "통닭집 살인사건", "통닭집 살인사건", ["오현민"], "통닭집 골목", "미라처럼 감긴 사체와 장진 감독의 소름 돋는 예언 추리가 빛난 통닭집 사건입니다.", ["통닭집", "Fried Chicken Shop", "insane acting", "150415"], ["갤러리", "미인대회", "재벌가", "연예 기획사", "크루즈", "804호", "교차로", "산장"], []),
    (2, 3, "2015-04-22", "cs-sp-s02-03", "미인대회 살인사건", "미인대회 살인사건", ["김지훈"], "미인대회 생방송 무대", "생방송 미인대회 도중 무대 뒤에서 벌어진 전설의 추리·메소드 연기 레전드 편입니다.", ["미인대회", "Beauty Pageant", "150422"], ["갤러리", "통닭집", "재벌가", "연예 기획사", "크루즈", "804호", "교차로", "산장"], []),
    (2, 4, "2015-04-29", "cs-sp-s02-04", "재벌가 여대생 살인사건", "재벌가 여대생 살인사건", ["시우민"], "재벌가 저택", "생일파티 다음날 목을 맨 채 발견된 재벌가 여대생과 얽힌 치정·유산 다툼 사건입니다.", ["재벌가", "여대생", "Chaebol", "150429"], ["갤러리", "통닭집", "미인대회", "연예 기획사", "크루즈", "804호", "교차로", "산장"], []),
    (2, 5, "2015-05-06", "cs-sp-s02-05", "연예 기획사 살인사건", "연예 기획사 살인사건", ["시우민"], "아이돌 기획사", "컴백 하루 전날 아이돌 리더와 기획사 대표가 동시에 사망한 최초의 이중 살인사건입니다.", ["연예 기획사", "이중 살인", "Double Murder", "Idol Leader", "150506"], ["갤러리", "통닭집", "미인대회", "재벌가", "크루즈", "804호", "교차로", "산장"], []),
    (2, 6, "2015-05-13", "cs-sp-s02-06", "크루즈 살인사건", "크루즈 살인사건 (1탄)", ["시우민", "NS윤지"], "호화 크루즈 선상", "불꽃놀이 도중 총상으로 숨진 일등 항해사의 죽음을 둘러싼 선상 추리극입니다.", ["크루즈 살인사건①", "First Mate", "fireworks display", "[6-1]", "150513"], ["크루즈 살인사건 II", "Cruise Ship Murder Case II", "[7-", "150520", "갤러리", "통닭집", "미인대회", "재벌가", "연예 기획사", "804호", "교차로", "산장"], ["long_challenge"]),
    (2, 7, "2015-05-20", "cs-sp-s02-06", "크루즈 살인사건 II", "크루즈 살인사건 II (2탄)", ["강민혁", "NS윤지"], "호화 크루즈 선상", "전원 앞에서 벌어진 홍선장의 두 번째 죽음, 크라임씬 최초의 연쇄 살인 서사입니다.", ["크루즈 살인사건 II", "Cruise Ship Murder Case II", "Captain Hong", "serial murder", "150520"], ["150513", "[6-", "First Mate", "갤러리", "통닭집", "미인대회", "재벌가", "연예 기획사", "804호", "교차로", "산장"], ["long_challenge"]),
    (2, 8, "2015-05-27", "cs-sp-s02-07", "804호 살인사건", "804호 살인사건", ["전현무"], "아파트 804호 화단", "고층 아파트 화단에서 추락사한 채 발견된 피해자와 804호의 비밀을 밝힙니다.", ["804호", "Room 804", "apartment flowerbed", "150527"], ["갤러리", "통닭집", "미인대회", "재벌가", "연예 기획사", "크루즈", "교차로", "산장"], []),
    (2, 9, "2015-06-03", "cs-sp-s02-08", "교차로 살인사건", "교차로 살인사건", ["보아"], "새벽 교차로", "교통사고 현장에서 발견된 일간지 기자, 박지윤·홍진호·장동민의 치밀한 심리전입니다.", ["교차로", "Intersection Murder", "reporter", "150603"], ["갤러리", "통닭집", "미인대회", "재벌가", "연예 기획사", "크루즈", "804호", "산장"], []),
    (2, 10, "2015-06-10", "cs-sp-s02-09", "산장 살인사건", "산장 살인사건", ["김지훈"], "고립된 산장", "폭우로 고립된 산장에서 공소시효를 앞두고 시체가 사라진 기묘한 연쇄 미스터리입니다.", ["산장 살인사건", "Mountain Cabin", "150610"], ["갤러리", "통닭집", "미인대회", "재벌가", "연예 기획사", "크루즈", "804호", "교차로"], []),
    (2, 11, "2015-06-17", "cs-sp-s02-10", "크라임씬 PD 살인사건", "크라임씬 PD 살인사건", ["표창원"], "JTBC 편집실", "녹화를 앞두고 편집실에서 살해된 PD! 프로파일러 표창원이 투입된 시즌 2 최종 사건입니다.", ["크라임씬 PD", "표창원", "150617"], ["갤러리", "통닭집", "미인대회", "재벌가", "연예 기획사", "크루즈", "804호", "교차로", "산장"], ["long_challenge"]),
    (2, 12, "2015-06-24", "cs-sp-s02-11", "크라임씬2 총결산 어워즈", "크라임씬 2 총결산 어워즈", [], "JTBC 스튜디오", "베스트 클립상·연기왕·추리왕과 최종 상금 순위를 발표하는 시즌 2 총결산 특집입니다.", ["총 결산", "총결산", "[12-4]", "150624"], ["갤러리", "통닭집", "미인대회", "재벌가", "연예 기획사", "크루즈", "804호", "교차로", "산장"], ["talk_special", "long_challenge"]),

    # Season 3 (12 eps)
    (3, 1, "2017-04-28", "cs-sp-s03-01", "대선 후보 살인사건", "대선 후보 살인사건", ["송재림"], "선거 캠프", "대통령 선거 하루 전 유력 후보 피살! 정계를 뒤흔든 시즌 3의 강렬한 개막 사건입니다.", ["대선 후보", "대선후보", "Presidential Candidate", "170428"], ["스타셰프", "경찰학교", "사기꾼", "뮤지컬", "숙다방", "캠핑장", "과학고", "대저택", "호텔", "섬마을", "작가"], []),
    (3, 2, "2017-05-05", "cs-sp-s03-02", "스타 셰프 살인사건", "스타 셰프 살인사건", ["홍진호", "하니"], "고급 레스토랑 냉동고", "냉동고에 얼려져 사망 추정 시각조차 불명확한 스타 셰프 살인사건의 비밀을 풉니다.", ["스타셰프", "스타 셰프", "냉동고", "170505"], ["대선 후보", "경찰학교", "사기꾼", "뮤지컬", "숙다방", "캠핑장", "과학고", "대저택", "호텔", "섬마을", "작가"], []),
    (3, 3, "2017-05-12", "cs-sp-s03-03", "경찰학교 살인사건", "경찰학교 살인사건", ["홍진호"], "경찰학교 훈련장", "베테랑 형사 겸 교수가 경찰학교 훈련장에서 결박된 채 숨진 채 발견됩니다.", ["경찰학교", "Police Academy", "170512"], ["대선 후보", "스타셰프", "사기꾼", "뮤지컬", "숙다방", "캠핑장", "과학고", "대저택", "호텔", "섬마을", "작가"], []),
    (3, 4, "2017-05-19", "cs-sp-s03-04", "사기꾼 살인사건", "사기꾼 살인사건", ["김병옥", "장동민"], "사기단 아지트", "사체에서 나온 두 개의 신분증과 몽타주 일치! 김병옥의 압도적 연기가 빛난 편입니다.", ["사기꾼", "Two IDs", "170519"], ["대선 후보", "스타셰프", "경찰학교", "뮤지컬", "숙다방", "캠핑장", "과학고", "대저택", "호텔", "섬마을", "작가"], []),
    (3, 5, "2017-05-26", "cs-sp-s03-05", "뮤지컬 배우 살인사건", "뮤지컬 배우 살인사건", ["차은우"], "뮤지컬 공연장", "공연 직후 로미오가 극 중 결말과 똑같은 방식으로 사망한 무대 위 미스터리입니다.", ["뮤지컬", "Musical Actor", "Romeo", "170526"], ["대선 후보", "스타셰프", "경찰학교", "사기꾼", "숙다방", "캠핑장", "과학고", "대저택", "호텔", "섬마을", "작가"], []),
    (3, 6, "2017-06-02", "cs-sp-s03-06", "숙다방 살인사건", "숙다방 살인사건", ["소진"], "80년대 음악다방", "80년대 음악다방을 배경으로 간첩 누명과 인신매매 배후가 얽힌 레전드 시대극 추리입니다.", ["숙다방", "Sook-dabang", "80s music cafe", "음악다방", "170602"], ["대선 후보", "스타셰프", "경찰학교", "사기꾼", "뮤지컬", "캠핑장", "과학고", "대저택", "호텔", "섬마을", "작가"], []),
    (3, 7, "2017-06-09", "cs-sp-s03-07", "캠핑장 살인사건", "캠핑장 살인사건", ["차은우"], "야외 캠핑장", "가족 캠핑장에서 벌어진 살인사건과 레전드 애드리브·치정 갈등을 다룬 편입니다.", ["캠핑장", "Campground", "170609"], ["대선 후보", "스타셰프", "경찰학교", "사기꾼", "뮤지컬", "숙다방", "과학고", "대저택", "호텔", "섬마을", "작가"], []),
    (3, 8, "2017-06-16", "cs-sp-s03-08", "과학고 살인사건", "과학고 살인사건", ["홍진호", "표창원"], "명문 과학고등학교", "1등만 하면 죽는 연쇄 살인범의 쪽지와 세 여고생의 미스터리한 죽음을 추적합니다.", ["과학고", "세 여고생", "170616"], ["대선 후보", "스타셰프", "경찰학교", "사기꾼", "뮤지컬", "숙다방", "캠핑장", "대저택", "호텔", "섬마을", "작가"], []),
    (3, 9, "2017-06-23", "cs-sp-s03-09", "대저택 살인사건", "대저택 살인사건", ["장동민", "홍진호"], "추리소설 거장의 대저택", "막대한 자산가이자 추리소설 거장이 욕실에서 사체로 발견된 막장 가족극 추리입니다.", ["대저택", "Mansion Murder", "170623"], ["대선 후보", "스타셰프", "경찰학교", "사기꾼", "뮤지컬", "숙다방", "캠핑장", "과학고", "호텔", "섬마을", "작가"], []),
    (3, 10, "2017-06-30", "cs-sp-s03-10", "호텔 살인사건", "호텔 살인사건", ["장동민", "홍진호"], "신흥 제약회사 호텔", "폐쇄된 객실에서 발견된 도어맨의 사체와 오래된 호텔에 숨겨진 진실을 파헤칩니다.", ["호텔 살인사건", "Doorman's body", "locked room", "170630"], ["대선 후보", "스타셰프", "경찰학교", "사기꾼", "뮤지컬", "숙다방", "캠핑장", "과학고", "대저택", "섬마을", "작가"], []),
    (3, 11, "2017-07-07", "cs-sp-s03-11", "섬마을 살인사건", "섬마을 살인사건", ["홍진호", "장동민"], "외딴 섬마을 팔뚝섬", "수호목의 저주와 그물에 걸린 팔 잘린 시체! 외딴 섬마을의 끔찍한 비밀을 밝힙니다.", ["섬마을", "Island Village", "Guardian Tree", "170707"], ["대선 후보", "스타셰프", "경찰학교", "사기꾼", "뮤지컬", "숙다방", "캠핑장", "과학고", "대저택", "호텔", "작가"], []),
    (3, 12, "2017-07-14", "cs-sp-s03-12", "크라임씬 작가 살인사건", "크라임씬 작가 살인사건", ["홍진호", "장동민"], "크라임씬 시상식장", "시상식 도중 크라임씬 메인 작가가 사망한 시리즈 사상 가장 메타적인 피날레 사건입니다.", ["작가 살인사건", "main writer", "Doorman's body", "170714"], ["대선 후보", "스타셰프", "경찰학교", "사기꾼", "뮤지컬", "숙다방", "캠핑장", "과학고", "대저택", "호텔", "섬마을"], ["long_challenge", "talk_special"]),
]

SEASON_CAST_MAP = {1: CAST_S1, 2: CAST_S2, 3: CAST_S3}
SEASON_LABEL_MAP = {1: "시즌 1", 2: "시즌 2", 3: "시즌 3"}
ERA_ID_MAP = {1: "cs-s1", 2: "cs-s2", 3: "cs-s3"}


def _build_draft_catalog() -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    episodes_draft: list[dict[str, Any]] = []
    special_buckets: dict[str, list[dict[str, Any]]] = {}

    for g_idx, (season, ep_num, air_date, sp_id, case_title, title_ko, guests, location, summary, match_kws, forbidden_kws, cross_extra) in enumerate(EPISODES_SPEC, start=1):
        ep_id = f"cs-s{season:02d}-e{ep_num:02d}"
        cross = [
            CrossFormatId.CHASE_MYSTERY.value,
            CrossFormatId.SKIT_OFFICE.value,
            CrossFormatId.GAME_QUIZ.value,
        ]
        for c in cross_extra:
            if c not in cross:
                cross.append(c)

        themes = ["murder_mystery", "alibi_investigation", "roleplay_acting"]
        blob = f"{case_title} {location} {summary}"
        if ep_num == 1:
            themes.append("season_premiere")
        if (season == 1 and ep_num == 10) or (season in (2, 3) and ep_num == 12) or "크로스" in case_title:
            themes.append("season_finale")
        if any(k in blob for k in ("80년대", "숙다방", "고종", "경성", "시대극")):
            themes.append("period_drama")
        if any(k in blob for k in ("대저택", "이덕화", "재벌", "가족", "결혼", "유산")):
            themes.append("family_secrets")
        if any(k in blob for k in ("크루즈", "산장", "섬마을", "교도소", "폐쇄", "호텔")):
            themes.append("locked_room")
        if any(k in blob for k in ("연예", "아이돌", "배우", "스타셰프", "뮤지컬", "작가", "방송")):
            themes.append("showbiz_backstage")
        if any(k in blob for k in ("여고", "과학고", "경찰학교", "학교")):
            themes.append("campus_mystery")
        if len(themes) == 3 and guests:
            themes.append("guest_detective")

        fmt = ["roleplay_mystery", "deduction_show"]
        if "period_drama" in themes:
            fmt = ["period_roleplay", "roleplay_mystery", "deduction_show"]
        elif "season_finale" in themes or "크로스" in case_title or "작가" in case_title:
            fmt = ["finale_twist", "roleplay_mystery", "deduction_show"]

        mood = ["high_tension", "immersive_drama"]
        if any(k in blob for k in ("산장", "섬마을", "교도소", "저주", "연쇄", "폐쇄", "사체")):
            mood = ["chilling_suspense", "high_tension"]
        elif any(k in case_title for k in ("캠핑장", "통닭집", "미인대회", "축구")):
            mood = ["immersive_drama", "comic_adlib"]

        ep_dict = {
            "episode_id": ep_id,
            "global_number": g_idx,
            "era_id": ERA_ID_MAP[season],
            "season_number": season,
            "season_label": SEASON_LABEL_MAP[season],
            "episode_number": ep_num,
            "air_date": air_date,
            "title_ko": title_ko,
            "title_en": f"Crime Scene S{season} Ep.{ep_num}",
            "ko_source": "curated_ko",
            "special_id": sp_id,
            "synopsis_ko": f"《크라임씬》 시즌 {season} {ep_num}화({location}). {summary}",
            "filming_locations": [location],
            "cast_members": list(SEASON_CAST_MAP[season]),
            "guests": list(guests),
            "runtime_min_est": 70,
            "ontology": {
                "format": fmt,
                "themes": themes,
                "members_focus": ["group_all"],
                "mood": mood,
                "viewing_context": ["binge_arc", "first_timer_pick" if ep_num in (1, 3, 6) else "high_focus_pick"],
                "intensity": "high_focus",
            },
            "cross_formats": cross,
            "relations": {
                "prev_episode_id": None,
                "next_episode_id": None,
                "sequel_ids": [],
                "related_special_ids": [],
            },
            "sub_themes": list(themes[:4]),
            "signature_moment_ko": f"{case_title} 결정적 단서 추적 및 최종 범인 검거",
            "_case_title": case_title,
            "_match_kws": match_kws,
            "_forbidden_kws": forbidden_kws,
        }
        episodes_draft.append(ep_dict)
        special_buckets.setdefault(sp_id, []).append(ep_dict)

    for idx, ep in enumerate(episodes_draft):
        ep["relations"]["prev_episode_id"] = episodes_draft[idx - 1]["episode_id"] if idx > 0 else None
        ep["relations"]["next_episode_id"] = episodes_draft[idx + 1]["episode_id"] if idx + 1 < len(episodes_draft) else None

    specials_draft: list[dict[str, Any]] = []
    for sp_id, eps in special_buckets.items():
        first = eps[0]
        last = eps[-1]
        case_title = first["_case_title"]
        cf_freq: dict[str, int] = {}
        for e in eps:
            for cf in e["cross_formats"]:
                cf_freq[cf] = cf_freq.get(cf, 0) + 1
        sp_cross = [
            k
            for k, _ in sorted(
                cf_freq.items(),
                key=lambda item: (0 if item[0] == CrossFormatId.CHASE_MYSTERY.value else 1, -item[1]),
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
                "title_ko": f"{case_title} (시즌 {first['season_number']})",
                "summary_ko": first["synopsis_ko"],
                "era_id": first["era_id"],
                "episode_ids": [e["episode_id"] for e in eps],
                "start_date": first["air_date"],
                "end_date": last["air_date"],
                "ontology": {
                    "format": sp_fmt[:3],
                    "themes": sp_themes[:4],
                    "members_focus": ["group_all"],
                    "mood": sp_mood[:3],
                    "viewing_context": ["binge_arc"],
                    "intensity": "high_focus",
                },
                "cross_formats": sp_cross,
                "special_type": "multi_arc" if len(eps) >= 2 else "single_classic",
                "entry_episode_id": first["episode_id"],
            }
        )

    return episodes_draft, specials_draft


def _extract_cs_season(title: str) -> int | None:
    if re.search(r"크라임씬\s*시즌\s*1~3|시즌\s*1~3", title):
        return None
    if re.search(r"크라임씬\s*3|CRIME\s*SCENE\s*3|\b170[4567]\d\d\b", title, re.I):
        return 3
    if re.search(r"크라임씬\s*2|CRIME\s*SCENE\s*2|\b150[456]\d\d\b|\b20150[456]\d\d\b", title, re.I):
        return 2
    if re.search(r"\b140[567]\d\d\b", title):
        return 1
    if re.search(r"\[Crime\s*Scene\]|\[크라임씬\]", title, re.I):
        return 1
    return None


def _match_crime_scene_videos(
    episodes_draft: list[dict[str, Any]],
    candidates: list[dict[str, Any]],
) -> tuple[dict[str, list[dict[str, Any]]], dict[str, str]]:
    cs_cands = [
        c
        for c in candidates
        if c["duration_sec"] >= 600
        and re.search(r"크라임씬|CRIME\s*SCENE", c["title"], re.I)
        and not NON_CS_EXCLUDE_RE.search(c["title"])
    ]

    # Identify season-wide mega compilations separately (for transparent fallback only)
    season_compilations: dict[int, dict[str, Any]] = {}
    for c in cs_cands:
        t = c["title"]
        if "몰아보기" in t and c["duration_sec"] >= 20000:
            if "시즌 1~3" in t:
                continue
            if "시즌 1" in t:
                season_compilations[1] = c
            elif "시즌 2" in t:
                season_compilations[2] = c
            elif "시즌 3" in t:
                season_compilations[3] = c

    # Exclude character/actor compilations and mega compilations from 1:1 case matching
    case_cands = [
        c
        for c in cs_cands
        if c["duration_sec"] < 14400
        and not re.search(r"몰아보기|모음|활약상|웃긴\s*장면|과몰입|발음\s*논란|드립\s*모음|롤카드|compilation", c["title"], re.I)
    ]

    matched_by_ep: dict[str, list[dict[str, Any]]] = {}
    compilation_scopes: dict[str, str] = {}
    used_counts: dict[str, int] = {}

    # Priority 1: 1:1 case/episode official videos
    for ep in episodes_draft:
        ep_id = ep["episode_id"]
        season = ep["season_number"]
        kws = ep["_match_kws"]
        forbidden = ep["_forbidden_kws"]

        scored: list[tuple[float, dict[str, Any]]] = []
        for cand in case_cands:
            t = cand["title"]
            t_low = t.lower()

            # Check season compatibility
            s_hint = _extract_cs_season(t)
            if s_hint is not None and s_hint != season:
                continue

            # Never match if any forbidden case name is present
            if any(fk.lower() in t_low for fk in forbidden):
                continue

            # Must match at least one case-specific keyword
            hits = sum(1 for kw in kws if kw.lower() in t_low)
            if hits == 0:
                continue

            # Two-part S1 cases may legitimately share a single 60m case video (<=2 uses),
            # while single-part cases prefer unused videos first.
            cnt = used_counts.get(cand["id"], 0)
            if cnt >= 2:
                continue
            if cnt >= 1 and "(1부)" not in ep["title_ko"] and "(2부)" not in ep["title_ko"]:
                continue

            score = hits * 15.0
            if s_hint == season:
                score += 12.0
            if cand["duration_sec"] >= 3000:  # 50-80m full case video!
                score += 40.0
            elif cand["duration_sec"] >= 1000:
                score += 15.0
            if cnt == 0:
                score += 20.0
            scored.append((score, cand))

        scored.sort(key=lambda x: (-x[0], -x[1]["duration_sec"]))
        if scored:
            _, best = scored[0]
            used_counts[best["id"]] = used_counts.get(best["id"], 0) + 1
            tier = classify_candidate_tier(best["duration_sec"])
            matched_by_ep[ep_id] = [
                {
                    "video_id": best["id"],
                    "title": best["title"],
                    "channel_id": best["channel_id"],
                    "channel_name": best["channel_name"],
                    "duration_sec": best["duration_sec"],
                    "tier": tier.value,
                    "match_confidence": 0.96 if best["duration_sec"] >= 3000 else 0.88,
                    "match_reason": f"official_cs_s{season}_case_match:{ep['_case_title']}",
                }
            ]
            continue

        # Priority 2: verified season-specific compilation fallback with transparent scope label
        comp = season_compilations.get(season)
        if comp is not None:
            tier = classify_candidate_tier(comp["duration_sec"])
            matched_by_ep[ep_id] = [
                {
                    "video_id": comp["id"],
                    "title": comp["title"],
                    "channel_id": comp["channel_id"],
                    "channel_name": comp["channel_name"],
                    "duration_sec": comp["duration_sec"],
                    "tier": tier.value,
                    "match_confidence": 0.78,
                    "match_reason": f"official_season_{season}_compilation_fallback:{ep['_case_title']}",
                }
            ]
            compilation_scopes[ep_id] = f"시즌 {season} 전체 합본 ({ep['_case_title']} 포함)"

    return matched_by_ep, compilation_scopes


def build_crime_scene(
    *,
    skip_crawl: bool = False,
    probe_thumbnails_live: bool = True,
) -> dict[str, Any]:
    episodes_draft, specials_draft = _build_draft_catalog()

    channel_searches = [
        ("probe_cs_voyage", JTBC_VOYAGE_CHANNEL_ID, "JTBC Voyage", "크라임씬", 150),
        ("cs_voyage_s1", JTBC_VOYAGE_CHANNEL_ID, "JTBC Voyage", "크라임씬 60분", 100),
        ("cs_voyage_s2", JTBC_VOYAGE_CHANNEL_ID, "JTBC Voyage", "크라임씬2", 120),
        ("cs_voyage_s3", JTBC_VOYAGE_CHANNEL_ID, "JTBC Voyage", "크라임씬3", 120),
        ("cs_voyage_chicken", JTBC_VOYAGE_CHANNEL_ID, "JTBC Voyage", "통닭집 살인사건", 20),
        ("cs_voyage_agency", JTBC_VOYAGE_CHANNEL_ID, "JTBC Voyage", "연예 기획사 살인사건", 20),
        ("cs_voyage_804", JTBC_VOYAGE_CHANNEL_ID, "JTBC Voyage", "804호 살인사건", 20),
        ("cs_voyage_actress", JTBC_VOYAGE_CHANNEL_ID, "JTBC Voyage", "여배우 살인사건", 20),
        ("cs_voyage_hotel", JTBC_VOYAGE_CHANNEL_ID, "JTBC Voyage", "호텔 살인사건", 20),
        ("cs_jtbcent_main", JTBC_ENT_CHANNEL_ID, "JTBC Entertainment", "크라임씬", 100),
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
        extra_exclude_re=NON_CS_EXCLUDE_RE,
        skip_crawl=skip_crawl,
    )
    # Restore full titles from single-video cache/meta for >=3000s flat-playlist videos
    # whose titles were truncated before "| 크라임씬N | JTBC ..."
    for cand in valid_candidates:
        if cand["duration_sec"] >= 3000 and cand["title"].endswith("..."):
            meta = fetch_single_video_meta(cand["id"], skip_crawl=skip_crawl)
            if meta and meta.get("title"):
                cand["title"] = str(meta["title"])

    matched_by_ep, compilation_scopes = _match_crime_scene_videos(episodes_draft, valid_candidates)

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

    # Attach compilation_scope_ko transparently to season-compilation fallback episodes
    for ep in bundle["episodes"]:
        scope_ko = compilation_scopes.get(ep.episode_id)
        if scope_ko and ep.youtube.parts:
            ep.youtube = ep.youtube.model_copy(update={"compilation_scope_ko": scope_ko})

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
        universe_id="brain_mystery",
        title_ko="크라임씬",
        short_title="크라임씬",
        network="JTBC",
        years_label="2014–2017",
        accent_color="#818CF8",
        logo_path="brand/crime_scene.png",
        episode_count=len(eps),
        special_count=len(sps),
        playable_count=playable_count,
        full_or_compilation_count=full_or_comp,
        summary_ko="용의자와 탐정 역할을 맡은 플레이어들이 실제 사건 현장에서 알리바이를 추리해 진범을 검거하는 롤플레잉 추리 예능 S1~S3 34화입니다.",
        signature_cast=CAST_SIGNATURE,
        default_tier_note_ko="JTBC Voyage 공식 60~80분 사건 완결판(우선) 및 시즌 합본 투명 연결",
        format_labels={
            "roleplay_mystery": "롤플레잉 살인 추리",
            "deduction_show": "현장 검증·단서 추론",
            "period_roleplay": "시대극 세트 롤플레잉",
            "finale_twist": "시즌 피날레 메타 추리",
        },
        mood_labels={
            "high_tension": "치밀한 긴장감",
            "immersive_drama": "메소드 과몰입 서사",
            "chilling_suspense": "밀실 서스펜스·스릴",
            "comic_adlib": "폭소 애드리브·생활 연기",
        },
        theme_labels={
            "murder_mystery": "밀실·연쇄 살인 사건",
            "alibi_investigation": "알리바이 검증",
            "roleplay_acting": "용의자 롤플레잉 연기",
            "season_premiere": "시즌 개막 사건",
            "season_finale": "시즌 피날레 사건",
            "period_drama": "시대극·근현대 배경",
            "family_secrets": "재벌·가족 치정 비화",
            "locked_room": "폐쇄 공간·밀실 사건",
            "showbiz_backstage": "연예계·무대 뒷이야기",
            "campus_mystery": "학교·캠퍼스 미스터리",
            "guest_detective": "스페셜 게스트 탐정 활약",
        },
    )
    return bundle
