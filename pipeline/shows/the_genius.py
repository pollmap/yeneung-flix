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

SHOW_ID = "the_genius"

CAST_S1 = ["홍진호", "김경란", "이상민", "성규", "박은지", "김구라", "이준석", "최정문", "김풍", "차유람", "최창엽", "김민서", "차민수"]
CAST_S2 = ["이상민", "임요환", "유정현", "은지원", "조유영", "홍진호", "노홍철", "이두희", "이은결", "임윤선", "김재경", "남휘종", "이다혜"]
CAST_S3 = ["장동민", "오현민", "최연승", "하연주", "김유현", "신아영", "이종범", "김정훈", "남휘종", "강용석", "유수진", "권주리", "김경훈"]
CAST_S4 = ["장동민", "김경훈", "오현민", "홍진호", "이준석", "김유현", "이상민", "김경란", "최정문", "최연승", "유정현", "임요환", "임윤선"]
CAST_SIGNATURE = ["홍진호", "장동민", "오현민", "이상민", "임요환", "김경란", "김경훈", "성규"]

NON_GENIUS_EXCLUDE_RE = re.compile(
    r"내친나똑|문제적\s*남자|ProblematicMen|유\s*퀴즈|유퀴즈|대탈출|MILEAGE\s*SOCCER|방시팝|데블스\s*플랜",
    re.I,
)

ERAS_DRAFT = [
    {
        "era_id": "tg-s1",
        "name_ko": "시즌 1 · 게임의 법칙 (2013)",
        "short_label": "게임의 법칙 (S1)",
        "start_date": "2013-04-26",
        "end_date": "2013-07-12",
        "episode_count": 12,
        "summary_ko": "국내 최초 심리·두뇌 서바이벌의 서막을 열며 홍진호의 '콩픈패스'와 전설적인 전략 게임을 탄생시킨 시즌 1입니다.",
        "core_cast": ["홍진호", "이상민", "김경란", "성규", "김구라", "박은지"],
    },
    {
        "era_id": "tg-s2",
        "name_ko": "시즌 2 · 룰 브레이커 (2013–2014)",
        "short_label": "룰 브레이커 (S2)",
        "start_date": "2013-12-07",
        "end_date": "2014-02-22",
        "episode_count": 12,
        "summary_ko": "임요환·은지원·노홍철 합류로 배신과 연합, 임요환의 가넷 거지 전략과 이상민의 우승 서사가 펼쳐진 시즌 2입니다.",
        "core_cast": ["이상민", "임요환", "유정현", "은지원", "홍진호", "노홍철"],
    },
    {
        "era_id": "tg-s3",
        "name_ko": "시즌 3 · 블랙 가넷 (2014)",
        "short_label": "블랙 가넷 (S3)",
        "start_date": "2014-10-01",
        "end_date": "2014-12-17",
        "episode_count": 12,
        "summary_ko": "장동민·오현민 '장오 연합'의 탄생과 역대 최고 완성도의 게임 밸런스로 극찬받은 시즌 3입니다.",
        "core_cast": ["장동민", "오현민", "최연승", "하연주", "김유현", "신아영"],
    },
    {
        "era_id": "tg-s4",
        "name_ko": "시즌 4 · 그랜드 파이널 (2015)",
        "short_label": "그랜드 파이널 (S4)",
        "start_date": "2015-06-27",
        "end_date": "2015-09-12",
        "episode_count": 12,
        "summary_ko": "역대 시즌 우승자와 강자들이 총출동해 시리즈 사상 최강의 두뇌전과 결승 명승부를 완성한 올스타 파이널입니다.",
        "core_cast": ["장동민", "김경훈", "오현민", "홍진호", "이준석", "이상민"],
    },
]

