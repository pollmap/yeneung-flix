from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from pipeline.models import (
    CROSS_FORMAT_DEFINITIONS,
    PLAYABLE_STATUSES,
    BridgeEpisodeRef,
    Episode,
    RelationshipCatalog,
    ShowId,
    ShowRelationship,
    UniverseMeta,
)

UNIVERSE_DEFINITIONS: list[UniverseMeta] = [
    UniverseMeta(
        universe_id="terrestrial_legends",
        title_ko="지상파 레전드",
        short_title="지상파 레전드",
        accent_color="#E50914",
        show_ids=["mudo", "1n2d", "running_man"],
        meaning_ko="MBC·KBS·SBS 지상파 3사의 주말 황금시간대를 지배하며 한국 리얼 버라이어티의 문법을 완성한 3대 레전드입니다.",
        core_dna="현장 추격·야생 복불복·대형 장기 특집",
        signature_traits=["지상파 3사 대표작", "야외 로케이션", "국민 예능 멤버십"],
    ),
    UniverseMeta(
        universe_id="brain_mystery",
        title_ko="두뇌 · 추리 유니버스",
        short_title="두뇌 · 추리",
        accent_color="#F5C518",
        show_ids=["great_escape", "the_genius", "crime_scene"],
        meaning_ko="데스매치 심리전, 초대형 밀실 방탈출, 롤플레잉 살인 추리가 한 축으로 이어지는 한국 두뇌·추리 예능 계보입니다.",
        core_dna="심리전·현장 단서 추리·초대형 세트",
        signature_traits=["두뇌 심리전", "롤플레잉 추리", "밀실 방탈출"],
    ),
    UniverseMeta(
        universe_id="na_pd_universe",
        title_ko="나영석 유니버스",
        short_title="나영석 유니버스",
        accent_color="#FB923C",
        show_ids=["njttw", "kangs_kitchen", "earth_arcade", "game_caterers"],
        meaning_ko="신서유기 공약에서 강식당이 탄생하고, 인물퀴즈·랜덤 댄스 문법이 출장 십오야와 지구오락실로 확장된 세계관입니다.",
        core_dna="드래곤볼·인물퀴즈·직계 외전·무삭제 웹 문법",
        signature_traits=["나영석 PD 사단", "직계 스핀오프", "인물·음악 퀴즈"],
    ),
    UniverseMeta(
        universe_id="talk_classroom",
        title_ko="토크 · 교실 스페셜",
        short_title="토크 · 교실",
        accent_color="#60A5FA",
        show_ids=["you_quiz", "knowing_bros"],
        meaning_ko="사람의 인생을 듣는 인터뷰와 반말 교실 콩트·전학생 토크로 시대의 인물과 게스트가 빛나는 대표 토크·교실 라인업입니다.",
        core_dna="인물 중심 인터뷰·형님학교 콩트·게스트 퀴즈",
        signature_traits=["게스트 집중 조명", "유재석·강호동 진행", "밥친구 토크"],
    ),
]


def _resolve_bridge(
    bundles: dict[ShowId, dict[str, Any]],
    show_id: ShowId,
    preferred_ep_ids: list[str],
    role_ko: str,
) -> BridgeEpisodeRef:
    eps: list[Episode] = bundles[show_id]["episodes"]
    ep_map = {ep.episode_id: ep for ep in eps}
    chosen: Episode | None = None
    for eid in preferred_ep_ids:
        cand = ep_map.get(eid)
        if cand is not None and cand.youtube.availability_status.value in PLAYABLE_STATUSES:
            chosen = cand
            break
    if chosen is None:
        chosen = next(
            (ep for ep in eps if ep.youtube.availability_status.value in PLAYABLE_STATUSES),
            eps[0],
        )
    return BridgeEpisodeRef(
        show_id=show_id,
        episode_id=chosen.episode_id,
        special_id=chosen.special_id,
        title_ko=chosen.title_ko,
        role_ko=role_ko,
    )


