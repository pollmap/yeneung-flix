from __future__ import annotations

import json
import os
import re
import subprocess
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable
from urllib.parse import quote_plus

from pipeline.models import (
    BANNED_BULK_PLAYLIST_IDS,
    OFFICIAL_CHANNEL_IDS_BY_SHOW,
    PLAYABLE_STATUSES,
    AvailabilityStatus,
    CanonicalTier,
    CoverageReport,
    CrossFormatId,
    Episode,
    EpisodeRelations,
    EpisodeYouTubeInfo,
    Era,
    KoSource,
    OntologyTags,
    PlaylistEntry,
    ShowId,
    ShowMeta,
    Special,
    SpecialType,
    ThumbnailProbeStats,
    YouTubePart,
)
from pipeline.probe_thumbnails import resolve_thumbnails_for_ids

CACHE_DIR = Path(__file__).resolve().parent.parent / ".cache" / "youtube"

YOUTUBE_VIDEO_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")

INVALID_TITLE_RE = re.compile(
    r"^\[(?:Private|Deleted|Unavailable)\s+video\]$",
    re.IGNORECASE,
)
LIVE_OR_SHORTS_RE = re.compile(
    r"🔴|라이브\s*스트리밍|스트리밍|리뷰\s*라이브|\[라이브\]|라이브\s*방송|\[LIVE\]|\bLIVE\b|live\s*stream|#\s*shorts\b",
    re.IGNORECASE,
)


def _safe_cache_key(raw: str) -> str:
    return re.sub(r"[^A-Za-z0-9_.\-]", "_", raw)


def run_yt_dlp_flat(
    url: str,
    cache_key: str,
    *,
    skip_crawl: bool = False,
    playlist_end: int | None = None,
    timeout_sec: int = 60,
    max_retries: int = 2,
) -> dict[str, Any] | None:
    """Run `yt-dlp --flat-playlist -J` with disk caching and exponential backoff."""
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cache_path = CACHE_DIR / f"{_safe_cache_key(cache_key)}.json"

    if cache_path.exists():
        try:
            return json.loads(cache_path.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            if skip_crawl:
                return None

    if skip_crawl:
        return None

    cmd = ["yt-dlp", "--flat-playlist", "-J", "--no-warnings"]
    if playlist_end is not None:
        cmd.extend(["--playlist-end", str(playlist_end)])
    cmd.append(url)

    last_error = ""
    for attempt in range(max_retries + 1):
        try:
            proc = subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=timeout_sec,
            )
            if proc.returncode == 0 and proc.stdout.strip():
                payload = json.loads(proc.stdout)
                tmp_path = cache_path.with_suffix(".json.tmp")
                tmp_path.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
                os.replace(tmp_path, cache_path)
                return payload
            last_error = proc.stderr.strip() or f"returncode={proc.returncode}"
        except subprocess.TimeoutExpired:
            last_error = f"timeout after {timeout_sec}s"
        except json.JSONDecodeError as exc:
            last_error = f"invalid json: {exc}"

        if attempt < max_retries:
            time.sleep(2 ** (attempt + 1))

    print(f"[shows.common] WARN failed {cache_key} ({url}): {last_error[:180]}")
    return None


def fetch_single_video_meta(
    video_id: str,
    *,
    skip_crawl: bool = False,
    timeout_sec: int = 30,
    max_retries: int = 2,
) -> dict[str, Any] | None:
    """Fallback single-video metadata query (`yt-dlp -J`) when flat-playlist lacks channel_id or duration."""
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cache_path = CACHE_DIR / f"video_{_safe_cache_key(video_id)}.json"
    if cache_path.exists():
        try:
            return json.loads(cache_path.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            if skip_crawl:
                return None
    if skip_crawl:
        return None

    url = f"https://www.youtube.com/watch?v={video_id}"
    cmd = ["yt-dlp", "-J", "--no-warnings", "--skip-download", url]
    for attempt in range(max_retries + 1):
        try:
            proc = subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=timeout_sec,
            )
            if proc.returncode == 0 and proc.stdout.strip():
                payload = json.loads(proc.stdout)
                slim = {
                    "id": payload.get("id") or video_id,
                    "title": payload.get("title") or "",
                    "channel_id": payload.get("channel_id") or "",
                    "channel": payload.get("channel") or payload.get("uploader") or "",
                    "duration": payload.get("duration"),
                    "upload_date": payload.get("upload_date"),
                }
                tmp_path = cache_path.with_suffix(".json.tmp")
                tmp_path.write_text(json.dumps(slim, ensure_ascii=False), encoding="utf-8")
                os.replace(tmp_path, cache_path)
                return slim
        except (subprocess.TimeoutExpired, json.JSONDecodeError):
            pass
        if attempt < max_retries:
            time.sleep(2 ** (attempt + 1))
    return None


