from __future__ import annotations

import json
import re
from collections import Counter
from pathlib import Path

import pytest

from pipeline.models import (
    PLAYABLE_STATUSES,
    SHOW_IDS,
    AvailabilityStatus,
    CrossFormatId,
    Episode,
    HubIndex,
    RelationshipCatalog,
    ShowMeta,
)

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
DATA_DIR = ROOT_DIR / "data"
SHOWS_DIR = DATA_DIR / "shows"

CANONICAL_ACCENT_COLORS = {
    "mudo": "#E50914",
    "1n2d": "#38BDF8",
    "running_man": "#A855F7",
    "great_escape": "#F5C518",
    "the_genius": "#10B981",
    "crime_scene": "#818CF8",
    "njttw": "#FB923C",
    "kangs_kitchen": "#84CC16",
    "earth_arcade": "#EC4899",
    "game_caterers": "#2DD4BF",
    "you_quiz": "#60A5FA",
    "knowing_bros": "#F43F5E",
}

GAME_QUIZ_MIN_EPISODES = {
    "mudo": 35,
    "1n2d": 100,
    "running_man": 25,
    "great_escape": 3,
    "the_genius": 40,
    "crime_scene": 25,
    "njttw": 20,
    "kangs_kitchen": 8,
    "earth_arcade": 15,
    "game_caterers": 35,
    "you_quiz": 40,
    "knowing_bros": 40,
}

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


@pytest.mark.parametrize("show_id", SHOW_IDS)
def test_all_shows_have_genuine_game_quiz_ontology_and_dna(show_id: str) -> None:
    episodes = _load_episodes(show_id)
    game_quiz_count = sum(
        1 for ep in episodes if CrossFormatId.GAME_QUIZ in ep.cross_formats
    )
    min_required = GAME_QUIZ_MIN_EPISODES[show_id]
    assert game_quiz_count >= min_required, (
        f"{show_id} has only {game_quiz_count} game_quiz episodes (expected >= {min_required})"
    )

    hub = HubIndex.model_validate(
        json.loads((DATA_DIR / "hub_index.json").read_text(encoding="utf-8"))
    )
    profile = next(
        (p for p in hub.atlas_overview.show_dna_profiles if p.show_id == show_id),
        None,
    )
    assert profile is not None, f"Missing DNA profile for {show_id}"
    game_axis = next((a for a in profile.axes if a["axis_id"] == CrossFormatId.GAME_QUIZ.value), None)
    assert game_axis is not None, f"Missing game_quiz axis in DNA profile for {show_id}"
    assert game_axis["count"] >= min_required and game_axis["score"] > 0, (
        f"{show_id} DNA game_quiz axis invalid: count={game_axis['count']}, score={game_axis['score']}"
    )


@pytest.mark.parametrize(
    "show_id",
    (
        "njttw",
        "great_escape",
        "earth_arcade",
        "running_man",
        "the_genius",
        "crime_scene",
        "kangs_kitchen",
        "game_caterers",
        "you_quiz",
        "knowing_bros",
    ),
)
def test_new_shows_do_not_collapse_to_uniform_cross_formats_or_themes(show_id: str) -> None:
    episodes = _load_episodes(show_id)
    distinct_cross = {tuple(ep.cross_formats) for ep in episodes}
    distinct_themes = {tuple(ep.ontology.themes) for ep in episodes}
    assert len(distinct_cross) > 1, (
        f"{show_id} collapsed 100% of episodes onto identical cross_formats: {distinct_cross}"
    )
    assert len(distinct_themes) > 1, (
        f"{show_id} collapsed 100% of episodes onto identical ontology.themes: {distinct_themes}"
    )
    if show_id in ("the_genius", "crime_scene", "kangs_kitchen", "game_caterers", "you_quiz", "knowing_bros"):
        distinct_formats = {tuple(ep.ontology.format) for ep in episodes}
        distinct_moods = {tuple(ep.ontology.mood) for ep in episodes}
        assert len(distinct_themes) >= 3, f"{show_id} ontology.themes diversity {len(distinct_themes)} < 3"
        assert len(distinct_formats) >= 2, f"{show_id} ontology.format diversity {len(distinct_formats)} < 2"
        assert len(distinct_moods) >= 2, f"{show_id} ontology.mood diversity {len(distinct_moods)} < 2"


