import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BrowseGridView, DEFAULT_BROWSE_FILTERS } from '../components/BrowseGridView';
import { DetailModal } from '../components/DetailModal';
import { InstantRandomView } from '../components/InstantRandomView';
import { SearchModal } from '../components/SearchModal';
import { ShowHubStrip } from '../components/ShowHubStrip';
import { ALL_MOCK_SHOW_IDS, installAllTestDatasets } from './testDataset';

afterEach(() => {
  cleanup();
});

describe('ShowHubStrip, Specials vs Episodes differentiation, DetailModal & SearchModal', () => {
  it('renders all 6 show tiles in ShowHubStrip and triggers switching & error retry', () => {
    const { shows } = installAllTestDatasets();
    const onSelectShow = vi.fn();
    const onRetryShow = vi.fn();

    render(
      <ShowHubStrip
        shows={shows}
        activeShow="all"
        onSelectShow={onSelectShow}
        loadingShowId="njttw"
        errorShowId="running_man"
        errorMessage="네트워크 오류"
        onRetryShow={onRetryShow}
      />
    );

    expect(screen.getByTestId('show-hub-tile-all')).toBeTruthy();
    for (const id of ALL_MOCK_SHOW_IDS) {
      expect(screen.getByTestId(`show-hub-tile-${id}`)).toBeTruthy();
    }

    fireEvent.click(screen.getByTestId('show-hub-tile-earth_arcade'));
    expect(onSelectShow).toHaveBeenCalledWith('earth_arcade');

    expect(screen.getByTestId('show-hub-error-banner').textContent).toContain('네트워크 오류');
    fireEvent.click(screen.getByTestId('retry-show-load-running_man'));
    expect(onRetryShow).toHaveBeenCalledWith('running_man');
  });

  it('clearly differentiates Specials view (1화부터 정주행, no timeline strip) vs Episodes view (timeline strip, single-episode playback)', () => {
    const { shows, datasets } = installAllTestDatasets();

    const { rerender } = render(
      <BrowseGridView
        shows={shows}
        loadedShows={datasets}
        activeShow="great_escape"
        onSelectShow={vi.fn()}
        mode="specials"
        filters={{ ...DEFAULT_BROWSE_FILTERS, showId: 'great_escape', specialScope: 'multi' }}
        urlMode="https"
        onFiltersChange={vi.fn()}
        onOpenDetail={vi.fn()}
        onOpenQueueSheet={vi.fn()}
      />
    );

    const specialsView = screen.getByTestId('specials-browse-view');
    expect(specialsView).toBeTruthy();
    expect(screen.queryByTestId('browse-timeline-strip')).toBeNull();
    expect(screen.getByTestId('browse-specials-list').textContent).toContain('1화부터 정주행');

    rerender(
      <BrowseGridView
        shows={shows}
        loadedShows={datasets}
        activeShow="great_escape"
        onSelectShow={vi.fn()}
        mode="episodes"
        filters={{ ...DEFAULT_BROWSE_FILTERS, showId: 'great_escape' }}
        urlMode="https"
        onFiltersChange={vi.fn()}
        onOpenDetail={vi.fn()}
        onOpenQueueSheet={vi.fn()}
      />
    );

    expect(screen.getByTestId('browse-timeline-strip')).toBeTruthy();
    expect(screen.getByTestId('browse-episodes-list')).toBeTruthy();
    expect(screen.getByTestId('shared-arc-badge-ge-s01-e01').textContent).toContain(
      '공식 합본 · 아크 통합 영상'
    );
  });

  it('DetailModal displays full cast without truncation, deduplicates guests, and lazy-loads missing show', async () => {
    const { shows, datasets } = installAllTestDatasets();
    const rmDs = datasets.running_man;
    const ep1 = {
      ...rmDs.episodes[0],
      guests: ['유재석', '박지성', '손흥민'],
    };
    const modifiedRm = {
      ...rmDs,
      episodes: [ep1, ...rmDs.episodes.slice(1)],
    };

    const ensureLoaded = vi.fn(async () => modifiedRm);

    const { rerender } = render(
      <DetailModal
        target={{
          showId: 'running_man',
          episodeId: ep1.episode_id,
          previewTitle: ep1.title_ko,
          specialId: ep1.special_id,
        }}
        loadedShows={{ mudo: datasets.mudo }}
        shows={shows}
        urlMode="https"
        onEnsureShowLoaded={ensureLoaded}
        onClose={vi.fn()}
        onSelectTarget={vi.fn()}
        onSelectFilter={vi.fn()}
        onOpenQueueSheet={vi.fn()}
      />
    );

    expect(screen.getByTestId('detail-modal-loading')).toBeTruthy();
    await waitFor(() => expect(ensureLoaded).toHaveBeenCalledWith('running_man'));

    rerender(
      <DetailModal
        target={{
          showId: 'running_man',
          episodeId: ep1.episode_id,
          previewTitle: ep1.title_ko,
          specialId: ep1.special_id,
        }}
        loadedShows={{ running_man: modifiedRm }}
        shows={shows}
        urlMode="https"
        onEnsureShowLoaded={ensureLoaded}
        onClose={vi.fn()}
        onSelectTarget={vi.fn()}
        onSelectFilter={vi.fn()}
        onOpenQueueSheet={vi.fn()}
      />
    );

    const castText = screen.getByTestId('detail-cast-members').textContent ?? '';
    for (const member of ep1.cast_members) {
      expect(castText).toContain(member);
    }
    expect(castText).not.toMatch(/외\s*\d+\s*명|\+\s*\d+\s*명|\.\.\./);

    const guestText = screen.getByTestId('detail-guest-members').textContent ?? '';
    expect(guestText).toContain('박지성');
    expect(guestText).toContain('손흥민');
    expect(guestText).not.toContain('유재석');

    // Hero badge overlay must use dark backing surface so bright thumbnails never wash out text
    const modal = screen.getByTestId('detail-modal');
    const heading = modal.querySelector('h2');
    const badgeRow = heading?.previousElementSibling as HTMLElement | null;
    expect(badgeRow).toBeTruthy();
    const badgeSpans = Array.from(badgeRow?.children ?? []) as HTMLElement[];
    expect(badgeSpans.length).toBeGreaterThanOrEqual(2);
    const hasDarkBacking = (el: HTMLElement): boolean => {
      const cls = el.className || '';
      const bg = (el.style?.backgroundColor || '').toLowerCase();
      return (
        /bg-\[#141414\]|bg-\[#181818\]|bg-black/.test(cls) ||
        /rgba?\(\s*(20,\s*20,\s*20|0,\s*0,\s*0)/.test(bg) ||
        bg.includes('#141414')
      );
    };
    const nonShowBadges = badgeSpans.slice(1).filter((el) => !el.className.includes('bg-[#E50914]'));
    expect(nonShowBadges.length).toBeGreaterThanOrEqual(1);
    for (const badge of nonShowBadges) {
      expect(
        hasDarkBacking(badge),
        `Hero overlay badge "${badge.textContent}" lacks dark backing (${badge.className} / ${badge.style?.backgroundColor})`
      ).toBe(true);
    }
  });

  it('SpecialsBrowseView interleaves all 6 shows in balanced mode and hides Era select when activeShow is all', () => {
    const { shows, datasets } = installAllTestDatasets();

    const { rerender } = render(
      <BrowseGridView
        shows={shows}
        loadedShows={datasets}
        activeShow="all"
        onSelectShow={vi.fn()}
        mode="specials"
        filters={{
          ...DEFAULT_BROWSE_FILTERS,
          showId: 'all',
          specialScope: 'multi',
          sort: 'balanced',
        }}
        urlMode="https"
        onFiltersChange={vi.fn()}
        onOpenDetail={vi.fn()}
        onOpenQueueSheet={vi.fn()}
      />
    );

    expect(screen.queryByLabelText('시대·시즌 선택')).toBeNull();
    const cards = Array.from(
      screen.getByTestId('browse-specials-list').querySelectorAll('article')
    );
    expect(cards.length).toBeGreaterThanOrEqual(6);
    const firstSixShows = new Set(
      cards.slice(0, 6).map((card) => {
        const testId = card.getAttribute('data-testid') ?? '';
        return ALL_MOCK_SHOW_IDS.find((id) => testId.includes(`-${id}-`) || testId.includes(`${id}-`));
      })
    );
    expect(firstSixShows.size).toBe(6);

    rerender(
      <BrowseGridView
        shows={shows}
        loadedShows={datasets}
        activeShow="mudo"
        onSelectShow={vi.fn()}
        mode="specials"
        filters={{
          ...DEFAULT_BROWSE_FILTERS,
          showId: 'mudo',
          specialScope: 'multi',
          sort: 'chronological',
        }}
        urlMode="https"
        onFiltersChange={vi.fn()}
        onOpenDetail={vi.fn()}
        onOpenQueueSheet={vi.fn()}
      />
    );

    expect(screen.getByLabelText('시대·시즌 선택')).toBeTruthy();
  });

  it('InstantRandomView includes talk_special preset and shows signature_cast fallback on unloaded HubRandomCard', () => {
    const { shows, hub } = installAllTestDatasets();
    const hubWithTalkSpecial = {
      ...hub,
      random_pool: [
        {
          id: 'mudo-talk-1',
          kind: 'episode' as const,
          show_id: 'mudo' as const,
          title_ko: '무한도전 토크 스페셜',
          year_label: '2014',
          air_date: '2014-05-03',
          availability_status: 'full_available' as const,
          cross_formats: ['talk_special' as const],
          primary_format: 'talk_special' as const,
          era_id: 'mudo-era-1',
          entry_episode_id: 'ic-s03-e001',
          special_id: 'mudo-sp-talk',
          thumbnail_url: 'https://i.ytimg.com/vi/abc123def45/maxresdefault.jpg',
          watch_video_id: 'abc123def45',
        },
        ...hub.random_pool,
      ],
    };

    render(
      <InstantRandomView
        shows={shows}
        hub={hubWithTalkSpecial}
        loadedShows={{}}
        activeShow="all"
        urlMode="https"
        onOpenDetail={vi.fn()}
        onOpenQueueSheet={vi.fn()}
      />
    );

    // Unloaded HubRandomCard falls back to ShowMeta.signature_cast
    const firstCard = screen.getByTestId('random-rec-card-1');
    const firstCardShow = ALL_MOCK_SHOW_IDS.find((id) => {
      const meta = shows.find((s) => s.show_id === id)!;
      return firstCard.textContent?.includes(meta.short_title);
    });
    expect(firstCardShow).toBeTruthy();
    const expectedCast = shows.find((s) => s.show_id === firstCardShow)!.signature_cast;
    expect(firstCard.textContent).toContain(expectedCast[0]);

    const talkBtn = screen.getByRole('button', { name: '토크·스페셜' });
    expect(talkBtn).toBeTruthy();
    fireEvent.click(talkBtn);
    expect(screen.getByTestId('random-rec-card-1').textContent).toContain('무한도전 토크 스페셜');
  });

  it('SearchModal searches across shows, triggers lazy load on unloaded show filter, and opens detail', async () => {
    const { shows, hub, datasets } = installAllTestDatasets();
    const onEnsureShowLoaded = vi.fn(async (id) => datasets[id]);
    const onOpenDetail = vi.fn();
    const onClose = vi.fn();

    render(
      <SearchModal
        isOpen
        onClose={onClose}
        query="대탈출"
        onQueryChange={vi.fn()}
        shows={shows}
        hub={hub}
        loadedShows={{ mudo: datasets.mudo }}
        urlMode="https"
        onEnsureShowLoaded={onEnsureShowLoaded}
        onOpenDetail={onOpenDetail}
        onOpenQueueSheet={vi.fn()}
      />
    );

    expect(screen.getByTestId('search-modal')).toBeTruthy();
    fireEvent.click(screen.getByTestId('search-filter-great_escape'));
    await waitFor(() => expect(onEnsureShowLoaded).toHaveBeenCalledWith('great_escape'));

    const hitBtn = screen
      .getAllByTestId('search-result-ge-s01-e01')[0]
      .querySelectorAll('button')[1];
    fireEvent.click(hitBtn);
    expect(onClose).toHaveBeenCalled();
    expect(onOpenDetail).toHaveBeenCalledWith(
      expect.objectContaining({
        showId: 'great_escape',
        episodeId: 'ge-s01-e01',
      })
    );
  });
});
