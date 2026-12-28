import { useMemo } from 'react';
import type { ShowDataset } from '../types/archive';
import { SHOW_FALLBACK_META } from '../lib/formatters';

export interface BrowseTimelineStripProps {
  dataset: ShowDataset;
  selectedYear: number | null;
  selectedEraId?: string;
  onSelectYear: (year: number | null) => void;
}

interface YearStat {
  year: number;
  count: number;
  eraIds: string[];
}

export function BrowseTimelineStrip({
  dataset,
  selectedYear,
  selectedEraId = '',
  onSelectYear,
}: BrowseTimelineStripProps) {
  const years: YearStat[] = useMemo(() => {
    const map = new Map<number, { count: number; eraSet: Set<string> }>();
    for (const ep of dataset.episodes) {
      const y = Number(ep.air_date.slice(0, 4));
      if (!Number.isFinite(y) || y <= 0) continue;
      const entry = map.get(y);
      if (entry) {
        entry.count += 1;
        if (ep.era_id) entry.eraSet.add(ep.era_id);
      } else {
        const eraSet = new Set<string>();
        if (ep.era_id) eraSet.add(ep.era_id);
        map.set(y, { count: 1, eraSet });
      }
    }
    return Array.from(map.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([year, val]) => ({
        year,
        count: val.count,
        eraIds: Array.from(val.eraSet),
      }));
  }, [dataset.episodes]);

  const maxCount = useMemo(
    () => Math.max(1, ...years.map((item) => item.count)),
    [years]
  );

  const selectedEntry = useMemo(
    () => (selectedYear !== null ? years.find((item) => item.year === selectedYear) : undefined),
    [selectedYear, years]
  );

  const selectedEra = useMemo(
    () => (selectedEraId ? dataset.eras.find((e) => e.era_id === selectedEraId) : undefined),
    [dataset.eras, selectedEraId]
  );

  const firstYear = years[0]?.year;
  const lastYear = years[years.length - 1]?.year;
  const rangeLabel =
    firstYear && lastYear
      ? firstYear === lastYear
        ? `${firstYear}`
        : `${firstYear}–${lastYear}`
      : '';

  const accentColor =
    dataset.meta?.accent_color ??
    SHOW_FALLBACK_META[dataset.show_id]?.accentColor ??
    '#E50914';

  if (years.length === 0) return null;

  return (
    <div
      data-testid="browse-timeline-strip"
      className="bg-[#181818]/85 border border-[rgba(245,242,235,0.09)] rounded-[6px] px-3 py-2.5 sm:px-4 sm:py-3 space-y-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="font-bold text-[#F5F2EB] tracking-tight">연도별 방영 편성</span>
          {rangeLabel && (
            <span className="text-[#808080] tabular-nums hidden min-[360px]:inline">
              {rangeLabel}
            </span>
          )}
          {selectedEntry && (
            <span className="font-bold tabular-nums" style={{ color: accentColor }}>
              · {selectedEntry.year}년 {selectedEntry.count}화
            </span>
          )}
          {!selectedEntry && selectedEra && (
            <span className="font-bold" style={{ color: accentColor }}>
              · {selectedEra.short_label}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {selectedYear !== null ? (
            <button
              type="button"
              onClick={() => onSelectYear(null)}
              data-testid="browse-timeline-clear"
              className="px-2 py-0.5 rounded-[3px] bg-[#262626] hover:bg-[#343434] text-[11px] font-semibold text-[#F5F2EB] transition-colors cursor-pointer"
            >
              전체 연도
            </button>
          ) : (
            <span className="text-[11px] text-[#808080]">막대를 눌러 연도 필터</span>
          )}
        </div>
      </div>

      <div
        role="group"
        aria-label="연도별 방영 회차 수"
        className="flex items-end gap-1 sm:gap-2 overflow-x-auto no-scrollbar pb-0.5"
      >
        {years.map((item) => {
          const isSelected = selectedYear === item.year;
          const isInSelectedEra =
            selectedYear === null && Boolean(selectedEraId) && item.eraIds.includes(selectedEraId);
          const heightPct =
            item.count > 0 ? Math.max(14, Math.round((item.count / maxCount) * 100)) : 4;

          let barColorClass = 'bg-[rgba(245,242,235,0.42)] group-hover:bg-[#F5F2EB]';
          let barInlineStyle: { height: string; backgroundColor?: string; opacity?: number } = {
            height: `${heightPct}%`,
          };
          if (isSelected) {
            barColorClass = '';
            barInlineStyle = { height: `${heightPct}%`, backgroundColor: accentColor };
          } else if (selectedYear !== null) {
            barColorClass = 'bg-[#363636] group-hover:bg-[#666666]';
          } else if (selectedEraId) {
            if (isInSelectedEra) {
              barColorClass = '';
              barInlineStyle = {
                height: `${heightPct}%`,
                backgroundColor: accentColor,
                opacity: 0.85,
              };
            } else {
              barColorClass = 'bg-[#333333] group-hover:bg-[#5A5A5A]';
            }
          }

          return (
            <button
              key={item.year}
              type="button"
              data-testid={`browse-year-bar-${item.year}`}
              aria-pressed={isSelected}
              aria-label={`${item.year}년 ${item.count}화`}
              title={`${item.year}년 · ${item.count}화`}
              onClick={() => onSelectYear(isSelected ? null : item.year)}
              className="group flex-1 min-w-[38px] sm:min-w-[44px] flex flex-col items-center gap-1 focus:outline-none focus-visible:ring-1 focus-visible:ring-[#F5F2EB]/70 rounded-[2px] cursor-pointer"
            >
              <span
                className={`text-[10px] tabular-nums leading-none transition-colors ${
                  isSelected || isInSelectedEra
                    ? 'text-[#F5F2EB] font-bold'
                    : 'text-[#808080] group-hover:text-[#D2D2D2]'
                }`}
              >
                {item.count}화
              </span>

              <div className="w-full h-8 sm:h-10 flex items-end justify-center px-0.5 sm:px-1">
                <div
                  className={`w-full max-w-[56px] rounded-t-[2px] transition-colors ${barColorClass}`}
                  style={barInlineStyle}
                />
              </div>

              <span
                className={`text-[10.5px] tabular-nums leading-none whitespace-nowrap transition-colors ${
                  isSelected || isInSelectedEra
                    ? 'text-white font-extrabold'
                    : 'text-[#808080] group-hover:text-[#D2D2D2]'
                }`}
              >
                {item.year}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default BrowseTimelineStrip;
