from __future__ import annotations

import pytest
from pydantic import ValidationError

from pipeline.models import (
    BANNED_BULK_PLAYLIST_IDS,
    CANONICAL_SLOT_TIERS,
    EXCLUDED_TIERS,
    OFFICIAL_CHANNEL_IDS_BY_SHOW,
    AvailabilityStatus,
    CanonicalTier,
    CrossFormatId,
    Episode,
    EpisodeRelations,
    EpisodeYouTubeInfo,
    KoSource,
    OntologyTags,
    ShowMeta,
    Special,
    ThumbnailProbeStats,
    YouTubeCatalogItem,
    YouTubePart,
)


def _ontology() -> OntologyTags:
    return OntologyTags(
        format=["chase"],
        themes=["mindgame"],
        members_focus=["group_all"],
        mood=["high_tension"],
        viewing_context=["binge_arc"],
        intensity="high_focus",
    )


def _official_channel(show_id: str) -> str:
    return sorted(OFFICIAL_CHANNEL_IDS_BY_SHOW[show_id])[0]


def _make_part(
    *,
    show_id: str = "great_escape",
    video_id: str = "abc123def45",
    part_index: int = 1,
    channel_id: str | None = None,
    title: str = "[대탈출] 폐병원 1편",
    duration_sec: int = 2400,
    tier: CanonicalTier = CanonicalTier.ORIGINAL_SINGLE_FULL,
    thumbnail_url: str | None = None,
    hq_thumbnail_url: str | None = None,
) -> YouTubePart:
    return YouTubePart(
        video_id=video_id,
        part_index=part_index,
        title=title,
        channel_id=channel_id or _official_channel(show_id),
        channel_name="공식 채널",
        duration_sec=duration_sec,
        tier=tier,
        match_confidence=0.95,
        match_reason="test_match",
        thumbnail_url=thumbnail_url or f"https://i.ytimg.com/vi/{video_id}/maxresdefault.jpg",
        hq_thumbnail_url=hq_thumbnail_url or f"https://i.ytimg.com/vi/{video_id}/sddefault.jpg",
    )


def _make_episode(
    *,
    show_id: str = "great_escape",
    episode_id: str = "ge-s01-e01",
    air_date: str = "2018-07-01",
    cast_members: list[str] | None = None,
    guests: list[str] | None = None,
    runtime_min_est: int = 75,
    cross_formats: list[CrossFormatId] | None = None,
    youtube: EpisodeYouTubeInfo | None = None,
    thumbnail_url: str | None = None,
    hq_thumbnail_url: str | None = None,
) -> Episode:
    return Episode(
        episode_id=episode_id,
        show_id=show_id,
        global_number=1,
        era_id=f"{show_id}-s01",
        season_number=1,
        season_label="시즌 1",
        episode_number=1,
        air_date=air_date,
        title_ko="테스트 회차 제목",
        title_en="Test Episode",
        ko_source=KoSource.CURATED_KO,
        special_id=f"{show_id}-sp-01",
        synopsis_ko="테스트 회차 줄거리입니다.",
        cast_members=cast_members if cast_members is not None else ["강호동", "김종민"],
        guests=guests if guests is not None else [],
        runtime_min_est=runtime_min_est,
        ontology=_ontology(),
        cross_formats=cross_formats if cross_formats is not None else [CrossFormatId.CHASE_MYSTERY],
        relations=EpisodeRelations(),
        thumbnail_url=thumbnail_url,
        hq_thumbnail_url=hq_thumbnail_url,
        youtube=youtube or EpisodeYouTubeInfo(),
    )


@pytest.mark.parametrize(
    ("show_id", "valid_id", "valid_date"),
    [
        ("mudo", "ic-s03-e123", "2008-09-27"),
        ("1n2d", "1n2d-s01-e001", "2007-08-05"),
        ("great_escape", "ge-s01-e01", "2018-07-01"),
        ("great_escape", "ge-s04-e13", "2021-10-03"),
        ("njttw", "nj-s01-e01", "2015-09-04"),
        ("njttw", "nj-s02p5-e01", "2017-01-03"),
        ("njttw", "nj-s08-e11", "2020-12-18"),
        ("earth_arcade", "ea-s01-e01", "2022-06-24"),
        ("earth_arcade", "ea-sp-e05", "2024-06-21"),
        ("running_man", "rm-s01-e074", "2011-12-25"),
    ],
)
def test_valid_show_episode_ids_and_air_date_bounds(
    show_id: str, valid_id: str, valid_date: str
) -> None:
    ep = _make_episode(show_id=show_id, episode_id=valid_id, air_date=valid_date)
    assert ep.episode_id == valid_id
    assert ep.air_date == valid_date