# 48 authentic episodes (S1-S4 x 12)
# (season, ep_num, air_date, main_match, death_match, summary, keywords, cross_extra)
EPISODES_SPEC: list[tuple[int, int, str, str, str, str, list[str], list[str]]] = [
    # Season 1 (게임의 법칙)
    (1, 1, "2013-04-26", "1·2·3 게임", "연승게임", "13인의 첫 만남과 숫자 카드 심리전으로 포문을 연 시즌 1 개막전입니다.", ["1·2·3", "123", "연승게임", "김민서"], ["skit_office"]),
    (1, 2, "2013-05-03", "대선 게임", "연승게임", "후보 3인의 공약과 지지율 거래, 배신이 얽힌 정치 시뮬레이션 메인 매치입니다.", ["대선", "개표", "이준석", "김구라"], ["skit_office"]),
    (1, 3, "2013-05-10", "풍요와 기근", "가위바위보", "빵과 물의 분배 속에 탐욕과 신뢰가 충돌하는 자원 분배 심리전입니다.", ["풍요와 기근", "차민수"], []),
    (1, 4, "2013-05-17", "좀비 게임", "전략 윷놀이", "인간과 숙주 좀비 간의 숨 막히는 감염 추리와 이상민의 촉이 빛난 명회차입니다.", ["좀비", "zombie", "전략 윷놀이"], ["skit_office"]),
    (1, 5, "2013-05-24", "사기 경마", "전략 윷놀이", "단서 거래를 통해 우승 말을 맞히는 추리와 성규의 활약이 돋보인 회차입니다.", ["사기경마", "사기 경마", "성규"], []),
    (1, 6, "2013-05-31", "도둑 잡기", "베팅 가위바위보", "팀 간 밀실 협상과 배신이 난무하며 연합 구도가 재편되는 치열한 중반전입니다.", ["도둑 잡기", "도둑잡기", "무릎까지 꿇은", "김풍"], []),
    (1, 7, "2013-06-07", "오픈, 패스", "인디언 포커", "홍진호가 모두의 예상을 깨고 1인 우승을 거둔 레전드 '콩픈패스' 회차입니다.", ["오픈, 패스", "오픈패스", "콩픈패스", "인디언 포커"], ["long_challenge"]),
    (1, 8, "2013-06-14", "콩의 딜레마", "이미지 게임", "다수의 연합에 맞서 홍진호가 규칙의 맹점을 파고든 '콩대콩' 전설의 회차입니다.", ["콩의 딜레마", "콩대콩", "콩진호"], ["long_challenge"]),
    (1, 9, "2013-06-21", "수식 경매", "결! 합!", "성규의 '나누기 10' 승부수와 최정문·김경란의 치열한 데스매치가 펼쳐집니다.", ["수식 경매", "나누기 10", "성규"], []),
    (1, 10, "2013-06-28", "협동 홀덤", "인디언 포커", "게스트와 한 팀을 이뤄 펼치는 포커 심리전과 가넷 쟁탈전입니다.", ["협동 홀덤", "홀덤", "인디언 포커"], []),
    (1, 11, "2013-07-05", "5:5 게임", "같은 그림 찾기", "결승 진출자 2인을 가리는 준결승전과 극한의 기억력·심리전 데스매치입니다.", ["5:5", "같은 그림 찾기", "이상민", "홍진호"], ["long_challenge"]),
    (1, 12, "2013-07-12", "결승전 — 인디언 포커·결! 합!·같은 숫자 찾기", "최종 결승전", "홍진호와 김경란이 탈락자들의 아이템 지원을 안고 맞붙는 시즌 1 그랜드 파이널입니다.", ["결승", "홍진호", "김경란"], ["long_challenge", "talk_special"]),

    # Season 2 (룰 브레이커)
    (2, 1, "2013-12-07", "먹이사슬", "콰트로", "초식·육식 동물의 생존 먹이사슬과 은밀한 동맹이 폭발한 시즌 2 개막전입니다.", ["먹이사슬", "콰트로"], ["skit_office"]),
    (2, 2, "2013-12-14", "자리 바꾸기", "해달별", "번호석 점령과 비밀 협상이 얽힌 이동 전략 매치입니다.", ["자리 바꾸기", "해달별"], []),
    (2, 3, "2013-12-21", "왕 게임", "결! 합!", "왕과 반란군의 정체를 숨긴 채 권력 다툼을 벌이는 고전 심리전입니다.", ["왕 게임", "왕게임", "결! 합!"], ["skit_office"]),
    (2, 4, "2013-12-28", "암전 게임", "해달별", "완전 암흑 속 촉각과 기억만으로 팀 승리를 이끄는 극한 감각 대결입니다.", ["암전 게임", "blackout"], []),
    (2, 5, "2014-01-04", "7계명", "레이저 장기", "각자 다른 비밀 규칙이 숨겨진 계명 보드를 추리해 우승하는 게임입니다.", ["7계명", "레이저 장기", "이은결"], []),
    (2, 6, "2014-01-11", "독점 게임", "절대평가", "신분증 은닉과 연합 파괴로 논란과 파란을 일으킨 중반전 분수령입니다.", ["독점 게임", "이두희", "홍진호"], []),
    (2, 7, "2014-01-18", "신의 판결", "인디언 홀덤", "전 시즌 우승자 홍진호와 임요환의 운명적 '임진록' 인디언 홀덤 데스매치입니다.", ["인디언 홀덤", "임요환", "홍진호", "신의 판결"], ["long_challenge"]),
    (2, 8, "2014-01-25", "마이너스 경매", "같은 그림 찾기", "마이너스 숫자를 피하며 연속 숫자 세트를 완성하는 치밀한 경매 심리전입니다.", ["마이너스 경매", "EP.8"], []),
    (2, 9, "2014-02-01", "정리해고", "흑과 백", "회사원 직급과 해고 규칙을 이용해 생존을 도모하는 오피스형 심리 매치입니다.", ["정리해고", "흑과 백", "임요환"], ["skit_office"]),
    (2, 10, "2014-02-08", "빅딜 게임", "인디언 홀덤", "게스트들과의 컬러 희소성 협상으로 우승을 겨루는 거래 게임입니다.", ["빅딜", "EP.10", "인디언 홀덤"], []),
    (2, 11, "2014-02-15", "엘리베이터 게임", "흑과 백", "최후의 결승 티켓을 건 준결승 엘리베이터 이동 전략 대결입니다.", ["엘리베이터", "임요환", "은지원", "흑과 백"], ["long_challenge"]),
    (2, 12, "2014-02-22", "결승전 — 인디언 홀덤·진실 탐지기·콰트로", "최종 결승전", "전략가 이상민과 황제 임요환의 치열한 시즌 2 최종 우승 결정전입니다.", ["결승", "임요환", "이상민"], ["long_challenge", "talk_special"]),

    # Season 3 (블랙 가넷)
    (3, 1, "2014-10-01", "과일 가게", "흑과 백 II", "장동민의 등장과 김경훈의 첫 배신이 강렬한 인상을 남긴 시즌 3 첫 회입니다.", ["과일 가게", "Fruit Store", "Fruit Shop", "흑과 백"], []),
    (3, 2, "2014-10-08", "배심원 게임", "베팅! 가위바위보", "시민과 범죄자의 진영 추리가 빛나는 법정형 배심원 심리 매치입니다.", ["배심원", "장동민", "이종범"], ["skit_office"]),
    (3, 3, "2014-10-15", "중간 달리기", "양면 포커", "1등도 꼴찌도 아닌 중간 순위를 지켜야 사는 협동과 배신의 레이스입니다.", ["중간 달리기", "양면 포커"], []),
    (3, 4, "2014-10-22", "검과 방패", "결! 합!", "리더의 정체를 숨기고 상대 리더를 저격하는 팀전 '장동민의 촉' 레전드 편입니다.", ["검과 방패", "Sword and Shield"], ["skit_office"]),
    (3, 5, "2014-10-29", "광부 게임", "십이장기", "광석 무게의 미세한 차이를 간파한 갓동민과 오현민의 첫 십이장기 명승부입니다.", ["광부 게임", "Miner Game", "십이장기"], ["long_challenge"]),
    (3, 6, "2014-11-05", "폭풍의 증권시장", "베팅! 흑과 백", "주가 변동 힌트를 조합해 막대한 수익을 올린 장오 연합 완성의 회차입니다.", ["증권시장", "장오", "장동민"], []),
    (3, 7, "2014-11-12", "별자리 게임", "베팅! 가위바위보", "별자리 카드 교환과 연맹 간 견제가 치열했던 후반전 도입부입니다.", ["별자리", "김유현", "하연주"], []),
    (3, 8, "2014-11-19", "투자와 기부", "기억의 미로", "공공재 투자와 이기적 수전노·독지가 전략이 맞부딪힌 게임입니다.", ["투자와 기부", "기억의 미로", "141119"], []),
    (3, 9, "2014-11-26", "중간 달리기 II", "모노레일", "역대급 계산과 릴레이 협상으로 펼쳐진 두 번째 중간 달리기입니다.", ["중간 달리기", "최연승 연합", "모노레일"], []),
    (3, 10, "2014-12-03", "체인 옥션", "모노레일", "사칙연산 타일 경매로 1000만원 상금에 도전한 오현민의 수식 마스터피스입니다.", ["체인 옥션", "Chain Auction", "나누기", "오현민"], []),
    (3, 11, "2014-12-10", "의심 윷놀이", "베팅! 흑과 백", "게스트 김경훈의 트롤링과 오현민·장동민의 고뇌가 터진 준결승전입니다.", ["의심 윷놀이", "Suspicious Yut", "141210", "베팅! 흑과 백", "흑과 백"], ["long_challenge"]),
    (3, 12, "2014-12-17", "결승전 — 십이장기·같은 숫자 찾기·베팅! 가위바위보", "최종 결승전", "장동민과 오현민이 3라운드 접전 끝에 명승부를 완성한 시즌 3 결승전입니다.", ["결승", "십이장기", "같은숫자찾기", "베팅가위바위보", "블랙가넷 최종우승"], ["long_challenge", "talk_special"]),

    # Season 4 (그랜드 파이널)
    (4, 1, "2015-06-27", "신분 교환", "흑과 백 II", "올스타 13인이 사형수·귀족 신분 카드를 맞바꾸며 시즌 4의 막을 엽니다.", ["신분교환", "신분 교환", "Identity Exchange", "흑과 백"], ["skit_office"]),
    (4, 2, "2015-07-04", "호러 레이스", "전략 윷놀이", "몬스터 말 레이스와 연합 배신이 엇갈린 시즌 4 2회입니다.", ["호러 레이스", "호러레이스", "Horror Race"], []),
    (4, 3, "2015-07-11", "오늘의 메뉴", "베팅! 가위바위보", "메뉴 선택의 심리전과 김경훈·이상민의 베팅 가위바위보 명장면이 나온 회차입니다.", ["오늘의 메뉴", "Today's Menu", "베팅 가위바위보", "Betting Rock Paper Scissors"], []),
    (4, 4, "2015-07-18", "생선 가게", "같은 숫자 찾기", "오현민의 치밀한 히든 연맹 설계로 전세를 뒤집은 생선 가게 매치입니다.", ["생선가게", "생선 가게", "Fish Shop", "같은 숫자"], []),
    (4, 5, "2015-07-25", "충신과 역적", "인디언 포커", "원주율 100자리 최정문과 장동민의 촉 '어때 정문아'를 낳은 역대급 추리 게임입니다.", ["충신과 역적", "인디언 포커", "Indian Poker", "정문아"], ["skit_office"]),
    (4, 6, "2015-08-01", "가넷 도둑", "결! 합!", "가넷 도둑과 경찰의 밀실 심리로 장동민의 압도적 우승을 증명한 회차입니다.", ["가넷 도둑", "Garnet Thief", "결! 합!"], ["skit_office"]),
    (4, 7, "2015-08-08", "시드 포커", "양면 포커", "홍진호 vs 김유현의 양면 포커 명승부와 장동민의 반격이 담긴 7회입니다.", ["시드포커", "시드 포커", "Seed Poker", "양면 포커", "Double-Sided Poker"], []),
    (4, 8, "2015-08-15", "마이너스 경매 II", "모노레일", "장동민의 3분 만에 끝낸 전설의 모노레일 최단시간 기록이 나온 회차입니다.", ["모노레일", "Monorail", "마이너스 경매"], []),
    (4, 9, "2015-08-22", "호러 레이스 II", "콰트로", "탈락 게스트들이 복귀해 복수전을 펼친 호러 레이스 II입니다.", ["호러 레이스 II", "Horror Race II", "호러레이스"], []),
    (4, 10, "2015-08-29", "협동 홀덤", "십이장기", "성냥 퍼즐과 홀덤, 그리고 장동민 vs 오현민의 십이장기 리벤지 데스매치입니다.", ["협동홀덤", "협동 홀덤", "Cooperative Hold", "리벤지 십이장기", "12 Janggi Revenge"], ["long_challenge"]),
    (4, 11, "2015-09-05", "하우 머치", "매듭 짓기", "가격 추리와 분배, 그리고 이준석·김경훈·장동민의 준결승 매듭 짓기입니다.", ["하우머치", "하우 머치", "How Much", "매듭 짓기", "Knot"], ["long_challenge"]),
    (4, 12, "2015-09-12", "결승전 — 숫자 장기·미스터리 사인·베팅! 가위바위보", "최종 결승전", "장동민과 김경훈이 숫자 장기·미스터리 사인으로 격돌한 더 지니어스 최종 결승전입니다.", ["결승", "숫자장기", "숫자 장기", "Number Janggi", "미스터리 사인", "Mystery Sign"], ["long_challenge", "talk_special"]),
]

