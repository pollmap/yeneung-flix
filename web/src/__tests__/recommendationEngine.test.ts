import { describe, expect, it } from 'vitest';
import { computeRecommendations } from '../lib/recommendationEngine';
import { installAllTestDatasets } from './testDataset';

describe('recommendationEngine (weighted multi-signal cross-show & same-show recommendations)', () => {
  it('ranks cross-show relationship bridges & shared cast with explicit Korean reasonKo', () => {
    const { shows, hub, relationships, datasets } = installAllTestDatasets();
    const njttwEp = datasets.njttw.episodes[0];

    const recs = computeRecommendations({
      sourceEpisode: njttwEp,
      sourceSpecial: datasets.njttw.specials[0],
      loadedShows: { njttw: datasets.njttw, kangs_kitchen: datasets.kangs_kitchen },
      hub,
      relationships,
      shows,
      limit: 6,
    });

    expect(recs.length).toBeGreaterThanOrEqual(4);
    expect(recs.some((r) => r.episodeId === njttwEp.episode_id && r.showId === 'njttw')).toBe(
      false
    );

    // Direct spinoff kangs_kitchen with shared cast & bridge bonus should appear near top
    const kkRec = recs.find((r) => r.showId === 'kangs_kitchen');
    expect(kkRec).toBeTruthy();
    expect(kkRec!.reasonKo).toContain('공통 출연진');
    expect(kkRec!.score).toBeGreaterThan(10);

    // Cross-show diversity: at least 3 recommendations come from other shows
    const crossShowRecs = recs.filter((r) => r.showId !== 'njttw');
    expect(crossShowRecs.length).toBeGreaterThanOrEqual(3);

    for (const r of recs) {
      expect(r.reasonKo.length).toBeGreaterThan(2);
      expect(r.reasonTags.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('works even when target partner shows are not yet Tier-2 loaded (using Hub + Relationship bridges)', () => {
    const { shows, hub, relationships, datasets } = installAllTestDatasets();
    const geniusEp = datasets.the_genius.episodes[0];

    const recs = computeRecommendations({
      sourceEpisode: geniusEp,
      sourceSpecial: datasets.the_genius.specials[0],
      loadedShows: { the_genius: datasets.the_genius },
      hub,
      relationships,
      shows,
      limit: 6,
    });

    expect(recs.length).toBeGreaterThanOrEqual(3);
    const partnerShows = new Set(recs.map((r) => r.showId));
    expect(partnerShows.has('great_escape') || partnerShows.has('crime_scene')).toBe(true);
  });
});