def test_hub_themed_rails_and_canonical_accent_palette() -> None:
    hub = HubIndex.model_validate(
        json.loads((DATA_DIR / "hub_index.json").read_text(encoding="utf-8"))
    )
    assert len(hub.themed_rails) >= 16, (
        f"Expected >= 16 themed_rails in hub_index.json, got {len(hub.themed_rails)}"
    )
    underfilled = [
        f"{rail.rail_id} ({len(rail.items)})"
        for rail in hub.themed_rails
        if len(rail.items) < 6
    ]
    assert not underfilled, f"Themed rails with < 6 items: {underfilled}"

    shows = [
        ShowMeta.model_validate(x)
        for x in json.loads((DATA_DIR / "shows.json").read_text(encoding="utf-8"))
    ]
    actual_colors = {s.show_id: s.accent_color.upper() for s in shows}
    expected_colors = {k: v.upper() for k, v in CANONICAL_ACCENT_COLORS.items()}
    assert actual_colors == expected_colors, (
        f"Canonical accent_color mismatch: actual={actual_colors}, expected={expected_colors}"
    )


@pytest.mark.parametrize("show_id", ("njttw", "earth_arcade", "running_man"))
def test_no_video_id_shared_across_more_than_two_episodes(show_id: str) -> None:
    episodes = _load_episodes(show_id)
    ep_sets_by_vid: dict[str, set[str]] = {}
    vid_titles: dict[str, str] = {}
    for ep in episodes:
        for part in ep.youtube.parts:
            ep_sets_by_vid.setdefault(part.video_id, set()).add(ep.episode_id)
            vid_titles[part.video_id] = part.title

    overused = {
        f"{vid} (x{len(eids)}: {vid_titles[vid]} -> {sorted(eids)})"
        for vid, eids in ep_sets_by_vid.items()
        if len(eids) > 2
    }
    assert not overused, f"{show_id} video_ids shared across >2 episodes: {sorted(overused)}"


def test_great_escape_video_sharing_within_own_arc_and_coverage() -> None:
    episodes = _load_episodes("great_escape")
    eps_by_vid: dict[str, list[Episode]] = {}
    for ep in episodes:
        for part in ep.youtube.parts:
            eps_by_vid.setdefault(part.video_id, []).append(ep)

    violations: list[str] = []
    for vid, eps in eps_by_vid.items():
        if len(eps) > 3:
            violations.append(f"{vid} shared across {len(eps)} eps: {[e.episode_id for e in eps]}")
        distinct_arcs = {e.special_id for e in eps}
        if len(distinct_arcs) > 1:
            violations.append(
                f"{vid} crossed multiple arcs {sorted(distinct_arcs)}: {[e.episode_id for e in eps]}"
            )
    assert not violations, f"great_escape video sharing violations: {violations}"

    playable = sum(
        1 for ep in episodes if ep.youtube.availability_status.value in PLAYABLE_STATUSES
    )
    assert playable >= 50, f"great_escape playable coverage {playable}/{len(episodes)} < 50/52"


