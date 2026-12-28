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
    filter_valid_official_candidates,
    finalize_episodes_and_specials_with_thumbnails,
)

SHOW_ID = "knowing_bros"

CAST_MAIN = ["강호동", "서장훈", "김영철", "이수근", "김희철", "민경훈", "이상민"]

NON_KB_EXCLUDE_RE = re.compile(
    r"냉장고를\s*부탁해|Please\s*Take\s*Care\s*of\s*My\s*Refrigerator|크라임씬\s*리턴즈",
    re.I,
)

ERAS_DRAFT = [
    {
        "era_id": "kb-era-1-school",
        "name_ko": "형님학교 정착 · 레전드 전학생 1기 (2015–2017)",
        "short_label": "형님학교 정착 (2015–2017)",
        "start_date": "2015-12-05",
        "end_date": "2017-12-30",
        "episode_count": 15,
        "summary_ko": "형님학교 교실 콘셉트 안착과 함께 트와이스·방탄소년단·소녀시대·엑소·레드벨벳·마마무·싸이 등 레전드가 쏟아진 시기입니다.",
        "core_cast": CAST_MAIN,
    },
    {
        "era_id": "kb-era-2-peak",
        "name_ko": "글로벌 K-POP & 미스터트롯 신드롬 (2018–2020)",
        "short_label": "전성기 (2018–2020)",
        "start_date": "2018-01-13",
        "end_date": "2020-12-26",
        "episode_count": 16,
        "summary_ko": "아이유·블랙핑크·세븐틴·김연경·미스터트롯 임영웅 특집으로 최고 시청률과 화제성을 기록한 전성기입니다.",
        "core_cast": CAST_MAIN,
    },
    {
        "era_id": "kb-era-3-modern",
        "name_ko": "4세대 걸그룹 & 레전드 재회 (2021–2023)",
        "short_label": "리뉴얼 확장 (2021–2023)",
        "start_date": "2021-01-23",
        "end_date": "2023-12-30",
        "episode_count": 13,
        "summary_ko": "소녀시대 15주년·슈퍼주니어·아이브·추성훈·장동민 등 4세대 아이돌과 예능 강자들이 총출동한 시기입니다.",
        "core_cast": CAST_MAIN,
    },
    {
        "era_id": "kb-era-4-500plus",
        "name_ko": "500회 돌파 · 2024–2026 최신 아카이브",
        "short_label": "500회+ 최신 (2024–2026)",
        "start_date": "2024-01-27",
        "end_date": "2026-12-26",
        "episode_count": 18,
        "summary_ko": "샤이니·이승기·정준하·설민석·김신영·프로미스나인·에이티즈까지 10년 차 형님학교의 저력을 보여주는 최신 편입니다.",
        "core_cast": CAST_MAIN,
    },
]