SPECIAL_GROUPS = [
    (1, 1, [1, 2, 3], "tg-sp-s01-01", "게임의 법칙 서막 (1~3화)", "1·2·3 게임과 대선 게임, 풍요와 기근으로 두뇌 서바이벌의 서막을 연 시즌 1 초반부입니다."),
    (1, 2, [4, 5, 6], "tg-sp-s01-02", "좀비·경마·도둑잡기 (4~6화)", "좀비 게임과 사기 경마, 도둑 잡기를 거치며 연합과 배신이 본격화된 중반전입니다."),
    (1, 3, [7, 8, 9], "tg-sp-s01-03", "콩픈패스 · 수식경매 (7~9화)", "홍진호의 오픈 패스·콩의 딜레마와 성규의 수식 경매가 폭발한 레전드 3연전입니다."),
    (1, 4, [10, 11, 12], "tg-sp-s01-04", "준결승 · 결승전 (10~12화)", "협동 홀덤과 5:5 게임을 거쳐 홍진호가 초대 우승자에 오른 시즌 1 피날레입니다."),

    (2, 1, [1, 2, 3], "tg-sp-s02-01", "먹이사슬 · 왕 게임 (1~3화)", "먹이사슬과 자리 바꾸기, 왕 게임으로 새 멤버 임요환·은지원·노홍철이 격돌한 초반부입니다."),
    (2, 2, [4, 5, 6], "tg-sp-s02-02", "암전 · 7계명 · 독점 (4~6화)", "극한 암전 게임과 7계명, 독점 게임으로 갈등이 최고조에 달한 중반 아크입니다."),
    (2, 3, [7, 8, 9], "tg-sp-s02-03", "임진록 · 정리해고 (7~9화)", "임요환 vs 홍진호의 인디언 홀덤 명승부와 마이너스 경매·정리해고가 이어집니다."),
    (2, 4, [10, 11, 12], "tg-sp-s02-04", "준결승 · 결승전 (10~12화)", "빅딜과 엘리베이터 게임을 넘어 이상민과 임요환이 맞붙은 시즌 2 결승 아크입니다."),

    (3, 1, [1, 2, 3], "tg-sp-s03-01", "과일가게 · 중간달리기 (1~3화)", "장동민·오현민·김경훈의 강렬한 첫 등장과 배심원·중간 달리기가 빛나는 초반부입니다."),
    (3, 2, [4, 5, 6], "tg-sp-s03-02", "검과방패 · 광부 · 증권시장 (4~6화)", "장동민의 촉과 장오 연합의 완성으로 압도적 두뇌 플레이를 선보인 중반전입니다."),
    (3, 3, [7, 8, 9], "tg-sp-s03-03", "별자리 · 투자와 기부 (7~9화)", "후반부 생존을 건 전략 싸움과 기억의 미로·모노레일 데스매치가 펼쳐집니다."),
    (3, 4, [10, 11, 12], "tg-sp-s03-04", "준결승 · 결승전 (10~12화)", "체인 옥션과 의심 윷놀이를 거쳐 장동민·오현민이 명승부를 완성한 시즌 3 피날레입니다."),

    (4, 1, [1, 2, 3], "tg-sp-s04-01", "신분교환 · 호러레이스 (1~3화)", "역대 우승자와 올스타들이 모여 신분 교환과 호러 레이스, 오늘의 메뉴로 맞붙은 개막전입니다."),
    (4, 2, [4, 5, 6], "tg-sp-s04-02", "생선가게 · 충신과역적 · 가넷도둑 (4~6화)", "오현민의 히든 연맹과 '어때 정문아', 가넷 도둑까지 명장면이 쏟아진 중반 아크입니다."),
    (4, 3, [7, 8, 9], "tg-sp-s04-03", "시드포커 · 모노레일 · 호러레이스2 (7~9화)", "양면 포커 명승부와 모노레일 최단 기록, 탈락자 복귀전이 이어진 후반전입니다."),
    (4, 4, [10, 11, 12], "tg-sp-s04-04", "올스타 준결승 · 최종 결승전 (10~12화)", "협동 홀덤·하우 머치를 거쳐 장동민과 김경훈이 최후의 숫자 장기·미스터리 사인을 겨룹니다."),
]

