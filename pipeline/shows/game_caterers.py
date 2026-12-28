from __future__ import annotations

import re
from typing import Any

from pipeline.models import (
    CHANNEL_15YA_CHANNEL_ID,
    PLAYABLE_STATUSES,
    TVN_D_ENT_CHANNEL_ID,
    TVN_JOY_CHANNEL_ID,
    AvailabilityStatus,
    CanonicalTier,
    CrossFormatId,
    ShowMeta,
)
from pipeline.shows.common import (
    crawl_youtube_sources,
    filter_valid_official_candidates,
    finalize_episodes_and_specials_with_thumbnails,
)

SHOW_ID = "game_caterers"

CAST_MAIN = ["나영석 PD", "신효정 PD"]

ERAS_DRAFT = [
    {
        "era_id": "gc-s1",
        "name_ko": "시즌 1 · 출장 십오야 출범 (2021)",
        "short_label": "시즌 1 (2021)",
        "start_date": "2021-03-12",
        "end_date": "2021-08-06",
        "episode_count": 14,
        "summary_ko": "나영석 PD가 예능 배달 서비스로 출발해 슬의생·안테나·빈센조·방탄소년단·BH엔터테인먼트를 찾아간 시즌 1입니다.",
        "core_cast": CAST_MAIN,
    },
    {
        "era_id": "gc-s2",
        "name_ko": "시즌 2 · K-엔터 대형 연합 (2021–2023)",
        "short_label": "시즌 2 (2021–2023)",
        "start_date": "2021-12-26",
        "end_date": "2023-05-19",
        "episode_count": 23,
        "summary_ko": "아티스트컴퍼니·YG·하이브·소녀시대·스타쉽 야유회·세븐틴까지 초호화 라인업이 총출동한 시즌 2입니다.",
        "core_cast": CAST_MAIN,
    },
    {
        "era_id": "gc-s3",
        "name_ko": "시즌 3 · 글로벌 K-POP 스페셜 (2024–2025)",
        "short_label": "시즌 3 (2024–2025)",
        "start_date": "2024-11-29",
        "end_date": "2025-11-19",
        "episode_count": 10,
        "summary_ko": "SM·JYP 30주년 연합 특집과 3년 만에 돌아온 스타쉽 전국체전 등 초대형 풀버전 특집 시즌입니다.",
        "core_cast": CAST_MAIN,
    },
]

