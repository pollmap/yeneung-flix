"""Playwright multi-viewport & subpath E2E verification for YENEUNGFLIX V3 (12 Shows / 4 Universes)."""

from __future__ import annotations

import json
import os
import re
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

from playwright.sync_api import Browser, Page, Playwright, sync_playwright

ROOT_DIR = Path(__file__).resolve().parents[2]
WEB_DIR = ROOT_DIR / "web"
DATA_DIR = ROOT_DIR / "data"
PNG_MAGIC = b"\x89PNG\r\n\x1a\n"
ICO_MAGIC = b"\x00\x00\x01\x00"

DEFAULT_SCREENSHOT_DIR = Path(
    r"C:\Users\lch68\.gemini\antigravity\scratch\teamwork_tmp\5a9a6df1-909e-4aa5-a576-e69bf3742b03\e2e_screenshots"
)

UNIVERSE_IDS = (
    "terrestrial_legends",
    "brain_mystery",
    "na_pd_universe",
    "talk_classroom",
)

UNIVERSE_SHOWS = {
    "terrestrial_legends": ("mudo", "1n2d", "running_man"),
    "brain_mystery": ("great_escape", "the_genius", "crime_scene"),
    "na_pd_universe": ("njttw", "kangs_kitchen", "earth_arcade", "game_caterers"),
    "talk_classroom": ("you_quiz", "knowing_bros"),
}

SHOW_IDS = (
    "mudo",
    "1n2d",
    "running_man",
    "great_escape",
    "the_genius",
    "crime_scene",
    "njttw",
    "kangs_kitchen",
    "earth_arcade",
    "game_caterers",
    "you_quiz",
    "knowing_bros",
)

SUBPATH = "/yeneung-flix/"
MAX_TIER1_BYTES = 450_000

FORBIDDEN_TERMS = (
    "온톨로지",
    "지식 그래프",
    "노드",
    "엣지",
    "X축",
    "내 기록",
    "시청 기록",
    "봤어요",
    "시청 완료",
    "찜한 화",
    "안 본 화",
    "취향 추천",
    "1 / 5단계",
    "촬영지 지도",
    "미확보",
    "(예시)",
    "발표자 해석",
    "반론에 답한다",
    "5대 광역시",
    "TODO",
)


def get_screenshot_dir() -> Path:
    raw = os.environ.get("YENEUNG_SCREENSHOT_DIR", "").strip()
    target = Path(raw) if raw else DEFAULT_SCREENSHOT_DIR
    target.mkdir(parents=True, exist_ok=True)
    return target


def find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def wait_for_server(url: str, timeout_sec: float = 30.0) -> None:
    deadline = time.monotonic() + timeout_sec
    last_err: Exception | None = None
    while time.monotonic() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=2.0) as resp:
                if resp.status == 200:
                    return
        except (urllib.error.URLError, ConnectionError, TimeoutError) as exc:
            last_err = exc
        time.sleep(0.3)
    raise RuntimeError(f"Preview server did not become ready at {url}: {last_err}")


def terminate_process_tree(proc: subprocess.Popen[str] | None) -> None:
    if proc is None or proc.poll() is not None:
        return
    if sys.platform.startswith("win"):
        try:
            subprocess.run(
                ["taskkill", "/F", "/T", "/PID", str(proc.pid)],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                timeout=10,
                check=False,
            )
        except Exception:
            proc.kill()
    else:
        proc.terminate()
    try:
        proc.wait(timeout=5)
    except subprocess.TimeoutExpired:
        proc.kill()
        proc.wait(timeout=5)


def run_vite_build(base_path: str = SUBPATH) -> None:
    npm_cmd = "npm.cmd" if sys.platform.startswith("win") else "npm"
    env = os.environ.copy()
    env["VITE_BASE_PATH"] = base_path
    res = subprocess.run(
        [npm_cmd, "run", "build"],
        cwd=str(WEB_DIR),
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        encoding="utf-8",
        errors="replace",
        check=False,
    )
    if res.returncode != 0:
        raise RuntimeError(f"npm run build (VITE_BASE_PATH={base_path}) failed:\n{res.stdout}")


def start_vite_preview(port: int, base_path: str = SUBPATH) -> subprocess.Popen[str]:
    npm_cmd = "npm.cmd" if sys.platform.startswith("win") else "npm"
    env = os.environ.copy()
    env["VITE_BASE_PATH"] = base_path
    return subprocess.Popen(
        [
            npm_cmd,
            "run",
            "preview",
            "--",
            "--host",
            "127.0.0.1",
            "--port",
            str(port),
            "--strictPort",
        ],
        cwd=str(WEB_DIR),
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        encoding="utf-8",
        errors="replace",
    )


