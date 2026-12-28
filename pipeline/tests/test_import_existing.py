from __future__ import annotations

import json
import subprocess
from pathlib import Path

import pytest

from pipeline.models import (
    PLAYABLE_STATUSES,
    CoverageReport,
    Episode,
    Era,
    PlaylistEntry,
    Special,
)

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
DATA_DIR = ROOT_DIR / "data"
SHOWS_DIR = DATA_DIR / "shows"

MUDO_SOURCE_REPO = Path(r"C:\Users\lch68\Desktop\mudo-archive")
ONEN2D_SOURCE_REPO = Path(r"C:\Users\lch68\Desktop\1n2d-archive")


def _load_show_json(show_id: str, filename: str):
    path = SHOWS_DIR / show_id / filename
    assert path.exists(), f"Missing {path}"
    return json.loads(path.read_text(encoding="utf-8"))


def test_mudo_imported_catalog_counts_and_validity() -> None:
    episodes = [Episode.model_validate(x) for x in _load_show_json("mudo", "episodes.json")]
    specials = [Special.model_validate(x) for x in _load_show_json("mudo", "specials.json")]
    eras = [Era.model_validate(x) for x in _load_show_json("mudo", "eras.json")]
    playlists = [PlaylistEntry.model_validate(x) for x in _load_show_json("mudo", "playlists.json")]
    report = CoverageReport.model_validate(_load_show_json("mudo", "coverage_report.json"))

    assert len(episodes) == 616
    assert len(specials) == 292
    assert len(playlists) == 304
    assert len(eras) == 6
    assert report.total_episodes == 616

    playable_count = sum(
        1 for ep in episodes if ep.youtube.availability_status.value in PLAYABLE_STATUSES
    )
    assert playable_count == 613

    assert all(ep.show_id == "mudo" and len(ep.cross_formats) >= 1 for ep in episodes)
    assert all(sp.show_id == "mudo" and len(sp.cross_formats) >= 1 for sp in specials)
    assert all(er.show_id == "mudo" for er in eras)

    raw_text = "\n".join(
        (SHOWS_DIR / "mudo" / fn).read_text(encoding="utf-8")
        for fn in ("episodes.json", "specials.json", "playlists.json")
    )
    assert "mqdefault.jpg" not in raw_text

    if report.thumbnail_probe_stats is not None:
        assert report.thumbnail_probe_stats.optimistic_fallback_count == 0
        assert report.thumbnail_probe_stats.mq_count == 0


def test_1n2d_imported_catalog_counts_and_validity() -> None:
    episodes = [Episode.model_validate(x) for x in _load_show_json("1n2d", "episodes.json")]
    specials = [Special.model_validate(x) for x in _load_show_json("1n2d", "specials.json")]
    eras = [Era.model_validate(x) for x in _load_show_json("1n2d", "eras.json")]
    playlists = [PlaylistEntry.model_validate(x) for x in _load_show_json("1n2d", "playlists.json")]
    report = CoverageReport.model_validate(_load_show_json("1n2d", "coverage_report.json"))

    assert len(episodes) == 232
    assert len(specials) == 109
    assert len(eras) == 6
    assert report.total_episodes == 232

    playable_count = sum(
        1 for ep in episodes if ep.youtube.availability_status.value in PLAYABLE_STATUSES
    )
    assert playable_count == 232

    assert all(ep.show_id == "1n2d" and len(ep.cross_formats) >= 1 for ep in episodes)
    assert all(sp.show_id == "1n2d" and len(sp.cross_formats) >= 1 for sp in specials)
    assert all(er.show_id == "1n2d" for er in eras)

    raw_text = "\n".join(
        (SHOWS_DIR / "1n2d" / fn).read_text(encoding="utf-8")
        for fn in ("episodes.json", "specials.json", "playlists.json")
    )
    assert "mqdefault.jpg" not in raw_text

    if report.thumbnail_probe_stats is not None:
        assert report.thumbnail_probe_stats.optimistic_fallback_count == 0
        assert report.thumbnail_probe_stats.mq_count == 0


@pytest.mark.parametrize(
    ("show_id", "source_repo"),
    [
        ("mudo", MUDO_SOURCE_REPO),
        ("1n2d", ONEN2D_SOURCE_REPO),
    ],
)
def test_lossless_parity_against_source_archive(show_id: str, source_repo: Path) -> None:
    source_data = source_repo / "data"
    if not source_data.exists():
        pytest.skip(f"Source archive not present in this environment: {source_data}")

    # Verify every original field in episodes, specials, eras, playlists is preserved losslessly
    for filename, key_field in (
        ("episodes.json", "episode_id"),
        ("specials.json", "special_id"),
        ("eras.json", "era_id"),
        ("playlists.json", "playlist_id"),
    ):
        src_items = json.loads((source_data / filename).read_text(encoding="utf-8"))
        dst_items = _load_show_json(show_id, filename)
        assert len(dst_items) == len(src_items), f"{show_id}/{filename} length mismatch"

        dst_by_key = {item[key_field]: item for item in dst_items}
        for src_item in src_items:
            key = src_item[key_field]
            assert key in dst_by_key, f"{show_id}/{filename} missing {key}"
            dst_item = dst_by_key[key]
            for field, val in src_item.items():
                if filename == "episodes.json" and field == "guests":
                    cast_set = set(src_item.get("cast_members") or [])
                    expected_guests = [g for g in val if g not in cast_set]
                    assert dst_item.get(field) == expected_guests, (
                        f"{show_id}/{filename} {key}.guests mismatch after cast-dedup"
                    )
                else:
                    assert dst_item.get(field) == val, (
                        f"{show_id}/{filename} {key}.{field} modified during import"
                    )


def test_source_archive_git_trees_untouched() -> None:
    if not MUDO_SOURCE_REPO.exists() or not ONEN2D_SOURCE_REPO.exists():
        pytest.skip("Source archive repositories not present in this environment")

    expected = [
        (MUDO_SOURCE_REPO, "ea92fe3"),
        (ONEN2D_SOURCE_REPO, "5840c3a"),
    ]
    for repo_path, expected_head in expected:
        status_proc = subprocess.run(
            ["git", "-C", str(repo_path), "status", "--short"],
            capture_output=True,
            text=True,
            check=True,
        )
        assert status_proc.stdout.strip() == "", (
            f"Source repository {repo_path} was modified:\n{status_proc.stdout}"
        )

        head_proc = subprocess.run(
            ["git", "-C", str(repo_path), "rev-parse", "--short", "HEAD"],
            capture_output=True,
            text=True,
            check=True,
        )
        assert head_proc.stdout.strip() == expected_head
