import { describe, expect, it } from 'vitest';
import { computeTop10Ranking } from '../lib/top10Engine';
import { SHOW_UNIVERSE_BY_ID } from '../lib/formatters';
import { installAllTestDatasets } from './testDataset';

describe('top10Engine (deterministic daily rotation, all_time ranking & scope diversity)', () => {
  it('produces deterministic daily TOP 10 for the same dateSeed and rotates across different dates', () => {
    const { hub, relationships, datasets } = installAllTestDatasets();

    const dayA1 = computeTop10Ranking({
      hub,
      loadedShows: datasets,
      relationships,
      mode: 'daily',
      scope: { kind: 'all' },
      dateSeed: '2026-12-28',
    });
    const dayA2 = computeTop10Ranking({
      hub,
      loadedShows: datasets,
      relationships,
      mode: 'daily',
      scope: { kind: 'all' },
      dateSeed: '2026-12-28',
    });
    const dayB = computeTop10Ranking({
      hub,
      loadedShows: datasets,
      relationships,
      mode: 'daily',
      scope: { kind: 'all' },
      dateSeed: '2026-12-29',
    });

    expect(dayA1).toHaveLength(10);
    expect(dayA1.map((x) => `${x.unit.id}`)).toEqual(dayA2.map((x) => `${x.unit.id}`));
    expect(dayA1[0].rank).toBe(1);
    expect(dayA1[9].rank).toBe(10);
    for (const item of dayA1) {
      expect(item.rank_reason_ko.length).toBeGreaterThan(4);
      expect(item.unit.availability_status).not.toBe('unavailable_on_youtube');
    }

    // Across different dateSeeds, ranking order rotates
    expect(dayA1.map((x) => x.unit.id)).not.toEqual(dayB.map((x) => x.unit.id));
  });

  it('enforces cross-show diversity cap in all scope and filters strictly in universe & show scopes', () => {
    const { hub, relationships, datasets } = installAllTestDatasets();

    const allTime = computeTop10Ranking({
      hub,
      loadedShows: {},
      relationships,
      mode: 'all_time',
      scope: { kind: 'all' },
    });
    expect(allTime).toHaveLength(10);
    const countsAll = new Map<string, number>();
    for (const entry of allTime) {
      const sid = 'show_id' in entry.unit ? entry.unit.show_id : entry.unit.showId;
      countsAll.set(sid, (countsAll.get(sid) ?? 0) + 1);
    }
    for (const count of countsAll.values()) {
      expect(count).toBeLessThanOrEqual(2);
    }

    const brainTop = computeTop10Ranking({
      hub,
      loadedShows: {},
      relationships,
      mode: 'daily',
      scope: { kind: 'universe', universeId: 'brain_mystery' },
      dateSeed: '2026-12-28',
    });
    expect(brainTop.length).toBeGreaterThanOrEqual(6);
    for (const entry of brainTop) {
      const sid = 'show_id' in entry.unit ? entry.unit.show_id : entry.unit.showId;
      expect(SHOW_UNIVERSE_BY_ID[sid]).toBe('brain_mystery');
    }
    // Round-robin fairness: top 3 of brain_mystery MUST cover all 3 shows (대탈출, 더 지니어스, 크라임씬)
    const brainTop3Shows = new Set(
      brainTop.slice(0, 3).map((e) => ('show_id' in e.unit ? e.unit.show_id : e.unit.showId))
    );
    expect(brainTop3Shows.size).toBe(3);

    const singleShowTop = computeTop10Ranking({
      hub,
      loadedShows: { the_genius: datasets.the_genius },
      relationships,
      mode: 'all_time',
      scope: { kind: 'show', showId: 'the_genius' },
    });
    expect(singleShowTop.length).toBeGreaterThanOrEqual(2);
    for (const entry of singleShowTop) {
      const sid = 'show_id' in entry.unit ? entry.unit.show_id : entry.unit.showId;
      expect(sid).toBe('the_genius');
    }
  });
});
