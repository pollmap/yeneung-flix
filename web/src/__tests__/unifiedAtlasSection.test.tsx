import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UnifiedAtlasSection } from '../components/atlas/UnifiedAtlasSection';
import { installAllTestDatasets } from './testDataset';

afterEach(() => {
  cleanup();
});

describe('UnifiedAtlasSection (all 4 charts in unified and single-show modes)', () => {
  it('renders all 4 atlas visualizations and supports interactive controls in unified all mode', () => {
    const { shows, hub } = installAllTestDatasets();
    const onOpenDetail = vi.fn();
    const onSelectYearFilter = vi.fn();

    render(
      <UnifiedAtlasSection
        hub={hub}
        shows={shows}
        loadedShow={null}
        urlMode="https"
        onOpenDetail={onOpenDetail}
        onOpenQueueSheet={vi.fn()}
        onSelectYearFilter={onSelectYearFilter}
      />
    );

    expect(screen.getByTestId('unified-atlas-section')).toBeTruthy();

    // 1. TemporalStreamMatrix
    const stream = screen.getByTestId('atlas-streamgraph');
    expect(stream.textContent).toContain('01 · TEMPORAL STREAM');
    fireEvent.click(stream.querySelector('button[aria-pressed]')!);
    const formatBtn = Array.from(stream.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('7대 포맷 흐름')
    );
    expect(formatBtn).toBeTruthy();
    fireEvent.click(formatBtn!);
    expect(formatBtn!.getAttribute('aria-pressed')).toBe('true');

    // 2. DnaRadarViz (toggles across 6 shows + unified play plan)
    const radar = screen.getByTestId('atlas-dna-radar');
    expect(radar.textContent).toContain('02 · CONTENT DNA RADAR');
    fireEvent.click(screen.getByTestId('radar-toggle-earth_arcade'));
    expect(radar.textContent).toContain('지구오락실');
    expect(radar.querySelector('a[href*="youtube.com"], button[data-testid*="play"]')).toBeTruthy();

    // 3. MultidimExplorerViz (metric switch + bubble click + unified play plan)
    const explorer = screen.getByTestId('atlas-4d-explorer');
    expect(explorer.textContent).toContain('03 · ARCHIVE DISTRIBUTION');
    expect(explorer.textContent).not.toContain('X축');
    const intensityBtn = Array.from(explorer.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('몰입 강도')
    );
    fireEvent.click(intensityBtn!);
    expect(intensityBtn!.getAttribute('aria-pressed')).toBe('true');

    const bubbles = explorer.querySelectorAll('[data-testid^="atlas-4d-bubble-"]');
    expect(bubbles.length).toBeGreaterThanOrEqual(6);
    fireEvent.click(bubbles[bubbles.length - 1]);
    expect(explorer.querySelector('a[href*="youtube.com"]')).toBeTruthy();

    // 4. LineageContactAtlas (6 show tracks + 12 contact sheet stills + unified play plan)
    const tracks = screen.getByTestId('atlas-lineage-tracks');
    expect(tracks.textContent).toContain('04 · SIGNATURE LINEAGES');
    expect(tracks.querySelectorAll('[data-testid^="atlas-lineage-track-"]')).toHaveLength(6);

    const nodes = tracks.querySelectorAll('[data-testid^="atlas-lineage-node-"]');
    expect(nodes.length).toBeGreaterThanOrEqual(6);
    fireEvent.click(nodes[nodes.length - 1]);
    expect(screen.getByTestId('atlas-lineage-detail')).toBeTruthy();
    expect(screen.getByTestId('atlas-lineage-play-btn')).toBeTruthy();

    const contactSheet = screen.getByTestId('atlas-contact-sheet');
    expect(contactSheet.querySelectorAll('article')).toHaveLength(12);
    expect(contactSheet.textContent).toContain('#01');
    expect(contactSheet.textContent).toContain('#12');
  });

  it('switches to single-show broadcast matrix and era/special radar modes when loadedShow is set', () => {
    const { shows, hub, datasets } = installAllTestDatasets();
    const onSelectYearFilter = vi.fn();

    render(
      <UnifiedAtlasSection
        hub={hub}
        shows={shows}
        loadedShow={datasets.mudo}
        urlMode="https"
        onOpenDetail={vi.fn()}
        onOpenQueueSheet={vi.fn()}
        onSelectYearFilter={onSelectYearFilter}
      />
    );

    expect(screen.getByTestId('atlas-broadcast-matrix')).toBeTruthy();
    expect(screen.getByTestId('atlas-episode-inspector')).toBeTruthy();
    expect(
      screen.getByTestId('atlas-broadcast-matrix').querySelectorAll('[data-testid^="atlas-cell-"]')
    ).toHaveLength(datasets.mudo.episodes.length);

    fireEvent.click(screen.getByTestId('atlas-matrix-mode-status'));
    expect(screen.getByTestId('atlas-matrix-mode-status').getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(screen.getByTestId('atlas-radar-mode-specials'));
    expect(screen.getByTestId('atlas-radar-mode-specials').getAttribute('aria-pressed')).toBe(
      'true'
    );
  });
});