def crawl_youtube_sources(
    *,
    show_id: ShowId,
    channel_searches: list[tuple[str, str, str, str, int]],
    playlists: list[tuple[str, str, str, str]] | None = None,
    channel_videos_tabs: list[tuple[str, str, str, int]] | None = None,
    skip_crawl: bool = False,
    max_workers: int = 4,
) -> tuple[list[dict[str, Any]], int, int]:
    """
    Crawl official channel searches, playlists, and /videos tabs with disk cache.
    Returns (unique_entries, total_scanned, dedup_removed_total).
    """
    allowed_channels = OFFICIAL_CHANNEL_IDS_BY_SHOW[show_id]
    raw_items: list[dict[str, Any]] = []

    def _run_search(item: tuple[str, str, str, str, int]) -> list[dict[str, Any]]:
        key, ch_id, ch_name, query, limit = item
        if ch_id not in allowed_channels:
            return []
        url = f"https://www.youtube.com/channel/{ch_id}/search?query={quote_plus(query)}"
        payload = run_yt_dlp_flat(url, key, skip_crawl=skip_crawl, playlist_end=limit, timeout_sec=60)
        if not payload:
            return []
        out = []
        for e in payload.get("entries") or []:
            row = dict(e)
            row["channel_id"] = row.get("channel_id") or ch_id
            row["channel"] = row.get("channel") or ch_name
            out.append(row)
        return out

    def _run_playlist(item: tuple[str, str, str, str]) -> list[dict[str, Any]]:
        key, pl_id, ch_id, ch_name = item
        if ch_id not in allowed_channels:
            return []
        url = f"https://www.youtube.com/playlist?list={pl_id}"
        payload = run_yt_dlp_flat(url, key, skip_crawl=skip_crawl, timeout_sec=60)
        if not payload:
            return []
        out = []
        for idx, e in enumerate(payload.get("entries") or [], start=1):
            row = dict(e)
            row["channel_id"] = row.get("channel_id") or ch_id
            row["channel"] = row.get("channel") or ch_name
            row["_source_playlist_id"] = pl_id
            row["_playlist_index"] = idx
            out.append(row)
        return out

    def _run_videos_tab(item: tuple[str, str, str, int]) -> list[dict[str, Any]]:
        key, ch_id, ch_name, limit = item
        if ch_id not in allowed_channels:
            return []
        url = f"https://www.youtube.com/channel/{ch_id}/videos"
        payload = run_yt_dlp_flat(url, key, skip_crawl=skip_crawl, playlist_end=limit, timeout_sec=60)
        if not payload:
            return []
        out = []
        for e in payload.get("entries") or []:
            row = dict(e)
            row["channel_id"] = row.get("channel_id") or ch_id
            row["channel"] = row.get("channel") or ch_name
            out.append(row)
        return out

    with ThreadPoolExecutor(max_workers=max(1, max_workers)) as pool:
        futs = [pool.submit(_run_search, it) for it in channel_searches]
        for pl in (playlists or []):
            futs.append(pool.submit(_run_playlist, pl))
        for vt in (channel_videos_tabs or []):
            futs.append(pool.submit(_run_videos_tab, vt))
        for fut in as_completed(futs):
            raw_items.extend(fut.result())

    total_scanned = len(raw_items)
    by_vid: dict[str, dict[str, Any]] = {}
    dedup_removed = 0
    for row in raw_items:
        vid = str(row.get("id") or "").strip()
        if not vid or len(vid) < 5:
            continue
        if vid in by_vid:
            dedup_removed += 1
            # Preserve duration or playlist info if existing entry missed it
            existing = by_vid[vid]
            if not existing.get("duration") and row.get("duration"):
                existing["duration"] = row["duration"]
            if not existing.get("_source_playlist_id") and row.get("_source_playlist_id"):
                existing["_source_playlist_id"] = row["_source_playlist_id"]
                existing["_playlist_index"] = row.get("_playlist_index")
            continue
        by_vid[vid] = row

    return list(by_vid.values()), total_scanned, dedup_removed