def build_relationship_catalog(bundles: dict[ShowId, dict[str, Any]]) -> RelationshipCatalog:
    # 15 concrete, historically grounded cross-show relationships
    specs: list[dict[str, Any]] = [
        {
            "id": "rel-njttw-kangs_kitchen-spinoff",
            "from_show_id": "njttw",
            "to_show_id": "kangs_kitchen",
            "relation_type": "spinoff_direct",
            "relation_label_ko": "직계 외전",
            "bidirectional": True,
            "strength": 5,
            "title_ko": "송가락 공약에서 탄생한 직계 외전 강식당",
            "meaning_ko": "《신서유기4》 베트남 코끼리코 송가락 미션과 제작진 공약 협상에서 탄생해 제주·경주 식당 운영으로 직결된 대표 스핀오프입니다.",
            "shared_people": ["나영석 PD", "신효정 PD", "강호동", "이수근", "은지원", "안재현", "규현", "송민호", "피오"],
            "bridges": [
                ("njttw", ["nj-s04-e03", "nj-s04-e11"], "강식당 외전 공약 탄생 회차 (베트남 송가락)"),
                ("kangs_kitchen", ["kk-s01-e01"], "신서유기 멤버들의 제주 월령리 첫 개업"),
            ],
        },
        {
            "id": "rel-1n2d-njttw-pd_lineage",
            "from_show_id": "1n2d",
            "to_show_id": "njttw",
            "relation_type": "pd_lineage",
            "relation_label_ko": "PD 계보",
            "bidirectional": True,
            "strength": 5,
            "title_ko": "1박 2일 원년 멤버·나영석 사단 재결집",
            "meaning_ko": "KBS 《1박 2일 시즌 1》을 이끈 나영석 PD·이우정 작가와 강호동·이수근·은지원·이승기가 중국 시안 웹예능으로 재결집한 출발점입니다.",
            "shared_people": ["나영석 PD", "이우정 작가", "강호동", "이수근", "은지원", "이승기"],
            "bridges": [
                ("1n2d", ["1n2d-s01-e001"], "야생 복불복 원년 멤버 1화 출발점"),
                ("njttw", ["nj-s01-e01"], "1박 2일 원년 4인방의 시안 재결합"),
            ],
        },
        {
            "id": "rel-njttw-game_caterers-pd_lineage",
            "from_show_id": "njttw",
            "to_show_id": "game_caterers",
            "relation_type": "pd_lineage",
            "relation_label_ko": "PD 계보",
            "bidirectional": True,
            "strength": 5,
            "title_ko": "인물퀴즈·드래곤볼 게임의 출장 포맷 진화",
            "meaning_ko": "《신서유기》에서 완성된 인물퀴즈·이어말하기·땡! 진행 문법이 타 기획사와 드라마 현장을 직접 찾아가는 출장 포맷으로 독립했습니다.",
            "shared_people": ["나영석 PD", "신효정 PD", "송민호", "피오"],
            "bridges": [
                ("njttw", ["nj-s08-e07"], "인물퀴즈 오답 레전드 (고길동 사건)"),
                ("game_caterers", ["gc-s01-e03", "gc-s01-e01"], "신서유기 게임 배달 원형 재연"),
            ],
        },
        {
            "id": "rel-game_caterers-earth_arcade-pd_lineage",
            "from_show_id": "game_caterers",
            "to_show_id": "earth_arcade",
            "relation_type": "pd_lineage",
            "relation_label_ko": "PD 계보",
            "bidirectional": True,
            "strength": 5,
            "title_ko": "채널십오야 문법과 Z세대 지락이들의 결합",
            "meaning_ko": "《출장 십오야》가 정립한 채널십오야 무삭제 편집·고속 퀴즈 템포가 박현용 PD·나영석 PD의 《뿅뿅 지구오락실》로 이어졌습니다.",
            "shared_people": ["나영석 PD", "박현용 PD", "안유진"],
            "bridges": [
                ("game_caterers", ["gc-s02-e29", "gc-s03-e47"], "안유진 활약이 돋보인 스타쉽 출장편"),
                ("earth_arcade", ["ea-sp-e01", "ea-s01-e01"], "채널십오야 85분 무삭제 풀버전 계보"),
            ],
        },
        {
            "id": "rel-the_genius-great_escape-pd_lineage",
            "from_show_id": "the_genius",
            "to_show_id": "great_escape",
            "relation_type": "pd_lineage",
            "relation_label_ko": "PD 계보",
            "bidirectional": True,
            "strength": 5,
            "title_ko": "정종연 PD의 두뇌 게임에서 초대형 밀실로",
            "meaning_ko": "《더 지니어스》의 치밀한 게임 룰 설계를 구축한 정종연 PD가 스튜디오를 벗어나 초대형 물리 세트와 세계관(DTCU) 방탈출로 확장한 계보입니다.",
            "shared_people": ["정종연 PD"],
            "bridges": [
                ("the_genius", ["tg-s01-e01", "tg-s03-e10"], "정종연표 두뇌 서바이벌 설계의 시작"),
                ("great_escape", ["ge-s01-e03", "ge-s03-e01"], "초대형 세트와 DTCU 세계관 확장"),
            ],
        },
        {
            "id": "rel-great_escape-crime_scene-genre_twin",
            "from_show_id": "great_escape",
            "to_show_id": "crime_scene",
            "relation_type": "genre_twin",
            "relation_label_ko": "장르 쌍둥이",
            "bidirectional": True,
            "strength": 5,
            "title_ko": "밀실 방탈출과 롤플레잉 살인 추리의 양대 축",
            "meaning_ko": "현장 단서와 암호를 조합해 밀실을 뚫는 《대탈출》과 용의자 연기로 진범을 가리는 《크라임씬》은 한국 추리 예능의 두 기둥입니다.",
            "shared_people": ["정종연·윤현준 추리 문법"],
            "bridges": [
                ("great_escape", ["ge-s02-e05", "ge-s01-e03"], "고밀도 현장 단서 추리 대표작"),
                ("crime_scene", ["cs-s02-e10", "cs-s03-e06"], "산장·숙다방 고립 밀실 추리 명작"),
            ],
        },
        {
            "id": "rel-the_genius-crime_scene-cast_bridge",
            "from_show_id": "the_genius",
            "to_show_id": "crime_scene",
            "relation_type": "cast_bridge",
            "relation_label_ko": "출연진 가교",
            "bidirectional": True,
            "strength": 5,
            "title_ko": "홍진호·장동민·오현민이 넘나든 추리·심리 명승부",
            "meaning_ko": "《더 지니어스》 우승자 홍진호·장동민과 오현민·강용석 등이 《크라임씬》의 핵심 플레이어로 활약하며 날카로운 심리전 DNA를 공유했습니다.",
            "shared_people": ["홍진호", "장동민", "오현민", "강용석"],
            "bridges": [
                ("the_genius", ["tg-s01-e07", "tg-s04-e12"], "홍진호·장동민 우승 서사 대표 회차"),
                ("crime_scene", ["cs-s02-e09", "cs-s03-e02"], "홍진호·장동민의 치밀한 크라임씬 추리"),
            ],
        },
        {
            "id": "rel-mudo-running_man-cast_bridge",
            "from_show_id": "mudo",
            "to_show_id": "running_man",
            "relation_type": "cast_bridge",
            "relation_label_ko": "출연진 가교",
            "bidirectional": True,
            "strength": 5,
            "title_ko": "유재석·하하가 스튜디오 추격전을 일요 레이스로",
            "meaning_ko": "《무한도전》 여의도 추격전으로 추격 포맷을 개척한 유재석·하하가 《런닝맨》에서 매주 펼쳐지는 이름표·스파이 레이스로 발전시켰습니다.",
            "shared_people": ["유재석", "하하"],
            "bridges": [
                ("mudo", ["ic-s03-e110"], "한국 예능 추격전 포맷의 원형 (돈 갖고 튀어라)"),
                ("running_man", ["rm-s01-e038", "rm-s01-e074"], "유임스본드 물총 스파이·초능력 레이스"),
            ],
        },
        {
            "id": "rel-mudo-you_quiz-cast_bridge",
            "from_show_id": "mudo",
            "to_show_id": "you_quiz",
            "relation_type": "cast_bridge",
            "relation_label_ko": "출연진 가교",
            "bidirectional": True,
            "strength": 5,
            "title_ko": "유재석·조세호의 호흡이 거리·인물 토크로",
            "meaning_ko": "《무한도전》 후반부를 함께 달린 유재석과 조세호(프로불참러 합류)가 몸으로 부딪히는 버라이어티를 넘어 사람 중심 토크쇼 《유 퀴즈》로 나아갔습니다.",
            "shared_people": ["유재석", "조세호"],
            "bridges": [
                ("mudo", ["ic-s03-e410", "ic-s03-e406"], "유재석의 대중 공감·인터뷰 진행력 정점"),
                ("you_quiz", ["yq-s01-e001", "yq-s01-e100"], "유재석·조세호의 거리 토크와 100회 특집"),
            ],
        },
        {
            "id": "rel-1n2d-knowing_bros-cast_bridge",
            "from_show_id": "1n2d",
            "to_show_id": "knowing_bros",
            "relation_type": "cast_bridge",
            "relation_label_ko": "출연진 가교",
            "bidirectional": True,
            "strength": 5,
            "title_ko": "강호동·이수근의 야생 호흡이 토요일 형님학교로",
            "meaning_ko": "《1박 2일》에서 검증된 강호동·이수근의 찰떡 티키타카가 스튜디오 반말 교실 콩트 《아는 형님》의 중심축으로 자리 잡았습니다.",
            "shared_people": ["강호동", "이수근", "이승기"],
            "bridges": [
                ("1n2d", ["1n2d-s01-e046", "1n2d-s01-e001"], "강호동·이수근 야생 콤비 전성기"),
                ("knowing_bros", ["kb-s01-e550"], "이승기가 직접 밝힌 1박 2일 강호동 에피소드"),
            ],
        },
        {
            "id": "rel-1n2d-great_escape-cast_bridge",
            "from_show_id": "1n2d",
            "to_show_id": "great_escape",
            "relation_type": "cast_bridge",
            "relation_label_ko": "출연진 가교",
            "bidirectional": True,
            "strength": 4,
            "title_ko": "강호동·김종민 야생 파트너의 밀실 재회",
            "meaning_ko": "《1박 2일》에서 어리바리 천재·야생 맏형 케미를 보여주던 김종민과 강호동이 《대탈출》의 '김발견·힘호동' 콤비로 부활했습니다.",
            "shared_people": ["강호동", "김종민"],
            "bridges": [
                ("1n2d", ["1n2d-s01-e082"], "김종민·강호동의 1박 2일 국민 여정"),
                ("great_escape", ["ge-s01-e01", "ge-s01-e03"], "김종민의 직감 '김발견'이 빛난 밀실 첫 탈출"),
            ],
        },
        {
            "id": "rel-game_caterers-earth_arcade-format_dna",
            "from_show_id": "game_caterers",
            "to_show_id": "earth_arcade",
            "relation_type": "format_dna",
            "relation_label_ko": "포맷 연결",
            "bidirectional": True,
            "strength": 5,
            "title_ko": "인물퀴즈·음악퀴즈·랜덤 댄스 3종 DNA 공유",
            "meaning_ko": "제작진의 가차 없는 '땡!'과 K-POP 랜덤 플레이 댄스, 인물 퀴즈 오답 퍼레이드가 두 프로그램의 웃음 공식을 관통합니다.",
            "shared_people": ["나영석 PD", "채널십오야 제작진"],
            "bridges": [
                ("game_caterers", ["gc-s03-e46", "gc-s02-e25"], "밴드까지 출격한 역대급 랜덤 댄스·음악 퀴즈"),
                ("earth_arcade", ["ea-s01-e06", "ea-s02-e06"], "지락이들의 제작진 항복 선언 랜덤 댄스"),
            ],
        },
        {
            "id": "rel-knowing_bros-earth_arcade-format_dna",
            "from_show_id": "knowing_bros",
            "to_show_id": "earth_arcade",
            "relation_type": "format_dna",
            "relation_label_ko": "포맷 연결",
            "bidirectional": True,
            "strength": 4,
            "title_ko": "믹스 음악 퀴즈·고요 속의 외침 예능감 연결",
            "meaning_ko": "《아는 형님》 교실 후반부 '믹스 음악 퀴즈·고요 속의 외침'의 스피드 대결 문법이 《지구오락실》에서 세대를 넘어 변주됩니다.",
            "shared_people": ["안유진", "강호동", "이수근", "김희철"],
            "bridges": [
                ("knowing_bros", ["kb-s01-e347", "kb-s01-e178"], "안유진·아이브가 형님학교에서 펼친 교실 게임"),
                ("earth_arcade", ["ea-s01-e07", "ea-s03-e02"], "고요 속의 외침·도파민 음악 퀴즈"),
            ],
        },
        {
            "id": "rel-running_man-great_escape-format_dna",
            "from_show_id": "running_man",
            "to_show_id": "great_escape",
            "relation_type": "format_dna",
            "relation_label_ko": "포맷 연결",
            "bidirectional": True,
            "strength": 4,
            "title_ko": "좀비·타임슬립·비밀 첩보 고몰입 특집 DNA",
            "meaning_ko": "《런닝맨》의 여고 괴담 좀비·환생·시간여행 특집이 선보인 서사형 예능 스케일이 《대탈출》의 좀비 폐병원·타임머신으로 이어집니다.",
            "shared_people": ["유재석·김종국 vs 강호동·김종민 대형 특집 계보"],
            "bridges": [
                ("running_man", ["rm-s01-e098", "rm-s01-e196"], "여고 괴담 좀비 특집 & 시간여행 레이스"),
                ("great_escape", ["ge-s03-e02", "ge-s03-e01"], "좀비 공장 & 타임머신 연구실 시공간 서사"),
            ],
        },
        {
            "id": "rel-the_genius-you_quiz-cast_bridge",
            "from_show_id": "the_genius",
            "to_show_id": "you_quiz",
            "relation_type": "cast_bridge",
            "relation_label_ko": "출연진 가교",
            "bidirectional": True,
            "strength": 4,
            "title_ko": "정종연 PD·홍진호가 유 퀴즈에서 회고한 두뇌 서바이벌",
            "meaning_ko": "《더 지니어스》의 설계자 정종연 PD와 초대 우승자 홍진호가 《유 퀴즈》에 직접 출연해 2인자 밈과 두뇌 예능 비화를 풀어냈습니다.",
            "shared_people": ["정종연 PD", "홍진호"],
            "bridges": [
                ("the_genius", ["tg-s01-e07", "tg-s01-e12"], "홍진호 오픈패스·시즌1 우승 명장면"),
                ("you_quiz", ["yq-s01-e138", "yq-s01-e240"], "정종연 PD·홍진호 유 퀴즈 출연 토크"),
            ],
        },
    ]

    relationships: list[ShowRelationship] = []
    for sp in specs:
        bridges = [
            _resolve_bridge(bundles, sid, ep_ids, role_ko)
            for sid, ep_ids, role_ko in sp["bridges"]
        ]
        relationships.append(
            ShowRelationship(
                id=sp["id"],
                from_show_id=sp["from_show_id"],
                to_show_id=sp["to_show_id"],
                relation_type=sp["relation_type"],
                relation_label_ko=sp["relation_label_ko"],
                bidirectional=sp["bidirectional"],
                strength=sp["strength"],
                title_ko=sp["title_ko"],
                meaning_ko=sp["meaning_ko"],
                shared_people=sp["shared_people"],
                bridge_episodes=bridges,
            )
        )

    return RelationshipCatalog(
        generated_at=datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        universes=UNIVERSE_DEFINITIONS,
        relationships=relationships,
        cross_formats=CROSS_FORMAT_DEFINITIONS,
    )
