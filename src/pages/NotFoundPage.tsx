import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Compass, Newspaper, Smartphone } from 'lucide-react';
import { SiteShell } from '../components/SiteShell.tsx';
import { getPublicSiteData, peekPublicSiteData } from '../lib/publicSiteCache.ts';
import { applySeoHead } from '../lib/seoHead.ts';
import {
  DEFAULT_FOOTER_CONFIG,
  DEFAULT_HEADER_CONFIG,
  DEFAULT_PRIVACY_POLICY,
} from '../lib/siteDefaults.ts';
import type { AppItem, CustomPage, SiteSettings } from '../types/cms.ts';

const FALLBACK_SITE_SETTINGS: SiteSettings = {
  id: 1,
  brandName: 'Thard Studio',
  tagline: 'Discover, explore & enjoy daily!',
  description:
    'Thard Studio creates innovative, user-friendly apps that make everyday life smarter, easier, and enjoyable.',
  logoUrl: null,
  seoTitle: 'Thard Studio',
  seoDescription: 'Thard Studio creates innovative, user-friendly apps.',
  navLinksJson: [
    { label: 'Our apps', href: '/apps' },
    { label: 'Blog', href: '/blog' },
  ],
  footerLinksJson: [],
  socialLinksJson: [],
  heroVisible: true,
  offerBarVisible: true,
  logoStripVisible: true,
  appsVisible: true,
  upcomingAppsVisible: true,
  waitlistVisible: true,
  appsWaitlistVisible: true,
  howWeWorkVisible: true,
  servicesVisible: true,
  pricingVisible: true,
  faqVisible: true,
  blogVisible: true,
  contactVisible: true,
  headerConfigJson: DEFAULT_HEADER_CONFIG,
  footerConfigJson: DEFAULT_FOOTER_CONFIG,
  privacyPolicyJson: DEFAULT_PRIVACY_POLICY,
};