def filter_valid_official_candidates(
    show_id: ShowId,
    entries: list[dict[str, Any]],
    *,
    extra_exclude_re: re.Pattern[str] | None = None,
    skip_crawl: bool = False,
) -> tuple[list[dict[str, Any]], int, int]:
    """
    Filter crawled entries against official channel whitelist, LIVE/Shorts, and invalid titles.
    Returns (valid_entries, excluded_edited_count, excluded_live_or_invalid_count).
    """
    allowed_channels = OFFICIAL_CHANNEL_IDS_BY_SHOW[show_id]
    valid: list[dict[str, Any]] = []
    excluded_edited = 0
    excluded_live_or_invalid = 0

    for raw in entries:
        vid = str(raw.get("id") or "").strip()
        title = str(raw.get("title") or "").strip()
        ch_id = str(raw.get("channel_id") or "").strip()
        dur = raw.get("duration")
        url_field = str(raw.get("url") or "")
        entry_type = str(raw.get("_type") or "")

        if not YOUTUBE_VIDEO_ID_RE.match(vid) or entry_type == "playlist":
            excluded_live_or_invalid += 1
            continue
        if INVALID_TITLE_RE.match(title) or not title:
            excluded_live_or_invalid += 1
            continue
        if "/shorts/" in url_field or LIVE_OR_SHORTS_RE.search(title):
            excluded_live_or_invalid += 1
            continue
        if raw.get("live_status") in ("is_live", "is_upcoming") or raw.get("is_live") is True:
            excluded_live_or_invalid += 1
            continue

        # Fallback if channel_id or duration missing
        if (not ch_id or dur is None) and not skip_crawl:
            meta = fetch_single_video_meta(vid, skip_crawl=skip_crawl)
            if meta:
                ch_id = meta.get("channel_id") or ch_id
                if dur is None:
                    dur = meta.get("duration")
                if not raw.get("channel") and meta.get("channel"):
                    raw["channel"] = meta["channel"]

        if ch_id not in allowed_channels:
            excluded_live_or_invalid += 1
            continue

        dur_sec = int(dur) if isinstance(dur, (int, float)) and dur >= 0 else 0
        if dur_sec < 90:
            excluded_live_or_invalid += 1
            continue

        if extra_exclude_re and extra_exclude_re.search(title):
            excluded_edited += 1
            continue

        row = dict(raw)
        row["channel_id"] = ch_id
        row["channel_name"] = str(raw.get("channel") or "공식 채널").strip()
        row["duration_sec"] = dur_sec
        valid.append(row)

    return valid, excluded_edited, excluded_live_or_invalid


def classify_candidate_tier(
    duration_sec: int,
    *,
    is_full_uncut: bool = False,
    is_segmented_part: bool = False,
) -> CanonicalTier:
    if is_full_uncut and duration_sec >= 2400:
        return CanonicalTier.ORIGINAL_SINGLE_FULL
    if is_segmented_part and duration_sec >= 120:
        return CanonicalTier.ORIGINAL_SEGMENTED_PLAYLIST
    if duration_sec >= 2400:
        return CanonicalTier.OFFICIAL_EPISODE_COMPILATION
    if duration_sec >= 600:
        return CanonicalTier.OFFICIAL_EPISODE_HIGHLIGHT
    return CanonicalTier.EDITED_HIGHLIGHT