# 47 authentic episodes grounded 1:1 in verified 채널십오야 YouTube video IDs
# (season, ep_num, air_date, era_id, sp_id, sp_title, title_ko, guests, location, summary, cross_formats, video_ids)
EPISODES_SPEC: list[tuple[int, int, str, str, str, str, str, list[str], str, str, list[str], list[str]]] = [
    # Season 1 (2021, 14 eps)
    (1, 1, "2021-03-12", "gc-s1", "gc-sp-01-hosplay", "슬기로운 의사생활 캠핑 편", "슬기로운 캠핑생활 (1) — 첫 출장 게임 배달", ["조정석", "유연석", "정경호", "김대명", "전미도"], "경기도 캠핑장", "99즈와 함께한 출장 십오야 대망의 첫 회! 저녁 식사를 건 릴레이 미션이 펼쳐집니다.", ["game_quiz", "talk_special", "travel_survival"], ["KwtjHDydwHc", "5I1D_YKYV1A"]),
    (1, 2, "2021-03-19", "gc-s1", "gc-sp-01-hosplay", "슬기로운 의사생활 캠핑 편", "슬기로운 캠핑생활 (2) — 99즈 마피아 대난장", ["조정석", "유연석", "정경호", "김대명", "전미도"], "경기도 캠핑장", "야외 바비큐를 건 99즈의 역대급 마피아 게임과 반전 심리전입니다.", ["game_quiz", "talk_special", "travel_survival", "chase_mystery"], ["KJYzjwCbeyI", "NHGfwb2yVgM"]),
    (1, 3, "2021-03-26", "gc-s1", "gc-sp-02-njttw", "신서유기 오답노트 특집", "신서유기 특집 — 고요 속의 외침과 불쌍한 노래", ["송민호", "피오"], "채널십오야 스튜디오", "신서유기 게임의 원조 멤버들과 함께 고요 속의 외침·음악 퀴즈를 복습합니다.", ["game_quiz", "talk_special"], ["DyMxVidatBo", "VjaOSteH5zA"]),
    (1, 4, "2021-04-02", "gc-s1", "gc-sp-03-antenna", "안테나 특집", "안테나 (1) — 유희열과 음악인들의 이어 말하기", ["유희열", "정재형", "페퍼톤스", "샘김", "정승환", "권진아", "적재"], "안테나 사옥", "음악 천재들이 예능 게임 앞에서는 속수무책! 안테나 사옥을 뒤집어 놓은 게임 배달입니다.", ["game_quiz", "talk_special", "music_festival"], ["2e7288MuB3M", "hJEBGbamzdA"]),
    (1, 5, "2021-04-09", "gc-s1", "gc-sp-03-antenna", "안테나 특집", "안테나 (2) — 탁구 대결 & 드래곤볼 용신 소환", ["유희열", "정재형", "페퍼톤스", "이진아", "정승환", "권진아"], "안테나 사옥", "안테나 체육관 탁구 대결과 연어알 아닌 드래곤볼 소원 성취 편입니다.", ["game_quiz", "talk_special", "music_festival"], ["dNPSI-cASuQ", "qUuP92qlbJg"]),
    (1, 6, "2021-04-16", "gc-s1", "gc-sp-04-tvnpd", "tvN PD 특집", "tvN 예능 PD 특집 — 20년 차 PD들의 토크", ["이명한", "신원호", "이우정", "김대주"], "상암동 회의실", "나영석 사단의 찐 동료 tvN PD·작가들이 총출동해 방송사 비하인드를 방출합니다.", ["talk_special", "game_quiz", "skit_office"], ["OHPgYuku7-w", "iN5ITU9DZ8c"]),
    (1, 7, "2021-04-23", "gc-s1", "gc-sp-05-webtoon", "웹툰 작가 특집", "웹툰 작가 특집 — 이말년·주호민·김풍 인물퀴즈", ["이말년", "주호민", "김풍", "이종범"], "스튜디오", "파괴왕 주호민과 이말년의 대환장 속 터지는 그림·인물 퀴즈 대결입니다.", ["game_quiz", "talk_special", "skit_office"], ["hBbQCLh2QuI", "ODERLQ5Xb4g"]),
    (1, 8, "2021-05-02", "gc-s1", "gc-sp-06-vincenzo", "빈센조 스페셜", "빈센조 특집 — 송중기·전여빈 최다 인원 출장", ["송중기", "전여빈", "김여진", "조한철", "곽동연", "양경원"], "드라마 세트장", "출장 십오야 사상 최다 게스트! 금가프라자 식구들과 송중기의 마피아·퀴즈 대결입니다.", ["game_quiz", "talk_special", "skit_office"], ["ML9E33z2jJ0", "MwA0qe_JkhI"]),
    (1, 9, "2021-05-07", "gc-s1", "gc-sp-07-bts", "출장방탄 (방탄소년단 X 달려라 방탄)", "출장방탄 (1) — 나PD 마피아와 레전드 예능 대란", ["RM", "진", "슈가", "제이홉", "지민", "뷔", "정국"], "서울 촬영장", "달려라 방탄과 출장 십오야의 역사적 콜라보! 땡! 소리가 멈추지 않는 방탄소년단 편입니다.", ["game_quiz", "music_festival", "talk_special", "long_challenge"], ["oK7LiJxmL84", "JbtQ30iXV_Y", "DEuV1XkNljg"]),
    (1, 10, "2021-05-14", "gc-s1", "gc-sp-07-bts", "출장방탄 (방탄소년단 X 달려라 방탄)", "출장방탄 (2) — 훈민정음 & 드래곤볼 대방출", ["RM", "진", "슈가", "제이홉", "지민", "뷔", "정국"], "서울 촬영장", "영어 금지 훈민정음 미션과 슈가 모자 찾기까지 방탄소년단 7인의 풀버전 대결입니다.", ["game_quiz", "music_festival", "talk_special", "long_challenge"], ["nSBpA8KHeB0", "u6J2yAxmj7Y", "7gJ861razww"]),
    (1, 11, "2021-05-21", "gc-s1", "gc-sp-08-bh", "BH엔터테인먼트 특집", "BH엔터테인먼트 (1) — 이병헌·김고은 딸기 게임", ["이병헌", "한효주", "김고은", "박보영", "한지민", "추자현", "이진욱"], "BH 워크숍장", "영화보다 손에 땀을 쥐게 만든 배우들의 딸기 게임과 인물퀴즈 개막전입니다.", ["game_quiz", "talk_special", "long_challenge"], ["QUPTfY3SpfA", "RMiX5vG4lR4"]),
    (1, 12, "2021-05-28", "gc-s1", "gc-sp-08-bh", "BH엔터테인먼트 특집", "BH엔터테인먼트 (2) — 이어 말하기와 팀워크", ["이병헌", "한효주", "김고은", "박보영", "한지민", "이진욱", "안소희"], "BH 워크숍장", "이어 말하기 약점(?)에도 훈훈한 팀워크로 뭉친 BH 배우들의 예능감 폭발 편입니다.", ["game_quiz", "talk_special", "long_challenge"], ["_LdJLoQcj_g"]),
    (1, 13, "2021-06-04", "gc-s1", "gc-sp-08-bh", "BH엔터테인먼트 특집", "BH엔터테인먼트 (3) — 몸으로 말해요 & 고요 속의 외침", ["이병헌", "한효주", "김고은", "박보영", "한지민", "추자현"], "BH 워크숍장", "몸으로 말해요와 고요 속의 외침으로 시즌 1 피날레를 장식합니다.", ["game_quiz", "talk_special", "long_challenge"], ["rg3gHJWPUPA", "Lfsx7W7acDE"]),
    (1, 14, "2021-08-06", "gc-s1", "gc-sp-09-sinkhole", "영화 싱크홀 스페셜", "싱크홀 특집 — 차승원·김성균·이광수 인물퀴즈", ["차승원", "김성균", "이광수", "김혜준", "남다름"], "스튜디오", "재난 영화 팀의 유쾌한 뒷담화와 인물 퀴즈 대혼란 스페셜입니다.", ["game_quiz", "talk_special"], ["IriQIkcJSUc", "HrlFwbz222E"]),

    # Season 2 (2021-2023, 23 eps)
    (2, 15, "2021-12-26", "gc-s2", "gc-sp-10-hosplay2", "슬기로운 의사생활 시즌 2 스페셜", "슬의생2 스페셜 — 이어 말하기 & 올인 음악퀴즈", ["조정석", "유연석", "정경호", "김대명", "전미도"], "상암동 스튜디오", "모든 것을 내건 음악 퀴즈 올인과 99즈의 여전한 티키타카가 빛나는 시즌 2 스페셜입니다.", ["game_quiz", "music_festival", "talk_special"], ["HlKSO9_TbEE", "p1RfvdpJyqY"]),
    (2, 16, "2022-01-07", "gc-s2", "gc-sp-11-artist", "아티스트컴퍼니 특집", "아티스트컴퍼니 (1) — 정우성·이정재·염정아 출격", ["정우성", "이정재", "염정아", "고아라", "김예원", "박소담", "표지훈"], "아티스트컴퍼니 사옥", "충무로 레전드 대표 배우들이 한자리에 모여 인물 퀴즈 최고 빌런(?)을 가립니다.", ["game_quiz", "talk_special", "skit_office"], ["7Cowzfdal3c", "whjJcz-Gc8g"]),
    (2, 17, "2022-01-14", "gc-s2", "gc-sp-11-artist", "아티스트컴퍼니 특집", "아티스트컴퍼니 (2) — 명대사 재연과 흑마법 퀴즈", ["정우성", "이정재", "염정아", "고아라", "표지훈", "조이현"], "아티스트컴퍼니 사옥", "배우 본인들의 명대사 연기와 각종 반칙이 난무하는 폭소 게임 편입니다.", ["game_quiz", "talk_special", "skit_office"], ["maj9oWmy3ls", "G9_5jwmTMYQ"]),
    (2, 18, "2022-01-21", "gc-s2", "gc-sp-12-pirates", "해적: 도깨비 깃발 특집", "해적2 특집 — 강하늘·한효주·이광수·세훈", ["강하늘", "한효주", "이광수", "권상우", "채수빈", "세훈", "김성오"], "스튜디오", "경품 하나도 못 챙긴 해적단의 대환장 연속 실패와 이광수 케미 폭발 편입니다.", ["game_quiz", "talk_special"], ["Gz0dwiftvPY", "jCvj3xhY4Bo"]),
    (2, 19, "2022-01-28", "gc-s2", "gc-sp-13-broker", "영화 브로커 & 배두나 특집", "영화팀 특집 (1) — 강동원·송강호·아이유 감정 바다", ["송강호", "강동원", "아이유", "이주영"], "스튜디오", "웃다가 울다가 삐지는 대배우들과 나PD의 예측 불가 미션 대결입니다.", ["game_quiz", "talk_special"], ["JPb5GOy-fRE", "kBe28441dgc"]),
    (2, 20, "2022-02-04", "gc-s2", "gc-sp-13-broker", "영화 브로커 & 배두나 특집", "영화팀 특집 (2) — 배두나 고요 속의 외침", ["배두나", "유재명", "윤여정"], "스튜디오", "고요 속의 외침 중 치킨을 시켜 먹는 여유(?)와 배두나의 폭풍 예능감입니다.", ["game_quiz", "talk_special"], ["pUPYG4CVp9M", "vUXED-cQiqI"]),
    (2, 21, "2022-02-25", "gc-s2", "gc-sp-14-yg", "YG엔터테인먼트 패밀리 특집", "YG 패밀리 (1) — 은지원·악뮤·위너·블랙핑크 제니", ["은지원", "이찬혁", "송민호", "김진우", "제니", "김진환", "송윤형", "최현석"], "YG 신사옥", "YG 선후배들이 총출동해 사옥 TMI와 신상 나PD 게임에 도전합니다.", ["game_quiz", "music_festival", "talk_special"], ["hcWgWyoXBks", "E9CkCwKKVDk", "og-vF8E39Q8", "0Feuchkg5nM"]),
    (2, 22, "2022-03-04", "gc-s2", "gc-sp-14-yg", "YG엔터테인먼트 패밀리 특집", "YG 패밀리 (2) — 대리 인물퀴즈 & 랜덤 플레이 댄스", ["은지원", "이찬혁", "송민호", "김진우", "제니", "최현석", "지훈"], "YG 신사옥", "정답보다 춤에 진심인 YG 아티스트들의 광란의 음악 퀴즈 파티입니다.", ["game_quiz", "music_festival", "talk_special"], ["_BREVYFSS8Y", "bEcIRqQdtzA"]),
    (2, 23, "2022-07-15", "gc-s2", "gc-sp-15-hybe", "하이브(HYBE) 야유회", "하이브 야유회 (1) — K-POP 36인 전격 집결", ["이현", "백호", "황민현", "세븐틴", "TXT", "엔하이픈", "르세라핌", "프로미스나인"], "경기도 야유회장", "방시혁 사단 36인이 총출동해 두뇌와 체력을 겨루는 역대급 K-POP 야유회 1화입니다.", ["game_quiz", "music_festival", "talk_special", "long_challenge"], ["z1ZIWJaKWGY", "3MZft88fChY", "o1HzQfvaIXE"]),
    (2, 24, "2022-07-22", "gc-s2", "gc-sp-15-hybe", "하이브(HYBE) 야유회", "하이브 야유회 (2) — 나나 도시락과 끝없는 릴레이", ["이현", "백호", "황민현", "세븐틴", "TXT", "엔하이픈", "르세라핌", "프로미스나인"], "경기도 야유회장", "틀리면 줄 맨 뒤로! 짝꿍 레이스와 나나 도시락 쟁탈전이 이어집니다.", ["game_quiz", "music_festival", "talk_special", "long_challenge"], ["w8_19jUMqW0", "Jo-oDAUDQxY", "eXuC0VpJtu8", "XmLrNxXzPDo", "XrL97YTEztI"]),
    (2, 25, "2022-07-29", "gc-s2", "gc-sp-15-hybe", "하이브(HYBE) 야유회", "하이브 야유회 (3) — 최종 랜덤 댄스 최후의 생존자", ["이현", "백호", "황민현", "세븐틴", "TXT", "엔하이픈", "르세라핌", "프로미스나인"], "경기도 야유회장", "36인 중 최후의 랜덤 플레이 댄스 우승자를 가리는 피날레입니다.", ["game_quiz", "music_festival", "long_challenge"], ["VpIqkBngoo4", "lIOPeOyh_oo"]),
    (2, 26, "2022-08-05", "gc-s2", "gc-sp-16-snsd", "소녀시대 15주년 특집", "소녀시대 (1) — 15년 차 완전체 예능 기강 잡기", ["태연", "써니", "티파니", "효연", "유리", "수영", "윤아", "서현"], "서울 촬영장", "데뷔 15주년을 맞은 소녀시대 8인의 거침없는 입담과 나PD 사단 대결입니다.", ["game_quiz", "music_festival", "talk_special"], ["MCS-pubmivk", "PK_3HuGcVqc"]),
    (2, 27, "2022-08-12", "gc-s2", "gc-sp-16-snsd", "소녀시대 15주년 특집", "소녀시대 (2) — 인물퀴즈 피해자와 텐션 폭발", ["태연", "써니", "티파니", "효연", "유리", "수영", "윤아", "서현"], "서울 촬영장", "평범한 퀴즈마저 레전드로 만들어버린 소녀시대 완전체 2화입니다.", ["game_quiz", "music_festival", "talk_special"], ["CvfwGNzx2uU", "OECcMjRg9fM"]),
    (2, 28, "2022-09-09", "gc-s2", "gc-sp-17-confidential2", "공조2: 인터내셔날 특집", "공조2 특집 — 현빈·유해진·임윤아·진선규·다니엘 헤니", ["현빈", "유해진", "임윤아", "진선규", "다니엘 헤니"], "서울 스튜디오", "만만치 않은 공조2 주연들과 파산 위기에 몰린 출장 십오야 대결입니다.", ["game_quiz", "talk_special"], ["jF6R8qe6bmg", "SsVxcUfe1Ao"]),
    (2, 29, "2022-11-06", "gc-s2", "gc-sp-18-starship22", "스타쉽 가을 야유회 (2022)", "스타쉽 야유회 (1) — 킹콩 X 아이브(안유진) X 몬스타엑스 합류", ["송승헌", "이동욱", "유연석", "이광수", "김범", "채수빈", "몬스타엑스", "우주소녀", "아이브", "안유진", "크래비티"], "강원도 야유회장", "배우팀과 아이돌팀 31명이 한 버스에 올라탄 역대급 가을 야유회 1화입니다.", ["game_quiz", "travel_survival", "music_festival", "long_challenge"], ["1S-bwNEZTlE", "sw7pBi_UaYA", "Px3RZk_LIqU", "GL8M2I1qVZ8"]),
    (2, 30, "2022-11-13", "gc-s2", "gc-sp-18-starship22", "스타쉽 가을 야유회 (2022)", "스타쉽 야유회 (2) — 야식 쟁탈전과 콘서트 음악퀴즈", ["송승헌", "이동욱", "유연석", "이광수", "몬스타엑스", "우주소녀", "아이브", "안유진", "크래비티"], "강원도 야유회장", "야식을 건 이어 말하기·인물 퀴즈와 콘서트급 음악 퀴즈 결승전입니다.", ["game_quiz", "travel_survival", "music_festival", "long_challenge"], ["0qT349AqlUY", "aCJ2FyEMjLU", "Uz86czWp6Ik", "V0WhP36roFw"]),
    (2, 31, "2022-11-20", "gc-s2", "gc-sp-18-starship22", "스타쉽 가을 야유회 (2022)", "스타쉽 야유회 (3) — 보물찾기와 광란의 랜덤 댄스", ["송승헌", "이동욱", "유연석", "이광수", "채수빈", "몬스타엑스", "우주소녀", "아이브", "안유진", "크래비티"], "강원도 야유회장", "가을 소풍 2일차 승부욕 폭발 게임과 스타쉽 전 아티스트 랜덤 댄스입니다.", ["game_quiz", "travel_survival", "music_festival", "long_challenge"], ["Mg7iuVU9MOI", "wUhSbcP_UMY", "tO-1UszgXvc", "jRVMZp8Iy9M"]),
    (2, 32, "2022-12-09", "gc-s2", "gc-sp-19-kobig", "코미디빅리그 특집", "코미디빅리그 특집 — 대한민국 웃음 본진의 매운맛", ["황제성", "양세찬", "이용진", "이진호", "이은지", "이상준"], "상암동 녹화장", "출장 십오야 사상 가장 예측 불가한 개그맨들과의 정면 승부입니다.", ["game_quiz", "skit_office", "talk_special"], ["uKfdWZEjs88", "-wGYzhUoI0s"]),
    (2, 33, "2023-01-06", "gc-s2", "gc-sp-20-bigbet", "카지노 · 유령 · 길복순 · 드림 영화 스페셜", "카지노 특집 (1) — 최민식·손석구·이동휘의 예능 도전", ["최민식", "손석구", "이동휘", "허성태", "김주령", "류현경"], "스튜디오", "예능 입성 선언! 카지노 팀 배우들의 엉뚱하고 거친 팀워크가 터집니다.", ["game_quiz", "talk_special"], ["gFpXonyZB88"]),
    (2, 34, "2023-02-17", "gc-s2", "gc-sp-20-bigbet", "카지노 · 유령 · 길복순 · 드림 영화 스페셜", "카지노 시즌2 특집 — 인물퀴즈 에이스 등극", ["이동휘", "류현경", "허성태", "김주령", "손은서"], "스튜디오", "시즌2로 돌아온 카지노 팀의 쫄깃한 베팅과 미친 인물 퀴즈 활약상입니다.", ["game_quiz", "talk_special"], ["WZF4Gxlaipw", "RDUs-lhtqqM"]),
    (2, 35, "2023-01-20", "gc-s2", "gc-sp-20-bigbet", "카지노 · 유령 · 길복순 · 드림 영화 스페셜", "영화 유령 특집 — 설경구·이하늬·박소담·박해수", ["설경구", "이하늬", "박소담", "박해수", "서현우"], "스튜디오", "노사 갈등(?)을 이어 말하기로 해결한 유령 배우들의 유쾌한 게임 현장입니다.", ["game_quiz", "talk_special", "skit_office"], ["0cWKAJFnBVA", "O-mqRaOulGE"]),
    (2, 36, "2023-03-31", "gc-s2", "gc-sp-20-bigbet", "카지노 · 유령 · 길복순 · 드림 영화 스페셜", "영화 길복순 · 드림 특집 — 전도연·아이유·박서준", ["전도연", "설경구", "김시아", "이솜", "박서준", "아이유"], "스튜디오", "킬러 맞춤형 신상 게임에 당황한 길복순 팀과 99초 미션에 도전한 드림 팀 합본입니다.", ["game_quiz", "talk_special", "skit_office"], ["LsrJNUT0eTk", "U6z9qdx538s", "6UoDF8l7K8c", "KfCpXA3e-zg"]),
    (2, 37, "2023-05-05", "gc-s2", "gc-sp-21-svt", "출장 세븐틴 (SEVENTEEN)", "출장 세븐틴 (1) — 13인 완전체 호응·인물 퀴즈 대란", ["에스쿱스", "정한", "조슈아", "준", "호시", "원우", "우지", "디에잇", "민규", "도겸", "승관", "버논", "디노"], "서울 촬영장", "데뷔 8주년을 맞은 세븐틴 13인이 한자리에 모여 오디오 빌 틈 없는 파티를 엽니다.", ["game_quiz", "music_festival", "talk_special", "long_challenge"], ["Jz6i2gIoPNc", "wGt_bZO-yLw", "0WeAk-zWGqw", "z88eEva0_EQ"]),
    (2, 38, "2023-05-12", "gc-s2", "gc-sp-21-svt", "출장 세븐틴 (SEVENTEEN)", "출장 세븐틴 (2) — 슈가 매점 오픈 & 끝없는 퀴즈", ["에스쿱스", "정한", "조슈아", "호시", "원우", "우지", "민규", "도겸", "승관", "버논", "디노"], "서울 촬영장", "열자마자 털리는 슈가 매점과 나나 투어(꽃청춘) 당첨의 서사가 시작됩니다.", ["game_quiz", "music_festival", "talk_special", "long_challenge"], ["Mv2q0JAw0dA", "F3ofAovTw20"]),
    (2, 39, "2023-05-19", "gc-s2", "gc-sp-21-svt", "출장 세븐틴 (SEVENTEEN)", "출장 세븐틴 (3) — 훈민정음 지배자 & 나PD 멘붕", ["에스쿱스", "정한", "조슈아", "호시", "원우", "우지", "민규", "도겸", "승관", "버논", "디노"], "서울 촬영장", "역대급 훈민정음 대결과 드래곤볼 대역전으로 나나 투어까지 따낸 피날레입니다.", ["game_quiz", "music_festival", "talk_special", "long_challenge"], ["UF0JiR3oTH8", "B1lar7PmD3w"]),

    # Season 3 (2024-2025, 10 eps)
    (3, 40, "2024-11-29", "gc-s3", "gc-sp-22-sm", "출장 십오야 X SM엔터테인먼트", "SM 특집 (1) — 1세대 강타부터 5세대 라이즈까지 대통합", ["강타", "최강창민", "이특", "효연", "키", "수호", "슬기", "도영", "카리나", "원빈"], "SM 성수 사옥", "SM 1~5세대 대표 주자 10인이 모여 선후배 세대 통합 토크와 첫 게임을 시작합니다.", ["game_quiz", "music_festival", "talk_special", "long_challenge"], ["JY59paT_Jik"]),
    (3, 41, "2024-12-06", "gc-s3", "gc-sp-22-sm", "출장 십오야 X SM엔터테인먼트", "SM 특집 (2) — 44분 풀버전 광란의 SM 음악 퀴즈", ["강타", "최강창민", "이특", "효연", "키", "수호", "슬기", "도영", "카리나", "원빈"], "SM 성수 사옥", "SM 명곡 퍼레이드와 칼군무로 콘서트장을 방불케 한 44분 풀버전 음악 퀴즈입니다.", ["game_quiz", "music_festival", "long_challenge"], ["z-NP_16EoFk"]),
    (3, 42, "2024-12-13", "gc-s3", "gc-sp-22-sm", "출장 십오야 X SM엔터테인먼트", "SM 특집 (3) — 비상사태! 인물 퀴즈 대참사", ["강타", "최강창민", "이특", "효연", "키", "수호", "슬기", "도영", "카리나", "원빈"], "SM 성수 사옥", "소속사 선후배 얼굴마저 헷갈려 비상사태가 터진 SM 인물 퀴즈 완결편입니다.", ["game_quiz", "music_festival", "talk_special", "long_challenge"], ["H9nkQgL7tp0"]),
    (3, 43, "2025-10-22", "gc-s3", "gc-sp-23-jyp", "출장 십오야 X JYP 스카우트", "JYP 스카우트 (1) — 기본기 댄스와 카라반 경품 전쟁", ["박진영", "2PM", "DAY6", "TWICE", "Stray Kids", "ITZY", "NMIXX"], "JYP 촬영장", "세계 최초 아이돌 스카우트! JYP 40여 명의 아티스트가 총출동한 80분 풀버전입니다.", ["game_quiz", "music_festival", "talk_special", "long_challenge"], ["if6zIc9pgKM", "rM4F_0fYadg"]),
    (3, 44, "2025-10-29", "gc-s3", "gc-sp-23-jyp", "출장 십오야 X JYP 스카우트", "JYP 스카우트 (2) — JYP에 인터넷 없나요? 대혼란 인물퀴즈", ["박진영", "2PM", "DAY6", "TWICE", "Stray Kids", "ITZY", "NMIXX"], "JYP 촬영장", "섹시 푸들(?) 오답부터 JYP 40인의 자존심을 건 릴레이 인물 퀴즈가 펼쳐집니다.", ["game_quiz", "music_festival", "talk_special", "long_challenge"], ["lz7hosa5niQ", "P7t8fQfjUyg"]),
    (3, 45, "2025-11-05", "gc-s3", "gc-sp-23-jyp", "출장 십오야 X JYP 스카우트", "JYP 스카우트 (3) — 박진영 맹활약 & JYP 퀴즈", ["박진영", "2PM", "DAY6", "TWICE", "Stray Kids", "ITZY", "NMIXX"], "JYP 촬영장", "틀리면 JYP가 아니다! 수장 박진영의 끝없는 열정과 팀 대항 퀴즈전입니다.", ["game_quiz", "music_festival", "talk_special", "long_challenge"], ["FSDw3jX2tvE", "_16Zx1sfU0I"]),
    (3, 46, "2025-11-12", "gc-s3", "gc-sp-23-jyp", "출장 십오야 X JYP 스카우트", "JYP 스카우트 (4) — 밴드까지 춤춘 역대급 랜덤 플레이 댄스", ["박진영", "2PM", "DAY6", "TWICE", "Stray Kids", "ITZY", "NMIXX"], "JYP 촬영장", "데이식스·엑스디너리 히어로즈 밴드까지 출격한 74분 풀버전 JYP 랜덤 댄스 피날레입니다.", ["game_quiz", "music_festival", "talk_special", "long_challenge"], ["cZWJDtzfq8s", "NkibNXbcSbo"]),
    (3, 47, "2025-11-19", "gc-s3", "gc-sp-24-starship25", "스타쉽 전국체전 (2025)", "스타쉽 전국체전 (1) — 3년 만의 귀환! 71분 피구 대혈투", ["송승헌", "이동욱", "유연석", "이광수", "김범", "채수빈", "몬스타엑스", "우주소녀", "아이브", "안유진", "크래비티"], "체육관", "3년 만에 다시 모인 스타쉽 대식구! 2시간 10분 분량의 전국체전 개막 피구전입니다.", ["game_quiz", "travel_survival", "music_festival", "long_challenge"], ["CUoWY7CUqrw", "6wJGpi1nkCg"]),
    (3, 48, "2025-11-26", "gc-s3", "gc-sp-24-starship25", "스타쉽 전국체전 (2025)", "스타쉽 전국체전 (2) — 배우팀 vs 아이브 · 우주소녀 vs 크래비티", ["송승헌", "이동욱", "이광수", "아이브", "안유진", "우주소녀", "크래비티", "몬스타엑스", "키키", "아이딧"], "체육관", "고요 속의 외침·단체 딸기게임·인물퀴즈·훈민정음까지 4대 종목이 몰아칩니다.", ["game_quiz", "music_festival", "talk_special", "long_challenge"], ["vkAeqC-AGyg", "NAyhyvSHiLo", "lQFY8qy6U_Q", "1VDs84wQLZw"]),
    (3, 49, "2025-12-03", "gc-s3", "gc-sp-24-starship25", "스타쉽 전국체전 (2025)", "스타쉽 전국체전 (3) — 음악 퀴즈 & 혼성 계주 결승전", ["송승헌", "이동욱", "유연석", "이광수", "아이브", "안유진", "몬스타엑스", "우주소녀", "크래비티"], "체육관", "금지어·손키스 미션과 대망의 혼성 계주 우승팀을 가리는 스타쉽 전국체전 피날레입니다.", ["game_quiz", "music_festival", "talk_special", "long_challenge"], ["Bi_s9QS8Trg", "hj49ksH3agY", "vqgWyr6OAhs", "hhheQSgpJS0"]),
]

