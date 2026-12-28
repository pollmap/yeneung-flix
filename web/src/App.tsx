import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ActiveShowFilter,
  BrowseFilterState,
  BrowseSortMode,
  CrossFormatId,
  HubIndex,
  NavTab,
  SeriesEntryUnit,
  ShowDataset,
  ShowId,
  ShowMeta,
  SpecialScopeFilter,
  YouTubeLinkPlan,
  YouTubeUrlMode,
} from './types/archive';
import {
  beginShowRequestGeneration,
  getCachedHubSync,
  isAbortError,
  isCurrentShowRequestGeneration,
  loadAllLoadedDatasets,
  loadInitialHub,
  loadShowDataset,
  retryShowLoad,
} from './lib/unifiedDataLoader';
import { fisherYatesShuffle } from './lib/randomPicker';
import {
  buildSeriesEntryUnits,
  isOriginalFullPlayable,
} from './lib/seriesEntry';
import {
  CROSS_FORMAT_META,
  resolveShowShortTitle,
} from './lib/formatters';
import { YeneungFlixLogo, resolveBrandAssetUrl } from './components/BrandAssets';
import { NetflixHeader } from './components/NetflixHeader';
import { ShowHubStrip } from './components/ShowHubStrip';
import { HeroBillboard } from './components/HeroBillboard';
import { Top10Rail } from './components/Top10Rail';
import { ContentRail } from './components/ContentRail';
import type { CinemaItem } from './components/TitleCard';
import { BrowseGridView } from './components/BrowseGridView';
import { countMatchingSpecialsForScope } from './components/SpecialsBrowseView';
import { InstantRandomView } from './components/InstantRandomView';
import { DetailModal, type DetailTarget } from './components/DetailModal';
import { SearchModal } from './components/SearchModal';
import YouTubeGuideModal from './components/YouTubeGuideModal';
import { UnifiedAtlasSection } from './components/atlas/UnifiedAtlasSection';

const URL_MODE_STORAGE_KEY = 'yeneungflix_youtube_url_mode';

function loadSavedUrlMode(): YouTubeUrlMode {
  try {
    const saved = window.localStorage.getItem(URL_MODE_STORAGE_KEY);
    if (saved === 'android_intent' || saved === 'https') {
      return saved;
    }
  } catch {
    // Ignore storage access failures
  }
  return 'https';
}

function getInitialLoadedShowsMap(): Partial<Record<ShowId, ShowDataset>> {
  const map: Partial<Record<ShowId, ShowDataset>> = {};
  for (const ds of loadAllLoadedDatasets()) {
    map[ds.show_id] = ds;
  }
  return map;
}

