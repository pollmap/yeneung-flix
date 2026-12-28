from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from pipeline.models import (
    PLAYABLE_STATUSES,
    AvailabilityStatus,
    CoverageReport,
    CrossFormatId,
    Episode,
    Era,
    PlaylistEntry,
    ShowId,
    ShowMeta,
    Special,
    ThumbnailProbeStats,
)

DEFAULT_MUDO_DATA_DIR = Path(r"C:\Users\lch68\Desktop\mudo-archive\data")
DEFAULT_1N2D_DATA_DIR = Path(r"C:\Users\lch68\Desktop\1n2d-archive\data")

MUDO_FORMAT_TO_CROSS: dict[str, CrossFormatId] = {
    "chase": CrossFormatId.CHASE_MYSTERY,
    "travel_variety": CrossFormatId.TRAVEL_SURVIVAL,
    "music_festival": CrossFormatId.MUSIC_FESTIVAL,
    "sitcom_skit": CrossFormatId.SKIT_OFFICE,
    "long_project": CrossFormatId.LONG_CHALLENGE,
    "physical_challenge": CrossFormatId.LONG_CHALLENGE,
    "calendar_annual": CrossFormatId.LONG_CHALLENGE,
    "talk_studio": CrossFormatId.TALK_SPECIAL,
    "documentary_empathy": CrossFormatId.TALK_SPECIAL,
}

ONETWOD_FORMAT_TO_CROSS: dict[str, CrossFormatId] = {
    "bokbulbok_survival": CrossFormatId.TRAVEL_SURVIVAL,
    "island_remote": CrossFormatId.TRAVEL_SURVIVAL,
    "city_nationwide": CrossFormatId.TRAVEL_SURVIVAL,
    "food_harvest": CrossFormatId.TRAVEL_SURVIVAL,
    "culture_documentary": CrossFormatId.TRAVEL_SURVIVAL,
    "race_chase": CrossFormatId.CHASE_MYSTERY,
    "viewer_guest": CrossFormatId.TALK_SPECIAL,
    "festival_annual": CrossFormatId.TALK_SPECIAL,
}


def map_formats_to_cross(
    formats: list[str],
    mapping: dict[str, CrossFormatId],
    default: CrossFormatId,
) -> list[CrossFormatId]:
    out: list[CrossFormatId] = []
    seen: set[CrossFormatId] = set()
    for fmt in formats:
        cf = mapping.get(fmt)
        if cf is not None and cf not in seen:
            seen.add(cf)
            out.append(cf)
    if not out:
        out.append(default)
    return out


def _read_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def _clean_guests(cast_members: list[str], guests: list[str]) -> list[str]:
    cast_set = set(cast_members)
    return [g for g in guests if g not in cast_set]


def _extract_axis_labels(ontology_raw: dict[str, Any], axis_name: str) -> dict[str, str]:
    items = (ontology_raw.get("axes") or {}).get(axis_name) or []
    return {str(item["id"]): str(item["label_ko"]) for item in items if "id" in item and "label_ko" in item}


def _assert_no_mq(obj: Any, context: str) -> None:
    serialized = json.dumps(obj, ensure_ascii=False)
    if "mqdefault.jpg" in serialized:
        raise ValueError(f"mqdefault.jpg detected during read-only import of {context}")


def import_show_from_archive(
    show_id: ShowId,
    source_dir: Path,
    *,
    format_mapping: dict[str, CrossFormatId],
    default_cross_format: CrossFormatId,
    meta_config: dict[str, Any],
) -> dict[str, Any]:
    """
    Lossless read-only import of an existing archive (mudo or 1n2d).
    Never writes to source_dir.
    """
    if not source_dir.exists():
        raise FileNotFoundError(f"Archive data directory does not exist: {source_dir}")

    raw_episodes = _read_json(source_dir / "episodes.json")
    raw_specials = _read_json(source_dir / "specials.json")
    raw_eras = _read_json(source_dir / "eras.json")
    raw_playlists = _read_json(source_dir / "playlists.json")
    raw_cov = _read_json(source_dir / "coverage_report.json")
    raw_ontology = _read_json(source_dir / "ontology.json")

    _assert_no_mq(raw_episodes, f"{show_id}/episodes.json")
    _assert_no_mq(raw_specials, f"{show_id}/specials.json")

    episodes: list[Episode] = []
    for raw_ep in raw_episodes:
        ep_dict = dict(raw_ep)
        ep_dict["show_id"] = show_id
        ep_dict["guests"] = _clean_guests(
            list(ep_dict.get("cast_members") or []),
            list(ep_dict.get("guests") or []),
        )
        formats = list((ep_dict.get("ontology") or {}).get("format") or [])
        ep_dict["cross_formats"] = [
            cf.value for cf in map_formats_to_cross(formats, format_mapping, default_cross_format)
        ]
        episodes.append(Episode.model_validate(ep_dict))

    specials: list[Special] = []
    for raw_sp in raw_specials:
        sp_dict = dict(raw_sp)
        sp_dict["show_id"] = show_id
        formats = list((sp_dict.get("ontology") or {}).get("format") or [])
        sp_dict["cross_formats"] = [
            cf.value for cf in map_formats_to_cross(formats, format_mapping, default_cross_format)
        ]
        specials.append(Special.model_validate(sp_dict))

    eras: list[Era] = []
    for raw_era in raw_eras:
        era_dict = dict(raw_era)
        era_dict["show_id"] = show_id
        eras.append(Era.model_validate(era_dict))

    playlists = [PlaylistEntry.model_validate(pl) for pl in raw_playlists]

    cov_dict = dict(raw_cov)
    tps = dict(cov_dict.get("thumbnail_probe_stats") or {})
    if "rejected_count" not in tps:
        tps["rejected_count"] = 0
    tps["optimistic_fallback_count"] = 0
    tps["mq_count"] = 0
    cov_dict["thumbnail_probe_stats"] = ThumbnailProbeStats.model_validate(tps).model_dump(mode="json")
    coverage_report = CoverageReport.model_validate(cov_dict)

    playable_count = sum(
        1 for ep in episodes if ep.youtube.availability_status.value in PLAYABLE_STATUSES
    )
    full_or_comp_count = sum(
        1
        for ep in episodes
        if ep.youtube.availability_status
        in (AvailabilityStatus.FULL_AVAILABLE, AvailabilityStatus.OFFICIAL_COMPILATION)
    )

    show_meta = ShowMeta(
        show_id=show_id,
        title_ko=meta_config["title_ko"],
        short_title=meta_config["short_title"],
        network=meta_config["network"],
        years_label=meta_config["years_label"],
        accent_color=meta_config["accent_color"],
        logo_path=f"brand/{show_id}.png",
        episode_count=len(episodes),
        special_count=len(specials),
        playable_count=playable_count,
        full_or_compilation_count=full_or_comp_count,
        summary_ko=meta_config["summary_ko"],
        signature_cast=meta_config["signature_cast"],
        default_tier_note_ko=meta_config["default_tier_note_ko"],
        format_labels=_extract_axis_labels(raw_ontology, "format"),
        mood_labels=_extract_axis_labels(raw_ontology, "mood"),
        theme_labels=_extract_axis_labels(raw_ontology, "themes"),
    )

    return {
        "show_meta": show_meta,
        "episodes": episodes,
        "specials": specials,
        "eras": eras,
        "playlists": playlists,
        "coverage_report": coverage_report,
    }