def status_and_tier_from_parts(parts: list[YouTubePart]) -> tuple[AvailabilityStatus, CanonicalTier]:
    if not parts:
        return AvailabilityStatus.UNAVAILABLE_ON_YOUTUBE, CanonicalTier.UNAVAILABLE

    tiers = {p.tier for p in parts}
    if CanonicalTier.ORIGINAL_SINGLE_FULL in tiers:
        return AvailabilityStatus.FULL_AVAILABLE, CanonicalTier.ORIGINAL_SINGLE_FULL
    if CanonicalTier.ORIGINAL_FULL_PART in tiers:
        return AvailabilityStatus.FULL_AVAILABLE, CanonicalTier.ORIGINAL_FULL_PART
    if CanonicalTier.ORIGINAL_SEGMENTED_PLAYLIST in tiers:
        total_dur = sum(p.duration_sec for p in parts)
        if len(parts) >= 2 and total_dur >= 1800:
            return AvailabilityStatus.SEGMENTED_ONLY, CanonicalTier.ORIGINAL_SEGMENTED_PLAYLIST
        # Fallback: only >= 600s parts may form an official highlight/compilation
        long_parts = [p for p in parts if p.duration_sec >= 600]
        if long_parts:
            long_dur = sum(p.duration_sec for p in long_parts)
            if long_dur >= 2400:
                return AvailabilityStatus.OFFICIAL_COMPILATION, CanonicalTier.OFFICIAL_EPISODE_COMPILATION
            return AvailabilityStatus.OFFICIAL_HIGHLIGHT, CanonicalTier.OFFICIAL_EPISODE_HIGHLIGHT
        return AvailabilityStatus.UNAVAILABLE_ON_YOUTUBE, CanonicalTier.UNAVAILABLE
    if CanonicalTier.OFFICIAL_EPISODE_COMPILATION in tiers:
        return AvailabilityStatus.OFFICIAL_COMPILATION, CanonicalTier.OFFICIAL_EPISODE_COMPILATION
    if CanonicalTier.OFFICIAL_EPISODE_HIGHLIGHT in tiers:
        return AvailabilityStatus.OFFICIAL_HIGHLIGHT, CanonicalTier.OFFICIAL_EPISODE_HIGHLIGHT
    return AvailabilityStatus.UNAVAILABLE_ON_YOUTUBE, CanonicalTier.UNAVAILABLE