export function NotFoundContent({
  brandName = 'Thard Studio',
  title = 'Looks like this screen',
  accentTitle = 'went off the map',
  description = 'The page you tried to open may have moved, been renamed, or no longer exists. Pick a destination below to jump back in.',
  backTo = '/',
  backLabel = 'Back to home',
  appsVisible = true,
  blogVisible = true,
}: {
  brandName?: string;
  title?: string;
  accentTitle?: string;
  description?: string;
  backTo?: string;
  backLabel?: string;
  appsVisible?: boolean;
  blogVisible?: boolean;
}) {
  const location = useLocation();
  const requestedPath = `${location.pathname}${location.search}` || '/';

  const quickRoutes = [
    {
      to: '/',
      title: 'Studio Home',
      subtitle: 'Overview, featured releases & studio story',
      icon: Compass,
    },
    ...(appsVisible
      ? [
          {
            to: '/apps',
            title: 'Explore Apps',
            subtitle: 'Download our iOS and Android utilities',
            icon: Smartphone,
          },
        ]
      : []),
    ...(blogVisible
      ? [
          {
            to: '/blog',
            title: 'Studio Journal',
            subtitle: 'Product craft notes and release updates',
            icon: Newspaper,
          },
        ]
      : []),
  ];

  return (
    <>
      <section className="w-full bg-[#fff0ea] pt-8 pb-10 sm:pt-12 sm:pb-14 border-b border-black/[0.05] relative overflow-hidden">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            <div className="lg:col-span-7 space-y-4 sm:space-y-5 min-w-0">
              <div
                className="animate-hero-up flex items-center gap-2 text-xs font-mono font-semibold text-[#7c3aed] tabular-nums"
                style={{ animationDelay: '30ms' }}
              >
                <span>Error 404</span>
                <span aria-hidden="true" className="text-neutral-400">
                  ·
                </span>
                <span className="text-neutral-600 font-sans font-medium">Page not found</span>
              </div>

              <h1
                className="animate-hero-up font-display text-[clamp(2rem,4.4vw,3.65rem)] font-extrabold leading-[1.06] tracking-[-0.03em] text-neutral-950 text-balance break-words"
                style={{ animationDelay: '80ms' }}
              >
                <span className="block">{title}</span>
                <span className="block bg-gradient-to-r from-[#7c3aed] via-[#d946ef] to-[#f58a4f] bg-clip-text text-transparent">
                  {accentTitle}
                </span>
              </h1>

              <p
                className="animate-hero-up text-base sm:text-[17px] text-neutral-700 leading-relaxed max-w-xl"
                style={{ animationDelay: '140ms' }}
              >
                {description}
              </p>

              <div
                className="animate-hero-up flex flex-wrap items-center gap-3.5 pt-1"
                style={{ animationDelay: '200ms' }}
              >
                <Link
                  to={backTo}
                  className="group inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl font-display text-sm font-semibold text-white bg-gradient-to-r from-[#7c3aed] via-[#c026d3] to-[#f58a4f] shadow-[0_12px_28px_-8px_rgba(124,58,237,0.45)] hover:opacity-95 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.99] transition-[transform,opacity] duration-200 whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform duration-200" />
                  <span>{backLabel}</span>
                </Link>

                {appsVisible && (
                  <Link
                    to="/apps"
                    className="group inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl font-display text-sm font-semibold text-neutral-900 bg-white/85 border border-neutral-300 hover:bg-white hover:border-neutral-400 hover:-translate-y-0.5 active:translate-y-0 transition-[transform,background-color,border-color] duration-200 whitespace-nowrap shrink-0"
                  >
                    <span>Explore our apps</span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform duration-200" />
                  </Link>
                )}
              </div>
            </div>

            <div className="lg:col-span-5 flex justify-center lg:justify-end">
              <div
                className="animate-hero-card w-full max-w-[320px] rounded-[28px] bg-neutral-950 text-white p-5 shadow-[0_24px_60px_-15px_rgba(17,24,39,0.55)] border border-white/10"
                style={{ animationDelay: '130ms' }}
              >
                <div className="flex items-center justify-between text-xs text-neutral-400 mb-4">
                  <span className="font-display font-semibold text-white tracking-tight truncate">
                    {brandName}
                  </span>
                  <span className="font-mono text-[11px] text-neutral-400 tabular-nums shrink-0">
                    HTTP 404
                  </span>
                </div>

                <div className="rounded-2xl bg-white/[0.06] border border-white/10 p-4 mb-4">
                  <div className="flex items-baseline justify-between gap-3 mb-2">
                    <span className="text-xs text-neutral-300">Requested route</span>
                    <span className="font-mono text-2xl font-bold tabular-nums bg-gradient-to-r from-[#a78bfa] to-[#f58a4f] bg-clip-text text-transparent">
                      404
                    </span>
                  </div>
                  <div
                    title={requestedPath}
                    className="font-mono text-xs text-neutral-300 truncate bg-black/30 rounded-xl px-3 py-2 border border-white/10"
                  >
                    {requestedPath}
                  </div>
                </div>

                <div className="space-y-2">
                  {quickRoutes.map((route) => {
                    const Icon = route.icon;
                    return (
                      <Link
                        key={route.to}
                        to={route.to}
                        className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 hover:bg-white/12 hover:border-white/25 transition-colors group"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#7c3aed]/80 to-[#f58a4f]/80 text-white inline-flex items-center justify-center shrink-0">
                            <Icon className="w-4 h-4" />
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-white truncate">
                              {route.title}
                            </div>
                            <div className="text-[11px] text-neutral-400 truncate">
                              {route.subtitle}
                            </div>
                          </div>
                        </div>
                        <ArrowRight className="w-3.5 h-3.5 text-neutral-400 group-hover:text-white transition-colors shrink-0" />
                      </Link>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="w-full py-8 sm:py-10 bg-white">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="mb-5">
            <p className="text-xs font-semibold tracking-wide text-[#7c3aed] mb-1">
              Quick navigation
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-neutral-950">
              Where would you like to go?
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {quickRoutes.map((route) => {
              const Icon = route.icon;
              return (
                <Link
                  key={route.to}
                  to={route.to}
                  className="group rounded-[20px] border border-neutral-200/90 bg-white p-5 hover:-translate-y-1 hover:border-neutral-300 hover:shadow-[0_14px_34px_-16px_rgba(17,24,39,0.14)] transition-[transform,border-color] duration-200 flex items-start gap-4"
                >
                  <span className="w-10 h-10 rounded-xl bg-[#fff0ea] text-[#7c3aed] inline-flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-display text-base font-bold text-neutral-950 group-hover:text-[#7c3aed] transition-colors">
                      {route.title}
                    </h3>
                    <p className="text-sm text-neutral-600 mt-1 leading-relaxed">
                      {route.subtitle}
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-neutral-400 group-hover:text-[#7c3aed] group-hover:translate-x-0.5 transition-[transform,color] duration-200 shrink-0 mt-1" />
                </Link>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
}

export function NotFoundPage() {
  const [initialData] = useState(() => peekPublicSiteData());
  const [siteSettings, setSiteSettings] = useState<SiteSettings | null>(() => initialData?.siteSettings ?? null);
  const [customPages, setCustomPages] = useState<CustomPage[]>(() => initialData?.customPages || []);
  const [apps, setApps] = useState<AppItem[]>(() => initialData?.apps || []);

  useEffect(() => {
    let active = true;
    const applyBrand = (d: NonNullable<typeof initialData>) => {
      setSiteSettings(d.siteSettings);
      setCustomPages(d.customPages || []);
      setApps(d.apps || []);
      applySeoHead({
        title: `404 — Page Not Found | ${d.siteSettings.brandName}`,
        description: 'The requested page could not be found.',
        noIndex: true,
        siteName: d.siteSettings.brandName,
      });
    };

    if (initialData) {
      applyBrand(initialData);
    } else {
      getPublicSiteData()
        .then((d) => {
          if (!active || !d?.siteSettings) return;
          applyBrand(d);
        })
        .catch(() => {
          if (active) {
            setSiteSettings(FALLBACK_SITE_SETTINGS);
            applySeoHead({
              title: '404 — Page Not Found | Thard Studio',
              description: 'The requested page could not be found.',
              noIndex: true,
              siteName: 'Thard Studio',
            });
          }
        });
    }

    return () => {
      active = false;
    };
  }, [initialData]);

  const activeSettings = siteSettings || FALLBACK_SITE_SETTINGS;

  return (
    <SiteShell
      siteSettings={activeSettings}
      customPages={customPages}
      apps={apps}
      heroBgHeader
    >
      <NotFoundContent
        brandName={activeSettings.brandName}
        appsVisible={activeSettings.appsVisible !== false}
        blogVisible={activeSettings.blogVisible !== false}
      />
    </SiteShell>
  );
}
