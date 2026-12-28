"""Deterministic PIL generator for YENEUNGFLIX brand logos, app icons, favicons, and OG banner.

Builds all brand assets directly from the 6 official show logos in ``web/public/brand/``
without modifying any of the 6 source show logo files.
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

SHOW_ORDER: Tuple[str, ...] = (
    "mudo",
    "1n2d",
    "njttw",
    "great_escape",
    "earth_arcade",
    "running_man",
)

# Canonical 6-show accent colors (SPEC Section 0.4)
SHOW_ACCENTS: Dict[str, str] = {
    "mudo": "#E50914",
    "1n2d": "#38BDF8",
    "njttw": "#FB923C",
    "great_escape": "#F5C518",
    "earth_arcade": "#EC4899",
    "running_man": "#A855F7",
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


def build_horizontal_lockup(
    target_size: Tuple[int, int] = (760, 136),
) -> Image.Image:
    """Build the 6-show horizontal overlapping lockup at 2x supersampling then downsample."""
    ss = 2
    out_w, out_h = target_size
    ss_w, ss_h = out_w * ss, out_h * ss

    # Optical body heights at 1x so Korean main titles balance across all 6 logos
    optical_heights_1x: Dict[str, int] = {
        "mudo": 100,
        "1n2d": 96,
        "njttw": 82,
        "great_escape": 78,
        "earth_arcade": 90,
        "running_man": 98,
    }
    # Pairwise horizontal overlap keeping every show title character clearly readable
    overlap_after: Dict[str, float] = {
        "mudo": 0.18,          # speech bubble right edge tucks neatly behind 1박2일
        "1n2d": 0.15,          # orange 2일 tail tucks gently behind 신
        "njttw": 0.13,         # fiery curl overlaps subtly into 대
        "great_escape": 0.09,  # keep '출' fully legible beside 지
        "earth_arcade": 0.06,  # keep '실' legible while 런닝맨 overlaps edge
    }
    # Subtle optical baseline offsets (at 1x)
    y_offset_1x: Dict[str, int] = {
        "mudo": 2,
        "1n2d": 1,
        "njttw": 4,
        "great_escape": 5,
        "earth_arcade": -5,
        "running_man": -4,
    }

    scaled: Dict[str, Image.Image] = {}
    for show_id in SHOW_ORDER:
        raw = _load_trimmed_logo(show_id)
        scaled[show_id] = _scale_to_height(raw, optical_heights_1x[show_id] * ss)

    tmp_w = 2800
    tmp_h = 360
    tmp = Image.new("RGBA", (tmp_w, tmp_h), (0, 0, 0, 0))

    cursor_x = 120
    center_y = tmp_h // 2
    for idx, show_id in enumerate(SHOW_ORDER):
        layer = scaled[show_id]
        lw, lh = layer.size
        haloed, pad = _render_layer_with_halo(
            layer,
            halo_filter_size=7,  # ~3.5px dilated #141414 contour at 1x
            halo_color=BG_DARK,
            shadow_blur=1.8,
            shadow_offset=(0, 3),
            shadow_alpha=235,
        )
        y = center_y - lh // 2 + y_offset_1x[show_id] * ss
        tmp.alpha_composite(haloed, dest=(cursor_x - pad, y - pad))
        if idx < len(SHOW_ORDER) - 1:
            ov = overlap_after[show_id]
            cursor_x += round(lw * (1.0 - ov))

    bbox = tmp.getbbox()
    assert bbox is not None
    trimmed = tmp.crop(bbox)
    tw, th = trimmed.size

    # Fit cleanly inside 2x target canvas with minimal outer dead space
    margin_x = 6
    margin_y = 6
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
    """Build 2x3 overlapped 6-logo emblem stack on #141414 studio dark background."""
    ss = 2 if size >= 180 else 4
    S = size * ss
    canvas = _draw_crimson_glow_bg((S, S), bar_height_ratio=0.036)

    # Maskable safe zone (~76% center) vs non-maskable Apple icon (~84%)
    safe_ratio = 0.78 if maskable else 0.84
    safe_w = round(S * safe_ratio)
    safe_h = round(S * (safe_ratio - 0.04))

    row1 = ("mudo", "1n2d", "njttw")
    row2 = ("great_escape", "earth_arcade", "running_man")

    target_row_heights = {
        "mudo": 124,
        "1n2d": 118,
        "njttw": 100,
        "great_escape": 96,
        "earth_arcade": 110,
        "running_man": 120,
    }
    row_overlaps = {
        "mudo": 0.17,
        "1n2d": 0.14,
        "great_escape": 0.08,
        "earth_arcade": 0.05,
    }

    row_imgs: List[Image.Image] = []
    for row_shows in (row1, row2):
        tmp = Image.new("RGBA", (1500, 320), (0, 0, 0, 0))
        x = 60
        cy = 160
        for idx, show_id in enumerate(row_shows):
            raw = _load_trimmed_logo(show_id)
            scaled = _scale_to_height(raw, target_row_heights[show_id])
            haloed, pad = _render_layer_with_halo(
                scaled,
                halo_filter_size=11,
                halo_color=BG_DARK,
                shadow_blur=2.5,
                shadow_offset=(0, 3),
                shadow_alpha=240,
            )
            lw, lh = scaled.size
            tmp.alpha_composite(haloed, dest=(x - pad, cy - lh // 2 - pad))
            if idx < len(row_shows) - 1:
                x += round(lw * (1.0 - row_overlaps[show_id]))
        rb = tmp.getbbox()
        assert rb is not None
        row_imgs.append(tmp.crop(rb))

    target_stack_w = 940
    fitted_rows: List[Image.Image] = []
    for rimg in row_imgs:
        rw, rh = rimg.size
        nh = max(1, round(rh * target_stack_w / rw))
        fitted_rows.append(rimg.resize((target_stack_w, nh), Image.Resampling.LANCZOS))

    r1, r2 = fitted_rows
    overlap_y = round(min(r1.height, r2.height) * 0.10)
    stack_h = r1.height + r2.height - overlap_y
    stack = Image.new("RGBA", (target_stack_w + 40, stack_h + 40), (0, 0, 0, 0))

    r2_haloed, r2_pad = _render_layer_with_halo(
        r2,
        halo_filter_size=9,
        halo_color=BG_DARK,
        shadow_blur=2.0,
        shadow_offset=(0, 2),
        shadow_alpha=235,
    )
    stack.alpha_composite(r1, dest=(20, 20))
    stack.alpha_composite(r2_haloed, dest=(20 - r2_pad, 20 + r1.height - overlap_y - r2_pad))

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
    """Build pixel-snapped crisp 2x3 color-coded overlapping badge silhouettes for 16px/32px/48px."""
    rows = (
        ("mudo", "1n2d", "njttw"),
        ("great_escape", "earth_arcade", "running_man"),
    )

    if size == 16:
        # Pixel-aligned 16x16 grid: zero sub-pixel blur, crisp 1px #141414 separation + 1px crimson footer
        canvas = Image.new("RGBA", (16, 16), BG_DARK)
        draw = ImageDraw.Draw(canvas)
        draw.rectangle((0, 15, 15, 15), fill=CRIMSON)
        col_x = (1, 6, 11)
        row_y = (2, 8)
        tile_w, tile_h = 4, 5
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

    pad_x = round(S * 0.10)
    pad_top = round(S * 0.12)
    pad_bot = round(S * 0.16)
    usable_w = S - pad_x * 2
    usable_h = S - pad_top - pad_bot

    tile_w = round(usable_w * 0.37)
    tile_h = round(usable_h * 0.54)
    step_x = round((usable_w - tile_w) / 2)
    step_y = usable_h - tile_h
    radius = max(ss, round(min(tile_w, tile_h) * 0.24))
    border_w = max(ss, round(S * 0.045))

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
    """Build 1200x630 OpenGraph banner featuring the 6-show overlapping lockup."""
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
    pill_text = "예능플릭스 · 6대 레전드 예능 공식 YouTube 아카이브"
    pb = draw.textbbox((0, 0), pill_text, font=font_pill)
    pw = pb[2] - pb[0] + 48
    ph = 44
    px = (w - pw) // 2
    py = 56
    draw.rounded_rectangle(
        (px, py, px + pw, py + ph),
        radius=22,
        fill=(28, 28, 28, 230),
        outline=(245, 242, 235, 48),
        width=1,
    )
    draw.ellipse((px + 18, py + 17, px + 28, py + 27), fill=CRIMSON)
    draw.text((px + 36, py + 9), pill_text, font=font_pill, fill=INK_PRIMARY)

    lockup = build_horizontal_lockup(target_size=(1000, 180))
    lx = (w - lockup.width) // 2
    ly = 136
    canvas.alpha_composite(lockup, dest=(lx, ly))

    font_title = _load_korean_font(bold=True, size=48)
    headline = "대한민국 6대 레전드 예능, 한 번에 정주행"
    hb = draw.textbbox((0, 0), headline, font=font_title)
    hw = hb[2] - hb[0]
    draw.text(((w - hw) // 2, 356), headline, font=font_title, fill=INK_PRIMARY)

    font_sub = _load_korean_font(bold=False, size=24)
    strip_text = "무한도전 · 1박 2일 S1 · 신서유기 · 대탈출 · 뿅뿅 지구오락실 · 런닝맨"
    sb = draw.textbbox((0, 0), strip_text, font=font_sub)
    sw = sb[2] - sb[0]
    draw.text(((w - sw) // 2, 434), strip_text, font=font_sub, fill=INK_MUTED)

    dot_total_w = len(SHOW_ORDER) * 36 + (len(SHOW_ORDER) - 1) * 14
    dx = (w - dot_total_w) // 2
    dy = 506
    for show_id in SHOW_ORDER:
        draw.rounded_rectangle(
            (dx, dy, dx + 36, dy + 6),
            radius=3,
            fill=_hex_to_rgba(SHOW_ACCENTS[show_id]),
        )
        dx += 50

    return canvas.convert("RGB")


def main() -> None:
    ICONS_DIR.mkdir(parents=True, exist_ok=True)
    BRAND_DIR.mkdir(parents=True, exist_ok=True)

    lockup = build_horizontal_lockup(target_size=(760, 136))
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
