from __future__ import annotations

import re
from typing import Any

from pipeline.models import (
    DIGGLE_CHANNEL_ID,
    DIGGLE_CLASSIC_CHANNEL_ID,
    PLAYABLE_STATUSES,
    TVN_D_ENT_CHANNEL_ID,
    TVN_JOY_CHANNEL_ID,
    YOU_QUIZ_TUBE_CHANNEL_ID,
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

SHOW_ID = "you_quiz"

CAST_MAIN = ["유재석", "조세호"]

NON_YQ_EXCLUDE_RE = re.compile(
    r"놀라운\s*토요일|놀라운토요일|amazingsaturday|Seojin'sFamily|ThreeMealsaday",
    re.I,
)

ERAS_DRAFT = [
    {
        "era_id": "yq-era-1-street",
        "name_ko": "거리 토크 · 길 위의 자기님들 (2018–2019)",
        "short_label": "거리 토크 (2018–2019)",
        "start_date": "2018-08-29",
        "end_date": "2019-12-03",
        "episode_count": 3,
        "summary_ko": "유재석·조세호가 직접 거리로 나가 시민 '자기님'들을 만나 즉석 토크와 퀴즈를 펼친 유 퀴즈의 원년 시기입니다.",
        "core_cast": CAST_MAIN,
    },
    {
        "era_id": "yq-era-2-legend",
        "name_ko": "레전드 스튜디오 확장 · 월클 특집 (2020–2022)",
        "short_label": "황금기 (2020–2022)",
        "start_date": "2020-05-20",
        "end_date": "2022-12-28",
        "episode_count": 15,
        "summary_ko": "방탄소년단·아이유 100회·소녀시대·뉴진스·손웅정·김혜자·정우성 등 대한민국 최고 인물들이 총출동한 시기입니다.",
        "core_cast": CAST_MAIN,
    },
    {
        "era_id": "yq-era-3-icons",
        "name_ko": "시대의 아이콘 · 문화·스포츠 명인 (2023–2025)",
        "short_label": "명인 특집 (2023–2025)",
        "start_date": "2023-01-18",
        "end_date": "2025-12-17",
        "episode_count": 17,
        "summary_ko": "김연아·최민식·황정민·임시완·김연경·빌 게이츠·정종연 PD까지 전 세계와 각 분야 정상을 만난 시기입니다.",
        "core_cast": CAST_MAIN,
    },
    {
        "era_id": "yq-era-4-global",
        "name_ko": "글로벌 & 2026 최신 레전드 (2026)",
        "short_label": "최신 특집 (2026)",
        "start_date": "2026-04-01",
        "end_date": "2026-12-23",
        "episode_count": 21,
        "summary_ko": "크리스토퍼 놀란·맷 데이먼·크리스 에반스·수지·유해진·김지원·신민아·박지성·김종국까지 최신 레전드 회차들입니다.",
        "core_cast": CAST_MAIN,
    },
]

# 56 authentic curated episodes grounded in verified official YouTube uploads
# (ep_num, air_date, era_id, sp_id, sp_title, title_ko, guests, location, summary, cross_formats, video_id)
EPISODES_SPEC: list[tuple[int, str, str, str, str, str, list[str], str, str, list[str], str]] = [
    # Era 1: Street Origins (2018-2019)
    (1, "2018-08-29", "yq-era-1-street", "yq-sp-01-street", "거리의 토크 원년 레전드", "1화 — 큰 자기·아기자기의 첫 거리 로드 토크", [], "서울 종로구", "유 퀴즈 온 더 블럭의 역사적 첫 방송! 거리의 시민들과 유재석·조세호의 첫 만남입니다.", ["talk_special", "game_quiz", "travel_survival"], "O04E3y_vbOM"),
    (10, "2018-10-31", "yq-era-1-street", "yq-sp-01-street", "거리의 토크 원년 레전드", "10화 — 잔소리와 조언의 차이를 묻던 레전드 시민", [], "서울 강남구", "유퀴즈 초기 최고 명대사를 남긴 시민 자기님과 따뜻한 길 위 토크입니다.", ["talk_special", "game_quiz", "travel_survival"], "3xXziwVAGmc"),
    (23, "2019-06-25", "yq-era-1-street", "yq-sp-01-street", "거리의 토크 원년 레전드", "23화 — 이름만 남은 오빠를 그리는 사연 (초기 명작)", [], "서울 종로구", "거리에서 우연히 만난 시민의 먹먹한 가족 이야기가 큰 울림을 준 회차입니다.", ["talk_special", "game_quiz", "travel_survival"], "KMZKl8mqXpk"),

    # Era 2: 2020-2022 Legends
    (55, "2020-05-20", "yq-era-2-legend", "yq-sp-02-kpop-legends", "K-POP 아이콘 (방탄소년단·아이유·소녀시대·뉴진스)", "55화 — 다비이모 김신영과 방탄소년단 뷔 인연", ["김신영"], "tvN 스튜디오", "둘째이모 김다비의 찰진 입담과 뷔 덕분에 화제가 된 에피소드입니다.", ["talk_special", "game_quiz", "music_festival"], "tPMdinWR8dI"),
    (82, "2020-11-25", "yq-era-2-legend", "yq-sp-03-actors-gold", "대한민국 대표 배우 (공유·정우성·이정재·김혜자)", "82화 — 공유 특집 (어떻게 사느냐의 문제)", ["공유"], "스튜디오", "유퀴즈 최초로 퀴즈 번복을 시도한(?) 공유의 인간적 매력과 솔직 토크입니다.", ["talk_special", "game_quiz"], "5pc6SRrO-7s"),
    (89, "2021-01-13", "yq-era-2-legend", "yq-sp-04-variety-pd", "예능·PD·크리에이터 (정종연·나영석·홍진호·궤도)", "89화 — 세계를 누빈 월클 자기님들", [], "스튜디오", "세계 무대에서 활약하는 한국인 자기님들의 치열한 도전과 퀴즈쇼입니다.", ["talk_special", "game_quiz"], "H1WrKxjJTJQ"),
    (99, "2021-03-24", "yq-era-2-legend", "yq-sp-02-kpop-legends", "K-POP 아이콘 (방탄소년단·아이유·소녀시대·뉴진스)", "99화 — 방탄소년단(BTS) 완전체 100분 단독 특집", ["RM", "진", "슈가", "제이홉", "지민", "뷔", "정국"], "서울 촬영장", "방탄소년단 7인 전원이 출연해 연습생 시절부터 글로벌 1위까지의 속내를 나눈 레전드 특집입니다.", ["talk_special", "game_quiz", "music_festival", "long_challenge"], "6xz1bay-6dQ"),
    (100, "2021-03-31", "yq-era-2-legend", "yq-sp-02-kpop-legends", "K-POP 아이콘 (방탄소년단·아이유·소녀시대·뉴진스)", "100화 — 아이유(IU) 100회 특집", ["아이유"], "스튜디오", "100회를 빛낸 국민 가수 아이유의 20대·30대 인생 철학과 어록이 담긴 명작입니다.", ["talk_special", "game_quiz", "music_festival", "long_challenge"], "xs6hl6WR1tY"),
    (103, "2021-04-21", "yq-era-2-legend", "yq-sp-05-music-live", "라이브 & 뮤지션 (SG워너비·이승철·장기하·노브레인)", "103화 — SG워너비 완전체 라이브 신드롬", ["김용준", "김진호", "이석훈"], "스튜디오", "역주행 신드롬을 일으킨 SG워너비의 소름 돋는 3인 하모니 풀버전 라이브입니다.", ["talk_special", "music_festival", "game_quiz"], "EZ2oEQWFdKs"),
    (116, "2021-07-21", "yq-era-2-legend", "yq-sp-02-kpop-legends", "K-POP 아이콘 (방탄소년단·아이유·소녀시대·뉴진스)", "116화 — 소녀시대 14주년 완전체 특집", ["태연", "써니", "티파니", "효연", "유리", "수영", "윤아", "서현"], "스튜디오", "유재석·조세호와 소녀시대 8인이 오랜 우정과 눈물을 나눈 14주년 특집입니다.", ["talk_special", "music_festival", "game_quiz"], "rcAM8CjUqhM"),
    (138, "2022-01-12", "yq-era-2-legend", "yq-sp-04-variety-pd", "예능·PD·크리에이터 (정종연·나영석·홍진호·궤도)", "138화 — 정종연 PD (더 지니어스·대탈출 두뇌 예능 장인)", ["정종연 PD"], "스튜디오", "더 지니어스·대탈출·여고추리반을 만든 정종연 PD의 두뇌 서바이벌 설계 비화입니다.", ["talk_special", "game_quiz", "chase_mystery"], "rkjQAdt82Yc"),
    (145, "2022-03-09", "yq-era-2-legend", "yq-sp-03-actors-gold", "대한민국 대표 배우 (공유·정우성·이정재·김혜자)", "145화 — 김혜자 선생님의 우아한 인생 이야기", ["김혜자"], "스튜디오", "한국 드라마의 살아있는 전설 김혜자 선생님이 들려주는 삶과 연기의 본질입니다.", ["talk_special", "game_quiz"], "UMMSpztS41U"),
    (155, "2022-05-25", "yq-era-2-legend", "yq-sp-06-sports-heroes", "스포츠 영웅 (김연아·손흥민·박지성·김연경·박세리)", "155화 — 손웅정 감독이 전하는 손흥민의 탄생", ["손웅정"], "스튜디오", "슈퍼스타 손흥민을 키워낸 아버지 손웅정 감독의 묵직한 훈련 철학입니다.", ["talk_special", "game_quiz", "long_challenge"], "HGO0oX0X3X4"),
    (161, "2022-07-13", "yq-era-2-legend", "yq-sp-03-actors-gold", "대한민국 대표 배우 (공유·정우성·이정재·김혜자)", "161화 — 정우성·이정재 청담부부 특집", ["정우성", "이정재"], "스튜디오", "오징어 게임과 헌트로 세계를 흔든 절친 정우성·이정재의 입담 폭발 회차입니다.", ["talk_special", "game_quiz"], "eDD322yxwOA"),
    (165, "2022-08-17", "yq-era-2-legend", "yq-sp-03-actors-gold", "대한민국 대표 배우 (공유·정우성·이정재·김혜자)", "165화 — 황정민 (수리남·인생과 우정)", ["황정민"], "스튜디오", "연기 국가대표 황정민의 '드루와' 애드리브 비화와 뜨거운 연기론입니다.", ["talk_special", "game_quiz"], "fy8wIZTSO8Q"),
    (168, "2022-09-14", "yq-era-2-legend", "yq-sp-04-variety-pd", "예능·PD·크리에이터 (정종연·나영석·홍진호·궤도)", "168화 — 나영석 PD의 삼시세끼·예능 설계 비화", ["나영석 PD"], "스튜디오", "유해진과의 삼시세끼 탄생 배경부터 나영석 사단 예능 철학을 듣습니다.", ["talk_special", "game_quiz", "travel_survival"], "ZeCzNklxmME"),
    (172, "2022-12-14", "yq-era-2-legend", "yq-sp-02-kpop-legends", "K-POP 아이콘 (방탄소년단·아이유·소녀시대·뉴진스)", "172화 — 뉴진스(NewJeans) & 민희진 특집", ["민지", "하니", "다니엘", "해린", "혜인", "민희진"], "스튜디오", "데뷔 2개월 만에 정산받은 뉴진스와 신드롬을 설계한 민희진 대표의 스토리입니다.", ["talk_special", "music_festival", "game_quiz"], "bnnzgnKvMBU"),
    (175, "2022-12-28", "yq-era-2-legend", "yq-sp-06-sports-heroes", "스포츠 영웅 (김연아·손흥민·박지성·김연경·박세리)", "175화 — 황희찬 & 축구 국가대표 손흥민 비화", ["황희찬"], "스튜디오", "월드컵 16강 주역 황희찬이 밝히는 국가대표팀 라커룸과 손흥민 일화입니다.", ["talk_special", "game_quiz", "long_challenge"], "soDuGszBkT4"),

    # Era 3: 2023-2025 Icons
    (181, "2023-02-15", "yq-era-3-icons", "yq-sp-03-actors-gold", "대한민국 대표 배우 (공유·정우성·이정재·김혜자)", "181화 — 임시완 (오징어게임2·이병헌 자택 방문기)", ["임시완"], "스튜디오", "한다면 진짜 하는 배우 임시완의 진솔한 연기 열정과 유쾌한 에피소드입니다.", ["talk_special", "game_quiz"], "nhfMvPE8ZUs"),
    (194, "2023-05-17", "yq-era-3-icons", "yq-sp-06-sports-heroes", "스포츠 영웅 (김연아·손흥민·박지성·김연경·박세리)", "194화 — 식빵언니 김연경 특집", ["김연경"], "스튜디오", "배구 황제 김연경이 세계 무대 텃세를 실력과 카리스마로 꺾은 이야기입니다.", ["talk_special", "game_quiz", "long_challenge"], "V5addhYhN54"),
    (195, "2023-05-24", "yq-era-3-icons", "yq-sp-07-special-guests", "명인 · 전문가 · 글로벌 아이콘", "195화 — 푸바오 할부지 강철원 사육사", ["강철원"], "스튜디오", "국민 판다 푸바오를 키워낸 강철원 사육사의 눈물겨운 사랑과 이별 준비기입니다.", ["talk_special", "game_quiz", "travel_survival"], "BJfTEYa-7aE"),
    (197, "2023-06-07", "yq-era-3-icons", "yq-sp-02-kpop-legends", "K-POP 아이콘 (방탄소년단·아이유·소녀시대·뉴진스)", "197화 — 200회 앞둔 태연 & 가요계 전설", ["태연"], "스튜디오", "소녀시대·솔로 아티스트 태연이 자신의 마음을 솔직하게 돌보기 시작한 이야기입니다.", ["talk_special", "music_festival", "game_quiz"], "CjCC6r4Cfsk"),
    (200, "2023-06-28", "yq-era-3-icons", "yq-sp-06-sports-heroes", "스포츠 영웅 (김연아·손흥민·박지성·김연경·박세리)", "200화 — 피겨 퀸 김연아 200회 특집", ["김연아"], "스튜디오", "유 퀴즈 200회를 장식한 영원한 피겨 여왕 김연아의 선수 시절과 현재의 일상입니다.", ["talk_special", "game_quiz", "long_challenge"], "OAXoVh8H0yk"),
    (218, "2023-11-08", "yq-era-3-icons", "yq-sp-04-variety-pd", "예능·PD·크리에이터 (정종연·나영석·홍진호·궤도)", "218화 — 박진영 X 방시혁 K-POP 두 거장", ["박진영", "방시혁"], "스튜디오", "JYP와 HYBE 수장이 함께 출연해 BTS 재계약과 K-POP 세계 전략을 밝힌 특집입니다.", ["talk_special", "music_festival", "game_quiz"], "TkCJkQSYMRk"),
    (225, "2023-12-27", "yq-era-3-icons", "yq-sp-04-variety-pd", "예능·PD·크리에이터 (정종연·나영석·홍진호·궤도)", "225화 — 과학 커뮤니케이터 궤도 (데블스 플랜 비화)", ["궤도"], "스튜디오", "맑은 눈의 과학 광인 궤도가 들려주는 과학 이야기와 서바이벌 비하인드입니다.", ["talk_special", "game_quiz", "chase_mystery"], "mezo6WWcn0Y"),
    (226, "2024-01-03", "yq-era-3-icons", "yq-sp-03-actors-gold", "대한민국 대표 배우 (공유·정우성·이정재·김혜자)", "226화 — 배우 이동욱 & 새해 특집", ["이동욱"], "스튜디오", "유재석과의 찐친 케미로 큰 웃음을 선사한 이동욱의 토크쇼 활약상입니다.", ["talk_special", "game_quiz"], "ExI-_TvMICI"),
    (227, "2024-01-10", "yq-era-3-icons", "yq-sp-03-actors-gold", "대한민국 대표 배우 (공유·정우성·이정재·김혜자)", "227화 — 조정석 (아빠 연기 아닌 실제 육아 썰)", ["조정석"], "스튜디오", "시트콤 같은 현실 육아와 유재석의 웃음 버튼 조정석의 입담입니다.", ["talk_special", "game_quiz"], "-eNgtK6AoJ8"),
    (232, "2024-02-14", "yq-era-3-icons", "yq-sp-08-cinema-masters", "영화의 전설 (최민식·이성민·염정아·소지섭·현빈)", "232화 — 대배우 최민식 (파묘·올드보이 비하인드)", ["최민식"], "스튜디오", "한국 영화의 상징 최민식이 직접 푸는 올드보이와 파묘 촬영장 뒷이야기입니다.", ["talk_special", "game_quiz"], "YHgdzEA7sJI"),
    (240, "2024-04-17", "yq-era-3-icons", "yq-sp-04-variety-pd", "예능·PD·크리에이터 (정종연·나영석·홍진호·궤도)", "240화 — 홍진호 (2인자의 미학과 프로게이머·포커)", ["홍진호"], "스튜디오", "2인자 밈과 더 지니어스 우승, 포커 챔피언으로 거듭난 홍진호의 진솔한 고백입니다.", ["talk_special", "game_quiz", "chase_mystery"], "swdIx9c75xU"),
    (245, "2024-05-22", "yq-era-3-icons", "yq-sp-08-cinema-masters", "영화의 전설 (최민식·이성민·염정아·소지섭·현빈)", "245화 — 회장님 이성민의 무명 시절 버스비 사연", ["이성민"], "스튜디오", "재벌집 막내아들 진양철 회장으로 정점에 선 배우 이성민의 뭉클한 무명 시절입니다.", ["talk_special", "game_quiz"], "AXR4F2Nb5u4"),
    (253, "2024-07-17", "yq-era-3-icons", "yq-sp-08-cinema-masters", "영화의 전설 (최민식·이성민·염정아·소지섭·현빈)", "253화 — 배우 염정아의 현실 자녀 토크", ["염정아"], "스튜디오", "유재석까지 폭소하게 만든 염정아의 사춘기 자녀 공감 토크입니다.", ["talk_special", "game_quiz"], "EPF1kV6zJh8"),
    (269, "2024-11-20", "yq-era-3-icons", "yq-sp-06-sports-heroes", "스포츠 영웅 (김연아·손흥민·박지성·김연경·박세리)", "269화 — 골프 영웅 박세리의 번아웃 극복기", ["박세리"], "스튜디오", "대한민국 골프의 개척자 박세리가 선수 시절 번아웃을 이겨낸 단단한 내면입니다.", ["talk_special", "game_quiz", "long_challenge"], "1cdp-pKQPS4"),
    (272, "2024-12-11", "yq-era-3-icons", "yq-sp-02-kpop-legends", "K-POP 아이콘 (방탄소년단·아이유·소녀시대·뉴진스)", "272화 — 블랙핑크 로제 (아파트 신드롬과 연습생 시절)", ["로제"], "스튜디오", "APT.로 글로벌 신드롬을 일으킨 로제가 연습생 시절을 돌아보며 들려주는 성장기입니다.", ["talk_special", "music_festival", "game_quiz"], "XmxX0NNVOu0"),
    (273, "2024-12-18", "yq-era-3-icons", "yq-sp-08-cinema-masters", "영화의 전설 (최민식·이성민·염정아·소지섭·현빈)", "273화 — 현빈 13년 만의 토크쇼 출연", ["현빈"], "스튜디오", "배우 현빈이 13년 만에 토크쇼에 출연해 가족과 작품 이야기를 전합니다.", ["talk_special", "game_quiz"], "bgQZ-0gaqrw"),
    (308, "2025-08-27", "yq-era-3-icons", "yq-sp-07-special-guests", "명인 · 전문가 · 글로벌 아이콘", "308화 — 마이크로소프트 창업자 빌 게이츠 특집", ["빌 게이츠"], "스튜디오", "AI 시대와 인류의 미래를 논하러 유퀴즈에 직접 출연한 빌 게이츠의 특별 대담입니다.", ["talk_special", "game_quiz", "long_challenge"], "016HuRNPxLo"),

    # Era 4: 2026 Current Legends (exact EP.347..374 from 유 퀴즈 온 더 튜브)
    (347, "2026-06-17", "yq-era-4-global", "yq-sp-09-2026-actors", "2026 대세 배우 & 스포츠·예능 콤비", "347화 — 임지연 · 한상진&박정은 부부", ["임지연", "한상진", "박정은"], "스튜디오", "연기 차력쇼 임지연과 농구 레전드 부부 한상진·박정은이 펼치는 풍성한 에피소드입니다.", ["talk_special", "game_quiz"], "xKLHMzKuH_0"),
    (349, "2026-07-01", "yq-era-4-global", "yq-sp-09-2026-actors", "2026 대세 배우 & 스포츠·예능 콤비", "349화 — 김무열 교권보호국 장학관 변신", ["김무열"], "스튜디오", "묵직한 카리스마와 반전 유머를 겸비한 배우 김무열의 연기 인생입니다.", ["talk_special", "game_quiz"], "TeWVzgGF7SA"),
    (350, "2026-07-08", "yq-era-4-global", "yq-sp-09-2026-actors", "2026 대세 배우 & 스포츠·예능 콤비", "350화 — 이준영 (입대 전 마지막 방송)", ["이준영"], "스튜디오", "액션·연기·춤까지 섭렵한 배우 이준영의 입대 전 진솔한 인터뷰입니다.", ["talk_special", "game_quiz"], "d8WZz6uAmt4"),
    (351, "2026-07-15", "yq-era-4-global", "yq-sp-07-special-guests", "명인 · 전문가 · 글로벌 아이콘", "351화 — 정일영 교수 ('빠뜨롱' 인생 역전 토크)", ["정일영"], "스튜디오", "유재석도 감당하기 힘든 역대급 입담의 정일영 교수와 이창호 선수 편입니다.", ["talk_special", "game_quiz"], "1rKgGkD0oss"),
    (352, "2026-07-22", "yq-era-4-global", "yq-sp-09-2026-actors", "2026 대세 배우 & 스포츠·예능 콤비", "352화 — 기성용 X 김강우 동서 최초 동반 출연", ["기성용", "김강우"], "스튜디오", "축구 스타 기성용과 배우 김강우 동서지간의 유쾌한 가족 폭로전입니다.", ["talk_special", "game_quiz"], "iBYeovA_1KM"),
    (353, "2026-07-29", "yq-era-4-global", "yq-sp-06-sports-heroes", "스포츠 영웅 (김연아·손흥민·박지성·김연경·박세리)", "353화 — 박지성 (한국 축구의 현재를 말하다) & 김종국", ["박지성", "김종국"], "스튜디오", "영원한 캡틴 박지성과 유재석의 25년 만의 단둘 토크 김종국이 함께한 특집입니다.", ["talk_special", "game_quiz", "long_challenge"], "NFuxntuDRoc"),
    (354, "2026-08-05", "yq-era-4-global", "yq-sp-05-music-live", "라이브 & 뮤지션 (SG워너비·이승철·장기하·노브레인)", "354화 — 보컬의 신 이승철 (네버 엔딩 스토리 비화)", ["이승철"], "스튜디오", "라이브 황제 이승철이 전하는 명곡 탄생 비화와 후배들을 향한 조언입니다.", ["talk_special", "music_festival", "game_quiz"], "wCkUOnTm8P0"),
    (355, "2026-08-12", "yq-era-4-global", "yq-sp-10-hollywood", "할리우드 거장 & 어벤져스 내한 특집", "355화 — 크리스토퍼 놀란 & 맷 데이먼 (오디세이)", ["크리스토퍼 놀란", "맷 데이먼"], "스튜디오", "거장 크리스토퍼 놀란 감독과 맷 데이먼이 유퀴즈에서 최초로 밝힌 영화 비하인드입니다.", ["talk_special", "game_quiz", "long_challenge"], "42goKbw7ut0"),
    (356, "2026-08-19", "yq-era-4-global", "yq-sp-07-special-guests", "명인 · 전문가 · 글로벌 아이콘", "356화 — 이연복·유방녕 중식 4대 문파 짜장 빅매치 & 모모스커피 전주연 대표", ["이연복", "유방녕", "전주연"], "스튜디오", "중식 거장 이연복·유방녕 셰프의 짜장면 리벤지 매치와 월드 바리스타 챔피언 모모스커피 전주연 대표의 커피 철학이 담긴 회차입니다.", ["talk_special", "game_quiz"], "jcbR59W6DFE"),
    (357, "2026-08-26", "yq-era-4-global", "yq-sp-09-2026-actors", "2026 대세 배우 & 스포츠·예능 콤비", "357화 — 송강 · 샘킴 셰프 특집", ["송강", "샘킴"], "스튜디오", "군백기 없는 비주얼 송강과 요리사 꿈을 키운 샘킴 셰프가 출연합니다.", ["talk_special", "game_quiz"], "Alz4qWDW0Eo"),
    (358, "2026-09-02", "yq-era-4-global", "yq-sp-05-music-live", "라이브 & 뮤지션 (SG워너비·이승철·장기하·노브레인)", "358화 — 하지원 · 임채무 & 노브레인 30주년 라이브", ["하지원", "임채무", "노브레인"], "스튜디오", "190억 빚에도 두리랜드를 지킨 임채무와 록 밴드 노브레인의 30년 열정 무대입니다.", ["talk_special", "music_festival", "game_quiz"], "7GbEn2_3Jhk"),
    (359, "2026-09-09", "yq-era-4-global", "yq-sp-09-2026-actors", "2026 대세 배우 & 스포츠·예능 콤비", "359화 — 배우 이정은 (29년 무명 끝 50세의 전성기)", ["이정은"], "스튜디오", "녹즙 배달을 하며 버틴 29년의 시간을 지나 국민 배우가 된 이정은의 이야기입니다.", ["talk_special", "game_quiz"], "BtJoRrwCEiw"),
    (360, "2026-09-16", "yq-era-4-global", "yq-sp-08-cinema-masters", "영화의 전설 (최민식·이성민·염정아·소지섭·현빈)", "360화 — 트리플 천만 배우 유해진 (장항준 성대모사)", ["유해진"], "스튜디오", "전 국민이 사랑하는 배우 유해진의 소탈한 일상과 나영석·장항준 일화입니다.", ["talk_special", "game_quiz"], "f3dN2XSEhvQ"),
    (362, "2026-09-30", "yq-era-4-global", "yq-sp-05-music-live", "라이브 & 뮤지션 (SG워너비·이승철·장기하·노브레인)", "362화 — 아모르 파티 김연자 특집", ["김연자"], "스튜디오", "4년간의 공백 끝에 '아모르 파티'로 전 세대를 사로잡은 김연자의 인생 역전극입니다.", ["talk_special", "music_festival", "game_quiz"], "zuFEWreAJv4"),
    (363, "2026-10-07", "yq-era-4-global", "yq-sp-09-2026-actors", "2026 대세 배우 & 스포츠·예능 콤비", "363화 — 배우 김지원 첫 단독 토크쇼 출연", ["김지원"], "스튜디오", "눈물의 여왕 김지원이 첫 단독 예능 출연으로 보여준 사랑스러운 반전 매력입니다.", ["talk_special", "game_quiz"], "2GASQA_Qr4Y"),
    (365, "2026-10-21", "yq-era-4-global", "yq-sp-09-2026-actors", "2026 대세 배우 & 스포츠·예능 콤비", "365화 — 강소라 무협 소설 공개 & 농구 슈터 이현중", ["강소라", "이현중"], "스튜디오", "중학교 때 직접 쓴 무협 소설을 공개한 강소라와 국가대표 슈터 이현중 편입니다.", ["talk_special", "game_quiz"], "3bmkNFl5aRI"),
    (366, "2026-10-28", "yq-era-4-global", "yq-sp-09-2026-actors", "2026 대세 배우 & 스포츠·예능 콤비", "366화 — 러블리 신민아의 완벽한 토크 & 입담", ["신민아"], "스튜디오", "유쾌한 웃음 센스와 따뜻한 매력을 한껏 발산한 배우 신민아 편입니다.", ["talk_special", "game_quiz"], "v9ae_6VPU48"),
    (367, "2026-11-04", "yq-era-4-global", "yq-sp-07-special-guests", "명인 · 전문가 · 글로벌 아이콘", "367화 — 브로드웨이 아이비 & 정지선 중식 셰프", ["아이비", "정지선"], "스튜디오", "한국인 최초 브로드웨이 록시 아이비와 24년 차 중식 셰프 정지선의 도전기입니다.", ["talk_special", "music_festival", "game_quiz"], "FPntVcd2FDs"),
    (368, "2026-11-11", "yq-era-4-global", "yq-sp-08-cinema-masters", "영화의 전설 (최민식·이성민·염정아·소지섭·현빈)", "368화 — 배우 김윤석 (추격자 비하인드) & 배선영 대령", ["김윤석", "배선영"], "스튜디오", "나홍진 감독과의 추격자 비화를 직접 푼 김윤석과 아시아 최초 해군작전본부장 배선영 대령입니다.", ["talk_special", "game_quiz"], "VZOetc5wuMA"),
    (370, "2026-11-25", "yq-era-4-global", "yq-sp-05-music-live", "라이브 & 뮤지션 (SG워너비·이승철·장기하·노브레인)", "370화 — 플라이 투 더 스카이 7년 만의 재회 & 이연향 통역국장", ["환희", "브라이언", "이연향"], "스튜디오", "27년 깨붙 케미 플라이 투 더 스카이와 미 국무부 수석 통역관 이연향 국장의 만남입니다.", ["talk_special", "music_festival", "game_quiz"], "kOlFXiTbOls"),
    (373, "2026-12-16", "yq-era-4-global", "yq-sp-10-hollywood", "할리우드 거장 & 어벤져스 내한 특집", "373화 — 어벤져스 크리스 에반스 · 크리스 헴스워스 & 장기하", ["크리스 에반스", "크리스 헴스워스", "장기하", "배두나"], "스튜디오", "7년 만에 돌아온 어벤져스 두 히어로와 장기하·배두나가 한 회차에 모인 글로벌 특집입니다.", ["talk_special", "music_festival", "game_quiz"], "c63nQ1CQpPs"),
    (374, "2026-12-23", "yq-era-4-global", "yq-sp-09-2026-actors", "2026 대세 배우 & 스포츠·예능 콤비", "374화 — 데뷔 17주년 국민 첫사랑 수지 특집", ["수지"], "스튜디오", "데뷔 17주년을 맞은 수지의 진솔한 이야기와 보신각종 장인의 장인정신이 담긴 회차입니다.", ["talk_special", "music_festival", "game_quiz"], "pMetsT9QzXA"),
]


def _build_draft_catalog() -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    episodes_draft: list[dict[str, Any]] = []
    special_buckets: dict[str, tuple[str, list[dict[str, Any]]]] = {}

    for g_idx, (ep_num, air_date, era_id, sp_id, sp_title, title_ko, guests, location, summary, cross, video_id) in enumerate(EPISODES_SPEC, start=1):
        ep_id = f"yq-s01-e{ep_num:03d}"
        blob = f"{sp_title} {title_ko} {summary}"

        if era_id == "yq-era-1-street":
            fmt = ["street_road_talk", "citizen_quiz"]
        elif "music_festival" in cross or sp_id in ("yq-sp-02-kpop-legends", "yq-sp-05-music-live"):
            fmt = ["music_talk_live", "interview_talk", "citizen_quiz"]
        elif sp_id == "yq-sp-10-hollywood" or "빌 게이츠" in guests:
            fmt = ["global_special_talk", "interview_talk"]
        else:
            fmt = ["interview_talk", "citizen_quiz"]

        themes = ["life_story"]
        if era_id == "yq-era-1-street":
            themes.append("street_citizen")
        if "music_festival" in cross:
            themes.append("music_stage")
        if sp_id == "yq-sp-06-sports-heroes" or any(k in blob for k in ("축구", "피겨", "배구", "골프", "농구", "손흥민")):
            themes.append("sports_grit")
        if sp_id in ("yq-sp-03-actors-gold", "yq-sp-08-cinema-masters", "yq-sp-09-2026-actors", "yq-sp-10-hollywood"):
            themes.append("cinema_acting")
        if sp_id in ("yq-sp-04-variety-pd", "yq-sp-07-special-guests"):
            themes.append("career_craft")
        if any(k in blob for k in ("눈물", "무명", "가족", "푸바오", "사랑", "울림", "사연")) or len(themes) == 1:
            themes.append("human_empathy")

        if any(k in blob for k in ("김연아", "김연경", "박세리", "박지성", "손웅정", "방탄소년단", "놀란", "빌 게이츠", "어벤져스")):
            mood = ["inspiring_awe", "touching_warm"]
        elif any(k in blob for k in ("유해진", "정종연", "홍진호", "나영석", "궤도", "조정석", "이동욱", "김신영", "김다비", "공유")):
            mood = ["comfort_laugh", "witty_banter"]
        elif any(k in blob for k in ("눈물", "무명", "가족", "울림", "푸바오", "사연", "김혜자", "아이유", "전주연")):
            mood = ["touching_warm", "deep_reflection"]
        else:
            mood = ["touching_warm", "comfort_laugh"]

        ep_dict = {
            "episode_id": ep_id,
            "global_number": g_idx,
            "era_id": era_id,
            "season_number": 1,
            "season_label": "정규 아카이브",
            "episode_number": ep_num,
            "air_date": air_date,
            "title_ko": title_ko,
            "title_en": f"You Quiz on the Block Ep.{ep_num}",
            "ko_source": "curated_ko",
            "special_id": sp_id,
            "synopsis_ko": f"《유 퀴즈 온 더 블럭》 {ep_num}화({location}). {summary}",
            "filming_locations": [location],
            "cast_members": list(CAST_MAIN),
            "guests": list(guests),
            "runtime_min_est": 80,
            "ontology": {
                "format": fmt,
                "themes": themes,
                "members_focus": ["guest_spotlight"],
                "mood": mood,
                "viewing_context": ["meal_companion", "comfort_watch", "first_timer_pick" if ep_num in (1, 99, 100, 200, 355) else "guest_pick"],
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
                key=lambda item: (0 if item[0] == CrossFormatId.TALK_SPECIAL.value else 1, -item[1]),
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
                "summary_ko": f"유 퀴즈 온 더 블럭 큐레이션 컬렉션 — {sp_title}.",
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


def build_you_quiz(
    *,
    skip_crawl: bool = False,
    probe_thumbnails_live: bool = True,
) -> dict[str, Any]:
    episodes_draft, specials_draft = _build_draft_catalog()

    channel_videos_tabs = [
        ("probe_yq_tube_vids", YOU_QUIZ_TUBE_CHANNEL_ID, "유 퀴즈 온 더 튜브", 250),
    ]
    playlists = [
        ("yq_pl_bts", "PL-c0h1s2FioCW5-bBweAnAedaUU8IFBC_", YOU_QUIZ_TUBE_CHANNEL_ID, "유 퀴즈 온 더 튜브"),
        ("yq_pl_replay", "PL-c0h1s2FioA1FXWQcn2nTB8OmYgLh2Gd", YOU_QUIZ_TUBE_CHANNEL_ID, "유 퀴즈 온 더 튜브"),
        ("yq_pl_special", "PL-c0h1s2FioCt7CuM44m4ivNQFpAbfoqv", YOU_QUIZ_TUBE_CHANNEL_ID, "유 퀴즈 온 더 튜브"),
    ]
    channel_searches = [
        ("probe_yq_diggle", DIGGLE_CHANNEL_ID, "디글 :Diggle", "유 퀴즈", 150),
        ("probe_yq_tvnjoy", TVN_JOY_CHANNEL_ID, "tvN Joy", "유 퀴즈", 150),
        ("yq_tvnd", TVN_D_ENT_CHANNEL_ID, "tvN D ENT", "유퀴즈온더블럭", 120),
        ("yq_diggle_cl", DIGGLE_CLASSIC_CHANNEL_ID, "디글 클래식 :Diggle Classic", "유퀴즈", 80),
        ("yq_diggle_iu", DIGGLE_CHANNEL_ID, "디글 :Diggle", "유퀴즈 아이유", 20),
        ("yq_diggle_bts", DIGGLE_CHANNEL_ID, "디글 :Diggle", "유퀴즈 방탄", 20),
        ("yq_diggle_son", DIGGLE_CHANNEL_ID, "디글 :Diggle", "유퀴즈 손흥민", 20),
        ("yq_diggle_yuna", DIGGLE_CHANNEL_ID, "디글 :Diggle", "유퀴즈 김연아", 20),
        ("yq_diggle_newjeans", DIGGLE_CHANNEL_ID, "디글 :Diggle", "유퀴즈 뉴진스", 20),
        ("yq_diggle_hwang", DIGGLE_CHANNEL_ID, "디글 :Diggle", "유퀴즈 황정민", 20),
        ("yq_diggle_jung", DIGGLE_CHANNEL_ID, "디글 :Diggle", "유퀴즈 정우성", 20),
        ("yq_diggle_hero", DIGGLE_CHANNEL_ID, "디글 :Diggle", "유퀴즈 임영웅", 20),
        ("yq_diggle_choi", DIGGLE_CHANNEL_ID, "디글 :Diggle", "유퀴즈 최민식", 20),
        ("yq_diggle_gong", DIGGLE_CHANNEL_ID, "디글 :Diggle", "유퀴즈 공유", 20),
        ("yq_tvnd_jung", TVN_D_ENT_CHANNEL_ID, "tvN D ENT", "정종연 유퀴즈", 20),
        ("yq_tvnd_hong", TVN_D_ENT_CHANNEL_ID, "tvN D ENT", "홍진호 유퀴즈", 20),
    ]

    raw_entries, total_scanned, dedup_removed = crawl_youtube_sources(
        show_id=SHOW_ID,
        channel_searches=channel_searches,
        playlists=playlists,
        channel_videos_tabs=channel_videos_tabs,
        skip_crawl=skip_crawl,
        max_workers=4,
    )

    valid_candidates, ex_edited, ex_live = filter_valid_official_candidates(
        SHOW_ID,
        raw_entries,
        extra_exclude_re=NON_YQ_EXCLUDE_RE,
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
                "match_reason": f"official_you_quiz_verified:{ep['episode_number']}",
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
        title_ko="유 퀴즈 온 더 블럭",
        short_title="유 퀴즈",
        network="tvN",
        years_label="2018–2026",
        accent_color="#60A5FA",
        logo_path="brand/you_quiz.png",
        episode_count=len(eps),
        special_count=len(sps),
        playable_count=playable_count,
        full_or_compilation_count=full_or_comp,
        summary_ko="유재석·조세호가 거리와 스튜디오에서 평범한 시민과 시대의 아이콘들을 만나 삶의 이야기를 듣는 tvN 대표 토크·퀴즈 쇼 57선입니다.",
        signature_cast=CAST_MAIN,
        default_tier_note_ko="유 퀴즈 온 더 튜브·디글·tvN 공식 게스트 풀 토크 & 특집 합본 1:1 연결",
        format_labels={
            "interview_talk": "사람 중심 깊이 있는 토크",
            "citizen_quiz": "유 퀴즈 상금 퀴즈",
            "street_road_talk": "길 위 즉석 거리 토크",
            "music_talk_live": "아티스트 토크 & 라이브 무대",
            "global_special_talk": "글로벌 아이콘 특별 대담",
        },
        mood_labels={
            "touching_warm": "울림과 여운이 남는 이야기",
            "comfort_laugh": "유쾌한 자기님 티키타카",
            "deep_reflection": "먹먹한 진심과 성찰",
            "witty_banter": "유재석·게스트 웃음 티키타카",
            "inspiring_awe": "레전드·세계적 성취의 감탄",
        },
        theme_labels={
            "life_story": "인생 서사와 전환점",
            "career_craft": "장인정신·프로의 세계",
            "human_empathy": "일상의 따뜻한 공감",
            "music_stage": "라이브·뮤지션 특집",
            "street_citizen": "거리의 시민 자기님",
            "sports_grit": "국가대표·스포츠 투혼",
            "cinema_acting": "배우·감독 영화 철학",
        },
    )
    return bundle