def assert_dist_and_brand_contracts() -> None:
    public_dir = WEB_DIR / "public"
    dist_dir = WEB_DIR / "dist"

    for base in (public_dir, dist_dir):
        svgs = [str(p) for p in base.rglob("*.svg")]
        assert not svgs, f"Forbidden .svg files found in {base}: {svgs}"

    required_pngs = [
        "og-image.png",
        "brand/yeneungflix-logo.png",
        *(f"brand/{sid}.png" for sid in SHOW_IDS),
        "icons/favicon-16.png",
        "icons/favicon-32.png",
        "icons/apple-touch-icon-180.png",
        "icons/icon-192.png",
        "icons/icon-512.png",
    ]
    for rel in required_pngs:
        for base in (public_dir, dist_dir):
            p = base / rel
            assert p.exists(), f"Missing PNG asset: {p}"
            raw = p.read_bytes()
            assert len(raw) > 100 and raw.startswith(PNG_MAGIC), f"Invalid PNG header/size: {p}"

    for base in (public_dir, dist_dir):
        ico_path = base / "favicon.ico"
        assert ico_path.exists(), f"Missing favicon.ico: {ico_path}"
        ico_raw = ico_path.read_bytes()
        assert len(ico_raw) > 100 and ico_raw.startswith(ICO_MAGIC), f"Invalid ICO header: {ico_path}"

    # Tier 1 payload budget (< 450,000 bytes for shows + hub_index + relationships) & 12-show sync
    dist_data = dist_dir / "data"
    shows_bytes = (dist_data / "shows.json").stat().st_size
    hub_bytes = (dist_data / "hub_index.json").stat().st_size
    rel_bytes = (dist_data / "relationships.json").stat().st_size
    tier1_total = shows_bytes + hub_bytes + rel_bytes
    assert tier1_total < MAX_TIER1_BYTES, (
        f"Tier 1 dist payload exceeds {MAX_TIER1_BYTES} bytes: {tier1_total}"
    )
    assert (dist_data / "search_index.json").exists() and (dist_data / "search_index.json").stat().st_size > 1000
    assert (dist_data / "unified_coverage.json").exists()
    for sid in SHOW_IDS:
        for fname in ("episodes.json", "specials.json", "eras.json", "playlists.json", "coverage_report.json"):
            p = dist_data / "shows" / sid / fname
            assert p.exists() and p.stat().st_size > 0, f"Missing dist show JSON: {p}"

    manifest_path = dist_dir / "manifest.webmanifest"
    manifest_raw = manifest_path.read_text(encoding="utf-8")
    for term in FORBIDDEN_TERMS:
        assert term not in manifest_raw, f"Forbidden term '{term}' found in manifest.webmanifest"
    manifest = json.loads(manifest_raw)
    assert manifest.get("background_color") == "#141414"
    assert manifest.get("theme_color") == "#141414"
    assert manifest.get("short_name") == "예능플릭스"

    index_html = (dist_dir / "index.html").read_text(encoding="utf-8")
    for term in FORBIDDEN_TERMS:
        assert term not in index_html, f"Forbidden term '{term}' found in dist/index.html"
    assert "/yeneung-flix/assets/" in index_html, (
        "Expected /yeneung-flix/assets/ in dist/index.html for subpath build"
    )
    for needle in (
        '<meta name="theme-color" content="#141414"',
        "./favicon.ico?v=20261230",
        "./icons/favicon-16.png?v=20261230",
        "./icons/favicon-32.png?v=20261230",
        "./icons/apple-touch-icon-180.png?v=20261230",
        "https://pollmap.github.io/yeneung-flix/og-image.png?v=20261230",
    ):
        assert needle in index_html, f"dist/index.html missing expected metadata: {needle}"


def assert_http_assets_ok(base_url: str) -> None:
    paths = [
        "",
        "favicon.ico?v=20261230",
        "og-image.png?v=20261230",
        "brand/yeneungflix-logo.png",
        *(f"brand/{sid}.png" for sid in SHOW_IDS),
        "icons/favicon-16.png?v=20261230",
        "icons/favicon-32.png?v=20261230",
        "icons/icon-192.png?v=20261230",
        "icons/icon-512.png?v=20261230",
        "icons/apple-touch-icon-180.png?v=20261230",
        "manifest.webmanifest",
        "data/shows.json",
        "data/hub_index.json",
        "data/relationships.json",
        "data/search_index.json",
        "data/unified_coverage.json",
    ]
    for rel in paths:
        url = f"{base_url}{rel}"
        with urllib.request.urlopen(url, timeout=5.0) as resp:
            assert resp.status == 200, f"Expected HTTP 200 for {url}, got {resp.status}"
            body = resp.read()
            assert len(body) > 20, f"Empty HTTP response for {url}"


def assert_no_forbidden_terms(page: Page, context_label: str) -> None:
    body_text = page.evaluate("() => document.body.innerText || ''")
    for term in FORBIDDEN_TERMS:
        assert term not in body_text, (
            f"[{context_label}] Forbidden term '{term}' found in DOM text"
        )


def assert_no_horizontal_overflow(page: Page, context_label: str) -> None:
    metrics = page.evaluate(
        """() => {
            const vw = document.documentElement.clientWidth;
            const clipped = [];
            const railOverflow = [];

            for (const rail of document.querySelectorAll('[data-scroll-rail="true"]')) {
                const rr = rail.getBoundingClientRect();
                if (rr.width === 0 || rr.height === 0) continue;
                const style = window.getComputedStyle(rail);
                if (style.visibility === 'hidden' || style.display === 'none') continue;
                if (rr.right > vw + 0.5 || rr.left < -0.5) {
                    railOverflow.push({ left: Math.round(rr.left), right: Math.round(rr.right), vw });
                }
            }

            for (const el of document.querySelectorAll('button, a')) {
                if (el.closest('[data-scroll-rail="true"]')) continue;
                let scrollAncestor = el.parentElement;
                let insideContainedHScroll = false;
                while (scrollAncestor && scrollAncestor !== document.body && scrollAncestor !== document.documentElement) {
                    const pStyle = window.getComputedStyle(scrollAncestor);
                    if (pStyle.overflowX === 'auto' || pStyle.overflowX === 'scroll') {
                        const sr = scrollAncestor.getBoundingClientRect();
                        if (sr.right <= vw + 0.5 && sr.left >= -0.5) {
                            insideContainedHScroll = true;
                        }
                        break;
                    }
                    scrollAncestor = scrollAncestor.parentElement;
                }
                if (insideContainedHScroll) continue;
                const r = el.getBoundingClientRect();
                if (r.width === 0 || r.height === 0) continue;
                const style = window.getComputedStyle(el);
                if (style.visibility === 'hidden' || style.display === 'none') continue;
                if (r.right > vw + 0.5 || r.left < -0.5) {
                    clipped.push({
                        testid: el.getAttribute('data-testid') || '',
                        text: (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 30),
                        left: Math.round(r.left),
                        right: Math.round(r.right),
                        vw,
                    });
                }
            }
            return {
                scrollWidth: document.documentElement.scrollWidth,
                clientWidth: vw,
                railOverflow,
                clipped,
            };
        }"""
    )
    assert metrics["scrollWidth"] <= metrics["clientWidth"], (
        f"[{context_label}] Horizontal overflow: scrollWidth={metrics['scrollWidth']} > clientWidth={metrics['clientWidth']}"
    )
    assert not metrics["railOverflow"], (
        f"[{context_label}] Scroll-rail overflow: {metrics['railOverflow']}"
    )
    assert not metrics["clipped"], (
        f"[{context_label}] Clipped controls outside viewport: {metrics['clipped']}"
    )
    assert_header_no_overlap(page, context_label)


