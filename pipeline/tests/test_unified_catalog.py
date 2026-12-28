from __future__ import annotations

import hashlib
import json
import subprocess
import sys
from pathlib import Path

from pipeline.models import (
    PLAYABLE_STATUSES,
    SHOW_IDS,
    UNIVERSE_IDS,
    Episode,
    HubIndex,
    RelationshipCatalog,
    SearchIndexEntry,
    ShowMeta,
    UnifiedCoverageReport,
)

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
DATA_DIR = ROOT_DIR / "data"
PUBLIC_DATA_DIR = ROOT_DIR / "web" / "public" / "data"

EXPECTED_SHOW_IDS = set(SHOW_IDS)
SHOW_FILES = (
    "episodes.json",
    "specials.json",
    "eras.json",
    "playlists.json",
    "coverage_report.json",
)
TIER1_BUDGET_BYTES = 450_000


def _sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def test_unified_catalog_tier1_schema_size_budget_and_coverage() -> None:
    shows_path = DATA_DIR / "shows.json"
    hub_path = DATA_DIR / "hub_index.json"
    rel_path = DATA_DIR / "relationships.json"
    search_path = DATA_DIR / "search_index.json"
    cov_path = DATA_DIR / "unified_coverage.json"

    for p in (shows_path, hub_path, rel_path, search_path, cov_path):
        assert p.exists(), f"Missing {p}"

    total_tier1_bytes = (
        shows_path.stat().st_size + hub_path.stat().st_size + rel_path.stat().st_size
    )
    assert total_tier1_bytes < TIER1_BUDGET_BYTES, (
        f"Tier 1 bundle size {total_tier1_bytes} bytes >= {TIER1_BUDGET_BYTES} bytes limit"
    )

    shows = [ShowMeta.model_validate(x) for x in json.loads(shows_path.read_text(encoding="utf-8"))]
    assert len(shows) == 12
    assert {s.show_id for s in shows} == EXPECTED_SHOW_IDS
    for show in shows:
        assert show.universe_id in UNIVERSE_IDS
        assert show.logo_path == f"brand/{show.show_id}.png"
        assert show.episode_count > 0
        assert show.special_count > 0
        assert show.playable_count > 0

    hub = HubIndex.model_validate(json.loads(hub_path.read_text(encoding="utf-8")))
    assert len(hub.cross_formats) == 7
    assert all(cf.meaning_ko for cf in hub.cross_formats)
    assert len(hub.hero_candidates) >= 6
    assert 12 <= len(hub.top10_units) <= 60
    assert {u.show_id for u in hub.top10_units} == EXPECTED_SHOW_IDS
    assert len(hub.themed_rails) >= 16
    assert all(len(rail.items) >= 6 for rail in hub.themed_rails)
    assert 12 <= len(hub.random_pool) <= 720
    assert {card.show_id for card in hub.random_pool} == EXPECTED_SHOW_IDS
    assert {p.show_id for p in hub.atlas_overview.show_dna_profiles} == EXPECTED_SHOW_IDS
    assert len(hub.atlas_overview.contact_sheet) == 12
    assert {u.show_id for u in hub.atlas_overview.contact_sheet} == EXPECTED_SHOW_IDS

    rel = RelationshipCatalog.model_validate(json.loads(rel_path.read_text(encoding="utf-8")))
    assert [u.universe_id for u in rel.universes] == list(UNIVERSE_IDS)
    assert len(rel.relationships) >= 14
    ep_playable_map: dict[tuple[str, str], bool] = {}
    for sid in EXPECTED_SHOW_IDS:
        eps = [
            Episode.model_validate(x)
            for x in json.loads((DATA_DIR / "shows" / sid / "episodes.json").read_text(encoding="utf-8"))
        ]
        for ep in eps:
            ep_playable_map[(sid, ep.episode_id)] = ep.youtube.availability_status.value in PLAYABLE_STATUSES

    for r in rel.relationships:
        assert len(r.bridge_episodes) >= 1
        for br in r.bridge_episodes:
            assert ep_playable_map.get((br.show_id, br.episode_id)) is True, (
                f"Bridge episode {br.show_id}/{br.episode_id} in {r.id} missing or unplayable"
            )

    search_entries = [
        SearchIndexEntry.model_validate(x)
        for x in json.loads(search_path.read_text(encoding="utf-8"))
    ]
    assert {e.show_id for e in search_entries} == EXPECTED_SHOW_IDS
    assert {e.kind for e in search_entries} == {"episode", "special"}
    assert sum(1 for e in search_entries if e.kind == "episode") >= 1400
    assert sum(1 for e in search_entries if e.kind == "special") >= 500
    playable_sp_entries = [
        e for e in search_entries
        if e.kind == "special" and e.availability_status.value in PLAYABLE_STATUSES
    ]
    assert all(e.primary_video_id for e in playable_sp_entries)

    rails_by_id = {r.rail_id: r for r in hub.themed_rails}
    assert {"you_quiz", "knowing_bros"} <= {u.show_id for u in rails_by_id["rail-talk-classroom"].items}
    assert {"game_caterers", "earth_arcade", "you_quiz", "knowing_bros"} <= {
        u.show_id for u in rails_by_id["rail-meal-friend"].items
    }
    assert {"game_caterers", "knowing_bros"} <= {u.show_id for u in rails_by_id["rail-music-long"].items}
    assert {"njttw", "kangs_kitchen", "earth_arcade", "game_caterers"} <= {
        u.show_id for u in rails_by_id["rail-na-universe"].items
    }

    cov = UnifiedCoverageReport.model_validate(json.loads(cov_path.read_text(encoding="utf-8")))
    assert cov.total_shows == 12
    assert set(cov.shows.keys()) == EXPECTED_SHOW_IDS
    assert cov.overall_thumbnail_probe.mq_count == 0
    assert cov.overall_thumbnail_probe.optimistic_fallback_count == 0
    assert cov.overall_thumbnail_probe.verified_live_count > 0
    assert cov.total_episodes == sum(rep.total_episodes for rep in cov.shows.values())


def test_data_and_public_data_exact_sha256_parity_and_no_mqdefault() -> None:
    assert PUBLIC_DATA_DIR.exists(), f"Missing mirrored directory {PUBLIC_DATA_DIR}"

    rel_paths: list[Path] = [
        Path("shows.json"),
        Path("hub_index.json"),
        Path("relationships.json"),
        Path("search_index.json"),
        Path("unified_coverage.json"),
    ]
    for show_id in sorted(EXPECTED_SHOW_IDS):
        for fname in SHOW_FILES:
            rel_paths.append(Path("shows") / show_id / fname)

    for rel in rel_paths:
        src = DATA_DIR / rel
        dst = PUBLIC_DATA_DIR / rel
        assert src.exists(), f"Missing canonical file {src}"
        assert dst.exists(), f"Missing mirrored file {dst}"
        assert _sha256(src) == _sha256(dst), f"SHA-256 mismatch for {rel}"
        assert "mqdefault.jpg" not in src.read_text(encoding="utf-8"), f"mqdefault.jpg leaked into {src}"


def test_build_unified_catalog_validate_only_cli() -> None:
    proc = subprocess.run(
        [sys.executable, "-X", "utf8", "pipeline/build_unified_catalog.py", "--validate-only"],
        cwd=str(ROOT_DIR),
        capture_output=True,
        text=True,
    )
    assert proc.returncode == 0, (
        f"build_unified_catalog.py --validate-only failed ({proc.returncode}):\n"
        f"STDOUT:\n{proc.stdout}\nSTDERR:\n{proc.stderr}"
    )
