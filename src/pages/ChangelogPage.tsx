import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowLeft, ArrowRight, History } from 'lucide-react';
import { resolveAppDetailHref } from '../components/AppsShowcaseSection.tsx';
import { HorizontalScrollStrip } from '../components/HorizontalScrollStrip.tsx';
import { DynamicIcon } from '../components/Icons.tsx';
import { RichMarkdown } from '../components/RichContent.tsx';
import { PublicPageSkeleton } from '../components/LoadingSkeleton.tsx';
import { SiteShell } from '../components/SiteShell.tsx';
import { optimizeAppIconUrl } from '../lib/imageUrl.ts';
import { getPublicSiteData, peekPublicSiteData } from '../lib/publicSiteCache.ts';
import { applySeoHead } from '../lib/seoHead.ts';
import { buildWebPageBreadcrumbJsonLdGraph } from '../lib/structuredData.ts';
import { trackPublicVisit } from '../lib/trackVisit.ts';
import type {
  AppChangelogItem,
  AppItem,
  CustomPage,
  SiteSettings,
} from '../types/cms.ts';

interface UnifiedReleaseEntry {
  app: AppItem;
  entry: AppChangelogItem;
}

export function ChangelogPage() {
  const [initialData] = useState(() => peekPublicSiteData());
  const [siteSettings, setSiteSettings] = useState<SiteSettings | null>(() => initialData?.siteSettings ?? null);
  const [customPages, setCustomPages] = useState<CustomPage[]>(() => initialData?.customPages || []);
  const [apps, setApps] = useState<AppItem[]>(() => initialData?.apps || []);
  const [selectedSlug, setSelectedSlug] = useState<string>('all');
  const [loading, setLoading] = useState(!initialData);
  const [error, setError] = useState<string | null>(null);

  const applyPayload = useCallback((d: NonNullable<typeof initialData>) => {
    setSiteSettings(d.siteSettings);
    setCustomPages(d.customPages || []);
    setApps(d.apps || []);
    const title = `App Changelogs — ${d.siteSettings.brandName}`;
    const description = `Release history, version notes, and updates across ${d.siteSettings.brandName} apps.`;
    const origin = window.location.origin;
    applySeoHead({
      title,
      description,
      image: d.siteSettings.logoUrl || undefined,
      imageAlt: title,
      url: '/changelog',
      type: 'website',
      siteName: d.siteSettings.brandName,
      jsonLd: buildWebPageBreadcrumbJsonLdGraph({
        origin,
        siteName: d.siteSettings.brandName,
        title,
        description,
        pageUrl: `${origin}/changelog`,
        crumbs: [
          { name: d.siteSettings.brandName, url: `${origin}/` },
          { name: 'Changelog', url: `${origin}/changelog` },
        ],
      }),
    });
  }, []);

  const loadChangelog = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    setError(null);
    try {
      const d = await getPublicSiteData(forceRefresh);
      applyPayload(d);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setLoading(false);
    }
  }, [applyPayload]);

  useEffect(() => {
    if (initialData) {
      applyPayload(initialData);
    } else {
      void loadChangelog();
    }
    trackPublicVisit('/changelog');
  }, [initialData, applyPayload, loadChangelog]);

  const appsWithChangelogs = useMemo(
    () =>
      apps.filter(
        (app) => Array.isArray(app.changelogsJson) && app.changelogsJson.length > 0,
      ),
    [apps],
  );

  const timelineEntries = useMemo<UnifiedReleaseEntry[]>(() => {
    const items: UnifiedReleaseEntry[] = [];
    for (const app of appsWithChangelogs) {
      if (selectedSlug !== 'all' && app.slug !== selectedSlug) continue;
      for (const entry of app.changelogsJson || []) {
        if (!entry?.version?.trim()) continue;
        items.push({ app, entry });
      }
    }
    return items.sort((a, b) => {
      const da = Date.parse(a.entry.releaseDate || '');
      const db = Date.parse(b.entry.releaseDate || '');
      if (Number.isFinite(db) && Number.isFinite(da)) return db - da;
      if (Number.isFinite(db)) return 1;
      if (Number.isFinite(da)) return -1;
      return 0;
    });
  }, [appsWithChangelogs, selectedSlug]);

  if (loading && !siteSettings) {
    return <PublicPageSkeleton variant="legal" />;
  }

  if (error || !siteSettings) {
    return (
      <div className="min-h-screen bg-white w-full flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-neutral-200 rounded-[24px] p-8 text-center shadow-sm space-y-4">
          <AlertCircle className="w-10 h-10 text-red-500 mx-auto" />
          <h1 className="font-display text-xl font-bold text-neutral-950">
            Unable to load changelogs
          </h1>
          <p className="text-sm text-neutral-600">{error || 'Please try again shortly.'}</p>
          <button
            type="button"
            onClick={() => loadChangelog()}
            className="px-5 py-2.5 rounded-xl bg-neutral-950 text-white text-sm font-medium cursor-pointer"
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  return (
    <SiteShell siteSettings={siteSettings} customPages={customPages} apps={apps}>
      <section className="w-full py-8 sm:py-10 bg-[#fff0ea]/70 border-b border-neutral-100">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <Link
            to="/apps"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-600 hover:text-neutral-950 mb-4"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>All apps</span>
          </Link>

          <div className="flex items-center gap-2 text-xs font-semibold text-[#7c3aed] mb-2">
            <History className="w-4 h-4" />
            <span>Release Timeline</span>
          </div>

          <h1 className="font-display text-2xl sm:text-5xl font-extrabold tracking-tight text-neutral-950 break-words">
            What&apos;s New Across {siteSettings.brandName}
          </h1>
          <p className="mt-3 text-base text-neutral-600 max-w-2xl leading-relaxed">
            Every recent update, performance polish, and feature rollout shipped to iOS and Android.
          </p>

          {appsWithChangelogs.length > 1 && (
            <HorizontalScrollStrip
              pill
              fadeColor="#ffffff"
              className="mt-7"
              innerClassName="gap-1.5"
              ariaLabel="Filter changelog by app"
            >
              <button
                type="button"
                onClick={() => setSelectedSlug('all')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedSlug === 'all'
                    ? 'bg-neutral-950 text-white shadow-xs'
                    : 'text-neutral-600 hover:text-neutral-950'
                }`}
              >
                All Apps
              </button>
              {appsWithChangelogs.map((app) => (
                <button
                  key={app.id}
                  type="button"
                  onClick={() => setSelectedSlug(app.slug)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedSlug === app.slug
                      ? 'bg-neutral-950 text-white shadow-xs'
                      : 'text-neutral-600 hover:text-neutral-950'
                  }`}
                >
                  {app.name || app.slug}
                </button>
              ))}
            </HorizontalScrollStrip>
          )}
        </div>
      </section>

      <section className="w-full py-8 sm:py-11 bg-white">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          {timelineEntries.length === 0 ? (
            <div className="text-center py-16 border border-dashed border-neutral-200 rounded-2xl space-y-3">
              <History className="w-8 h-8 text-neutral-400 mx-auto" />
              <p className="font-display text-lg font-semibold text-neutral-900">
                No release notes published yet
              </p>
              <p className="text-sm text-neutral-600">
                Check back soon for version highlights and updates across our apps.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {timelineEntries.map(({ app, entry }, idx) => {
                const appName = app.name?.trim() || app.slug;
                const appHref = resolveAppDetailHref(app, customPages);
                return (
                  <article
                    key={`${app.id}-${entry.version}-${idx}`}
                    className="rounded-[22px] border border-neutral-200/90 bg-white p-5 sm:p-6 space-y-3 hover:border-neutral-300 transition-colors"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <Link to={appHref} className="inline-flex items-center gap-3 group min-w-0">
                        {app.iconUrl ? (
                          <img
                            src={optimizeAppIconUrl(app.iconUrl, 40)}
                            alt={`${appName} icon`}
                            width={40}
                            height={40}
                            referrerPolicy="no-referrer"
                            loading="lazy"
                            decoding="async"
                            className="w-10 h-10 rounded-xl object-cover ring-1 ring-black/[0.05] shrink-0"
                          />
                        ) : (
                          <span
                            className="w-10 h-10 rounded-xl text-white inline-flex items-center justify-center shrink-0"
                            style={{ backgroundColor: app.accentColor }}
                          >
                            <DynamicIcon name={app.iconKey} className="w-5 h-5" />
                          </span>
                        )}
                        <div className="min-w-0">
                          <div className="font-display text-base font-bold text-neutral-950 group-hover:text-[#7c3aed] transition-colors truncate">
                            {appName}
                          </div>
                          {entry.releaseDate?.trim() && (
                            <div className="font-mono text-xs text-neutral-500">
                              {entry.releaseDate}
                            </div>
                          )}
                        </div>
                      </Link>

                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-[#7c3aed]/10 text-[#7c3aed] font-mono text-xs font-bold">
                          {entry.version}
                        </span>
                        <Link
                          to={`/apps/${app.slug}`}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-600 hover:text-neutral-950"
                        >
                          <span>App details</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    </div>

                    <div className="pt-1 border-t border-neutral-100">
                      <RichMarkdown content={entry.notes} fontSize="sm" compact />
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </SiteShell>
  );
}
