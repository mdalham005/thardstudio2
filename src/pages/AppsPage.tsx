import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Smartphone } from 'lucide-react';
import { AppCard } from '../components/AppsShowcaseSection.tsx';
import { HorizontalScrollStrip } from '../components/HorizontalScrollStrip.tsx';
import { SiteShell } from '../components/SiteShell.tsx';
import { UpcomingAppsSection } from '../components/UpcomingAppsSection.tsx';
import { applySeoHead } from '../lib/seoHead.ts';
import { buildAppsDirectoryJsonLdGraph } from '../lib/structuredData.ts';
import { trackPublicVisit } from '../lib/trackVisit.ts';
import type {
  AppItem,
  CustomPage,
  PublicSiteData,
  SiteSettings,
  UpcomingAppItem,
} from '../types/cms.ts';

export function AppsPage() {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [siteSettings, setSiteSettings] = useState<SiteSettings | null>(null);
  const [customPages, setCustomPages] = useState<CustomPage[]>([]);
  const [apps, setApps] = useState<AppItem[]>([]);
  const [upcomingApps, setUpcomingApps] = useState<UpcomingAppItem[]>([]);
  const rawCategory = searchParams.get('category')?.trim() || 'All';
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/public/site')
      .then(async (r) => {
        if (!r.ok) throw new Error('Unable to load apps');
        return (await r.json()) as PublicSiteData;
      })
      .then((d) => {
        if (!active) return;
        setSiteSettings(d.siteSettings);
        setCustomPages(d.customPages || []);
        setApps(d.apps || []);
        setUpcomingApps(d.upcomingApps || []);
        const desc = `Explore every mobile app crafted by ${d.siteSettings.brandName}.`;
        const visibleApps = (d.apps || []).filter((a) => a.visible !== false);
        applySeoHead({
          title: `Apps — ${d.siteSettings.brandName}`,
          description: desc,
          image: d.siteSettings.logoUrl || undefined,
          imageAlt: `${d.siteSettings.brandName} Apps`,
          url: '/apps',
          type: 'website',
          siteName: d.siteSettings.brandName,
          jsonLd: buildAppsDirectoryJsonLdGraph({
            origin: window.location.origin,
            siteName: d.siteSettings.brandName,
            description: desc,
            apps: visibleApps,
          }),
        });
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Something went wrong');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    trackPublicVisit('/apps');

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (loading || !location.hash || location.hash.length <= 1) return;
    try {
      const target = document.querySelector(location.hash);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    } catch {
      // Ignore invalid hash selector
    }
  }, [loading, location.hash]);

  const categories = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const app of apps) {
      const cat = app.category?.trim();
      if (cat && !seen.has(cat)) {
        seen.add(cat);
        list.push(cat);
      }
    }
    return list;
  }, [apps]);

  const activeCategory = useMemo(() => {
    if (rawCategory === 'All') return 'All';
    const match = categories.find((c) => c.toLowerCase() === rawCategory.toLowerCase());
    return match || 'All';
  }, [rawCategory, categories]);

  const setActiveCategory = (cat: string) => {
    const next = new URLSearchParams(searchParams);
    if (cat === 'All') next.delete('category');
    else next.set('category', cat);
    setSearchParams(next, { replace: true });
  };

  const filteredApps = useMemo(() => {
    if (activeCategory === 'All') return apps;
    return apps.filter((app) => app.category?.trim() === activeCategory);
  }, [apps, activeCategory]);

  if (loading && !siteSettings) {
    return (
      <div className="min-h-screen bg-white w-full py-10 px-6 sm:px-10 lg:px-14">
        <div className="max-w-[1400px] mx-auto min-h-[540px] animate-pulse space-y-6">
          <div className="h-10 bg-neutral-100 rounded-xl w-48" />
          <div className="h-44 bg-[#fff0ea] rounded-2xl" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="h-48 bg-neutral-100 rounded-2xl" />
            <div className="h-48 bg-neutral-100 rounded-2xl" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !siteSettings) {
    return (
      <div className="min-h-screen bg-white w-full flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-neutral-200 rounded-[24px] p-8 text-center shadow-sm space-y-4">
          <AlertCircle className="w-10 h-10 text-red-500 mx-auto" />
          <h1 className="font-display text-xl font-bold text-neutral-950">Unable to load apps</h1>
          <p className="text-sm text-neutral-600">{error || 'Please refresh to try again.'}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-5 py-2.5 rounded-xl bg-neutral-950 text-white text-sm font-medium cursor-pointer"
          >
            Reload page
          </button>
        </div>
      </div>
    );
  }

  return (
    <SiteShell siteSettings={siteSettings} customPages={customPages} apps={apps}>
      <section className="w-full py-8 sm:py-10 bg-[#fff0ea]/70 border-b border-neutral-100">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-600 hover:text-neutral-950 mb-4"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to home</span>
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-neutral-950">
              {siteSettings.brandName} Apps
            </h1>
            <p className="mt-3 text-base text-neutral-600 max-w-2xl leading-relaxed">
              Explore every mobile app crafted in our studio—designed to feel fast, calm, and intuitive every day.
            </p>
          </div>
          <span className="font-mono text-xs text-neutral-600 tabular-nums shrink-0">
            {filteredApps.length} {filteredApps.length === 1 ? 'app' : 'apps'}
          </span>
        </div>

        {categories.length > 1 && (
          <HorizontalScrollStrip
            pill
            fadeColor="#ffffff"
            className="mt-8"
            innerClassName="gap-1.5"
            ariaLabel="App categories"
          >
            {['All', ...categories].map((cat) => {
              const active = activeCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-neutral-950 text-white shadow-xs'
                      : 'text-neutral-600 hover:text-neutral-950'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </HorizontalScrollStrip>
        )}
        </div>
      </section>

      <section className="w-full py-8 sm:py-10 bg-white">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
        {filteredApps.length === 0 ? (
          <div className="text-center py-16 border border-dashed border-neutral-200 rounded-2xl space-y-3">
            <Smartphone className="w-8 h-8 text-neutral-400 mx-auto" />
            <p className="font-display text-lg font-semibold text-neutral-900">
              No apps to show yet
            </p>
            {activeCategory !== 'All' && (
              <button
                type="button"
                onClick={() => setActiveCategory('All')}
                className="mt-2 px-4 py-2 rounded-xl bg-neutral-950 text-white text-xs font-semibold cursor-pointer"
              >
                Show all apps
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {filteredApps.map((app) => (
              <AppCard key={app.id} id={app.slug} app={app} customPages={customPages} />
            ))}
          </div>
        )}
        </div>
      </section>

      {(() => {
        const showUpcoming = siteSettings.upcomingAppsVisible !== false && upcomingApps.length > 0;
        const showWaitlist = siteSettings.appsWaitlistVisible !== false;
        if (!showUpcoming && !showWaitlist) return null;
        return (
          <UpcomingAppsSection
            upcomingApps={upcomingApps}
            brandName={siteSettings.brandName}
            showUpcoming={showUpcoming}
            showWaitlist={showWaitlist}
          />
        );
      })()}
    </SiteShell>
  );
}
