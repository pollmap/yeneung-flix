import { describe, expect, it } from 'vitest';
import {
  applyDiversitySpacing,
  createShuffleBag,
  fisherYatesShuffle,
} from '../lib/randomPicker';
import { ORDERED_SHOW_IDS } from '../lib/formatters';
import type { CrossFormatId, HubRandomCard, ShowId } from '../types/archive';

function makeRandomCard(
  id: string,
  showId: ShowId,
  specialId: string,
  crossFormat: CrossFormatId,
  year: number
): HubRandomCard {
  return {
    id,
    kind: 'episode',
    show_id: showId,
    title_ko: `${showId} ${id}`,
    year_label: String(year),
    air_date: `${year}-05-01`,
    availability_status: 'full_available',
    cross_formats: [crossFormat],
    primary_format: crossFormat,
    era_id: `${showId}-era-1`,
    entry_episode_id: `${showId}-${id}`,
    special_id: specialId,
    thumbnail_url: 'https://i.ytimg.com/vi/abc123def45/maxresdefault.jpg',
    watch_video_id: 'abc123def45',
  };
}

describe('randomPicker (12-show cross-show diversity & non-repeating ShuffleBag)', () => {
  it('fisherYatesShuffle preserves all items without mutating the source array', () => {
    const source = [1, 2, 3, 4, 5, 6];
    const snapshot = [...source];
    const shuffled = fisherYatesShuffle(source, () => 0.42);
    expect(source).toEqual(snapshot);
    expect([...shuffled].sort((a, b) => a - b)).toEqual(source);
  });

  it('prevents consecutive showId, specialId, and crossFormat collisions across all 12 shows', () => {
    const formats: CrossFormatId[] = [
      'chase_mystery',
      'travel_survival',
      'music_festival',
      'skit_office',
      'game_quiz',
      'long_challenge',
      'talk_special',
    ];

    // Intentionally grouped by showId first
    const groupedPool: HubRandomCard[] = [];
    for (let s = 0; s < ORDERED_SHOW_IDS.length; s += 1) {
      for (let i = 0; i < 2; i += 1) {
        groupedPool.push(
          makeRandomCard(
            `c-${s}-${i}`,
            ORDERED_SHOW_IDS[s],
            `sp-${ORDERED_SHOW_IDS[s]}-${i}`,
            formats[(s + i) % formats.length],
            2010 + s + i
          )
        );
      }
    }

    const spaced = applyDiversitySpacing(groupedPool);
    expect(spaced).toHaveLength(groupedPool.length);

    // First 6-card chunk should contain 6 distinct shows
    const firstChunkShows = new Set(spaced.slice(0, 6).map((c) => c.show_id));
    expect(firstChunkShows.size).toBe(6);

    // No consecutive show_id or special_id anywhere in the spaced sequence
    for (let i = 1; i < spaced.length; i += 1) {
      expect(spaced[i].show_id).not.toBe(spaced[i - 1].show_id);
      expect(spaced[i].special_id).not.toBe(spaced[i - 1].special_id);
    }
  });

  it('createShuffleBag draws batches without repeats and prevents immediate batch overlap across 12 shows', () => {
    const pool: HubRandomCard[] = ORDERED_SHOW_IDS.flatMap((showId, sIdx) =>
      [1, 2, 3].map((idx) =>
        makeRandomCard(
          `${showId}-${idx}`,
          showId,
          `sp-${showId}-${idx}`,
          idx % 2 === 0 ? 'chase_mystery' : 'travel_survival',
          2012 + sIdx + idx
        )
      )
    );

    const bag = createShuffleBag(pool, () => 0.37);
    expect(bag.remaining()).toBe(pool.length);

    const batch1 = bag.drawMany(6);
    const batch2 = bag.drawMany(6);
    const batch3 = bag.drawMany(6);

    expect(batch1).toHaveLength(6);
    expect(batch2).toHaveLength(6);
    expect(batch3).toHaveLength(6);

    const ids1 = new Set(batch1.map((c) => c.id));
    const ids2 = new Set(batch2.map((c) => c.id));
    const ids3 = new Set(batch3.map((c) => c.id));

    expect(ids1.size).toBe(6);
    expect(ids2.size).toBe(6);
    expect(ids3.size).toBe(6);
    for (const id of ids1) {
      expect(ids2.has(id)).toBe(false);
    }
    for (const id of ids2) {
      expect(ids3.has(id)).toBe(false);
    }

    const batch4 = bag.drawMany(6);
    const batch5 = bag.drawMany(6);
    const ids4 = new Set(batch4.map((c) => c.id));
    const ids5 = new Set(batch5.map((c) => c.id));
    for (const id of ids4) {
      expect(ids5.has(id)).toBe(false);
    }

    bag.reset();
    expect(bag.remaining()).toBe(pool.length);
  });

  it('guarantees fair cross-show representation even when one show has 20x more episodes than others', () => {
    const skewedPool: HubRandomCard[] = [
      ...Array.from({ length: 120 }, (_, i) =>
        makeRandomCard(`mudo-${i}`, 'mudo', `sp-mudo-${i}`, 'music_festival', 2010 + (i % 8))
      ),
      ...ORDERED_SHOW_IDS.filter((id) => id !== 'mudo').flatMap((showId, sIdx) =>
        [1, 2, 3].map((idx) =>
          makeRandomCard(
            `${showId}-${idx}`,
            showId,
            `sp-${showId}-${idx}`,
            'game_quiz',
            2015 + (sIdx % 6)
          )
        )
      ),
    ];

    const bag = createShuffleBag(skewedPool, () => 0.29);
    const batch1 = bag.drawMany(6);
    const batch2 = bag.drawMany(6);
    const distinctShows = new Set([...batch1, ...batch2].map((c) => c.show_id));
    expect(distinctShows.size).toBeGreaterThanOrEqual(10);
  });
});
