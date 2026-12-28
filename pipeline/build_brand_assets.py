"""Deterministic PIL generator for YENEUNGFLIX brand logos, app icons, favicons, and OG banner.

Builds all brand assets directly from the 12 official show logos in ``web/public/brand/``
without modifying any of the 12 source show logo files.
"""

from __future__ import annotations

import os
from pathlib import Path
from typing import Dict, List, Tuple

from PIL import Image, ImageDraw, ImageFilter, ImageFont

REPO_ROOT = Path(__file__).resolve().parent.parent
WEB_PUBLIC = REPO_ROOT / "web" / "public"
BRAND_DIR = WEB_PUBLIC / "brand"
ICONS_DIR = WEB_PUBLIC / "icons"

ROW1_SHOWS: Tuple[str, ...] = (
    "mudo",
    "1n2d",
    "running_man",
    "great_escape",
    "the_genius",
    "crime_scene",
)

ROW2_SHOWS: Tuple[str, ...] = (
    "njttw",
    "kangs_kitchen",
    "earth_arcade",
    "game_caterers",
    "you_quiz",
    "knowing_bros",
)

SHOW_ORDER: Tuple[str, ...] = ROW1_SHOWS + ROW2_SHOWS

# Canonical 12-show accent colors (SPEC Section 1.2)
SHOW_ACCENTS: Dict[str, str] = {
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

BG_DARK = (20, 20, 20, 255)  # #141414
CRIMSON = (229, 9, 20, 255)  # #E50914
INK_PRIMARY = (245, 242, 235, 255)  # #F5F2EB
INK_MUTED = (182, 178, 170, 255)


def _hex_to_rgba(hex_color: str, alpha: int = 255) -> Tuple[int, int, int, int]:
    h = hex_color.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), alpha)


def _load_trimmed_logo(show_id: str) -> Image.Image:
    path = BRAND_DIR / f"{show_id}.png"
    if not path.exists():
        raise FileNotFoundError(f"Missing official source logo: {path}")
    img = Image.open(path).convert("RGBA")
    bbox = img.getbbox()
    if bbox is not None:
        img = img.crop(bbox)
    return img


def _scale_to_height(img: Image.Image, target_h: int) -> Image.Image:
    w, h = img.size
    target_w = max(1, round(w * target_h / h))
    return img.resize((target_w, target_h), Image.Resampling.LANCZOS)


def _render_layer_with_halo(
    layer: Image.Image,
    halo_filter_size: int = 9,
    halo_color: Tuple[int, int, int, int] = BG_DARK,
    shadow_blur: float = 2.0,
    shadow_offset: Tuple[int, int] = (0, 2),
    shadow_alpha: int = 235,
) -> Tuple[Image.Image, int]:
    """Return ``(composited_halo_shadow_layer, pad)`` with dilated dark contour & drop shadow strictly behind ``layer``."""
    pad = halo_filter_size + int(shadow_blur * 3) + max(abs(shadow_offset[0]), abs(shadow_offset[1])) + 4
    w, h = layer.size
    cw, ch = w + pad * 2, h + pad * 2

    padded_alpha = Image.new("L", (cw, ch), 0)
    padded_alpha.paste(layer.getchannel("A"), (pad, pad))

    # Subtle dark drop shadow strictly behind halo
    shadow_alpha_mask = padded_alpha.filter(ImageFilter.MaxFilter(max(3, halo_filter_size - 2)))
    if shadow_blur > 0:
        shadow_alpha_mask = shadow_alpha_mask.filter(ImageFilter.GaussianBlur(shadow_blur))
    shadow_alpha_mask = shadow_alpha_mask.point(lambda a: round(a * shadow_alpha / 255))
    shadow_layer = Image.new("RGBA", (cw, ch), (10, 10, 10, 0))
    shadow_layer.putalpha(shadow_alpha_mask)

    # Dilated #141414 halo contour
    dilated_alpha = padded_alpha.filter(ImageFilter.MaxFilter(halo_filter_size))
    dilated_alpha = dilated_alpha.filter(ImageFilter.GaussianBlur(0.7))
    halo_layer = Image.new("RGBA", (cw, ch), halo_color[:3] + (0,))
    halo_layer.putalpha(dilated_alpha)

    out = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    if shadow_offset != (0, 0):
        shifted_shadow = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        shifted_shadow.alpha_composite(shadow_layer, dest=shadow_offset)
        out.alpha_composite(shifted_shadow)
    else:
        out.alpha_composite(shadow_layer)
    out.alpha_composite(halo_layer)
    out.alpha_composite(layer, dest=(pad, pad))
    return out, pad