SEASON_CAST_MAP = {1: CAST_S1, 2: CAST_S2, 3: CAST_S3, 4: CAST_S4}
SEASON_LABEL_MAP = {
    1: "시즌 1 (게임의 법칙)",
    2: "시즌 2 (룰 브레이커)",
    3: "시즌 3 (블랙 가넷)",
    4: "시즌 4 (그랜드 파이널)",
}
ERA_ID_MAP = {1: "tg-s1", 2: "tg-s2", 3: "tg-s3", 4: "tg-s4"}


def _build_draft_catalog() -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    ep_to_sp: dict[str, str] = {}
    for season, _, ep_nums, sp_id, *_ in SPECIAL_GROUPS:
        for n in ep_nums:
            ep_to_sp[f"tg-s{season:02d}-e{n:02d}"] = sp_id

    episodes_draft: list[dict[str, Any]] = []
    for g_idx, (season, ep_num, air_date, main_m, death_m, summary, kws, cross_extra) in enumerate(EPISODES_SPEC, start=1):
        ep_id = f"tg-s{season:02d}-e{ep_num:02d}"
        cross = [CrossFormatId.CHASE_MYSTERY.value, CrossFormatId.GAME_QUIZ.value]
        for c in cross_extra:
            if c not in cross:
                cross.append(c)
        if season in (3, 4) and ep_num >= 8 and CrossFormatId.LONG_CHALLENGE.value not in cross:
            cross.append(CrossFormatId.LONG_CHALLENGE.value)

        themes = ["mindgame", "alliance_betrayal"]
        if ep_num == 12:
            themes.append("grand_final")
        elif "포커" in main_m or "홀덤" in main_m or "포커" in death_m:
            themes.append("poker_psychology")
        elif "경매" in main_m or "옥션" in main_m or "증권" in main_m:
            themes.append("auction_economics")
        if any(k in f"{main_m} {death_m} {summary}" for k in ("추리", "미스터리", "암호", "진실", "탐정", "가넷")):
            themes.append("deduction_logic")

        fmt = ["brain_survival", "deathmatch_duel"]
        if ep_num == 12:
            fmt = ["grand_finale", "brain_survival", "deathmatch_duel"]
        elif any(k in f"{main_m} {summary}" for k in ("경매", "옥션", "투자", "증권", "가게", "대선", "왕게임")):
            fmt = ["negotiation_politics", "brain_survival", "deathmatch_duel"]
        elif any(k in f"{main_m} {death_m} {summary}" for k in ("포커", "홀덤", "사기", "거짓", "암호", "해적", "도둑")):
            fmt = ["bluffing_card", "brain_survival", "deathmatch_duel"]

        mood = ["high_tension", "mind_blowing"]
        if any(k in summary for k in ("배신", "역전", "룰", "배제", "스파이", "도둑")):
            mood = ["plot_twist", "high_tension"]
        elif ep_num == 12 or any(k in f"{main_m} {summary}" for k in ("오픈패스", "먹이사슬", "가넷 도둑", "충신")):
            mood = ["mind_blowing", "high_tension"]

        episodes_draft.append(
            {
                "episode_id": ep_id,
                "global_number": g_idx,
                "era_id": ERA_ID_MAP[season],
                "season_number": season,
                "season_label": SEASON_LABEL_MAP[season],
                "episode_number": ep_num,
                "air_date": air_date,
                "title_ko": f"{main_m} · 데스매치 {death_m}" if ep_num < 12 else main_m,
                "title_en": f"The Genius S{season} Ep.{ep_num}",
                "ko_source": "curated_ko",
                "special_id": ep_to_sp[ep_id],
                "synopsis_ko": f"《더 지니어스》 {SEASON_LABEL_MAP[season]} {ep_num}화. 메인매치 '{main_m}', 데스매치 '{death_m}'. {summary}",
                "filming_locations": ["서울 상암동 스튜디오"],
                "cast_members": list(SEASON_CAST_MAP[season]),
                "guests": [],
                "runtime_min_est": 75,
                "ontology": {
                    "format": fmt,
                    "themes": themes,
                    "members_focus": ["group_all"],
                    "mood": mood,
                    "viewing_context": ["binge_arc", "first_timer_pick" if ep_num in (1, 7, 12) else "high_focus_pick"],
                    "intensity": "high_focus",
                },
                "cross_formats": cross,
                "relations": {
                    "prev_episode_id": None,
                    "next_episode_id": None,
                    "sequel_ids": [],
                    "related_special_ids": [],
                },
                "sub_themes": themes,
                "signature_moment_ko": f"메인매치 {main_m} & 데스매치 {death_m}",
                "_keywords": kws,
                "_main_match": main_m,
                "_death_match": death_m,
            }
        )

    for idx, ep in enumerate(episodes_draft):
        ep["relations"]["prev_episode_id"] = episodes_draft[idx - 1]["episode_id"] if idx > 0 else None
        ep["relations"]["next_episode_id"] = episodes_draft[idx + 1]["episode_id"] if idx + 1 < len(episodes_draft) else None

    ep_map = {e["episode_id"]: e for e in episodes_draft}
    specials_draft: list[dict[str, Any]] = []
    for season, _, ep_nums, sp_id, sp_title, sp_summary in SPECIAL_GROUPS:
        eids = [f"tg-s{season:02d}-e{n:02d}" for n in ep_nums]
        cf_freq: dict[str, int] = {}
        for eid in eids:
            for cf in ep_map[eid]["cross_formats"]:
                cf_freq[cf] = cf_freq.get(cf, 0) + 1
        sp_cross = [
            k
            for k, _ in sorted(
                cf_freq.items(),
                key=lambda item: (0 if item[0] == CrossFormatId.CHASE_MYSTERY.value else 1, -item[1]),
            )
        ]
        sp_eps = [ep_map[eid] for eid in eids]
        sp_fmt: list[str] = []
        sp_themes: list[str] = []
        sp_mood: list[str] = []
        for e in sp_eps:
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
                "title_ko": f"시즌 {season} · {sp_title}",
                "summary_ko": sp_summary,
                "era_id": ERA_ID_MAP[season],
                "episode_ids": eids,
                "start_date": ep_map[eids[0]]["air_date"],
                "end_date": ep_map[eids[-1]]["air_date"],
                "ontology": {
                    "format": sp_fmt[:3],
                    "themes": sp_themes[:4],
                    "members_focus": ["group_all"],
                    "mood": sp_mood[:3],
                    "viewing_context": ["binge_arc"],
                    "intensity": "high_focus",
                },
                "cross_formats": sp_cross,
                "special_type": "multi_arc",
                "entry_episode_id": eids[0],
            }
        )

    return episodes_draft, specials_draft