export default function App() {
  const cachedInitial = getCachedHubSync();
  const [shows, setShows] = useState<ShowMeta[]>(() => cachedInitial?.shows ?? []);
  const [hub, setHub] = useState<HubIndex | null>(() => cachedInitial?.hub ?? null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadingHub, setLoadingHub] = useState<boolean>(() => !cachedInitial);

  const [loadedShows, setLoadedShows] = useState<Partial<Record<ShowId, ShowDataset>>>(
    () => getInitialLoadedShowsMap()
  );
  const [activeShow, setActiveShow] = useState<ActiveShowFilter>('all');
  const [loadingShowId, setLoadingShowId] = useState<ShowId | null>(null);
  const [errorShowId, setErrorShowId] = useState<ShowId | null>(null);
  const [showErrorMessage, setShowErrorMessage] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [urlMode, setUrlMode] = useState<YouTubeUrlMode>(() => loadSavedUrlMode());

  // Shared search & filter state
  const [sharedQuery, setSharedQuery] = useState('');
  const [sharedCrossFormat, setSharedCrossFormat] = useState<CrossFormatId | ''>('');
  const [sharedFormat, setSharedFormat] = useState('');
  const [sharedMood, setSharedMood] = useState('');
  const [sharedOnlyFullAvailable, setSharedOnlyFullAvailable] = useState(false);

  // Specials tab state
  const [specialScope, setSpecialScope] = useState<SpecialScopeFilter>('multi');
  const [specialEraId, setSpecialEraId] = useState('');
  const [specialSort, setSpecialSort] = useState<BrowseSortMode>('balanced');

  // Episodes tab state
  const [episodeYear, setEpisodeYear] = useState<number | null>(null);
  const [episodeEraId, setEpisodeEraId] = useState('');
  const [episodeSort, setEpisodeSort] = useState<BrowseSortMode>('chronological');

  // Hero shuffle index
  const [heroShuffleIndex, setHeroShuffleIndex] = useState(0);

  // Modals
  const [detailTarget, setDetailTarget] = useState<DetailTarget | null>(null);
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [guideModalOpen, setGuideModalOpen] = useState(false);
  const [modalPlan, setModalPlan] = useState<YouTubeLinkPlan | null>(null);
  const [modalPlanTitle, setModalPlanTitle] = useState('');
  const [modalInitialView, setModalInitialView] = useState<'queue' | 'guide'>('guide');

  const showAbortRef = useRef<AbortController | null>(null);

  const fetchInitialHub = useCallback(async (force = false) => {
    setLoadingHub(true);
    setLoadError(null);
    try {
      const initial = await loadInitialHub(force);
      setShows(initial.shows);
      setHub(initial.hub);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : '예능플릭스 허브 데이터를 불러오지 못했습니다.'
      );
    } finally {
      setLoadingHub(false);
    }
  }, []);

  useEffect(() => {
    if (!hub || shows.length === 0) {
      void fetchInitialHub(false);
    }
  }, [fetchInitialHub, hub, shows.length]);

  useEffect(() => {
    return () => {
      showAbortRef.current?.abort();
    };
  }, []);

  const ensureShowLoaded = useCallback(async (showId: ShowId): Promise<ShowDataset> => {
    const ds = await loadShowDataset(showId);
    setLoadedShows((prev) => (prev[showId] === ds ? prev : { ...prev, [showId]: ds }));
    return ds;
  }, []);

  const handleSelectShow = useCallback(
    (nextShow: ActiveShowFilter) => {
      setActiveShow(nextShow);
      setHeroShuffleIndex(0);
      setSpecialEraId('');
      setEpisodeEraId('');
      setEpisodeYear(null);
      setErrorShowId(null);
      setShowErrorMessage(null);
      setSpecialSort(nextShow === 'all' ? 'balanced' : 'chronological');

      if (nextShow === 'all') {
        showAbortRef.current?.abort();
        showAbortRef.current = null;
        beginShowRequestGeneration();
        setLoadingShowId(null);
        return;
      }

      if (loadedShows[nextShow]) {
        showAbortRef.current?.abort();
        showAbortRef.current = null;
        beginShowRequestGeneration();
        setLoadingShowId(null);
        return;
      }

      showAbortRef.current?.abort();
      const controller = new AbortController();
      showAbortRef.current = controller;
      const gen = beginShowRequestGeneration();
      setLoadingShowId(nextShow);

      void loadShowDataset(nextShow, { signal: controller.signal })
        .then((ds) => {
          if (!isCurrentShowRequestGeneration(gen)) return;
          setLoadedShows((prev) => ({ ...prev, [nextShow]: ds }));
          setLoadingShowId(null);
        })
        .catch((err) => {
          if (isAbortError(err) || !isCurrentShowRequestGeneration(gen)) return;
          setLoadingShowId(null);
          setErrorShowId(nextShow);
          setShowErrorMessage(
            err instanceof Error ? err.message : '프로그램 데이터를 불러오지 못했습니다.'
          );
        });
    },
    [loadedShows]
  );

  const handleRetryShow = useCallback((showId: ShowId) => {
    showAbortRef.current?.abort();
    const controller = new AbortController();
    showAbortRef.current = controller;
    const gen = beginShowRequestGeneration();
    setLoadingShowId(showId);
    setErrorShowId(null);
    setShowErrorMessage(null);

    void retryShowLoad(showId, { signal: controller.signal })
      .then((ds) => {
        if (!isCurrentShowRequestGeneration(gen)) return;
        setLoadedShows((prev) => ({ ...prev, [showId]: ds }));
        setLoadingShowId(null);
      })
      .catch((err) => {
        if (isAbortError(err) || !isCurrentShowRequestGeneration(gen)) return;
        setLoadingShowId(null);
        setErrorShowId(showId);
        setShowErrorMessage(
          err instanceof Error ? err.message : '프로그램 데이터를 불러오지 못했습니다.'
        );
      });
  }, []);

  // Lazily load all remaining unloaded shows on demand when user enters Specials tab in 'all' mode
  useEffect(() => {
    if (activeTab !== 'specials' || activeShow !== 'all' || shows.length === 0) {
      return;
    }
    const unloadedIds = shows
      .map((s) => s.show_id)
      .filter((id) => !loadedShows[id]);
    if (unloadedIds.length === 0) {
      return;
    }
    let cancelled = false;
    void Promise.allSettled(
      unloadedIds.map((id) => ensureShowLoaded(id))
    ).then(() => {
      if (cancelled) return;
    });
    return () => {
      cancelled = true;
    };
  }, [activeShow, activeTab, ensureShowLoaded, loadedShows, shows]);

  const activeLoadedShow: ShowDataset | null =
    activeShow !== 'all' ? (loadedShows[activeShow] ?? null) : null;

  // Compute single-show CinemaItems when a specific show is selected & loaded
  const singleShowUnits: SeriesEntryUnit[] = useMemo(() => {
    if (!activeLoadedShow) return [];
    const full = buildSeriesEntryUnits(activeLoadedShow, { requireEntryOriginalFull: true });
    if (full.length >= 12) return full;
    return buildSeriesEntryUnits(activeLoadedShow, { requireAnyPlayable: true });
  }, [activeLoadedShow]);

  // Hero pool
  const heroPool: CinemaItem[] = useMemo(() => {
    if (activeLoadedShow && singleShowUnits.length > 0) {
      return fisherYatesShuffle(singleShowUnits);
    }
    if (!hub) return [];
    const base =
      activeShow !== 'all'
        ? hub.hero_candidates.filter((u) => u.show_id === activeShow)
        : hub.hero_candidates;
    const pool = base.length > 0 ? base : hub.hero_candidates;
    return fisherYatesShuffle(pool);
  }, [activeLoadedShow, activeShow, hub, singleShowUnits]);

  const activeHeroItem: CinemaItem | null =
    heroPool.length > 0 ? heroPool[heroShuffleIndex % heroPool.length] : null;

  // Top 10 items
  const top10Items: CinemaItem[] = useMemo(() => {
    if (activeLoadedShow && singleShowUnits.length > 0) {
      const multi = singleShowUnits.filter(
        (u) => u.kind === 'special' && u.orderedArc.length >= 2
      );
      const rest = singleShowUnits.filter(
        (u) => !(u.kind === 'special' && u.orderedArc.length >= 2)
      );
      return [...multi, ...rest].slice(0, 10);
    }
    if (!hub) return [];
    if (activeShow !== 'all') {
      const filtered = hub.top10_units.filter((u) => u.show_id === activeShow);
      return filtered.length > 0 ? filtered : hub.top10_units.slice(0, 10);
    }
    return hub.top10_units.slice(0, 10);
  }, [activeLoadedShow, activeShow, hub, singleShowUnits]);

  // Home rails (unified vs single show)
  const homeRails = useMemo(() => {
    if (!hub) return [];

    if (activeLoadedShow && singleShowUnits.length > 0) {
      const showShort = resolveShowShortTitle(activeLoadedShow.show_id, shows);
      const formatGroups = new Map<CrossFormatId, SeriesEntryUnit[]>();
      for (const unit of singleShowUnits) {
        const cf = unit.crossFormats[0] ?? 'talk_special';
        const list = formatGroups.get(cf);
        if (list) list.push(unit);
        else formatGroups.set(cf, [unit]);
      }

      const rails = Array.from(formatGroups.entries())
        .sort((a, b) => b[1].length - a[1].length)
        .slice(0, 5)
        .map(([cf, items]) => ({
          testId: `rail-${activeLoadedShow.show_id}-${cf}`,
          title: `${showShort} · ${CROSS_FORMAT_META[cf].labelKo}`,
          subtitle: `${items.length}편의 대표 에피소드·특집`,
          items: items.slice(0, 18),
          onSeeAll: () => {
            setSharedQuery('');
            setSharedCrossFormat(cf);
            setSharedFormat('');
            setSharedMood('');
            setSharedOnlyFullAvailable(false);
            setSpecialEraId('');
            setSpecialScope('all');
            setSpecialSort('chronological');
            setActiveTab('specials');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          },
        }));

      return rails;
    }

    const themed = hub.themed_rails ?? [];
    if (activeShow !== 'all') {
      const filteredRails = themed
        .map((r) => ({
          ...r,
          items: r.items.filter((it) => it.show_id === activeShow),
        }))
        .filter((r) => r.items.length > 0);

      if (filteredRails.length > 0) {
        return filteredRails.map((r) => ({
          testId: `rail-${r.rail_id}`,
          title: r.title_ko,
          subtitle: r.subtitle_ko,
          items: r.items as CinemaItem[],
          onSeeAll: () => {
            setSharedQuery('');
            setSharedCrossFormat(r.cross_format_filter ?? '');
            setSharedFormat('');
            setSharedMood('');
            setSharedOnlyFullAvailable(false);
            setSpecialScope('all');
            setSpecialSort('chronological');
            setActiveTab('specials');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          },
        }));
      }
    }

    return themed.map((r) => ({
      testId: `rail-${r.rail_id}`,
      title: r.title_ko,
      subtitle: r.subtitle_ko,
      items: r.items as CinemaItem[],
      onSeeAll: () => {
        if (r.show_filter) {
          handleSelectShow(r.show_filter);
        }
        setSharedQuery('');
        setSharedCrossFormat(r.cross_format_filter ?? '');
        setSharedFormat('');
        setSharedMood('');
        setSharedOnlyFullAvailable(false);
        setSpecialScope('all');
        setSpecialSort(r.show_filter ? 'chronological' : 'balanced');
        setActiveTab('specials');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      },
    }));
  }, [activeLoadedShow, activeShow, handleSelectShow, hub, shows, singleShowUnits]);

  const specialsFilters: BrowseFilterState = useMemo(
    () => ({
      query: sharedQuery,
      showId: activeShow,
      eraId: specialEraId,
      year: null,
      crossFormat: sharedCrossFormat,
      format: sharedFormat,
      mood: sharedMood,
      onlyFullAvailable: sharedOnlyFullAvailable,
      specialScope,
      sort: specialSort,
    }),
    [
      activeShow,
      sharedCrossFormat,
      sharedFormat,
      sharedMood,
      sharedOnlyFullAvailable,
      sharedQuery,
      specialEraId,
      specialScope,
      specialSort,
    ]
  );

  const episodesFilters: BrowseFilterState = useMemo(
    () => ({
      query: sharedQuery,
      showId: activeShow,
      eraId: episodeEraId,
      year: episodeYear,
      crossFormat: sharedCrossFormat,
      format: sharedFormat,
      mood: sharedMood,
      onlyFullAvailable: sharedOnlyFullAvailable,
      specialScope: 'multi',
      sort: episodeSort,
    }),
    [
      activeShow,
      episodeEraId,
      episodeSort,
      episodeYear,
      sharedCrossFormat,
      sharedFormat,
      sharedMood,
      sharedOnlyFullAvailable,
      sharedQuery,
    ]
  );

  const { crossTabEpisodeMatches, crossTabSpecialMatches } = useMemo(() => {
    const q = sharedQuery.trim().toLowerCase();
    if (!activeLoadedShow || !q) {
      return { crossTabEpisodeMatches: 0, crossTabSpecialMatches: 0 };
    }
    let epMatches = 0;
    for (const ep of activeLoadedShow.episodes) {
      if (sharedOnlyFullAvailable && !isOriginalFullPlayable(ep.youtube.availability_status)) {
        continue;
      }
      if (
        ep.title_ko.toLowerCase().includes(q) ||
        ep.cast_members.some((c) => c.toLowerCase().includes(q)) ||
        ep.guests.some((g) => g.toLowerCase().includes(q))
      ) {
        epMatches += 1;
      }
    }
    const spMatches = countMatchingSpecialsForScope(activeLoadedShow, 'all', {
      query: sharedQuery,
      eraId: '',
      year: null,
      crossFormat: '',
      format: '',
      mood: '',
      onlyFullAvailable: sharedOnlyFullAvailable,
    });
    return { crossTabEpisodeMatches: epMatches, crossTabSpecialMatches: spMatches };
  }, [activeLoadedShow, sharedOnlyFullAvailable, sharedQuery]);

  const handleUrlModeChange = (nextMode: YouTubeUrlMode) => {
    setUrlMode(nextMode);
    try {
      window.localStorage.setItem(URL_MODE_STORAGE_KEY, nextMode);
    } catch {
      // Ignore storage access failures
    }
  };

  const handleOpenQueueSheet = useCallback((plan: YouTubeLinkPlan, title: string) => {
    setModalPlan(plan);
    setModalPlanTitle(title);
    setModalInitialView('queue');
    setGuideModalOpen(true);
  }, []);

  const handleOpenYouTubeGuide = useCallback(() => {
    setModalPlan(null);
    setModalPlanTitle('');
    setModalInitialView('guide');
    setGuideModalOpen(true);
  }, []);

  const handleShuffleHero = () => {
    setHeroShuffleIndex((prev) => prev + 1);
  };

  const handleHeaderShufflePick = () => {
    handleShuffleHero();
    setActiveTab('home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSpecialsFiltersChange = (next: BrowseFilterState) => {
    setSharedQuery(next.query);
    setSharedCrossFormat(next.crossFormat);
    setSharedFormat(next.format);
    setSharedMood(next.mood);
    setSharedOnlyFullAvailable(next.onlyFullAvailable);
    setSpecialEraId(next.eraId);
    setSpecialScope(next.specialScope);
    setSpecialSort(next.sort);
  };

  const handleEpisodesFiltersChange = (next: BrowseFilterState) => {
    setSharedQuery(next.query);
    setSharedCrossFormat(next.crossFormat);
    setSharedFormat(next.format);
    setSharedMood(next.mood);
    setSharedOnlyFullAvailable(next.onlyFullAvailable);
    setEpisodeYear(next.year);
    setEpisodeEraId(next.eraId);
    setEpisodeSort(next.sort);
  };

  const handleSelectFilterFromModal = (filter: {
    showId: ShowId;
    format?: string;
    mood?: string;
  }) => {
    setDetailTarget(null);
    handleSelectShow(filter.showId);
    setSharedQuery('');
    setSharedCrossFormat('');
    setSharedFormat(filter.format ?? '');
    setSharedMood(filter.mood ?? '');
    setSharedOnlyFullAvailable(false);
    setSpecialScope('all');
    setActiveTab('specials');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (loadingHub) {
    return (
      <div className="min-h-screen bg-[#141414] flex items-center justify-center p-6">
        <div className="w-full max-w-[380px] text-center space-y-4">
          <img
            src={resolveBrandAssetUrl('brand/yeneungflix-logo.png')}
            alt="예능플릭스 로고"
            className="h-12 w-auto mx-auto object-contain"
          />
          <p className="text-[15px] font-extrabold text-white">
            대한민국 6대 레전드 예능 아카이브를 불러오는 중입니다
          </p>
          <p className="text-[12px] text-[#B3B3B3]">
            무한도전·1박 2일 S1·신서유기·대탈출·지구오락실·런닝맨 통합 허브를 준비하고 있습니다.
          </p>
        </div>
      </div>
    );
  }

  if (loadError || !hub) {
    return (
      <div className="min-h-screen bg-[#141414] flex items-center justify-center p-6">
        <div className="w-full max-w-[380px] rounded-xl bg-[#181818] p-6 text-center space-y-3 shadow-2xl">
          <YeneungFlixLogo height={32} className="mx-auto" />
          <h1 className="text-[16px] font-extrabold text-white">데이터를 불러오지 못했습니다</h1>
          <p className="text-[12px] text-[#B3B3B3] leading-relaxed">
            {loadError ?? 'shows.json 및 hub_index.json 파일을 확인해 주세요.'}
          </p>
          <button
            type="button"
            onClick={() => void fetchInitialHub(true)}
            className="w-full min-h-[44px] rounded-[4px] bg-[#E50914] hover:bg-[#F6121D] text-white text-[13px] font-extrabold transition-colors cursor-pointer"
          >
            다시 불러오기
          </button>
        </div>
      </div>
    );
  }

  const totalShowEpisodes = shows.reduce((sum, s) => sum + s.episode_count, 0);
  const totalShowSpecials = shows.reduce((sum, s) => sum + s.special_count, 0);

  return (
    <div className="min-h-screen bg-[#141414] text-white flex flex-col">
      <NetflixHeader
        activeTab={activeTab}
        onTabChange={(tab) => {
          setActiveTab(tab);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        searchQuery={sharedQuery}
        onOpenSearch={() => setSearchModalOpen(true)}
        onShufflePick={handleHeaderShufflePick}
        urlMode={urlMode}
        onOpenYouTubeGuide={handleOpenYouTubeGuide}
      />

      <main className="flex-1 pb-20 md:pb-12">
        {activeTab === 'home' && (
          <div className="space-y-8 sm:space-y-10">
            {activeHeroItem && (
              <HeroBillboard
                item={activeHeroItem}
                loadedShows={loadedShows}
                shows={shows}
                urlMode={urlMode}
                onOpenDetail={setDetailTarget}
                onOpenQueueSheet={handleOpenQueueSheet}
                onShuffleNext={handleShuffleHero}
              />
            )}

            <div className="lg:-mt-6 relative z-20">
              <ShowHubStrip
                shows={shows}
                activeShow={activeShow}
                onSelectShow={handleSelectShow}
                loadingShowId={loadingShowId}
                errorShowId={errorShowId}
                errorMessage={showErrorMessage}
                onRetryShow={handleRetryShow}
              />
            </div>

            {top10Items.length > 0 && (
              <Top10Rail
                title={
                  activeShow !== 'all'
                    ? `${resolveShowShortTitle(activeShow, shows)} TOP 10`
                    : '오늘의 예능플릭스 TOP 10'
                }
                items={top10Items}
                loadedShows={loadedShows}
                shows={shows}
                urlMode={urlMode}
                onOpenDetail={setDetailTarget}
                onOpenQueueSheet={handleOpenQueueSheet}
              />
            )}

            <div className="space-y-8 sm:space-y-10">
              {homeRails.map((rail) => (
                <ContentRail
                  key={rail.testId}
                  testId={rail.testId}
                  title={rail.title}
                  subtitle={rail.subtitle}
                  items={rail.items}
                  loadedShows={loadedShows}
                  shows={shows}
                  urlMode={urlMode}
                  onOpenDetail={setDetailTarget}
                  onOpenQueueSheet={handleOpenQueueSheet}
                  onSeeAll={rail.onSeeAll}
                  hideShowBadge={activeShow !== 'all'}
                />
              ))}
            </div>

            <UnifiedAtlasSection
              hub={hub}
              shows={shows}
              loadedShow={activeLoadedShow}
              urlMode={urlMode}
              onOpenDetail={setDetailTarget}
              onOpenQueueSheet={handleOpenQueueSheet}
              onSelectYearFilter={(showId, year) => {
                handleSelectShow(showId);
                setSharedQuery('');
                setSharedCrossFormat('');
                setSharedFormat('');
                setSharedMood('');
                setSharedOnlyFullAvailable(false);
                setEpisodeYear(year);
                setEpisodeEraId('');
                setEpisodeSort('chronological');
                setActiveTab('episodes');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          </div>
        )}

        {activeTab === 'specials' && (
          <BrowseGridView
            shows={shows}
            loadedShows={loadedShows}
            activeShow={activeShow}
            loadingShowId={loadingShowId}
            onSelectShow={handleSelectShow}
            mode="specials"
            filters={specialsFilters}
            urlMode={urlMode}
            onFiltersChange={handleSpecialsFiltersChange}
            onOpenDetail={setDetailTarget}
            onOpenQueueSheet={handleOpenQueueSheet}
            onSwitchMode={(nextMode) => {
              setActiveTab(nextMode);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            otherTabMatchCount={crossTabEpisodeMatches}
          />
        )}

        {activeTab === 'episodes' && (
          <BrowseGridView
            shows={shows}
            loadedShows={loadedShows}
            activeShow={activeShow}
            loadingShowId={loadingShowId}
            onSelectShow={handleSelectShow}
            mode="episodes"
            filters={episodesFilters}
            urlMode={urlMode}
            onFiltersChange={handleEpisodesFiltersChange}
            onOpenDetail={setDetailTarget}
            onOpenQueueSheet={handleOpenQueueSheet}
            onSwitchMode={(nextMode) => {
              setActiveTab(nextMode);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            otherTabMatchCount={crossTabSpecialMatches}
          />
        )}

        {activeTab === 'random' && (
          <InstantRandomView
            shows={shows}
            hub={hub}
            loadedShows={loadedShows}
            activeShow={activeShow}
            urlMode={urlMode}
            onOpenDetail={setDetailTarget}
            onOpenQueueSheet={handleOpenQueueSheet}
          />
        )}
      </main>

      <footer className="px-4 sm:px-8 lg:px-12 py-8 border-t border-white/8 text-[#808080] text-[12px] pb-24 md:pb-10">
        <div className="max-w-[1600px] mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <p className="font-semibold text-[#B3B3B3]">
            예능플릭스 · 대한민국 6대 레전드 예능 (2005–2026) 공식 YouTube 아카이브
          </p>
          <p className="tabular-nums">
            {shows.length}개 프로그램 · 총 {totalShowEpisodes.toLocaleString()}화 ·{' '}
            {totalShowSpecials.toLocaleString()}개 특집
          </p>
        </div>
      </footer>

      <DetailModal
        target={detailTarget}
        loadedShows={loadedShows}
        shows={shows}
        urlMode={urlMode}
        disableEscape={guideModalOpen || searchModalOpen}
        onEnsureShowLoaded={ensureShowLoaded}
        onClose={() => setDetailTarget(null)}
        onSelectTarget={setDetailTarget}
        onSelectFilter={handleSelectFilterFromModal}
        onOpenQueueSheet={handleOpenQueueSheet}
      />

      <SearchModal
        isOpen={searchModalOpen}
        onClose={() => setSearchModalOpen(false)}
        query={sharedQuery}
        onQueryChange={setSharedQuery}
        shows={shows}
        hub={hub}
        loadedShows={loadedShows}
        urlMode={urlMode}
        onEnsureShowLoaded={ensureShowLoaded}
        onOpenDetail={setDetailTarget}
        onOpenQueueSheet={handleOpenQueueSheet}
      />

      <YouTubeGuideModal
        isOpen={guideModalOpen}
        onClose={() => setGuideModalOpen(false)}
        urlMode={urlMode}
        onUrlModeChange={handleUrlModeChange}
        activePlan={modalPlan}
        activePlanTitle={modalPlanTitle}
        initialView={modalInitialView}
      />
    </div>
  );
}
