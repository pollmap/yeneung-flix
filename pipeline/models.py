from __future__ import annotations

import re
from datetime import date
from enum import Enum
from typing import Any, Literal, Optional

from pydantic import BaseModel, Field, field_validator, model_serializer, model_validator

ShowId = Literal[
    "mudo",
    "1n2d",
    "running_man",
    "great_escape",
    "the_genius",
    "crime_scene",
    "njttw",
    "kangs_kitchen",
    "earth_arcade",
    "game_caterers",
    "you_quiz",
    "knowing_bros",
]

SHOW_IDS: tuple[ShowId, ...] = (
    "mudo",
    "1n2d",
    "running_man",
    "great_escape",
    "the_genius",
    "crime_scene",
    "njttw",
    "kangs_kitchen",
    "earth_arcade",
    "game_caterers",
    "you_quiz",
    "knowing_bros",
)

UniverseId = Literal[
    "terrestrial_legends",
    "brain_mystery",
    "na_pd_universe",
    "talk_classroom",
]

UNIVERSE_IDS: tuple[UniverseId, ...] = (
    "terrestrial_legends",
    "brain_mystery",
    "na_pd_universe",
    "talk_classroom",
)

SHOW_UNIVERSE_BY_ID: dict[ShowId, UniverseId] = {
    "mudo": "terrestrial_legends",
    "1n2d": "terrestrial_legends",
    "running_man": "terrestrial_legends",
    "great_escape": "brain_mystery",
    "the_genius": "brain_mystery",
    "crime_scene": "brain_mystery",
    "njttw": "na_pd_universe",
    "kangs_kitchen": "na_pd_universe",
    "earth_arcade": "na_pd_universe",
    "game_caterers": "na_pd_universe",
    "you_quiz": "talk_classroom",
    "knowing_bros": "talk_classroom",
}

RelationshipType = Literal[
    "spinoff_direct",
    "pd_lineage",
    "genre_twin",
    "cast_bridge",
    "format_dna",
]

DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
HANGUL_RE = re.compile(r"[가-힣]")
BANNED_LIVE_SHORTS_RE = re.compile(
    r"🔴|라이브\s*스트리밍|리뷰\s*라이브|\[라이브\]|라이브\s*방송|#\s*shorts\b",
    re.IGNORECASE,
)

SHOW_EPISODE_ID_PATTERNS: dict[str, re.Pattern[str]] = {
    "mudo": re.compile(r"^ic-s0[1-3]-e\d{3}$"),
    "1n2d": re.compile(r"^1n2d-s01-e\d{3}$"),
    "running_man": re.compile(r"^rm-s01-e\d{3}$"),
    "great_escape": re.compile(r"^ge-s0[1-4]-e\d{2}$"),
    "the_genius": re.compile(r"^tg-s0[1-4]-e\d{2}$"),
    "crime_scene": re.compile(r"^cs-s0[1-3]-e\d{2}$"),
    "njttw": re.compile(r"^nj-(?:s0[1-8]|s02p5)-e\d{2}$"),
    "kangs_kitchen": re.compile(r"^kk-s0[1-3]-e\d{2}$"),
    "earth_arcade": re.compile(r"^ea-(?:s0[1-3]|sp)-e\d{2}$"),
    "game_caterers": re.compile(r"^gc-s\d{2}-e\d{2,3}$"),
    "you_quiz": re.compile(r"^yq-s01-e\d{3}$"),
    "knowing_bros": re.compile(r"^kb-s01-e\d{3}$"),
}

ANY_EPISODE_ID_RE = re.compile(
    "|".join(f"(?:{p.pattern})" for p in SHOW_EPISODE_ID_PATTERNS.values())
)

SHOW_AIR_DATE_BOUNDS: dict[str, tuple[date, date]] = {
    "mudo": (date(2005, 4, 23), date(2018, 4, 30)),
    "1n2d": (date(2007, 8, 5), date(2012, 2, 26)),
    "running_man": (date(2010, 7, 11), date(2026, 12, 31)),
    "great_escape": (date(2018, 7, 1), date(2021, 10, 3)),
    "the_genius": (date(2013, 4, 26), date(2015, 9, 12)),
    "crime_scene": (date(2014, 5, 10), date(2017, 7, 14)),
    "njttw": (date(2015, 9, 4), date(2020, 12, 18)),
    "kangs_kitchen": (date(2017, 12, 5), date(2019, 8, 2)),
    "earth_arcade": (date(2022, 6, 24), date(2025, 12, 31)),
    "game_caterers": (date(2021, 3, 12), date(2026, 12, 31)),
    "you_quiz": (date(2018, 8, 29), date(2026, 12, 31)),
    "knowing_bros": (date(2015, 12, 5), date(2026, 12, 31)),
}

# Official YouTube channel IDs per show
OLLKEUL_CHANNEL_ID = "UChY4PXxJI0aJYsGT1X6INWA"
MBC_ENT_CHANNEL_ID = "UCiBr0bK06imaMbLc8sAEz0A"
YETDEU_CHANNEL_ID = "UCG5bAssl2H0wjLG4BEv5ScQ"

KBS_ENTERTAIN_CHANNEL_ID = "UCK1sVuXaDvJeNwl9noN5nOA"
KKALKKAL_CHANNEL_ID = "UC271vX3c3kYZsgpz7-zPBoA"
KBS_STARTV_CHANNEL_ID = "UCGsJRpGI3iFpf0lIUIgbsBw"
KBS_MAIN_CHANNEL_ID = "UCcQTRi69dsVYHN3exePtZ1A"