def test_running_man_specific_alignment_regressions_and_coverage() -> None:
    episodes = _load_episodes("running_man")
    ep_map = {ep.episode_id: ep for ep in episodes}

    ep1 = ep_map["rm-s01-e001"]
    assert ep1.youtube.availability_status.value in PLAYABLE_STATUSES, (
        "rm-s01-e001 must be playable"
    )
    assert all(p.video_id != "mBIfiPblN14" for p in ep1.youtube.parts), (
        "rm-s01-e001 (EP.1) must not match EP.86 video mBIfiPblN14"
    )

    ep41 = ep_map["rm-s01-e041"]
    assert all(p.video_id != "aCSj67WV0Xg" for p in ep41.youtube.parts), (
        "rm-s01-e041 (송중기) must not match generic 방울 레이스 compilation aCSj67WV0Xg"
    )

    ep61 = ep_map["rm-s01-e061"]
    assert all(p.video_id != "bw5Dy_0EmuE" for p in ep61.youtube.parts), (
        "rm-s01-e061 (베이징) must not match 해피광수데이 bw5Dy_0EmuE"
    )

    ep121 = ep_map["rm-s01-e121"]
    assert ep121.youtube.availability_status != AvailabilityStatus.UNAVAILABLE_ON_YOUTUBE, (
        "rm-s01-e121 must be playable"
    )
    assert ep121.youtube.availability_status.value in PLAYABLE_STATUSES

    playable = sum(
        1 for ep in episodes if ep.youtube.availability_status.value in PLAYABLE_STATUSES
    )
    rate = playable / len(episodes)
    assert rate >= 0.85, f"Running Man playable rate {playable}/{len(episodes)} ({rate:.1%}) < 85%"


def test_earth_arcade_semantic_alignment_and_no_highlight_reuse() -> None:
    episodes = _load_episodes("earth_arcade")
    ep_map = {ep.episode_id: ep for ep in episodes}

    ep_s02_e05 = ep_map["ea-s02-e05"]
    assert all(p.video_id != "Z4iI5RJvXFI" for p in ep_s02_e05.youtube.parts), (
        "ea-s02-e05 (토롱이 SNS 라이브) must not match Z4iI5RJvXFI"
    )

    highlight_eps_by_vid: dict[str, list[str]] = {}
    for ep in episodes:
        if ep.season_number in (1, 2, 3) and not ep.episode_id.startswith("ea-sp-"):
            for part in ep.youtube.parts:
                if part.duration_sec < 2400:
                    highlight_eps_by_vid.setdefault(part.video_id, []).append(ep.episode_id)

    reused = {
        vid: eids for vid, eids in highlight_eps_by_vid.items() if len(eids) > 1
    }
    assert not reused, f"earth_arcade S1-S3 <2400s highlight video reused across episodes: {reused}"

    for n in range(1, 6):
        sp_ep = ep_map[f"ea-sp-e{n:02d}"]
        assert sp_ep.youtube.availability_status == AvailabilityStatus.FULL_AVAILABLE


def test_njttw_playable_coverage_floor() -> None:
    episodes = _load_episodes("njttw")
    playable = sum(
        1 for ep in episodes if ep.youtube.availability_status.value in PLAYABLE_STATUSES
    )
    assert playable >= 50, (
        f"njttw playable coverage {playable}/{len(episodes)} ({playable / len(episodes):.1%}) < 50/68"
    )


def test_hub_themed_rails_items_match_declared_cross_format_filter() -> None:
    hub = HubIndex.model_validate(
        json.loads((DATA_DIR / "hub_index.json").read_text(encoding="utf-8"))
    )
    mismatches: list[str] = []
    for rail in hub.themed_rails:
        if rail.cross_format_filter is None:
            continue
        for item in rail.items:
            if rail.cross_format_filter not in item.cross_formats:
                mismatches.append(
                    f"{rail.rail_id} ({rail.cross_format_filter.value}): "
                    f"{item.show_id}/{item.id} has { [cf.value for cf in item.cross_formats] }"
                )
    assert not mismatches, (
        f"HubThemedRail items missing declared cross_format_filter: {mismatches}"
    )


