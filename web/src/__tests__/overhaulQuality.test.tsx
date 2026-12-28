import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NetflixHeader } from '../components/NetflixHeader';
import { YeneungFlixLogo } from '../components/BrandAssets';
import { ShowHubStrip } from '../components/ShowHubStrip';
import { TitleCard } from '../components/TitleCard';
import { Top10Rail } from '../components/Top10Rail';
import { ORDERED_SHOW_IDS, buildOntologyLabelMap } from '../lib/formatters';
import { installAllTestDatasets } from './testDataset';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIR = path.resolve(__dirname, '../..');
const SRC_DIR = path.resolve(WEB_DIR, 'src');
const PUBLIC_DIR = path.resolve(WEB_DIR, 'public');

const BANNED_STRINGS = [
  '온톨로지',
  '지식 그래프',
  '노드',
  '엣지',
  'X축',
  '내 기록',
  '시청 기록',
  '봤어요',
  '시청 완료',
  '완료',
  '찜한 화',
  '안 본 화',
  '취향 추천',
  '1 / 5단계',
  '촬영지 지도',
  '미확보',
  '(예시)',
  '발표자 해석',
  '반론에 답한다',
  '5대 광역시',
  'TODO',
];

function walkFiles(dir: string, exts?: readonly string[]): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '__tests__' || entry.name === 'node_modules') continue;
      out.push(...walkFiles(full, exts));
    } else if (!exts || exts.some((ext) => entry.name.toLowerCase().endsWith(ext))) {
      out.push(full);
    }
  }
  return out;
}

afterEach(() => {
  cleanup();
});

