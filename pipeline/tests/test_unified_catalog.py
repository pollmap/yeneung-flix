from __future__ import annotations

import hashlib
import json
import subprocess
import sys
from pathlib import Path

from pipeline.models import (
    HubIndex,
    ShowMeta,
    UnifiedCoverageReport,
)

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
DATA_DIR = ROOT_DIR / "data"
PUBLIC_DATA_DIR = ROOT_DIR / "web" / "public" / "data"

EXPECTED_SHOW_IDS = {
    "mudo",
    "1n2d",
    "great_escape",
    "earth_arcade",
    "njttw",
    "running_man",
}
SHOW_FILES = (
    "episodes.json",
    "specials.json",
    "eras.json",
    "playlists.json",
    "coverage_report.json",
)
TIER1_BUDGET_BYTES = 358_400


def _sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def test_unified_catalog_tier1_schema_size_budget_and_coverage() -> None:
    shows_path = DATA_DIR / "shows.json"
    hub_path = DATA_DIR / "hub_index.json"
    cov_path = DATA_DIR / "unified_coverage.json"

    assert shows_path.exists(), f"Missing {shows_path}"
    assert hub_path.exists(), f"Missing {hub_path}"
    assert cov_path.exists(), f"Missing {cov_path}"

    total_tier1_bytes = shows_path.stat().st_size + hub_path.stat().st_size
    assert total_tier1_bytes < TIER1_BUDGET_BYTES, (
        f"Tier 1 bundle size {total_tier1_bytes} bytes >= {TIER1_BUDGET_BYTES} bytes limit"
    )

    shows = [ShowMeta.model_validate(x) for x in json.loads(shows_path.read_text(encoding="utf-8"))]
    assert len(shows) == 6
    assert {s.show_id for s in shows} == EXPECTED_SHOW_IDS
    for show in shows:
        assert show.logo_path == f"brand/{show.show_id}.png"
        assert show.episode_count > 0
        assert show.special_count > 0
        assert show.playable_count > 0

    hub = HubIndex.model_validate(json.loads(hub_path.read_text(encoding="utf-8")))
    assert len(hub.cross_formats) == 7
    assert len(hub.hero_candidates) >= 1
    assert 1 <= len(hub.top10_units) <= 10
    assert len(hub.themed_rails) >= 10
    assert all(len(rail.items) >= 6 for rail in hub.themed_rails)
    assert 1 <= len(hub.random_pool) <= 360
    assert {card.show_id for card in hub.random_pool} == EXPECTED_SHOW_IDS
    assert {p.show_id for p in hub.atlas_overview.show_dna_profiles} == EXPECTED_SHOW_IDS
    assert {t.show_id for t in hub.atlas_overview.lineage_tracks} == EXPECTED_SHOW_IDS
    assert len(hub.atlas_overview.contact_sheet) == 12

    cov = UnifiedCoverageReport.model_validate(json.loads(cov_path.read_text(encoding="utf-8")))
    assert cov.total_shows == 6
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
