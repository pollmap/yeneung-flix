import { describe, expect, it } from 'vitest';
import {
  ALL_SHOW_IDS,
  UNIFIED_END_YEAR,
  UNIFIED_START_YEAR,
  buildShowArchiveAverageDna,
  buildShowComparisonRadarSeries,
  buildSingleShowRadarSeries,
  buildUnifiedContactSheet,
  buildUnifiedExplorerData,
  buildUnifiedStreamData,
  filterShowRelationships,
  getConnectedPartnerShowIds,
  getEpisodeDurationMin,
  getRelationshipCountByType,
} from '../lib/atlasVizData';
import { installAllTestDatasets } from './testDataset';

describe('atlasVizData (12-show, 4-universe editorial viz builders & relationship helpers)', () => {
  it('buildUnifiedStreamData spans 2005–2026 across 12 shows and supports universe filtering', () => {
    const { shows, hub, relationships, datasets } = installAllTestDatasets();

    const unifiedStream = buildUnifiedStreamData(hub, null, 'all', shows, relationships);
    expect(unifiedStream).toHaveLength(UNIFIED_END_YEAR - UNIFIED_START_YEAR + 1);
    expect(unifiedStream[0].year).toBe(2005);
    expect(unifiedStream[unifiedStream.length - 1].year).toBe(2026);
    const totalUnified = unifiedStream.reduce((sum, pt) => sum + pt.totalEpisodes, 0);
    expect(totalUnified).toBe(48); // 12 shows * 4 mock episodes

    const brainStream = buildUnifiedStreamData(hub, null, 'brain_mystery', shows, relationships);
    const brainTotal = brainStream.reduce((sum, pt) => sum + pt.totalEpisodes, 0);
    expect(brainTotal).toBe(12); // 3 brain_mystery shows * 4 episodes

    const geStream = buildUnifiedStreamData(hub, datasets.great_escape);
    const geTotal = geStream.reduce((sum, pt) => sum + pt.totalEpisodes, 0);
    expect(geTotal).toBe(datasets.great_escape.episodes.length);
    expect(geStream.find((pt) => pt.year === 2018)?.showCounts.great_escape).toBe(4);
  });

  it('buildShowComparisonRadarSeries and buildSingleShowRadarSeries cover all 12 shows', () => {
    const { shows, hub, datasets } = installAllTestDatasets();

    const compared = buildShowComparisonRadarSeries(hub, ALL_SHOW_IDS, shows);
    expect(compared).toHaveLength(12);
    for (const series of compared) {
      expect(series.axes).toHaveLength(7);
      for (const ax of series.axes) {
        expect(ax.value).toBeGreaterThanOrEqual(0);
        expect(ax.value).toBeLessThanOrEqual(100);
      }
    }

    const eraSeries = buildSingleShowRadarSeries(datasets.the_genius, 'eras');
    expect(eraSeries).toHaveLength(datasets.the_genius.eras.length);
    expect(eraSeries[0].axes).toHaveLength(6);

    const specialSeries = buildSingleShowRadarSeries(datasets.great_escape, 'specials');
    expect(specialSeries.length).toBeGreaterThanOrEqual(1);
    expect(specialSeries[0].axes).toHaveLength(6);

    const avgAxes = buildShowArchiveAverageDna(datasets.mudo);
    expect(avgAxes).toHaveLength(6);
  });

  it('getEpisodeDurationMin caps multi-episode season compilations so Y-axis scaling is never flattened', () => {
    const { hub, datasets } = installAllTestDatasets();
    const csCompilationEp = datasets.crime_scene.episodes[1];
    expect(csCompilationEp.youtube.parts[0].duration_sec).toBe(72000); // 20h season compilation
    expect(csCompilationEp.youtube.compilation_scope_ko).toBeTruthy();

    // Normalized to runtime_min_est (75m), NOT 1200m
    expect(getEpisodeDurationMin(csCompilationEp)).toBe(75);

    const csEpisodes = buildUnifiedExplorerData(hub, datasets.crime_scene, 'episodes');
    for (const item of csEpisodes) {
      expect(item.durationMin).toBeLessThanOrEqual(240);
    }

    const hubSpecials = buildUnifiedExplorerData(hub, null, 'specials');
    expect(new Set(hubSpecials.map((d) => d.showId)).size).toBe(12);

    // Regression: unified hub mega-compilation (kb-sp-02-girlgroup-legend style: 11 eps, 106,409s = 1,773.5m)
    const hubWithMega = {
      ...hub,
      hero_candidates: [
        ...hub.hero_candidates,
        {
          ...hub.hero_candidates[0],
          id: 'kb-sp-02-girlgroup-legend',
          kind: 'special' as const,
          show_id: 'knowing_bros' as const,
          title_ko: '걸그룹 전학생 레전드 아크',
          year_label: '2016~2023',
          air_date: '2016-04-30',
          availability_status: 'official_compilation' as const,
          entry_episode_id: 'kb-s01-e394',
          special_id: 'kb-sp-02-girlgroup-legend',
          episode_count: 11,
          total_duration_sec: 106409,
        },
        {
          ...hub.hero_candidates[0],
          id: 'single-giant-comp',
          kind: 'special' as const,
          show_id: 'knowing_bros' as const,
          title_ko: '단일 초대형 합본',
          year_label: '2022',
          air_date: '2022-01-01',
          availability_status: 'full_available' as const,
          entry_episode_id: 'kb-s01-e001',
          special_id: 'single-giant-comp',
          episode_count: 1,
          total_duration_sec: 78000,
        },
      ],
    };
    const normalizedUnified = buildUnifiedExplorerData(hubWithMega, null, 'specials');
    const kbMega = normalizedUnified.find((d) => d.id === 'kb-sp-02-girlgroup-legend');
    const singleMega = normalizedUnified.find((d) => d.id === 'single-giant-comp');
    expect(kbMega?.durationMin).toBeLessThanOrEqual(825);
    expect(singleMega?.durationMin).toBe(90);
  });

  it('buildUnifiedContactSheet returns 1 still per show across all 12 shows in unified mode and supports era/universe filters', () => {
    const { shows, hub, relationships, datasets } = installAllTestDatasets();

    const unifiedSheet = buildUnifiedContactSheet(hub, null, {
      limit: 12,
      shows,
      relationships,
    });
    expect(unifiedSheet).toHaveLength(12);
    expect(new Set(unifiedSheet.map((c) => c.showId))).toEqual(new Set(ALL_SHOW_IDS));

    const naSheet = buildUnifiedContactSheet(hub, null, {
      limit: 12,
      activeUniverse: 'na_pd_universe',
      shows,
      relationships,
    });
    expect(naSheet.every((c) => ['njttw', 'kangs_kitchen', 'earth_arcade', 'game_caterers'].includes(c.showId))).toBe(true);

    const singleSheet = buildUnifiedContactSheet(hub, datasets.earth_arcade, {
      eraId: 'earth_arcade-era-1',
      limit: 12,
    });
    expect(singleSheet.every((c) => c.showId === 'earth_arcade')).toBe(true);
  });

  it('relationship graph helpers filter by relation_type, showId, universeId, and compute partner shows', () => {
    const { relationships } = installAllTestDatasets();

    const counts = getRelationshipCountByType(relationships);
    expect(counts.spinoff_direct).toBeGreaterThanOrEqual(1);
    expect(counts.pd_lineage).toBeGreaterThanOrEqual(4);
    expect(counts.cast_bridge).toBeGreaterThanOrEqual(4);

    const spinoffs = filterShowRelationships(relationships, { relationType: 'spinoff_direct' });
    expect(spinoffs.some((r) => r.from_show_id === 'njttw' && r.to_show_id === 'kangs_kitchen')).toBe(true);

    const geniusPartners = getConnectedPartnerShowIds(relationships, 'the_genius');
    expect(geniusPartners).toContain('great_escape');
    expect(geniusPartners).toContain('crime_scene');
  });
});