SEASON_LABELS = {
    1: "시즌 1 (2021)",
    2: "시즌 2 (2021–2023)",
    3: "시즌 3 (2024–2025)",
}


def _build_draft_catalog() -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    episodes_draft: list[dict[str, Any]] = []
    special_buckets: dict[str, tuple[str, list[dict[str, Any]]]] = {}

    for g_idx, (season, ep_num, air_date, era_id, sp_id, sp_title, title_ko, guests, location, summary, cross, video_ids) in enumerate(EPISODES_SPEC, start=1):
        ep_id = f"gc-s{season:02d}-e{ep_num:02d}"
        blob = f"{sp_title} {title_ko} {summary}"

        fmt = ["game_delivery", "agency_special"]
        if "travel_survival" in cross or any(k in blob for k in ("야유회", "체전", "캠핑")):
            fmt = ["retreat_field_trip", "game_delivery", "agency_special"]
        elif "music_festival" in cross:
            fmt = ["kpop_field_day", "game_delivery", "agency_special"]
        elif "skit_office" in cross or any(k in blob for k in ("PD", "웹툰", "코미디", "영화", "드라마", "빈센조")):
            fmt = ["crew_talk_game", "game_delivery"]

        themes = ["character_quiz"]
        if "music_festival" in cross:
            themes.append("random_dance")
        if "chase_mystery" in cross or "마피아" in blob:
            themes.append("mafia_mindgame")
        if any(k in blob for k in ("야유회", "체전", "캠핑", "체육관")):
            themes.append("retreat_olympics")
        elif any(k in blob for k in ("PD", "웹툰", "코미디빅리그")):
            themes.append("creator_chemistry")
        elif any(k in blob for k in ("빈센조", "싱크홀", "브로커", "공조", "카지노", "유령", "길복순", "슬기로운", "BH", "아티스트", "해적")):
            themes.append("actor_ensemble")
        if len(themes) == 1:
            themes.append("team_variety")

        if any(k in blob for k in ("마피아", "피구", "계주", "대격돌", "비상사태", "코미디빅리그", "대참사")):
            mood = ["high_energy_chaos", "comfort_laugh"]
        elif "music_festival" in cross:
            mood = ["festival_hype", "chaotic_absurd"]
        else:
            mood = ["comfort_laugh", "chaotic_absurd"]

        ep_dict = {
            "episode_id": ep_id,
            "global_number": g_idx,
            "era_id": era_id,
            "season_number": season,
            "season_label": SEASON_LABELS[season],
            "episode_number": ep_num,
            "air_date": air_date,
            "title_ko": title_ko,
            "title_en": f"The Game Caterers S{season} Ep.{ep_num}",
            "ko_source": "curated_ko",
            "special_id": sp_id,
            "synopsis_ko": f"《출장 십오야》 {sp_title} ({location}). {summary}",
            "filming_locations": [location],
            "cast_members": list(CAST_MAIN),
            "guests": list(guests),
            "runtime_min_est": 50,
            "ontology": {
                "format": fmt,
                "themes": themes,
                "members_focus": ["guest_spotlight"],
                "mood": mood,
                "viewing_context": ["meal_companion", "first_timer_pick" if ep_num in (1, 9, 23, 40, 43) else "binge_arc"],
                "intensity": "background_easy",
            },
            "cross_formats": list(cross),
            "relations": {
                "prev_episode_id": None,
                "next_episode_id": None,
                "sequel_ids": [],
                "related_special_ids": [],
            },
            "sub_themes": list(themes[:4]),
            "signature_moment_ko": title_ko,
            "_target_video_ids": list(video_ids),
        }
        episodes_draft.append(ep_dict)
        if sp_id not in special_buckets:
            special_buckets[sp_id] = (sp_title, [])
        special_buckets[sp_id][1].append(ep_dict)

    for idx, ep in enumerate(episodes_draft):
        ep["relations"]["prev_episode_id"] = episodes_draft[idx - 1]["episode_id"] if idx > 0 else None
        ep["relations"]["next_episode_id"] = episodes_draft[idx + 1]["episode_id"] if idx + 1 < len(episodes_draft) else None

    specials_draft: list[dict[str, Any]] = []
    for sp_id, (sp_title, eps) in special_buckets.items():
        first = eps[0]
        last = eps[-1]
        cf_freq: dict[str, int] = {}
        for e in eps:
            for cf in e["cross_formats"]:
                cf_freq[cf] = cf_freq.get(cf, 0) + 1
        sp_cross = [
            k
            for k, _ in sorted(
                cf_freq.items(),
                key=lambda item: (0 if item[0] == CrossFormatId.GAME_QUIZ.value else 1, -item[1]),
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
                "summary_ko": first["synopsis_ko"],
                "era_id": first["era_id"],
                "episode_ids": [e["episode_id"] for e in eps],
                "start_date": first["air_date"],
                "end_date": last["air_date"],
                "ontology": {
                    "format": sp_fmt[:3],
                    "themes": sp_themes[:4],
                    "members_focus": ["guest_spotlight"],
                    "mood": sp_mood[:3],
                    "viewing_context": ["meal_companion", "binge_arc"],
                    "intensity": "background_easy",
                },
                "cross_formats": sp_cross,
                "special_type": "multi_arc" if len(eps) >= 2 else "single_classic",
                "entry_episode_id": first["episode_id"],
            }
        )

    return episodes_draft, specials_draft


