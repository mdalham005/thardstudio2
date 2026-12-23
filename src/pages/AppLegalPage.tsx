import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Mail, ShieldCheck, Trash2 } from 'lucide-react';
import { RichContent } from '../components/RichContent.tsx';
import { PublicPageSkeleton, ShimmerBar } from '../components/LoadingSkeleton.tsx';
import { SiteShell } from '../components/SiteShell.tsx';
import { getPublicSiteData, peekPublicSiteData } from '../lib/publicSiteCache.ts';
import { applySeoHead } from '../lib/seoHead.ts';
import { buildWebPageBreadcrumbJsonLdGraph } from '../lib/structuredData.ts';
import { trackPublicVisit } from '../lib/trackVisit.ts';
import type { AppItem, CustomPage, SiteSettings } from '../types/cms.ts';
import { NotFoundContent } from './NotFoundPage.tsx';

export function AppLegalPage() {
  const { slug, legalSlug } = useParams<{ slug: string; legalSlug: string }>();
  const [initialData] = useState(() => peekPublicSiteData());
  const [siteSettings, setSiteSettings] = useState<SiteSettings | null>(() => initialData?.siteSettings ?? null);
  const [customPages, setCustomPages] = useState<CustomPage[]>(() => initialData?.customPages || []);
  const [apps, setApps] = useState<AppItem[]>(() => initialData?.apps || []);
  const [app, setApp] = useState<AppItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const requestedSlug = (legalSlug || '').trim().toLowerCase();

  useEffect(() => {
    if (initialData) return;
    let active = true;
    getPublicSiteData()
      .then((d) => {
        if (!active || !d) return;
        setSiteSettings(d.siteSettings);
        setCustomPages(d.customPages || []);
        setApps(d.apps || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [initialData]);

  useEffect(() => {
    if (!slug) return;
    let active = true;
    setLoading(true);
    setNotFound(false);
    setApp(null);

    fetch(`/api/public/apps/${encodeURIComponent(slug)}`)
      .then(async (res) => {
        if (res.status === 404) {
          if (active) setNotFound(true);
          return null;
        }
        if (!res.ok) throw new Error('Failed to load app');
        return (await res.json()) as { app: AppItem };
      })
      .then((d) => {
        if (!active || !d) return;
        setApp(d.app);
      })
      .catch(() => {
        if (active) setNotFound(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    trackPublicVisit(`/apps/${slug}/${requestedSlug}`);

    return () => {
      active = false;
    };
  }, [slug, requestedSlug]);

  const privacySlug = (app?.privacySlug || 'privacy').trim().toLowerCase();
  const dataDeletionSlug = (app?.dataDeletionSlug || 'delete-account').trim().toLowerCase();
  const privacyPublished = Boolean(app?.privacyEnabled && app?.privacyPolicy?.trim());
  const deletionPublished = Boolean(app?.dataDeletionEnabled && app?.dataDeletionInfo?.trim());

  const matchedMode: 'privacy' | 'delete-account' | null = !app
    ? null
    : requestedSlug === privacySlug && privacyPublished
      ? 'privacy'
      : requestedSlug === dataDeletionSlug && deletionPublished
        ? 'delete-account'
        : null;

  useEffect(() => {
    if (!app || !matchedMode) return;
    const brandName = siteSettings?.brandName || 'Thard Studio';
    const appName = app.name?.trim() || app.slug;
    const title =
      matchedMode === 'privacy'
        ? `${appName} Privacy Policy — ${brandName}`
        : `${appName} Account & Data Deletion — ${brandName}`;
    const description =
      matchedMode === 'privacy'
        ? `Privacy policy for ${appName} by ${brandName}.`
        : `Account and data deletion information for ${appName}.`;

    const pathSuffix = matchedMode === 'privacy' ? privacySlug : dataDeletionSlug;
    const origin = window.location.origin;
    const pageUrl = `${origin}/apps/${encodeURIComponent(app.slug)}/${encodeURIComponent(pathSuffix)}`;
    applySeoHead({
      title,
      description,
      image: app.featureImageUrl || app.iconUrl || undefined,
      imageAlt: title,
      url: `/apps/${app.slug}/${pathSuffix}`,
      type: 'website',
      siteName: brandName,
      jsonLd: buildWebPageBreadcrumbJsonLdGraph({
        origin,
        siteName: brandName,
        title,
        description,
        pageUrl,
        crumbs: [
          { name: brandName, url: `${origin}/` },
          { name: 'Apps', url: `${origin}/apps` },
          { name: appName, url: `${origin}/apps/${encodeURIComponent(app.slug)}` },
          { name: matchedMode === 'privacy' ? 'Privacy Policy' : 'Account & Data Deletion', url: pageUrl },
        ],
      }),
    });
  }, [app, matchedMode, privacySlug, dataDeletionSlug, siteSettings]);

  if (!siteSettings) {
    return <PublicPageSkeleton variant="legal" />;
  }

  const isMissing = !loading && (notFound || !app || !matchedMode);
  const appName = app?.name?.trim() || app?.slug || 'App';
  const brandName = siteSettings.brandName;
  const supportEmail = app?.supportEmail?.trim();
  const content =
    matchedMode === 'privacy'
      ? (app?.privacyPolicy || '').trim()
      : (app?.dataDeletionInfo || '').trim();

  return (
    <SiteShell siteSettings={siteSettings} customPages={customPages} apps={apps} heroBgHeader={isMissing}>
      {loading ? (
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12" aria-busy="true">
          <div className="skeleton-card rounded-3xl p-6 sm:p-8 space-y-4">
            <ShimmerBar warm className="h-4 w-28 rounded-md" />
            <ShimmerBar className="h-8 w-1/2 rounded-xl" />
            <ShimmerBar className="h-4 w-full rounded-md" />
            <ShimmerBar className="h-4 w-5/6 rounded-md" />
            <ShimmerBar className="h-40 w-full rounded-xl" />
          </div>
        </div>
      ) : isMissing || !app || !matchedMode ? (
        <NotFoundContent
          brandName={brandName}
          title="Page not"
          accentTitle="published"
          description="This app legal page is not published or its address has changed."
          backTo={app ? `/apps/${app.slug}` : '/apps'}
          backLabel={app ? `Back to ${appName}` : 'View all apps'}
          appsVisible={siteSettings.appsVisible !== false}
          blogVisible={siteSettings.blogVisible !== false}
        />
      ) : (
        <>
          <section className="w-full bg-[#fff0ea]/70 border-b border-neutral-100 py-8 sm:py-10">
            <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
              <Link
                to={`/apps/${app.slug}`}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-600 hover:text-neutral-950 mb-4"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to {appName}</span>
              </Link>

              <div className="flex items-center gap-2 text-xs font-semibold text-[#7c3aed] mb-2">
                {matchedMode === 'privacy' ? <ShieldCheck className="w-4 h-4" /> : <Trash2 className="w-4 h-4" />}
                <span>{matchedMode === 'privacy' ? 'App Privacy Policy' : 'Account & Data Deletion'}</span>
              </div>

              <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-neutral-950 break-words">
                {appName} — {matchedMode === 'privacy' ? 'Privacy Policy' : 'Account & Data Deletion'}
              </h1>

              {privacyPublished && deletionPublished && (
                <div className="mt-5 flex flex-wrap items-center gap-2">
                  <Link
                    to={`/apps/${app.slug}/${privacySlug}`}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      matchedMode === 'privacy'
                        ? 'bg-neutral-950 text-white'
                        : 'bg-white border border-neutral-200 text-neutral-700 hover:text-neutral-950'
                    }`}
                  >
                    Privacy Policy
                  </Link>
                  <Link
                    to={`/apps/${app.slug}/${dataDeletionSlug}`}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      matchedMode === 'delete-account'
                        ? 'bg-neutral-950 text-white'
                        : 'bg-white border border-neutral-200 text-neutral-700 hover:text-neutral-950'
                    }`}
                  >
                    Account &amp; Data Deletion
                  </Link>
                </div>
              )}
            </div>
          </section>

          <section className="w-full bg-white py-8 sm:py-10">
            <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
              <RichContent content={content} />

              <div className="rounded-2xl border border-neutral-200 bg-neutral-50/70 p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="text-xs text-neutral-600">
                  Need direct assistance for <strong className="text-neutral-900">{appName}</strong>?
                </div>
                {supportEmail ? (
                  <a
                    href={`mailto:${supportEmail}?subject=${encodeURIComponent(`${appName} ${matchedMode === 'privacy' ? 'Privacy' : 'Data Deletion'} Request`)}`}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 transition-colors max-w-full min-w-0"
                  >
                    <Mail className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Email {supportEmail}</span>
                  </a>
                ) : (
                  <Link
                    to="/#contact"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 transition-colors"
                  >
                    <Mail className="w-3.5 h-3.5 shrink-0" />
                    <span>Contact {brandName}</span>
                  </Link>
                )}
              </div>
            </div>
          </section>
        </>
      )}
    </SiteShell>
  );
}