@pytest.mark.parametrize(
    ("show_id", "bad_id", "air_date"),
    [
        ("njttw", "nj-s09-e01", "2020-12-18"),
        ("njttw", "nj-s01-e001", "2015-09-04"),
        ("great_escape", "ge-s05-e01", "2021-10-03"),
        ("earth_arcade", "ea-s04-e01", "2024-06-21"),
        ("running_man", "rm-s02-e001", "2011-12-25"),
        ("mudo", "1n2d-s01-e001", "2008-09-27"),
    ],
)
def test_invalid_episode_id_rejected(show_id: str, bad_id: str, air_date: str) -> None:
    with pytest.raises(ValidationError):
        _make_episode(show_id=show_id, episode_id=bad_id, air_date=air_date)


@pytest.mark.parametrize(
    ("show_id", "valid_id", "bad_date"),
    [
        ("mudo", "ic-s01-e001", "2005-04-22"),
        ("mudo", "ic-s03-e563", "2018-05-01"),
        ("1n2d", "1n2d-s01-e001", "2012-03-01"),
        ("great_escape", "ge-s01-e01", "2018-06-30"),
        ("great_escape", "ge-s04-e13", "2021-10-04"),
        ("njttw", "nj-s01-e01", "2015-09-03"),
        ("njttw", "nj-s08-e11", "2021-01-01"),
        ("earth_arcade", "ea-s01-e01", "2022-06-23"),
        ("running_man", "rm-s01-e001", "2010-07-10"),
    ],
)
def test_out_of_bounds_air_date_rejected(
    show_id: str, valid_id: str, bad_date: str
) -> None:
    with pytest.raises(ValidationError):
        _make_episode(show_id=show_id, episode_id=valid_id, air_date=bad_date)


def test_mqdefault_strictly_forbidden_everywhere() -> None:
    with pytest.raises(ValidationError, match="mqdefault"):
        _make_part(thumbnail_url="https://i.ytimg.com/vi/abc123def45/mqdefault.jpg")

    with pytest.raises(ValidationError, match="mqdefault"):
        _make_part(hq_thumbnail_url="https://i.ytimg.com/vi/abc123def45/mqdefault.jpg")

    with pytest.raises(ValidationError, match="mqdefault"):
        _make_episode(thumbnail_url="https://i.ytimg.com/vi/abc123def45/mqdefault.jpg")

    with pytest.raises(ValidationError, match="mqdefault"):
        _make_episode(hq_thumbnail_url="https://i.ytimg.com/vi/abc123def45/mqdefault.jpg")

    with pytest.raises(ValidationError, match="mqdefault"):
        Special(
            special_id="ge-sp-01",
            show_id="great_escape",
            title_ko="폐병원",
            summary_ko="요약입니다.",
            era_id="great_escape-s01",
            episode_ids=["ge-s01-e01"],
            episode_count=1,
            start_date="2018-07-01",
            end_date="2018-07-01",
            ontology=_ontology(),
            cross_formats=[CrossFormatId.CHASE_MYSTERY],
            thumbnail_url="https://i.ytimg.com/vi/abc123def45/mqdefault.jpg",
        )

    with pytest.raises(ValidationError, match="mqdefault"):
        Special(
            special_id="ge-sp-01",
            show_id="great_escape",
            title_ko="폐병원",
            summary_ko="요약입니다.",
            era_id="great_escape-s01",
            episode_ids=["ge-s01-e01"],
            episode_count=1,
            start_date="2018-07-01",
            end_date="2018-07-01",
            ontology=_ontology(),
            cross_formats=[CrossFormatId.CHASE_MYSTERY],
            preview_thumbnails=["https://i.ytimg.com/vi/abc123def45/mqdefault.jpg"],
        )

    with pytest.raises(ValidationError, match="mqdefault"):
        YouTubeCatalogItem(
            video_id="abc123def45",
            title="테스트",
            channel_id=_official_channel("great_escape"),
            channel_name="디글",
            duration_sec=1000,
            tier=CanonicalTier.ORIGINAL_SINGLE_FULL,
            thumbnail_url="https://i.ytimg.com/vi/abc123def45/mqdefault.jpg",
        )


