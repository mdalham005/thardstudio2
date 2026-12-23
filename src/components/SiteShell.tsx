import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, ChevronDown, Mail, Menu, Search, X, Globe, Github, Linkedin, Instagram } from 'lucide-react';
import type { AppItem, CustomPage, NavLinkItem, SiteSettings } from '../types/cms.ts';
import {
  normalizeAboutUs,
  normalizeFooterConfig,
  normalizeHeaderConfig,
  normalizePrivacyPolicy,
} from '../lib/siteDefaults.ts';
import { applySiteFavicon } from '../lib/seoHead.ts';
import { prefetchRoute } from '../lib/routePrefetch.ts';
import { isInternalSafePath, isSafeHref, toSafeHref } from '../lib/safeUrl.ts';
import { resolveAppDetailHref } from './AppsShowcaseSection.tsx';
import { ThardLogoMark } from './Icons.tsx';

const LazySiteSearchModal = lazy(() =>
  import('./SiteSearchModal.tsx').then((m) => ({ default: m.SiteSearchModal })),
);

function SocialIcon({ platform }: { platform: string }) {
  const key = platform.toLowerCase();
  if (key.includes('github')) return <Github className="w-4 h-4" />;
  if (key.includes('linkedin')) return <Linkedin className="w-4 h-4" />;
  if (key.includes('instagram')) return <Instagram className="w-4 h-4" />;
  if (key === 'x' || key.includes('twitter')) {
    return (
      <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
      </svg>
    );
  }
  return <Globe className="w-4 h-4" />;
}

function isDarkHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 3 && clean.length !== 6) return false;
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.5;
}