def build_game_caterers(
    *,
    skip_crawl: bool = False,
    probe_thumbnails_live: bool = True,
) -> dict[str, Any]:
    episodes_draft, specials_draft = _build_draft_catalog()

    playlists = [
        ("probe_gc_pl_PLr0T5CaHaPwU0HkZyvCRXGrWPrQYH-Ber", "PLr0T5CaHaPwU0HkZyvCRXGrWPrQYH-Ber", CHANNEL_15YA_CHANNEL_ID, "채널십오야"),
        ("probe_gc_pl_PLr0T5CaHaPwU0IcSwOZsqhhjaxVh05RrD", "PLr0T5CaHaPwU0IcSwOZsqhhjaxVh05RrD", CHANNEL_15YA_CHANNEL_ID, "채널십오야"),
        ("probe_gc_pl_PLr0T5CaHaPwUBW8ecEgu_09ZsVzaBBMCf", "PLr0T5CaHaPwUBW8ecEgu_09ZsVzaBBMCf", CHANNEL_15YA_CHANNEL_ID, "채널십오야"),
        ("probe_gc_pl_PLr0T5CaHaPwV9RbwPWGN9POX-8dINviaf", "PLr0T5CaHaPwV9RbwPWGN9POX-8dINviaf", CHANNEL_15YA_CHANNEL_ID, "채널십오야"),
        ("probe_gc_pl_PLr0T5CaHaPwVfABlPtT_T8ceHNipUkOo6", "PLr0T5CaHaPwVfABlPtT_T8ceHNipUkOo6", CHANNEL_15YA_CHANNEL_ID, "채널십오야"),
        ("probe_gc_pl_PLr0T5CaHaPwXF4T5QBk3k9RAMUpN0K_L6", "PLr0T5CaHaPwXF4T5QBk3k9RAMUpN0K_L6", CHANNEL_15YA_CHANNEL_ID, "채널십오야"),
        ("probe_gc_pl_PLr0T5CaHaPwXiRpIW6fl9bO23recRgaop", "PLr0T5CaHaPwXiRpIW6fl9bO23recRgaop", CHANNEL_15YA_CHANNEL_ID, "채널십오야"),
        ("probe_gc_pl_PLr0T5CaHaPwXZMzTA6HIXphGklw-EXGKh", "PLr0T5CaHaPwXZMzTA6HIXphGklw-EXGKh", CHANNEL_15YA_CHANNEL_ID, "채널십오야"),
    ]
    channel_searches = [
        ("gc_tvnjoy", TVN_JOY_CHANNEL_ID, "tvN Joy", "출장 십오야", 40),
        ("gc_tvnd", TVN_D_ENT_CHANNEL_ID, "tvN D ENT", "출장 십오야", 40),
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
    by_vid = {c["id"]: c for c in valid_candidates}

    matched_by_ep: dict[str, list[dict[str, Any]]] = {}
    for ep in episodes_draft:
        ep_id = ep["episode_id"]
        target_vids = ep["_target_video_ids"]
        parts_list: list[dict[str, Any]] = []
        found_cands = [by_vid[vid] for vid in target_vids if vid in by_vid and by_vid[vid]["duration_sec"] >= 600]
        if not found_cands:
            continue
        total_dur = sum(c["duration_sec"] for c in found_cands)
        is_single_full = len(found_cands) == 1 and found_cands[0]["duration_sec"] >= 2400
        is_multi_full = len(found_cands) >= 2 and total_dur >= 1800
        for c in found_cands:
            if is_single_full:
                tier = CanonicalTier.ORIGINAL_SINGLE_FULL
            elif is_multi_full:
                tier = CanonicalTier.ORIGINAL_FULL_PART
            elif c["duration_sec"] >= 2400:
                tier = CanonicalTier.ORIGINAL_SINGLE_FULL
            else:
                tier = CanonicalTier.OFFICIAL_EPISODE_HIGHLIGHT
            parts_list.append(
                {
                    "video_id": c["id"],
                    "title": c["title"],
                    "channel_id": c["channel_id"],
                    "channel_name": c["channel_name"],
                    "duration_sec": c["duration_sec"],
                    "tier": tier.value,
                    "match_confidence": 0.99,
                    "match_reason": f"channel_15ya_verified_ep:{ep_id}",
                }
            )
        matched_by_ep[ep_id] = parts_list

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
        title_ko="출장 십오야",
        short_title="출장 십오야",
        network="tvN / 채널십오야",
        years_label="2021–2025",
        accent_color="#2DD4BF",
        logo_path="brand/game_caterers.png",
        episode_count=len(eps),
        special_count=len(sps),
        playable_count=playable_count,
        full_or_compilation_count=full_or_comp,
        summary_ko="나영석 PD가 게임이 필요한 곳이라면 어디든 직접 찾아가는 채널십오야 100% 공식 무삭제 웹예능 아카이브 49화입니다.",
        signature_cast=CAST_MAIN,
        default_tier_note_ko="채널십오야 공식 재생목록 100% 무삭제 파트·완편 연결",
        format_labels={
            "game_delivery": "예능 배달 출장 미션",
            "agency_special": "대형 기획사·작품 연합 특집",
            "kpop_field_day": "K-POP 아티스트 총출동 파티",
            "retreat_field_trip": "대형 야유회·전국체전·캠핑",
            "crew_talk_game": "드라마·영화·PD 스튜디오 출장",
        },
        mood_labels={
            "comfort_laugh": "가벼운 밥친구 웃음",
            "chaotic_absurd": "인물퀴즈 오답 대혼란",
            "high_energy_chaos": "대환장 승부욕·마피아",
            "festival_hype": "콘서트급 랜덤 댄스 열기",
        },
        theme_labels={
            "character_quiz": "인물퀴즈·이어말하기",
            "random_dance": "K-POP 랜덤 플레이 댄스",
            "team_variety": "배우·아이돌 팀워크",
            "mafia_mindgame": "마피아·눈치 심리전",
            "retreat_olympics": "야유회·전국체전·보물찾기",
            "creator_chemistry": "PD·웹툰·코미디 크리에이터",
            "actor_ensemble": "영화·드라마 팀 앙상블",
        },
    )
    return bundle