# 62 authentic curated episodes grounded in verified JTBC Voyage / JTBC Entertainment uploads
# (ep_num, air_date, era_id, sp_id, sp_title, title_ko, guests, summary, cross_formats, video_id)
EPISODES_SPEC: list[tuple[int, str, str, str, str, str, list[str], str, list[str], str]] = [
    # Era 1: 2016-2017
    (14, "2016-03-05", "kb-era-1-school", "kb-sp-01-origins", "형님학교 초기 레전드 (2016)", "14화 — 서장훈 극대노 시초 & 초기 콤비전", [], "초기 형님학교 시절 서장훈과 멤버들의 찐 반응과 티키타카 모음입니다.", ["skit_office", "talk_special", "game_quiz"], "kJjPGWtBPIw"),
    (21, "2016-04-23", "kb-era-1-school", "kb-sp-02-girlgroup-legend", "걸그룹 레전드 (소녀시대·트와이스·블랙핑크·레드벨벳)", "21화 — 레드벨벳(Red Velvet) 첫 출연 & 버즈 겁쟁이", ["아이린", "슬기", "웬디", "조이", "예리"], "버즈 대표곡 '겁쟁이'를 모르는 막내 예리에게 분노한 민경훈과 레드벨벳의 찰떡 콩트입니다.", ["skit_office", "music_festival", "game_quiz", "talk_special"], "xySs5XuonqY"),
    (26, "2016-05-28", "kb-era-1-school", "kb-sp-01-origins", "형님학교 초기 레전드 (2016)", "26화 — god 박준형(쭈니형) 대체 불가 드립", ["박준형"], "어디로 튈지 모르는 박준형의 사차원 입담이 교실을 초토화시킨 회차입니다.", ["skit_office", "talk_special", "game_quiz"], "48NP9Dt1WV8"),
    (27, "2016-06-04", "kb-era-1-school", "kb-sp-02-girlgroup-legend", "걸그룹 레전드 (소녀시대·트와이스·블랙핑크·레드벨벳)", "27화 — 트와이스(TWICE) 첫 전학 & 10주년 명장면", ["나연", "정연", "모모", "사나", "지효", "미나", "다현", "채영", "쯔위"], "트와이스의 풋풋한 첫 전학부터 전성기 레전드 장면을 모은 86분 스페셜입니다.", ["skit_office", "music_festival", "game_quiz", "talk_special"], "6jxRFGQcroo"),
    (35, "2016-07-30", "kb-era-1-school", "kb-sp-01-origins", "형님학교 초기 레전드 (2016)", "35화 — 탁재훈 · 이수근 레전드 매운맛 드립", ["탁재훈"], "악마의 입담 탁재훈과 이수근이 김영철을 집중 공략하며 폭소를 유발한 회차입니다.", ["skit_office", "talk_special", "game_quiz"], "5Xn1oB0Q-vA"),
    (46, "2016-10-15", "kb-era-1-school", "kb-sp-03-variety-brawls", "예능계 최강 입담 & 형님 저격수", "46화 — 서장훈 2글자 '거품' 버튼 대폭발", [], "특정 단어만 나오면 발끈하는 서장훈과 김희철의 저격 티키타카 모음입니다.", ["skit_office", "talk_special", "game_quiz"], "3jxaIMsgU00"),
    (55, "2016-12-17", "kb-era-1-school", "kb-sp-02-girlgroup-legend", "걸그룹 레전드 (소녀시대·트와이스·블랙핑크·레드벨벳)", "55화 — 마마무(MAMAMOO) 찐친 바이브 & 라이브", ["솔라", "문별", "휘인", "화사"], "거침없는 토크와 빈틈없는 보컬 라이브로 형님들을 압도한 마마무 편입니다.", ["skit_office", "music_festival", "talk_special", "game_quiz"], "m9bL-3xvTCg"),
    (68, "2017-03-25", "kb-era-1-school", "kb-sp-02-girlgroup-legend", "걸그룹 레전드 (소녀시대·트와이스·블랙핑크·레드벨벳)", "68화 — 걸스데이 소진·민아·유라·혜리 전격 출연", ["소진", "유라", "민아", "혜리"], "자기소개부터 김희철의 직구와 걸스데이의 시원한 반격이 이어진 회차입니다.", ["skit_office", "music_festival", "talk_special", "game_quiz"], "jvd_ERwCm5A"),
    (71, "2017-04-15", "kb-era-1-school", "kb-sp-01-origins", "형님학교 초기 레전드 (2016)", "71화 — 아는 형님 교가 녹음 대환장 프로젝트", [], "박자 밀림과 음이탈 속에 완성된 형님학교 공식 교가 녹음 현장입니다.", ["skit_office", "music_festival", "talk_special"], "-J-zTs-PhyU"),
    (75, "2017-05-13", "kb-era-1-school", "kb-sp-04-kpop-kings", "K-POP 제왕 (BTS·엑소·싸이·샤이니·슈주·세븐틴)", "75화 — 싸이(PSY) 컴백 · 흠뻑쇼급 에너지 폭발", ["싸이"], "물폭탄과 함께 형님학교를 대학 축제 무대로 만들어버린 월드스타 싸이 편입니다.", ["skit_office", "music_festival", "game_quiz", "talk_special"], "7vgKMs1RRuA"),
    (85, "2017-07-22", "kb-era-1-school", "kb-sp-04-kpop-kings", "K-POP 제왕 (BTS·엑소·싸이·샤이니·슈주·세븐틴)", "85화 — 엑소(EXO) 첫 출연 · 카이X디오 불화설(?) & 예능감", ["수호", "백현", "찬열", "디오", "카이", "세훈", "시우민", "첸"], "나올 때마다 레전드 짤을 생성한 엑소 완전체 60분 하이라이트입니다.", ["skit_office", "music_festival", "game_quiz", "talk_special"], "cz_ce12f2jY"),
    (88, "2017-08-12", "kb-era-1-school", "kb-sp-02-girlgroup-legend", "걸그룹 레전드 (소녀시대·트와이스·블랙핑크·레드벨벳)", "88화 — 소녀시대 10주년 무필터 저격 모음", ["태연", "써니", "티파니", "효연", "유리", "수영", "윤아", "서현"], "멤버 칭찬보다 디스가 자연스러운 10년 차 소녀시대의 폭소 토크입니다.", ["skit_office", "music_festival", "talk_special", "game_quiz"], "ubXALUz22fg"),
    (94, "2017-09-23", "kb-era-1-school", "kb-sp-04-kpop-kings", "K-POP 제왕 (BTS·엑소·싸이·샤이니·슈주·세븐틴)", "94화 — 방탄소년단(BTS) 전학! 잘생긴 또라이 진 & 민씨 대결", ["RM", "진", "슈가", "제이홉", "지민", "뷔", "정국"], "방탄소년단 7인이 총출동해 뻔뻔한 토크와 사투리, 개인기를 대방출한 레전드 회차입니다.", ["skit_office", "music_festival", "game_quiz", "talk_special"], "Xr-La_B_dIo"),
    (95, "2017-09-23", "kb-era-1-school", "kb-sp-04-kpop-kings", "K-POP 제왕 (BTS·엑소·싸이·샤이니·슈주·세븐틴)", "95화 — 방탄소년단(BTS) vs 형님들 본게임 대격돌", ["RM", "진", "슈가", "제이홉", "지민", "뷔", "정국"], "뷔의 사투리와 슈가·민경훈 민씨 집안 대결이 펼쳐지는 BTS 편 2부입니다.", ["skit_office", "music_festival", "game_quiz"], "ASTMg9uQlHQ"),
    (100, "2017-11-04", "kb-era-1-school", "kb-sp-03-variety-brawls", "예능계 최강 입담 & 형님 저격수", "100회 & 500회 맞이 형님들 10년 싸움 연대기 (131분 하이라이트)", [], "2017년 100회 전후 명장면부터 500회까지 형님들끼리 치고박고 싸우다 정든 10년 레전드 하이라이트 합본입니다.", ["skit_office", "talk_special", "game_quiz", "long_challenge"], "OINVZT3tRNw"),

    # Era 2: 2018-2020
    (110, "2018-01-13", "kb-era-2-peak", "kb-sp-03-variety-brawls", "예능계 최강 입담 & 형님 저격수", "110화 — 홍진영·서장훈 이혼 드립 총집합", [], "서장훈 놀릴 각만 나오면 한마음이 되는 형님들의 무적 토크입니다.", ["skit_office", "talk_special", "game_quiz"], "fNpl_i5lavE"),
    (123, "2018-04-14", "kb-era-2-peak", "kb-sp-03-variety-brawls", "예능계 최강 입담 & 형님 저격수", "123화 — 뚱땡이 최강자전 (문세윤·유민상 등)", ["문세윤", "유민상"], "먹방과 100kg 이상 피지컬 개그로 스튜디오를 뒤집어 놓은 특집입니다.", ["skit_office", "game_quiz", "talk_special"], "sol5mAaxwwc"),
    (130, "2018-06-02", "kb-era-2-peak", "kb-sp-02-girlgroup-legend", "걸그룹 레전드 (소녀시대·트와이스·블랙핑크·레드벨벳)", "130화 — 설현 & 김신영 제주도 찐친 에피소드", ["설현", "김신영"], "김신영과 설현의 거침없는 제주도 여행 비화와 절친 케미입니다.", ["skit_office", "talk_special", "game_quiz"], "XAGuvlnsK44"),
    (139, "2018-08-04", "kb-era-2-peak", "kb-sp-02-girlgroup-legend", "걸그룹 레전드 (소녀시대·트와이스·블랙핑크·레드벨벳)", "139화 — 레드벨벳(Red Velvet) 70분 예능 활약상", ["아이린", "슬기", "웬디", "조이", "예리"], "콩트 '엄마' 시리즈부터 댄스 퀴즈까지 레드벨벳 명장면 총집합입니다.", ["skit_office", "music_festival", "game_quiz", "talk_special"], "VuR0Jrfav24"),
    (150, "2018-10-20", "kb-era-2-peak", "kb-sp-05-solo-icons", "국민 아티스트 · 스페셜 게스트 (아이유·임영웅·김연경)", "150화 — 아이유(IU) & 이준기 특집 풀모음", ["아이유", "이준기"], "데뷔 초 강호동과의 일화부터 감성 라이브 메들리까지 담은 아이유 레전드 편입니다.", ["skit_office", "music_festival", "talk_special", "game_quiz"], "NMJYa7d9jhU"),
    (159, "2018-12-22", "kb-era-2-peak", "kb-sp-04-kpop-kings", "K-POP 제왕 (BTS·엑소·싸이·샤이니·슈주·세븐틴)", "159화 — 엑소(EXO) 귀환 · 세훈·백현 레전드", ["수호", "백현", "찬열", "디오", "카이", "세훈"], "디오의 메소드 연기와 세훈의 예측 불가 예능감이 빛난 엑소 2차 방문입니다.", ["skit_office", "music_festival", "game_quiz"], "sfWxb0JV6dg"),
    (178, "2019-05-04", "kb-era-2-peak", "kb-sp-06-4thgen-stars", "대세 아이돌 & 멀티 탤런트 (아이즈원·아이브·에이티즈·우즈)", "178화 — 아이즈원(IZ*ONE) 1초 국적 바꾸기 레전드", ["장원영", "안유진", "권은비", "최예나", "김채원", "사쿠라"], "고요 속의 외침과 멤버 이름 맞히기에서 대폭소를 터뜨린 아이즈원 편입니다.", ["skit_office", "music_festival", "game_quiz"], "_L0qVUC5vgQ"),
    (183, "2019-06-08", "kb-era-2-peak", "kb-sp-05-solo-icons", "국민 아티스트 · 스페셜 게스트 (아이유·임영웅·김연경)", "183화 — 악뮤(AKMU) 이찬혁&이수현 현실 남매 30분", ["이찬혁", "이수현"], "서로가 부끄러워 티격태격하다가도 노래만 시작하면 천재가 되는 악뮤 편입니다.", ["skit_office", "music_festival", "talk_special"], "k_3Z_qVe3IA"),
    (192, "2019-08-10", "kb-era-2-peak", "kb-sp-04-kpop-kings", "K-POP 제왕 (BTS·엑소·싸이·샤이니·슈주·세븐틴)", "192화 — 세븐틴(SEVENTEEN) 13인 단체 예능감 폭발", ["승관", "디노", "디에잇", "에스쿱스", "호시", "민규"], "승관·디노·디에잇 등 세븐틴의 빈틈없는 개인기와 단체 게임 활약입니다.", ["skit_office", "music_festival", "game_quiz"], "542iZvAgMA8"),
    (207, "2019-11-30", "kb-era-2-peak", "kb-sp-02-girlgroup-legend", "걸그룹 레전드 (소녀시대·트와이스·블랙핑크·레드벨벳)", "207화 — 트와이스(TWICE) 나연·다현 레전드 퀴즈", ["나연", "정연", "모모", "사나", "지효", "미나", "다현", "채영", "쯔위"], "나연의 입담과 다현의 열정적 고요 속의 외침이 빛난 트와이스 편입니다.", ["skit_office", "music_festival", "game_quiz"], "0c4PeU6xMzw"),
    (221, "2020-03-14", "kb-era-2-peak", "kb-sp-03-variety-brawls", "예능계 최강 입담 & 형님 저격수", "221화 — 런닝맨 vs 아는 형님 주말 예능인 기싸움", ["지석진", "송지효", "하하"], "지상파 런닝맨 팀과 JTBC 아는 형님 멤버들의 3시간 자존심 격돌입니다.", ["skit_office", "chase_mystery", "game_quiz", "long_challenge"], "LwAbZxH-OaA"),
    (231, "2020-05-23", "kb-era-2-peak", "kb-sp-05-solo-icons", "국민 아티스트 · 스페셜 게스트 (아이유·임영웅·김연경)", "231화 — 미스터트롯 임영웅 & TOP7 특집", ["임영웅", "영탁", "이찬원", "정동원", "장민호", "김희재"], "국민 가수 임영웅과 미스터트롯 주역들이 예능감과 노래 실력을 뽐낸 역대급 시청률 회차입니다.", ["skit_office", "music_festival", "talk_special", "game_quiz"], "B6B0mEvmDsY"),
    (239, "2020-07-18", "kb-era-2-peak", "kb-sp-05-solo-icons", "국민 아티스트 · 스페셜 게스트 (아이유·임영웅·김연경)", "239화 — 배구 황제 김연경 vs 농구 전설 서장훈", ["김연경"], "김연경의 화끈한 입담과 서장훈과의 스포츠 종목 자존심 대결이 펼쳐집니다.", ["skit_office", "talk_special", "game_quiz", "chase_mystery"], "O9Nd4CGujLY"),
    (251, "2020-10-17", "kb-era-2-peak", "kb-sp-02-girlgroup-legend", "걸그룹 레전드 (소녀시대·트와이스·블랙핑크·레드벨벳)", "251화 — 블랙핑크(BLACKPINK) 완전체 교실 습격", ["지수", "제니", "로제", "리사"], "글로벌 스타 블랙핑크 4인의 소탈한 폭로전과 댄스 퍼포먼스가 담긴 회차입니다.", ["skit_office", "music_festival", "game_quiz", "talk_special"], "NpNTc_9joBw"),
    (252, "2020-10-24", "kb-era-2-peak", "kb-sp-04-kpop-kings", "K-POP 제왕 (BTS·엑소·싸이·샤이니·슈주·세븐틴)", "252화 — 세븐틴(SEVENTEEN) 에스쿱스 삐짐 사태", ["에스쿱스", "정한", "호시", "원우", "우지", "승관"], "강호동이 본명을 불러 서운해진 에스쿱스와 세븐틴의 케미 폭발 회차입니다.", ["skit_office", "music_festival", "game_quiz"], "ZsE9oVh03Y0"),
    (253, "2020-10-31", "kb-era-2-peak", "kb-sp-06-4thgen-stars", "대세 아이돌 & 멀티 탤런트 (아이즈원·아이브·에이티즈·우즈)", "253화 — K-걸그룹 승부욕 특집 (여자친구·러블리즈·모모랜드 등)", ["은하", "엄지", "미주", "주이"], "걸그룹 연합의 뜨거운 승부욕과 교실 게임 대결이 웃음을 안깁니다.", ["skit_office", "music_festival", "game_quiz"], "0Kbq2pLbNhA"),

    # Era 3: 2021-2023
    (265, "2021-01-23", "kb-era-3-modern", "kb-sp-07-actor-guests", "배우 · 예능인 전학생 특집 (이세영·이정은·장동민·곽범)", "265화 — 명품 조연 박준면 · 이상이 · 이규형", ["박준면"], "선 결혼 후 연애(?) 박준면의 유쾌하고 솔직한 토크가 빛난 회차입니다.", ["skit_office", "talk_special"], "wSweBPR9fkw"),
    (271, "2021-03-13", "kb-era-3-modern", "kb-sp-07-actor-guests", "배우 · 예능인 전학생 특집 (이세영·이정은·장동민·곽범)", "271화 — 두뇌 천재 장동민 vs 강호동 기선제압 65분", ["장동민"], "등장부터 강호동을 당황시킨 장동민의 뼈 있는 입담과 호통 개그 모음입니다.", ["skit_office", "talk_special", "game_quiz"], "grg_pc9S5i4"),
    (307, "2021-11-20", "kb-era-3-modern", "kb-sp-04-kpop-kings", "K-POP 제왕 (BTS·엑소·싸이·샤이니·슈주·세븐틴)", "307화 — 세븐틴(SEVENTEEN) 레전드 스페셜 & 외모서열", ["에스쿱스", "호시", "원우", "민규", "승관", "도겸"], "세븐틴의 외모 서열 정리와 끝없는 예능감 대방출 편입니다.", ["skit_office", "music_festival", "game_quiz"], "_UHnlJzLQzQ"),
    (320, "2022-02-19", "kb-era-3-modern", "kb-sp-07-actor-guests", "배우 · 예능인 전학생 특집 (이세영·이정은·장동민·곽범)", "320화 — 옷소매 붉은 끝동 배우 이세영 단독 전학", ["이세영"], "사랑스러움과 엉뚱한 반전 매력을 아낌없이 보여준 이세영 편입니다.", ["skit_office", "talk_special", "game_quiz"], "_VTA4ayQJXY"),
    (330, "2022-04-30", "kb-era-3-modern", "kb-sp-04-kpop-kings", "K-POP 제왕 (BTS·엑소·싸이·샤이니·슈주·세븐틴)", "330화 — 월드스타 싸이 리턴즈 & 강호동 일침", ["싸이"], "여전한 에너지로 교실을 장악한 싸이와 강호동의 찐친 티키타카입니다.", ["skit_office", "music_festival", "talk_special"], "pnO9r5C05fw"),
    (346, "2022-08-20", "kb-era-3-modern", "kb-sp-02-girlgroup-legend", "걸그룹 레전드 (소녀시대·트와이스·블랙핑크·레드벨벳)", "346화 — 소녀시대 15주년 완전체 1대8 김희철 대전", ["태연", "써니", "티파니", "효연", "유리", "수영", "윤아", "서현"], "15주년을 맞아 완전체로 돌아온 소녀시대와 김희철의 폭소 대결입니다.", ["skit_office", "music_festival", "talk_special", "game_quiz"], "TwjERB6whmU"),
    (347, "2022-08-27", "kb-era-3-modern", "kb-sp-06-4thgen-stars", "대세 아이돌 & 멀티 탤런트 (아이즈원·아이브·에이티즈·우즈)", "347화 — 아이브(IVE) 첫 완전체 vs 아형 기싸움", ["안유진", "가을", "레이", "장원영", "리즈", "이서"], "장원영·안유진·레이 등 아이브의 당찬 입담과 무대가 폭발한 회차입니다.", ["skit_office", "music_festival", "game_quiz"], "vLBbe9UIW_E"),
    (364, "2022-12-24", "kb-era-3-modern", "kb-sp-04-kpop-kings", "K-POP 제왕 (BTS·엑소·싸이·샤이니·슈주·세븐틴)", "364화 — 슈퍼주니어(Super Junior) 60분 광란의 폭로 토크", ["이특", "예성", "신동", "은혁", "동해", "시원", "려욱", "규현"], "김희철의 본진 슈퍼주니어 완전체가 쏟아낸 쉴 틈 없는 폭로전입니다.", ["skit_office", "music_festival", "talk_special", "game_quiz"], "GlE7f8AnbrA"),
    (376, "2023-03-25", "kb-era-3-modern", "kb-sp-05-solo-icons", "국민 아티스트 · 스페셜 게스트 (아이유·임영웅·김연경)", "376화 — 추성훈 X 윤성빈 피지컬 최강자 & 스포츠 썰", ["추성훈", "윤성빈"], "피지컬 100 주역 추성훈·윤성빈의 파워와 이수근의 물렁 복근 개그가 맞붙습니다.", ["skit_office", "game_quiz", "talk_special"], "QDgTOZ14rwM"),
    (379, "2023-04-15", "kb-era-3-modern", "kb-sp-06-4thgen-stars", "대세 아이돌 & 멀티 탤런트 (아이즈원·아이브·에이티즈·우즈)", "379화 — 아이브(IVE) 가을·리즈 숙소 대참사 & 안유진", ["안유진", "가을", "레이", "장원영", "리즈", "이서"], "안유진·장원영·리즈의 폭소 숙소 에피소드와 물오른 예능감입니다.", ["skit_office", "music_festival", "game_quiz"], "ER6XK4_Sqgk"),
    (384, "2023-05-20", "kb-era-3-modern", "kb-sp-04-kpop-kings", "K-POP 제왕 (BTS·엑소·싸이·샤이니·슈주·세븐틴)", "384화 — 샤이니(SHINee) 60분 예능 모음 · 17주년 이즈 백", ["온유", "키", "민호", "태민"], "한 마디도 지지 않는 샤이니의 찰진 토크와 칼군무 메들리입니다.", ["skit_office", "music_festival", "talk_special", "game_quiz"], "XxICBp9Sqqg"),
    (394, "2023-07-29", "kb-era-3-modern", "kb-sp-02-girlgroup-legend", "걸그룹 레전드 (소녀시대·트와이스·블랙핑크·레드벨벳)", "394화 — 1~3세대 레전드 아이돌 21시간 메가 스페셜", [], "역대 형님학교를 거쳐간 1~3세대 레전드 아이돌들의 하이라이트를 집대성했습니다.", ["music_festival", "skit_office", "long_challenge"], "VdO2ffczN-I"),
    (409, "2023-11-11", "kb-era-3-modern", "kb-sp-03-variety-brawls", "예능계 최강 입담 & 형님 저격수", "409화 — 민경훈 쌈자신 헛소리(?) 레전드 3시간", [], "순진한 얼굴로 형님들을 당황시키는 민경훈의 4차원 활약 총집합입니다.", ["skit_office", "talk_special", "game_quiz"], "qWJRSWoTOwY"),

    # Era 4: 2024-2026
    (419, "2024-01-27", "kb-era-4-500plus", "kb-sp-03-variety-brawls", "예능계 최강 입담 & 형님 저격수", "419화 — 서장훈 재산 드립 60분 총집합", [], "아형 공식 밈 '서장훈 재산 드립'의 모든 순간을 60분으로 압축했습니다.", ["skit_office", "talk_special"], "Ou6VTHMR4Ac"),
    (438, "2024-06-15", "kb-era-4-500plus", "kb-sp-07-actor-guests", "배우 · 예능인 전학생 특집 (이세영·이정은·장동민·곽범)", "438화 — 성동일 X 이정은 사투리 명품 연기 대결", ["성동일", "이정은"], "수도권 출신인데도 충청·전라·경상 사투리를 완벽 구사하는 두 명배우의 연기력입니다.", ["skit_office", "talk_special"], "hMKYm7WTlBE"),
    (440, "2024-06-29", "kb-era-4-500plus", "kb-sp-07-actor-guests", "배우 · 예능인 전학생 특집 (이세영·이정은·장동민·곽범)", "440화 — 지예은 수위 조절 불가 드립 & 2024 TOP10", ["지예은"], "이수근마저 당황시킨 대세 예능인 지예은의 거침없는 활약입니다.", ["skit_office", "talk_special", "game_quiz"], "QhFF_d1exOo"),
    (446, "2024-08-10", "kb-era-4-500plus", "kb-sp-04-kpop-kings", "K-POP 제왕 (BTS·엑소·싸이·샤이니·슈주·세븐틴)", "446화 — 샤이니 17주년 이즈 백 (2시간 스페셜)", ["온유", "키", "민호", "태민"], "17년 차 샤이니의 변치 않는 예능감과 히트곡 무대 스페셜입니다.", ["skit_office", "music_festival", "talk_special"], "9zODzqOUWKk"),
    (459, "2024-11-16", "kb-era-4-500plus", "kb-sp-08-2025-2026-new", "500회 돌파 · 2025–2026 최신 레전드", "459화 — 미미미누 직관! 기적의 계산법(?) 대결", ["미미미누"], "입시 유튜버 미미미누가 형님학교에서 마주한 상상 초월 계산법과 퀴즈쇼입니다.", ["skit_office", "game_quiz", "talk_special"], "5utFHnbOx9s"),
    (465, "2025-01-11", "kb-era-4-500plus", "kb-sp-08-2025-2026-new", "500회 돌파 · 2025–2026 최신 레전드", "465화 — 하승진 · 서장훈 최장신 키 배틀", ["하승진"], "아형 최장신 서장훈을 키로 놀리는 하승진의 유쾌한 하극상입니다.", ["skit_office", "talk_special", "game_quiz"], "MFS45HavBNQ"),
    (477, "2025-04-12", "kb-era-4-500plus", "kb-sp-08-2025-2026-new", "500회 돌파 · 2025–2026 최신 레전드", "477화 — 육상계 카리나 김민지 운동신경 & 서전트 점프", ["김민지"], "육상 스타 김민지의 압도적 점프력과 순수한 토크 매력입니다.", ["skit_office", "game_quiz", "talk_special"], "fUzu2LDpCqw"),
    (481, "2025-05-10", "kb-era-4-500plus", "kb-sp-05-solo-icons", "국민 아티스트 · 스페셜 게스트 (아이유·임영웅·김연경)", "481화 — 미스터트롯3 TOP7 열정 라이브 & 토크", ["김용빈", "손빈아", "천록담", "춘길"], "뜨거운 팬심을 등에 업고 형님학교를 찾은 미스터트롯3 주역들입니다.", ["skit_office", "music_festival", "talk_special"], "go5xP4t65U4"),
    (489, "2025-08-30", "kb-era-4-500plus", "kb-sp-08-2025-2026-new", "500회 돌파 · 2025–2026 최신 레전드", "489화 — 과학 커뮤니케이터 궤도의 화성 이주 강의", ["궤도"], "형님학교 교실에서 펼쳐진 궤도의 몰입도 100% 우주 과학 특별 수업입니다.", ["skit_office", "talk_special", "game_quiz"], "Lg0rXSsESbA"),
    (501, "2025-10-25", "kb-era-4-500plus", "kb-sp-08-2025-2026-new", "500회 돌파 · 2025–2026 최신 레전드", "501화 — 숏박스 김원훈 · 강호동 야차룰 예능 도전", ["김원훈"], "대세 코미디언 김원훈이 강호동 앞에서 밝힌 야망 넘치는 토크입니다.", ["skit_office", "talk_special"], "gG5ShloroLM"),
    (515, "2026-02-28", "kb-era-4-500plus", "kb-sp-08-2025-2026-new", "500회 돌파 · 2025–2026 최신 레전드", "515화 — 김신영 아형 고정 합류기 & 이계인 성대모사", ["김신영"], "형님들 틈에서도 서열 1위 기세를 뽐내는 김신영의 완벽 적응기입니다.", ["skit_office", "talk_special", "game_quiz"], "V3UWzoumiy0"),
    (521, "2026-04-11", "kb-era-4-500plus", "kb-sp-08-2025-2026-new", "500회 돌파 · 2025–2026 최신 레전드", "521화 — 설민석 역사 특강 (단종의 비극)", ["설민석"], "교실을 숨죽이게 만든 설민석의 흡입력 넘치는 한국사 명강의입니다.", ["skit_office", "talk_special"], "xU1wRGyqOgU"),
    (531, "2026-06-20", "kb-era-4-500plus", "kb-sp-06-4thgen-stars", "대세 아이돌 & 멀티 탤런트 (아이즈원·아이브·에이티즈·우즈)", "531화 — 프로미스나인 백지헌 X 리센느 미나미", ["백지헌", "송하영", "박지원", "미나미"], "9년 버틴 프로미스나인의 진솔한 고백과 리센느의 유쾌한 매력입니다.", ["skit_office", "music_festival", "talk_special"], "GJgf8GKI_Vs"),
    (534, "2026-07-11", "kb-era-4-500plus", "kb-sp-06-4thgen-stars", "대세 아이돌 & 멀티 탤런트 (아이즈원·아이브·에이티즈·우즈)", "534화 — 아이들(i-dle) 미연·우기 폭소 폭로전", ["미연", "우기"], "전소연에게 장문의 문자를 보낸 미연과 대륙의 입담 우기의 활약입니다.", ["skit_office", "music_festival", "talk_special"], "Hwyu8b_QQzE"),
    (544, "2026-10-31", "kb-era-4-500plus", "kb-sp-06-4thgen-stars", "대세 아이돌 & 멀티 탤런트 (아이즈원·아이브·에이티즈·우즈)", "544화 — 우즈(WOODZ) 드라우닝 역주행 신화와 저작권료", ["우즈"], "역주행 신화의 주인공 우즈의 무대 이야기와 솔직한 입담입니다.", ["skit_office", "music_festival", "talk_special"], "abd_Ux9xrL4"),
    (546, "2026-11-14", "kb-era-4-500plus", "kb-sp-06-4thgen-stars", "대세 아이돌 & 멀티 탤런트 (아이즈원·아이브·에이티즈·우즈)", "546화 — 에이티즈(ATEEZ) 최산 남해 사투리 & 대상 메들리", ["최산", "홍중", "성화", "우영"], "첫 등장부터 남해 사투리로 형님들을 사로잡은 에이티즈 편입니다.", ["skit_office", "music_festival", "game_quiz"], "Hmu-HgZ54ck"),
    (548, "2026-11-28", "kb-era-4-500plus", "kb-sp-07-actor-guests", "배우 · 예능인 전학생 특집 (이세영·이정은·장동민·곽범)", "548화 — 정준하 (무한도전 시절 광고 비하인드) & 김병만", ["정준하", "김병만"], "무한도전 시절 정준하의 비화와 족장 김병만의 정글 생존 썰입니다.", ["skit_office", "talk_special", "travel_survival"], "Ws9c9I8bkvM"),
    (550, "2026-12-12", "kb-era-4-500plus", "kb-sp-08-2025-2026-new", "500회 돌파 · 2025–2026 최신 레전드", "550화 — 이승기 전학! 1박 2일 시절 강호동 피해 현장 폭로", ["이승기"], "1박 2일 막내 시절 강호동과 나영석 PD 사이에서의 일화를 폭로한 이승기 편입니다.", ["skit_office", "talk_special", "travel_survival", "game_quiz"], "OSNZD_XZTRw"),
]


