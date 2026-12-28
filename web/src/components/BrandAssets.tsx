import type { CrossFormatId, ShowId, UniverseId } from '../types/archive';
import { CROSS_FORMAT_META, SHOW_FALLBACK_META, UNIVERSE_META } from '../lib/formatters';

export const SHOW_LOGO_PATHS: Record<ShowId, string> = {
  mudo: 'brand/mudo.png',
  '1n2d': 'brand/1n2d.png',
  running_man: 'brand/running_man.png',
  great_escape: 'brand/great_escape.png',
  the_genius: 'brand/the_genius.png',
  crime_scene: 'brand/crime_scene.png',
  njttw: 'brand/njttw.png',
  kangs_kitchen: 'brand/kangs_kitchen.png',
  earth_arcade: 'brand/earth_arcade.png',
  game_caterers: 'brand/game_caterers.png',
  you_quiz: 'brand/you_quiz.png',
  knowing_bros: 'brand/knowing_bros.png',
};

export function resolveBrandAssetUrl(relativePath: string): string {
  const base =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.BASE_URL === 'string'
      ? import.meta.env.BASE_URL
      : './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${relativePath.replace(/^\/+/, '')}`;
}

export interface YeneungFlixLogoProps {
  height?: number;
  className?: string;
  title?: string;
}

export function YeneungFlixLogo({
  height = 36,
  className = '',
  title = '예능플릭스 12대 예능 통합 로고',
}: YeneungFlixLogoProps) {
  const src = resolveBrandAssetUrl('brand/yeneungflix-logo.png');
  const hasExplicitHeightClass = /\bh-\S+/.test(className);
  return (
    <img
      src={src}
      alt={title}
      width={Math.round(height * (840 / 200))}
      height={height}
      decoding="async"
      className={`object-contain select-none shrink-0 block ${className}`}
      style={hasExplicitHeightClass ? undefined : { height: `${height}px`, width: 'auto' }}
    />
  );
}

export interface ShowLogoImgProps {
  showId: ShowId;
  height?: number;
  className?: string;
  alt?: string;
}

export function ShowLogoImg({
  showId,
  height = 36,
  className = '',
  alt,
}: ShowLogoImgProps) {
  const src = resolveBrandAssetUrl(SHOW_LOGO_PATHS[showId]);
  const meta = SHOW_FALLBACK_META[showId];
  return (
    <img
      src={src}
      alt={alt ?? `${meta?.titleKo ?? showId} 로고`}
      height={height}
      decoding="async"
      className={`object-contain select-none shrink-0 block ${className}`}
      style={{ maxHeight: `${height}px`, width: 'auto' }}
    />
  );
}

export interface ShowBadgePillProps {
  showId: ShowId;
  label?: string;
  size?: 'sm' | 'md';
  onMedia?: boolean;
  className?: string;
}

export function ShowBadgePill({
  showId,
  label,
  size = 'sm',
  onMedia = false,
  className = '',
}: ShowBadgePillProps) {
  const meta = SHOW_FALLBACK_META[showId];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded font-bold whitespace-nowrap ${
        onMedia
          ? 'bg-[#141414]/90 border border-white/15 backdrop-blur-md text-[#F5F2EB]'
          : 'bg-[#232323] border border-white/12 text-[#F5F2EB]'
      } ${
        size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-[12px]'
      } ${className}`}
    >
      <span
        className="w-2 h-2 rounded-full shrink-0"
        style={{ backgroundColor: meta?.accentColor ?? '#E50914' }}
        aria-hidden="true"
      />
      <span>{label ?? meta?.shortTitle ?? showId}</span>
    </span>
  );
}

export interface UniverseBadgePillProps {
  universeId: UniverseId;
  label?: string;
  size?: 'sm' | 'md';
  className?: string;
}

export function UniverseBadgePill({
  universeId,
  label,
  size = 'sm',
  className = '',
}: UniverseBadgePillProps) {
  const meta = UNIVERSE_META[universeId];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-[4px] bg-[#1E1E1E] border border-white/12 font-bold whitespace-nowrap text-[#F5F2EB] ${
        size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-[12px]'
      } ${className}`}
    >
      <span
        className="w-2 h-2 rounded-full shrink-0"
        style={{ backgroundColor: meta.accent_color }}
        aria-hidden="true"
      />
      <span>{label ?? meta.short_title}</span>
    </span>
  );
}

export interface CrossFormatBadgeProps {
  crossFormatId?: CrossFormatId;
  label?: string;
  size?: 'sm' | 'md';
  onMedia?: boolean;
  className?: string;
}