def finalize_episodes_and_specials_with_thumbnails(
    *,
    show_id: ShowId,
    episodes_draft: list[dict[str, Any]],
    specials_draft: list[dict[str, Any]],
    eras_draft: list[dict[str, Any]],
    matched_parts_by_ep: dict[str, list[dict[str, Any]]],
    playlists_draft: list[PlaylistEntry] | None = None,
    total_scanned: int = 0,
    unique_catalog_videos: int = 0,
    dedup_removed_total: int = 0,
    excluded_edited_count: int = 0,
    excluded_live_or_invalid_count: int = 0,
    probe_thumbnails_live: bool = True,
) -> dict[str, Any]:
    """
    Live-probe all matched video thumbnails, reject failed parts cleanly,
    recompute Episode and Special availability/duration (deduped by video_id for shared arcs),
    and validate every record with Pydantic v2.
    """
    all_vids = {
        str(p["video_id"])
        for parts in matched_parts_by_ep.values()
        for p in parts
        if p.get("video_id")
    }
    resolved_thumbs, probe_stats = resolve_thumbnails_for_ids(
        all_vids,
        allow_network=probe_thumbnails_live,
    )

    episodes: list[Episode] = []
    ep_by_id: dict[str, Episode] = {}

    for draft in episodes_draft:
        ep_id = draft["episode_id"]
        raw_parts = matched_parts_by_ep.get(ep_id) or []
        valid_parts: list[YouTubePart] = []
        seen_vids: set[str] = set()
        for idx, rp in enumerate(raw_parts, start=1):
            vid = str(rp["video_id"])
            if vid in seen_vids:
                continue
            thumb_info = resolved_thumbs.get(vid)
            if not thumb_info or not thumb_info.get("verified_live"):
                continue
            seen_vids.add(vid)
            valid_parts.append(
                YouTubePart(
                    video_id=vid,
                    part_index=len(valid_parts) + 1,
                    special_playlist_index=rp.get("special_playlist_index"),
                    title=rp["title"],
                    channel_id=rp["channel_id"],
                    channel_name=rp["channel_name"],
                    duration_sec=int(rp["duration_sec"]),
                    tier=CanonicalTier(rp["tier"]),
                    match_confidence=float(rp.get("match_confidence", 0.85)),
                    match_reason=str(rp.get("match_reason", "official_channel_match")),
                    thumbnail_url=thumb_info["thumbnail_url"],
                    hq_thumbnail_url=thumb_info["hq_thumbnail_url"],
                )
            )

        status, canonical_tier = status_and_tier_from_parts(valid_parts)
        if status == AvailabilityStatus.UNAVAILABLE_ON_YOUTUBE:
            valid_parts = []
        elif status == AvailabilityStatus.SEGMENTED_ONLY:
            if len(valid_parts) < 2 or sum(p.duration_sec for p in valid_parts) < 1800:
                valid_parts = []
                status = AvailabilityStatus.UNAVAILABLE_ON_YOUTUBE
                canonical_tier = CanonicalTier.UNAVAILABLE
        else:
            # Non-segmented episodes must never retain < 600s parts
            long_parts = [p for p in valid_parts if p.duration_sec >= 600]
            if not long_parts:
                valid_parts = []
                status = AvailabilityStatus.UNAVAILABLE_ON_YOUTUBE
                canonical_tier = CanonicalTier.UNAVAILABLE
            else:
                if len(long_parts) != len(valid_parts) or any(
                    p.tier == CanonicalTier.ORIGINAL_SEGMENTED_PLAYLIST for p in long_parts
                ):
                    valid_parts = [
                        p.model_copy(
                            update={
                                "part_index": idx,
                                "tier": (
                                    canonical_tier
                                    if p.tier == CanonicalTier.ORIGINAL_SEGMENTED_PLAYLIST
                                    else p.tier
                                ),
                            }
                        )
                        for idx, p in enumerate(long_parts, start=1)
                    ]

        ep_thumb = valid_parts[0].thumbnail_url if valid_parts else None
        ep_hq_thumb = valid_parts[0].hq_thumbnail_url if valid_parts else None

        ep_pl_id = draft.get("episode_playlist_id")
        sp_pl_id = draft.get("special_playlist_id")
        if ep_pl_id in BANNED_BULK_PLAYLIST_IDS:
            ep_pl_id = None
        if sp_pl_id in BANNED_BULK_PLAYLIST_IDS:
            sp_pl_id = None
        if ep_pl_id and sp_pl_id and ep_pl_id == sp_pl_id:
            ep_pl_id = None

        ep = Episode(
            show_id=show_id,
            episode_id=ep_id,
            global_number=draft["global_number"],
            era_id=draft["era_id"],
            season_number=draft["season_number"],
            season_label=draft["season_label"],
            episode_number=draft["episode_number"],
            air_date=draft["air_date"],
            title_ko=draft["title_ko"],
            title_en=draft.get("title_en", ""),
            ko_source=KoSource(draft.get("ko_source", KoSource.CURATED_KO)),
            special_id=draft.get("special_id"),
            synopsis_ko=draft["synopsis_ko"],
            synopsis_en=draft.get("synopsis_en", ""),
            filming_locations=draft.get("filming_locations") or [],
            cast_members=draft.get("cast_members") or [],
            guests=[g for g in (draft.get("guests") or []) if g not in set(draft.get("cast_members") or [])],
            runtime_min_est=int(draft.get("runtime_min_est", 70)),
            ontology=OntologyTags.model_validate(draft["ontology"]),
            cross_formats=[CrossFormatId(cf) for cf in draft["cross_formats"]],
            relations=EpisodeRelations.model_validate(draft["relations"]),
            thumbnail_url=ep_thumb,
            hq_thumbnail_url=ep_hq_thumb,
            sub_themes=draft.get("sub_themes") or [],
            signature_moment_ko=draft.get("signature_moment_ko"),
            youtube=EpisodeYouTubeInfo(
                availability_status=status,
                canonical_tier=canonical_tier,
                episode_playlist_id=ep_pl_id,
                special_playlist_id=sp_pl_id,
                parts=valid_parts,
                dedup_removed_count=int(draft.get("dedup_removed_count", 0)),
            ),
        )
        episodes.append(ep)
        ep_by_id[ep_id] = ep

    # Build Specials with video_id-level deduplication for shared compilations!
    specials: list[Special] = []
    for sp_d in specials_draft:
        ep_ids = list(sp_d["episode_ids"])
        sp_eps = [ep_by_id[eid] for eid in ep_ids if eid in ep_by_id]
        unique_parts_by_vid: dict[str, YouTubePart] = {}
        preview_thumbs: list[str] = []
        preview_hq_thumbs: list[str] = []
        seen_thumb_urls: set[str] = set()

        for ep in sp_eps:
            for p in ep.youtube.parts:
                if p.video_id not in unique_parts_by_vid:
                    unique_parts_by_vid[p.video_id] = p
                if p.thumbnail_url and p.thumbnail_url not in seen_thumb_urls:
                    seen_thumb_urls.add(p.thumbnail_url)
                    preview_thumbs.append(p.thumbnail_url)
                    preview_hq_thumbs.append(p.hq_thumbnail_url or p.thumbnail_url)

        total_dur_sec = sum(p.duration_sec for p in unique_parts_by_vid.values())
        total_orig_parts = len(unique_parts_by_vid)

        playable_eps = [ep for ep in sp_eps if ep.youtube.availability_status.value in PLAYABLE_STATUSES]
        if not playable_eps:
            sp_status = AvailabilityStatus.UNAVAILABLE_ON_YOUTUBE
        else:
            statuses = [ep.youtube.availability_status for ep in playable_eps]
            if all(s == AvailabilityStatus.FULL_AVAILABLE for s in statuses) and len(playable_eps) == len(sp_eps):
                sp_status = AvailabilityStatus.FULL_AVAILABLE
            elif AvailabilityStatus.OFFICIAL_COMPILATION in statuses:
                sp_status = AvailabilityStatus.OFFICIAL_COMPILATION
            elif AvailabilityStatus.FULL_AVAILABLE in statuses:
                sp_status = AvailabilityStatus.FULL_AVAILABLE
            elif AvailabilityStatus.SEGMENTED_ONLY in statuses:
                sp_status = AvailabilityStatus.SEGMENTED_ONLY
            elif AvailabilityStatus.OFFICIAL_HIGHLIGHT in statuses:
                sp_status = AvailabilityStatus.OFFICIAL_HIGHLIGHT
            else:
                sp_status = AvailabilityStatus.PARTIAL_AVAILABLE

        pl_id = sp_d.get("playlist_id")
        if pl_id in BANNED_BULK_PLAYLIST_IDS:
            pl_id = None

        sp = Special(
            show_id=show_id,
            special_id=sp_d["special_id"],
            title_ko=sp_d["title_ko"],
            summary_ko=sp_d["summary_ko"],
            era_id=sp_d["era_id"],
            episode_ids=ep_ids,
            episode_count=len(ep_ids),
            start_date=sp_d["start_date"],
            end_date=sp_d["end_date"],
            ontology=OntologyTags.model_validate(sp_d["ontology"]),
            cross_formats=[CrossFormatId(cf) for cf in sp_d["cross_formats"]],
            playlist_id=pl_id,
            availability_status=sp_status,
            total_original_parts=total_orig_parts,
            total_duration_sec=total_dur_sec,
            thumbnail_url=preview_thumbs[0] if preview_thumbs else None,
            preview_thumbnails=preview_thumbs[:4],
            preview_hq_thumbnails=preview_hq_thumbs[:4],
            special_type=SpecialType(
                sp_d.get("special_type")
                or (SpecialType.MULTI_ARC if len(ep_ids) >= 2 else SpecialType.SINGLE_CLASSIC)
            ),
            entry_episode_id=sp_d.get("entry_episode_id") or ep_ids[0],
            co_aired_special_ids=sp_d.get("co_aired_special_ids") or [],
            series_group_id=sp_d.get("series_group_id"),
            series_group_label=sp_d.get("series_group_label"),
            sub_themes=sp_d.get("sub_themes") or [],
            signature_quotes=sp_d.get("signature_quotes") or [],
            related_special_ids=sp_d.get("related_special_ids") or [],
            sequel_special_ids=sp_d.get("sequel_special_ids") or [],
            sub_arc_chapters=sp_d.get("sub_arc_chapters") or [],
        )
        specials.append(sp)

    eras = [Era.model_validate({**era, "show_id": show_id}) for era in eras_draft]
    playlists = list(playlists_draft or [])

    status_counts = {s: 0 for s in AvailabilityStatus}
    tier_counts = {t: 0 for t in CanonicalTier}
    ko_counts = {k: 0 for k in KoSource}
    unmatched_ids: list[str] = []

    for ep in episodes:
        status_counts[ep.youtube.availability_status] += 1
        tier_counts[ep.youtube.canonical_tier] += 1
        ko_counts[ep.ko_source] += 1
        if ep.youtube.availability_status == AvailabilityStatus.UNAVAILABLE_ON_YOUTUBE:
            unmatched_ids.append(ep.episode_id)

    coverage_report = CoverageReport(
        generated_at=datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        total_episodes=len(episodes),
        status_counts=status_counts,
        tier_counts=tier_counts,
        total_youtube_videos_scanned=total_scanned,
        unique_catalog_videos=unique_catalog_videos,
        dedup_removed_total=dedup_removed_total,
        excluded_edited_count=excluded_edited_count,
        excluded_live_or_invalid_count=excluded_live_or_invalid_count,
        unmatched_episode_ids=unmatched_ids,
        ko_source_counts=ko_counts,
        thumbnail_probe_stats=probe_stats,
    )

    return {
        "episodes": episodes,
        "specials": specials,
        "eras": eras,
        "playlists": playlists,
        "coverage_report": coverage_report,
    }
