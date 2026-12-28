import { useEffect, useState } from 'react';
import { Clapperboard, Dices, Film, Home, Search, SlidersHorizontal } from 'lucide-react';
import type { NavTab, YouTubeUrlMode } from '../types/archive';
import { YeneungFlixLogo } from './BrandAssets';

export interface NetflixHeaderProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  searchQuery: string;
  onOpenSearch: () => void;
  onShufflePick: () => void;
  urlMode: YouTubeUrlMode;
  onOpenYouTubeGuide: () => void;
}

const DESKTOP_TABS: Array<{ id: NavTab; label: string; testId: string }> = [
  { id: 'home', label: '홈', testId: 'nav-tab-home' },
  { id: 'specials', label: '특집', testId: 'nav-tab-specials' },
  { id: 'episodes', label: '전체 회차', testId: 'nav-tab-episodes' },
  { id: 'random', label: '랜덤', testId: 'nav-tab-random' },
];

const MOBILE_TABS: Array<{
  id: NavTab;
  label: string;
  testId: string;
  icon: typeof Home;
}> = [
  { id: 'home', label: '홈', testId: 'mobile-nav-tab-home', icon: Home },
  { id: 'specials', label: '특집', testId: 'mobile-nav-tab-specials', icon: Clapperboard },
  { id: 'episodes', label: '전체 회차', testId: 'mobile-nav-tab-episodes', icon: Film },
  { id: 'random', label: '랜덤', testId: 'mobile-nav-tab-random', icon: Dices },
];

