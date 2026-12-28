from __future__ import annotations

import json
import re
from pathlib import Path

import pytest

from pipeline.models import (
    OFFICIAL_CHANNEL_IDS_BY_SHOW,
    PLAYABLE_STATUSES,
    AvailabilityStatus,
    CanonicalTier,
    CoverageReport,
    Episode,
    Era,
    PlaylistEntry,
    Special,
)

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
SHOWS_DIR = ROOT_DIR / "data" / "shows"

NEW_SHOW_IDS = ("great_escape", "earth_arcade", "njttw", "running_man")
SHORTS_LIVE_RE = re.compile(r"(?:🔴|라이브스트리밍|#shorts\b)", re.IGNORECASE)


def _load_show_artifacts(
    show_id: str,
) -> tuple[list[Episode], list[Special], list[Era], list[PlaylistEntry], CoverageReport]:
    base = SHOWS_DIR / show_id
    assert base.exists(), f"Missing show directory {base}"
    episodes = [Episode.model_validate(x) for x in json.loads((base / "episodes.json").read_text(encoding="utf-8"))]
    specials = [Special.model_validate(x) for x in json.loads((base / "specials.json").read_text(encoding="utf-8"))]
    eras = [Era.model_validate(x) for x in json.loads((base / "eras.json").read_text(encoding="utf-8"))]
    playlists = [PlaylistEntry.model_validate(x) for x in json.loads((base / "playlists.json").read_text(encoding="utf-8"))]
    report = CoverageReport.model_validate(json.loads((base / "coverage_report.json").read_text(encoding="utf-8")))
    return episodes, specials, eras, playlists, report


def test_great_escape_52_episodes_24_arcs() -> None:
    episodes, specials, eras, _, report = _load_show_artifacts("great_escape")

    assert len(episodes) == 52
    assert report.total_episodes == 52
    assert len(specials) == 24
    assert len(eras) == 4
    assert {ep.season_number for ep in episodes} == {1, 2, 3, 4}

    covered_ids = [eid for sp in specials for eid in sp.episode_ids]
    assert len(covered_ids) == 52
    assert set(covered_ids) == {ep.episode_id for ep in episodes}


def test_earth_arcade_41_episodes_and_ttbb_full_available_on_channel_15ya() -> None:
    episodes, _, eras, _, report = _load_show_artifacts("earth_arcade")

    assert len(episodes) == 41
    assert report.total_episodes == 41
    assert len(eras) >= 4

    ep_map = {ep.episode_id: ep for ep in episodes}
    for n in range(1, 6):
        eid = f"ea-sp-e{n:02d}"
        assert eid in ep_map, f"Missing 지락이의 뛰뛰빵빵 episode {eid}"
        ep = ep_map[eid]
        assert ep.youtube.availability_status == AvailabilityStatus.FULL_AVAILABLE, (
            f"{eid} expected full_available, got {ep.youtube.availability_status}"
        )
        assert len(ep.youtube.parts) >= 1
        assert all(p.channel_id == "UCQ2O-iftmnlfrBuNsUUTofQ" for p in ep.youtube.parts)
        total_sec = sum(p.duration_sec for p in ep.youtube.parts)
        # 71~121분 (4,260 ~ 7,260초, 1분 오차 여유 포함)
        assert 4200 <= total_sec <= 7380, (
            f"{eid} duration_sec={total_sec} outside expected 71-121 min range"
        )


def test_njttw_seasons_s1_to_s8_plus_s2p5() -> None:
    episodes, specials, eras, _, report = _load_show_artifacts("njttw")

    assert len(episodes) >= 60
    assert report.total_episodes == len(episodes)
    assert len(specials) >= 8
    assert len(eras) >= 8

    assert {ep.season_number for ep in episodes} == {1, 2, 3, 4, 5, 6, 7, 8}
    assert any(ep.episode_id.startswith("nj-s02p5-") for ep in episodes), (
        "Missing NJTTW Season 2.5 episode(s) matching nj-s02p5-eXX"
    )

    # Verify cast progression milestones
    s1_eps = [ep for ep in episodes if ep.season_number == 1]
    s3_eps = [ep for ep in episodes if ep.season_number == 3]
    s5_eps = [ep for ep in episodes if ep.season_number == 5]
    assert all("이승기" in ep.cast_members for ep in s1_eps)
    assert all("규현" in ep.cast_members and "송민호" in ep.cast_members for ep in s3_eps)
    assert all("피오" in ep.cast_members for ep in s5_eps)