def test_running_man_post_departure_and_semantic_mismatch_regressions() -> None:
    episodes = _load_episodes("running_man")
    ep_map = {ep.episode_id: ep for ep in episodes}

    forbidden_matches: list[tuple[str, str, str | None]] = [
        ("rm-s01-e327", "e9KtvYYxyBA", r"개리"),
        ("rm-s01-e625", "W0hg6cscMKA", r"광수"),
        ("rm-s01-e030", "SJWp5tmEow0", r"마카오"),
        ("rm-s01-e027", "ZT3r2v5DqQw", r"영국"),
        ("rm-s01-e267", "G7pCe0_d5Ac", r"설인아"),
        ("rm-s01-e079", "JeYoQ83Vda4", r"납량특집|먹방"),
        ("rm-s01-e188", "9rnRKI3uAOE", r"납량특집|먹방"),
        ("rm-s01-e189", "ljPMXWCURro", r"납량특집|먹방"),
        ("rm-s01-e191", "uf_qt1S3J-k", r"납량특집|먹방"),
        ("rm-s01-e130", "O6RGG5Oy1jE", r"하하네\s*집"),
        ("rm-s01-e155", "mJRWbNhoWLM", r"신년\s*운세"),
        ("rm-s01-e195", "n39HwYP_xlM", r"박진영"),
        ("rm-s01-e244", "6VHGCyeV8hA", r"박희순|공유"),
        ("rm-s01-e785", "bJeAthD5PMQ", None),
    ]
    comp_videos = {"JeYoQ83Vda4", "9rnRKI3uAOE", "ljPMXWCURro", "uf_qt1S3J-k"}

    violations: list[str] = []
    for eid, bad_vid, bad_pattern in forbidden_matches:
        ep = ep_map.get(eid)
        if ep is None:
            continue
        for part in ep.youtube.parts:
            if part.video_id == bad_vid or (eid in {"rm-s01-e079", "rm-s01-e188", "rm-s01-e189", "rm-s01-e191"} and part.video_id in comp_videos):
                violations.append(f"{eid} matched forbidden video {part.video_id} ({part.title})")
            elif bad_pattern and re.search(bad_pattern, part.title, re.IGNORECASE):
                violations.append(f"{eid} matched forbidden pattern /{bad_pattern}/: {part.video_id} ({part.title})")

    assert not violations, f"Running Man semantic/post-departure regressions: {violations}"


@pytest.mark.parametrize(
    "show_id",
    (
        "the_genius",
        "kangs_kitchen",
        "game_caterers",
        "you_quiz",
        "knowing_bros",
    ),
)
def test_six_new_shows_zero_gt3_shared(show_id: str) -> None:
    episodes = _load_episodes(show_id)
    ep_sets_by_vid: dict[str, set[str]] = {}
    for ep in episodes:
        for part in ep.youtube.parts:
            ep_sets_by_vid.setdefault(part.video_id, set()).add(ep.episode_id)
    gt3 = {vid: sorted(eids) for vid, eids in ep_sets_by_vid.items() if len(eids) > 3}
    assert not gt3, f"{show_id} has gt3_shared video_ids: {gt3}"


def test_crime_scene_no_wrong_case_and_transparent_compilation_guard() -> None:
    episodes = _load_episodes("crime_scene")
    ep_sets_by_vid: dict[str, list[Episode]] = {}
    for ep in episodes:
        for part in ep.youtube.parts:
            ep_sets_by_vid.setdefault(part.video_id, []).append(ep)

    for vid, eps in ep_sets_by_vid.items():
        if len(eps) > 3:
            for ep in eps:
                assert ep.youtube.availability_status == AvailabilityStatus.OFFICIAL_COMPILATION
                assert ep.youtube.compilation_scope_ko, (
                    f"{ep.episode_id} shared >3 episodes on {vid} without compilation_scope_ko"
                )
        # No cross-case contamination: 1:1 videos can never cross different specials unless two-part same case
        distinct_specials = {e.special_id for e in eps}
        if len(eps) <= 3:
            assert len(distinct_specials) == 1, (
                f"crime_scene {vid} crossed cases {distinct_specials}"
            )


