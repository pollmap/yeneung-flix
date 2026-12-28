from __future__ import annotations

import json
import re
from collections import Counter
from pathlib import Path

import pytest

from pipeline.models import SHOW_IDS, Episode

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
SHOWS_DIR = ROOT_DIR / "data" / "shows"

EXPLICIT_RM_EP_RE = re.compile(
    r"(?:\bEP\.?\s*(\d{1,3})\b|\b(\d{1,3})회\b)",
    re.IGNORECASE,
)
CROSS_SHOW_CONTAMINATION_RE = re.compile(
    r"미운\s*우리\s*새끼|미우새|패밀리가\s*떴다|패떴|미추리|Michuri|Suitable\s+for\s+\d+\s+and\s+over",
    re.IGNORECASE,
)
EA_NON_EPISODE_RE = re.compile(
    r"리뷰\s*라이브|Chattering\s+with\s+Nah|Clamoring\s+with\s+Nah|와글와글|나불나불",
    re.IGNORECASE,
)
KOREAN_LIVE_RE = re.compile(
    r"리뷰\s*라이브|\[라이브\]|라이브\s*방송",
    re.IGNORECASE,
)
GE_OTHER_ARC_RE = re.compile(
    r"태양\s*여고|하늘에\s*쉼터|학교와\s*쉼터|럭키랜드|크레이지\s*하우스|적송\s*교도소|제3공업단지",
    re.IGNORECASE,
)


def _load_episodes(show_id: str) -> list[Episode]:
    raw = json.loads((SHOWS_DIR / show_id / "episodes.json").read_text(encoding="utf-8"))
    return [Episode.model_validate(item) for item in raw]


def test_earth_arcade_excludes_review_livestreams_and_talk_spinoffs() -> None:
    episodes = _load_episodes("earth_arcade")
    violations: list[str] = []
    for ep in episodes:
        for part in ep.youtube.parts:
            if EA_NON_EPISODE_RE.search(part.title):
                violations.append(f"{ep.episode_id}: {part.video_id} ({part.title})")
    assert not violations, f"Non-episode live/talk videos matched in earth_arcade: {violations}"


def test_njttw_short_highlights_not_reused_across_many_episodes() -> None:
    episodes = _load_episodes("njttw")
    highlight_usage: Counter[str] = Counter()
    highlight_titles: dict[str, str] = {}
    for ep in episodes:
        for part in ep.youtube.parts:
            if part.duration_sec < 2400:
                highlight_usage[part.video_id] += 1
                highlight_titles[part.video_id] = part.title

    overused = {
        f"{vid} (x{cnt}: {highlight_titles[vid]})"
        for vid, cnt in highlight_usage.items()
        if cnt > 2
    }
    assert not overused, f"Short NJTTW highlight clips collapsed across >2 episodes: {sorted(overused)}"


def test_running_man_no_cross_show_or_conflicting_episode_numbers() -> None:
    episodes = _load_episodes("running_man")
    cross_show: list[str] = []
    ep_conflicts: list[str] = []
    era_conflicts: list[str] = []

    for ep in episodes:
        for part in ep.youtube.parts:
            if CROSS_SHOW_CONTAMINATION_RE.search(part.title):
                cross_show.append(f"{ep.episode_id}: {part.video_id} ({part.title})")

            found_nums = {
                int(m.group(1) or m.group(2))
                for m in EXPLICIT_RM_EP_RE.finditer(part.title)
            }
            if found_nums and ep.episode_number not in found_nums:
                # Ignore 100-vs-100 / 700-episode retrospective compilations if title explicitly says 모음/zip
                if not re.search(r"모음|zip|Special", part.title, re.IGNORECASE):
                    ep_conflicts.append(
                        f"{ep.episode_id} (ep.{ep.episode_number}) matched {sorted(found_nums)}: {part.title}"
                    )

            if ep.episode_number <= 324 and re.search(r"전소민|양세찬|Somin|Sechan", part.title, re.IGNORECASE):
                era_conflicts.append(f"{ep.episode_id} (2010-2016): {part.title}")

    all_issues = {
        "cross_show": cross_show,
        "ep_conflicts": ep_conflicts,
        "era_conflicts": era_conflicts,
    }
    assert not any(all_issues.values()), f"Running Man alignment violations: {all_issues}"


def test_great_escape_kyungsung_part2_not_misaligned_to_other_arcs() -> None:
    episodes = _load_episodes("great_escape")
    target_ids = {"ge-s04-e01", "ge-s04-e02"}
    violations: list[str] = []
    for ep in episodes:
        if ep.episode_id not in target_ids:
            continue
        for part in ep.youtube.parts:
            if GE_OTHER_ARC_RE.search(part.title):
                violations.append(f"{ep.episode_id}: {part.video_id} ({part.title})")
    assert not violations, (
        f"Great Escape S4 Kyungsung Part2 matched unrelated arc video(s): {violations}"
    )


@pytest.mark.parametrize("show_id", SHOW_IDS)
def test_all_shows_no_korean_live_stream_titles(show_id: str) -> None:
    episodes = _load_episodes(show_id)
    violations: list[str] = []
    for ep in episodes:
        for part in ep.youtube.parts:
            if KOREAN_LIVE_RE.search(part.title):
                violations.append(f"{ep.episode_id}: {part.video_id} ({part.title})")
    assert not violations, f"Korean live stream pattern matched in {show_id}: {violations}"
