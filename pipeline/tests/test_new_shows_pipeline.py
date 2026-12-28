from __future__ import annotations

import json
import re
from pathlib import Path

import pytest

from pipeline.models import (
    OFFICIAL_CHANNEL_IDS_BY_SHOW,
    PLAYABLE_STATUSES,
    SHOW_IDS,
    AvailabilityStatus,
    CanonicalTier,
    CoverageReport,
    Episode,
    Era,
    PlaylistEntry,
    ShowMeta,
    Special,
)

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
SHOWS_DIR = ROOT_DIR / "data" / "shows"

NEW_SHOW_IDS = (
    "great_escape",
    "the_genius",
    "crime_scene",
    "earth_arcade",
    "njttw",
    "kangs_kitchen",
    "game_caterers",
    "running_man",
    "you_quiz",
    "knowing_bros",
)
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


def test_the_genius_48_episodes_and_playable_floor() -> None:
    episodes, specials, eras, _, report = _load_show_artifacts("the_genius")
    assert len(episodes) == 48
    assert report.total_episodes == 48
    assert len(eras) == 4
    assert {ep.season_number for ep in episodes} == {1, 2, 3, 4}
    covered = [eid for sp in specials for eid in sp.episode_ids]
    assert set(covered) == {ep.episode_id for ep in episodes}
    playable = sum(1 for ep in episodes if ep.youtube.availability_status.value in PLAYABLE_STATUSES)
    assert playable >= 38, f"the_genius playable {playable}/48 < 38"


def test_crime_scene_34_episodes_and_playable_floor() -> None:
    episodes, specials, eras, _, report = _load_show_artifacts("crime_scene")
    assert len(episodes) == 34
    assert report.total_episodes == 34
    assert len(eras) == 3
    assert {ep.season_number for ep in episodes} == {1, 2, 3}
    covered = [eid for sp in specials for eid in sp.episode_ids]
    assert set(covered) == {ep.episode_id for ep in episodes}
    playable = sum(1 for ep in episodes if ep.youtube.availability_status.value in PLAYABLE_STATUSES)
    assert playable >= 28, f"crime_scene playable {playable}/34 < 28"


def test_kangs_kitchen_17_episodes_and_playable_floor() -> None:
    episodes, specials, eras, _, report = _load_show_artifacts("kangs_kitchen")
    assert len(episodes) == 17
    assert report.total_episodes == 17
    assert len(eras) == 3
    assert len(specials) == 3
    assert {ep.season_number for ep in episodes} == {1, 2, 3}
    playable = sum(1 for ep in episodes if ep.youtube.availability_status.value in PLAYABLE_STATUSES)
    assert playable >= 15, f"kangs_kitchen playable {playable}/17 < 15"


def test_game_caterers_official_15ya_curation_and_match_rate() -> None:
    episodes, specials, eras, _, report = _load_show_artifacts("game_caterers")
    assert len(episodes) >= 35
    assert report.total_episodes == len(episodes)
    assert len(eras) == 3
    assert len(specials) >= 10
    playable = sum(1 for ep in episodes if ep.youtube.availability_status.value in PLAYABLE_STATUSES)
    assert playable / len(episodes) >= 0.95, f"game_caterers match rate {playable}/{len(episodes)} < 95%"


def test_you_quiz_curated_bounds_and_match_rate() -> None:
    episodes, specials, eras, _, report = _load_show_artifacts("you_quiz")
    assert 40 <= len(episodes) <= 75
    assert report.total_episodes == len(episodes)
    assert len(eras) >= 3
    assert len(specials) >= 6
    playable = sum(1 for ep in episodes if ep.youtube.availability_status.value in PLAYABLE_STATUSES)
    assert playable / len(episodes) >= 0.90, f"you_quiz match rate {playable}/{len(episodes)} < 90%"


def test_knowing_bros_curated_bounds_and_match_rate() -> None:
    episodes, specials, eras, _, report = _load_show_artifacts("knowing_bros")
    assert 50 <= len(episodes) <= 85
    assert report.total_episodes == len(episodes)
    assert len(eras) >= 3
    assert len(specials) >= 6
    playable = sum(1 for ep in episodes if ep.youtube.availability_status.value in PLAYABLE_STATUSES)
    assert playable / len(episodes) >= 0.90, f"knowing_bros match rate {playable}/{len(episodes)} < 90%"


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


@pytest.mark.parametrize("show_id", SHOW_IDS)
def test_era_episode_counts_and_show_meta_ontology_labels_complete(show_id: str) -> None:
    episodes, specials, eras, _, _ = _load_show_artifacts(show_id)
    shows = [
        ShowMeta.model_validate(x)
        for x in json.loads((ROOT_DIR / "data" / "shows.json").read_text(encoding="utf-8"))
    ]
    meta = next(s for s in shows if s.show_id == show_id)

    for er in eras:
        actual = sum(1 for ep in episodes if ep.era_id == er.era_id)
        assert er.episode_count == actual, (
            f"{show_id}/{er.era_id} declared episode_count={er.episode_count}, actual={actual}"
        )

    emitted_formats = {k for ep in episodes for k in ep.ontology.format} | {
        k for sp in specials for k in sp.ontology.format
    }
    emitted_themes = {k for ep in episodes for k in ep.ontology.themes} | {
        k for sp in specials for k in sp.ontology.themes
    }
    emitted_moods = {k for ep in episodes for k in ep.ontology.mood} | {
        k for sp in specials for k in sp.ontology.mood
    }

    missing_formats = emitted_formats - set(meta.format_labels.keys())
    missing_themes = emitted_themes - set(meta.theme_labels.keys())
    missing_moods = emitted_moods - set(meta.mood_labels.keys())
    assert not missing_formats, f"{show_id} missing format_labels: {sorted(missing_formats)}"
    assert not missing_themes, f"{show_id} missing theme_labels: {sorted(missing_themes)}"
    assert not missing_moods, f"{show_id} missing mood_labels: {sorted(missing_moods)}"