export function SiteShell({
  siteSettings,
  customPages = [],
  apps = [],
  heroBgHeader = false,
  children,
}: {
  siteSettings: SiteSettings;
  customPages?: CustomPage[];
  apps?: AppItem[];
  heroBgHeader?: boolean;
  children: React.ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setMoreOpen(false);
    setMobileOpen(false);
    setMobileMoreOpen(false);
    setSearchOpen(false);
  }, [location.pathname, location.hash]);

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, []);

  useEffect(() => {
    if (siteSettings.logoUrl) {
      applySiteFavicon(siteSettings.logoUrl);
    }
  }, [siteSettings.logoUrl]);

  useEffect(() => {
    if (!moreOpen && !mobileOpen) return;
    const handlePointer = (e: MouseEvent) => {
      if (moreOpen && moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoreOpen(false);
        setMobileOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [moreOpen, mobileOpen]);

  const headerCfg = normalizeHeaderConfig(siteSettings.headerConfigJson);
  const footerCfg = normalizeFooterConfig(siteSettings.footerConfigJson);
  const privacyCfg = normalizePrivacyPolicy(siteSettings.privacyPolicyJson);
  const aboutCfg = normalizeAboutUs(siteSettings.aboutUsJson);

  const hiddenHashes = new Set<string>();
  if (siteSettings.appsVisible === false) hiddenHashes.add('#apps');
  if (siteSettings.upcomingAppsVisible === false) hiddenHashes.add('#upcoming');
  if (siteSettings.howWeWorkVisible === false) hiddenHashes.add('#how-we-work');
  if (siteSettings.servicesVisible === false) hiddenHashes.add('#services');
  if (siteSettings.pricingVisible === false) hiddenHashes.add('#pricing');
  if (siteSettings.faqVisible === false) hiddenHashes.add('#faq');
  if (siteSettings.blogVisible === false) hiddenHashes.add('#blog');
  if (siteSettings.contactVisible === false) hiddenHashes.add('#contact');

  const isPrivacyHref = (href: string) =>
    href === '/privacy-policy' || href === '/privacy';
  const isAboutHref = (href: string) =>
    href === '/about' || href === '/about-us';

  const isNavItemVisible = (href: string) => {
    if (!isSafeHref(href)) return false;
    if (hiddenHashes.has(href)) return false;
    if (href === '/admin') return false;
    if (privacyCfg.enabled === false && isPrivacyHref(href)) return false;
    if (aboutCfg.enabled === false && isAboutHref(href)) return false;
    return true;
  };

  const baseNavLinks = siteSettings.navLinksJson.filter((link) => isNavItemVisible(link.href));

  const existingHrefs = new Set(baseNavLinks.map((l) => l.href.toLowerCase()));
  const extraPageLinks: NavLinkItem[] = customPages
    .filter((p) => p.status === 'published' && p.showInNav)
    .map((p) => ({ label: p.title, href: `/${p.slug}`, openInNewTab: false }));

  const includePagesInMore = headerCfg.showMoreMenu && headerCfg.moreMenuIncludeCustomPages;
  const visibleNavLinks = includePagesInMore
    ? baseNavLinks
    : [
        ...baseNavLinks,
        ...extraPageLinks.filter((p) => !existingHrefs.has(p.href.toLowerCase())),
      ];

  const moreDropdownItems = headerCfg.showMoreMenu
    ? (() => {
        const seen = new Set<string>();
        const combined = [
          ...(headerCfg.moreMenuLinks || []).filter((l) => isNavItemVisible(l.href)),
          ...(includePagesInMore ? extraPageLinks : []),
        ];
        return combined.filter((item) => {
          const key = item.href.trim().toLowerCase();
          if (!key || seen.has(key)) return false;
          seen.add(key);
          return true;
        });
      })()
    : [];

  const handleNavClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    href: string,
    openInNewTab = false,
  ) => {
    setMobileOpen(false);
    setMoreOpen(false);
    if (openInNewTab) return;
    if (href.startsWith('#')) {
      e.preventDefault();
      if (location.pathname !== '/') {
        navigate(`/${href}`);
      } else if (href.length > 1) {
        try {
          document.querySelector(href)?.scrollIntoView({ behavior: 'smooth' });
        } catch {
          // Ignore invalid selector
        }
      }
    }
  };

  const headerTopMarginClass =
    headerCfg.topMargin === 'sm'
      ? 'mt-3'
      : headerCfg.topMargin === 'md'
        ? 'mt-6'
        : headerCfg.topMargin === 'lg'
          ? 'mt-10'
          : 'mt-0';

  const headerPaddingClass =
    headerCfg.paddingY === 'compact'
      ? 'py-2.5'
      : headerCfg.paddingY === 'spacious'
        ? 'py-4 sm:py-5'
        : 'py-3 sm:py-3.5';

  const customHeaderBg = headerCfg.backgroundColor?.trim() || '';
  const isHeaderDark =
    headerCfg.textColor?.trim() === '#ffffff' ||
    (customHeaderBg ? isDarkHex(customHeaderBg) : false);

  const headerSurfaceClass = customHeaderBg
    ? ''
    : heroBgHeader && headerCfg.transparentOnHero
      ? 'bg-[#fff0ea]'
      : 'bg-white';

  const headerBorderClass = headerCfg.borderBottom
    ? isHeaderDark
      ? 'border-b border-white/10'
      : heroBgHeader && headerCfg.transparentOnHero && !customHeaderBg
        ? 'border-b border-black/[0.05]'
        : 'border-b border-neutral-100'
    : '';

  const headerStickyClass = headerCfg.sticky ? 'sticky top-0 z-40' : '';

  const headerTextStyle: React.CSSProperties = {
    ...(customHeaderBg ? { backgroundColor: customHeaderBg } : {}),
    ...(headerCfg.textColor?.trim() ? { color: headerCfg.textColor.trim() } : {}),
  };

  const isHrefActive = (href: string) => {
    if (!href.startsWith('/') || href.startsWith('//')) return false;
    const cleanHref = href.split('#')[0] || '/';
    if (cleanHref === '/') return location.pathname === '/';
    return location.pathname === cleanHref || location.pathname.startsWith(`${cleanHref}/`);
  };

  const navLinkClass = `whitespace-nowrap shrink-0 hover:underline underline-offset-4 transition-colors ${
    isHeaderDark ? 'text-white/85 hover:text-white' : 'text-neutral-700 hover:text-neutral-950'
  }`;

  const activeNavLinkClass = isHeaderDark
    ? 'text-white underline underline-offset-4 decoration-2 font-semibold'
    : 'text-neutral-950 underline underline-offset-4 decoration-2 decoration-[#7c3aed] font-semibold';

  const renderDesktopNavItems = () => (
    <>
      {visibleNavLinks.map((item, idx) => {
        const openNewTab = Boolean(item.openInNewTab);
        const safeItemHref = toSafeHref(item.href, '#');
        const isInternal = isInternalSafePath(safeItemHref);
        const resolvedHref = openNewTab && safeItemHref.startsWith('#') ? `/${safeItemHref}` : safeItemHref;
        return isInternal ? (
          <Link
            key={`${item.label}-${item.href}-${idx}`}
            to={item.href}
            target={openNewTab ? '_blank' : undefined}
            rel={openNewTab ? 'noopener noreferrer' : undefined}
            onMouseEnter={() => prefetchRoute(item.href)}
            onFocus={() => prefetchRoute(item.href)}
            aria-current={!openNewTab && isHrefActive(item.href) ? 'page' : undefined}
            className={`${navLinkClass} ${isHrefActive(item.href) ? activeNavLinkClass : ''}`}
          >
            {item.label}
          </Link>
        ) : (
          <a
            key={`${item.label}-${item.href}-${idx}`}
            href={resolvedHref}
            target={openNewTab ? '_blank' : undefined}
            rel={openNewTab ? 'noopener noreferrer' : undefined}
            onClick={(e) => handleNavClick(e, item.href, openNewTab)}
            className={navLinkClass}
          >
            {item.label}
          </a>
        );
      })}

      {headerCfg.showMoreMenu && moreDropdownItems.length > 0 && (
        <div ref={moreMenuRef} className="relative">
          <button
            type="button"
            onClick={() => setMoreOpen((v) => !v)}
            aria-expanded={moreOpen}
            aria-haspopup="menu"
            className={`inline-flex items-center gap-1 cursor-pointer ${navLinkClass}`}
          >
            <span>{headerCfg.moreMenuLabel || 'More'}</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform duration-150 ${
                moreOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {moreOpen && (
            <div
              role="menu"
              aria-label={headerCfg.moreMenuLabel || 'More'}
              className={`animate-dropdown-pop absolute top-full mt-2.5 ${
                headerCfg.alignment === 'left' ? 'left-0' : 'right-0'
              } min-w-[220px] rounded-2xl p-1.5 z-50 border shadow-[0_18px_40px_-14px_rgba(17,24,39,0.22)] ${
                isHeaderDark
                  ? 'bg-neutral-950 text-white border-white/15'
                  : 'bg-white text-neutral-900 border-neutral-200/90'
              }`}
            >
              {moreDropdownItems.map((item, idx) => {
                const itemClass = `group flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                  isHeaderDark
                    ? 'text-white/85 hover:text-white hover:bg-white/10'
                    : 'text-neutral-700 hover:text-neutral-950 hover:bg-[#fff0ea]/80'
                }`;

                const openNewTab = Boolean(item.openInNewTab);
                const safeItemHref = toSafeHref(item.href, '#');
                if (isInternalSafePath(safeItemHref)) {
                  return (
                    <Link
                      key={`${item.label}-${item.href}-${idx}`}
                      role="menuitem"
                      to={safeItemHref}
                      target={openNewTab ? '_blank' : undefined}
                      rel={openNewTab ? 'noopener noreferrer' : undefined}
                      onMouseEnter={() => prefetchRoute(safeItemHref)}
                      onFocus={() => prefetchRoute(safeItemHref)}
                      onClick={() => setMoreOpen(false)}
                      className={itemClass}
                    >
                      <span>{item.label}</span>
                      <ArrowRight className="w-3.5 h-3.5 opacity-45 group-hover:opacity-90 group-hover:translate-x-0.5 transition-[transform,opacity] duration-150 shrink-0" />
                    </Link>
                  );
                }

                const resolvedHref = openNewTab && safeItemHref.startsWith('#') ? `/${safeItemHref}` : safeItemHref;
                return (
                  <a
                    key={`${item.label}-${item.href}-${idx}`}
                    role="menuitem"
                    href={resolvedHref}
                    target={openNewTab ? '_blank' : undefined}
                    rel={openNewTab ? 'noopener noreferrer' : undefined}
                    onClick={(e) => handleNavClick(e, item.href, openNewTab)}
                    className={itemClass}
                  >
                    <span>{item.label}</span>
                    <ArrowRight className="w-3.5 h-3.5 opacity-45 group-hover:opacity-90 group-hover:translate-x-0.5 transition-[transform,opacity] duration-150 shrink-0" />
                  </a>
                );
              })}
            </div>
          )}
        </div>
      )}
    </>
  );

  const renderBrand = (showLogo: boolean, showName: boolean, darkText: boolean) => {
    if (!showLogo && !showName) return null;
    return (
      <Link
        to="/"
        className="flex items-center gap-2.5 sm:gap-3 whitespace-nowrap min-w-0 shrink group"
        aria-label={`${siteSettings.brandName} home`}
      >
        {showLogo && (
          <ThardLogoMark
            logoUrl={siteSettings.logoUrl}
            brandName={siteSettings.brandName}
            tone={darkText ? 'light' : 'dark'}
          />
        )}
        {showName && (
          <span
            className={`font-display text-base sm:text-lg font-bold tracking-tight truncate ${
              darkText ? 'text-white' : 'text-neutral-950'
            }`}
          >
            {siteSettings.brandName}
          </span>
        )}
      </Link>
    );
  };

  const renderHeaderActions = () => (
    <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
      {headerCfg.showCtaButton && headerCfg.ctaLabel?.trim() && (() => {
        const ctaHref = toSafeHref(headerCfg.ctaHref, '#contact');
        const isInternalCta = isInternalSafePath(ctaHref);
        const isExternalCta = /^https?:\/\//i.test(ctaHref);
        const ctaClass = `hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-display font-semibold transition-opacity whitespace-nowrap shrink-0 ${
          isHeaderDark
            ? 'bg-white text-neutral-950 hover:bg-neutral-100'
            : 'bg-neutral-950 text-white hover:bg-neutral-800'
        }`;
        if (isInternalCta) {
          return (
            <Link to={ctaHref} className={ctaClass}>
              <span>{headerCfg.ctaLabel}</span>
            </Link>
          );
        }
        return (
          <a
            href={ctaHref}
            target={isExternalCta ? '_blank' : undefined}
            rel={isExternalCta ? 'noopener noreferrer' : undefined}
            onClick={(e) => {
              if (!isExternalCta) handleNavClick(e, ctaHref);
            }}
            className={ctaClass}
          >
            <span>{headerCfg.ctaLabel}</span>
          </a>
        );
      })()}

      <button
        type="button"
        onClick={() => setSearchOpen(true)}
        aria-label="Search site"
        title="Search site (Ctrl+K)"
        className={`w-10 h-10 rounded-full inline-flex items-center justify-center transition-colors shadow-xs cursor-pointer ${
          isHeaderDark
            ? 'bg-white/10 border border-white/15 text-white hover:bg-white/20'
            : 'bg-white border border-neutral-200/90 text-neutral-800 hover:border-neutral-300 hover:bg-neutral-50'
        }`}
      >
        <Search className="w-4 h-4" />
      </button>

      {headerCfg.showContactButton && siteSettings.contactVisible !== false && (
        <a
          href="#contact"
          onClick={(e) => handleNavClick(e, '#contact')}
          aria-label="Contact us"
          title="Contact us"
          className={`w-10 h-10 rounded-full inline-flex items-center justify-center transition-colors shadow-xs ${
            isHeaderDark
              ? 'bg-white/10 border border-white/15 text-white hover:bg-white/20'
              : 'bg-white border border-neutral-200/90 text-neutral-800 hover:border-neutral-300 hover:bg-neutral-50'
          }`}
        >
          <Mail className="w-4 h-4" />
        </a>
      )}

      <button
        type="button"
        onClick={() => setMobileOpen((v) => !v)}
        aria-expanded={mobileOpen}
        aria-label="Toggle navigation menu"
        className={`md:hidden w-10 h-10 rounded-full inline-flex items-center justify-center ${
          isHeaderDark
            ? 'bg-white/10 border border-white/15 text-white'
            : 'bg-white border border-neutral-200 text-neutral-800'
        }`}
      >
        {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
      </button>
    </div>
  );

  // Footer dynamic styles
  const isFooterDark =
    footerCfg.theme === 'dark' ||
    (footerCfg.theme === 'custom' &&
      (footerCfg.textColor?.trim() === '#ffffff' ||
        (footerCfg.backgroundColor?.trim() ? isDarkHex(footerCfg.backgroundColor) : false)));

  const footerSurfaceClass =
    footerCfg.theme === 'dark'
      ? 'bg-neutral-950 text-white border-t border-neutral-800'
      : footerCfg.theme === 'warm'
        ? 'bg-[#fff9f6] text-neutral-950 border-t border-[#f58a4f]/15'
        : footerCfg.theme === 'custom'
          ? 'border-t border-neutral-200/40'
          : 'bg-[#f2f4f8] text-neutral-950 border-t border-slate-200';

  const footerPaddingClass =
    footerCfg.paddingY === 'compact'
      ? 'py-6 sm:py-8'
      : footerCfg.paddingY === 'spacious'
        ? 'py-12 sm:py-14'
        : 'py-8 sm:py-10';

  const footerColsClass =
    footerCfg.columnsCount === 2
      ? 'grid-cols-1 min-[360px]:grid-cols-2'
      : footerCfg.columnsCount === 4
        ? 'grid-cols-1 min-[360px]:grid-cols-2 sm:grid-cols-4'
        : 'grid-cols-1 min-[360px]:grid-cols-2 sm:grid-cols-3';

  const footerStyle: React.CSSProperties = {
    ...(footerCfg.theme === 'custom' && footerCfg.backgroundColor?.trim()
      ? { backgroundColor: footerCfg.backgroundColor.trim() }
      : {}),
    ...(footerCfg.theme === 'custom' && footerCfg.textColor?.trim()
      ? { color: footerCfg.textColor.trim() }
      : {}),
  };

  const footerMutedClass = isFooterDark ? 'text-neutral-400' : 'text-neutral-600';
  const footerHeadingClass = isFooterDark ? 'text-white' : 'text-neutral-950';
  const footerLinkHoverClass = isFooterDark ? 'hover:text-white' : 'hover:text-neutral-950';

  return (
    <div className="min-h-dvh w-full bg-white flex flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[90] focus:px-4 focus:py-2 focus:rounded-xl focus:bg-neutral-950 focus:text-white focus:text-xs focus:font-semibold focus:shadow-lg"
      >
        Skip to main content
      </a>
      {/* Full-width Header with configurable top margin before header */}
      <header
        style={headerTextStyle}
        className={`w-full ${headerTopMarginClass} ${headerStickyClass} ${headerSurfaceClass} ${headerBorderClass} ${headerPaddingClass}`}
      >
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-2 sm:gap-6">
            {headerCfg.alignment === 'left' ? (
              <div className="flex items-center gap-8 lg:gap-10 min-w-0">
                {renderBrand(headerCfg.showLogo, headerCfg.showBrandName, isHeaderDark)}
                <nav
                  aria-label="Main navigation"
                  className="hidden md:flex items-center gap-6 lg:gap-7 text-sm font-medium"
                >
                  {renderDesktopNavItems()}
                </nav>
              </div>
            ) : (
              <>
                {renderBrand(headerCfg.showLogo, headerCfg.showBrandName, isHeaderDark)}
                <nav
                  aria-label="Main navigation"
                  className={`hidden md:flex items-center gap-6 lg:gap-7 text-sm font-medium ${
                    headerCfg.alignment === 'center' ? 'flex-1 justify-center' : ''
                  }`}
                >
                  {renderDesktopNavItems()}
                </nav>
              </>
            )}

            {renderHeaderActions()}
          </div>

          {/* Mobile Drawer */}
          {mobileOpen && (
            <nav
              aria-label="Mobile navigation"
              className={`animate-drawer-slide md:hidden mt-4 pt-3 border-t flex flex-col gap-1 pb-2 ${
                isHeaderDark ? 'border-white/15' : 'border-neutral-200/70'
              }`}
            >
              {visibleNavLinks.map((item, idx) => {
                const openNewTab = Boolean(item.openInNewTab);
                const safeItemHref = toSafeHref(item.href, '#');
                const isInternal = isInternalSafePath(safeItemHref);
                const resolvedHref = openNewTab && safeItemHref.startsWith('#') ? `/${safeItemHref}` : safeItemHref;
                return isInternal ? (
                  <Link
                    key={`${item.label}-${item.href}-${idx}`}
                    to={safeItemHref}
                    target={openNewTab ? '_blank' : undefined}
                    rel={openNewTab ? 'noopener noreferrer' : undefined}
                    aria-current={!openNewTab && isHrefActive(item.href) ? 'page' : undefined}
                    onClick={() => setMobileOpen(false)}
                    className={`min-h-[40px] flex items-center text-sm py-2 ${
                      isHrefActive(item.href) ? 'font-bold text-[#7c3aed]' : 'font-medium'
                    } ${
                      isHeaderDark
                        ? isHrefActive(item.href)
                          ? 'text-white'
                          : 'text-white/85'
                        : isHrefActive(item.href)
                          ? 'text-[#7c3aed]'
                          : 'text-neutral-800'
                    }`}
                  >
                    {item.label}
                  </Link>
                ) : (
                  <a
                    key={`${item.label}-${item.href}-${idx}`}
                    href={resolvedHref}
                    target={openNewTab ? '_blank' : undefined}
                    rel={openNewTab ? 'noopener noreferrer' : undefined}
                    onClick={(e) => handleNavClick(e, item.href, openNewTab)}
                    className={`min-h-[40px] flex items-center text-sm font-medium py-2 ${
                      isHeaderDark ? 'text-white' : 'text-neutral-800'
                    }`}
                  >
                    {item.label}
                  </a>
                );
              })}

              {headerCfg.showMoreMenu && moreDropdownItems.length > 0 && (
                <div
                  className={`pt-2 border-t ${
                    isHeaderDark ? 'border-white/15' : 'border-neutral-200/70'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setMobileMoreOpen((v) => !v)}
                    aria-expanded={mobileMoreOpen}
                    className={`w-full min-h-[40px] flex items-center justify-between py-2 text-sm font-semibold cursor-pointer ${
                      isHeaderDark ? 'text-white' : 'text-neutral-900'
                    }`}
                  >
                    <span>{headerCfg.moreMenuLabel || 'More'}</span>
                    <ChevronDown
                      className={`w-4 h-4 transition-transform ${
                        mobileMoreOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {mobileMoreOpen && (
                    <div className="animate-dropdown-pop mt-1 pl-3 flex flex-col gap-1 border-l border-neutral-200/80">
                      {moreDropdownItems.map((item, idx) => {
                        const cls = `min-h-[40px] flex items-center text-sm font-medium py-1.5 ${
                          isHeaderDark ? 'text-white/85' : 'text-neutral-700'
                        }`;
                        const openNewTab = Boolean(item.openInNewTab);
                        const safeItemHref = toSafeHref(item.href, '#');
                        if (isInternalSafePath(safeItemHref)) {
                          return (
                            <Link
                              key={`${item.label}-${item.href}-${idx}`}
                              to={safeItemHref}
                              target={openNewTab ? '_blank' : undefined}
                              rel={openNewTab ? 'noopener noreferrer' : undefined}
                              onClick={() => setMobileOpen(false)}
                              className={cls}
                            >
                              {item.label}
                            </Link>
                          );
                        }
                        const resolvedHref = openNewTab && safeItemHref.startsWith('#') ? `/${safeItemHref}` : safeItemHref;
                        return (
                          <a
                            key={`${item.label}-${item.href}-${idx}`}
                            href={resolvedHref}
                            target={openNewTab ? '_blank' : undefined}
                            rel={openNewTab ? 'noopener noreferrer' : undefined}
                            onClick={(e) => handleNavClick(e, item.href, openNewTab)}
                            className={cls}
                          >
                            {item.label}
                          </a>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {headerCfg.showCtaButton && headerCfg.ctaLabel?.trim() && (() => {
                const ctaHref = toSafeHref(headerCfg.ctaHref, '#contact');
                const isInternalCta = isInternalSafePath(ctaHref);
                const isExternalCta = /^https?:\/\//i.test(ctaHref);
                const mobileCtaClass =
                  'mt-1 inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-[#7c3aed] text-white text-xs font-semibold';
                if (isInternalCta) {
                  return (
                    <Link
                      to={ctaHref}
                      onClick={() => setMobileOpen(false)}
                      className={mobileCtaClass}
                    >
                      {headerCfg.ctaLabel}
                    </Link>
                  );
                }
                return (
                  <a
                    href={ctaHref}
                    target={isExternalCta ? '_blank' : undefined}
                    rel={isExternalCta ? 'noopener noreferrer' : undefined}
                    onClick={(e) => {
                      if (!isExternalCta) handleNavClick(e, ctaHref);
                      else setMobileOpen(false);
                    }}
                    className={mobileCtaClass}
                  >
                    {headerCfg.ctaLabel}
                  </a>
                );
              })()}
            </nav>
          )}
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="flex-1 w-full focus:outline-none">
        {children}
      </main>

      {/* Full-width Footer */}
      <footer
        style={footerStyle}
        className={`w-full ${footerSurfaceClass} ${footerPaddingClass} pb-[max(2rem,env(safe-area-inset-bottom))]`}
      >
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
            {footerCfg.showBrandColumn && (
              <div className="md:col-span-5 space-y-4">
                {(footerCfg.showLogo || footerCfg.showBrandName) && (
                  <Link to="/" className="inline-flex items-center gap-3">
                    {footerCfg.showLogo && (
                      <ThardLogoMark
                        logoUrl={siteSettings.logoUrl}
                        brandName={siteSettings.brandName}
                        size="sm"
                        tone={isFooterDark ? 'light' : 'dark'}
                      />
                    )}
                    {footerCfg.showBrandName && (
                      <span
                        className={`font-display text-lg font-bold tracking-tight ${footerHeadingClass}`}
                      >
                        {siteSettings.brandName}
                      </span>
                    )}
                  </Link>
                )}

                {footerCfg.showDescription && (
                  <p className={`text-sm leading-relaxed max-w-sm ${footerMutedClass}`}>
                    {siteSettings.description}
                  </p>
                )}

                {footerCfg.showSocialLinks && siteSettings.socialLinksJson.length > 0 && (
                  <div className="flex items-center gap-2.5 pt-1">
                    {siteSettings.socialLinksJson
                      .filter((s) => isSafeHref(s.url))
                      .map((s, sIdx) => (
                      <a
                        key={`${s.platform}-${sIdx}`}
                        href={toSafeHref(s.url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={s.platform}
                        className={`w-9 h-9 rounded-full inline-flex items-center justify-center hover:-translate-y-0.5 transition-[transform,color,border-color] duration-200 ${
                          isFooterDark
                            ? 'bg-white/10 border border-white/15 text-neutral-200 hover:text-white hover:border-white/40'
                            : 'bg-white border border-neutral-200 text-neutral-700 hover:text-[#7c3aed] hover:border-[#7c3aed]/40'
                        }`}
                      >
                        <SocialIcon platform={s.platform} />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div
              className={`${
                footerCfg.showBrandColumn ? 'md:col-span-7' : 'md:col-span-12'
              } grid ${footerColsClass} gap-8`}
            >
              {siteSettings.footerLinksJson.map((group, groupIdx) => {
                const normalizedTitle = group.title.trim().toLowerCase();
                const isAppsGroup = normalizedTitle === 'products' || normalizedTitle === 'apps';
                const headingTitle = isAppsGroup ? 'Apps' : group.title;
                const filteredStaticLinks = group.links.filter((link) => {
                  if (!isSafeHref(link.href)) return false;
                  if (link.href === '/admin') return false;
                  if (hiddenHashes.has(link.href)) return false;
                  if (privacyCfg.enabled === false && isPrivacyHref(link.href)) return false;
                  if (aboutCfg.enabled === false && isAboutHref(link.href)) return false;
                  return true;
                });
                const sourceLinks =
                  isAppsGroup && apps.length > 0
                    ? apps.map((app) => ({
                        label: app.name?.trim() || app.slug,
                        href: resolveAppDetailHref(app, customPages),
                      }))
                    : filteredStaticLinks;
                const displayedLinks = isAppsGroup ? sourceLinks.slice(0, 4) : sourceLinks;
                const hasMoreApps = isAppsGroup && sourceLinks.length > 4;

                return (
                  <div key={`${group.title}-${groupIdx}`}>
                    <h3 className={`font-display text-sm font-semibold mb-3.5 ${footerHeadingClass}`}>
                      {headingTitle}
                    </h3>
                    <ul className={`space-y-2.5 text-sm ${footerMutedClass}`}>
                      {displayedLinks.map((link, linkIdx) => {
                        const safeFooterHref = toSafeHref(link.href, '#');
                        const isInternal = isInternalSafePath(safeFooterHref);
                        const isExternal = /^https?:\/\//i.test(safeFooterHref);
                        return (
                          <li key={`${link.label}-${link.href}-${linkIdx}`}>
                            {isInternal ? (
                              <Link
                                to={safeFooterHref}
                                onMouseEnter={() => prefetchRoute(safeFooterHref)}
                                onFocus={() => prefetchRoute(safeFooterHref)}
                                className={`${footerLinkHoverClass} transition-colors`}
                              >
                                {link.label}
                              </Link>
                            ) : (
                              <a
                                href={safeFooterHref}
                                target={isExternal ? '_blank' : undefined}
                                rel={isExternal ? 'noopener noreferrer' : undefined}
                                onClick={(e) => {
                                  if (!isExternal) handleNavClick(e, safeFooterHref);
                                }}
                                className={`${footerLinkHoverClass} transition-colors`}
                              >
                                {link.label}
                              </a>
                            )}
                          </li>
                        );
                      })}
                      {hasMoreApps && (
                        <li className="pt-0.5">
                          <Link
                            to="/apps"
                            className={`inline-flex items-center gap-1 text-sm font-semibold transition-colors ${
                              isFooterDark
                                ? 'text-[#a78bfa] hover:text-[#f58a4f]'
                                : 'text-[#7c3aed] hover:text-[#f58a4f]'
                            }`}
                          >
                            <span>More apps</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </Link>
                        </li>
                      )}
                    </ul>
                  </div>
                );
              })}
            </div>
          </div>

          <div
            className={`mt-7 pt-5 border-t flex flex-col sm:flex-row items-center justify-between gap-3 text-xs ${
              isFooterDark ? 'border-white/10 text-neutral-400' : 'border-neutral-200/80 text-neutral-500'
            }`}
          >
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              {footerCfg.showCopyright && (
                <span>
                  {footerCfg.copyrightText?.trim() ||
                    `© ${new Date().getFullYear()} ${siteSettings.brandName}. All rights reserved.`}
                </span>
              )}
              {footerCfg.showPrivacyLink !== false && privacyCfg.enabled !== false && (
                <Link
                  to="/privacy-policy"
                  className={`underline underline-offset-4 transition-colors ${footerLinkHoverClass}`}
                >
                  {footerCfg.privacyLinkLabel?.trim() || 'Privacy Policy'}
                </Link>
              )}
              {footerCfg.bottomNote?.trim() && <span>{footerCfg.bottomNote.trim()}</span>}
            </div>

            {footerCfg.showTagline && <span>{siteSettings.tagline}</span>}
          </div>
        </div>
      </footer>

      {searchOpen && (
        <Suspense fallback={null}>
          <LazySiteSearchModal
            open={searchOpen}
            onClose={() => setSearchOpen(false)}
            brandName={siteSettings.brandName}
            appsVisible={siteSettings.appsVisible !== false}
            blogVisible={siteSettings.blogVisible !== false}
            aboutVisible={aboutCfg.enabled !== false}
          />
        </Suspense>
      )}
    </div>
  );
}