def _build_row_strip(
    show_ids: Tuple[str, ...],
    optical_heights_px: Dict[str, int],
    overlap_after: Dict[str, float],
    y_offsets_px: Dict[str, int],
    halo_filter_size: int = 9,
    shadow_blur: float = 2.0,
) -> Image.Image:
    """Compose a single horizontal row of overlapping official logos."""
    tmp_w = 3400
    tmp_h = 440
    tmp = Image.new("RGBA", (tmp_w, tmp_h), (0, 0, 0, 0))

    cursor_x = 120
    center_y = tmp_h // 2
    for idx, show_id in enumerate(show_ids):
        raw = _load_trimmed_logo(show_id)
        layer = _scale_to_height(raw, optical_heights_px[show_id])
        lw, lh = layer.size
        haloed, pad = _render_layer_with_halo(
            layer,
            halo_filter_size=halo_filter_size,
            halo_color=BG_DARK,
            shadow_blur=shadow_blur,
            shadow_offset=(0, 3),
            shadow_alpha=235,
        )
        y = center_y - lh // 2 + y_offsets_px.get(show_id, 0)
        tmp.alpha_composite(haloed, dest=(cursor_x - pad, y - pad))
        if idx < len(show_ids) - 1:
            ov = overlap_after.get(show_id, 0.08)
            cursor_x += round(lw * (1.0 - ov))

    bbox = tmp.getbbox()
    assert bbox is not None
    return tmp.crop(bbox)


