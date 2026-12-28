from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import sys
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

_REPO_ROOT = str(Path(__file__).resolve().parent.parent)
if _REPO_ROOT not in sys.path:
    sys.path.insert(0, _REPO_ROOT)

from pipeline.import_existing import import_all_existing
from pipeline.models import (
    BANNED_BULK_PLAYLIST_IDS,
    CANONICAL_SLOT_TIERS,
    CROSS_FORMAT_DEFINITIONS,
    OFFICIAL_CHANNEL_IDS_BY_SHOW,
    PLAYABLE_STATUSES,
    SHOW_IDS,
    AvailabilityStatus,
    CanonicalTier,
    CoverageReport,
    CrossFormatId,
    Episode,
    Era,
    HubAtlasOverview,
    HubIndex,
    HubRandomCard,
    HubSummaryUnit,
    HubThemedRail,
    PlaylistEntry,
    RelationshipCatalog,
    SearchIndexEntry,
    ShowDnaProfile,
    ShowId,
    ShowMeta,
    Special,
    ThumbnailProbeStats,
    UnifiedCoverageReport,
    YearShowCell,
)
from pipeline.relationships import build_relationship_catalog
from pipeline.shows.crime_scene import build_crime_scene
from pipeline.shows.earth_arcade import build_earth_arcade
from pipeline.shows.game_caterers import build_game_caterers
from pipeline.shows.great_escape import build_great_escape
from pipeline.shows.kangs_kitchen import build_kangs_kitchen
from pipeline.shows.knowing_bros import build_knowing_bros
from pipeline.shows.njttw import build_njttw
from pipeline.shows.running_man import build_running_man
from pipeline.shows.the_genius import build_the_genius
from pipeline.shows.you_quiz import build_you_quiz

ROOT_DIR = Path(__file__).resolve().parent.parent
DEFAULT_DATA_DIR = ROOT_DIR / "data"
DEFAULT_WEB_PUBLIC_DATA_DIR = ROOT_DIR / "web" / "public" / "data"

MAX_TIER1_BYTES = 450_000  # 450 KB hard limit across shows.json + hub_index.json + relationships.json
TARGET_TIER1_BYTES = 440_000  # soft target

SHOW_FILENAMES = (
    "episodes.json",
    "specials.json",
    "eras.json",
    "playlists.json",
    "coverage_report.json",
)


def _write_json_atomic(path: Path, payload: Any, *, compact: bool = False) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".json.tmp")
    if compact:
        text = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    else:
        text = json.dumps(payload, ensure_ascii=False, indent=2)
    tmp.write_text(text, encoding="utf-8")
    os.replace(tmp, path)


def _sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def _truncate_summary(text: str, max_len: int = 100) -> str:
    cleaned = " ".join(text.split()).strip()
    if len(cleaned) <= max_len:
        return cleaned
    return cleaned[: max_len - 1].rstrip() + "…"


def _is_playable_ep(ep: Episode) -> bool:
    return ep.youtube.availability_status.value in PLAYABLE_STATUSES


def _unit_from_special(sp: Special, ep_map: dict[str, Episode], *, summary_max_len: int = 100) -> HubSummaryUnit:
    entry_ep = ep_map.get(sp.entry_episode_id or sp.episode_ids[0])
    video_ids: list[str] = []
    seen_vids: set[str] = set()
    for eid in sp.episode_ids:
        ep = ep_map.get(eid)
        if ep:
            for p in ep.youtube.parts:
                if p.video_id not in seen_vids:
                    seen_vids.add(p.video_id)
                    video_ids.append(p.video_id)
                    if len(video_ids) >= 12:
                        break
        if len(video_ids) >= 12:
            break

    cast: list[str] = list(entry_ep.cast_members) if entry_ep else []
    s_yr = sp.start_date[:4]
    e_yr = sp.end_date[:4]
    year_label = s_yr if s_yr == e_yr else f"{s_yr}–{e_yr}"

    canon_tier = (
        entry_ep.youtube.canonical_tier
        if entry_ep and entry_ep.youtube.canonical_tier != CanonicalTier.UNAVAILABLE
        else CanonicalTier.OFFICIAL_EPISODE_HIGHLIGHT
        if sp.availability_status == AvailabilityStatus.OFFICIAL_HIGHLIGHT
        else CanonicalTier.OFFICIAL_EPISODE_COMPILATION
        if sp.availability_status == AvailabilityStatus.OFFICIAL_COMPILATION
        else CanonicalTier.ORIGINAL_SINGLE_FULL
        if sp.availability_status == AvailabilityStatus.FULL_AVAILABLE
        else CanonicalTier.ORIGINAL_SEGMENTED_PLAYLIST
        if sp.availability_status == AvailabilityStatus.SEGMENTED_ONLY
        else CanonicalTier.UNAVAILABLE
    )

    thumb = sp.thumbnail_url or (entry_ep.thumbnail_url if entry_ep else None)
    hq_thumb = (
        (sp.preview_hq_thumbnails[0] if sp.preview_hq_thumbnails else None)
        or (entry_ep.hq_thumbnail_url if entry_ep else None)
        or thumb
    )

    return HubSummaryUnit(
        id=sp.special_id,
        kind="special",
        show_id=sp.show_id,
        title_ko=sp.title_ko,
        summary_ko=_truncate_summary(sp.summary_ko, summary_max_len),
        year_label=year_label,
        air_date=sp.start_date,
        availability_status=sp.availability_status,
        canonical_tier=canon_tier,
        cross_formats=sp.cross_formats,
        primary_format=sp.ontology.format[0],
        era_id=sp.era_id,
        cast_members=cast,
        entry_episode_id=sp.entry_episode_id or sp.episode_ids[0],
        episode_count=sp.episode_count,
        total_duration_sec=sp.total_duration_sec,
        thumbnail_url=thumb,
        hq_thumbnail_url=hq_thumb,
        special_id=sp.special_id,
        playlist_id=sp.playlist_id,
        video_ids=video_ids,
    )