def test_running_man_curation_bounds_and_match_rate() -> None:
    episodes, specials, _, _, report = _load_show_artifacts("running_man")

    assert 150 <= len(episodes) <= 200
    assert report.total_episodes == len(episodes)
    assert 60 <= len(specials) <= 80

    playable_count = sum(
        1 for ep in episodes if ep.youtube.availability_status.value in PLAYABLE_STATUSES
    )
    match_rate = playable_count / len(episodes)
    assert match_rate >= 0.85, f"Running Man official match rate {match_rate:.1%} < 85%"

    # Original SBS broadcast episode numbers preserved (not 1..N sequential)
    assert max(ep.episode_number for ep in episodes) > len(episodes)
    assert any(ep.episode_number == 74 for ep in episodes), "Missing iconic Ep 74 (초능력전)"


@pytest.mark.parametrize("show_id", NEW_SHOW_IDS)
def test_official_channels_no_shorts_live_segmented_exception_and_shared_dedup(
    show_id: str,
) -> None:
    episodes, specials, _, _, report = _load_show_artifacts(show_id)
    allowed_channels = OFFICIAL_CHANNEL_IDS_BY_SHOW[show_id]
    ep_map = {ep.episode_id: ep for ep in episodes}

    for ep in episodes:
        assert ep.show_id == show_id
        assert len(ep.cross_formats) >= 1
        yt = ep.youtube

        if yt.availability_status == AvailabilityStatus.UNAVAILABLE_ON_YOUTUBE:
            assert yt.canonical_tier == CanonicalTier.UNAVAILABLE
            assert yt.parts == []
            continue

        assert len(yt.parts) >= 1
        total_duration = sum(p.duration_sec for p in yt.parts)

        for part in yt.parts:
            assert part.channel_id in allowed_channels, (
                f"{show_id}/{ep.episode_id} unofficial channel {part.channel_id} ({part.channel_name})"
            )
            assert part.duration_sec >= 90, (
                f"{show_id}/{ep.episode_id} Short video (<90s) leaked: {part.video_id} ({part.duration_sec}s)"
            )
            assert not SHORTS_LIVE_RE.search(part.title), (
                f"{show_id}/{ep.episode_id} Shorts/LIVE title leaked: {part.title!r}"
            )
            assert "mqdefault.jpg" not in part.thumbnail_url
            assert "mqdefault.jpg" not in part.hq_thumbnail_url

        # Multi-part segmented_only < 600s exception vs strict >= 600s rule
        if yt.availability_status == AvailabilityStatus.SEGMENTED_ONLY:
            if any(p.duration_sec < 600 for p in yt.parts):
                assert len(yt.parts) >= 2 and total_duration >= 1800, (
                    f"{show_id}/{ep.episode_id} invalid segmented_only <600s exception: "
                    f"{len(yt.parts)} parts, total {total_duration}s"
                )
        else:
            assert all(p.duration_sec >= 600 for p in yt.parts), (
                f"{show_id}/{ep.episode_id} non-segmented episode contains <600s clip"
            )

    # Shared compilation dedup: Special.total_duration_sec & total_original_parts MUST NOT double-count shared video_ids
    for sp in specials:
        unique_parts_by_vid: dict[str, int] = {}
        for eid in sp.episode_ids:
            for part in ep_map[eid].youtube.parts:
                unique_parts_by_vid.setdefault(part.video_id, part.duration_sec)
        expected_parts = len(unique_parts_by_vid)
        expected_duration = sum(unique_parts_by_vid.values())
        assert sp.total_original_parts == expected_parts, (
            f"{show_id}/{sp.special_id} total_original_parts={sp.total_original_parts} != deduped {expected_parts}"
        )
        assert sp.total_duration_sec == expected_duration, (
            f"{show_id}/{sp.special_id} total_duration_sec={sp.total_duration_sec} != deduped {expected_duration}"
        )

    if report.thumbnail_probe_stats is not None:
        assert report.thumbnail_probe_stats.optimistic_fallback_count == 0
        assert report.thumbnail_probe_stats.mq_count == 0