DIGGLE_CHANNEL_ID = "UCWYzc_p0GgfCepIWDHGFmEg"
DIGGLE_CLASSIC_CHANNEL_ID = "UCRMA_Nb5VF-YoWApSVeXPVA"
TVN_JOY_CHANNEL_ID = "UC78PMQprrZTbU0IlMDsYZPw"
TVN_D_ENT_CHANNEL_ID = "UCsRIHt5FkbGc6cQtCxt-ufA"
CHANNEL_15YA_CHANNEL_ID = "UCQ2O-iftmnlfrBuNsUUTofQ"

SBS_CATCH_CHANNEL_ID = "UC3re3ueOE_6VZK85zlEUWFA"
SBS_BBAEKNEUNG_CHANNEL_ID = "UCvRIeQeTZDHRcqVZRu0XBug"
SBS_RM_OFFICIAL_CHANNEL_ID = "UCaKod3X1Tn4c7Ci0iUKcvzQ"

YOU_QUIZ_TUBE_CHANNEL_ID = "UC920m3pMPH45qztdhppZhwA"
JTBC_VOYAGE_CHANNEL_ID = "UCF3UEVPt5zZTlBVJwDG317g"
JTBC_ENT_CHANNEL_ID = "UCFL1sCAksD6_7JIZwwHcwjQ"

OFFICIAL_CHANNEL_IDS_BY_SHOW: dict[str, set[str]] = {
    "mudo": {
        OLLKEUL_CHANNEL_ID,
        MBC_ENT_CHANNEL_ID,
        YETDEU_CHANNEL_ID,
    },
    "1n2d": {
        KBS_ENTERTAIN_CHANNEL_ID,
        KKALKKAL_CHANNEL_ID,
        KBS_STARTV_CHANNEL_ID,
        KBS_MAIN_CHANNEL_ID,
    },
    "running_man": {
        SBS_CATCH_CHANNEL_ID,
        SBS_BBAEKNEUNG_CHANNEL_ID,
        SBS_RM_OFFICIAL_CHANNEL_ID,
    },
    "great_escape": {
        DIGGLE_CHANNEL_ID,
        DIGGLE_CLASSIC_CHANNEL_ID,
        TVN_JOY_CHANNEL_ID,
        TVN_D_ENT_CHANNEL_ID,
    },
    "the_genius": {
        DIGGLE_CHANNEL_ID,
        DIGGLE_CLASSIC_CHANNEL_ID,
        TVN_JOY_CHANNEL_ID,
        TVN_D_ENT_CHANNEL_ID,
    },
    "crime_scene": {
        JTBC_VOYAGE_CHANNEL_ID,
        JTBC_ENT_CHANNEL_ID,
    },
    "njttw": {
        DIGGLE_CHANNEL_ID,
        DIGGLE_CLASSIC_CHANNEL_ID,
        TVN_D_ENT_CHANNEL_ID,
        TVN_JOY_CHANNEL_ID,
        CHANNEL_15YA_CHANNEL_ID,
    },
    "kangs_kitchen": {
        DIGGLE_CHANNEL_ID,
        DIGGLE_CLASSIC_CHANNEL_ID,
        TVN_JOY_CHANNEL_ID,
        TVN_D_ENT_CHANNEL_ID,
        CHANNEL_15YA_CHANNEL_ID,
    },
    "earth_arcade": {
        CHANNEL_15YA_CHANNEL_ID,
        DIGGLE_CHANNEL_ID,
        TVN_JOY_CHANNEL_ID,
        TVN_D_ENT_CHANNEL_ID,
    },
    "game_caterers": {
        CHANNEL_15YA_CHANNEL_ID,
        TVN_JOY_CHANNEL_ID,
        TVN_D_ENT_CHANNEL_ID,
    },
    "you_quiz": {
        YOU_QUIZ_TUBE_CHANNEL_ID,
        DIGGLE_CHANNEL_ID,
        DIGGLE_CLASSIC_CHANNEL_ID,
        TVN_JOY_CHANNEL_ID,
        TVN_D_ENT_CHANNEL_ID,
    },
    "knowing_bros": {
        JTBC_VOYAGE_CHANNEL_ID,
        JTBC_ENT_CHANNEL_ID,
    },
}

ALL_OFFICIAL_CHANNEL_IDS: set[str] = {
    cid for cids in OFFICIAL_CHANNEL_IDS_BY_SHOW.values() for cid in cids
}

# Season-wide, year-wide, and channel-wide bulk crawl playlists that MUST NEVER
# be assigned to episode_playlist_id, special_playlist_id, or Special.playlist_id.
BANNED_BULK_PLAYLIST_IDS: set[str] = {
    "PLg2BLEVqgZxWQ8bWjzX0TrW9zdgPI29Nb",
    "PLg2BLEVqgZxWReg_PfJcX5wx-sosjPepA",
    "PLogGic18HWgrF52xAxQPEfCj7KGggrcop",
    "PLogGic18HWgoni6Em0IAe2MoTtxzjo00C",
    "PLogGic18HWgpX3TwWqsF3i5Fxu2MsqUkS",
    "PLogGic18HWgpE3bejW1HYERcXCeSOefyJ",
    "PLogGic18HWgotiJb9Qkk4DF7856gFXD-O",
    "PLogGic18HWgqzf8q-dWcb2lyM7VVP5Uws",
    "PLogGic18HWgofKJ1shdvgnlh6V-GXQrVI",
    # Bulk crawl playlists for new shows (if crawled by playlist)
    "PLdyB3sBc7diM-nX3N6M6d226o_bH5iO-F",  # 대탈출 몰아보기 bulk
}

