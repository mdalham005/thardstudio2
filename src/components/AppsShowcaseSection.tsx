import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { getActiveSessionToken } from '../lib/authContext.tsx';
import { optimizeAppIconUrl } from '../lib/imageUrl.ts';
import { prefetchRoute } from '../lib/routePrefetch.ts';
import { isSafeHref } from '../lib/safeUrl.ts';
import type { AppDownloadLink, AppItem, CustomPage } from '../types/cms.ts';
import { DownloadButtonIcon, DynamicIcon } from './Icons.tsx';
import { Reveal } from './Reveal.tsx';

export function resolveAppDetailHref(app: AppItem, customPages: CustomPage[] = []): string {
  const byPage = customPages.find((p) => p.status === 'published' && p.linkedAppId === app.id);
  if (byPage) return `/${byPage.slug}`;
  if (app.linkedPageSlug?.trim()) {
    const slugMatch = customPages.find(
      (p) => p.status === 'published' && p.slug === app.linkedPageSlug!.trim(),
    );
    if (slugMatch) return `/${slugMatch.slug}`;
  }
  return `/apps/${app.slug}`;
}

export function getAppDownloadLinks(app: AppItem): AppDownloadLink[] {
  if (Array.isArray(app.downloadLinksJson) && app.downloadLinksJson.length > 0) {
    return app.downloadLinksJson.filter((btn) => Boolean(btn?.url?.trim()));
  }
  const fallback: AppDownloadLink[] = [];
  if (app.appStoreUrl?.trim()) {
    fallback.push({
      label: 'App Store',
      url: app.appStoreUrl.trim(),
      iconKey: 'apple',
      iconOnly: false,
    });
  }
  if (app.playStoreUrl?.trim()) {
    fallback.push({
      label: 'Google Play',
      url: app.playStoreUrl.trim(),
      iconKey: 'playstore',
      iconOnly: false,
    });
  }
  return fallback;
}

export const isSafeLinkHref = isSafeHref;

export function AppDownloadButtons({
  app,
  align = 'left',
}: {
  app: AppItem;
  align?: 'left' | 'center';
}) {
  const links = getAppDownloadLinks(app).filter((btn) => isSafeLinkHref(btn.url));
  const accessibleName = app.name?.trim() || app.slug || 'App';
  if (links.length === 0) return null;

  return (
    <div
      className={`flex flex-wrap items-center gap-2.5 ${
        align === 'center' ? 'justify-center' : ''
      }`}
    >
      {links.map((btn, btnIdx) => {
        const iconOnlyBtn = Boolean(btn.iconOnly) || !btn.label?.trim();
        const isPrimary = btnIdx === 0;
        const baseColor = isPrimary
          ? 'bg-neutral-950 text-white hover:bg-neutral-800'
          : 'bg-neutral-100 text-neutral-900 border border-neutral-200 hover:bg-neutral-200/70';

        const handleDownloadClick = () => {
          try {
            const headers: Record<string, string> = { 'Content-Type': 'application/json' };
            const token = getActiveSessionToken();
            if (token) headers['Authorization'] = `Bearer ${token}`;
            fetch('/api/public/download-click', {
              method: 'POST',
              headers,
              keepalive: true,
              body: JSON.stringify({
                appId: app.id,
                appSlug: app.slug,
                appName: accessibleName,
                storeKey: btn.iconKey || 'download',
                storeLabel: btn.label?.trim() || '',
                targetUrl: btn.url,
                sourcePath: typeof window !== 'undefined' ? window.location.pathname : '/',
              }),
            }).catch(() => {});
          } catch {
            // Non-blocking
          }
        };

        const storeLabel = btn.label?.trim() || '';
        const accessibleLinkLabel = storeLabel
          ? `${storeLabel} — ${accessibleName}`
          : `Download ${accessibleName}`;

        return (
          <a
            key={`${btn.iconKey}-${btn.label}-${btnIdx}`}
            href={btn.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleDownloadClick}
            aria-label={accessibleLinkLabel}
            title={storeLabel || undefined}
            className={
              iconOnlyBtn
                ? `w-10 h-10 rounded-xl inline-flex items-center justify-center transition-colors shrink-0 ${baseColor}`
                : `inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${baseColor}`
            }
          >
            <DownloadButtonIcon name={btn.iconKey} className="w-4 h-4" />
            {!iconOnlyBtn && <span>{btn.label}</span>}
          </a>
        );
      })}
    </div>
  );
}