def assert_header_no_overlap(page: Page, context_label: str) -> None:
    collisions = page.evaluate(
        """() => {
            const controls = Array.from(document.querySelectorAll('header button, header a'))
                .map((el) => {
                    const style = window.getComputedStyle(el);
                    const r = el.getBoundingClientRect();
                    return {
                        el,
                        visible: style.display !== 'none' && style.visibility !== 'hidden' && r.width > 0 && r.height > 0,
                        left: r.left,
                        right: r.right,
                        top: r.top,
                        bottom: r.bottom,
                        label: (el.getAttribute('data-testid') || el.getAttribute('aria-label') || el.innerText || '').trim().slice(0, 40),
                    };
                })
                .filter((item) => item.visible);

            const hits = [];
            for (let i = 0; i < controls.length; i += 1) {
                for (let j = i + 1; j < controls.length; j += 1) {
                    const a = controls[i];
                    const b = controls[j];
                    if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
                    const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left);
                    const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
                    if (overlapX > 1.0 && overlapY > 1.0) {
                        hits.push({
                            a: a.label,
                            b: b.label,
                            overlapX: Math.round(overlapX * 10) / 10,
                            overlapY: Math.round(overlapY * 10) / 10,
                        });
                    }
                }
            }
            return hits;
        }"""
    )
    assert not collisions, (
        f"[{context_label}] Header controls overlap each other: {collisions}"
    )


def assert_visible_thumbnails_healthy(
    page: Page,
    context_label: str,
    *,
    scope_selector: str | None = None,
    require_min_imgs: int = 1,
) -> None:
    deadline = time.monotonic() + 8.0
    last_state: dict = {}
    while time.monotonic() < deadline:
        last_state = page.evaluate(
            """(scopeSel) => {
                const root = scopeSel ? document.querySelector(scopeSel) : document;
                if (!root) return { foundRoot: false, loading: 0, loaded: 0, placeholders: 0, broken: [], stubThumbnails: [] };
                const imgs = Array.from(root.querySelectorAll('img'));
                const roleImgs = Array.from(root.querySelectorAll('[role="img"]'));
                let loading = 0;
                let loaded = 0;
                let placeholders = 0;
                const broken = [];
                const stubThumbnails = [];

                for (const ph of roleImgs) {
                    const r = ph.getBoundingClientRect();
                    const style = window.getComputedStyle(ph);
                    if (style.display === 'none' || style.visibility === 'hidden' || r.width === 0 || r.height === 0) continue;
                    if (r.top < window.innerHeight + 120 && r.bottom > -120) placeholders += 1;
                }

                for (const img of imgs) {
                    const r = img.getBoundingClientRect();
                    const style = window.getComputedStyle(img);
                    if (style.display === 'none' || style.visibility === 'hidden' || r.width === 0 || r.height === 0) continue;
                    if (r.top < window.innerHeight + 120 && r.bottom > -120) {
                        if (!img.complete) {
                            loading += 1;
                        } else if (img.naturalWidth === 0) {
                            broken.push(img.src);
                        } else if (img.naturalWidth > 0 && img.naturalWidth <= 120 && img.naturalHeight <= 90) {
                            stubThumbnails.push({ src: img.src, w: img.naturalWidth, h: img.naturalHeight });
                        } else {
                            loaded += 1;
                        }
                    }
                }
                return { foundRoot: true, loading, loaded, placeholders, broken, stubThumbnails };
            }""",
            scope_selector,
        )
        if last_state.get("foundRoot") and last_state.get("loading", 0) == 0:
            break
        time.sleep(0.25)

    assert last_state.get("foundRoot", False), f"[{context_label}] Scope not found: {scope_selector}"
    assert not last_state["broken"], (
        f"[{context_label}] Broken <img> elements (naturalWidth === 0): {last_state['broken']}"
    )
    assert not last_state.get("stubThumbnails"), (
        f"[{context_label}] YouTube 120x90 stub thumbnails leaked: {last_state['stubThumbnails']}"
    )
    if require_min_imgs > 0:
        visible_media = last_state["loaded"] + last_state["placeholders"]
        assert visible_media >= require_min_imgs, (
            f"[{context_label}] Expected >= {require_min_imgs} visible media items, got {last_state}"
        )


def assert_brand_logos_loaded(page: Page, context_label: str) -> None:
    info = page.evaluate(
        """() => {
            const imgs = Array.from(document.querySelectorAll('img'));
            return imgs.map(img => ({
                src: img.getAttribute('src') || '',
                complete: img.complete,
                naturalWidth: img.naturalWidth,
            }));
        }"""
    )
    assert any(
        "brand/yeneungflix-logo.png" in item["src"] and item["complete"] and item["naturalWidth"] > 0
        for item in info
    ), f"[{context_label}] brand/yeneungflix-logo.png failed to load: {info[:10]}"
    for sid in SHOW_IDS:
        assert any(
            f"brand/{sid}.png" in item["src"] and item["complete"] and item["naturalWidth"] > 0
            for item in info
        ), f"[{context_label}] brand/{sid}.png failed to load"


def assert_no_svg_text_overflow(page: Page, scope_selector: str, context_label: str) -> None:
    issues = page.evaluate(
        """(scopeSel) => {
            const root = document.querySelector(scopeSel);
            if (!root) return [{ kind: 'missing_scope', scopeSel }];
            const vw = document.documentElement.clientWidth;
            const problems = [];
            for (const svg of root.querySelectorAll('svg')) {
                const sr = svg.getBoundingClientRect();
                if (sr.width === 0 || sr.height === 0) continue;
                if (sr.left < -1 || sr.right > vw + 1) {
                    problems.push({ kind: 'svg_viewport_overflow', left: Math.round(sr.left), right: Math.round(sr.right), vw });
                }
                for (const txt of svg.querySelectorAll('text')) {
                    const tr = txt.getBoundingClientRect();
                    if (tr.width === 0 || tr.height === 0) continue;
                    const style = window.getComputedStyle(txt);
                    if (style.display === 'none' || style.visibility === 'hidden') continue;
                    if (tr.left < sr.left - 8 || tr.right > sr.right + 8 || tr.left < -1 || tr.right > vw + 1) {
                        problems.push({
                            kind: 'svg_text_overflow',
                            text: (txt.textContent || '').trim(),
                            txtLeft: Math.round(tr.left),
                            txtRight: Math.round(tr.right),
                            svgLeft: Math.round(sr.left),
                            svgRight: Math.round(sr.right),
                            vw,
                        });
                    }
                }
            }
            return problems;
        }""",
        scope_selector,
    )
    assert not issues, f"[{context_label}] SVG text/viewport overflow: {issues}"