VALID_INTENSITIES = {"background_easy", "medium_engage", "high_focus"}


class AvailabilityStatus(str, Enum):
    FULL_AVAILABLE = "full_available"
    SEGMENTED_ONLY = "segmented_only"
    OFFICIAL_COMPILATION = "official_compilation"
    OFFICIAL_HIGHLIGHT = "official_highlight"
    PARTIAL_AVAILABLE = "partial_available"
    UNAVAILABLE_ON_YOUTUBE = "unavailable_on_youtube"


class CanonicalTier(str, Enum):
    ORIGINAL_FULL_PART = "original_full_part"
    ORIGINAL_SINGLE_FULL = "original_single_full"
    ORIGINAL_SEGMENTED_PLAYLIST = "original_segmented_playlist"
    OFFICIAL_EPISODE_COMPILATION = "official_episode_compilation"
    OFFICIAL_EPISODE_HIGHLIGHT = "official_episode_highlight"
    EDITED_HIGHLIGHT = "edited_highlight"
    EDITED_COMPILATION = "edited_compilation"
    UNAVAILABLE = "unavailable"


class CrossFormatId(str, Enum):
    CHASE_MYSTERY = "chase_mystery"
    TRAVEL_SURVIVAL = "travel_survival"
    MUSIC_FESTIVAL = "music_festival"
    SKIT_OFFICE = "skit_office"
    GAME_QUIZ = "game_quiz"
    LONG_CHALLENGE = "long_challenge"
    TALK_SPECIAL = "talk_special"


class KoSource(str, Enum):
    YOUTUBE_OFFICIAL = "youtube_official"
    KOWIKI = "kowiki"
    CURATED_KO = "curated_ko"
    ENWIKI_LOCALIZED = "enwiki_localized"


class PlaylistKind(str, Enum):
    OFFICIAL_SPECIAL = "official_special"
    OFFICIAL_MONTHLY = "official_monthly"
    OFFICIAL_EPISODE_SEGMENTED = "official_episode_segmented"
    CURATED_OFFICIAL_SPECIAL = "curated_official_special"


class SpecialType(str, Enum):
    MULTI_ARC = "multi_arc"
    SEASON_ERA = "season_era"
    SINGLE_CLASSIC = "single_classic"


PLAYABLE_STATUSES: set[str] = {
    AvailabilityStatus.FULL_AVAILABLE.value,
    AvailabilityStatus.SEGMENTED_ONLY.value,
    AvailabilityStatus.OFFICIAL_COMPILATION.value,
    AvailabilityStatus.OFFICIAL_HIGHLIGHT.value,
    AvailabilityStatus.PARTIAL_AVAILABLE.value,
}

CANONICAL_SLOT_TIERS: set[str] = {
    CanonicalTier.ORIGINAL_FULL_PART.value,
    CanonicalTier.ORIGINAL_SINGLE_FULL.value,
    CanonicalTier.ORIGINAL_SEGMENTED_PLAYLIST.value,
    CanonicalTier.OFFICIAL_EPISODE_COMPILATION.value,
    CanonicalTier.OFFICIAL_EPISODE_HIGHLIGHT.value,
}

EXCLUDED_TIERS: set[str] = {
    CanonicalTier.EDITED_HIGHLIGHT.value,
    CanonicalTier.EDITED_COMPILATION.value,
    CanonicalTier.UNAVAILABLE.value,
}


def _validate_hangul_nonempty(value: str, field_name: str) -> str:
    cleaned = value.strip()
    if not cleaned:
        raise ValueError(f"{field_name} must not be empty")
    if not HANGUL_RE.search(cleaned):
        raise ValueError(f"{field_name} must contain at least one Hangul character: {cleaned!r}")
    return cleaned


def _validate_date_format(value: str) -> date:
    if not DATE_RE.match(value):
        raise ValueError(f"date must be YYYY-MM-DD, got {value!r}")
    return date.fromisoformat(value)


def _validate_show_air_date(value: str, show_id: str) -> str:
    parsed = _validate_date_format(value)
    lo, hi = SHOW_AIR_DATE_BOUNDS[show_id]
    if parsed < lo or parsed > hi:
        raise ValueError(
            f"air_date {value} out of allowed range for {show_id} [{lo.isoformat()}..{hi.isoformat()}]"
        )
    return value


def _check_no_mqdefault(url: Optional[str], context: str) -> None:
    if url and "mqdefault.jpg" in url:
        raise ValueError(f"mqdefault.jpg is strictly forbidden ({context}): {url!r}")


