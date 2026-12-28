import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UnifiedAtlasSection } from '../components/atlas/UnifiedAtlasSection';
import { installAllTestDatasets } from './testDataset';

afterEach(() => {
  cleanup();
});

describe('UnifiedAtlasSection (4 dark editorial chapters including Relationship Explorer)', () => {
  it('renders all 4 atlas chapters and supports interactive controls in unified all mode', () => {
    const { shows, hub, relationships } = installAllTestDatasets();
    const onOpenDetail = vi.fn();
    const onSelectYearFilter = vi.fn();

    render(
      <UnifiedAtlasSection
        hub={hub}
        shows={shows}
        relationships={relationships}
        loadedShow={null}
        activeUniverse="all"
        urlMode="https"
        onOpenDetail={onOpenDetail}
        onOpenQueueSheet={vi.fn()}
        onSelectYearFilter={onSelectYearFilter}
      />
    );

    expect(screen.getByTestId('unified-atlas-section')).toBeTruthy();

    // 01. TemporalStreamMatrix (with 4-Universe view toggle)
    const stream = screen.getByTestId('atlas-streamgraph');
    expect(stream.textContent).toContain('01 · TEMPORAL STREAM');
    const universeBtn = Array.from(stream.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('유니버스별')
    );
    expect(universeBtn).toBeTruthy();
    fireEvent.click(universeBtn!);
    expect(universeBtn!.getAttribute('aria-pressed')).toBe('true');
    const formatBtn = Array.from(stream.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('7대 포맷 흐름')
    );
    expect(formatBtn).toBeTruthy();
    fireEvent.click(formatBtn!);
    expect(formatBtn!.getAttribute('aria-pressed')).toBe('true');

    // 02. DnaRadarViz (toggles across 12 shows)
    const radar = screen.getByTestId('atlas-dna-radar');
    expect(radar.textContent).toContain('02 · CONTENT DNA RADAR');
    fireEvent.click(screen.getByTestId('radar-toggle-crime_scene'));
    expect(radar.textContent).toContain('크라임씬');
    expect(radar.querySelector('a[href*="youtube.com"], button[data-testid*="play"]')).toBeTruthy();

    // 03. RelationshipExplorerViz (filter pills + show focus + bridge episode click)
    const relExplorer = screen.getByTestId('atlas-relationship-explorer');
    expect(relExplorer.textContent).toContain('03 · SHOW LINEAGE & UNIVERSE CONNECTIONS');
    fireEvent.click(screen.getByTestId('rel-filter-spinoff_direct'));
    const inspector = screen.getByTestId('rel-inspector');
    expect(inspector.textContent).toContain('직계 외전');
    expect(screen.getByTestId('rel-meaning-ko').textContent).toContain('신서유기');

    const bridgeBtn = inspector.querySelector('[data-testid^="rel-bridge-"]')!;
    fireEvent.click(bridgeBtn);
    expect(onOpenDetail).toHaveBeenCalled();

    // 04. MultidimExplorerViz & 35mm Contact Sheet (12 stills across 12 shows)
    const explorer = screen.getByTestId('atlas-4d-explorer');
    expect(explorer.textContent).toContain('04 · ARCHIVE DISTRIBUTION');
    expect(explorer.textContent).not.toContain('X축');
    const intensityBtn = Array.from(explorer.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('몰입 강도')
    );
    fireEvent.click(intensityBtn!);
    expect(intensityBtn!.getAttribute('aria-pressed')).toBe('true');

    const bubbles = explorer.querySelectorAll('[data-testid^="atlas-4d-bubble-"]');
    expect(bubbles.length).toBeGreaterThanOrEqual(12);
    fireEvent.click(bubbles[bubbles.length - 1]);
    expect(explorer.querySelector('a[href*="youtube.com"]')).toBeTruthy();

    const contactSheet = screen.getByTestId('atlas-contact-sheet');
    expect(contactSheet.querySelectorAll('article')).toHaveLength(12);
    expect(contactSheet.textContent).toContain('#01');
    expect(contactSheet.textContent).toContain('#12');
  });

  it('switches to single-show broadcast matrix, era/special radar, and anchored relationship view when loadedShow is set', () => {
    const { shows, hub, relationships, datasets } = installAllTestDatasets();
    const onSelectYearFilter = vi.fn();

    render(
      <UnifiedAtlasSection
        hub={hub}
        shows={shows}
        relationships={relationships}
        loadedShow={datasets.the_genius}
        activeUniverse="brain_mystery"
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
    ).toHaveLength(datasets.the_genius.episodes.length);

    fireEvent.click(screen.getByTestId('atlas-matrix-mode-status'));
    expect(screen.getByTestId('atlas-matrix-mode-status').getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(screen.getByTestId('atlas-radar-mode-specials'));
    expect(screen.getByTestId('atlas-radar-mode-specials').getAttribute('aria-pressed')).toBe(
      'true'
    );

    // Relationship explorer is anchored on the_genius
    expect(screen.getByTestId('rel-show-the_genius').getAttribute('aria-pressed')).toBe('true');
  });
});