def build_horizontal_lockup(
    target_size: Tuple[int, int] = (840, 200),
) -> Image.Image:
    """Build the 12-show 2-row (6+6) overlapping composite lockup at 2x supersampling then downsample."""
    ss = 2
    out_w, out_h = target_size
    ss_w, ss_h = out_w * ss, out_h * ss

    # Row 1 (6): mudo, 1n2d, running_man, great_escape, the_genius, crime_scene
    row1_heights = {
        "mudo": 182,
        "1n2d": 176,
        "running_man": 182,
        "great_escape": 144,
        "the_genius": 168,
        "crime_scene": 158,
    }
    row1_overlaps = {
        "mudo": 0.11,
        "1n2d": 0.08,
        "running_man": 0.02,
        "great_escape": 0.03,
        "the_genius": 0.03,
    }
    row1_y_offsets = {
        "mudo": 2,
        "1n2d": 0,
        "running_man": -6,
        "great_escape": 6,
        "the_genius": -4,
        "crime_scene": 4,
    }

    # Row 2 (6): njttw, kangs_kitchen, earth_arcade, game_caterers, you_quiz, knowing_bros
    row2_heights = {
        "njttw": 150,
        "kangs_kitchen": 188,
        "earth_arcade": 166,
        "game_caterers": 166,
        "you_quiz": 184,
        "knowing_bros": 176,
    }
    row2_overlaps = {
        "njttw": 0.04,
        "kangs_kitchen": 0.06,
        "earth_arcade": 0.02,
        "game_caterers": 0.03,
        "you_quiz": 0.05,
    }
    row2_y_offsets = {
        "njttw": 4,
        "kangs_kitchen": -2,
        "earth_arcade": -4,
        "game_caterers": -2,
        "you_quiz": 0,
        "knowing_bros": 2,
    }

    r1 = _build_row_strip(ROW1_SHOWS, row1_heights, row1_overlaps, row1_y_offsets, halo_filter_size=9, shadow_blur=2.0)
    r2 = _build_row_strip(ROW2_SHOWS, row2_heights, row2_overlaps, row2_y_offsets, halo_filter_size=9, shadow_blur=2.0)

    # Normalize both rows to balanced horizontal presence before stacking
    target_row_w = 1600
    r1_fit = r1.resize((target_row_w, max(1, round(r1.height * target_row_w / r1.width))), Image.Resampling.LANCZOS)
    r2_fit = r2.resize((target_row_w, max(1, round(r2.height * target_row_w / r2.width))), Image.Resampling.LANCZOS)

    overlap_y = round(min(r1_fit.height, r2_fit.height) * 0.06)
    stack_pad = 36
    stack = Image.new("RGBA", (target_row_w + stack_pad * 2, r1_fit.height + r2_fit.height - overlap_y + stack_pad * 2), (0, 0, 0, 0))

    r2_haloed, r2_pad = _render_layer_with_halo(
        r2_fit,
        halo_filter_size=7,
        halo_color=BG_DARK,
        shadow_blur=1.8,
        shadow_offset=(0, 3),
        shadow_alpha=235,
    )
    stack.alpha_composite(r1_fit, dest=(stack_pad, stack_pad))
    stack.alpha_composite(r2_haloed, dest=(stack_pad - r2_pad, stack_pad + r1_fit.height - overlap_y - r2_pad))

    sb = stack.getbbox()
    assert sb is not None
    trimmed = stack.crop(sb)
    tw, th = trimmed.size

    margin_x = 12
    margin_y = 8
    avail_w = ss_w - margin_x * 2
    avail_h = ss_h - margin_y * 2
    fit_scale = min(avail_w / tw, avail_h / th)
    fit_w = max(1, round(tw * fit_scale))
    fit_h = max(1, round(th * fit_scale))
    fitted = trimmed.resize((fit_w, fit_h), Image.Resampling.LANCZOS)

    canvas_2x = Image.new("RGBA", (ss_w, ss_h), (0, 0, 0, 0))
    dest_x = (ss_w - fit_w) // 2
    dest_y = (ss_h - fit_h) // 2
    canvas_2x.alpha_composite(fitted, dest=(dest_x, dest_y))

    return canvas_2x.resize(target_size, Image.Resampling.LANCZOS)


def _draw_crimson_glow_bg(size: Tuple[int, int], bar_height_ratio: float = 0.04) -> Image.Image:
    w, h = size
    bg = Image.new("RGBA", (w, h), BG_DARK)

    glow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    cx, cy = w // 2, round(h * 0.28)
    max_r = round(max(w, h) * 0.62)
    steps = 18
    for i in range(steps, 0, -1):
        r = round(max_r * (i / steps))
        alpha = round(34 * ((1 - i / steps) ** 1.7))
        if alpha > 0:
            gd.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(229, 9, 20, alpha))
    bg.alpha_composite(glow)

    if bar_height_ratio > 0:
        bar_h = max(2, round(h * bar_height_ratio))
        draw = ImageDraw.Draw(bg)
        draw.rectangle((0, h - bar_h, w, h), fill=CRIMSON)

    return bg