CROSS_FORMAT_META_DEFAULTS: dict[CrossFormatId, str] = {
    CrossFormatId.CHASE_MYSTERY: "방탈출·살인 추리·두뇌 데스매치·이름표 추격처럼 긴장감과 논리·심리전이 중심인 포맷입니다.",
    CrossFormatId.TRAVEL_SURVIVAL: "국내외 로케이션 여정·복불복·자급자족 식당 운영 등 팀워크와 야생·현장 변수가 살아있는 포맷입니다.",
    CrossFormatId.MUSIC_FESTIVAL: "가요제·라이브 무대·랜덤 플레이 댄스·음악 퀴즈 등 음악과 퍼포먼스가 핵심인 회차입니다.",
    CrossFormatId.SKIT_OFFICE: "콩트·상황극·롤플레잉 추리·교실·오피스 콩트처럼 캐릭터 연기와 즉흥 극화가 돋보이는 포맷입니다.",
    CrossFormatId.GAME_QUIZ: "인물·상식·고요 속의 외침·미니게임 등 가볍게 몰입해 웃기 좋은 퀴즈·게임 중심 회차입니다.",
    CrossFormatId.LONG_CHALLENGE: "여러 주에 걸친 시즌 토너먼트·장기 프로젝트·대규모 세계관 서사가 이어지는 대장정 포맷입니다.",
    CrossFormatId.TALK_SPECIAL: "인물 인터뷰·전학생 토크·감독판·비하인드·멤버십 특집처럼 말의 온도와 관계성이 빛나는 회차입니다.",
}


class CrossFormatMeta(BaseModel):
    id: CrossFormatId
    label_ko: str
    short_ko: str
    color: str
    meaning_ko: str = ""

    @model_validator(mode="after")
    def populate_meaning(self) -> "CrossFormatMeta":
        if not self.meaning_ko.strip():
            self.meaning_ko = CROSS_FORMAT_META_DEFAULTS[self.id]
        return self


CROSS_FORMAT_DEFINITIONS: list[CrossFormatMeta] = [
    CrossFormatMeta(
        id=CrossFormatId.CHASE_MYSTERY,
        label_ko="추격·방탈출·두뇌 심리전",
        short_ko="추격·방탈출",
        color="#E50914",
        meaning_ko=CROSS_FORMAT_META_DEFAULTS[CrossFormatId.CHASE_MYSTERY],
    ),
    CrossFormatMeta(
        id=CrossFormatId.TRAVEL_SURVIVAL,
        label_ko="여행·야생 생존·복불복",
        short_ko="여행·생존",
        color="#2E86AB",
        meaning_ko=CROSS_FORMAT_META_DEFAULTS[CrossFormatId.TRAVEL_SURVIVAL],
    ),
    CrossFormatMeta(
        id=CrossFormatId.MUSIC_FESTIVAL,
        label_ko="가요제·콘서트·무대",
        short_ko="가요제·무대",
        color="#C9A227",
        meaning_ko=CROSS_FORMAT_META_DEFAULTS[CrossFormatId.MUSIC_FESTIVAL],
    ),
    CrossFormatMeta(
        id=CrossFormatId.SKIT_OFFICE,
        label_ko="콩트·무한상사·상황극",
        short_ko="콩트·상황극",
        color="#4B8B3B",
        meaning_ko=CROSS_FORMAT_META_DEFAULTS[CrossFormatId.SKIT_OFFICE],
    ),
    CrossFormatMeta(
        id=CrossFormatId.GAME_QUIZ,
        label_ko="게임·퀴즈·인물·미션",
        short_ko="게임·퀴즈",
        color="#3D7A8A",
        meaning_ko=CROSS_FORMAT_META_DEFAULTS[CrossFormatId.GAME_QUIZ],
    ),
    CrossFormatMeta(
        id=CrossFormatId.LONG_CHALLENGE,
        label_ko="장기 프로젝트·대형 미션",
        short_ko="장기·도전",
        color="#A663CC",
        meaning_ko=CROSS_FORMAT_META_DEFAULTS[CrossFormatId.LONG_CHALLENGE],
    ),
    CrossFormatMeta(
        id=CrossFormatId.TALK_SPECIAL,
        label_ko="토크·연말·스페셜·멤버십",
        short_ko="토크·스페셜",
        color="#8C99A6",
        meaning_ko=CROSS_FORMAT_META_DEFAULTS[CrossFormatId.TALK_SPECIAL],
    ),
]


class ShowMeta(BaseModel):
    show_id: ShowId
    universe_id: UniverseId
    title_ko: str
    short_title: str
    network: str
    years_label: str
    accent_color: str
    logo_path: str
    episode_count: int = Field(ge=1)
    special_count: int = Field(ge=1)
    playable_count: int = Field(ge=0)
    full_or_compilation_count: int = Field(ge=0)
    summary_ko: str
    signature_cast: list[str] = Field(min_length=1)
    default_tier_note_ko: str
    format_labels: dict[str, str] = Field(default_factory=dict)
    mood_labels: dict[str, str] = Field(default_factory=dict)
    theme_labels: dict[str, str] = Field(default_factory=dict)

    @model_validator(mode="before")
    @classmethod
    def populate_universe_id(cls, data: Any) -> Any:
        if isinstance(data, dict) and not data.get("universe_id"):
            sid = data.get("show_id")
            if sid in SHOW_UNIVERSE_BY_ID:
                data = {**data, "universe_id": SHOW_UNIVERSE_BY_ID[sid]}
        return data

    @field_validator("title_ko", "short_title", "summary_ko", "default_tier_note_ko")
    @classmethod
    def check_hangul(cls, v: str, info: Any) -> str:
        return _validate_hangul_nonempty(v, info.field_name)

    @model_validator(mode="after")
    def check_logo_path(self) -> "ShowMeta":
        expected = f"brand/{self.show_id}.png"
        if self.logo_path != expected:
            raise ValueError(f"ShowMeta.logo_path must be {expected!r}, got {self.logo_path!r}")
        return self