def _extract_tg_season_hint(title: str) -> int | None:
    if re.search(r"그랜드\s*파이널|Grand\s*Final|더\s*지니어스\s*4|더지니어스4|The\s*Genius\s*4|150[6789]\d\d", title, re.I):
        return 4
    if re.search(r"블랙\s*가넷|블랫\s*가넷|Black\s*Garnet|더\s*지니어스\s*3|더지니어스3|The\s*Genius\s*3|141[012]\d\d", title, re.I):
        return 3
    if re.search(r"룰\s*브레이커|Rule\s*Breaker|더\s*지니어스\s*2|더지니어스2|The\s*Genius\s*2|1312\d\d|140[12]\d\d", title, re.I):
        return 2
    if re.search(r"게임의\s*법칙|Game\s*Laws|더\s*지니어스\s*1|더지니어스1|The\s*Genius\s*1|130[4567]\d\d", title, re.I):
        return 1
    return None


def _match_the_genius_videos(
    episodes_draft: list[dict[str, Any]],
    candidates: list[dict[str, Any]],
) -> dict[str, list[dict[str, Any]]]:
    tg_cands = [
        c
        for c in candidates
        if c["duration_sec"] >= 600
        and re.search(r"지니어스|Genius|콩진호|갓동민|오현민|홍진호|임요환|장동민", c["title"], re.I)
        and not NON_GENIUS_EXCLUDE_RE.search(c["title"])
    ]

    used_counts: dict[str, int] = {}
    matched_by_ep: dict[str, list[dict[str, Any]]] = {}

    def _score_candidate(ep: dict[str, Any], cand: dict[str, Any], *, allow_reuse: bool) -> float | None:
        vid = cand["id"]
        cnt = used_counts.get(vid, 0)
        if not allow_reuse and cnt > 0:
            return None
        if allow_reuse and (cnt >= 2 or cand["duration_sec"] < 2400):
            return None

        title = cand["title"]
        t_low = title.lower()
        season = ep["season_number"]
        ep_num = ep["episode_number"]
        s_hint = _extract_tg_season_hint(title)
        if s_hint is not None and s_hint != season:
            return None

        # Check explicit EP.N / N화
        m_ep = re.search(r"(?:\bEP\.?\s*(\d{1,2})\b|\b(\d{1,2})화\b)", title, re.I)
        if m_ep:
            v_ep = int(m_ep.group(1) or m_ep.group(2))
            if v_ep != ep_num:
                return None

        # Reject videos explicitly naming a DIFFERENT episode's unique main match
        main_clean = ep["_main_match"].split("—")[0].strip()
        for other_s, other_e, _, other_main, *_ in EPISODES_SPEC:
            if other_s == season and other_e == ep_num:
                continue
            other_clean = other_main.split("—")[0].strip()
            if len(other_clean) >= 3 and other_clean != main_clean and other_clean.lower() not in main_clean.lower():
                if other_clean.lower() in t_low or other_clean.replace(" ", "").lower() in t_low.replace(" ", ""):
                    if main_clean.lower() not in t_low:
                        return None

        kw_hits = 0
        for kw in ep["_keywords"]:
            if kw.lower() in t_low:
                kw_hits += 1
        # Direct main/death match name check
        if main_clean.lower() in t_low:
            kw_hits += 2
        if ep["_death_match"] != "최종 결승전" and ep["_death_match"].lower() in t_low:
            kw_hits += 1

        if not allow_reuse and kw_hits == 0 and not (m_ep and s_hint == season):
            return None

        if allow_reuse and s_hint != season and kw_hits == 0:
            return None

        score = kw_hits * 15.0
        if s_hint == season:
            score += 20.0
        if m_ep and int(m_ep.group(1) or m_ep.group(2)) == ep_num:
            score += 25.0
        if ep_num == 12 and re.search(r"결승|우승|Final", title, re.I):
            score += 18.0
        if ep_num != 12 and re.search(r"결승전\s*\d|결승\s*\dR", title, re.I):
            score -= 30.0
        # Prefer 20-60m focused game videos over generic player compilation zips in pass 1
        if re.search(r"모음|zip|몰아보기", title, re.I) and main_clean.lower() not in t_low:
            score -= 22.0
        if 900 <= cand["duration_sec"] <= 3900:
            score += 8.0
        elif cand["duration_sec"] > 7200:
            score -= 4.0
        return score

    # Pass 1: unique 1:1 game/episode matches
    # Score all pairs and greedily assign highest-scoring unique matches first!
    pairs: list[tuple[float, dict[str, Any], dict[str, Any]]] = []
    for ep in episodes_draft:
        for cand in tg_cands:
            sc = _score_candidate(ep, cand, allow_reuse=False)
            if sc is not None and sc > 0:
                pairs.append((sc, ep, cand))
    pairs.sort(key=lambda x: (-x[0], -x[2]["duration_sec"]))

    for sc, ep, cand in pairs:
        ep_id = ep["episode_id"]
        vid = cand["id"]
        if ep_id in matched_by_ep or used_counts.get(vid, 0) > 0:
            continue
        used_counts[vid] = 1
        tier = classify_candidate_tier(cand["duration_sec"])
        matched_by_ep[ep_id] = [
            {
                "video_id": vid,
                "title": cand["title"],
                "channel_id": cand["channel_id"],
                "channel_name": cand["channel_name"],
                "duration_sec": cand["duration_sec"],
                "tier": tier.value,
                "match_confidence": min(0.98, round(0.75 + sc / 120.0, 2)),
                "match_reason": f"official_genius_s{ep['season_number']}_game_match",
            }
        ]

    # Pass 2: season-scoped compilation (>=2400s, max reuse <= 2) for remaining episodes
    for ep in episodes_draft:
        ep_id = ep["episode_id"]
        if ep_id in matched_by_ep:
            continue
        scored: list[tuple[float, dict[str, Any]]] = []
        for cand in tg_cands:
            sc = _score_candidate(ep, cand, allow_reuse=True)
            if sc is not None and sc >= 15.0:
                scored.append((sc, cand))
        scored.sort(key=lambda x: (-x[0], -x[1]["duration_sec"]))
        if scored:
            sc, cand = scored[0]
            vid = cand["id"]
            used_counts[vid] = used_counts.get(vid, 0) + 1
            tier = classify_candidate_tier(cand["duration_sec"])
            matched_by_ep[ep_id] = [
                {
                    "video_id": vid,
                    "title": cand["title"],
                    "channel_id": cand["channel_id"],
                    "channel_name": cand["channel_name"],
                    "duration_sec": cand["duration_sec"],
                    "tier": tier.value,
                    "match_confidence": 0.82,
                    "match_reason": f"official_genius_s{ep['season_number']}_season_compilation",
                }
            ]

    return matched_by_ep