def build_square_emblem_icon(size: int, maskable: bool = True) -> Image.Image:
    """Build 4x3 overlapped 12-logo emblem stack on #141414 studio dark background."""
    ss = 2 if size >= 180 else 4
    S = size * ss
    canvas = _draw_crimson_glow_bg((S, S), bar_height_ratio=0.036)

    safe_ratio = 0.78 if maskable else 0.85
    safe_w = round(S * safe_ratio)
    safe_h = round(S * (safe_ratio - 0.03))

    rows: Tuple[Tuple[str, ...], ...] = (
        ("mudo", "1n2d", "running_man"),
        ("great_escape", "the_genius", "crime_scene"),
        ("njttw", "kangs_kitchen", "earth_arcade"),
        ("game_caterers", "you_quiz", "knowing_bros"),
    )

    row_heights = {
        "mudo": 124,
        "1n2d": 120,
        "running_man": 124,
        "great_escape": 100,
        "the_genius": 118,
        "crime_scene": 112,
        "njttw": 106,
        "kangs_kitchen": 128,
        "earth_arcade": 116,
        "game_caterers": 118,
        "you_quiz": 126,
        "knowing_bros": 122,
    }
    row_overlaps = {
        "mudo": 0.11,
        "1n2d": 0.07,
        "great_escape": 0.03,
        "the_genius": 0.03,
        "njttw": 0.04,
        "kangs_kitchen": 0.06,
        "game_caterers": 0.04,
        "you_quiz": 0.05,
    }

    row_imgs: List[Image.Image] = []
    for row_shows in rows:
        rimg = _build_row_strip(
            row_shows,
            row_heights,
            row_overlaps,
            {},
            halo_filter_size=9,
            shadow_blur=2.0,
        )
        row_imgs.append(rimg)

    target_stack_w = 940
    fitted_rows: List[Image.Image] = []
    for rimg in row_imgs:
        rw, rh = rimg.size
        nh = max(1, round(rh * target_stack_w / rw))
        fitted_rows.append(rimg.resize((target_stack_w, nh), Image.Resampling.LANCZOS))

    overlap_y = round(min(r.height for r in fitted_rows) * 0.08)
    total_h = sum(r.height for r in fitted_rows) - overlap_y * (len(fitted_rows) - 1)
    stack_pad = 40
    stack = Image.new("RGBA", (target_stack_w + stack_pad * 2, total_h + stack_pad * 2), (0, 0, 0, 0))

    cursor_y = stack_pad
    for idx, rimg in enumerate(fitted_rows):
        if idx == 0:
            stack.alpha_composite(rimg, dest=(stack_pad, cursor_y))
        else:
            r_haloed, r_pad = _render_layer_with_halo(
                rimg,
                halo_filter_size=7,
                halo_color=BG_DARK,
                shadow_blur=1.8,
                shadow_offset=(0, 2),
                shadow_alpha=235,
            )
            stack.alpha_composite(r_haloed, dest=(stack_pad - r_pad, cursor_y - r_pad))
        cursor_y += rimg.height - overlap_y

    sb = stack.getbbox()
    assert sb is not None
    trimmed_stack = stack.crop(sb)
    sw, sh = trimmed_stack.size

    fit_scale = min(safe_w / sw, safe_h / sh)
    fw = max(1, round(sw * fit_scale))
    fh = max(1, round(sh * fit_scale))
    resized_stack = trimmed_stack.resize((fw, fh), Image.Resampling.LANCZOS)

    dest_x = (S - fw) // 2
    dest_y = round((S - fh) * 0.46)
    canvas.alpha_composite(resized_stack, dest=(dest_x, dest_y))

    return canvas.resize((size, size), Image.Resampling.LANCZOS)