def test_cast_guests_overlap_rejected() -> None:
    with pytest.raises(ValidationError):
        _make_episode(cast_members=["강호동", "김종민"], guests=["김종민", "유재석"])


def test_youtube_parts_dedup_sort_and_playlist_invariants() -> None:
    # Duplicate video_id
    with pytest.raises(ValidationError):
        EpisodeYouTubeInfo(
            availability_status=AvailabilityStatus.FULL_AVAILABLE,
            canonical_tier=CanonicalTier.ORIGINAL_FULL_PART,
            parts=[
                _make_part(video_id="dupvid12345", part_index=1),
                _make_part(video_id="dupvid12345", part_index=2),
            ],
        )

    # Duplicate part_index
    with pytest.raises(ValidationError):
        EpisodeYouTubeInfo(
            availability_status=AvailabilityStatus.FULL_AVAILABLE,
            canonical_tier=CanonicalTier.ORIGINAL_FULL_PART,
            parts=[
                _make_part(video_id="vid_one_1234", part_index=1),
                _make_part(video_id="vid_two_1234", part_index=1),
            ],
        )

    # Unsorted part_index
    with pytest.raises(ValidationError):
        EpisodeYouTubeInfo(
            availability_status=AvailabilityStatus.FULL_AVAILABLE,
            canonical_tier=CanonicalTier.ORIGINAL_FULL_PART,
            parts=[
                _make_part(video_id="vid_two_1234", part_index=2),
                _make_part(video_id="vid_one_1234", part_index=1),
            ],
        )

    # Identical episode_playlist_id and special_playlist_id
    with pytest.raises(ValidationError):
        EpisodeYouTubeInfo(
            availability_status=AvailabilityStatus.SEGMENTED_ONLY,
            canonical_tier=CanonicalTier.ORIGINAL_SEGMENTED_PLAYLIST,
            episode_playlist_id="PL_SAME_PLAYLIST_ID_123",
            special_playlist_id="PL_SAME_PLAYLIST_ID_123",
        )

    if BANNED_BULK_PLAYLIST_IDS:
        banned_pl = next(iter(BANNED_BULK_PLAYLIST_IDS))
        with pytest.raises(ValidationError):
            EpisodeYouTubeInfo(
                availability_status=AvailabilityStatus.FULL_AVAILABLE,
                canonical_tier=CanonicalTier.ORIGINAL_SINGLE_FULL,
                episode_playlist_id=banned_pl,
            )


def test_official_channel_and_canonical_tier_enforcement() -> None:
    assert "official_episode_highlight" in CANONICAL_SLOT_TIERS
    assert "edited_highlight" in EXCLUDED_TIERS

    # Unofficial channel rejected in canonical slot
    with pytest.raises(ValidationError):
        unofficial_yt = EpisodeYouTubeInfo(
            availability_status=AvailabilityStatus.FULL_AVAILABLE,
            canonical_tier=CanonicalTier.ORIGINAL_SINGLE_FULL,
            parts=[
                _make_part(
                    channel_id="UC_UNOFFICIAL_UPLOADER_99",
                    tier=CanonicalTier.ORIGINAL_SINGLE_FULL,
                )
            ],
        )
        _make_episode(youtube=unofficial_yt)

    # Another show's official channel (e.g. KBS on great_escape) rejected by show-scoped enforcement
    kbs_channel = sorted(OFFICIAL_CHANNEL_IDS_BY_SHOW["1n2d"])[0]
    with pytest.raises(ValidationError):
        _make_episode(
            show_id="great_escape",
            episode_id="ge-s01-e01",
            air_date="2018-07-01",
            youtube=EpisodeYouTubeInfo(
                availability_status=AvailabilityStatus.FULL_AVAILABLE,
                canonical_tier=CanonicalTier.ORIGINAL_SINGLE_FULL,
                parts=[
                    _make_part(
                        channel_id=kbs_channel,
                        tier=CanonicalTier.ORIGINAL_SINGLE_FULL,
                    )
                ],
            ),
        )

    # Edited tier inside canonical slot rejected
    with pytest.raises(ValidationError):
        _make_episode(
            youtube=EpisodeYouTubeInfo(
                availability_status=AvailabilityStatus.OFFICIAL_HIGHLIGHT,
                canonical_tier=CanonicalTier.OFFICIAL_EPISODE_HIGHLIGHT,
                parts=[_make_part(tier=CanonicalTier.EDITED_HIGHLIGHT)],
            )
        )

    # LIVE stream / Shorts rejected in canonical slot
    for bad_title in ("🔴 [대탈출] 라이브스트리밍", "대탈출 명장면 #shorts"):
        with pytest.raises(ValidationError):
            _make_episode(
                youtube=EpisodeYouTubeInfo(
                    availability_status=AvailabilityStatus.FULL_AVAILABLE,
                    canonical_tier=CanonicalTier.ORIGINAL_SINGLE_FULL,
                    parts=[_make_part(title=bad_title)],
                )
            )