class Era(BaseModel):
    show_id: ShowId
    era_id: str
    name_ko: str
    short_label: str
    start_date: str
    end_date: str
    episode_count: int = Field(ge=1)
    summary_ko: str
    core_cast: list[str]

    @field_validator("name_ko", "short_label", "summary_ko")
    @classmethod
    def check_hangul(cls, v: str, info: Any) -> str:
        return _validate_hangul_nonempty(v, info.field_name)

    @model_validator(mode="after")
    def check_dates(self) -> "Era":
        _validate_show_air_date(self.start_date, self.show_id)
        _validate_show_air_date(self.end_date, self.show_id)
        return self


class SubArcChapter(BaseModel):
    chapter_id: str
    title_ko: str
    episode_ids: list[str] = Field(min_length=1)
    summary_ko: str

    @field_validator("title_ko", "summary_ko")
    @classmethod
    def check_hangul(cls, v: str, info: Any) -> str:
        return _validate_hangul_nonempty(v, info.field_name)


class ThumbnailProbeStats(BaseModel):
    verified_live_count: int = Field(default=0, ge=0)
    optimistic_fallback_count: int = Field(default=0, ge=0, le=0)
    maxres_count: int = Field(default=0, ge=0)
    sd_count: int = Field(default=0, ge=0)
    hq_count: int = Field(default=0, ge=0)
    mq_count: int = Field(default=0, ge=0, le=0)
    rejected_count: int = Field(default=0, ge=0)


class OntologyTags(BaseModel):
    format: list[str] = Field(min_length=1)
    themes: list[str] = Field(min_length=1)
    members_focus: list[str] = Field(min_length=1)
    mood: list[str] = Field(min_length=1)
    viewing_context: list[str] = Field(min_length=1)
    intensity: str

    @field_validator("intensity")
    @classmethod
    def check_intensity(cls, v: str) -> str:
        if v not in VALID_INTENSITIES:
            raise ValueError(f"Invalid intensity {v!r}; expected one of {sorted(VALID_INTENSITIES)}")
        return v