def assert_valid_youtube_url(url: str | None, label: str) -> None:
    assert url is not None and len(url) > 0, f"[{label}] Missing YouTube URL"
    valid_prefixes = (
        "https://www.youtube.com/watch?v=",
        "https://www.youtube.com/watch_videos?video_ids=",
        "https://www.youtube.com/playlist?list=",
        "intent://www.youtube.com/",
    )
    assert url.startswith(valid_prefixes), f"[{label}] Unexpected YouTube URL: {url}"


def assert_detail_modal_quality(page: Page, context_label: str) -> None:
    metrics = page.evaluate(
        """() => {
            const modal = document.querySelector('[data-testid="detail-modal"]');
            if (!modal) return { found: false };
            const h2Text = (modal.querySelector('h2')?.innerText || '').trim();
            const redBadges = Array.from(modal.querySelectorAll('span'))
                .filter((el) => (el.className || '').includes('bg-[#E50914]'))
                .map((el) => (el.innerText || '').trim());
            const duplicateBadge = h2Text ? redBadges.includes(h2Text) : false;

            const parsePeople = (sel) => {
                const el = modal.querySelector(sel);
                if (!el) return { raw: '', list: [] };
                const raw = (el.querySelector('p')?.innerText || '').trim();
                return { raw, list: raw.split(',').map((s) => s.trim()).filter(Boolean) };
            };
            const castObj = parsePeople('[data-testid="detail-cast-members"]');
            const guestObj = parsePeople('[data-testid="detail-guest-members"]');
            const castSet = new Set(castObj.list);
            const overlappingPeople = guestObj.list.filter((g) => castSet.has(g));

            const launchLink = modal.querySelector('[data-testid="detail-youtube-launch-link"]');
            const launchHref = launchLink && launchLink.tagName === 'A' ? launchLink.getAttribute('href') : null;

            const recSection = modal.querySelector('[data-testid="detail-recommendations"]');
            const recCards = recSection ? recSection.querySelectorAll('[data-testid^="detail-rec-card-"]').length : 0;

            return {
                found: true,
                duplicateBadge,
                h2Text,
                castRaw: castObj.raw,
                overlappingPeople,
                launchHref,
                recCards,
            };
        }"""
    )
    assert metrics.get("found"), f"[{context_label}] DetailModal not found"
    assert not metrics.get("duplicateBadge"), (
        f"[{context_label}] Duplicate red special badge matching h2: {metrics.get('h2Text')}"
    )
    assert not metrics.get("overlappingPeople"), (
        f"[{context_label}] Regular cast duplicated in guests: {metrics.get('overlappingPeople')}"
    )
    cast_raw = metrics.get("castRaw", "")
    assert cast_raw, f"[{context_label}] Missing cast list in DetailModal"
    assert "외 " not in cast_raw and "..." not in cast_raw and "…" not in cast_raw, (
        f"[{context_label}] Cast truncated in DetailModal: {cast_raw}"
    )
    assert not re.search(r"\+\s*\d+\s*명", cast_raw), (
        f"[{context_label}] '+N명' cast truncation in DetailModal: {cast_raw}"
    )
    assert metrics.get("recCards", 0) >= 3, (
        f"[{context_label}] Expected >= 3 multi-signal recommendations in DetailModal, got {metrics.get('recCards')}"
    )
    if metrics.get("launchHref"):
        assert_valid_youtube_url(metrics["launchHref"], f"{context_label}-detail-launch")


def scroll_center_and_click(locator) -> None:
    locator.evaluate(
        "node => node.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' })"
    )
    locator.click()


def launch_chromium_browser(pw: Playwright) -> Browser:
    try:
        return pw.chromium.launch(headless=True)
    except Exception:
        ms_pw_dir = Path(os.environ.get("LOCALAPPDATA", "")) / "ms-playwright"
        if ms_pw_dir.exists():
            for exe in sorted(
                ms_pw_dir.glob(
                    "chromium_headless_shell-*/chrome-headless-shell-win64/chrome-headless-shell.exe"
                ),
                reverse=True,
            ):
                if exe.exists():
                    return pw.chromium.launch(headless=True, executable_path=str(exe))
        for channel in ("chrome", "msedge"):
            try:
                return pw.chromium.launch(headless=True, channel=channel)
            except Exception:
                continue
        raise


def attach_error_listeners(
    page: Page, page_errors: list[str], console_errors: list[str]
) -> None:
    page.on("pageerror", lambda err: page_errors.append(str(err)))
    page.on(
        "console",
        lambda msg: console_errors.append(msg.text)
        if msg.type == "error" and "i.ytimg.com" not in msg.text
        else None,
    )


def save_screenshot(page: Page, screenshot_dir: Path, filename: str) -> Path:
    dest = screenshot_dir / filename
    page.screenshot(path=str(dest), full_page=False)
    return dest