export function NetflixHeader({
  activeTab,
  onTabChange,
  searchQuery,
  onOpenSearch,
  onShufflePick,
  urlMode,
  onOpenYouTubeGuide,
}: NetflixHeaderProps) {
  const [isScrolled, setIsScrolled] = useState(false);
  const [diceTick, setDiceTick] = useState(0);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    const handleGlobalKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        onOpenSearch();
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [onOpenSearch]);

  const handleShuffleClick = () => {
    setDiceTick((prev) => prev + 1);
    onShufflePick();
  };

  const headerPositionClass =
    activeTab === 'home' ? 'fixed top-0 left-0 right-0 z-40' : 'sticky top-0 z-40';

  const headerBgClass = isScrolled
    ? 'bg-[#141414]/95 backdrop-blur-md border-b border-[rgba(245,242,235,0.10)] shadow-[0_8px_24px_rgba(0,0,0,0.55)]'
    : 'bg-gradient-to-b from-black/85 via-black/45 to-transparent';

  return (
    <>
      <header
        data-testid="netflix-header"
        data-scrolled={isScrolled ? 'true' : 'false'}
        className={`${headerPositionClass} transition-all duration-300 ${headerBgClass}`}
      >
        <div className="relative w-full max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-10 h-14 md:h-[68px] flex items-center justify-between gap-2 lg:gap-4">
          <div className="flex items-center gap-2 lg:gap-4 xl:gap-6 min-w-0">
            <button
              type="button"
              onClick={() => onTabChange('home')}
              className="flex items-center gap-2 shrink-0 text-left group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F5F2EB]/60 rounded cursor-pointer"
              aria-label="예능플릭스 홈으로 이동"
              data-testid="brand-logo-btn"
            >
              <YeneungFlixLogo
                height={44}
                className="h-8 min-[360px]:h-9 sm:h-10 md:h-9 lg:h-11 xl:h-12 w-auto max-w-[136px] min-[360px]:max-w-[158px] min-[390px]:max-w-[180px] sm:max-w-[220px] md:max-w-[166px] lg:max-w-[230px] xl:max-w-[264px] object-contain transition-transform duration-200 group-hover:scale-[1.03]"
              />
            </button>

            <span
              aria-hidden="true"
              className="hidden md:block h-4 w-px bg-[rgba(245,242,235,0.16)] shrink-0"
            />

            <nav aria-label="데스크톱 주 메뉴" className="hidden md:flex items-center gap-1 lg:gap-2">
              {DESKTOP_TABS.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    data-testid={tab.testId}
                    onClick={() => onTabChange(tab.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`px-2 lg:px-3 py-1 text-[13.5px] lg:text-[14px] whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer ${
                      isActive
                        ? 'text-[#F5F2EB] font-bold'
                        : 'text-[#B3B3B3] hover:text-[#F5F2EB] font-medium'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              data-testid="header-search-btn"
              onClick={onOpenSearch}
              aria-label="통합 검색 열기 (Ctrl+K)"
              className="h-9 px-2.5 xl:px-3 rounded-[4px] bg-[#1D1D1D]/90 hover:bg-[#2A2A2A] border border-white/15 text-white text-[12.5px] font-medium flex items-center gap-1.5 xl:gap-2 shrink-0 transition-colors cursor-pointer"
            >
              <Search className="w-4 h-4 text-[#D2D2D2] shrink-0" />
              <span className="hidden md:inline xl:hidden text-[#B3B3B3] max-w-[72px] truncate">
                {searchQuery.trim() ? searchQuery : '검색'}
              </span>
              <span className="hidden xl:inline text-[#B3B3B3] max-w-[140px] truncate">
                {searchQuery.trim() ? searchQuery : '예능·회차·출연진'}
              </span>
              <kbd className="hidden xl:inline-flex items-center px-1.5 py-0.5 rounded bg-[#2B2B2B] text-[10px] font-mono text-[#9A9A9A] border border-white/10">
                Ctrl+K
              </kbd>
            </button>

            <button
              type="button"
              data-testid="header-shuffle-btn"
              onClick={handleShuffleClick}
              aria-label="즉시 랜덤 셔플"
              title="즉시 랜덤 셔플"
              className="h-9 px-2.5 lg:px-3 rounded-[4px] bg-white/10 hover:bg-white/20 text-white text-[12.5px] font-bold flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
            >
              <Dices
                key={diceTick}
                className={`w-4 h-4 text-white shrink-0 ${diceTick > 0 ? 'nf-dice-spin' : ''}`}
              />
              <span className="hidden lg:inline whitespace-nowrap">셔플</span>
            </button>

            <button
              type="button"
              data-testid="open-youtube-guide-btn"
              onClick={onOpenYouTubeGuide}
              aria-label="YouTube 재생 안내 열기"
              className="h-9 px-2.5 lg:px-3 rounded-[4px] bg-[#232323]/90 hover:bg-[#333333] border border-white/15 text-white text-[12px] font-bold flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#E50914] shrink-0" />
              <span className="hidden xl:inline whitespace-nowrap">
                {urlMode === 'android_intent' ? 'Intent' : 'YouTube 재생 안내'}
              </span>
              <span className="hidden lg:inline xl:hidden whitespace-nowrap">
                {urlMode === 'android_intent' ? 'Intent' : '재생 안내'}
              </span>
              <span className="lg:hidden whitespace-nowrap">
                {urlMode === 'android_intent' ? 'Intent' : '안내'}
              </span>
            </button>
          </div>
        </div>
      </header>

      <nav
        aria-label="모바일 주 메뉴"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 grid grid-cols-4 bg-[#141414]/95 backdrop-blur-md border-t border-white/10 safe-bottom-nav"
      >
        {MOBILE_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              data-testid={tab.testId}
              onClick={() => onTabChange(tab.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`min-h-[52px] min-w-0 flex flex-col items-center justify-center gap-1 px-1 transition-colors relative cursor-pointer ${
                isActive ? 'text-white font-bold' : 'text-[#808080] hover:text-[#B3B3B3] font-medium'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-[2px] bg-[#E50914] rounded-b-full"
                />
              )}
              <Icon
                className={`w-[18px] h-[18px] ${
                  isActive ? 'text-white stroke-[2.3]' : 'stroke-[1.8]'
                }`}
              />
              <span className="text-[10.5px] leading-none truncate max-w-full">{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}

export default NetflixHeader;