def _unit_from_episode(ep: Episode, *, summary_max_len: int = 100) -> HubSummaryUnit:
    vids = [p.video_id for p in ep.youtube.parts]
    dur = sum(p.duration_sec for p in ep.youtube.parts) or (ep.runtime_min_est * 60)
    return HubSummaryUnit(
        id=ep.episode_id,
        kind="episode",
        show_id=ep.show_id,
        title_ko=ep.title_ko,
        summary_ko=_truncate_summary(ep.synopsis_ko, summary_max_len),
        year_label=ep.air_date[:4],
        air_date=ep.air_date,
        availability_status=ep.youtube.availability_status,
        canonical_tier=ep.youtube.canonical_tier,
        cross_formats=ep.cross_formats,
        primary_format=ep.ontology.format[0],
        era_id=ep.era_id,
        cast_members=list(ep.cast_members),
        entry_episode_id=ep.episode_id,
        episode_count=1,
        total_duration_sec=dur,
        thumbnail_url=ep.thumbnail_url,
        hq_thumbnail_url=ep.hq_thumbnail_url,
        special_id=ep.special_id,
        playlist_id=ep.youtube.episode_playlist_id,
        video_ids=vids[:8],
    )


def _random_card_from_episode(ep: Episode) -> HubRandomCard:
    watch_vid = ep.youtube.parts[0].video_id if ep.youtube.parts else None
    return HubRandomCard(
        id=ep.episode_id,
        kind="episode",
        show_id=ep.show_id,
        title_ko=ep.title_ko,
        year_label=ep.air_date[:4],
        air_date=ep.air_date,
        availability_status=ep.youtube.availability_status,
        cross_formats=ep.cross_formats,
        primary_format=ep.ontology.format[0],
        era_id=ep.era_id,
        entry_episode_id=ep.episode_id,
        special_id=ep.special_id,
        thumbnail_url=ep.thumbnail_url,
        watch_video_id=watch_vid,
    )


def _random_card_from_special(sp: Special, ep_map: dict[str, Episode]) -> HubRandomCard:
    entry_ep = ep_map.get(sp.entry_episode_id or sp.episode_ids[0])
    watch_vid = entry_ep.youtube.parts[0].video_id if (entry_ep and entry_ep.youtube.parts) else None
    s_yr = sp.start_date[:4]
    e_yr = sp.end_date[:4]
    return HubRandomCard(
        id=sp.special_id,
        kind="special",
        show_id=sp.show_id,
        title_ko=sp.title_ko,
        year_label=s_yr if s_yr == e_yr else f"{s_yr}–{e_yr}",
        air_date=sp.start_date,
        availability_status=sp.availability_status,
        cross_formats=sp.cross_formats,
        primary_format=sp.ontology.format[0],
        era_id=sp.era_id,
        entry_episode_id=sp.entry_episode_id or sp.episode_ids[0],
        special_id=sp.special_id,
        thumbnail_url=sp.thumbnail_url or (entry_ep.thumbnail_url if entry_ep else None),
        watch_video_id=watch_vid,
    )


