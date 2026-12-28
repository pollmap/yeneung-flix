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
    HubLineageMilestone,
    HubLineageTrack,
    HubRandomCard,
    HubSummaryUnit,
    HubThemedRail,
    PlaylistEntry,
    ShowDnaProfile,
    ShowId,
    ShowMeta,
    Special,
    ThumbnailProbeStats,
    UnifiedCoverageReport,
    YearShowCell,
)
from pipeline.shows.earth_arcade import build_earth_arcade
from pipeline.shows.great_escape import build_great_escape
from pipeline.shows.njttw import build_njttw
from pipeline.shows.running_man import build_running_man

ROOT_DIR = Path(__file__).resolve().parent.parent
DEFAULT_DATA_DIR = ROOT_DIR / "data"
DEFAULT_WEB_PUBLIC_DATA_DIR = ROOT_DIR / "web" / "public" / "data"

MAX_BUNDLE_BYTES = 358_400  # 350 KB hard limit
TARGET_BUNDLE_BYTES = 256_000  # 250 KB soft target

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


def _unit_from_special(sp: Special, ep_map: dict[str, Episode]) -> HubSummaryUnit:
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
        summary_ko=_truncate_summary(sp.summary_ko, 100),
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


def _unit_from_episode(ep: Episode) -> HubSummaryUnit:
    vids = [p.video_id for p in ep.youtube.parts]
    dur = sum(p.duration_sec for p in ep.youtube.parts) or (ep.runtime_min_est * 60)
    return HubSummaryUnit(
        id=ep.episode_id,
        kind="episode",
        show_id=ep.show_id,
        title_ko=ep.title_ko,
        summary_ko=_truncate_summary(ep.synopsis_ko, 100),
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
) -> list[HubSummaryUnit]:
    per_show: dict[ShowId, list[HubSummaryUnit]] = {sid: [] for sid in SHOW_IDS}
    for sid in SHOW_IDS:
        b = bundles[sid]
        ep_map = {ep.episode_id: ep for ep in b["episodes"]}
        if prefer_specials:
            for sp in b["specials"]:
                if sp.availability_status.value not in PLAYABLE_STATUSES or not sp.thumbnail_url:
                    continue
                unit = _unit_from_special(sp, ep_map)
                if filter_fn(unit):
                    per_show[sid].append(unit)
        for ep in b["episodes"]:
            if not _is_playable_ep(ep) or not ep.thumbnail_url:
                continue
            unit = _unit_from_episode(ep)
            if filter_fn(unit) and len(per_show[sid]) < max_items:
                per_show[sid].append(unit)

    out: list[HubSummaryUnit] = []
    seen_ids: set[str] = set()
    idx = 0
    while len(out) < max_items:
        added_any = False
        for sid in SHOW_IDS:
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

    # 3. 6 Signature Lineage Tracks
    def _ms(sid: ShowId, ep_id: str, title_ko: str, note_ko: str) -> HubLineageMilestone:
        ep = next((e for e in bundles[sid]["episodes"] if e.episode_id == ep_id), bundles[sid]["episodes"][0])
        return HubLineageMilestone(
            id=f"ms-{sid}-{ep.episode_id}",
            show_id=sid,
            year=int(ep.air_date[:4]),
            title_ko=title_ko,
            episode_id=ep.episode_id,
            special_id=ep.special_id,
            availability_status=ep.youtube.availability_status,
            note_ko=note_ko,
        )

    lineage_tracks = [
        HubLineageTrack(
            track_id="lineage-mudo",
            show_id="mudo",
            title_ko="무한도전 가요제·추격전 계보",
            subtitle_ko="여의도 추격전부터 토토가·영동고속도로 가요제까지",
            milestones=[
                _ms("mudo", "ic-s03-e110", "돈 갖고 튀어라", "한국 예능 추격전 포맷의 원형"),
                _ms("mudo", "ic-s03-e160", "올림픽대로 듀엣가요제", "무도 가요제 대형 흥행의 시작"),
                _ms("mudo", "ic-s03-e253", "서해안고속도로 가요제", "음원 차트 올킬의 황금기"),
                _ms("mudo", "ic-s03-e410", "토요일! 토요일은 가수다", "90년대 대중문화 신드롬 재소환"),
            ],
        ),
        HubLineageTrack(
            track_id="lineage-1n2d",
            show_id="1n2d",
            title_ko="1박 2일 S1 야생·국민 여정",
            subtitle_ko="충북 영동 첫 여행부터 백두산·시청자 투어까지",
            milestones=[
                _ms("1n2d", "1n2d-s01-e001", "충북 영동 첫 여행", "야생 복불복 버라이어티 출범"),
                _ms("1n2d", "1n2d-s01-e046", "백두산 탐사 특집", "국민 예능으로 도약한 대형 원정"),
                _ms("1n2d", "1n2d-s01-e082", "시청자 투어 1탄", "시청자와 함께 달린 역대급 감동"),
                _ms("1n2d", "1n2d-s01-e230", "추억 여행 대단원", "시즌 1 232화 피날레"),
            ],
        ),
        HubLineageTrack(
            track_id="lineage-great-escape",
            show_id="great_escape",
            title_ko="대탈출 DTCU 유니버스",
            subtitle_ko="좀비 폐병원에서 천해명·타임머신 경성까지",
            milestones=[
                _ms("great_escape", "ge-s01-e03", "좀비 폐병원", "대탈출 호러·좀비 유니버스 서막"),
                _ms("great_escape", "ge-s02-e05", "무간 교도소", "시리즈 최초 탈출 실패의 충격"),
                _ms("great_escape", "ge-s03-e01", "타임머신 연구실", "시공간 평행세계 확장"),
                _ms("great_escape", "ge-s03-e11", "백 투 더 경성", "독립운동 서사로 확장된 피날레"),
            ],
        ),
        HubLineageTrack(
            track_id="lineage-earth-arcade",
            show_id="earth_arcade",
            title_ko="지구오락실 멀티버스",
            subtitle_ko="방콕 토롱이 추격부터 뛰뛰빵빵·아부다비까지",
            milestones=[
                _ms("earth_arcade", "ea-s01-e01", "방콕 토롱이 첫 추격", "4인 지구 용사 결성"),
                _ms("earth_arcade", "ea-s02-e01", "핀란드 K-드라마", "설원 멀티버스 랜덤 댄스"),
                _ms("earth_arcade", "ea-sp-e01", "지락이의 뛰뛰빵빵", "채널십오야 무삭제 85분 완편"),
                _ms("earth_arcade", "ea-s03-e01", "아부다비·포르투갈", "시즌 3 글로벌 대여정"),
            ],
        ),
        HubLineageTrack(
            track_id="lineage-njttw",
            show_id="njttw",
            title_ko="신서유기 드래곤볼 계보",
            subtitle_ko="청두 안재현 합류부터 송가락·홋카이도·지리산까지",
            milestones=[
                _ms("njttw", "nj-s02-e01", "시즌 2 청두 출정", "tvN 정규 편성과 신美 합류"),
                _ms("njttw", "nj-s04-e03", "베트남 송가락 사태", "제작진 파산 위기 전설의 코끼리코"),
                _ms("njttw", "nj-s06-e02", "홋카이도 고요 속의 외침", "송민호·피오 절친 케미 폭발"),
                _ms("njttw", "nj-s08-e01", "지리산 흥부전·추자도", "국내 민속 설화 분장 대작전"),
            ],
        ),
        HubLineageTrack(
            track_id="lineage-running-man",
            show_id="running_man",
            title_ko="런닝맨 이름표·초능력 연대기",
            subtitle_ko="유임스본드·초능력전부터 9주년 런닝구·700회까지",
            milestones=[
                _ms("running_man", "rm-s01-e038", "유임스본드 1탄", "물총 스파이 장르의 탄생"),
                _ms("running_man", "rm-s01-e074", "제2회 최강자전 초능력전", "시간을 지배하는 자 롤롤 레전드"),
                _ms("running_man", "rm-s01-e271", "100 vs 100 대첩", "200인이 격돌한 사상 최대 이름표전"),
                _ms("running_man", "rm-s01-e468", "9주년 런닝구 팬미팅", "8인 칼군무 국내 팬미팅 성료"),
            ],
        ),
    ]

    # 4. 12-frame Contact Sheet (2 verified playable stills per show)
    contact_sheet: list[HubSummaryUnit] = []
    for sid in SHOW_IDS:
        eps = bundles[sid]["episodes"]
        picked = [
            ep
            for ep in eps
            if _is_playable_ep(ep) and ep.thumbnail_url and "maxresdefault" in ep.thumbnail_url
        ]
        if len(picked) < 2:
            picked = [ep for ep in eps if _is_playable_ep(ep) and ep.thumbnail_url]
        step = max(1, len(picked) // 3)
        chosen = [picked[0], picked[min(len(picked) - 1, step)]] if len(picked) >= 2 else picked[:2]
        for ep in chosen:
            contact_sheet.append(_unit_from_episode(ep))

    return HubAtlasOverview(
        year_show_matrix=year_show_matrix,
        show_dna_profiles=show_dna_profiles,
        lineage_tracks=lineage_tracks,
        contact_sheet=contact_sheet,
    )


def _build_hub_index(
    bundles: dict[ShowId, dict[str, Any]],
    *,
    random_per_show_cap: int = 60,
    rail_item_cap: int = 16,
) -> HubIndex:
    # Hero candidates: 1-2 iconic playable specials/episodes per show
    hero_specs: list[tuple[ShowId, str]] = [
        ("mudo", "sp-totoga-1"),
        ("great_escape", "ge-sp-s01-02-hospital"),
        ("earth_arcade", "ea-sp-ttbb-gapyeong"),
        ("njttw", "nj-sp-s04-vietnam"),
        ("running_man", "rm-sp-074-superpower"),
        ("1n2d", "sp-001-yeongdong"),
        ("mudo", "sp-infinite-company-2013"),
        ("great_escape", "ge-sp-s03-06-kyungsung1"),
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
                hero_candidates.append(_unit_from_special(sp, ep_map))
        else:
            # Fallback to first playable special of show
            for s in b["specials"]:
                if s.availability_status.value in PLAYABLE_STATUSES and s.thumbnail_url and s.special_id not in seen_hero:
                    seen_hero.add(s.special_id)
                    hero_candidates.append(_unit_from_special(s, ep_map))
                    break

    # Top 10 Units across all 6 shows
    top10_specs: list[tuple[ShowId, str]] = [
        ("mudo", "sp-westcoast-festival-2011"),
        ("1n2d", "sp-022-baekdusan"),
        ("great_escape", "ge-sp-s01-02-hospital"),
        ("earth_arcade", "ea-sp-ttbb-gapyeong"),
        ("njttw", "nj-sp-s06-hokkaido"),
        ("running_man", "rm-sp-074-superpower"),
        ("mudo", "sp-money-bag"),
        ("great_escape", "ge-sp-s03-01-timemachine"),
        ("running_man", "rm-sp-038-yooims-1"),
        ("njttw", "nj-sp-s08-folktale"),
    ]
    top10_units: list[HubSummaryUnit] = []
    seen_top10: set[str] = set()
    for sid, sp_id in top10_specs:
        b = bundles[sid]
        ep_map = {ep.episode_id: ep for ep in b["episodes"]}
        sp = next((s for s in b["specials"] if s.special_id == sp_id), None)
        if sp and sp.availability_status.value in PLAYABLE_STATUSES and sp.thumbnail_url:
            u = _unit_from_special(sp, ep_map)
            if u.id not in seen_top10:
                seen_top10.add(u.id)
                top10_units.append(u)
    if len(top10_units) < 10:
        extra = _pick_spaced_units(bundles, filter_fn=lambda u: u.id not in seen_top10, max_items=10 - len(top10_units))
        top10_units.extend(extra)

    # Themed rails (4 cross-show + 6 per-show)
    themed_rails: list[HubThemedRail] = [
        HubThemedRail(
            rail_id="rail-chase-mystery",
            title_ko="추격·방탈출·두뇌 심리전",
            subtitle_ko="무한도전 추격전, 대탈출 밀실, 런닝맨 이름표·유임스본드",
            cross_format_filter=CrossFormatId.CHASE_MYSTERY,
            items=_pick_spaced_units(
                bundles,
                filter_fn=lambda u: CrossFormatId.CHASE_MYSTERY in u.cross_formats,
                max_items=rail_item_cap,
            ),
        ),
        HubThemedRail(
            rail_id="rail-na-universe",
            title_ko="나영석 유니버스 — 1박 2일·신서유기·지구오락실",
            subtitle_ko="복불복 야생 원정부터 드래곤볼·토롱이 추격 여행까지",
            cross_format_filter=CrossFormatId.TRAVEL_SURVIVAL,
            items=_pick_spaced_units(
                bundles,
                filter_fn=lambda u: u.show_id in ("1n2d", "njttw", "earth_arcade")
                and CrossFormatId.TRAVEL_SURVIVAL in u.cross_formats,
                max_items=rail_item_cap,
            ),
        ),
        HubThemedRail(
            rail_id="rail-music-long",
            title_ko="가요제·대형 프로젝트",
            subtitle_ko="서해안고속도로 가요제·토토가·9주년 런닝구·장기 도전",
            cross_format_filter=CrossFormatId.LONG_CHALLENGE,
            items=_pick_spaced_units(
                bundles,
                filter_fn=lambda u: CrossFormatId.MUSIC_FESTIVAL in u.cross_formats
                or CrossFormatId.LONG_CHALLENGE in u.cross_formats,
                max_items=rail_item_cap,
            ),
        ),
        HubThemedRail(
            rail_id="rail-meal-friend",
            title_ko="밥친구 1클릭 명작",
            subtitle_ko="가볍게 틀어두기 좋은 퀴즈·게임·콩트 레전드",
            cross_format_filter=CrossFormatId.GAME_QUIZ,
            items=_pick_spaced_units(
                bundles,
                filter_fn=lambda u: CrossFormatId.GAME_QUIZ in u.cross_formats
                or CrossFormatId.SKIT_OFFICE in u.cross_formats
                or u.availability_status == AvailabilityStatus.FULL_AVAILABLE,
                max_items=rail_item_cap,
                prefer_specials=False,
            ),
        ),
    ]

    show_rail_titles: dict[ShowId, tuple[str, str]] = {
        "mudo": ("무한도전 대표 아카이브", "MBC 616화 중 핵심 특집·가요제·무한상사 엄선"),
        "1n2d": ("1박 2일 시즌 1 레전드 여정", "KBS 팔도 유람과 복불복 야생 명작"),
        "great_escape": ("대탈출 시즌 1~4 전편 아크", "디글 100~150분 풀스토리 정주행"),
        "earth_arcade": ("뿅뿅 지구오락실 & 뛰뛰빵빵", "채널십오야 무삭제 완편과 S1~S3 하이라이트"),
        "njttw": ("신서유기 시즌 1~8 전집", "인물 퀴즈·기상 미션·드래곤볼 레전드"),
        "running_man": ("런닝맨 7012 & 레전드 특집", "초능력전·유임스본드·해외 원정 큐레이션"),
    }
    for sid in SHOW_IDS:
        r_title, r_sub = show_rail_titles[sid]
        b = bundles[sid]
        ep_map = {ep.episode_id: ep for ep in b["episodes"]}
        items: list[HubSummaryUnit] = []
        for sp in b["specials"]:
            if sp.availability_status.value in PLAYABLE_STATUSES and sp.thumbnail_url:
                items.append(_unit_from_special(sp, ep_map))
            if len(items) >= rail_item_cap:
                break
        if len(items) < rail_item_cap:
            for ep in b["episodes"]:
                if _is_playable_ep(ep) and ep.thumbnail_url:
                    items.append(_unit_from_episode(ep))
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

    # Balanced lightweight random_pool across all 6 shows
    random_pool: list[HubRandomCard] = []
    for sid in SHOW_IDS:
        b = bundles[sid]
        ep_map = {ep.episode_id: ep for ep in b["episodes"]}
        cards_for_show: list[HubRandomCard] = []
        # Include playable specials first (spaced) then playable episodes
        playable_sps = [
            sp for sp in b["specials"] if sp.availability_status.value in PLAYABLE_STATUSES and sp.thumbnail_url
        ]
        playable_eps = [ep for ep in b["episodes"] if _is_playable_ep(ep) and ep.thumbnail_url]

        sp_quota = min(len(playable_sps), max(10, random_per_show_cap // 3))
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
        top10_units=top10_units[:10],
        themed_rails=themed_rails,
        random_pool=random_pool,
        atlas_overview=atlas_overview,
    )


def _mirror_data_to_web_public(data_dir: Path, web_public_dir: Path) -> None:
    if web_public_dir.exists():
        # Remove any stale json files in web_public_dir not present in data_dir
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
        "great_escape": build_great_escape(skip_crawl=skip_crawl, probe_thumbnails_live=probe_thumbnails_live),
        "earth_arcade": build_earth_arcade(skip_crawl=skip_crawl, probe_thumbnails_live=probe_thumbnails_live),
        "njttw": build_njttw(skip_crawl=skip_crawl, probe_thumbnails_live=probe_thumbnails_live),
        "running_man": build_running_man(skip_crawl=skip_crawl, probe_thumbnails_live=probe_thumbnails_live),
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

    # Enforce bundle size budget deterministically
    hub_index: HubIndex | None = None
    compact_hub = False
    for random_cap, rail_cap in ((60, 16), (40, 12), (30, 10), (20, 8)):
        candidate_hub = _build_hub_index(bundles, random_per_show_cap=random_cap, rail_item_cap=rail_cap)
        shows_bytes = len(json.dumps(shows_payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8"))
        hub_pretty = json.dumps(candidate_hub.model_dump(mode="json"), ensure_ascii=False, indent=2).encode("utf-8")
        if shows_bytes + len(hub_pretty) <= TARGET_BUNDLE_BYTES:
            hub_index = candidate_hub
            compact_hub = False
            break
        hub_compact = json.dumps(candidate_hub.model_dump(mode="json"), ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        if shows_bytes + len(hub_compact) <= TARGET_BUNDLE_BYTES:
            hub_index = candidate_hub
            compact_hub = True
            break
        hub_index = candidate_hub
        compact_hub = True

    assert hub_index is not None

    _write_json_atomic(out_dir / "shows.json", shows_payload, compact=compact_hub)
    _write_json_atomic(out_dir / "hub_index.json", hub_index.model_dump(mode="json"), compact=compact_hub)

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
        total_shows=6,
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
    unified_cov_path = tree_dir / "unified_coverage.json"

    for p in (shows_path, hub_path, unified_cov_path):
        if not p.exists():
            raise FileNotFoundError(f"Missing required Tier-1 file: {p}")

    bundle_bytes = shows_path.stat().st_size + hub_path.stat().st_size
    if bundle_bytes >= MAX_BUNDLE_BYTES:
        raise ValueError(
            f"Bundle size limit exceeded in {tree_dir}: shows.json + hub_index.json = "
            f"{bundle_bytes} bytes (limit < {MAX_BUNDLE_BYTES})"
        )

    shows_meta = [ShowMeta.model_validate(x) for x in json.loads(shows_path.read_text(encoding="utf-8"))]
    if {m.show_id for m in shows_meta} != set(SHOW_IDS):
        raise ValueError(f"shows.json missing shows: {[m.show_id for m in shows_meta]}")

    hub = HubIndex.model_validate(json.loads(hub_path.read_text(encoding="utf-8")))
    unified_cov = UnifiedCoverageReport.model_validate(json.loads(unified_cov_path.read_text(encoding="utf-8")))

    if unified_cov.overall_thumbnail_probe.mq_count != 0:
        raise ValueError(f"mq_count must be 0, got {unified_cov.overall_thumbnail_probe.mq_count}")
    if unified_cov.overall_thumbnail_probe.optimistic_fallback_count != 0:
        raise ValueError(
            f"optimistic_fallback_count must be 0, got {unified_cov.overall_thumbnail_probe.optimistic_fallback_count}"
        )

    show_summaries: dict[str, Any] = {}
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

        # Show-specific SPEC.md §8 quantitative gates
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

        show_summaries[sid] = {
            "episodes": len(eps),
            "specials": len(sps),
            "eras": len(eras),
            "playlists": len(pls),
            "playable": playable,
            "match_rate_pct": match_rate,
        }

    # Check no mqdefault.jpg in hub_index.json / shows.json
    if "mqdefault.jpg" in shows_path.read_text(encoding="utf-8"):
        raise ValueError(f"Forbidden mqdefault.jpg in {shows_path}")
    if "mqdefault.jpg" in hub_path.read_text(encoding="utf-8"):
        raise ValueError(f"Forbidden mqdefault.jpg in {hub_path}")

    return {
        "bundle_bytes": bundle_bytes,
        "shows_json_bytes": shows_path.stat().st_size,
        "hub_index_json_bytes": hub_path.stat().st_size,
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