def verify_unified_atlas(
    page: Page,
    context_label: str,
    screenshot_dir: Path,
    saved_screenshots: list[Path],
    *,
    capture_desktop_shot: bool = False,
) -> None:
    atlas = page.get_by_test_id("unified-atlas-section")
    atlas.scroll_into_view_if_needed()
    atlas.wait_for(state="visible", timeout=10000)
    page.wait_for_timeout(120)

    assert_no_forbidden_terms(page, f"{context_label}-atlas")
    assert_no_horizontal_overflow(page, f"{context_label}-atlas")

    nav_buttons = atlas.get_by_role("navigation", name="아틀라스 장 이동").get_by_role("button")
    assert nav_buttons.count() == 4, f"[{context_label}] Expected 4 atlas chapters"

    # 01 TemporalStreamMatrix (with 4-Universe view toggle)
    stream = page.get_by_test_id("atlas-streamgraph")
    stream.evaluate("node => node.scrollIntoView({ block: 'center', behavior: 'instant' })")
    page.wait_for_timeout(120)
    if capture_desktop_shot:
        saved_screenshots.append(save_screenshot(page, screenshot_dir, "atlas_desktop_1440.png"))
    assert "01 · TEMPORAL STREAM" in stream.inner_text()
    scroll_center_and_click(stream.get_by_role("button", name="유니버스별"))
    page.wait_for_timeout(80)
    scroll_center_and_click(stream.get_by_role("button", name="방영·재생 추이"))
    page.wait_for_timeout(80)
    scroll_center_and_click(stream.get_by_role("button", name="7대 포맷 흐름"))
    page.wait_for_timeout(80)
    assert_no_svg_text_overflow(page, "[data-testid='atlas-streamgraph']", f"{context_label}-stream")
    year_ticks = page.evaluate(
        """() => {
            const texts = Array.from(document.querySelectorAll("[data-testid='atlas-streamgraph'] svg text"));
            return texts
                .map((el) => ({
                    text: (el.textContent || '').trim(),
                    y: Number(el.getAttribute('y') || 0),
                    visible: window.getComputedStyle(el).display !== 'none' && window.getComputedStyle(el).visibility !== 'hidden',
                }))
                .filter((t) => t.visible && /^(?:'?\\d{2}|20\\d{2})$/.test(t.text));
        }"""
    )
    assert len(year_ticks) >= 6, f"[{context_label}] Atlas 01 missing X-axis year ticks: {year_ticks}"
    tick_labels = {t["text"] for t in year_ticks}
    assert any("05" in lbl for lbl in tick_labels) and any("26" in lbl for lbl in tick_labels), (
        f"[{context_label}] Atlas 01 X-axis year ticks must span 2005–2026: {sorted(tick_labels)}"
    )

    # 02 DnaRadarViz (12 shows)
    radar = page.get_by_test_id("atlas-dna-radar")
    radar.evaluate("node => node.scrollIntoView({ block: 'center', behavior: 'instant' })")
    assert "02 · CONTENT DNA RADAR" in radar.inner_text()
    radar_text = radar.inner_text()
    assert "게임·퀴즈" in radar_text, f"[{context_label}] DNA Radar missing 게임·퀴즈 axis"
    assert "(0편)" not in radar_text, f"[{context_label}] DNA Radar still shows 0편 axis: {radar_text}"
    if capture_desktop_shot:
        radar.evaluate("node => node.scrollIntoView({ block: 'start', behavior: 'instant' })")
        page.wait_for_timeout(120)
        saved_screenshots.append(save_screenshot(page, screenshot_dir, "atlas_dna_radar_1440.png"))
    tg_toggle = radar.get_by_test_id("radar-toggle-the_genius")
    if tg_toggle.count() > 0:
        scroll_center_and_click(tg_toggle)
        page.wait_for_timeout(80)
    assert_no_svg_text_overflow(page, "[data-testid='atlas-dna-radar']", f"{context_label}-radar")

    # 03 RelationshipExplorerViz (4 Universes & 12 Shows connection graph + bridge episodes)
    rel_exp = page.get_by_test_id("atlas-relationship-explorer")
    rel_exp.evaluate("node => node.scrollIntoView({ block: 'center', behavior: 'instant' })")
    page.wait_for_timeout(120)
    assert "03 · SHOW LINEAGE & UNIVERSE CONNECTIONS" in rel_exp.inner_text()
    scroll_center_and_click(rel_exp.get_by_test_id("rel-filter-spinoff_direct"))
    page.wait_for_timeout(80)
    assert len(rel_exp.get_by_test_id("rel-meaning-ko").inner_text().strip()) > 10
    scroll_center_and_click(rel_exp.get_by_test_id("rel-filter-all"))
    page.wait_for_timeout(80)
    assert_no_svg_text_overflow(page, "[data-testid='atlas-relationship-explorer']", f"{context_label}-relationships")
    if capture_desktop_shot:
        rel_exp.evaluate("node => node.scrollIntoView({ block: 'start', behavior: 'instant' })")
        page.wait_for_timeout(120)
        saved_screenshots.append(save_screenshot(page, screenshot_dir, "atlas_relationships_1440.png"))

    # Click bridge episode inside inspector to verify DetailModal opens cleanly
    bridge_btn = rel_exp.locator("[data-testid^='rel-bridge-']").first
    scroll_center_and_click(bridge_btn)
    page.get_by_test_id("detail-modal").wait_for(state="visible", timeout=10000)
    page.keyboard.press("Escape")
    page.get_by_test_id("detail-modal").wait_for(state="hidden")

    # 04 MultidimExplorerViz & 35mm Contact Sheet
    explorer = page.get_by_test_id("atlas-4d-explorer")
    explorer.evaluate("node => node.scrollIntoView({ block: 'center', behavior: 'instant' })")
    assert "04 · ARCHIVE DISTRIBUTION" in explorer.inner_text()
    assert "X축" not in explorer.inner_text()
    scroll_center_and_click(explorer.get_by_role("button", name="몰입 강도"))
    page.wait_for_timeout(80)
    scroll_center_and_click(explorer.get_by_role("button", name="실제 분량(분)"))
    page.wait_for_timeout(80)
    first_bubble = explorer.locator("[data-testid^='atlas-4d-bubble-']").first
    scroll_center_and_click(first_bubble)
    assert_no_svg_text_overflow(page, "[data-testid='atlas-4d-explorer']", f"{context_label}-4d")

    contact_sheet = page.get_by_test_id("atlas-contact-sheet")
    contact_sheet.scroll_into_view_if_needed()
    page.wait_for_timeout(150)
    assert contact_sheet.locator("article").count() == 12
    assert "#01" in contact_sheet.inner_text()
    assert "#12" in contact_sheet.inner_text()
    assert_visible_thumbnails_healthy(
        page, f"{context_label}-contact-sheet", scope_selector="[data-testid='atlas-contact-sheet']"
    )