export function CrossFormatBadge({
  crossFormatId,
  label,
  size = 'sm',
  onMedia = false,
  className = '',
}: CrossFormatBadgeProps) {
  const meta = (crossFormatId && CROSS_FORMAT_META[crossFormatId]) || {
    shortKo: '아카이브',
    color: '#B3B3B3',
    softBg: 'rgba(255, 255, 255, 0.08)',
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md font-bold tracking-tight border whitespace-nowrap ${
        onMedia ? 'border-white/15 backdrop-blur-md' : 'border-white/10'
      } ${
        size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-[12px]'
      } ${className}`}
      style={{
        backgroundColor: onMedia ? 'rgba(20, 20, 20, 0.90)' : meta.softBg,
        color: meta.color,
      }}
    >
      <span
        className="w-2 h-2 rounded-full shrink-0"
        style={{ backgroundColor: meta.color }}
        aria-hidden="true"
      />
      <span>{label ?? meta.shortKo}</span>
    </span>
  );
}

export interface EraCrestBadgeProps {
  label?: string;
  color?: string;
  compact?: boolean;
  className?: string;
}

export function EraCrestBadge({
  label = '아카이브',
  color = '#B3B3B3',
  compact = false,
  className = '',
}: EraCrestBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded bg-[#232323] border border-white/12 text-white font-bold tabular-nums whitespace-nowrap ${
        compact ? 'px-1.5 py-0.5 text-[9px]' : 'px-2 py-0.5 text-[10px]'
      } ${className}`}
    >
      <span
        className="w-1.5 h-1.5 rounded-full shrink-0"
        style={{ backgroundColor: color }}
        aria-hidden="true"
      />
      <span>{label}</span>
    </span>
  );
}

export interface ArchivalCoverProps {
  title: string;
  subtitle?: string;
  badge?: string;
  showId?: ShowId;
  crossFormatId?: CrossFormatId;
  compact?: boolean;
  alt?: string;
  className?: string;
}

export function ArchivalCover({
  title,
  subtitle,
  badge,
  showId = 'mudo',
  crossFormatId,
  compact = false,
  alt,
  className = '',
}: ArchivalCoverProps) {
  const showMeta = SHOW_FALLBACK_META[showId];
  const formatMeta = crossFormatId ? CROSS_FORMAT_META[crossFormatId] : undefined;
  const accent = formatMeta?.color ?? showMeta?.accentColor ?? '#E50914';
  const logoSrc = resolveBrandAssetUrl(SHOW_LOGO_PATHS[showId] ?? SHOW_LOGO_PATHS.mudo);

  return (
    <div
      role="img"
      aria-label={alt ?? title}
      className={`w-full h-full bg-[#181818] text-white relative flex flex-col justify-between select-none overflow-hidden ${
        compact ? 'p-1.5' : 'p-3.5'
      } ${className}`}
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 82% 24%, rgba(229,9,20,0.18) 0%, rgba(24,24,24,0.96) 76%)',
        }}
      />
      <div
        aria-hidden="true"
        className="absolute bottom-0 left-0 right-0 h-1"
        style={{ backgroundColor: accent }}
      />
      {!compact && (
        <img
          src={logoSrc}
          alt=""
          aria-hidden="true"
          className="absolute right-2.5 bottom-2.5 max-w-[96px] max-h-[56px] object-contain opacity-25 pointer-events-none select-none"
        />
      )}

      {compact ? (
        <div className="relative z-10 w-full h-full flex flex-col items-center justify-center text-center gap-1 px-1">
          <span className="inline-block px-1.5 py-0.5 rounded bg-[#E50914] text-white text-[9px] font-extrabold leading-none tracking-tight">
            {badge ?? showMeta?.shortTitle ?? '예능플릭스'}
          </span>
          <span className="text-[10px] font-bold text-white leading-tight line-clamp-2 break-keep">
            {title}
          </span>
        </div>
      ) : (
        <>
          <div className="relative z-10 flex items-center justify-between gap-2">
            <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#232323] border border-white/15 text-[#F5F2EB] text-[10px] font-black tracking-tight">
              {badge ?? showMeta?.shortTitle ?? '예능플릭스'}
            </span>
            {formatMeta && (
              <span
                className="text-[10px] font-bold px-1.5 py-0.5 rounded border border-white/10"
                style={{ backgroundColor: formatMeta.softBg, color: formatMeta.color }}
              >
                {formatMeta.shortKo}
              </span>
            )}
          </div>

          <div className="relative z-10 min-w-0 pr-16">
            <p className="text-[14px] font-extrabold text-white leading-snug line-clamp-2 break-keep">
              {title}
            </p>
            {subtitle && (
              <p className="text-[11px] text-[#B3B3B3] mt-0.5 truncate tabular-nums">
                {subtitle}
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
