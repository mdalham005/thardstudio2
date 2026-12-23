import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Check, Plus, Sparkles, Star } from 'lucide-react';
import { optimizeAppIconUrl } from '../lib/imageUrl.ts';
import type { AppItem, CustomPage, HeroSettings } from '../types/cms.ts';
import { resolveAppDetailHref } from './AppsShowcaseSection.tsx';
import { DynamicIcon, PlayStoreIcon } from './Icons.tsx';

export function HeroSection({
  hero,
  featuredApps,
  allApps,
  customPages = [],
}: {
  hero: HeroSettings;
  featuredApps: AppItem[];
  allApps?: AppItem[];
  customPages?: CustomPage[];
}) {
  const navigate = useNavigate();
  const [typedText, setTypedText] = useState('');
  const [activePhoneIdx, setActivePhoneIdx] = useState(0);

  const appPool = allApps && allApps.length ? allApps : featuredApps;
  const selectedFloatingApp = hero.floatingCardAppId
    ? appPool.find((a) => a.id === hero.floatingCardAppId)
    : undefined;

  const floatingCardTitle = selectedFloatingApp
    ? selectedFloatingApp.name?.trim() || selectedFloatingApp.slug
    : hero.floatingCardAppName;
  const floatingCardMessage = selectedFloatingApp
    ? (hero.floatingCardText || '').trim() || selectedFloatingApp.shortDescription || ''
    : hero.floatingCardText || '';

  // Typing animation for floating card text (respects prefers-reduced-motion)
  useEffect(() => {
    const full = floatingCardMessage;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setTypedText(full);
      return;
    }

    let idx = 0;
    let timeoutId: ReturnType<typeof setTimeout>;
    setTypedText('');

    const step = () => {
      idx += 1;
      setTypedText(full.slice(0, idx));
      if (idx < full.length) {
        timeoutId = setTimeout(step, 34);
      } else {
        timeoutId = setTimeout(() => {
          idx = 0;
          setTypedText('');
          timeoutId = setTimeout(step, 350);
        }, 4200);
      }
    };

    timeoutId = setTimeout(step, 400);
    return () => clearTimeout(timeoutId);
  }, [floatingCardMessage]);

  const heroTiles = featuredApps.slice(0, 4);
  const phoneItems = hero.phoneItemsJson.length
    ? hero.phoneItemsJson
    : [{ title: 'Daily Focus', subtitle: 'Ready', metric: '100%' }];

  const cyclePhoneItem = () => {
    setActivePhoneIdx((prev) => (prev + 1) % phoneItems.length);
  };

  const scrollToHref = (href: string) => {
    const target = href.trim();
    if (!target) return;
    if (target.startsWith('#')) {
      if (target.length > 1) {
        try {
          document.querySelector(target)?.scrollIntoView({ behavior: 'smooth' });
        } catch {
          // Ignore invalid selector
        }
      }
    } else if (target.startsWith('/') && !target.startsWith('//')) {
      navigate(target);
    } else if (/^https?:\/\//i.test(target)) {
      window.location.href = target;
    }
  };

  const parsedPctMatch = /(\d+(?:\.\d+)?)\s*%/.exec(hero.phoneStatValue || '');
  const statBarPercent = parsedPctMatch
    ? Math.min(100, Math.max(10, Number(parsedPctMatch[1])))
    : 88;
  const secondaryHref = (hero.secondaryBtnHref || '').trim();
  const isExternalSecondary = /^https?:\/\//i.test(secondaryHref);
  const isPlayStoreSecondary =
    hero.secondaryBtnLabel.toLowerCase().includes('play store') ||
    secondaryHref.toLowerCase().includes('play.google.com');

  const ratingMatch = /(\d+(?:\.\d+)?)(?:\s*\/\s*(\d+(?:\.\d+)?))?/.exec(
    (hero.ratingScore || '').trim(),
  );
  const rawRatingVal = ratingMatch ? Number(ratingMatch[1]) : 5;
  const rawRatingMax = ratingMatch && ratingMatch[2] ? Number(ratingMatch[2]) : 5;
  const normalizedRating =
    rawRatingMax > 0
      ? Math.max(0, Math.min(5, (rawRatingVal / rawRatingMax) * 5))
      : 5;

  return (
    <section className="w-full bg-[#fff0ea] pt-5 pb-10 sm:pt-7 sm:pb-12 relative overflow-hidden">
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Left Column */}
        <div className="lg:col-span-6 space-y-4 sm:space-y-5 relative z-10 min-w-0">
          <h1
            className="animate-hero-up font-display text-[clamp(2rem,4.4vw,3.65rem)] font-extrabold leading-[1.06] tracking-[-0.03em] text-neutral-950 text-balance break-words"
            style={{ animationDelay: '40ms' }}
          >
            <span className="block">{hero.line1}</span>
            <span className="block bg-gradient-to-r from-[#7c3aed] via-[#d946ef] to-[#f58a4f] bg-clip-text text-transparent">
              {hero.line2Gradient}
            </span>
            <span className="block">{hero.line3}</span>
          </h1>

          <p
            className="animate-hero-up text-base sm:text-[17px] text-neutral-700 leading-relaxed max-w-xl"
            style={{ animationDelay: '110ms' }}
          >
            {hero.paragraph}
          </p>

          <div
            className="animate-hero-up grid grid-cols-1 min-[380px]:grid-cols-2 gap-2.5 sm:flex sm:flex-wrap sm:items-center sm:gap-3.5 pt-1"
            style={{ animationDelay: '180ms' }}
          >
            <button
              type="button"
              onClick={() => scrollToHref(hero.primaryBtnHref)}
              className="group inline-flex items-center justify-center gap-1.5 sm:gap-2.5 px-3 sm:px-6 py-3 sm:py-3.5 rounded-2xl font-display text-xs sm:text-sm font-semibold text-white bg-gradient-to-r from-[#7c3aed] via-[#c026d3] to-[#f58a4f] shadow-[0_12px_28px_-8px_rgba(124,58,237,0.45)] hover:opacity-95 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.99] transition-[transform,opacity] duration-200 whitespace-nowrap cursor-pointer min-w-0"
            >
              <span className="truncate">{hero.primaryBtnLabel}</span>
              <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 group-hover:translate-x-0.5 transition-transform duration-200" />
            </button>

            {isExternalSecondary ? (
              <a
                href={secondaryHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-6 py-3 sm:py-3.5 rounded-2xl font-display text-xs sm:text-sm font-semibold text-neutral-900 bg-white/85 border border-neutral-300 hover:bg-white hover:border-neutral-400 hover:-translate-y-0.5 active:translate-y-0 transition-[transform,background-color,border-color] duration-200 whitespace-nowrap cursor-pointer min-w-0"
              >
                {isPlayStoreSecondary && <PlayStoreIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#01875f] shrink-0" />}
                <span className="truncate">{hero.secondaryBtnLabel}</span>
              </a>
            ) : (
              <button
                type="button"
                onClick={() => scrollToHref(secondaryHref)}
                className="inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-6 py-3 sm:py-3.5 rounded-2xl font-display text-xs sm:text-sm font-semibold text-neutral-900 bg-white/85 border border-neutral-300 hover:bg-white hover:border-neutral-400 hover:-translate-y-0.5 active:translate-y-0 transition-[transform,background-color,border-color] duration-200 whitespace-nowrap cursor-pointer min-w-0"
              >
                {isPlayStoreSecondary && <PlayStoreIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#01875f] shrink-0" />}
                <span className="truncate">{hero.secondaryBtnLabel}</span>
              </button>
            )}
          </div>

          <div
            className="animate-hero-up flex flex-nowrap items-center justify-start gap-x-2.5 sm:gap-x-5 pt-2 text-[10.5px] sm:text-sm font-medium text-neutral-600 overflow-x-auto no-scrollbar"
            style={{ animationDelay: '240ms' }}
          >
            {hero.perksJson.map((perk, index) => (
              <div key={`${perk}-${index}`} className="inline-flex items-center gap-1 sm:gap-2 whitespace-nowrap shrink-0">
                {index > 0 && (
                  <span
                    aria-hidden="true"
                    className="w-1 h-1 rounded-full bg-neutral-400 hidden sm:inline-block mr-2"
                  />
                )}
                <span className="w-1 h-1 rounded-full bg-neutral-700 sm:hidden shrink-0" aria-hidden="true" />
                <span>{perk}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Right Column: Product Visual (desktop only) */}
        <div className="hidden lg:flex lg:col-span-6 relative flex-col items-center justify-center py-2">
          {/* Rating Badge above phone */}
          <div
            className="animate-hero-up mb-3.5 inline-flex items-center gap-3 px-3.5 py-1.5 rounded-2xl bg-white border border-neutral-200/80 shadow-sm z-20"
            style={{ animationDelay: '90ms' }}
          >
            <div className="flex items-center gap-0.5" aria-hidden="true">
              {[0, 1, 2, 3, 4].map((i) => {
                const fillPct = Math.max(0, Math.min(100, (normalizedRating - i) * 100));
                return (
                  <span key={i} className="relative inline-block w-3.5 h-3.5 shrink-0">
                    <Star className="w-3.5 h-3.5 fill-neutral-200 text-neutral-200" />
                    {fillPct > 0 && (
                      <span
                        className="absolute inset-y-0 left-0 overflow-hidden"
                        style={{ width: `${fillPct}%` }}
                      >
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0" />
                      </span>
                    )}
                  </span>
                );
              })}
            </div>
            <span className="font-mono text-xs font-semibold text-neutral-950 tabular-nums">
              {hero.ratingScore}
            </span>
            <span className="text-xs text-neutral-500 border-l border-neutral-200 pl-2.5">
              {hero.ratingLabel}
            </span>
          </div>

          {/* Visual Stage */}
          <div className="relative w-full max-w-[440px] flex items-center justify-center py-2">
            {/* Thin Curved Line with Sparkle Node */}
            <svg
              viewBox="0 0 420 340"
              className="absolute inset-0 w-full h-full pointer-events-none hidden sm:block"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M44 76 C 110 28, 305 28, 374 96 C 405 160, 392 250, 344 286 C 245 335, 115 322, 54 252"
                stroke="url(#heroConnector)"
                strokeWidth="1.5"
                strokeDasharray="4 4"
                opacity="0.7"
              />
              <circle cx="212" cy="41" r="11" fill="#ffffff" stroke="#e9d5ff" strokeWidth="1.5" />
              <defs>
                <linearGradient id="heroConnector" x1="44" y1="76" x2="374" y2="286" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#7c3aed" />
                  <stop offset="0.5" stopColor="#d946ef" />
                  <stop offset="1" stopColor="#f58a4f" />
                </linearGradient>
              </defs>
            </svg>
            <div
              aria-hidden="true"
              className="hidden sm:flex absolute top-[30px] left-1/2 -translate-x-1/2 w-6 h-6 rounded-full bg-white items-center justify-center text-[#7c3aed] shadow-xs pointer-events-none"
            >
              <Sparkles className="w-3.5 h-3.5" />
            </div>

            {/* 4 Surrounding App Tiles */}
            {[
              { tile: heroTiles[0], pos: 'animate-float-slow -top-2 left-2' },
              { tile: heroTiles[1], pos: 'animate-float-reverse top-8 right-0' },
              { tile: heroTiles[2], pos: 'animate-float-reverse bottom-16 right-1' },
              { tile: heroTiles[3], pos: 'animate-float-slow bottom-24 left-0' },
            ].map(({ tile, pos }) => {
              if (!tile) return null;
              const tileLabel = tile.heroTitle?.trim() || (!tile.iconOnly ? tile.name : '');
              return (
                <Link
                  key={tile.id}
                  to={resolveAppDetailHref(tile, customPages)}
                  className={`hidden sm:flex absolute z-20 items-center gap-2.5 px-3 py-2.5 rounded-2xl bg-white border border-neutral-200/80 shadow-md hover:shadow-lg transition-shadow ${pos}`}
                >
                  {tile.iconUrl ? (
                    <img
                      src={optimizeAppIconUrl(tile.iconUrl, 72)}
                      alt={tileLabel ? '' : tile.name || tile.slug}
                      aria-hidden={tileLabel ? true : undefined}
                      width={36}
                      height={36}
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="w-9 h-9 rounded-xl object-cover ring-1 ring-black/[0.05] shadow-[0_6px_14px_-3px_rgba(17,24,39,0.22)] shrink-0"
                    />
                  ) : (
                    <span
                      className="w-9 h-9 rounded-xl text-white inline-flex items-center justify-center ring-1 ring-black/[0.05] shadow-[0_6px_14px_-3px_rgba(17,24,39,0.22)] shrink-0"
                      style={{ backgroundColor: tile.accentColor }}
                    >
                      <DynamicIcon name={tile.iconKey} className="w-4 h-4" />
                    </span>
                  )}
                  {tileLabel && (
                    <span className="text-xs font-semibold text-neutral-900 pr-1">
                      {tileLabel}
                    </span>
                  )}
                </Link>
              );
            })}

            {/* Central Black Phone-Style Card */}
            <div
              className="animate-hero-card relative z-10 w-[268px] sm:w-[282px] rounded-[28px] bg-neutral-950 text-white p-5 shadow-[0_24px_60px_-15px_rgba(17,24,39,0.55)] border border-white/10"
              style={{ animationDelay: '130ms' }}
            >
              <div className="flex items-center justify-between text-xs text-neutral-400 mb-4">
                <span className="font-display font-semibold text-white tracking-tight">
                  {hero.phoneAppName}
                </span>
                <span className="font-mono text-[11px] text-neutral-400">Daily</span>
              </div>

              {/* Main Stats Area */}
              <div className="rounded-2xl bg-white/[0.06] border border-white/10 p-4 mb-4">
                <div className="flex items-baseline justify-between mb-2">
                  <span className="text-xs text-neutral-300">{hero.phoneStatLabel}</span>
                  <span className="font-mono text-2xl font-bold tabular-nums bg-gradient-to-r from-[#a78bfa] to-[#f58a4f] bg-clip-text text-transparent">
                    {hero.phoneStatValue}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#7c3aed] via-[#d946ef] to-[#f58a4f]"
                    style={{ width: `${statBarPercent}%` }}
                  />
                </div>
              </div>

              {/* Activity List */}
              <div className="space-y-2 mb-5">
                {phoneItems.map((item, idx) => {
                  const selected = idx === activePhoneIdx;
                  return (
                    <button
                      key={`${item.title}-${idx}`}
                      type="button"
                      onClick={() => setActivePhoneIdx(idx)}
                      className={`w-full text-left flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-white/12 border-white/25'
                          : 'bg-white/[0.04] border-white/5 hover:bg-white/[0.08]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-5 h-5 rounded-full inline-flex items-center justify-center shrink-0 ${
                            selected
                              ? 'bg-gradient-to-r from-[#7c3aed] to-[#f58a4f] text-white'
                              : 'bg-white/10 text-neutral-300'
                          }`}
                        >
                          <Check className="w-3 h-3" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-white truncate">
                            {item.title}
                          </div>
                          <div className="text-[11px] text-neutral-400 truncate">
                            {item.subtitle}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono text-[11px] text-neutral-300 tabular-nums shrink-0">
                        {item.metric}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Bottom Round Action Button */}
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={cyclePhoneItem}
                  aria-label="Highlight next daily item"
                  className="w-11 h-11 rounded-full bg-gradient-to-r from-[#7c3aed] via-[#c026d3] to-[#f58a4f] text-white inline-flex items-center justify-center shadow-lg hover:scale-105 active:scale-95 transition-transform cursor-pointer"
                >
                  <Plus className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Overlapping White Floating Typing Card */}
            {(() => {
              const cardContent = (
                <>
                  <div className="flex items-center gap-2.5 mb-2 min-w-0">
                    {selectedFloatingApp?.iconUrl ? (
                      <span
                        className="w-7 h-7 rounded-lg inline-flex items-center justify-center ring-1 ring-black/[0.05] shadow-[0_4px_10px_-2px_rgba(17,24,39,0.2)] shrink-0 overflow-hidden p-0.5"
                        style={{
                          backgroundColor: selectedFloatingApp.accentColor
                            ? `${selectedFloatingApp.accentColor}1a`
                            : '#f5f3ff',
                        }}
                      >
                        <img
                          src={optimizeAppIconUrl(selectedFloatingApp.iconUrl, 64)}
                          alt=""
                          aria-hidden="true"
                          width={28}
                          height={28}
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-contain rounded-[6px]"
                        />
                      </span>
                    ) : selectedFloatingApp ? (
                      <span
                        className="w-7 h-7 rounded-lg text-white inline-flex items-center justify-center ring-1 ring-black/[0.05] shadow-[0_4px_10px_-2px_rgba(17,24,39,0.2)] shrink-0"
                        style={{ backgroundColor: selectedFloatingApp.accentColor || '#7c3aed' }}
                      >
                        <DynamicIcon name={selectedFloatingApp.iconKey} className="w-3.5 h-3.5" />
                      </span>
                    ) : (
                      <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#7c3aed] to-[#f58a4f] text-white inline-flex items-center justify-center ring-1 ring-black/[0.05] shadow-[0_4px_10px_-2px_rgba(17,24,39,0.2)] shrink-0">
                        <DynamicIcon name="notebook" className="w-3.5 h-3.5" />
                      </span>
                    )}
                    <span className="font-display text-xs font-bold text-neutral-950 truncate">
                      {floatingCardTitle}
                    </span>
                  </div>
                  <p className="relative text-xs text-neutral-600 leading-relaxed min-h-[34px] break-words">
                    <span className="invisible block" aria-hidden="true">
                      {floatingCardMessage}
                    </span>
                    <span className="absolute inset-0">
                      {typedText}
                      <span
                        aria-hidden="true"
                        className="inline-block w-[1.5px] h-3.5 bg-[#7c3aed] ml-0.5 align-middle animate-pulse"
                      />
                    </span>
                  </p>
                </>
              );

              const cardClassName =
                'animate-hero-card block z-30 mt-4 sm:mt-0 sm:absolute sm:-bottom-5 sm:-left-2 w-[min(256px,100%)] max-w-full rounded-2xl bg-white p-3.5 shadow-[0_18px_40px_-12px_rgba(17,24,39,0.2)] border border-neutral-200/80 hover:-translate-y-0.5 transition-transform duration-200';

              return selectedFloatingApp ? (
                <Link
                  to={resolveAppDetailHref(selectedFloatingApp, customPages)}
                  className={cardClassName}
                  style={{ animationDelay: '220ms' }}
                >
                  {cardContent}
                </Link>
              ) : (
                <div className={cardClassName} style={{ animationDelay: '220ms' }}>
                  {cardContent}
                </div>
              );
            })()}
          </div>
        </div>
        </div>
      </div>
    </section>
  );
}
