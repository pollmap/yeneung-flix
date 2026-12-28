import type { HubRandomCard, SeriesEntryUnit } from '../types/archive';

export type RandomPickable = SeriesEntryUnit | HubRandomCard;

function defaultRng(): number {
  if (
    typeof globalThis !== 'undefined' &&
    globalThis.crypto &&
    typeof globalThis.crypto.getRandomValues === 'function'
  ) {
    const buf = new Uint32Array(1);
    globalThis.crypto.getRandomValues(buf);
    return buf[0] / 4294967296;
  }
  return Math.random();
}

export function fisherYatesShuffle<T>(
  items: readonly T[],
  rng: () => number = defaultRng
): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const raw = rng();
    const clamped = raw >= 1 ? 0.999999999999 : raw < 0 ? 0 : raw;
    const j = Math.floor(clamped * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

interface UnitKeys {
  id: string;
  showId: string;
  specialId: string | null;
  seriesGroupId: string | null;
  eraId: string;
  year: string;
  crossFormat: string | undefined;
  primaryFormat: string | undefined;
}

function isHubRandomCard(unit: RandomPickable): unit is HubRandomCard {
  return 'show_id' in unit;
}

function extractUnitKeys(unit: RandomPickable): UnitKeys {
  if (isHubRandomCard(unit)) {
    return {
      id: unit.id,
      showId: unit.show_id,
      specialId: unit.special_id ?? null,
      seriesGroupId: null,
      eraId: unit.era_id || '',
      year: (unit.air_date || unit.year_label || '').slice(0, 4),
      crossFormat: unit.cross_formats[0],
      primaryFormat: unit.primary_format || unit.cross_formats[0],
    };
  }

  return {
    id: unit.id,
    showId: unit.showId || unit.entryEpisode.show_id,
    specialId: unit.special?.special_id ?? unit.entryEpisode.special_id ?? null,
    seriesGroupId: unit.special?.series_group_id ?? null,
    eraId: unit.eraId || unit.entryEpisode.era_id || '',
    year: unit.entryEpisode.air_date.slice(0, 4),
    crossFormat:
      unit.crossFormats?.[0] ??
      unit.special?.cross_formats?.[0] ??
      unit.entryEpisode.cross_formats?.[0],
    primaryFormat:
      unit.primaryFormat ??
      unit.special?.ontology.format[0] ??
      unit.entryEpisode.ontology.format[0],
  };
}

function isUnitArray<T extends RandomPickable>(
  value: T | readonly T[] | null | undefined
): value is readonly T[] {
  return Array.isArray(value);
}

/**
 * Reorders a shuffled list using:
 * 1) A greedy sliding-window diversity scorer (`window = min(5, pool.length - 1)`)
 *    penalizing collisions on `showId`, `specialId`, `seriesGroupId`, `crossFormat`, `year`, `eraId`, and `primaryFormat`.
 * 2) Per-6-card-chunk proportional pacing & soft-cap balancing across shows & formats.
 * 3) Cross-batch `recentHistory` awareness so previously drawn items are pushed past position 6 on refill.
 */
export function applyDiversitySpacing<T extends RandomPickable>(
  units: readonly T[],
  lastPicked?: T | readonly T[] | null
): T[] {
  const n = units.length;
  if (n <= 1) {
    return [...units];
  }

  const history: T[] = isUnitArray(lastPicked)
    ? [...lastPicked]
    : lastPicked
      ? [lastPicked]
      : [];

  const historyKeys = history.map(extractUnitKeys);
  const immediatePrev = historyKeys.length > 0 ? historyKeys[historyKeys.length - 1] : null;
  const recentIdSet = new Set(historyKeys.map((h) => h.id));

  const remaining = units.map((unit) => ({
    unit,
    keys: extractUnitKeys(unit),
  }));

  const placed: Array<{ unit: T; keys: UnitKeys }> = [];
  const windowSize = Math.min(5, n - 1);

  const showCounts = new Map<string, number>();
  const lastPlacedPosByShow = new Map<string, number>();
  const specialCounts = new Map<string, number>();
  const crossFormatCounts = new Map<string, number>();
  const formatCounts = new Map<string, number>();
  const eraCounts = new Map<string, number>();
  const yearCounts = new Map<string, number>();

  for (const item of remaining) {
    if (item.keys.showId) {
      showCounts.set(item.keys.showId, (showCounts.get(item.keys.showId) ?? 0) + 1);
    }
    if (item.keys.specialId) {
      specialCounts.set(item.keys.specialId, (specialCounts.get(item.keys.specialId) ?? 0) + 1);
    }
    if (item.keys.crossFormat) {
      crossFormatCounts.set(
        item.keys.crossFormat,
        (crossFormatCounts.get(item.keys.crossFormat) ?? 0) + 1
      );
    }
    if (item.keys.primaryFormat) {
      formatCounts.set(
        item.keys.primaryFormat,
        (formatCounts.get(item.keys.primaryFormat) ?? 0) + 1
      );
    }
    if (item.keys.eraId) {
      eraCounts.set(item.keys.eraId, (eraCounts.get(item.keys.eraId) ?? 0) + 1);
    }
    if (item.keys.year) {
      yearCounts.set(item.keys.year, (yearCounts.get(item.keys.year) ?? 0) + 1);
    }
  }

  for (let pos = 0; pos < n; pos += 1) {
    const chunkStart = Math.floor(pos / 6) * 6;
    const chunkItems = placed.slice(chunkStart, pos);
    const chunkTargetSize = Math.min(6, n - chunkStart);
    const remLen = remaining.length;

    let activeRemainingShows = 0;
    for (const cnt of showCounts.values()) {
      if (cnt > 0) activeRemainingShows += 1;
    }

    let bestIdx = 0;
    let bestScore = Number.POSITIVE_INFINITY;

    for (let idx = 0; idx < remLen; idx += 1) {
      const cand = remaining[idx].keys;
      let score = 0;

      const remShowCount = cand.showId ? (showCounts.get(cand.showId) ?? 0) : 0;
      const remShowShare = remShowCount / remLen;
      const targetShowPerChunk =
        activeRemainingShows >= 4
          ? chunkTargetSize / activeRemainingShows
          : chunkTargetSize * remShowShare;
      const showSoftCap =
        activeRemainingShows >= 6
          ? 1
          : activeRemainingShows >= 4 && remShowShare <= 0.4
            ? Math.max(1, Math.floor(targetShowPerChunk + 0.3))
            : Math.max(1, Math.ceil(targetShowPerChunk));

      const remCrossFmtCount = cand.crossFormat ? (crossFormatCounts.get(cand.crossFormat) ?? 0) : 0;
      const remCrossFmtShare = remCrossFmtCount / remLen;
      const targetCrossFmtPerChunk = chunkTargetSize * remCrossFmtShare;
      const crossFmtSoftCap =
        remCrossFmtShare <= 0.46
          ? Math.max(1, Math.floor(targetCrossFmtPerChunk + 0.25))
          : Math.max(2, Math.ceil(targetCrossFmtPerChunk));

      const remFmtCount = cand.primaryFormat ? (formatCounts.get(cand.primaryFormat) ?? 0) : 0;
      const remFormatShare = remFmtCount / remLen;
      const targetFmtPerChunk = chunkTargetSize * remFormatShare;
      const fmtSoftCap =
        remFormatShare <= 0.46
          ? Math.max(1, Math.floor(targetFmtPerChunk + 0.2))
          : Math.max(2, Math.ceil(targetFmtPerChunk));

      const remEraCount = cand.eraId ? (eraCounts.get(cand.eraId) ?? 0) : 0;
      const remEraShare = remEraCount / remLen;
      const targetEraPerChunk = chunkTargetSize * remEraShare;
      const eraSoftCap = Math.max(2, Math.ceil(targetEraPerChunk));

      let showInChunk = 0;
      let spInChunk = 0;
      let sgInChunk = 0;
      let crossFmtInChunk = 0;
      let fmtInChunk = 0;
      let yrInChunk = 0;
      let eraInChunk = 0;

      for (const placedItem of chunkItems) {
        const pk = placedItem.keys;
        if (cand.showId && pk.showId === cand.showId) showInChunk += 1;
        if (cand.specialId && pk.specialId === cand.specialId) spInChunk += 1;
        if (cand.seriesGroupId && pk.seriesGroupId === cand.seriesGroupId) sgInChunk += 1;
        if (cand.crossFormat && pk.crossFormat === cand.crossFormat) crossFmtInChunk += 1;
        if (cand.primaryFormat && pk.primaryFormat === cand.primaryFormat) fmtInChunk += 1;
        if (cand.year && pk.year === cand.year) yrInChunk += 1;
        if (cand.eraId && pk.eraId === cand.eraId) eraInChunk += 1;
      }

      // 1. Hard guard against immediate repeat across refill boundary
      if (pos === 0 && immediatePrev) {
        if (cand.id === immediatePrev.id) {
          score += 1_000_000;
        }
        if (cand.specialId && immediatePrev.specialId && cand.specialId === immediatePrev.specialId) {
          score += 20_000;
        }
        if (cand.showId && immediatePrev.showId && cand.showId === immediatePrev.showId && showCounts.size > 1) {
          score += 2_400;
        }
        if (
          cand.seriesGroupId &&
          immediatePrev.seriesGroupId &&
          cand.seriesGroupId === immediatePrev.seriesGroupId
        ) {
          score += 450;
        }
        if (cand.crossFormat && immediatePrev.crossFormat && cand.crossFormat === immediatePrev.crossFormat) {
          score += 500;
        }
        if (cand.primaryFormat && immediatePrev.primaryFormat && cand.primaryFormat === immediatePrev.primaryFormat) {
          score += 350;
        }
        if (cand.year && immediatePrev.year && cand.year === immediatePrev.year) {
          score += 260;
        }
        if (cand.eraId && immediatePrev.eraId && cand.eraId === immediatePrev.eraId) {
          score += 180;
        }
      }

      // 2. Push recentHistory items past the first 6-card chunk on refill()
      if (pos < 6 && recentIdSet.has(cand.id)) {
        score += 100_000;
      }

      // 3. Sliding-window diversity scorer
      for (let d = 1; d <= windowSize; d += 1) {
        const prevIdx = pos - d;
        if (prevIdx < 0) break;
        const prev = placed[prevIdx].keys;
        const weight = (windowSize + 1 - d) / windowSize;

        if (cand.id === prev.id) {
          score += 50_000 * weight;
        }
        if (cand.specialId && prev.specialId && cand.specialId === prev.specialId) {
          score += 20_000 * weight;
        }
        if (cand.showId && prev.showId && cand.showId === prev.showId && showCounts.size > 1) {
          if (d === 1 || showInChunk >= showSoftCap) {
            score += 2_800 * weight;
          } else {
            score += 650 * weight;
          }
        }
        if (cand.seriesGroupId && prev.seriesGroupId && cand.seriesGroupId === prev.seriesGroupId) {
          score += 450 * weight;
        }
        if (cand.crossFormat && prev.crossFormat && cand.crossFormat === prev.crossFormat) {
          if (d === 1 || crossFmtInChunk >= crossFmtSoftCap) {
            score += 520 * weight;
          }
        }
        if (cand.primaryFormat && prev.primaryFormat && cand.primaryFormat === prev.primaryFormat) {
          if (d === 1 || fmtInChunk >= fmtSoftCap) {
            score += 360 * weight;
          }
        }
        if (cand.year && prev.year && cand.year === prev.year) {
          score += 260 * weight;
        }
        if (cand.eraId && prev.eraId && cand.eraId === prev.eraId) {
          if (d === 1 || eraInChunk >= eraSoftCap) {
            score += 200 * weight;
          }
        }
      }

      // 4. Per-6-card-chunk proportional pacing & fair cross-show rotation
      if (activeRemainingShows > 1 && cand.showId) {
        if (showInChunk >= showSoftCap) {
          score += 50_000 * (showInChunk - showSoftCap + 1);
        } else {
          const lastPos = lastPlacedPosByShow.get(cand.showId);
          const sinceLastShow =
            lastPos === undefined ? Math.max(12, activeRemainingShows) : pos - lastPos;
          const rotationBonus = Math.min(Math.max(12, activeRemainingShows), sinceLastShow) * 400;
          score -= rotationBonus;
        }
      }
      if (spInChunk > 0) score += 12_000 * spInChunk;
      if (sgInChunk > 0) score += sgInChunk >= 2 ? 1_600 * sgInChunk : 320;
      if (yrInChunk > 0) score += yrInChunk >= 2 ? 900 * yrInChunk : 150;

      if (cand.crossFormat) {
        if (crossFmtInChunk >= crossFmtSoftCap) {
          score += 1_400 * (crossFmtInChunk - crossFmtSoftCap + 1);
        } else {
          score -= Math.round((targetCrossFmtPerChunk - crossFmtInChunk) * 240);
        }
      }

      if (cand.primaryFormat) {
        if (fmtInChunk >= fmtSoftCap) {
          score += 1_500 * (fmtInChunk - fmtSoftCap + 1);
        } else {
          score -= Math.round((targetFmtPerChunk - fmtInChunk) * 260);
        }
      }

      if (cand.eraId) {
        if (eraInChunk >= eraSoftCap) {
          score += 1_100 * (eraInChunk - eraSoftCap + 1);
        } else {
          score -= Math.round((targetEraPerChunk - eraInChunk) * 140);
        }
      }

      // 5. Pigeonhole urgency
      const prevPlaced = pos > 0 ? placed[pos - 1].keys : immediatePrev;
      const strictMajority = Math.floor(remLen / 2) + 1;
      if (
        cand.specialId &&
        (specialCounts.get(cand.specialId) ?? 0) >= strictMajority &&
        (!prevPlaced || prevPlaced.specialId !== cand.specialId)
      ) {
        score -= 50_000;
      }
      if (
        cand.showId &&
        activeRemainingShows > 1 &&
        activeRemainingShows <= 3 &&
        (showCounts.get(cand.showId) ?? 0) >= strictMajority &&
        (!prevPlaced || prevPlaced.showId !== cand.showId)
      ) {
        score -= 6_000;
      }
      if (
        cand.crossFormat &&
        (crossFormatCounts.get(cand.crossFormat) ?? 0) >= strictMajority &&
        (!prevPlaced || prevPlaced.crossFormat !== cand.crossFormat)
      ) {
        score -= 3_400;
      }
      if (
        cand.primaryFormat &&
        (formatCounts.get(cand.primaryFormat) ?? 0) >= strictMajority &&
        (!prevPlaced || prevPlaced.primaryFormat !== cand.primaryFormat)
      ) {
        score -= 3_000;
      }
      if (
        cand.year &&
        (yearCounts.get(cand.year) ?? 0) >= strictMajority &&
        (!prevPlaced || prevPlaced.year !== cand.year)
      ) {
        score -= 2_500;
      }

      if (score < bestScore) {
        bestScore = score;
        bestIdx = idx;
      }
    }

    const [chosen] = remaining.splice(bestIdx, 1);
    placed.push(chosen);

    if (chosen.keys.showId) {
      lastPlacedPosByShow.set(chosen.keys.showId, pos);
      showCounts.set(
        chosen.keys.showId,
        Math.max(0, (showCounts.get(chosen.keys.showId) ?? 1) - 1)
      );
    }
    if (chosen.keys.specialId) {
      specialCounts.set(
        chosen.keys.specialId,
        Math.max(0, (specialCounts.get(chosen.keys.specialId) ?? 1) - 1)
      );
    }
    if (chosen.keys.crossFormat) {
      crossFormatCounts.set(
        chosen.keys.crossFormat,
        Math.max(0, (crossFormatCounts.get(chosen.keys.crossFormat) ?? 1) - 1)
      );
    }
    if (chosen.keys.primaryFormat) {
      formatCounts.set(
        chosen.keys.primaryFormat,
        Math.max(0, (formatCounts.get(chosen.keys.primaryFormat) ?? 1) - 1)
      );
    }
    if (chosen.keys.eraId) {
      eraCounts.set(
        chosen.keys.eraId,
        Math.max(0, (eraCounts.get(chosen.keys.eraId) ?? 1) - 1)
      );
    }
    if (chosen.keys.year) {
      yearCounts.set(
        chosen.keys.year,
        Math.max(0, (yearCounts.get(chosen.keys.year) ?? 1) - 1)
      );
    }
  }

  return placed.map((item) => item.unit);
}

export interface ShuffleBag<T extends RandomPickable = SeriesEntryUnit> {
  next(): T | null;
  drawMany(count: number): T[];
  remaining(): number;
  reset(): void;
}

export function createShuffleBag<T extends RandomPickable>(
  units: readonly T[],
  rng: () => number = defaultRng
): ShuffleBag<T> {
  const pool: T[] = [];
  const seenPoolIds = new Set<string>();
  for (const unit of units) {
    if (!seenPoolIds.has(unit.id)) {
      seenPoolIds.add(unit.id);
      pool.push(unit);
    }
  }

  const maxHistory = Math.min(6, Math.floor(pool.length / 2));
  let bag: T[] = [];
  let cursor = 0;
  let recentHistory: T[] = [];
  let lastBatchIds = new Set<string>();

  const recordPick = (picked: T) => {
    if (maxHistory <= 0) {
      recentHistory = pool.length > 0 ? [picked] : [];
      return;
    }
    recentHistory = [...recentHistory.filter((u) => u.id !== picked.id), picked];
    if (recentHistory.length > maxHistory) {
      recentHistory = recentHistory.slice(recentHistory.length - maxHistory);
    }
  };

  const refill = () => {
    if (pool.length === 0) {
      bag = [];
      cursor = 0;
      return;
    }
    const shuffled = fisherYatesShuffle(pool, rng);
    bag = applyDiversitySpacing(shuffled, recentHistory);
    cursor = 0;
  };

  refill();

  const next = (): T | null => {
    if (pool.length === 0) return null;
    if (cursor >= bag.length) {
      refill();
    }
    const picked = bag[cursor];
    cursor += 1;
    recordPick(picked);
    lastBatchIds = new Set([picked.id]);
    return picked;
  };

  const drawMany = (count: number): T[] => {
    if (pool.length === 0 || !Number.isFinite(count) || count <= 0) {
      return [];
    }

    const take = Math.min(Math.floor(count), pool.length);
    const avoidPrevBatch =
      lastBatchIds.size > 0 && pool.length >= lastBatchIds.size + take;
    const drawn: T[] = [];
    const seenIds = new Set<string>();

    while (drawn.length < take) {
      if (cursor >= bag.length) {
        refill();
      }

      const currentId = bag[cursor].id;
      const collidesCurrent = seenIds.has(currentId);
      const collidesPrevBatch = avoidPrevBatch && lastBatchIds.has(currentId);

      if (collidesCurrent || collidesPrevBatch) {
        let replacementIdx = -1;
        for (let k = cursor + 1; k < bag.length; k += 1) {
          const candId = bag[k].id;
          if (!seenIds.has(candId) && (!avoidPrevBatch || !lastBatchIds.has(candId))) {
            replacementIdx = k;
            break;
          }
        }
        if (replacementIdx !== -1) {
          [bag[cursor], bag[replacementIdx]] = [bag[replacementIdx], bag[cursor]];
        } else if (collidesCurrent) {
          refill();
          continue;
        }
      }

      const picked = bag[cursor];
      cursor += 1;
      recordPick(picked);
      seenIds.add(picked.id);
      drawn.push(picked);
    }

    lastBatchIds = new Set(drawn.map((u) => u.id));
    return drawn;
  };

  const remaining = (): number => Math.max(0, bag.length - cursor);

  const reset = (): void => {
    recentHistory = [];
    lastBatchIds = new Set();
    refill();
  };

  return {
    next,
    drawMany,
    remaining,
    reset,
  };
}