def import_mudo(source_dir: Path = DEFAULT_MUDO_DATA_DIR) -> dict[str, Any]:
    data = import_show_from_archive(
        "mudo",
        source_dir,
        format_mapping=MUDO_FORMAT_TO_CROSS,
        default_cross_format=CrossFormatId.LONG_CHALLENGE,
        meta_config={
            "title_ko": "무한도전",
            "short_title": "무한도전",
            "network": "MBC",
            "years_label": "2005–2018",
            "accent_color": "#E50914",
            "summary_ko": "대한민국 리얼 버라이어티의 기준을 세운 MBC 대표 예능 616화·292특집 아카이브입니다.",
            "signature_cast": ["유재석", "박명수", "정준하", "정형돈", "노홍철", "하하", "길"],
            "default_tier_note_ko": "MBC 공식 채널(올끌·옛드·MBCentertainment) 원편·분할 재생목록 중심 연결",
        },
    )
    if len(data["episodes"]) != 616:
        raise ValueError(f"Expected 616 mudo episodes, got {len(data['episodes'])}")
    if len(data["specials"]) != 292:
        raise ValueError(f"Expected 292 mudo specials, got {len(data['specials'])}")
    if len(data["playlists"]) != 304:
        raise ValueError(f"Expected 304 mudo playlists, got {len(data['playlists'])}")
    if data["show_meta"].playable_count < 613:
        raise ValueError(f"Expected >= 613 playable mudo episodes, got {data['show_meta'].playable_count}")
    return data


def import_1n2d(source_dir: Path = DEFAULT_1N2D_DATA_DIR) -> dict[str, Any]:
    data = import_show_from_archive(
        "1n2d",
        source_dir,
        format_mapping=ONETWOD_FORMAT_TO_CROSS,
        default_cross_format=CrossFormatId.TRAVEL_SURVIVAL,
        meta_config={
            "title_ko": "1박 2일 시즌 1",
            "short_title": "1박 2일 S1",
            "network": "KBS",
            "years_label": "2007–2012",
            "accent_color": "#2E86AB",
            "summary_ko": "전국 팔도를 누비며 복불복과 야생 리얼 버라이어티를 정립한 KBS 시즌 1 232화·109여행 아카이브입니다.",
            "signature_cast": ["강호동", "이수근", "은지원", "김종민", "이승기", "김C", "MC몽"],
            "default_tier_note_ko": "KBS Entertain·깔깔티비 공식 완편 및 회차 합본 100% 연결",
        },
    )
    if len(data["episodes"]) != 232:
        raise ValueError(f"Expected 232 1n2d episodes, got {len(data['episodes'])}")
    if len(data["specials"]) != 109:
        raise ValueError(f"Expected 109 1n2d specials, got {len(data['specials'])}")
    if len(data["eras"]) != 6:
        raise ValueError(f"Expected 6 1n2d eras, got {len(data['eras'])}")
    if data["show_meta"].playable_count < 232:
        raise ValueError(f"Expected 232 playable 1n2d episodes, got {data['show_meta'].playable_count}")
    return data


def import_all_existing(
    mudo_dir: Path = DEFAULT_MUDO_DATA_DIR,
    onetwod_dir: Path = DEFAULT_1N2D_DATA_DIR,
) -> dict[ShowId, dict[str, Any]]:
    return {
        "mudo": import_mudo(mudo_dir),
        "1n2d": import_1n2d(onetwod_dir),
    }