export function AppCard({
  app,
  customPages = [],
  id,
  className = '',
}: {
  app: AppItem;
  customPages?: CustomPage[];
  id?: string;
  className?: string;
}) {
  const navigate = useNavigate();
  const accessibleName = app.name?.trim() || app.slug || 'App';
  const detailHref = resolveAppDetailHref(app, customPages);

  const handleCardClick = (e: React.MouseEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest('a, button')) return;
    navigate(detailHref);
  };

  return (
    <article
      id={id}
      onClick={handleCardClick}
      onMouseEnter={() => prefetchRoute(detailHref)}
      className={`group rounded-[20px] border border-neutral-200/90 bg-white p-4 sm:p-5 hover:-translate-y-1 hover:border-neutral-300 hover:shadow-[0_14px_34px_-16px_rgba(17,24,39,0.16)] transition-transform duration-200 flex flex-col justify-between gap-4 cursor-pointer ${className}`}
    >
      {app.iconOnly ? (
        <Link
          to={detailHref}
          onFocus={() => prefetchRoute(detailHref)}
          aria-label={`View ${accessibleName} details`}
          className="flex-1 flex items-center justify-center py-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7c3aed]/50"
        >
          {app.iconUrl ? (
            <img
              src={optimizeAppIconUrl(app.iconUrl, 160)}
              alt=""
              aria-hidden="true"
              width={80}
              height={80}
              referrerPolicy="no-referrer"
              loading="lazy"
              decoding="async"
              className="w-20 h-20 rounded-2xl object-cover ring-1 ring-black/[0.05] shadow-[0_10px_22px_-6px_rgba(17,24,39,0.24)]"
            />
          ) : (
            <span
              className="w-20 h-20 rounded-2xl text-white inline-flex items-center justify-center ring-1 ring-black/[0.05] shadow-[0_10px_22px_-6px_rgba(17,24,39,0.24)]"
              style={{ backgroundColor: app.accentColor }}
              aria-hidden="true"
            >
              <DynamicIcon name={app.iconKey} className="w-9 h-9" />
            </span>
          )}
        </Link>
      ) : (
        <div className="space-y-4">
          <Link
            to={detailHref}
            className="flex items-center gap-3.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7c3aed]/50"
          >
            {app.iconUrl ? (
              <img
                src={optimizeAppIconUrl(app.iconUrl, 96)}
                alt=""
                aria-hidden="true"
                width={48}
                height={48}
                referrerPolicy="no-referrer"
                loading="lazy"
                decoding="async"
                className="w-12 h-12 rounded-2xl object-cover shrink-0 ring-1 ring-black/[0.05] shadow-[0_6px_16px_-4px_rgba(17,24,39,0.22)]"
              />
            ) : (
              <span
                className="w-12 h-12 rounded-2xl text-white inline-flex items-center justify-center shrink-0 ring-1 ring-black/[0.05] shadow-[0_6px_16px_-4px_rgba(17,24,39,0.22)]"
                style={{ backgroundColor: app.accentColor }}
                aria-hidden="true"
              >
                <DynamicIcon name={app.iconKey} className="w-6 h-6" />
              </span>
            )}
            {(app.category?.trim() || app.name?.trim()) && (
              <div className="min-w-0">
                {app.name?.trim() && (
                  <h3 className="font-display text-xl font-bold tracking-tight text-neutral-950 group-hover:text-[#7c3aed] transition-colors truncate">
                    {app.name}
                  </h3>
                )}
                {app.category?.trim() && (
                  <span className="text-xs font-medium text-neutral-600 block truncate mt-0.5">
                    {app.category}
                  </span>
                )}
              </div>
            )}
          </Link>

          {app.shortDescription?.trim() && (
            <p className="text-sm sm:text-[15px] text-neutral-600 leading-relaxed">
              {app.shortDescription}
            </p>
          )}
        </div>
      )}

      <AppDownloadButtons app={app} align={app.iconOnly ? 'center' : 'left'} />
    </article>
  );
}