def test_new_shows_anti_contamination_and_7axis_non_zero() -> None:
    # Anti-contamination rules
    tg_eps = _load_episodes("the_genius")
    for ep in tg_eps:
        for p in ep.youtube.parts:
            assert not re.search(r"내친나똑|문제적\s*남자|유퀴즈|대탈출|방시팝", p.title, re.I), (
                f"the_genius contamination {ep.episode_id}: {p.title}"
            )

    kk_eps = _load_episodes("kangs_kitchen")
    for ep in kk_eps:
        for p in ep.youtube.parts:
            assert not re.search(r"이식당|Lee'?s\s*Kitchen|아이스랜드|아이슬란드\s*간\s*세끼", p.title, re.I), (
                f"kangs_kitchen contamination {ep.episode_id}: {p.title}"
            )

    yq_eps = _load_episodes("you_quiz")
    for ep in yq_eps:
        for p in ep.youtube.parts:
            assert not re.search(r"놀라운\s*토요일|놀라운토요일|amazingsaturday", p.title, re.I), (
                f"you_quiz contamination {ep.episode_id}: {p.title}"
            )

    kb_eps = _load_episodes("knowing_bros")
    for ep in kb_eps:
        for p in ep.youtube.parts:
            assert not re.search(r"냉장고를\s*부탁해|Please\s*Take\s*Care\s*of\s*My\s*Refrigerator", p.title, re.I), (
                f"knowing_bros contamination {ep.episode_id}: {p.title}"
            )

    # 7-axis non-zero expectations per SPEC §3.4
    expected_axes: dict[str, set[CrossFormatId]] = {
        "the_genius": {CrossFormatId.CHASE_MYSTERY, CrossFormatId.GAME_QUIZ, CrossFormatId.LONG_CHALLENGE},
        "crime_scene": {CrossFormatId.CHASE_MYSTERY, CrossFormatId.SKIT_OFFICE, CrossFormatId.GAME_QUIZ},
        "kangs_kitchen": {CrossFormatId.TRAVEL_SURVIVAL, CrossFormatId.LONG_CHALLENGE, CrossFormatId.SKIT_OFFICE, CrossFormatId.GAME_QUIZ},
        "game_caterers": {CrossFormatId.GAME_QUIZ, CrossFormatId.TALK_SPECIAL, CrossFormatId.MUSIC_FESTIVAL},
        "you_quiz": {CrossFormatId.TALK_SPECIAL, CrossFormatId.GAME_QUIZ, CrossFormatId.MUSIC_FESTIVAL},
        "knowing_bros": {CrossFormatId.SKIT_OFFICE, CrossFormatId.GAME_QUIZ, CrossFormatId.TALK_SPECIAL, CrossFormatId.MUSIC_FESTIVAL},
    }
    for sid, required_cfs in expected_axes.items():
        eps = _load_episodes(sid)
        present = {cf for ep in eps for cf in ep.cross_formats}
        missing = required_cfs - present
        assert not missing, f"{sid} missing expected cross_formats: {sorted(c.value for c in missing)}"


def test_gate2_data_accuracy_and_relationship_people_grounding() -> None:
    kb_eps = {ep.episode_id: ep for ep in _load_episodes("knowing_bros")}
    assert "kb-s01-e001" not in kb_eps, "Disguised 2017/500th compilation kb-s01-e001 must not exist"
    assert "kb-s01-e100" in kb_eps and kb_eps["kb-s01-e100"].air_date == "2017-11-04"

    yq_eps = {ep.episode_id: ep for ep in _load_episodes("you_quiz")}
    ep356 = yq_eps["yq-s01-e356"]
    assert {"이연복", "전주연"} <= set(ep356.guests)
    assert "진선규" not in ep356.guests and "박보경" not in ep356.guests

    gc_eps = _load_episodes("game_caterers")
    gc_people = {p for ep in gc_eps for p in (ep.cast_members + ep.guests)}
    assert "안유진" in gc_people, "game_caterers starship episodes must include 안유진 in guests"

    kb_people = {p for ep in kb_eps.values() for p in (ep.cast_members + ep.guests)}
    rel_cat = RelationshipCatalog.model_validate(
        json.loads((DATA_DIR / "relationships.json").read_text(encoding="utf-8"))
    )
    rel_by_id = {r.id: r for r in rel_cat.relationships}
    rel_kb_ea = rel_by_id["rel-knowing_bros-earth_arcade-format_dna"]
    assert "미미" not in rel_kb_ea.shared_people
    assert all(p in kb_people for p in rel_kb_ea.shared_people)