def run_e2e() -> None:
    run_vite_build(SUBPATH)
    assert_dist_and_brand_contracts()
    screenshot_dir = get_screenshot_dir()
    saved_screenshots: list[Path] = []

    port = find_free_port()
    base_url = f"http://127.0.0.1:{port}{SUBPATH}"
    preview_proc = start_vite_preview(port, base_path=SUBPATH)

    try:
        wait_for_server(base_url, timeout_sec=30.0)
        assert_http_assets_ok(base_url)

        with sync_playwright() as pw:
            browser = launch_chromium_browser(pw)
            page_errors: list[str] = []
            console_errors: list[str] = []

            # =================================================================
            # A. MOBILE VIEWPORT (390x844)
            # =================================================================
            mob_ctx = browser.new_context(
                viewport={"width": 390, "height": 844},
                is_mobile=True,
                has_touch=True,
                device_scale_factor=2,
            )
            page = mob_ctx.new_page()
            attach_error_listeners(page, page_errors, console_errors)

            fetched_show_urls: list[str] = []
            fetched_search_urls: list[str] = []
            failed_responses: list[str] = []
            page.on(
                "response",
                lambda res: (
                    fetched_show_urls.append(res.url)
                    if "/data/shows/" in res.url and res.status == 200
                    else None,
                    fetched_search_urls.append(res.url)
                    if "/data/search_index.json" in res.url and res.status == 200
                    else None,
                    failed_responses.append(f"{res.status} {res.url}")
                    if res.status >= 400 and "127.0.0.1" in res.url
                    else None,
                ),
            )

            page.goto(base_url, wait_until="networkidle")
            page.get_by_test_id("hero-billboard").wait_for(state="visible", timeout=15000)
            page.get_by_test_id("show-hub-strip").wait_for(state="visible", timeout=10000)
            page.get_by_test_id("top10-rail").wait_for(state="visible", timeout=10000)

            assert page.locator("[data-testid='top10-rail'] [data-testid^='top10-item-']").count() == 10
            assert page.locator("[data-testid='top10-rail'] .grid-cols-2").count() == 0
            assert page.locator(".mudo-logo-sticker").count() == 0
            assert len(page.get_by_test_id("top10-reason-1").inner_text().strip()) > 3

            assert_brand_logos_loaded(page, "mobile-home")
            assert_no_forbidden_terms(page, "mobile-home")
            assert_no_horizontal_overflow(page, "mobile-home")
            assert_visible_thumbnails_healthy(page, "mobile-home-hero", scope_selector="[data-testid='hero-billboard']")
            assert_visible_thumbnails_healthy(page, "mobile-home-top10", scope_selector="[data-testid='top10-rail']")
            saved_screenshots.append(save_screenshot(page, screenshot_dir, "home_mobile_390.png"))

            # Verify TOP 10 mode toggle (daily <-> all_time)
            scroll_center_and_click(page.get_by_test_id("top10-mode-all_time"))
            page.wait_for_timeout(80)
            assert page.get_by_test_id("top10-mode-all_time").get_attribute("aria-pressed") == "true"
            scroll_center_and_click(page.get_by_test_id("top10-mode-daily"))
            page.wait_for_timeout(80)

            # Verify all 4 Universe switcher pills AND lazy show loading across all 12 shows
            for uid in UNIVERSE_IDS:
                scroll_center_and_click(page.get_by_test_id(f"universe-pill-{uid}"))
                page.wait_for_timeout(80)
                assert page.get_by_test_id(f"universe-pill-{uid}").get_attribute("aria-pressed") == "true"
                assert len(page.get_by_test_id("universe-meaning-line").inner_text().strip()) > 10
                assert_no_horizontal_overflow(page, f"mobile-universe-{uid}")

                for sid in UNIVERSE_SHOWS[uid]:
                    before_count = len(fetched_show_urls)
                    tile = page.get_by_test_id(f"show-hub-tile-{sid}")
                    scroll_center_and_click(tile)
                    page.wait_for_function(
                        "(tid) => document.querySelector(`[data-testid='${tid}']`)?.getAttribute('aria-selected') === 'true'",
                        arg=f"show-hub-tile-{sid}",
                    )
                    deadline = time.monotonic() + 12.0
                    while time.monotonic() < deadline:
                        if any(f"/data/shows/{sid}/episodes.json" in u for u in fetched_show_urls[before_count:]):
                            break
                        page.wait_for_timeout(50)
                    assert any(f"/data/shows/{sid}/episodes.json" in u for u in fetched_show_urls), (
                        f"Lazy fetch for /data/shows/{sid}/episodes.json did not occur"
                    )
                    assert_no_horizontal_overflow(page, f"mobile-switch-{sid}")

            # Switch back to unified 'all' (universe + show)
            scroll_center_and_click(page.get_by_test_id("universe-pill-all"))
            page.wait_for_timeout(120)

            # Unified Atlas check on mobile (all 4 chapters including Relationship Explorer)
            verify_unified_atlas(page, "mobile", screenshot_dir, saved_screenshots)
            page.evaluate("window.scrollTo(0, 0)")
            page.wait_for_timeout(100)

            # DetailModal check + multi-signal recommendation click-through
            page.get_by_test_id("hero-detail-btn").click()
            page.get_by_test_id("detail-modal").wait_for(state="visible", timeout=10000)
            assert_no_forbidden_terms(page, "mobile-detail-modal")
            assert_no_horizontal_overflow(page, "mobile-detail-modal")
            assert_detail_modal_quality(page, "mobile-detail-modal")
            assert_visible_thumbnails_healthy(page, "mobile-detail-modal", scope_selector="[data-testid='detail-modal']")
            saved_screenshots.append(save_screenshot(page, screenshot_dir, "detail_modal_390.png"))

            # Click first recommendation card inside DetailModal
            first_rec = page.locator("[data-testid='detail-recommendations'] [data-testid^='detail-rec-card-']").first
            scroll_center_and_click(first_rec)
            page.wait_for_timeout(200)
            page.get_by_test_id("detail-modal").wait_for(state="visible", timeout=10000)
            page.keyboard.press("Escape")
            page.get_by_test_id("detail-modal").wait_for(state="hidden")

            # SearchModal check (Tier-1.5 search_index.json across all 12 shows)
            page.get_by_test_id("header-search-btn").click()
            page.get_by_test_id("search-modal").wait_for(state="visible")
            deadline = time.monotonic() + 8.0
            while time.monotonic() < deadline and not fetched_search_urls:
                page.wait_for_timeout(50)
            assert len(fetched_search_urls) == 1, f"Expected single search_index.json fetch, got {fetched_search_urls}"

            for q in ("더 지니어스", "강식당", "유 퀴즈"):
                page.get_by_test_id("search-modal-input").fill(q)
                page.wait_for_timeout(120)
                assert page.locator("[data-testid^='search-result-']").count() >= 1, (
                    f"No search results for '{q}'"
                )
            # Verify special entry in SearchModal renders 특집 badge without 'null화' and opens DetailModal
            page.get_by_test_id("search-modal-input").fill("무모한 도전")
            page.wait_for_timeout(120)
            special_badges = page.locator("[data-testid^='search-special-badge-']")
            assert special_badges.count() >= 1, "Expected special badge in SearchModal for '무모한 도전'"
            assert "null화" not in page.get_by_test_id("search-modal").inner_text()
            assert_no_horizontal_overflow(page, "mobile-search-modal")
            page.locator("[data-testid^='search-result-'][data-kind='special'] button").nth(1).click()
            page.get_by_test_id("detail-modal").wait_for(state="visible", timeout=10000)
            assert "무모한 도전" in page.get_by_test_id("detail-modal").inner_text()
            page.keyboard.press("Escape")
            page.get_by_test_id("detail-modal").wait_for(state="hidden")

            # Tab 2: Specials (특집) vs Tab 3: Episodes (전체 회차) differentiation
            page.get_by_test_id("mobile-nav-tab-specials").click()
            page.get_by_test_id("specials-browse-view").wait_for(state="visible")
            page.get_by_test_id("browse-specials-list").wait_for(state="visible", timeout=10000)
            assert page.get_by_test_id("browse-timeline-strip").count() == 0
            assert "1화부터 정주행" in page.get_by_test_id("browse-specials-list").inner_text()
            assert_no_forbidden_terms(page, "mobile-specials")
            assert_no_horizontal_overflow(page, "mobile-specials")
            assert_visible_thumbnails_healthy(page, "mobile-specials", scope_selector="[data-testid='browse-specials-list']")
            saved_screenshots.append(save_screenshot(page, screenshot_dir, "specials_mobile_390.png"))

            page.get_by_test_id("mobile-nav-tab-episodes").click()
            page.get_by_test_id("browse-episodes-list").wait_for(state="visible", timeout=10000)
            page.get_by_test_id("browse-timeline-strip").wait_for(state="visible")
            assert_no_forbidden_terms(page, "mobile-episodes")
            assert_no_horizontal_overflow(page, "mobile-episodes")
            assert_visible_thumbnails_healthy(page, "mobile-episodes", scope_selector="[data-testid='browse-episodes-list']")
            saved_screenshots.append(save_screenshot(page, screenshot_dir, "episodes_mobile_390.png"))

            # Tab 4: Random (랜덤) — 4 Universe presets + 12 shows + 10+ spins without repeat
            page.get_by_test_id("mobile-nav-tab-random").click()
            page.get_by_test_id("instant-random-view").wait_for(state="visible")
            assert_no_forbidden_terms(page, "mobile-random")
            assert_no_horizontal_overflow(page, "mobile-random")
            assert_visible_thumbnails_healthy(page, "mobile-random", scope_selector="[data-testid='instant-random-view']")

            # Test Universe quick preset in Random
            scroll_center_and_click(page.get_by_test_id("random-universe-preset-brain_mystery"))
            page.wait_for_timeout(80)
            assert page.get_by_test_id("random-show-toggle-the_genius").get_attribute("aria-pressed") == "true"
            scroll_center_and_click(page.get_by_test_id("random-show-toggle-all"))
            page.wait_for_timeout(80)

            def read_random_batch() -> tuple[list[str], list[str]]:
                titles = []
                shows_seen = []
                for i in range(1, 7):
                    card = page.get_by_test_id(f"random-rec-card-{i}")
                    titles.append(card.locator("h2").inner_text().strip())
                    shows_seen.append(card.inner_text())
                return titles, shows_seen

            prev_titles: list[str] = []
            distinct_shows_across_spins: set[str] = set()
            show_short_labels = (
                "무한도전",
                "1박 2일",
                "런닝맨",
                "대탈출",
                "더 지니어스",
                "크라임씬",
                "신서유기",
                "강식당",
                "지구오락실",
                "출장 십오야",
                "유 퀴즈",
                "아는 형님",
            )

            for spin in range(11):
                cur_titles, cur_texts = read_random_batch()
                assert len(set(cur_titles)) == 6, f"Spin {spin} had duplicate cards: {cur_titles}"
                if prev_titles:
                    assert set(cur_titles).isdisjoint(set(prev_titles)), (
                        f"Spin {spin} repeated previous batch items: {cur_titles} vs {prev_titles}"
                    )
                for txt in cur_texts:
                    for lbl in show_short_labels:
                        if lbl in txt:
                            distinct_shows_across_spins.add(lbl)
                prev_titles = cur_titles
                if spin == 0:
                    saved_screenshots.append(save_screenshot(page, screenshot_dir, "random_mobile_390.png"))
                page.get_by_test_id("reshuffle-mood-btn").click()
                page.wait_for_timeout(60)

            assert len(distinct_shows_across_spins) >= 8, (
                f"Expected cross-show random diversity across >=8 of 12 shows, got {distinct_shows_across_spins}"
            )

            # =================================================================
            # B. NARROW MOBILE VIEWPORT (320x568)
            # =================================================================
            page.set_viewport_size({"width": 320, "height": 568})
            page.get_by_test_id("mobile-nav-tab-home").click()
            page.get_by_test_id("hero-billboard").wait_for(state="visible")
            page.wait_for_timeout(120)
            assert_no_forbidden_terms(page, "320x568-home")
            assert_no_horizontal_overflow(page, "320x568-home")
            saved_screenshots.append(save_screenshot(page, screenshot_dir, "narrow_320.png"))

            for tab_id, view_id in (
                ("mobile-nav-tab-specials", "browse-specials-list"),
                ("mobile-nav-tab-episodes", "browse-episodes-list"),
                ("mobile-nav-tab-random", "instant-random-view"),
            ):
                page.get_by_test_id(tab_id).click()
                page.get_by_test_id(view_id).wait_for(state="visible")
                assert_no_horizontal_overflow(page, f"320x568-{tab_id}")

            assert not failed_responses, f"HTTP >= 400 responses on mobile: {failed_responses}"
            mob_ctx.close()

            # =================================================================
            # C. TABLET VIEWPORT (768x1024)
            # =================================================================
            tab_ctx = browser.new_context(
                viewport={"width": 768, "height": 1024},
                is_mobile=False,
                has_touch=True,
            )
            tab_page = tab_ctx.new_page()
            attach_error_listeners(tab_page, page_errors, console_errors)
            tab_page.goto(base_url, wait_until="networkidle")
            tab_page.get_by_test_id("hero-billboard").wait_for(state="visible", timeout=15000)
            tab_page.get_by_test_id("show-hub-strip").wait_for(state="visible")
            assert_no_forbidden_terms(tab_page, "tablet-768")
            assert_no_horizontal_overflow(tab_page, "tablet-768")
            assert_visible_thumbnails_healthy(tab_page, "tablet-768-hero", scope_selector="[data-testid='hero-billboard']")
            saved_screenshots.append(save_screenshot(tab_page, screenshot_dir, "tablet_768.png"))
            tab_ctx.close()

            # =================================================================
            # D. DESKTOP VIEWPORT (1440x900)
            # =================================================================
            desk_ctx = browser.new_context(
                viewport={"width": 1440, "height": 900},
                is_mobile=False,
                has_touch=False,
            )
            desk_page = desk_ctx.new_page()
            attach_error_listeners(desk_page, page_errors, console_errors)
            desk_failed: list[str] = []
            desk_page.on(
                "response",
                lambda res: desk_failed.append(f"{res.status} {res.url}")
                if res.status >= 400 and "127.0.0.1" in res.url
                else None,
            )

            desk_page.goto(base_url, wait_until="networkidle")
            desk_page.get_by_test_id("hero-billboard").wait_for(state="visible", timeout=15000)
            desk_page.get_by_test_id("show-hub-strip").wait_for(state="visible")
            desk_page.get_by_test_id("top10-rail").wait_for(state="visible")

            assert_brand_logos_loaded(desk_page, "desktop-home")
            assert_no_forbidden_terms(desk_page, "desktop-home")
            assert_no_horizontal_overflow(desk_page, "desktop-home")
            assert_visible_thumbnails_healthy(desk_page, "desktop-hero", scope_selector="[data-testid='hero-billboard']")
            assert_visible_thumbnails_healthy(desk_page, "desktop-top10", scope_selector="[data-testid='top10-rail']")
            saved_screenshots.append(save_screenshot(desk_page, screenshot_dir, "home_desktop_1440.png"))

            # Desktop DetailModal check & screenshot
            desk_page.get_by_test_id("hero-detail-btn").click()
            desk_page.get_by_test_id("detail-modal").wait_for(state="visible", timeout=10000)
            assert_no_forbidden_terms(desk_page, "desktop-detail-modal")
            assert_no_horizontal_overflow(desk_page, "desktop-detail-modal")
            assert_detail_modal_quality(desk_page, "desktop-detail-modal")
            assert_visible_thumbnails_healthy(
                desk_page, "desktop-detail-modal", scope_selector="[data-testid='detail-modal']"
            )
            saved_screenshots.append(save_screenshot(desk_page, screenshot_dir, "detail_modal_1440.png"))
            desk_page.keyboard.press("Escape")
            desk_page.get_by_test_id("detail-modal").wait_for(state="hidden")

            verify_unified_atlas(
                desk_page,
                "desktop",
                screenshot_dir,
                saved_screenshots,
                capture_desktop_shot=True,
            )

            # Switch to a single new show (the_genius) on desktop and verify matrix + specials + episodes
            desk_page.evaluate("window.scrollTo(0, 0)")
            scroll_center_and_click(desk_page.get_by_test_id("show-hub-tile-the_genius"))
            desk_page.get_by_test_id("atlas-broadcast-matrix").wait_for(state="visible", timeout=10000)
            assert desk_page.locator("[data-testid^='atlas-cell-']").count() == 48

            for nav_id, view_id in (
                ("nav-tab-specials", "browse-specials-list"),
                ("nav-tab-episodes", "browse-episodes-list"),
                ("nav-tab-random", "instant-random-view"),
            ):
                desk_page.get_by_test_id(nav_id).click()
                desk_page.get_by_test_id(view_id).wait_for(state="visible", timeout=10000)
                assert_no_forbidden_terms(desk_page, f"desktop-{nav_id}")
                assert_no_horizontal_overflow(desk_page, f"desktop-{nav_id}")

            assert not desk_failed, f"HTTP >= 400 responses on desktop: {desk_failed}"
            desk_ctx.close()

            assert not page_errors, f"Uncaught page errors: {page_errors}"
            assert not console_errors, f"Console errors: {console_errors}"
            browser.close()

        for shot in saved_screenshots:
            print(f"SCREENSHOT_SAVED: {shot}")
        print(
            "YENEUNGFLIX V3 E2E PASSED: 390x844, 320x568, 768x1024, 1440x900 + "
            "/yeneung-flix/ subpath preview, 4 universes, 12 shows lazy-loaded, 4 tabs, 4 atlas charts, 0 errors, 0 overflow."
        )
    finally:
        terminate_process_tree(preview_proc)


if __name__ == "__main__":
    run_e2e()
