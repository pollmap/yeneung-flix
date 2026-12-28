import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BrowseGridView, DEFAULT_BROWSE_FILTERS } from '../components/BrowseGridView';
import { DetailModal } from '../components/DetailModal';
import { InstantRandomView } from '../components/InstantRandomView';
import { SearchModal } from '../components/SearchModal';
import { ShowHubStrip } from '../components/ShowHubStrip';
import { TitleCard } from '../components/TitleCard';
import { ORDERED_UNIVERSE_IDS, getShowIdsInUniverse } from '../lib/formatters';
import { BANNED_BULK_PLAYLIST_IDS } from '../lib/youtubeLinker';
import { ALL_MOCK_SHOW_IDS, installAllTestDatasets } from './testDataset';

afterEach(() => {
  cleanup();
});

describe('ShowHubStrip 4-Universe Option 2, Universe-scoped Browse, DetailModal Recommendations & SearchModal', () => {
  it('renders 4-Universe Row 1 pills + 12 show tiles in Row 2 and handles switching & error retry', () => {
    const { shows, relationships } = installAllTestDatasets();
    const onSelectShow = vi.fn();
    const onSelectUniverse = vi.fn();
    const onRetryShow = vi.fn();

    const { rerender } = render(
      <ShowHubStrip
        shows={shows}
        activeShow="all"
        activeUniverse="all"
        relationships={relationships}
        onSelectShow={onSelectShow}
        onSelectUniverse={onSelectUniverse}
        loadingShowId="njttw"
        errorShowId="running_man"
        errorMessage="네트워크 오류"
        onRetryShow={onRetryShow}
      />
    );

    expect(screen.getByTestId('universe-pill-all')).toBeTruthy();
    for (const uId of ORDERED_UNIVERSE_IDS) {
      expect(screen.getByTestId(`universe-pill-${uId}`)).toBeTruthy();
    }
    expect(screen.getByTestId('show-hub-tile-all')).toBeTruthy();
    for (const id of ALL_MOCK_SHOW_IDS) {
      expect(screen.getByTestId(`show-hub-tile-${id}`)).toBeTruthy();
    }

    fireEvent.click(screen.getByTestId('universe-pill-brain_mystery'));
    expect(onSelectUniverse).toHaveBeenCalledWith('brain_mystery');

    fireEvent.click(screen.getByTestId('show-hub-tile-earth_arcade'));
    expect(onSelectShow).toHaveBeenCalledWith('earth_arcade');

    expect(screen.getByTestId('show-hub-error-banner').textContent).toContain('네트워크 오류');
    fireEvent.click(screen.getByTestId('retry-show-load-running_man'));
    expect(onRetryShow).toHaveBeenCalledWith('running_man');

    // When activeUniverse === 'brain_mystery', Row 2 filters strictly to its 3 shows
    rerender(
      <ShowHubStrip
        shows={shows}
        activeShow="all"
        activeUniverse="brain_mystery"
        relationships={relationships}
        onSelectShow={onSelectShow}
        onSelectUniverse={onSelectUniverse}
      />
    );
    expect(screen.getByTestId('universe-meaning-line').textContent).toContain('추리');
    for (const id of getShowIdsInUniverse('brain_mystery', shows, relationships)) {
      expect(screen.getByTestId(`show-hub-tile-${id}`)).toBeTruthy();
    }
    expect(screen.queryByTestId('show-hub-tile-mudo')).toBeNull();
  });

  it('clearly differentiates Specials view vs Episodes view and respects activeUniverse fallback in EpisodesGuideView', () => {
    const { shows, relationships, datasets } = installAllTestDatasets();

    const { rerender } = render(
      <BrowseGridView
        shows={shows}
        loadedShows={datasets}
        activeShow="great_escape"
        activeUniverse="brain_mystery"
        relationships={relationships}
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

    // Episodes view with activeShow='all' and activeUniverse='talk_classroom' falls back to you_quiz!
    rerender(
      <BrowseGridView
        shows={shows}
        loadedShows={datasets}
        activeShow="all"
        activeUniverse="talk_classroom"
        relationships={relationships}
        onSelectShow={vi.fn()}
        mode="episodes"
        filters={{ ...DEFAULT_BROWSE_FILTERS, showId: 'all' }}
        urlMode="https"
        onFiltersChange={vi.fn()}
        onOpenDetail={vi.fn()}
        onOpenQueueSheet={vi.fn()}
      />
    );

    expect(screen.getByTestId('browse-timeline-strip')).toBeTruthy();
    expect(screen.getByTestId('browse-episodes-list')).toBeTruthy();
    expect(screen.getByTestId('episodes-show-pill-you_quiz').getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByTestId('episodes-show-pill-mudo')).toBeNull();
  });

  it('DetailModal displays full cast without truncation, multi-signal recommendations, compilation_scope_ko, and lazy-loads missing show', async () => {
    const { shows, hub, relationships, datasets } = installAllTestDatasets();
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
    const onSelectTarget = vi.fn();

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
        hub={hub}
        relationships={relationships}
        urlMode="https"
        onEnsureShowLoaded={ensureLoaded}
        onClose={vi.fn()}
        onSelectTarget={onSelectTarget}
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
        loadedShows={{ running_man: modifiedRm, mudo: datasets.mudo }}
        shows={shows}
        hub={hub}
        relationships={relationships}
        urlMode="https"
        onEnsureShowLoaded={ensureLoaded}
        onClose={vi.fn()}
        onSelectTarget={onSelectTarget}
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

    // Real multi-signal recommendation section rendered & clickable
    const recSection = screen.getByTestId('detail-recommendations');
    expect(recSection.textContent).toContain('이 회차와 이어서 보기 좋은 추천');
    const recCards = recSection.querySelectorAll('[data-testid^="detail-rec-card-"]');
    expect(recCards.length).toBeGreaterThanOrEqual(3);
    fireEvent.click(recCards[0]);
    expect(onSelectTarget).toHaveBeenCalled();

    // Crime Scene compilation_scope_ko notice
    const csEp2 = datasets.crime_scene.episodes[1];
    rerender(
      <DetailModal
        target={{
          showId: 'crime_scene',
          episodeId: csEp2.episode_id,
          previewTitle: csEp2.title_ko,
          specialId: csEp2.special_id,
        }}
        loadedShows={{ crime_scene: datasets.crime_scene }}
        shows={shows}
        hub={hub}
        relationships={relationships}
        urlMode="https"
        onEnsureShowLoaded={ensureLoaded}
        onClose={vi.fn()}
        onSelectTarget={onSelectTarget}
        onSelectFilter={vi.fn()}
        onOpenQueueSheet={vi.fn()}
      />
    );
    expect(screen.getByTestId('detail-compilation-scope-notice').textContent).toContain(
      '시즌 2 전체 합본'
    );
  });

  it('SpecialsBrowseView interleaves all 12 shows in balanced mode and hides Era select when activeShow is all', () => {
    const { shows, relationships, datasets } = installAllTestDatasets();

    const { rerender } = render(
      <BrowseGridView
        shows={shows}
        loadedShows={datasets}
        activeShow="all"
        activeUniverse="all"
        relationships={relationships}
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
    expect(cards.length).toBeGreaterThanOrEqual(12);
    const firstTwelveShows = new Set(
      cards.slice(0, 12).map((card) => {
        const testId = card.getAttribute('data-testid') ?? '';
        return ALL_MOCK_SHOW_IDS.find((id) => testId.includes(`-${id}-`) || testId.includes(`${id}-`));
      })
    );
    expect(firstTwelveShows.size).toBe(12);

    rerender(
      <BrowseGridView
        shows={shows}
        loadedShows={datasets}
        activeShow="mudo"
        activeUniverse="terrestrial_legends"
        relationships={relationships}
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

  it('InstantRandomView supports 4 Universe presets + 12 shows and signature_cast fallback on unloaded HubRandomCard', () => {
    const { shows, hub, relationships } = installAllTestDatasets();

    render(
      <InstantRandomView
        shows={shows}
        hub={hub}
        relationships={relationships}
        loadedShows={{}}
        activeShow="all"
        activeUniverse="all"
        urlMode="https"
        onOpenDetail={vi.fn()}
        onOpenQueueSheet={vi.fn()}
      />
    );

    for (const uId of ORDERED_UNIVERSE_IDS) {
      expect(screen.getByTestId(`random-universe-preset-${uId}`)).toBeTruthy();
    }
    for (const sid of ALL_MOCK_SHOW_IDS) {
      expect(screen.getByTestId(`random-show-toggle-${sid}`)).toBeTruthy();
    }

    fireEvent.click(screen.getByTestId('random-universe-preset-brain_mystery'));
    expect(screen.getByTestId('random-show-toggle-the_genius').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('random-show-toggle-mudo').getAttribute('aria-pressed')).toBe('false');

    const firstCard = screen.getByTestId('random-rec-card-1');
    const brainShow = ['great_escape', 'the_genius', 'crime_scene'].find((id) => {
      const meta = shows.find((s) => s.show_id === id)!;
      return firstCard.textContent?.includes(meta.short_title);
    });
    expect(brainShow).toBeTruthy();
  });

  it('SearchModal searches all 12 shows via search_index.json and opens DetailModal', async () => {
    const { shows, hub, datasets } = installAllTestDatasets();
    const onEnsureShowLoaded = vi.fn(async (id) => datasets[id]);
    const onOpenDetail = vi.fn();
    const onClose = vi.fn();

    render(
      <SearchModal
        isOpen
        onClose={onClose}
        query="더 지니어스"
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
    expect(screen.getByTestId('search-filter-the_genius')).toBeTruthy();
    expect(screen.getByTestId('search-filter-knowing_bros')).toBeTruthy();

    // Verify kind: 'special' (episode_number: null) renders 특집 badge and opens DetailModal with specialId
    const specialResultRow = screen.getByTestId('search-result-the_genius-sp-multi');
    expect(specialResultRow.getAttribute('data-kind')).toBe('special');
    expect(screen.getByTestId('search-special-badge-the_genius-sp-multi').textContent).toBe('특집');
    expect(specialResultRow.textContent).not.toContain('null화');

    const hitBtn = screen
      .getAllByTestId('search-result-tg-s01-e01')[0]
      .querySelectorAll('button')[1];
    fireEvent.click(hitBtn);
    expect(onClose).toHaveBeenCalled();
    expect(onOpenDetail).toHaveBeenCalledWith(
      expect.objectContaining({
        showId: 'the_genius',
        episodeId: 'tg-s01-e01',
      })
    );
  });

  it('BrowseGridView stops infinite retries on errorShowId and TitleCard filters BANNED_BULK_PLAYLIST_IDS', () => {
    const { shows, relationships, hub, datasets } = installAllTestDatasets();
    const onSelectShow = vi.fn();

    render(
      <BrowseGridView
        shows={shows}
        loadedShows={{}}
        activeShow="mudo"
        activeUniverse="terrestrial_legends"
        relationships={relationships}
        loadingShowId={null}
        errorShowId="mudo"
        onRetryShow={vi.fn()}
        onSelectShow={onSelectShow}
        mode="episodes"
        filters={{ ...DEFAULT_BROWSE_FILTERS, showId: 'mudo' }}
        urlMode="https"
        onFiltersChange={vi.fn()}
        onOpenDetail={vi.fn()}
        onOpenQueueSheet={vi.fn()}
      />
    );
    expect(onSelectShow).not.toHaveBeenCalled();

    const bannedId = Array.from(BANNED_BULK_PLAYLIST_IDS)[0];
    const bannedUnit = {
      ...hub.hero_candidates[0],
      playlist_id: bannedId,
      video_ids: ['dQw4w9WgXcQ'],
    };
    render(
      <TitleCard
        item={bannedUnit}
        loadedShows={datasets}
        shows={shows}
        urlMode="https"
        variant="grid"
        playTestId="banned-pl-play"
        onOpenDetail={vi.fn()}
        onOpenQueueSheet={vi.fn()}
      />
    );
    const playAnchor = screen.getByTestId('banned-pl-play') as HTMLAnchorElement;
    expect(playAnchor.href).not.toContain(bannedId);
    expect(playAnchor.href).toContain('watch?v=dQw4w9WgXcQ');
  });
});