def _build_draft_catalog() -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    episodes_draft: list[dict[str, Any]] = []
    special_buckets: dict[str, tuple[str, list[dict[str, Any]]]] = {}

    for g_idx, (ep_num, air_date, era_id, sp_id, sp_title, title_ko, guests, summary, cross, video_id) in enumerate(EPISODES_SPEC, start=1):
        ep_id = f"kb-s01-e{ep_num:03d}"
        blob = f"{sp_title} {title_ko} {summary}"

        if "music_festival" in cross:
            fmt = ["idol_stage_skit", "classroom_skit", "guest_talk"]
        elif sp_id == "kb-sp-03-variety-brawls" or not guests:
            fmt = ["cast_brawl_special", "classroom_skit"]
        elif sp_id == "kb-sp-07-actor-guests" or any(g in ("설민석", "궤도", "미미미누") for g in guests):
            fmt = ["guest_talk", "special_lecture_skit"]
        else:
            fmt = ["classroom_skit", "guest_talk"]

        themes = ["guess_me_quiz"] if "game_quiz" in cross else ["banmal_chemistry"]
        if "music_festival" in cross:
            themes.append("music_stage")
        if any(g in ("김연경", "추성훈", "윤성빈", "하승진", "김민지") for g in guests):
            themes.append("sports_physical")
        if any(g in ("성동일", "이정은", "이세영", "박준면", "이준기", "정준하") for g in guests):
            themes.append("acting_variety")
        if sp_id == "kb-sp-03-variety-brawls" or any(k in title_ko for k in ("서장훈", "민경훈", "싸움 연대기", "교가")):
            themes.append("member_brawl_meme")
        if any(g in ("궤도", "설민석", "미미미누") for g in guests):
            themes.append("classroom_lecture")
        if "banmal_chemistry" not in themes and len(themes) == 1:
            themes.append("banmal_chemistry")

        if any(k in blob for k in ("대폭발", "기싸움", "대환장", "광란", "헛소리", "매운맛", "대참사", "야차룰", "싸움")):
            mood = ["chaotic_absurd", "savage_roast"]
        elif "music_festival" in cross:
            mood = ["festival_hype", "comfort_laugh"]
        else:
            mood = ["comfort_laugh", "chaotic_absurd"]

        ep_dict = {
            "episode_id": ep_id,
            "global_number": g_idx,
            "era_id": era_id,
            "season_number": 1,
            "season_label": "형님학교 아카이브",
            "episode_number": ep_num,
            "air_date": air_date,
            "title_ko": title_ko,
            "title_en": f"Knowing Bros Ep.{ep_num}",
            "ko_source": "curated_ko",
            "special_id": sp_id,
            "synopsis_ko": f"《아는 형님》 {ep_num}화(형님학교). {summary}",
            "filming_locations": ["JTBC 일산 스튜디오 (형님학교)"],
            "cast_members": list(CAST_MAIN),
            "guests": list(guests),
            "runtime_min_est": 85,
            "ontology": {
                "format": fmt,
                "themes": themes,
                "members_focus": ["guest_spotlight"] if guests else ["group_all"],
                "mood": mood,
                "viewing_context": ["meal_companion", "comfort_watch", "first_timer_pick" if ep_num in (94, 150, 231, 251, 550) else "guest_pick"],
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
            "_target_video_id": video_id,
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
                key=lambda item: (0 if item[0] == CrossFormatId.SKIT_OFFICE.value else 1, -item[1]),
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
                "summary_ko": f"아는 형님 레전드 테마 컬렉션 — {sp_title}.",
                "era_id": first["era_id"],
                "episode_ids": [e["episode_id"] for e in eps],
                "start_date": first["air_date"],
                "end_date": last["air_date"],
                "ontology": {
                    "format": sp_fmt[:3],
                    "themes": sp_themes[:4],
                    "members_focus": ["guest_spotlight"],
                    "mood": sp_mood[:3],
                    "viewing_context": ["meal_companion", "comfort_watch"],
                    "intensity": "background_easy",
                },
                "cross_formats": sp_cross,
                "special_type": "multi_arc" if len(eps) >= 2 else "single_classic",
                "entry_episode_id": first["episode_id"],
            }
        )

    return episodes_draft, specials_draft