def build_tiny_favicon(size: int) -> Image.Image:
    """Build pixel-snapped crisp 3x4 (12-color accent tiles) badge silhouettes for 16px/32px/48px."""
    rows: Tuple[Tuple[str, ...], ...] = (
        ("mudo", "1n2d", "running_man", "great_escape"),
        ("the_genius", "crime_scene", "njttw", "kangs_kitchen"),
        ("earth_arcade", "game_caterers", "you_quiz", "knowing_bros"),
    )

    if size == 16:
        # Pixel-aligned 16x16 grid: 3x4 symmetric 2x3 tiles + 1px crimson footer
        canvas = Image.new("RGBA", (16, 16), BG_DARK)
        draw = ImageDraw.Draw(canvas)
        draw.rectangle((0, 15, 15, 15), fill=CRIMSON)
        col_x = (1, 5, 9, 13)
        row_y = (2, 6, 10)
        tile_w, tile_h = 2, 3
        for r_idx, row_shows in enumerate(rows):
            for c_idx, show_id in enumerate(row_shows):
                x0 = col_x[c_idx]
                y0 = row_y[r_idx]
                draw.rectangle(
                    (x0, y0, x0 + tile_w - 1, y0 + tile_h - 1),
                    fill=_hex_to_rgba(SHOW_ACCENTS[show_id]),
                )
        return canvas

    ss = 4
    S = size * ss
    canvas = Image.new("RGBA", (S, S), BG_DARK)
    draw_bg = ImageDraw.Draw(canvas)
    bar_h = max(ss, round(S * 0.075))
    draw_bg.rectangle((0, S - bar_h, S, S), fill=CRIMSON)

    pad_x = round(S * 0.09)
    pad_top = round(S * 0.11)
    pad_bot = round(S * 0.15)
    usable_w = S - pad_x * 2
    usable_h = S - pad_top - pad_bot

    tile_w = round(usable_w * 0.21)
    tile_h = round(usable_h * 0.27)
    step_x = round((usable_w - tile_w) / 3)
    step_y = round((usable_h - tile_h) / 2)
    radius = max(ss, round(min(tile_w, tile_h) * 0.22))
    border_w = max(ss, round(S * 0.025))

    for r_idx, row_shows in enumerate(rows):
        for c_idx, show_id in enumerate(row_shows):
            x0 = pad_x + c_idx * step_x
            y0 = pad_top + r_idx * step_y
            x1 = x0 + tile_w
            y1 = y0 + tile_h

            draw_bg.rounded_rectangle(
                (x0 - border_w, y0 - border_w, x1 + border_w, y1 + border_w),
                radius=radius + border_w,
                fill=BG_DARK,
            )
            draw_bg.rounded_rectangle(
                (x0, y0, x1, y1),
                radius=radius,
                fill=_hex_to_rgba(SHOW_ACCENTS[show_id]),
            )

    return canvas.resize((size, size), Image.Resampling.LANCZOS)


def _load_korean_font(bold: bool, size: int) -> ImageFont.FreeTypeFont:
    candidates = (
        [r"C:\Windows\Fonts\malgunbd.ttf", r"C:\Windows\Fonts\NanumGothicBold.ttf"]
        if bold
        else [r"C:\Windows\Fonts\malgun.ttf", r"C:\Windows\Fonts\NanumGothic.ttf"]
    )
    for path in candidates:
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    raise FileNotFoundError(f"Could not find Korean TrueType font among: {candidates}")