describe('YeneungFlix Overhaul Quality & Zero-Bloat Guards (12 Shows / 4 Universes)', () => {
  it('contains zero forbidden legacy strings across web/src, index.html, and manifest.webmanifest', () => {
    const filesToCheck = [
      ...walkFiles(SRC_DIR, ['.ts', '.tsx']),
      path.join(WEB_DIR, 'index.html'),
      path.join(PUBLIC_DIR, 'manifest.webmanifest'),
    ];

    for (const filePath of filesToCheck) {
      const content = fs.readFileSync(filePath, 'utf-8');
      for (const term of BANNED_STRINGS) {
        expect(content, `Forbidden term '${term}' found in ${filePath}`).not.toContain(term);
      }
    }
  });

  it('contains zero .slice(0, 3) cast truncation or 외 N명/+N명 patterns in components', () => {
    const componentFiles = walkFiles(path.join(SRC_DIR, 'components'), ['.ts', '.tsx']);
    for (const filePath of componentFiles) {
      const content = fs.readFileSync(filePath, 'utf-8');
      expect(content, `.slice(0, 3) forbidden in ${filePath}`).not.toContain('.slice(0, 3)');
      expect(content, `외 N명 truncation forbidden in ${filePath}`).not.toMatch(/외\s*\d+\s*명/);
      expect(content, `+N명 truncation forbidden in ${filePath}`).not.toMatch(/\+\s*\d+\s*명/);
    }
  });

  it('has zero .svg files in web/public and all 12 raster PNG brand/icon assets', () => {
    const svgInPublic = walkFiles(PUBLIC_DIR, ['.svg']);
    expect(svgInPublic).toEqual([]);

    const distDir = path.join(WEB_DIR, 'dist');
    if (fs.existsSync(distDir)) {
      expect(walkFiles(distDir, ['.svg'])).toEqual([]);
    }

    const requiredAssets = [
      'favicon.ico',
      'og-image.png',
      'manifest.webmanifest',
      'brand/yeneungflix-logo.png',
      ...ORDERED_SHOW_IDS.map((id) => `brand/${id}.png`),
      'icons/favicon-16.png',
      'icons/favicon-32.png',
      'icons/apple-touch-icon-180.png',
      'icons/icon-192.png',
      'icons/icon-512.png',
    ];
    for (const rel of requiredAssets) {
      const full = path.join(PUBLIC_DIR, rel);
      expect(fs.existsSync(full), `Missing asset: ${full}`).toBe(true);
    }
  });

  it('enforces single 16:9 still per Top10Rail card and 840x200 (4.2) 12-logo composite lockup', () => {
    const { shows, hub, relationships, datasets } = installAllTestDatasets();

    const { container: headerContainer } = render(
      <NetflixHeader
        activeTab="home"
        onTabChange={vi.fn()}
        searchQuery=""
        onOpenSearch={vi.fn()}
        onShufflePick={vi.fn()}
        urlMode="https"
        onOpenYouTubeGuide={vi.fn()}
      />
    );
    expect(headerContainer.querySelector('.mudo-logo-sticker')).toBeNull();
    const logoImg = headerContainer.querySelector('img[alt*="로고"]') as HTMLImageElement | null;
    expect(logoImg?.getAttribute('src')).toContain('brand/yeneungflix-logo.png');
    expect(logoImg?.className).not.toContain('drop-shadow');
    const defaultW = Number(logoImg?.getAttribute('width'));
    const defaultH = Number(logoImg?.getAttribute('height'));
    expect(defaultH).toBeGreaterThan(0);
    expect(defaultW / defaultH).toBeCloseTo(840 / 200, 1);

    const { container: scaledLogoContainer } = render(<YeneungFlixLogo height={50} />);
    const scaledImg = scaledLogoContainer.querySelector('img') as HTMLImageElement;
    expect(Number(scaledImg.getAttribute('width'))).toBe(210);
    expect(Number(scaledImg.getAttribute('height'))).toBe(50);
    expect(scaledImg.className).not.toContain('drop-shadow');

    render(
      <ShowHubStrip
        shows={shows}
        activeShow="all"
        activeUniverse="all"
        relationships={relationships}
        onSelectShow={vi.fn()}
        onSelectUniverse={vi.fn()}
      />
    );
    const hubEl = screen.getByTestId('show-hub-strip');
    expect(hubEl.querySelectorAll('img').length).toBe(12);

    render(
      <Top10Rail
        title="예능플릭스 TOP 10"
        hub={hub}
        relationships={relationships}
        loadedShows={datasets}
        shows={shows}
        urlMode="https"
        onOpenDetail={vi.fn()}
        onOpenQueueSheet={vi.fn()}
      />
    );
    const top10El = screen.getByTestId('top10-rail');
    expect(top10El.querySelectorAll('[data-testid^="top10-item-"]').length).toBe(10);
    // No 4-cut collage grid inside Top10Rail
    expect(top10El.querySelector('.grid-cols-2')).toBeNull();
    for (let i = 1; i <= 10; i += 1) {
      const card = screen.getByTestId(`top10-item-${i}`);
      expect(card.querySelectorAll('img').length).toBeLessThanOrEqual(1);
    }
  });

  it('renders {N}부작 without leftover synthetic N letter badge on multi-episode TitleCards', () => {
    const { shows, hub, datasets } = installAllTestDatasets();
    const multiSpecialUnit = hub.hero_candidates[0];

    for (const variant of ['rail', 'grid'] as const) {
      const { container, unmount } = render(
        <TitleCard
          item={multiSpecialUnit}
          loadedShows={datasets}
          shows={shows}
          urlMode="https"
          variant={variant}
          onOpenDetail={vi.fn()}
          onOpenQueueSheet={vi.fn()}
        />
      );
      expect(container.textContent).toContain(`${multiSpecialUnit.episode_count}부작`);
      const exactNSpans = Array.from(container.querySelectorAll('span')).filter(
        (el) => el.textContent?.trim() === 'N'
      );
      expect(exactNSpans).toHaveLength(0);
      unmount();
    }
  });

  it('translates all 38 audited ontology keys and every real show ontology key into Korean without raw English snake_case leakage', () => {
    const auditedKeys = [
      'background_easy',
      'binge_arc',
      'comfort_watch',
      'deep_fan_cut',
      'first_timer_pick',
      'guest_pick',
      'high_focus',
      'high_focus_pick',
      'late_night_chill',
      'meal_companion',
      'medium_engage',
      'highlight_clip',
      'group_all',
      'guest_spotlight',
      'eun_jiwon',
      'gil',
      'haha',
      'hawasu',
      'hwang_kwanghee',
      'jeong_hyungdon',
      'jeong_junha',
      'ji_sangryeol',
      'jo_seho',
      'junjin',
      'kang_hodong',
      'kim_c',
      'kim_jongmin',
      'lee_seunggi',
      'lee_soogeun',
      'mc_mong',
      'no_hongchul',
      'noh_hongchul',
      'nomad_chul',
      'park_myungsoo',
      'seopseop_line',
      'uhm_taewoong',
      'yang_sehyung',
      'yoo_jaeseok',
    ];

    const defaultMap = buildOntologyLabelMap();
    for (const key of auditedKeys) {
      const label = defaultMap.get(key);
      expect(label, `Missing Korean label for ontology key '${key}'`).toBeTruthy();
      expect(label!, `Raw snake_case key leaked for '${key}': ${label}`).not.toMatch(/[a-z_]{4,}/);
    }

    const realShowsPath = path.join(PUBLIC_DIR, 'data', 'shows.json');
    if (fs.existsSync(realShowsPath)) {
      const realShows = JSON.parse(fs.readFileSync(realShowsPath, 'utf-8'));
      const fullMap = buildOntologyLabelMap(undefined, realShows);
      for (const sid of ORDERED_SHOW_IDS) {
        const epPath = path.join(PUBLIC_DIR, 'data', 'shows', sid, 'episodes.json');
        if (!fs.existsSync(epPath)) continue;
        const eps = JSON.parse(fs.readFileSync(epPath, 'utf-8'));
        for (const ep of eps) {
          const o = ep.ontology ?? {};
          for (const field of ['format', 'themes', 'members_focus', 'mood', 'viewing_context']) {
            for (const key of o[field] ?? []) {
              const label = fullMap.get(key);
              expect(label, `Missing label for ${sid}/${ep.episode_id} (${field}:${key})`).toBeTruthy();
              expect(label!).not.toMatch(/[a-z_]{4,}/);
            }
          }
          if (o.intensity) {
            const label = fullMap.get(o.intensity);
            expect(label, `Missing intensity label for ${sid}/${ep.episode_id} (${o.intensity})`).toBeTruthy();
            expect(label!).not.toMatch(/[a-z_]{4,}/);
          }
        }
      }
    }
  });
});