class EpisodeRelations(BaseModel):
    prev_episode_id: Optional[str] = None
    next_episode_id: Optional[str] = None
    sequel_ids: list[str] = Field(default_factory=list)
    related_special_ids: list[str] = Field(default_factory=list)

    @field_validator("prev_episode_id", "next_episode_id")
    @classmethod
    def check_rel_ep_id(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and not ANY_EPISODE_ID_RE.match(v):
            raise ValueError(f"Invalid related episode_id: {v!r}")
        return v


class YouTubePart(BaseModel):
    video_id: str = Field(min_length=5)
    part_index: int = Field(ge=1)
    special_playlist_index: Optional[int] = Field(default=None, ge=1)
    title: str = Field(min_length=1)
    channel_id: str = Field(min_length=5)
    channel_name: str = Field(min_length=1)
    duration_sec: int = Field(ge=0)
    tier: CanonicalTier
    match_confidence: float = Field(ge=0.0, le=1.0)
    match_reason: str = Field(min_length=1)
    thumbnail_url: str = ""
    hq_thumbnail_url: str = ""

    @model_validator(mode="after")
    def validate_thumbnails(self) -> "YouTubePart":
        _check_no_mqdefault(self.thumbnail_url, f"YouTubePart {self.video_id}")
        _check_no_mqdefault(self.hq_thumbnail_url, f"YouTubePart {self.video_id}")
        return self


class EpisodeYouTubeInfo(BaseModel):
    availability_status: AvailabilityStatus = AvailabilityStatus.UNAVAILABLE_ON_YOUTUBE
    canonical_tier: CanonicalTier = CanonicalTier.UNAVAILABLE
    episode_playlist_id: Optional[str] = None
    special_playlist_id: Optional[str] = None
    parts: list[YouTubePart] = Field(default_factory=list)
    dedup_removed_count: int = Field(default=0, ge=0)
    compilation_scope_ko: Optional[str] = None

    @model_serializer(mode="wrap")
    def _serialize_omit_none_compilation_scope(self, handler: Any) -> dict[str, Any]:
        data = handler(self)
        if isinstance(data, dict) and data.get("compilation_scope_ko") is None:
            data.pop("compilation_scope_ko", None)
        return data

    @model_validator(mode="after")
    def validate_youtube_invariants(self) -> "EpisodeYouTubeInfo":
        seen_videos: set[str] = set()
        seen_parts: set[int] = set()
        prev_idx = 0
        for part in self.parts:
            if part.video_id in seen_videos:
                raise ValueError(f"Duplicate video_id {part.video_id!r} inside episode parts")
            seen_videos.add(part.video_id)
            if part.part_index in seen_parts:
                raise ValueError(f"Duplicate part_index {part.part_index} inside episode parts")
            seen_parts.add(part.part_index)
            if part.part_index < prev_idx:
                raise ValueError("parts must be sorted in ascending order of part_index")
            prev_idx = part.part_index

        if self.canonical_tier.value in CANONICAL_SLOT_TIERS:
            for part in self.parts:
                if part.tier.value in EXCLUDED_TIERS:
                    raise ValueError(
                        f"Excluded tier {part.tier.value!r} cannot be placed inside "
                        f"canonical_tier {self.canonical_tier.value!r}"
                    )
                if part.channel_id not in ALL_OFFICIAL_CHANNEL_IDS:
                    raise ValueError(
                        f"Non-official channel {part.channel_id!r} cannot be placed inside canonical slot"
                    )
                if BANNED_LIVE_SHORTS_RE.search(part.title):
                    raise ValueError(f"LIVE/Shorts stream cannot be placed inside canonical slot: {part.title!r}")

        if self.episode_playlist_id in BANNED_BULK_PLAYLIST_IDS:
            raise ValueError(f"Banned bulk playlist assigned to episode_playlist_id: {self.episode_playlist_id!r}")
        if self.special_playlist_id in BANNED_BULK_PLAYLIST_IDS:
            raise ValueError(f"Banned bulk playlist assigned to special_playlist_id: {self.special_playlist_id!r}")

        if (
            self.episode_playlist_id is not None
            and self.special_playlist_id is not None
            and self.episode_playlist_id == self.special_playlist_id
        ):
            raise ValueError("episode_playlist_id and special_playlist_id must be strictly separated")

        return self


class Episode(BaseModel):
    show_id: ShowId
    episode_id: str
    global_number: int = Field(ge=1, le=2000)
    era_id: str
    season_number: int = Field(ge=1, le=20)
    season_label: str
    episode_number: int = Field(ge=1, le=2000)
    air_date: str
    title_ko: str
    title_en: str = ""
    ko_source: KoSource = KoSource.CURATED_KO
    special_id: Optional[str] = None
    synopsis_ko: str
    synopsis_en: str = ""
    filming_locations: list[str] = Field(default_factory=list)
    cast_members: list[str] = Field(default_factory=list)
    guests: list[str] = Field(default_factory=list)
    runtime_min_est: int = Field(ge=5, le=240)
    ontology: OntologyTags
    cross_formats: list[CrossFormatId] = Field(min_length=1)
    relations: EpisodeRelations
    thumbnail_url: Optional[str] = None
    hq_thumbnail_url: Optional[str] = None
    sub_themes: list[str] = Field(default_factory=list)
    signature_moment_ko: Optional[str] = None
    youtube: EpisodeYouTubeInfo = Field(default_factory=EpisodeYouTubeInfo)

    @field_validator("title_ko", "synopsis_ko")
    @classmethod
    def check_korean_fields(cls, v: str, info: Any) -> str:
        return _validate_hangul_nonempty(v, info.field_name)

    @model_validator(mode="after")
    def validate_episode_invariants(self) -> "Episode":
        pattern = SHOW_EPISODE_ID_PATTERNS[self.show_id]
        if not pattern.match(self.episode_id):
            raise ValueError(f"Invalid episode_id {self.episode_id!r} for show {self.show_id!r}")

        _validate_show_air_date(self.air_date, self.show_id)

        overlap = set(self.cast_members) & set(self.guests)
        if overlap:
            raise ValueError(
                f"{self.episode_id}: duplicate people in cast_members and guests: {sorted(overlap)}"
            )

        _check_no_mqdefault(self.thumbnail_url, f"Episode {self.episode_id}")
        _check_no_mqdefault(self.hq_thumbnail_url, f"Episode {self.episode_id}")

        if self.youtube.canonical_tier.value in CANONICAL_SLOT_TIERS:
            allowed_channels = OFFICIAL_CHANNEL_IDS_BY_SHOW[self.show_id]
            for part in self.youtube.parts:
                if part.channel_id not in allowed_channels:
                    raise ValueError(
                        f"{self.episode_id}: channel {part.channel_id!r} is not an official channel "
                        f"for show {self.show_id!r}"
                    )

        return self


class Special(BaseModel):
    show_id: ShowId
    special_id: str
    title_ko: str
    summary_ko: str
    era_id: str
    episode_ids: list[str] = Field(min_length=1)
    episode_count: int = Field(ge=1)
    start_date: str
    end_date: str
    ontology: OntologyTags
    cross_formats: list[CrossFormatId] = Field(min_length=1)
    playlist_id: Optional[str] = None
    availability_status: AvailabilityStatus = AvailabilityStatus.UNAVAILABLE_ON_YOUTUBE
    total_original_parts: int = Field(default=0, ge=0)
    total_duration_sec: int = Field(default=0, ge=0)
    thumbnail_url: Optional[str] = None
    preview_thumbnails: list[str] = Field(default_factory=list)
    preview_hq_thumbnails: list[str] = Field(default_factory=list)
    special_type: SpecialType = SpecialType.SINGLE_CLASSIC
    entry_episode_id: Optional[str] = None
    co_aired_special_ids: list[str] = Field(default_factory=list)
    series_group_id: Optional[str] = None
    series_group_label: Optional[str] = None
    sub_themes: list[str] = Field(default_factory=list)
    signature_quotes: list[str] = Field(default_factory=list)
    related_special_ids: list[str] = Field(default_factory=list)
    sequel_special_ids: list[str] = Field(default_factory=list)
    sub_arc_chapters: list[SubArcChapter] = Field(default_factory=list)

    @field_validator("title_ko", "summary_ko")
    @classmethod
    def check_korean_fields(cls, v: str, info: Any) -> str:
        return _validate_hangul_nonempty(v, info.field_name)

    @model_validator(mode="after")
    def validate_special_invariants(self) -> "Special":
        if self.episode_count != len(self.episode_ids):
            raise ValueError("episode_count must match len(episode_ids)")
        pattern = SHOW_EPISODE_ID_PATTERNS[self.show_id]
        for eid in self.episode_ids:
            if not pattern.match(eid):
                raise ValueError(f"Invalid episode_id {eid!r} in special {self.special_id!r} for {self.show_id!r}")
        _validate_show_air_date(self.start_date, self.show_id)
        _validate_show_air_date(self.end_date, self.show_id)
        if self.playlist_id in BANNED_BULK_PLAYLIST_IDS:
            raise ValueError(f"Banned bulk playlist assigned to Special.playlist_id: {self.playlist_id!r}")
        _check_no_mqdefault(self.thumbnail_url, f"Special {self.special_id}")
        for u in self.preview_thumbnails:
            _check_no_mqdefault(u, f"Special.preview_thumbnails {self.special_id}")
        for u in self.preview_hq_thumbnails:
            _check_no_mqdefault(u, f"Special.preview_hq_thumbnails {self.special_id}")
        return self


class YouTubeCatalogItem(BaseModel):
    video_id: str = Field(min_length=5)
    title: str
    channel_id: str
    channel_name: str
    duration_sec: Optional[int] = Field(default=None, ge=0)
    tier: CanonicalTier
    parsed_air_date: Optional[str] = None
    part_index: Optional[int] = Field(default=None, ge=1)
    matched_episode_id: Optional[str] = None
    playlist_ids: list[str] = Field(default_factory=list)
    match_confidence: float = Field(default=0.0, ge=0.0, le=1.0)
    excluded_reason: Optional[str] = None
    thumbnail_url: str = ""

    @model_validator(mode="after")
    def populate_thumbnail(self) -> "YouTubeCatalogItem":
        _check_no_mqdefault(self.thumbnail_url, f"YouTubeCatalogItem {self.video_id}")
        if not self.thumbnail_url:
            self.thumbnail_url = f"https://i.ytimg.com/vi/{self.video_id}/hqdefault.jpg"
        return self


class PlaylistEntry(BaseModel):
    playlist_id: str = Field(min_length=4)
    title: str
    channel_id: str
    channel_name: str
    kind: PlaylistKind
    verified_official_only: bool
    special_id: Optional[str] = None
    episode_id: Optional[str] = None
    video_ids: list[str] = Field(default_factory=list)
    item_count: int = Field(ge=0)
    total_duration_sec: int = Field(ge=0)
    is_reverse_order: bool = False


class CoverageReport(BaseModel):
    generated_at: str
    total_episodes: int = Field(ge=1)
    status_counts: dict[AvailabilityStatus, int]
    tier_counts: dict[CanonicalTier, int]
    total_youtube_videos_scanned: int = Field(ge=0)
    unique_catalog_videos: int = Field(ge=0)
    dedup_removed_total: int = Field(ge=0)
    excluded_edited_count: int = Field(ge=0)
    excluded_live_or_invalid_count: int = Field(ge=0)
    unmatched_episode_ids: list[str] = Field(default_factory=list)
    ko_source_counts: dict[KoSource, int]
    thumbnail_probe_stats: Optional[ThumbnailProbeStats] = None


class HubSummaryUnit(BaseModel):
    id: str
    kind: Literal["episode", "special"]
    show_id: ShowId
    title_ko: str
    summary_ko: str = Field(max_length=100)
    year_label: str
    air_date: str
    availability_status: AvailabilityStatus
    canonical_tier: CanonicalTier
    cross_formats: list[CrossFormatId] = Field(min_length=1)
    primary_format: str
    era_id: str
    cast_members: list[str] = Field(default_factory=list)
    entry_episode_id: Optional[str] = None
    episode_count: int = Field(ge=1)
    total_duration_sec: int = Field(ge=0)
    thumbnail_url: Optional[str] = None
    hq_thumbnail_url: Optional[str] = None
    special_id: Optional[str] = None
    playlist_id: Optional[str] = None
    video_ids: list[str] = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_thumbs(self) -> "HubSummaryUnit":
        _check_no_mqdefault(self.thumbnail_url, f"HubSummaryUnit {self.id}")
        _check_no_mqdefault(self.hq_thumbnail_url, f"HubSummaryUnit {self.id}")
        return self


class HubRandomCard(BaseModel):
    id: str
    kind: Literal["episode", "special"]
    show_id: ShowId
    title_ko: str
    year_label: str
    air_date: str
    availability_status: AvailabilityStatus
    cross_formats: list[CrossFormatId] = Field(min_length=1)
    primary_format: str
    era_id: str
    entry_episode_id: Optional[str] = None
    special_id: Optional[str] = None
    thumbnail_url: Optional[str] = None
    watch_video_id: Optional[str] = None

    @model_validator(mode="after")
    def validate_thumbs(self) -> "HubRandomCard":
        _check_no_mqdefault(self.thumbnail_url, f"HubRandomCard {self.id}")
        return self


class HubThemedRail(BaseModel):
    rail_id: str
    title_ko: str
    subtitle_ko: str
    cross_format_filter: Optional[CrossFormatId] = None
    show_filter: Optional[ShowId] = None
    items: list[HubSummaryUnit] = Field(default_factory=list)


class YearShowCell(BaseModel):
    year: int = Field(ge=2005, le=2026)
    show_id: ShowId
    episode_count: int = Field(ge=0)
    playable_count: int = Field(ge=0)
    format_counts: dict[CrossFormatId, int] = Field(default_factory=dict)


class ShowDnaProfile(BaseModel):
    show_id: ShowId
    axes: list[dict[str, Any]] = Field(min_length=1)
    representative_episode_id: str
    availability_status: AvailabilityStatus


class HubLineageMilestone(BaseModel):
    id: str
    show_id: ShowId
    year: int = Field(ge=2005, le=2026)
    title_ko: str
    episode_id: Optional[str] = None
    special_id: Optional[str] = None
    availability_status: AvailabilityStatus
    note_ko: str


class HubLineageTrack(BaseModel):
    track_id: str
    show_id: ShowId
    title_ko: str
    subtitle_ko: str
    milestones: list[HubLineageMilestone] = Field(min_length=1)


class HubAtlasOverview(BaseModel):
    year_show_matrix: list[YearShowCell]
    show_dna_profiles: list[ShowDnaProfile]
    contact_sheet: list[HubSummaryUnit]


class HubIndex(BaseModel):
    generated_at: str
    cross_formats: list[CrossFormatMeta]
    hero_candidates: list[HubSummaryUnit] = Field(min_length=1)
    top10_units: list[HubSummaryUnit] = Field(min_length=12, max_length=60)
    themed_rails: list[HubThemedRail] = Field(min_length=1)
    random_pool: list[HubRandomCard] = Field(min_length=1)
    atlas_overview: HubAtlasOverview


class UniverseMeta(BaseModel):
    universe_id: UniverseId
    title_ko: str
    short_title: str
    accent_color: str
    show_ids: list[ShowId] = Field(min_length=1)
    meaning_ko: str
    core_dna: str
    signature_traits: list[str] = Field(min_length=3, max_length=4)

    @field_validator("title_ko", "short_title", "meaning_ko", "core_dna")
    @classmethod
    def check_hangul(cls, v: str, info: Any) -> str:
        return _validate_hangul_nonempty(v, info.field_name)


class BridgeEpisodeRef(BaseModel):
    show_id: ShowId
    episode_id: str
    special_id: Optional[str] = None
    title_ko: str
    role_ko: str

    @field_validator("title_ko", "role_ko")
    @classmethod
    def check_hangul(cls, v: str, info: Any) -> str:
        return _validate_hangul_nonempty(v, info.field_name)

    @model_validator(mode="after")
    def check_episode_id(self) -> "BridgeEpisodeRef":
        pattern = SHOW_EPISODE_ID_PATTERNS[self.show_id]
        if not pattern.match(self.episode_id):
            raise ValueError(f"Invalid bridge episode_id {self.episode_id!r} for {self.show_id!r}")
        return self


class ShowRelationship(BaseModel):
    id: str = Field(min_length=4)
    from_show_id: ShowId
    to_show_id: ShowId
    relation_type: RelationshipType
    relation_label_ko: str
    bidirectional: bool = True
    strength: int = Field(ge=1, le=5)
    title_ko: str
    meaning_ko: str
    shared_people: list[str] = Field(min_length=1)
    bridge_episodes: list[BridgeEpisodeRef] = Field(min_length=1)

    @field_validator("relation_label_ko", "title_ko", "meaning_ko")
    @classmethod
    def check_hangul(cls, v: str, info: Any) -> str:
        return _validate_hangul_nonempty(v, info.field_name)

    @model_validator(mode="after")
    def check_distinct_shows(self) -> "ShowRelationship":
        if self.from_show_id == self.to_show_id:
            raise ValueError(f"Relationship {self.id!r} cannot connect {self.from_show_id} to itself")
        return self


class RelationshipCatalog(BaseModel):
    generated_at: str
    universes: list[UniverseMeta] = Field(min_length=4, max_length=4)
    relationships: list[ShowRelationship] = Field(min_length=14)
    cross_formats: list[CrossFormatMeta] = Field(min_length=7, max_length=7)

    @model_validator(mode="after")
    def validate_partition(self) -> "RelationshipCatalog":
        covered: list[ShowId] = []
        for u in self.universes:
            covered.extend(u.show_ids)
        if len(covered) != len(SHOW_IDS) or set(covered) != set(SHOW_IDS):
            raise ValueError(
                f"RelationshipCatalog.universes must form a disjoint partition of all 12 shows, got {covered}"
            )
        return self


class SearchIndexEntry(BaseModel):
    id: str
    kind: Literal["episode", "special"]
    show_id: ShowId
    special_id: Optional[str] = None
    title_ko: str
    episode_number: Optional[int] = Field(default=None, ge=1)
    air_date: str
    availability_status: AvailabilityStatus
    duration_sec: int = Field(ge=0)
    cross_formats: list[CrossFormatId] = Field(min_length=1)
    cast_members: list[str] = Field(default_factory=list)
    guests: list[str] = Field(default_factory=list)
    themes: list[str] = Field(default_factory=list)
    locations: list[str] = Field(default_factory=list)
    primary_video_id: Optional[str] = None
    thumbnail_url: Optional[str] = None
    hq_thumbnail_url: Optional[str] = None

    @model_validator(mode="after")
    def validate_thumbs(self) -> "SearchIndexEntry":
        _check_no_mqdefault(self.thumbnail_url, f"SearchIndexEntry {self.id}")
        _check_no_mqdefault(self.hq_thumbnail_url, f"SearchIndexEntry {self.id}")
        return self


class UnifiedCoverageReport(BaseModel):
    generated_at: str
    total_shows: int = Field(ge=12, le=12)
    total_episodes: int = Field(ge=1)
    total_specials: int = Field(ge=1)
    total_playable_episodes: int = Field(ge=0)
    shows: dict[ShowId, CoverageReport]
    overall_thumbnail_probe: ThumbnailProbeStats

    @model_validator(mode="after")
    def validate_shows_complete(self) -> "UnifiedCoverageReport":
        if set(self.shows.keys()) != set(SHOW_IDS):
            raise ValueError(f"UnifiedCoverageReport.shows must contain all 12 shows, got {sorted(self.shows.keys())}")
        return self