export function AppsShowcaseSection({
  apps,
  brandName,
  customPages = [],
}: {
  apps: AppItem[];
  brandName: string;
  customPages?: CustomPage[];
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const activeIndexRef = useRef(0);
  activeIndexRef.current = activeIndex;
  const [isPaused, setIsPaused] = useState(false);
  const [visibleCount, setVisibleCount] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches ? 2 : 1,
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 768px)');
    const update = () => setVisibleCount(mq.matches ? 2 : 1);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  const maxIndex = Math.max(0, apps.length - visibleCount);

  useEffect(() => {
    if (activeIndex > maxIndex) {
      setActiveIndex(maxIndex);
    }
  }, [activeIndex, maxIndex]);

  const scrollToIndex = (index: number) => {
    const container = containerRef.current;
    if (!container) return;
    const clamped = Math.max(0, Math.min(maxIndex, index));
    const targetCard = container.children[clamped] as HTMLElement | undefined;
    if (!targetCard) return;
    container.scrollTo({
      left: targetCard.offsetLeft,
      behavior: 'smooth',
    });
    setActiveIndex(clamped);
  };

  // Auto-scroll horizontally every 5 seconds when not paused and not reduced-motion
  useEffect(() => {
    if (apps.length <= visibleCount || isPaused) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const timer = setInterval(() => {
      const next = activeIndexRef.current >= maxIndex ? 0 : activeIndexRef.current + 1;
      const container = containerRef.current;
      const targetCard = container?.children[next] as HTMLElement | undefined;
      if (container && targetCard) {
        container.scrollTo({
          left: targetCard.offsetLeft,
          behavior: 'smooth',
        });
      }
      setActiveIndex(next);
    }, 5000);

    return () => clearInterval(timer);
  }, [apps.length, visibleCount, maxIndex, isPaused]);

  const handleManualScroll = () => {
    const container = containerRef.current;
    if (!container) return;
    const left = container.scrollLeft;
    let closest = 0;
    let minDiff = Infinity;
    for (let i = 0; i <= maxIndex; i++) {
      const child = container.children[i] as HTMLElement | undefined;
      if (!child) continue;
      const diff = Math.abs(child.offsetLeft - left);
      if (diff < minDiff) {
        minDiff = diff;
        closest = i;
      }
    }
    setActiveIndex(closest);
  };

  const shownEnd = Math.min(apps.length, activeIndex + visibleCount);

  return (
    <section id="apps" className="w-full py-9 sm:py-11 bg-white">
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
        <Reveal>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold tracking-wide text-[#7c3aed] mb-2">
            Built by {brandName}
          </p>
          <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-neutral-950 text-balance">
            Thoughtful apps for everyday moments
          </h2>
          <p className="mt-3 text-base text-neutral-600 leading-relaxed">
            Every app in our suite is crafted to feel fast, calm, and intuitive from the very first tap.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 shrink-0">
          <Link
            to="/apps"
            onMouseEnter={() => prefetchRoute('/apps')}
            onFocus={() => prefetchRoute('/apps')}
            className="group inline-flex items-center gap-1.5 font-display text-sm font-semibold text-[#7c3aed] hover:text-[#f58a4f] transition-colors whitespace-nowrap shrink-0"
          >
            <span>View all apps</span>
            <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform duration-200" />
          </Link>

          {apps.length > visibleCount && (
            <div className="flex items-center gap-2 shrink-0">
              <span className="font-mono text-xs text-neutral-500 tabular-nums mr-1">
                {visibleCount === 1
                  ? `${activeIndex + 1} / ${apps.length}`
                  : `${activeIndex + 1}–${shownEnd} / ${apps.length}`}
              </span>
              <button
                type="button"
                onClick={() => scrollToIndex(activeIndex <= 0 ? maxIndex : activeIndex - 1)}
                aria-label="Scroll apps left"
                className="w-9 h-9 rounded-xl border border-neutral-200 bg-white text-neutral-800 inline-flex items-center justify-center hover:bg-neutral-50 hover:border-neutral-300 transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollToIndex(activeIndex >= maxIndex ? 0 : activeIndex + 1)}
                aria-label="Scroll apps right"
                className="w-9 h-9 rounded-xl border border-neutral-200 bg-white text-neutral-800 inline-flex items-center justify-center hover:bg-neutral-50 hover:border-neutral-300 transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>
        </Reveal>

      {/* Horizontal scrollable grid: 1 card visible on mobile, 2 cards visible on desktop */}
      <Reveal delay={90}>
      <div
        ref={containerRef}
        onScroll={handleManualScroll}
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        onFocusCapture={() => setIsPaused(true)}
        onBlurCapture={() => setIsPaused(false)}
        onTouchStart={() => setIsPaused(true)}
        onTouchEnd={() => setIsPaused(false)}
        tabIndex={0}
        aria-label="Apps showcase"
        className="relative grid grid-flow-col gap-4 auto-cols-[100%] md:auto-cols-[calc((100%-16px)/2)] overflow-x-auto scroll-smooth snap-x snap-mandatory py-2.5 focus:outline-none [scrollbar-width:thin]"
      >
        {apps.map((app) => (
          <AppCard key={app.id} app={app} customPages={customPages} className="snap-start" />
        ))}
        </div>
      </Reveal>
      </div>
    </section>
  );
}
