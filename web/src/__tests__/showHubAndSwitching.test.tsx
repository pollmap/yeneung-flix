import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BrowseGridView, DEFAULT_BROWSE_FILTERS } from '../components/BrowseGridView';
import { DetailModal } from '../components/DetailModal';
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