def _pick_spaced_units(
    bundles: dict[ShowId, dict[str, Any]],
    *,
    filter_fn: Any,
    max_items: int,
    prefer_specials: bool = True,
    summary_max_len: int = 100,
    priority_shows: tuple[ShowId, ...] | list[ShowId] | None = None,
) -> list[HubSummaryUnit]:
    show_order: list[ShowId] = list(priority_shows or ()) + [
        sid for sid in SHOW_IDS if sid not in (priority_shows or ())
    ]
    per_show: dict[ShowId, list[HubSummaryUnit]] = {sid: [] for sid in show_order}
    for sid in show_order:
        b = bundles[sid]
        ep_map = {ep.episode_id: ep for ep in b["episodes"]}
        if prefer_specials:
            for sp in b["specials"]:
                if sp.availability_status.value not in PLAYABLE_STATUSES or not sp.thumbnail_url:
                    continue
                unit = _unit_from_special(sp, ep_map, summary_max_len=summary_max_len)
                if filter_fn(unit):
                    per_show[sid].append(unit)
        matching_eps: list[HubSummaryUnit] = []
        for ep in b["episodes"]:
            if not _is_playable_ep(ep) or not ep.thumbnail_url:
                continue
            unit = _unit_from_episode(ep, summary_max_len=summary_max_len)
            if filter_fn(unit):
                matching_eps.append(unit)
        if not prefer_specials and len(matching_eps) > max_items:
            step = max(1, len(matching_eps) // max_items)
            matching_eps = matching_eps[::step]
        for unit in matching_eps:
            if len(per_show[sid]) >= max_items:
                break
            per_show[sid].append(unit)

    out: list[HubSummaryUnit] = []
    seen_ids: set[str] = set()
    idx = 0
    while len(out) < max_items:
        added_any = False
        for sid in show_order:
            lst = per_show[sid]
            if idx < len(lst):
                u = lst[idx]
                if u.id not in seen_ids:
                    seen_ids.add(u.id)
                    out.append(u)
                    added_any = True
                    if len(out) >= max_items:
                        break
        if not added_any:
            break
        idx += 1
    return out


def _build_atlas_overview(bundles: dict[ShowId, dict[str, Any]]) -> HubAtlasOverview:
    # 1. Year × Show Matrix (2005-2026)
    year_show_matrix: list[YearShowCell] = []
    for year in range(2005, 2027):
        y_str = str(year)
        for sid in SHOW_IDS:
            eps = [ep for ep in bundles[sid]["episodes"] if ep.air_date.startswith(y_str)]
            if not eps:
                continue
            fmt_counts: dict[CrossFormatId, int] = {}
            playable = 0
            for ep in eps:
                if _is_playable_ep(ep):
                    playable += 1
                for cf in ep.cross_formats:
                    fmt_counts[cf] = fmt_counts.get(cf, 0) + 1
            year_show_matrix.append(
                YearShowCell(
                    year=year,
                    show_id=sid,
                    episode_count=len(eps),
                    playable_count=playable,
                    format_counts=fmt_counts,
                )
            )

    # 2. Show DNA Profiles across 7 CrossFormats
    show_dna_profiles: list[ShowDnaProfile] = []
    for sid in SHOW_IDS:
        eps: list[Episode] = bundles[sid]["episodes"]
        counts = Counter()
        for ep in eps:
            for cf in ep.cross_formats:
                counts[cf] += 1
        max_cnt = max(counts.values()) if counts else 1
        axes = []
        for cf_meta in CROSS_FORMAT_DEFINITIONS:
            raw_cnt = counts.get(cf_meta.id, 0)
            score = round((raw_cnt / max_cnt) * 100) if max_cnt > 0 else 0
            axes.append(
                {
                    "axis_id": cf_meta.id.value,
                    "label_ko": cf_meta.short_ko,
                    "score": score,
                    "count": raw_cnt,
                }
            )
        rep_ep = next(
            (ep for ep in eps if ep.youtube.availability_status == AvailabilityStatus.FULL_AVAILABLE and ep.thumbnail_url),
            next((ep for ep in eps if _is_playable_ep(ep) and ep.thumbnail_url), eps[0]),
        )
        show_dna_profiles.append(
            ShowDnaProfile(
                show_id=sid,
                axes=axes,
                representative_episode_id=rep_ep.episode_id,
                availability_status=rep_ep.youtube.availability_status,
            )
        )

    # 3. 12-frame Contact Sheet (1 verified playable high-res still per show across all 12 shows)
    contact_sheet: list[HubSummaryUnit] = []
    for sid in SHOW_IDS:
        eps = bundles[sid]["episodes"]
        picked = [
            ep
            for ep in eps
            if _is_playable_ep(ep) and ep.thumbnail_url and "maxresdefault" in ep.thumbnail_url
        ]
        if not picked:
            picked = [ep for ep in eps if _is_playable_ep(ep) and ep.thumbnail_url]
        if picked:
            chosen = picked[min(len(picked) - 1, len(picked) // 4)]
            contact_sheet.append(_unit_from_episode(chosen))

    return HubAtlasOverview(
        year_show_matrix=year_show_matrix,
        show_dna_profiles=show_dna_profiles,
        contact_sheet=contact_sheet,
    )


def _build_hub_index(
    bundles: dict[ShowId, dict[str, Any]],
    *,
    random_per_show_cap: int = 40,
    rail_item_cap: int = 12,
    summary_max_len: int = 100,
) -> HubIndex:
    # Hero candidates: iconic playable specials/episodes across all 12 shows
    hero_specs: list[tuple[ShowId, str]] = [
        ("mudo", "sp-totoga-1"),
        ("great_escape", "ge-sp-s01-02-hospital"),
        ("the_genius", "tg-sp-s03-04"),
        ("crime_scene", "cs-sp-s02-09"),
        ("earth_arcade", "ea-sp-ttbb-gapyeong"),
        ("njttw", "nj-sp-s04-vietnam"),
        ("kangs_kitchen", "kk-sp-s02"),
        ("game_caterers", "gc-sp-07-bts"),
        ("running_man", "rm-sp-074-superpower"),
        ("1n2d", "sp-001-yeongdong"),
        ("you_quiz", "yq-sp-02-kpop-legends"),
        ("knowing_bros", "kb-sp-04-kpop-kings"),
    ]
    hero_candidates: list[HubSummaryUnit] = []
    seen_hero: set[str] = set()
    for sid, sp_id in hero_specs:
        b = bundles[sid]
        ep_map = {ep.episode_id: ep for ep in b["episodes"]}
        sp = next((s for s in b["specials"] if s.special_id == sp_id), None)
        if sp and sp.availability_status.value in PLAYABLE_STATUSES and sp.thumbnail_url:
            if sp.special_id not in seen_hero:
                seen_hero.add(sp.special_id)
                hero_candidates.append(_unit_from_special(sp, ep_map, summary_max_len=summary_max_len))
        else:
            for s in b["specials"]:
                if s.availability_status.value in PLAYABLE_STATUSES and s.thumbnail_url and s.special_id not in seen_hero:
                    seen_hero.add(s.special_id)
                    hero_candidates.append(_unit_from_special(s, ep_map, summary_max_len=summary_max_len))
                    break

    # Top 10 candidate pool: 4-5 iconic playable units per show (up to 60 total across all 12 shows)
    top10_preferred: dict[ShowId, list[str]] = {
        "mudo": ["sp-westcoast-festival-2011", "sp-money-bag", "sp-totoga-1", "sp-infinite-company-2013"],
        "1n2d": ["sp-022-baekdusan", "sp-001-yeongdong", "sp-041-viewer-tour-1", "sp-056-yeosu"],
        "running_man": ["rm-sp-074-superpower", "rm-sp-038-yooims-1", "rm-sp-271-100vs100", "rm-sp-052-hunter-1"],
        "great_escape": ["ge-sp-s01-02-hospital", "ge-sp-s03-01-timemachine", "ge-sp-s02-03-mugan", "ge-sp-s03-06-kyungsung1"],
        "the_genius": ["tg-sp-s01-03", "tg-sp-s03-02", "tg-sp-s03-04", "tg-sp-s04-04"],
        "crime_scene": ["cs-sp-s02-09", "cs-sp-s02-10", "cs-sp-s03-06", "cs-sp-s03-08"],
        "njttw": ["nj-sp-s06-hokkaido", "nj-sp-s04-vietnam", "nj-sp-s08-folktale", "nj-sp-s07-homecoming"],
        "kangs_kitchen": ["kk-sp-s01", "kk-sp-s02", "kk-sp-s03"],
        "earth_arcade": ["ea-sp-ttbb-gapyeong", "ea-sp-s01-bangkok", "ea-sp-s02-finland", "ea-sp-s03-abudhabi"],
        "game_caterers": ["gc-sp-07-bts", "gc-sp-15-hybe", "gc-sp-23-jyp", "gc-sp-24-starship25"],
        "you_quiz": ["yq-sp-02-kpop-legends", "yq-sp-06-sports-heroes", "yq-sp-03-actors-gold", "yq-sp-10-hollywood"],
        "knowing_bros": ["kb-sp-04-kpop-kings", "kb-sp-02-girlgroup-legend", "kb-sp-05-solo-icons", "kb-sp-03-variety-brawls"],
    }
    top10_units: list[HubSummaryUnit] = []
    seen_top10: set[str] = set()
    for sid in SHOW_IDS:
        b = bundles[sid]
        ep_map = {ep.episode_id: ep for ep in b["episodes"]}
        sp_map = {s.special_id: s for s in b["specials"]}
        added_for_show = 0
        for sp_id in top10_preferred.get(sid, []):
            sp = sp_map.get(sp_id)
            if sp and sp.availability_status.value in PLAYABLE_STATUSES and sp.thumbnail_url and sp.special_id not in seen_top10:
                seen_top10.add(sp.special_id)
                top10_units.append(_unit_from_special(sp, ep_map, summary_max_len=summary_max_len))
                added_for_show += 1
        # Ensure at least 4 units per show (from specials then top episodes) up to 60 total
        if added_for_show < 4:
            for sp in b["specials"]:
                if sp.availability_status.value in PLAYABLE_STATUSES and sp.thumbnail_url and sp.special_id not in seen_top10:
                    seen_top10.add(sp.special_id)
                    top10_units.append(_unit_from_special(sp, ep_map, summary_max_len=summary_max_len))
                    added_for_show += 1
                    if added_for_show >= 4:
                        break
        if added_for_show < 4:
            for ep in b["episodes"]:
                if _is_playable_ep(ep) and ep.thumbnail_url and ep.episode_id not in seen_top10:
                    seen_top10.add(ep.episode_id)
                    top10_units.append(_unit_from_episode(ep, summary_max_len=summary_max_len))
                    added_for_show += 1
                    if added_for_show >= 4:
                        break

    # Themed rails (5 cross-show/universe + 12 per-show)
    themed_rails: list[HubThemedRail] = [
        HubThemedRail(
            rail_id="rail-brain-mystery",
            title_ko="두뇌·추리 유니버스 — 더 지니어스·크라임씬·대탈출",
            subtitle_ko="데스매치 심리전부터 롤플레잉 살인 추리·초대형 밀실 탈출까지",
            cross_format_filter=CrossFormatId.CHASE_MYSTERY,
            items=_pick_spaced_units(
                bundles,
                filter_fn=lambda u: u.show_id in ("the_genius", "crime_scene", "great_escape")
                and CrossFormatId.CHASE_MYSTERY in u.cross_formats,
                max_items=rail_item_cap,
                summary_max_len=summary_max_len,
                priority_shows=("the_genius", "crime_scene", "great_escape"),
            ),
        ),
        HubThemedRail(
            rail_id="rail-chase-mystery",
            title_ko="전설의 추격전·스파이·방탈출",
            subtitle_ko="무한도전 돈 갖고 튀어라, 런닝맨 유임스본드, 대탈출 밀실",
            cross_format_filter=CrossFormatId.CHASE_MYSTERY,
            items=_pick_spaced_units(
                bundles,
                filter_fn=lambda u: CrossFormatId.CHASE_MYSTERY in u.cross_formats,
                max_items=rail_item_cap,
                summary_max_len=summary_max_len,
                priority_shows=("great_escape", "the_genius", "crime_scene", "running_man", "mudo"),
            ),
        ),
        HubThemedRail(
            rail_id="rail-na-universe",
            title_ko="나영석 유니버스 — 신서유기·강식당·지구오락실·출장 십오야",
            subtitle_ko="1박 2일 계보에서 드래곤볼·식당 외전·무삭제 출장까지",
            cross_format_filter=CrossFormatId.GAME_QUIZ,
            items=_pick_spaced_units(
                bundles,
                filter_fn=lambda u: u.show_id in ("1n2d", "njttw", "kangs_kitchen", "earth_arcade", "game_caterers")
                and CrossFormatId.GAME_QUIZ in u.cross_formats,
                max_items=rail_item_cap,
                summary_max_len=summary_max_len,
                priority_shows=("njttw", "kangs_kitchen", "earth_arcade", "game_caterers", "1n2d"),
            ),
        ),
        HubThemedRail(
            rail_id="rail-talk-classroom",
            title_ko="밥친구 토크 · 교실 스페셜",
            subtitle_ko="유 퀴즈 레전드 인터뷰부터 아는 형님 전학생 토크·콩트",
            cross_format_filter=CrossFormatId.TALK_SPECIAL,
            items=_pick_spaced_units(
                bundles,
                filter_fn=lambda u: CrossFormatId.TALK_SPECIAL in u.cross_formats,
                max_items=rail_item_cap,
                summary_max_len=summary_max_len,
                priority_shows=("you_quiz", "knowing_bros", "game_caterers", "mudo", "1n2d"),
            ),
        ),
        HubThemedRail(
            rail_id="rail-music-long",
            title_ko="가요제·아이돌 무대·장기 프로젝트",
            subtitle_ko="무도 가요제·출장 십오야 K-POP·아는 형님 아이돌·대형 원정",
            cross_format_filter=CrossFormatId.MUSIC_FESTIVAL,
            items=_pick_spaced_units(
                bundles,
                filter_fn=lambda u: CrossFormatId.MUSIC_FESTIVAL in u.cross_formats,
                max_items=rail_item_cap,
                summary_max_len=summary_max_len,
                priority_shows=("game_caterers", "knowing_bros", "you_quiz", "mudo", "earth_arcade", "1n2d"),
            ),
        ),
        HubThemedRail(
            rail_id="rail-meal-friend",
            title_ko="1클릭 밥친구 게임·퀴즈",
            subtitle_ko="인물퀴즈·고요 속의 외침·복불복·나를 맞혀봐 명장면",
            cross_format_filter=CrossFormatId.GAME_QUIZ,
            items=_pick_spaced_units(
                bundles,
                filter_fn=lambda u: CrossFormatId.GAME_QUIZ in u.cross_formats,
                max_items=rail_item_cap,
                prefer_specials=False,
                summary_max_len=summary_max_len,
                priority_shows=("game_caterers", "earth_arcade", "you_quiz", "knowing_bros", "njttw", "kangs_kitchen", "1n2d", "mudo"),
            ),
        ),
    ]

    show_rail_titles: dict[ShowId, tuple[str, str]] = {
        "mudo": ("무한도전 대표 아카이브", "MBC 616화 중 핵심 특집·가요제·무한상사 엄선"),
        "1n2d": ("1박 2일 시즌 1 레전드 여정", "KBS 팔도 유람과 복불복 야생 명작"),
        "running_man": ("런닝맨 7012 & 레전드 특집", "초능력전·유임스본드·해외 원정 큐레이션"),
        "great_escape": ("대탈출 시즌 1~4 전편 아크", "디글 100~150분 풀스토리 정주행"),
        "the_genius": ("더 지니어스 시즌 1~4 두뇌전", "콩픈패스·장오 연합·그랜드 파이널 명승부"),
        "crime_scene": ("크라임씬 시즌 1~3 추리 사건집", "JTBC 60분 사건 완결판 정주행"),
        "njttw": ("신서유기 시즌 1~8 전집", "인물 퀴즈·기상 미션·드래곤볼 레전드"),
        "kangs_kitchen": ("강식당 시즌 1~3 외전 전편", "제주 월령리 강호동까스부터 경주 강핏자까지"),
        "earth_arcade": ("뿅뿅 지구오락실 & 뛰뛰빵빵", "채널십오야 무삭제 완편과 S1~S3 하이라이트"),
        "game_caterers": ("출장 십오야 채널십오야 완편", "BTS·하이브·세븐틴·SM·JYP·스타쉽 출장 명작"),
        "you_quiz": ("유 퀴즈 온 더 블럭 레전드", "BTS·아이유·김연아·놀란·최민식 명품 토크"),
        "knowing_bros": ("아는 형님 형님학교 레전드", "BTS·소녀시대·블랙핑크·엑소·이승기 전학생 특집"),
    }
    for sid in SHOW_IDS:
        r_title, r_sub = show_rail_titles[sid]
        b = bundles[sid]
        ep_map = {ep.episode_id: ep for ep in b["episodes"]}
        items: list[HubSummaryUnit] = []
        for sp in b["specials"]:
            if sp.availability_status.value in PLAYABLE_STATUSES and sp.thumbnail_url:
                items.append(_unit_from_special(sp, ep_map, summary_max_len=summary_max_len))
            if len(items) >= rail_item_cap:
                break
        if len(items) < rail_item_cap:
            for ep in b["episodes"]:
                if _is_playable_ep(ep) and ep.thumbnail_url:
                    items.append(_unit_from_episode(ep, summary_max_len=summary_max_len))
                if len(items) >= rail_item_cap:
                    break
        themed_rails.append(
            HubThemedRail(
                rail_id=f"rail-show-{sid}",
                title_ko=r_title,
                subtitle_ko=r_sub,
                show_filter=sid,
                items=items,
            )
        )

    # Balanced lightweight random_pool across all 12 shows
    random_pool: list[HubRandomCard] = []
    for sid in SHOW_IDS:
        b = bundles[sid]
        ep_map = {ep.episode_id: ep for ep in b["episodes"]}
        cards_for_show: list[HubRandomCard] = []
        playable_sps = [
            sp for sp in b["specials"] if sp.availability_status.value in PLAYABLE_STATUSES and sp.thumbnail_url
        ]
        playable_eps = [ep for ep in b["episodes"] if _is_playable_ep(ep) and ep.thumbnail_url]

        sp_quota = min(len(playable_sps), max(6, random_per_show_cap // 3))
        if playable_sps and sp_quota > 0:
            step = max(1, len(playable_sps) // sp_quota)
            for sp in playable_sps[::step][:sp_quota]:
                cards_for_show.append(_random_card_from_special(sp, ep_map))

        ep_quota = random_per_show_cap - len(cards_for_show)
        if playable_eps and ep_quota > 0:
            step = max(1, len(playable_eps) // ep_quota)
            for ep in playable_eps[::step][:ep_quota]:
                cards_for_show.append(_random_card_from_episode(ep))

        random_pool.extend(cards_for_show[:random_per_show_cap])

    atlas_overview = _build_atlas_overview(bundles)

    return HubIndex(
        generated_at=datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        cross_formats=CROSS_FORMAT_DEFINITIONS,
        hero_candidates=hero_candidates,
        top10_units=top10_units[:60],
        themed_rails=themed_rails,
        random_pool=random_pool,
        atlas_overview=atlas_overview,
    )


def _build_search_index(bundles: dict[ShowId, dict[str, Any]]) -> list[dict[str, Any]]:
    entries: list[dict[str, Any]] = []
    for sid in SHOW_IDS:
        ep_map: dict[str, Episode] = {ep.episode_id: ep for ep in bundles[sid]["episodes"]}
        for sp in bundles[sid]["specials"]:
            sp_eps = [ep_map[eid] for eid in sp.episode_ids if eid in ep_map]
            entry_ep = ep_map.get(sp.entry_episode_id or "") or (sp_eps[0] if sp_eps else None)
            primary_vid = None
            if entry_ep and entry_ep.youtube.parts:
                primary_vid = entry_ep.youtube.parts[0].video_id
            else:
                for cand_ep in sp_eps:
                    if cand_ep.youtube.parts:
                        primary_vid = cand_ep.youtube.parts[0].video_id
                        break
            cast_seen: list[str] = []
            guest_seen: list[str] = []
            loc_seen: list[str] = []
            for e in sp_eps:
                for c in e.cast_members:
                    if c not in cast_seen:
                        cast_seen.append(c)
                for g in e.guests:
                    if g not in guest_seen:
                        guest_seen.append(g)
                for loc in e.filming_locations:
                    if loc not in loc_seen:
                        loc_seen.append(loc)
            sp_item = SearchIndexEntry(
                id=sp.special_id,
                kind="special",
                show_id=sid,
                special_id=sp.special_id,
                title_ko=sp.title_ko,
                episode_number=None,
                air_date=sp.start_date,
                availability_status=sp.availability_status,
                duration_sec=sp.total_duration_sec,
                cross_formats=sp.cross_formats,
                cast_members=cast_seen,
                guests=guest_seen,
                themes=list(sp.ontology.themes),
                locations=loc_seen,
                primary_video_id=primary_vid,
                thumbnail_url=sp.thumbnail_url or (entry_ep.thumbnail_url if entry_ep else None),
                hq_thumbnail_url=(
                    (sp.preview_hq_thumbnails[0] if sp.preview_hq_thumbnails else None)
                    or (entry_ep.hq_thumbnail_url if entry_ep else None)
                ),
            )
            entries.append(sp_item.model_dump(mode="json"))

        for ep in bundles[sid]["episodes"]:
            dur = sum(p.duration_sec for p in ep.youtube.parts) or (ep.runtime_min_est * 60)
            primary_vid = ep.youtube.parts[0].video_id if ep.youtube.parts else None
            item = SearchIndexEntry(
                id=ep.episode_id,
                kind="episode",
                show_id=sid,
                special_id=ep.special_id,
                title_ko=ep.title_ko,
                episode_number=ep.episode_number,
                air_date=ep.air_date,
                availability_status=ep.youtube.availability_status,
                duration_sec=dur,
                cross_formats=ep.cross_formats,
                cast_members=list(ep.cast_members),
                guests=list(ep.guests),
                themes=list(ep.ontology.themes),
                locations=list(ep.filming_locations),
                primary_video_id=primary_vid,
                thumbnail_url=ep.thumbnail_url,
                hq_thumbnail_url=ep.hq_thumbnail_url,
            )
            entries.append(item.model_dump(mode="json"))
    return entries


def _mirror_data_to_web_public(data_dir: Path, web_public_dir: Path) -> None:
    if web_public_dir.exists():
        for existing in list(web_public_dir.rglob("*.json")):
            rel = existing.relative_to(web_public_dir)
            if not (data_dir / rel).exists():
                existing.unlink()

    for src in data_dir.rglob("*.json"):
        rel = src.relative_to(data_dir)
        dst = web_public_dir / rel
        dst.parent.mkdir(parents=True, exist_ok=True)
        tmp = dst.with_suffix(".json.tmp")
        tmp.write_bytes(src.read_bytes())
        os.replace(tmp, dst)


def build_unified_catalog(
    *,
    skip_crawl: bool = False,
    probe_thumbnails_live: bool = True,
    data_dir: Path | None = None,
    web_public_dir: Path | None = None,
) -> dict[str, Any]:
    out_dir = data_dir or DEFAULT_DATA_DIR
    pub_dir = web_public_dir if web_public_dir is not None else (DEFAULT_WEB_PUBLIC_DATA_DIR if data_dir is None else None)

    existing = import_all_existing()
    bundles: dict[ShowId, dict[str, Any]] = {
        "mudo": existing["mudo"],
        "1n2d": existing["1n2d"],
        "running_man": build_running_man(skip_crawl=skip_crawl, probe_thumbnails_live=probe_thumbnails_live),
        "great_escape": build_great_escape(skip_crawl=skip_crawl, probe_thumbnails_live=probe_thumbnails_live),
        "the_genius": build_the_genius(skip_crawl=skip_crawl, probe_thumbnails_live=probe_thumbnails_live),
        "crime_scene": build_crime_scene(skip_crawl=skip_crawl, probe_thumbnails_live=probe_thumbnails_live),
        "njttw": build_njttw(skip_crawl=skip_crawl, probe_thumbnails_live=probe_thumbnails_live),
        "kangs_kitchen": build_kangs_kitchen(skip_crawl=skip_crawl, probe_thumbnails_live=probe_thumbnails_live),
        "earth_arcade": build_earth_arcade(skip_crawl=skip_crawl, probe_thumbnails_live=probe_thumbnails_live),
        "game_caterers": build_game_caterers(skip_crawl=skip_crawl, probe_thumbnails_live=probe_thumbnails_live),
        "you_quiz": build_you_quiz(skip_crawl=skip_crawl, probe_thumbnails_live=probe_thumbnails_live),
        "knowing_bros": build_knowing_bros(skip_crawl=skip_crawl, probe_thumbnails_live=probe_thumbnails_live),
    }

    # Write Tier 2 per-show files
    for sid in SHOW_IDS:
        b = bundles[sid]
        show_dir = out_dir / "shows" / sid
        _write_json_atomic(show_dir / "episodes.json", [e.model_dump(mode="json") for e in b["episodes"]])
        _write_json_atomic(show_dir / "specials.json", [s.model_dump(mode="json") for s in b["specials"]])
        _write_json_atomic(show_dir / "eras.json", [er.model_dump(mode="json") for er in b["eras"]])
        _write_json_atomic(show_dir / "playlists.json", [p.model_dump(mode="json") for p in b["playlists"]])
        _write_json_atomic(show_dir / "coverage_report.json", b["coverage_report"].model_dump(mode="json"))

    shows_meta: list[ShowMeta] = [bundles[sid]["show_meta"] for sid in SHOW_IDS]
    shows_payload = [m.model_dump(mode="json") for m in shows_meta]
    rel_catalog = build_relationship_catalog(bundles)
    rel_payload = rel_catalog.model_dump(mode="json")

    shows_compact_bytes = len(json.dumps(shows_payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8"))
    rel_compact_bytes = len(json.dumps(rel_payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8"))

    # Enforce Tier-1 bundle size budget (< 450,000 bytes across shows.json + hub_index.json + relationships.json)
    hub_index: HubIndex | None = None
    compact_tier1 = False
    for random_cap, rail_cap, sum_len in ((40, 12, 100), (30, 10, 100), (24, 8, 90), (18, 6, 80)):
        candidate_hub = _build_hub_index(
            bundles,
            random_per_show_cap=random_cap,
            rail_item_cap=rail_cap,
            summary_max_len=sum_len,
        )
        shows_pretty_len = len(json.dumps(shows_payload, ensure_ascii=False, indent=2).encode("utf-8"))
        rel_pretty_len = len(json.dumps(rel_payload, ensure_ascii=False, indent=2).encode("utf-8"))
        hub_pretty_len = len(json.dumps(candidate_hub.model_dump(mode="json"), ensure_ascii=False, indent=2).encode("utf-8"))
        if shows_pretty_len + rel_pretty_len + hub_pretty_len <= TARGET_TIER1_BYTES:
            hub_index = candidate_hub
            compact_tier1 = False
            break

        hub_compact_len = len(
            json.dumps(candidate_hub.model_dump(mode="json"), ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        )
        if shows_compact_bytes + rel_compact_bytes + hub_compact_len < MAX_TIER1_BYTES:
            hub_index = candidate_hub
            compact_tier1 = True
            if shows_compact_bytes + rel_compact_bytes + hub_compact_len <= TARGET_TIER1_BYTES:
                break
        else:
            hub_index = candidate_hub
            compact_tier1 = True

    assert hub_index is not None

    _write_json_atomic(out_dir / "shows.json", shows_payload, compact=compact_tier1)
    _write_json_atomic(out_dir / "hub_index.json", hub_index.model_dump(mode="json"), compact=compact_tier1)
    _write_json_atomic(out_dir / "relationships.json", rel_payload, compact=compact_tier1)

    # Export Tier-1.5 search_index.json
    search_payload = _build_search_index(bundles)
    _write_json_atomic(out_dir / "search_index.json", search_payload, compact=True)

    # Aggregate UnifiedCoverageReport
    total_eps = sum(len(bundles[sid]["episodes"]) for sid in SHOW_IDS)
    total_sps = sum(len(bundles[sid]["specials"]) for sid in SHOW_IDS)
    total_playable = sum(bundles[sid]["show_meta"].playable_count for sid in SHOW_IDS)

    agg_probe = ThumbnailProbeStats(
        verified_live_count=sum(
            (bundles[sid]["coverage_report"].thumbnail_probe_stats or ThumbnailProbeStats()).verified_live_count
            for sid in SHOW_IDS
        ),
        optimistic_fallback_count=0,
        maxres_count=sum(
            (bundles[sid]["coverage_report"].thumbnail_probe_stats or ThumbnailProbeStats()).maxres_count
            for sid in SHOW_IDS
        ),
        sd_count=sum(
            (bundles[sid]["coverage_report"].thumbnail_probe_stats or ThumbnailProbeStats()).sd_count
            for sid in SHOW_IDS
        ),
        hq_count=sum(
            (bundles[sid]["coverage_report"].thumbnail_probe_stats or ThumbnailProbeStats()).hq_count
            for sid in SHOW_IDS
        ),
        mq_count=0,
        rejected_count=sum(
            (bundles[sid]["coverage_report"].thumbnail_probe_stats or ThumbnailProbeStats()).rejected_count
            for sid in SHOW_IDS
        ),
    )

    unified_cov = UnifiedCoverageReport(
        generated_at=datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        total_shows=12,
        total_episodes=total_eps,
        total_specials=total_sps,
        total_playable_episodes=total_playable,
        shows={sid: bundles[sid]["coverage_report"] for sid in SHOW_IDS},
        overall_thumbnail_probe=agg_probe,
    )
    _write_json_atomic(out_dir / "unified_coverage.json", unified_cov.model_dump(mode="json"))

    if pub_dir is not None:
        _mirror_data_to_web_public(out_dir, pub_dir)

    return validate_unified_catalog(data_dir=out_dir, web_public_dir=pub_dir)


def _validate_single_data_tree(tree_dir: Path) -> dict[str, Any]:
    if not tree_dir.exists():
        raise FileNotFoundError(f"Data directory does not exist: {tree_dir}")

    shows_path = tree_dir / "shows.json"
    hub_path = tree_dir / "hub_index.json"
    rel_path = tree_dir / "relationships.json"
    search_path = tree_dir / "search_index.json"
    unified_cov_path = tree_dir / "unified_coverage.json"

    for p in (shows_path, hub_path, rel_path, search_path, unified_cov_path):
        if not p.exists():
            raise FileNotFoundError(f"Missing required catalog file: {p}")

    tier1_bytes = shows_path.stat().st_size + hub_path.stat().st_size + rel_path.stat().st_size
    if tier1_bytes >= MAX_TIER1_BYTES:
        raise ValueError(
            f"Tier-1 bundle size limit exceeded in {tree_dir}: "
            f"shows+hub+relationships = {tier1_bytes} bytes (limit < {MAX_TIER1_BYTES})"
        )

    shows_meta = [ShowMeta.model_validate(x) for x in json.loads(shows_path.read_text(encoding="utf-8"))]
    if {m.show_id for m in shows_meta} != set(SHOW_IDS):
        raise ValueError(f"shows.json missing shows: {[m.show_id for m in shows_meta]}")

    hub = HubIndex.model_validate(json.loads(hub_path.read_text(encoding="utf-8")))
    rel_cat = RelationshipCatalog.model_validate(json.loads(rel_path.read_text(encoding="utf-8")))
    search_entries = [SearchIndexEntry.model_validate(x) for x in json.loads(search_path.read_text(encoding="utf-8"))]
    if {e.show_id for e in search_entries} != set(SHOW_IDS):
        raise ValueError("search_index.json does not cover all 12 shows")
    if not any(e.kind == "special" for e in search_entries) or not any(e.kind == "episode" for e in search_entries):
        raise ValueError("search_index.json must index both episode and special entries")

    unified_cov = UnifiedCoverageReport.model_validate(json.loads(unified_cov_path.read_text(encoding="utf-8")))

    if unified_cov.overall_thumbnail_probe.mq_count != 0:
        raise ValueError(f"mq_count must be 0, got {unified_cov.overall_thumbnail_probe.mq_count}")
    if unified_cov.overall_thumbnail_probe.optimistic_fallback_count != 0:
        raise ValueError(
            f"optimistic_fallback_count must be 0, got {unified_cov.overall_thumbnail_probe.optimistic_fallback_count}"
        )

    show_summaries: dict[str, Any] = {}
    ep_lookup_by_show: dict[str, dict[str, Episode]] = {}
    for sid in SHOW_IDS:
        show_dir = tree_dir / "shows" / sid
        for fn in SHOW_FILENAMES:
            fp = show_dir / fn
            if not fp.exists():
                raise FileNotFoundError(f"Missing Tier-2 file: {fp}")
            raw_text = fp.read_text(encoding="utf-8")
            if "mqdefault.jpg" in raw_text:
                raise ValueError(f"Forbidden mqdefault.jpg string found in {fp}")

        eps = [Episode.model_validate(x) for x in json.loads((show_dir / "episodes.json").read_text(encoding="utf-8"))]
        sps = [Special.model_validate(x) for x in json.loads((show_dir / "specials.json").read_text(encoding="utf-8"))]
        eras = [Era.model_validate(x) for x in json.loads((show_dir / "eras.json").read_text(encoding="utf-8"))]
        pls = [PlaylistEntry.model_validate(x) for x in json.loads((show_dir / "playlists.json").read_text(encoding="utf-8"))]
        cov = CoverageReport.model_validate(json.loads((show_dir / "coverage_report.json").read_text(encoding="utf-8")))
        ep_lookup_by_show[sid] = {ep.episode_id: ep for ep in eps}

        if cov.thumbnail_probe_stats:
            if cov.thumbnail_probe_stats.mq_count != 0:
                raise ValueError(f"{sid}: mq_count != 0")
            if cov.thumbnail_probe_stats.optimistic_fallback_count != 0:
                raise ValueError(f"{sid}: optimistic_fallback_count != 0")

        allowed_channels = OFFICIAL_CHANNEL_IDS_BY_SHOW[sid]
        for ep in eps:
            if ep.youtube.canonical_tier.value in CANONICAL_SLOT_TIERS:
                for p in ep.youtube.parts:
                    if p.channel_id not in allowed_channels:
                        raise ValueError(f"{sid}/{ep.episode_id}: unofficial channel {p.channel_id}")
            if ep.youtube.episode_playlist_id in BANNED_BULK_PLAYLIST_IDS:
                raise ValueError(f"{sid}/{ep.episode_id}: banned episode_playlist_id")
            if ep.youtube.special_playlist_id in BANNED_BULK_PLAYLIST_IDS:
                raise ValueError(f"{sid}/{ep.episode_id}: banned special_playlist_id")

        for pl in pls:
            if pl.playlist_id in BANNED_BULK_PLAYLIST_IDS:
                raise ValueError(f"{sid}: banned playlist_id in playlists.json: {pl.playlist_id}")

        playable = sum(1 for ep in eps if _is_playable_ep(ep))
        match_rate = round((playable / len(eps)) * 100.0, 2) if eps else 0.0

        # Show-specific SPEC quantitative gates across all 12 shows
        if sid == "mudo":
            if len(eps) != 616 or len(sps) != 292 or len(pls) != 304 or playable < 613:
                raise ValueError(f"mudo gate failed: eps={len(eps)}, sps={len(sps)}, pls={len(pls)}, playable={playable}")
        elif sid == "1n2d":
            if len(eps) != 232 or len(sps) != 109 or len(eras) != 6 or playable < 232:
                raise ValueError(f"1n2d gate failed: eps={len(eps)}, sps={len(sps)}, eras={len(eras)}, playable={playable}")
        elif sid == "great_escape":
            if len(eps) != 52 or len(sps) != 24:
                raise ValueError(f"great_escape gate failed: eps={len(eps)}, sps={len(sps)}")
        elif sid == "earth_arcade":
            if len(eps) != 41:
                raise ValueError(f"earth_arcade gate failed: eps={len(eps)}")
            ttbb = [ep for ep in eps if ep.episode_id.startswith("ea-sp-e")]
            if len(ttbb) != 5 or any(ep.youtube.availability_status != AvailabilityStatus.FULL_AVAILABLE for ep in ttbb):
                raise ValueError("earth_arcade 뛰뛰빵빵 Ep 1-5 must all be full_available")
        elif sid == "njttw":
            seasons = {ep.season_number for ep in eps}
            if not ({1, 2, 3, 4, 5, 6, 7, 8} <= seasons) or len(eps) < 60:
                raise ValueError(f"njttw gate failed: seasons={sorted(seasons)}, eps={len(eps)}")
        elif sid == "running_man":
            if not (150 <= len(eps) <= 200):
                raise ValueError(f"running_man episode count {len(eps)} outside 150..200")
            if not (60 <= len(sps) <= 80):
                raise ValueError(f"running_man special count {len(sps)} outside 60..80")
            if match_rate < 85.0:
                raise ValueError(f"running_man match rate {match_rate}% < 85.0%")
        elif sid == "the_genius":
            if len(eps) != 48 or playable < 38:
                raise ValueError(f"the_genius gate failed: eps={len(eps)}, playable={playable}")
        elif sid == "crime_scene":
            if len(eps) != 34 or playable < 28:
                raise ValueError(f"crime_scene gate failed: eps={len(eps)}, playable={playable}")
        elif sid == "kangs_kitchen":
            if len(eps) != 17 or playable < 15:
                raise ValueError(f"kangs_kitchen gate failed: eps={len(eps)}, playable={playable}")
        elif sid == "game_caterers":
            if len(eps) < 35 or match_rate < 95.0:
                raise ValueError(f"game_caterers gate failed: eps={len(eps)}, match_rate={match_rate}%")
        elif sid == "you_quiz":
            if not (40 <= len(eps) <= 75) or match_rate < 90.0:
                raise ValueError(f"you_quiz gate failed: eps={len(eps)}, match_rate={match_rate}%")
        elif sid == "knowing_bros":
            if not (50 <= len(eps) <= 85) or match_rate < 90.0:
                raise ValueError(f"knowing_bros gate failed: eps={len(eps)}, match_rate={match_rate}%")

        show_summaries[sid] = {
            "episodes": len(eps),
            "specials": len(sps),
            "eras": len(eras),
            "playlists": len(pls),
            "playable": playable,
            "match_rate_pct": match_rate,
        }

    # Verify every relationship bridge_episode exists and is playable
    for rel in rel_cat.relationships:
        for br in rel.bridge_episodes:
            ep = ep_lookup_by_show[br.show_id].get(br.episode_id)
            if ep is None or not _is_playable_ep(ep):
                raise ValueError(
                    f"Relationship {rel.id} bridge_episode {br.show_id}/{br.episode_id} missing or unplayable"
                )

    for p in (shows_path, hub_path, rel_path, search_path):
        if "mqdefault.jpg" in p.read_text(encoding="utf-8"):
            raise ValueError(f"Forbidden mqdefault.jpg in {p}")

    return {
        "tier1_bytes": tier1_bytes,
        "shows_json_bytes": shows_path.stat().st_size,
        "hub_index_json_bytes": hub_path.stat().st_size,
        "relationships_json_bytes": rel_path.stat().st_size,
        "search_index_json_bytes": search_path.stat().st_size,
        "search_index_count": len(search_entries),
        "top10_pool_count": len(hub.top10_units),
        "relationships_count": len(rel_cat.relationships),
        "random_pool_count": len(hub.random_pool),
        "total_episodes": unified_cov.total_episodes,
        "total_specials": unified_cov.total_specials,
        "total_playable_episodes": unified_cov.total_playable_episodes,
        "shows": show_summaries,
    }


def validate_unified_catalog(
    *,
    data_dir: Path | None = None,
    web_public_dir: Path | None = None,
) -> dict[str, Any]:
    src_dir = data_dir or DEFAULT_DATA_DIR
    pub_dir = web_public_dir if web_public_dir is not None else (DEFAULT_WEB_PUBLIC_DATA_DIR if data_dir is None else None)

    summary = _validate_single_data_tree(src_dir)

    if pub_dir is not None:
        pub_summary = _validate_single_data_tree(pub_dir)
        src_files = sorted(p.relative_to(src_dir) for p in src_dir.rglob("*.json"))
        pub_files = sorted(p.relative_to(pub_dir) for p in pub_dir.rglob("*.json"))
        if src_files != pub_files:
            raise ValueError(
                f"File tree mismatch between {src_dir} and {pub_dir}: "
                f"missing_in_pub={set(src_files) - set(pub_files)}, extra_in_pub={set(pub_files) - set(src_files)}"
            )
        for rel in src_files:
            if _sha256_file(src_dir / rel) != _sha256_file(pub_dir / rel):
                raise ValueError(f"SHA-256 hash mismatch for {rel} between {src_dir} and {pub_dir}")
        summary["web_public_data_synced"] = True
        summary["synced_files_count"] = len(src_files)
    else:
        summary["web_public_data_synced"] = False

    return summary


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Build and validate unified YENEUNGFLIX 6-show catalog.")
    parser.add_argument("--validate-only", action="store_true", help="Validate existing data/ and web/public/data/ without rebuilding.")
    parser.add_argument("--skip-crawl", action="store_true", help="Use cached YouTube/thumbnail data without network requests.")
    parser.add_argument("--data-dir", type=Path, default=None, help="Override canonical data output directory.")
    args = parser.parse_args(argv)

    if args.validate_only:
        summary = validate_unified_catalog(data_dir=args.data_dir)
    else:
        summary = build_unified_catalog(
            skip_crawl=args.skip_crawl,
            probe_thumbnails_live=not args.skip_crawl,
            data_dir=args.data_dir,
        )

    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