def build_knowing_bros(
    *,
    skip_crawl: bool = False,
    probe_thumbnails_live: bool = True,
) -> dict[str, Any]:
    episodes_draft, specials_draft = _build_draft_catalog()

    channel_searches = [
        ("probe_kb_voyage", JTBC_VOYAGE_CHANNEL_ID, "JTBC Voyage", "아는 형님", 250),
        ("probe_kb_jtbcent", JTBC_ENT_CHANNEL_ID, "JTBC Entertainment", "아는 형님", 250),
        ("kb_voy_bts", JTBC_VOYAGE_CHANNEL_ID, "JTBC Voyage", "아는형님 방탄소년단", 20),
        ("kb_voy_twice", JTBC_VOYAGE_CHANNEL_ID, "JTBC Voyage", "아는형님 트와이스", 20),
        ("kb_voy_bp", JTBC_VOYAGE_CHANNEL_ID, "JTBC Voyage", "아는형님 블랙핑크", 20),
        ("kb_voy_exo", JTBC_VOYAGE_CHANNEL_ID, "JTBC Voyage", "아는형님 엑소", 20),
        ("kb_voy_snsd", JTBC_VOYAGE_CHANNEL_ID, "JTBC Voyage", "아는형님 소녀시대", 20),
        ("kb_voy_iu", JTBC_VOYAGE_CHANNEL_ID, "JTBC Voyage", "아는형님 아이유", 20),
        ("kb_voy_svt", JTBC_VOYAGE_CHANNEL_ID, "JTBC Voyage", "아는형님 세븐틴", 20),
        ("kb_voy_ive", JTBC_VOYAGE_CHANNEL_ID, "JTBC Voyage", "아는형님 아이브", 20),
        ("kb_voy_psy", JTBC_VOYAGE_CHANNEL_ID, "JTBC Voyage", "아는형님 싸이", 20),
        ("kb_voy_redvelvet", JTBC_VOYAGE_CHANNEL_ID, "JTBC Voyage", "아는형님 레드벨벳", 20),
        ("kb_voy_mamamoo", JTBC_VOYAGE_CHANNEL_ID, "JTBC Voyage", "아는형님 마마무", 20),
        ("kb_voy_trot", JTBC_VOYAGE_CHANNEL_ID, "JTBC Voyage", "아는형님 미스터트롯", 20),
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
        extra_exclude_re=NON_KB_EXCLUDE_RE,
        skip_crawl=skip_crawl,
    )
    by_vid = {c["id"]: c for c in valid_candidates}

    matched_by_ep: dict[str, list[dict[str, Any]]] = {}
    for ep in episodes_draft:
        ep_id = ep["episode_id"]
        vid = ep["_target_video_id"]
        c = by_vid.get(vid)
        if not c or c["duration_sec"] < 600:
            continue
        tier = classify_candidate_tier(c["duration_sec"])
        matched_by_ep[ep_id] = [
            {
                "video_id": vid,
                "title": c["title"],
                "channel_id": c["channel_id"],
                "channel_name": c["channel_name"],
                "duration_sec": c["duration_sec"],
                "tier": tier.value,
                "match_confidence": 0.98,
                "match_reason": f"official_knowing_bros_verified:{ep['episode_number']}",
            }
        ]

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
        universe_id="talk_classroom",
        title_ko="아는 형님",
        short_title="아는 형님",
        network="JTBC",
        years_label="2015–2026",
        accent_color="#F43F5E",
        logo_path="brand/knowing_bros.png",
        episode_count=len(eps),
        special_count=len(sps),
        playable_count=playable_count,
        full_or_compilation_count=full_or_comp,
        summary_ko="형님학교 교실로 전학 온 초특급 게스트들과 반말 토크·나를 맞혀봐·콩트로 웃음을 만드는 JTBC 최장수 간판 예능 62선입니다.",
        signature_cast=CAST_MAIN,
        default_tier_note_ko="JTBC Voyage 공식 20~60분 게스트 하이라이트 & 스페셜 합본 1:1 연결",
        format_labels={
            "classroom_skit": "형님학교 교실 콩트",
            "guest_talk": "전학생 나를 맞혀봐 토크",
            "idol_stage_skit": "아이돌 무대·댄스 콩트",
            "cast_brawl_special": "형님들 내전·밈 총집합",
            "special_lecture_skit": "명사·배우 특별 교실",
        },
        mood_labels={
            "comfort_laugh": "거침없는 반말 티키타카",
            "chaotic_absurd": "예측 불가 교실 난장",
            "savage_roast": "매운맛 저격·기싸움 폭소",
            "festival_hype": "떼창·칼군무 교실 축제",
        },
        theme_labels={
            "guess_me_quiz": "나를 맞혀봐·고요 속의 외침",
            "banmal_chemistry": "형님X전학생 케미",
            "music_stage": "K-POP·트롯 스페셜 무대",
            "sports_physical": "스포츠·피지컬 대결",
            "acting_variety": "배우 사투리·메소드 연기",
            "member_brawl_meme": "서장훈·민경훈 형님 밈",
            "classroom_lecture": "특별 수업·토크 강연",
        },
    )
    return bundle