def test_special_episode_count_and_runtime_and_probe_stats() -> None:
    # Special.episode_count == len(episode_ids)
    valid_sp = Special(
        special_id="ge-sp-01",
        show_id="great_escape",
        title_ko="폐병원",
        summary_ko="폐병원 탈출 아크입니다.",
        era_id="great_escape-s01",
        episode_ids=["ge-s01-e01", "ge-s01-e02"],
        episode_count=2,
        start_date="2018-07-01",
        end_date="2018-07-08",
        ontology=_ontology(),
        cross_formats=[CrossFormatId.CHASE_MYSTERY],
    )
    assert valid_sp.episode_count == 2

    with pytest.raises(ValidationError):
        Special(
            special_id="ge-sp-01",
            show_id="great_escape",
            title_ko="폐병원",
            summary_ko="폐병원 탈출 아크입니다.",
            era_id="great_escape-s01",
            episode_ids=["ge-s01-e01", "ge-s01-e02"],
            episode_count=1,
            start_date="2018-07-01",
            end_date="2018-07-08",
            ontology=_ontology(),
            cross_formats=[CrossFormatId.CHASE_MYSTERY],
        )

    # runtime_min_est bounds [5, 240]
    ep_min = _make_episode(runtime_min_est=5)
    assert ep_min.runtime_min_est == 5
    for bad_runtime in (4, 241):
        with pytest.raises(ValidationError):
            _make_episode(runtime_min_est=bad_runtime)

    # cross_formats min_length=1
    with pytest.raises(ValidationError):
        _make_episode(cross_formats=[])

    # ThumbnailProbeStats enforces optimistic_fallback_count == 0 and mq_count == 0
    stats = ThumbnailProbeStats(verified_live_count=10, optimistic_fallback_count=0, mq_count=0)
    assert stats.verified_live_count == 10
    with pytest.raises(ValidationError):
        ThumbnailProbeStats(verified_live_count=10, optimistic_fallback_count=1, mq_count=0)
    with pytest.raises(ValidationError):
        ThumbnailProbeStats(verified_live_count=10, optimistic_fallback_count=0, mq_count=1)


def test_show_meta_contract() -> None:
    meta = ShowMeta(
        show_id="earth_arcade",
        title_ko="뿅뿅 지구오락실",
        short_title="지구오락실",
        network="tvN",
        years_label="2022–2025",
        accent_color="#FF4D8D",
        logo_path="brand/earth_arcade.png",
        episode_count=41,
        special_count=8,
        playable_count=41,
        full_or_compilation_count=41,
        summary_ko="지구로 도망간 달나라 토끼 토롱이를 잡기 위한 4명의 용사들의 시공간 멀티버스 여행기입니다.",
        signature_cast=["이은지", "미미", "이영지", "안유진"],
        default_tier_note_ko="채널십오야 및 디글 공식 영상으로 구성됩니다.",
        format_labels={"travel_variety": "해외 여행"},
        mood_labels={"chaotic": "폭주 코미디"},
        theme_labels={"torongi": "토롱이 추격"},
    )
    assert meta.logo_path == "brand/earth_arcade.png"
