import { describe, expect, it } from 'vitest';
import {
  ALL_SHOW_IDS,
  UNIFIED_END_YEAR,
  UNIFIED_START_YEAR,
  buildShowArchiveAverageDna,
  buildShowComparisonRadarSeries,
  buildSingleShowRadarSeries,
  buildUnifiedExplorerData,
  buildUnifiedLineageAndContactSheet,
  buildUnifiedStreamData,
} from '../lib/atlasVizData';
import { installAllTestDatasets } from './testDataset';

describe('atlasVizData (4 editorial viz builders in unified and single-show modes)', () => {
  it('buildUnifiedStreamData spans 2005–2026 in all mode and switches to show episodes in single-show mode', () => {
    const { hub, datasets } = installAllTestDatasets();

    const unifiedStream = buildUnifiedStreamData(hub, null);
    expect(unifiedStream).toHaveLength(UNIFIED_END_YEAR - UNIFIED_START_YEAR + 1);
    expect(unifiedStream[0].year).toBe(2005);
    expect(unifiedStream[unifiedStream.length - 1].year).toBe(2026);
    const totalUnified = unifiedStream.reduce((sum, pt) => sum + pt.totalEpisodes, 0);
    expect(totalUnified).toBe(24);

    const geStream = buildUnifiedStreamData(hub, datasets.great_escape);
    const geTotal = geStream.reduce((sum, pt) => sum + pt.totalEpisodes, 0);
    expect(geTotal).toBe(datasets.great_escape.episodes.length);
    expect(geStream.find((pt) => pt.year === 2018)?.showCounts.great_escape).toBe(4);
  });

  it('buildShowComparisonRadarSeries and buildSingleShowRadarSeries return 6-axis DNA profiles', () => {
    const { shows, hub, datasets } = installAllTestDatasets();

    const compared = buildShowComparisonRadarSeries(
      hub,
      ALL_SHOW_IDS,
      shows
    );
    expect(compared).toHaveLength(6);
    for (const series of compared) {
      expect(series.axes).toHaveLength(7);
      for (const ax of series.axes) {
        expect(ax.value).toBeGreaterThanOrEqual(0);
        expect(ax.value).toBeLessThanOrEqual(100);
      }
    }

    const eraSeries = buildSingleShowRadarSeries(datasets.mudo, 'eras');
    expect(eraSeries).toHaveLength(datasets.mudo.eras.length);
    expect(eraSeries[0].axes).toHaveLength(6);

    const specialSeries = buildSingleShowRadarSeries(datasets.great_escape, 'specials');
    expect(specialSeries.length).toBeGreaterThanOrEqual(1);
    expect(specialSeries[0].axes).toHaveLength(6);

    const avgAxes = buildShowArchiveAverageDna(datasets.mudo);
    expect(avgAxes).toHaveLength(6);
  });

  it('buildUnifiedExplorerData computes coordinates and deterministic jitter in both modes', () => {
    const { hub, datasets } = installAllTestDatasets();

    const hubSpecials = buildUnifiedExplorerData(hub, null, 'specials');
    expect(hubSpecials.length).toBeGreaterThanOrEqual(6);
    expect(new Set(hubSpecials.map((d) => d.showId)).size).toBe(6);
    for (const item of hubSpecials) {
      expect(item.xPct).toBeGreaterThanOrEqual(0);
      expect(item.xPct).toBeLessThanOrEqual(100);
      expect(item.durationMin).toBeGreaterThan(0);
    }

    const geSpecials = buildUnifiedExplorerData(hub, datasets.great_escape, 'specials');
    expect(geSpecials).toHaveLength(datasets.great_escape.specials.length);
    // Shared compilation arc in mock great_escape uses 4200s (70m) without double-counting
    const multiArc = geSpecials.find((d) => d.id === 'great_escape-sp-multi');
    expect(multiArc?.durationMin).toBe(70);

    const geEpisodes = buildUnifiedExplorerData(hub, datasets.great_escape, 'episodes');
    expect(geEpisodes).toHaveLength(datasets.great_escape.episodes.length);
  });

  it('buildUnifiedLineageAndContactSheet covers all 6 shows and supports single-show era filtering', () => {
    const { hub, datasets } = installAllTestDatasets();

    const unified = buildUnifiedLineageAndContactSheet(hub, null, { limit: 12 });
    expect(unified.lineageTracks).toHaveLength(6);
    expect(new Set(unified.lineageTracks.map((t) => t.showId))).toEqual(new Set(ALL_SHOW_IDS));
    expect(unified.contactSheet).toHaveLength(12);
    // 2 stills per show in round-robin across 6 shows
    for (const showId of ALL_SHOW_IDS) {
      expect(unified.contactSheet.filter((c) => c.showId === showId)).toHaveLength(2);
    }

    const single = buildUnifiedLineageAndContactSheet(hub, datasets.earth_arcade, {
      eraId: 'earth_arcade-era-1',
      limit: 12,
    });
    expect(single.lineageTracks.length).toBeGreaterThanOrEqual(1);
    expect(single.lineageTracks.every((t) => t.showId === 'earth_arcade')).toBe(true);
    expect(single.contactSheet.every((c) => c.showId === 'earth_arcade')).toBe(true);
  });
});