def build_og_image(size: Tuple[int, int] = (1200, 630)) -> Image.Image:
    """Build 1200x630 OpenGraph banner featuring the 12-show 2-row overlapping lockup."""
    w, h = size
    canvas = _draw_crimson_glow_bg((w, h), bar_height_ratio=0.016)

    glow2 = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    g2d = ImageDraw.Draw(glow2)
    for i in range(12, 0, -1):
        r = round(380 * (i / 12))
        alpha = round(16 * ((1 - i / 12) ** 1.6))
        if alpha > 0:
            g2d.ellipse((w - 180 - r, h - 100 - r, w - 180 + r, h - 100 + r), fill=(245, 197, 24, alpha))
    canvas.alpha_composite(glow2)
    draw = ImageDraw.Draw(canvas)

    font_pill = _load_korean_font(bold=True, size=20)
    pill_text = "예능플릭스 · 12대 레전드 예능 공식 YouTube 아카이브"
    pb = draw.textbbox((0, 0), pill_text, font=font_pill)
    pw = pb[2] - pb[0] + 48
    ph = 44
    px = (w - pw) // 2
    py = 40
    draw.rounded_rectangle(
        (px, py, px + pw, py + ph),
        radius=22,
        fill=(28, 28, 28, 230),
        outline=(245, 242, 235, 48),
        width=1,
    )
    draw.ellipse((px + 18, py + 17, px + 28, py + 27), fill=CRIMSON)
    draw.text((px + 36, py + 9), pill_text, font=font_pill, fill=INK_PRIMARY)

    lockup = build_horizontal_lockup(target_size=(966, 230))
    lx = (w - lockup.width) // 2
    ly = 110
    canvas.alpha_composite(lockup, dest=(lx, ly))

    font_title = _load_korean_font(bold=True, size=46)
    headline = "대한민국 12대 레전드 예능, 한 번에 정주행"
    hb = draw.textbbox((0, 0), headline, font=font_title)
    hw = hb[2] - hb[0]
    draw.text(((w - hw) // 2, 368), headline, font=font_title, fill=INK_PRIMARY)

    font_sub = _load_korean_font(bold=False, size=22)
    strip_text = "지상파 레전드 · 두뇌 추리 · 나영석 유니버스 · 토크 교실 (4개 유니버스)"
    sb = draw.textbbox((0, 0), strip_text, font=font_sub)
    sw = sb[2] - sb[0]
    draw.text(((w - sw) // 2, 444), strip_text, font=font_sub, fill=INK_MUTED)

    bar_w = 32
    bar_gap = 12
    dot_total_w = len(SHOW_ORDER) * bar_w + (len(SHOW_ORDER) - 1) * bar_gap
    dx = (w - dot_total_w) // 2
    dy = 512
    for show_id in SHOW_ORDER:
        draw.rounded_rectangle(
            (dx, dy, dx + bar_w, dy + 6),
            radius=3,
            fill=_hex_to_rgba(SHOW_ACCENTS[show_id]),
        )
        dx += bar_w + bar_gap

    return canvas.convert("RGB")


def main() -> None:
    ICONS_DIR.mkdir(parents=True, exist_ok=True)
    BRAND_DIR.mkdir(parents=True, exist_ok=True)

    lockup = build_horizontal_lockup(target_size=(840, 200))
    lockup_path = BRAND_DIR / "yeneungflix-logo.png"
    lockup.save(lockup_path, format="PNG", optimize=True)

    icon_512 = build_square_emblem_icon(512, maskable=True)
    icon_512.save(ICONS_DIR / "icon-512.png", format="PNG", optimize=True)

    icon_192 = build_square_emblem_icon(192, maskable=True)
    icon_192.save(ICONS_DIR / "icon-192.png", format="PNG", optimize=True)

    apple_180 = build_square_emblem_icon(180, maskable=False)
    apple_180.save(ICONS_DIR / "apple-touch-icon-180.png", format="PNG", optimize=True)

    fav_16 = build_tiny_favicon(16)
    fav_16.save(ICONS_DIR / "favicon-16.png", format="PNG", optimize=True)

    fav_32 = build_tiny_favicon(32)
    fav_32.save(ICONS_DIR / "favicon-32.png", format="PNG", optimize=True)

    fav_48 = build_tiny_favicon(48)
    fav_48.save(
        WEB_PUBLIC / "favicon.ico",
        format="ICO",
        sizes=[(16, 16), (32, 32), (48, 48)],
        append_images=[fav_16, fav_32],
    )

    og = build_og_image((1200, 630))
    og.save(WEB_PUBLIC / "og-image.png", format="PNG", optimize=True)

    svgs = list(WEB_PUBLIC.rglob("*.svg"))
    if svgs:
        raise RuntimeError(f"Unexpected .svg files found in web/public: {svgs}")

    print("Generated brand assets successfully:")
    for p in (
        lockup_path,
        ICONS_DIR / "icon-512.png",
        ICONS_DIR / "icon-192.png",
        ICONS_DIR / "apple-touch-icon-180.png",
        ICONS_DIR / "favicon-32.png",
        ICONS_DIR / "favicon-16.png",
        WEB_PUBLIC / "favicon.ico",
        WEB_PUBLIC / "og-image.png",
    ):
        print(f"  - {p.relative_to(REPO_ROOT)} ({p.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