def build_the_genius(
    *,
    skip_crawl: bool = False,
    probe_thumbnails_live: bool = True,
) -> dict[str, Any]:
    episodes_draft, specials_draft = _build_draft_catalog()

    channel_searches = [
        ("tg_diggle_cl_main", DIGGLE_CLASSIC_CHANNEL_ID, "디글 클래식 :Diggle Classic", "더 지니어스", 150),
        ("tg_diggle_cl_s1", DIGGLE_CLASSIC_CHANNEL_ID, "디글 클래식 :Diggle Classic", "더지니어스 게임의법칙", 80),
        ("tg_diggle_cl_s2", DIGGLE_CLASSIC_CHANNEL_ID, "디글 클래식 :Diggle Classic", "더지니어스 룰브레이커", 80),
        ("tg_diggle_main", DIGGLE_CHANNEL_ID, "디글 :Diggle", "더 지니어스", 150),
        ("tg_diggle_s2", DIGGLE_CHANNEL_ID, "디글 :Diggle", "더지니어스 룰브레이커", 80),
        ("tg_tvnjoy_main", TVN_JOY_CHANNEL_ID, "tvN Joy", "더 지니어스", 150),
        ("tg_tvnjoy_s1", TVN_JOY_CHANNEL_ID, "tvN Joy", "게임의 법칙", 60),
        ("tg_tvnjoy_s2", TVN_JOY_CHANNEL_ID, "tvN Joy", "룰 브레이커", 60),
        ("tg_tvnd_main", TVN_D_ENT_CHANNEL_ID, "tvN D ENT", "더 지니어스", 150),
    ]
    # Extra targeted game searches for S1/S2/S3 coverage (preserve existing cache indices + add fresh cache keys)
    for idx, q in enumerate(
        ["더지니어스 먹이사슬", "더지니어스 왕게임", "더지니어스 풍요와 기근", "더지니어스 도둑잡기",
         "더지니어스 별자리", "더지니어스 투자와 기부", "더지니어스 엘리베이터", "더지니어스 정리해고"]
    ):
        channel_searches.append((f"tg_extra_dcl_{idx}", DIGGLE_CLASSIC_CHANNEL_ID, "디글 클래식 :Diggle Classic", q, 25))
        channel_searches.append((f"tg_extra_joy_{idx}", TVN_JOY_CHANNEL_ID, "tvN Joy", q, 25))
    channel_searches.extend([
        ("tg_fix_daeseon_dcl", DIGGLE_CLASSIC_CHANNEL_ID, "디글 클래식 :Diggle Classic", "더지니어스 대선 게임 개표", 20),
        ("tg_fix_doduk_dcl", DIGGLE_CLASSIC_CHANNEL_ID, "디글 클래식 :Diggle Classic", "더지니어스 도둑잡기 이상민", 20),
        ("tg_fix_junggan_dcl", DIGGLE_CLASSIC_CHANNEL_ID, "디글 클래식 :Diggle Classic", "더지니어스3 중간 달리기 모노레일", 20),
    ])

    raw_entries, total_scanned, dedup_removed = crawl_youtube_sources(
        show_id=SHOW_ID,
        channel_searches=channel_searches,
        skip_crawl=skip_crawl,
        max_workers=4,
    )

    # Enrich with verified official Diggle Classic episodes for S1 Ep.2 (대선 게임) and S1 Ep.6 (도둑잡기)
    by_id_idx = {r.get("id"): i for i, r in enumerate(raw_entries) if r.get("id")}
    for vid in ("Nw7xZcNWRzc", "qYKNbCmHbqE"):
        meta = fetch_single_video_meta(vid, skip_crawl=skip_crawl)
        if meta and meta.get("id"):
            if vid in by_id_idx:
                raw_entries[by_id_idx[vid]] = meta
            else:
                raw_entries.append(meta)
                by_id_idx[vid] = len(raw_entries) - 1
                total_scanned += 1

    valid_candidates, ex_edited, ex_live = filter_valid_official_candidates(
        SHOW_ID,
        raw_entries,
        extra_exclude_re=NON_GENIUS_EXCLUDE_RE,
        skip_crawl=skip_crawl,
    )
    matched_by_ep = _match_the_genius_videos(episodes_draft, valid_candidates)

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
        universe_id="brain_mystery",
        title_ko="더 지니어스",
        short_title="더 지니어스",
        network="tvN",
        years_label="2013–2015",
        accent_color="#10B981",
        logo_path="brand/the_genius.png",
        episode_count=len(eps),
        special_count=len(sps),
        playable_count=playable_count,
        full_or_compilation_count=full_or_comp,
        summary_ko="정종연 PD가 창시한 한국 두뇌 서바이벌 예능의 전설. 게임의 법칙부터 그랜드 파이널까지 시즌 1~4 48화 전편입니다.",
        signature_cast=CAST_SIGNATURE,
        default_tier_note_ko="디글·디글 클래식·tvN 공식 게임별 풀영상 및 시즌 합본 연결",
        format_labels={
            "brain_survival": "메인매치 두뇌 서바이벌",
            "deathmatch_duel": "1:1 데스매치 승부",
            "negotiation_politics": "협상·경매·정치전",
            "bluffing_card": "블러핑·카드 심리전",
            "grand_finale": "시즌 최종 결승전",
        },
        mood_labels={
            "high_tension": "고밀도 심리전",
            "mind_blowing": "역대급 두뇌 명승부",
            "plot_twist": "충격 배신·룰 브레이크",
        },
        theme_labels={
            "mindgame": "두뇌 게임·수리·추리",
            "alliance_betrayal": "연합과 배신",
            "poker_psychology": "포커·블러핑 심리전",
            "auction_economics": "경매·자원 분배",
            "deduction_logic": "암호 해독·논리 추론",
            "grand_final": "시즌 결승전",
        },
    )
    return bundle
