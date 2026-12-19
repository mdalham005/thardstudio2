import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  History,
  Mail,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { AppDownloadButtons, resolveAppDetailHref } from '../components/AppsShowcaseSection.tsx';
import { BlogPostCard } from '../components/BlogPostCard.tsx';
import { DynamicIcon } from '../components/Icons.tsx';
import { ResilientImage } from '../components/ResilientImage.tsx';
import { RichContent, RichMarkdown } from '../components/RichContent.tsx';
import { ShareControl } from '../components/ShareControl.tsx';
import { SiteShell } from '../components/SiteShell.tsx';
import { applySeoHead } from '../lib/seoHead.ts';
import type {
  AppItem,
  BlogPost,
  CustomPage,
  PublicSiteData,
  SiteSettings,
} from '../types/cms.ts';
import { NotFoundContent } from './NotFoundPage.tsx';

interface AppDetailResponse {
  app: AppItem;
  linkedPage: CustomPage | null;
  relatedApps: AppItem[];
  relatedPosts: BlogPost[];
}

export function AppDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const [siteSettings, setSiteSettings] = useState<SiteSettings | null>(null);
  const [customPages, setCustomPages] = useState<CustomPage[]>([]);
  const [apps, setApps] = useState<AppItem[]>([]);
  const [detail, setDetail] = useState<AppDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/public/site')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: PublicSiteData | null) => {
        if (!active || !d) return;
        setSiteSettings(d.siteSettings);
        setCustomPages(d.customPages || []);
        setApps(d.apps || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!slug) return;
    let active = true;
    setLoading(true);
    setNotFound(false);
    setDetail(null);
    setLightboxIdx(null);

    fetch(`/api/public/apps/${encodeURIComponent(slug)}`)
      .then(async (res) => {
        if (res.status === 404) {
          if (active) setNotFound(true);
          return null;
        }
        if (!res.ok) throw new Error('Failed to load app');
        return (await res.json()) as AppDetailResponse;
      })
      .then((d) => {
        if (!active || !d) return;
        setDetail(d);
      })
      .catch(() => {
        if (active) setNotFound(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    fetch('/api/public/visit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: `/apps/${slug}`, referrer: document.referrer || null }),
    }).catch(() => {});

    return () => {
      active = false;
    };
  }, [slug]);

  useEffect(() => {
    if (!detail?.app) return;
    const app = detail.app;
    const brandName = siteSettings?.brandName || 'Thard Studio';
    const appName = app.name?.trim() || app.slug;
    const description =
      app.shortDescription?.trim() || `Download ${appName} from ${brandName}.`;
    const image =
      app.screenshotsJson?.[0] || app.iconUrl || undefined;

    applySeoHead({
      title: `${appName} — ${brandName}`,
      description,
      image,
      url: `/apps/${app.slug}`,
      type: 'website',
      siteName: brandName,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'SoftwareApplication',
        name: appName,
        applicationCategory: app.category || 'MobileApplication',
        operatingSystem: 'iOS, Android',
        description,
        image: app.iconUrl || undefined,
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
        },
        publisher: {
          '@type': 'Organization',
          name: brandName,
        },
      },
    });
  }, [detail, siteSettings]);

  const screenshots = detail?.app?.screenshotsJson?.filter(Boolean) || [];

  useEffect(() => {
    if (lightboxIdx === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIdx(null);
      if (e.key === 'ArrowRight' && screenshots.length > 1) {
        setLightboxIdx((prev) => (prev === null ? 0 : (prev + 1) % screenshots.length));
      }
      if (e.key === 'ArrowLeft' && screenshots.length > 1) {
        setLightboxIdx((prev) =>
          prev === null ? 0 : (prev - 1 + screenshots.length) % screenshots.length,
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIdx, screenshots.length]);

  if (!siteSettings) {
    return (
      <div className="min-h-screen bg-white w-full py-10 px-6 sm:px-10 lg:px-14">
        <div className="max-w-[1400px] mx-auto min-h-[540px] animate-pulse space-y-6">
          <div className="h-10 bg-neutral-100 rounded-xl w-48" />
          <div className="h-44 bg-[#fff0ea] rounded-2xl" />
        </div>
      </div>
    );
  }

  const isMissing = !loading && (notFound || !detail?.app);
  const app = detail?.app;
  const linkedPage = detail?.linkedPage || null;
  const relatedApps = detail?.relatedApps || [];
  const relatedPosts = detail?.relatedPosts || [];
  const changelogs = Array.isArray(app?.changelogsJson) ? app.changelogsJson : [];
  const appTitle = app?.name?.trim() || app?.slug || 'App';

  return (
    <SiteShell
      siteSettings={siteSettings}
      customPages={customPages}
      apps={apps}
      heroBgHeader={isMissing}
    >
      {loading ? (
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6 animate-pulse">
          <div className="h-8 bg-neutral-100 rounded-xl w-48" />
          <div className="h-48 bg-[#fff0ea] rounded-3xl" />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="h-64 bg-neutral-100 rounded-2xl md:col-span-2" />
            <div className="h-64 bg-neutral-100 rounded-2xl" />
          </div>
        </div>
      ) : isMissing || !app ? (
        <NotFoundContent
          brandName={siteSettings.brandName}
          title="That app could"
          accentTitle="not be found"
          description="This app may have been renamed, moved, or temporarily hidden from public listings."
          backTo="/apps"
          backLabel="View all apps"
          appsVisible={siteSettings.appsVisible !== false}
          blogVisible={siteSettings.blogVisible !== false}
        />
      ) : (
        <>
          {/* Hero Header */}
          <section className="relative z-30 w-full py-8 sm:py-10 bg-[#fff0ea]/70 border-b border-neutral-100">
            <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
              <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
                <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs font-semibold text-neutral-600">
                  <Link to="/apps" className="inline-flex items-center gap-1.5 hover:text-neutral-950">
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>All apps</span>
                  </Link>
                  <span aria-hidden="true" className="text-neutral-400">/</span>
                  <span className="text-neutral-950 truncate max-w-[200px] sm:max-w-xs">{appTitle}</span>
                </nav>

                <ShareControl
                  title={appTitle}
                  text={app.shortDescription || `Download ${appTitle}`}
                  align="right"
                />
              </div>

              <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="flex items-start gap-4 sm:gap-5 min-w-0">
                  {app.iconUrl ? (
                    <img
                      src={app.iconUrl}
                      alt={`${appTitle} icon`}
                      referrerPolicy="no-referrer"
                      className="w-20 h-20 sm:w-24 sm:h-24 rounded-[22px] object-cover shrink-0 ring-1 ring-black/[0.06] shadow-[0_14px_30px_-8px_rgba(17,24,39,0.28)]"
                    />
                  ) : (
                    <span
                      className="w-20 h-20 sm:w-24 sm:h-24 rounded-[22px] text-white inline-flex items-center justify-center shrink-0 ring-1 ring-black/[0.06] shadow-[0_14px_30px_-8px_rgba(17,24,39,0.28)]"
                      style={{ backgroundColor: app.accentColor }}
                    >
                      <DynamicIcon name={app.iconKey} className="w-10 h-10" />
                    </span>
                  )}

                  <div className="min-w-0 space-y-2">
                    {app.category?.trim() && (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-white border border-neutral-200/80 text-xs font-semibold text-[#7c3aed]">
                        {app.category}
                      </span>
                    )}
                    <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-neutral-950 leading-[1.08]">
                      {appTitle}
                    </h1>
                    {app.shortDescription?.trim() && (
                      <p className="text-base sm:text-lg text-neutral-600 max-w-2xl leading-relaxed">
                        {app.shortDescription}
                      </p>
                    )}
                  </div>
                </div>

                {linkedPage && (
                  <Link
                    to={`/${linkedPage.slug}`}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-neutral-200 text-xs font-semibold text-neutral-900 hover:border-neutral-300 hover:bg-neutral-50 transition-colors whitespace-nowrap shrink-0 self-start md:self-center"
                  >
                    <span>Open {linkedPage.title}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#7c3aed]" />
                  </Link>
                )}
              </div>

              <div className="mt-6 pt-5 border-t border-black/[0.06]">
                <AppDownloadButtons app={app} align="left" />
              </div>
            </div>
          </section>

          {/* Main Content */}
          <section className="w-full py-8 sm:py-11 bg-white">
            <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
              {/* Screenshots Gallery */}
              {screenshots.length > 0 && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-4">
                    <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-neutral-950">
                      Screenshots &amp; Preview
                    </h2>
                    <span className="font-mono text-xs text-neutral-500 tabular-nums">
                      {screenshots.length} {screenshots.length === 1 ? 'screen' : 'screens'}
                    </span>
                  </div>

                  <div className="flex items-start gap-4 overflow-x-auto pb-2 snap-x snap-mandatory [scrollbar-width:thin]">
                    {screenshots.map((src, idx) => (
                      <button
                        key={`${src}-${idx}`}
                        type="button"
                        onClick={() => setLightboxIdx(idx)}
                        aria-label={`View screenshot ${idx + 1}`}
                        className="group relative shrink-0 snap-start rounded-[20px] overflow-hidden border border-neutral-200/90 bg-white hover:border-[#7c3aed]/50 hover:shadow-lg transition-all cursor-zoom-in p-0 leading-none"
                      >
                        <ResilientImage
                          src={src}
                          alt={`${appTitle} screenshot ${idx + 1}`}
                          className="h-auto w-auto max-h-72 sm:max-h-80 max-w-[min(85vw,520px)] block group-hover:scale-[1.02] transition-transform duration-300"
                          fallbackClassName="w-72 h-48"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                {/* Left Column: Full Description + Changelogs */}
                <div className="lg:col-span-8 space-y-8 min-w-0">
                  <div className="rounded-[22px] border border-neutral-200/80 bg-white p-6 sm:p-8 space-y-4">
                    <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-neutral-950">
                      About {appTitle}
                    </h2>
                    {app.fullDescription?.trim() ? (
                      <RichContent content={app.fullDescription} />
                    ) : (
                      <p className="text-base text-neutral-600 leading-relaxed">
                        {app.shortDescription?.trim() ||
                          `${appTitle} is crafted by ${siteSettings.brandName} to feel fast, calm, and dependable every day.`}
                      </p>
                    )}
                  </div>

                  {changelogs.length > 0 && (
                    <div className="rounded-[22px] border border-neutral-200/80 bg-neutral-50/50 p-6 sm:p-8 space-y-5">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <History className="w-5 h-5 text-[#7c3aed]" />
                          <h2 className="font-display text-xl font-bold tracking-tight text-neutral-950">
                            What&apos;s New &amp; Release Notes
                          </h2>
                        </div>
                        <Link
                          to="/changelog"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#7c3aed] hover:text-[#f58a4f]"
                        >
                          <span>All releases</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>

                      <div className="space-y-4">
                        {changelogs.map((entry, idx) => (
                          <div
                            key={`${entry.version}-${idx}`}
                            className="rounded-2xl border border-neutral-200/80 bg-white p-5 space-y-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-[#7c3aed]/10 text-[#7c3aed] font-mono text-xs font-bold">
                                {entry.version}
                              </span>
                              {entry.releaseDate?.trim() && (
                                <span className="font-mono text-xs text-neutral-500">
                                  {entry.releaseDate}
                                </span>
                              )}
                            </div>
                            <RichMarkdown content={entry.notes} fontSize="sm" compact />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Right Column: Support, Store Compliance & Legal */}
                <aside className="lg:col-span-4 space-y-5">
                  <div className="rounded-[22px] border border-neutral-200/90 bg-neutral-50/70 p-6 space-y-4">
                    <h2 className="font-display text-base font-bold text-neutral-950">
                      Support &amp; App Safety
                    </h2>
                    <p className="text-xs text-neutral-600 leading-relaxed">
                      Official privacy disclosures, account &amp; data deletion instructions, and support links for {appTitle}.
                    </p>

                    <div className="space-y-2.5">
                      <Link
                        to={`/apps/${app.slug}/privacy`}
                        className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-800 hover:border-neutral-300 hover:bg-neutral-50 transition-colors"
                      >
                        <span className="inline-flex items-center gap-2">
                          <ShieldCheck className="w-4 h-4 text-[#7c3aed]" />
                          <span>Privacy Policy</span>
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-neutral-400" />
                      </Link>

                      <Link
                        to={`/apps/${app.slug}/delete-account`}
                        className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-800 hover:border-neutral-300 hover:bg-neutral-50 transition-colors"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Trash2 className="w-4 h-4 text-[#f58a4f]" />
                          <span>Account &amp; Data Deletion</span>
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-neutral-400" />
                      </Link>

                      {app.supportEmail?.trim() ? (
                        <a
                          href={`mailto:${app.supportEmail.trim()}?subject=${encodeURIComponent(`${appTitle} Support`)}`}
                          className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-800 hover:border-neutral-300 hover:bg-neutral-50 transition-colors"
                        >
                          <span className="inline-flex items-center gap-2 min-w-0">
                            <Mail className="w-4 h-4 text-[#7c3aed] shrink-0" />
                            <span className="truncate">{app.supportEmail.trim()}</span>
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                        </a>
                      ) : (
                        <Link
                          to="/#contact"
                          className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-800 hover:border-neutral-300 hover:bg-neutral-50 transition-colors"
                        >
                          <span className="inline-flex items-center gap-2">
                            <Mail className="w-4 h-4 text-[#7c3aed]" />
                            <span>Contact Studio Support</span>
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-neutral-400" />
                        </Link>
                      )}
                    </div>
                  </div>

                  {relatedApps.length > 0 && (
                    <div className="rounded-[22px] border border-neutral-200/90 bg-white p-6 space-y-3.5">
                      <h2 className="font-display text-base font-bold text-neutral-950">
                        More from {siteSettings.brandName}
                      </h2>
                      <div className="space-y-2.5">
                        {relatedApps.map((rel) => {
                          const relName = rel.name?.trim() || rel.slug;
                          return (
                            <Link
                              key={rel.id}
                              to={resolveAppDetailHref(rel, customPages)}
                              className="flex items-center gap-3 p-2.5 rounded-xl border border-neutral-100 hover:border-neutral-200 hover:bg-neutral-50 transition-colors"
                            >
                              {rel.iconUrl ? (
                                <img
                                  src={rel.iconUrl}
                                  alt={`${relName} icon`}
                                  referrerPolicy="no-referrer"
                                  loading="lazy"
                                  decoding="async"
                                  className="w-10 h-10 rounded-xl object-cover shrink-0 ring-1 ring-black/[0.05]"
                                />
                              ) : (
                                <span
                                  className="w-10 h-10 rounded-xl text-white inline-flex items-center justify-center shrink-0"
                                  style={{ backgroundColor: rel.accentColor }}
                                >
                                  <DynamicIcon name={rel.iconKey} className="w-5 h-5" />
                                </span>
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="font-display text-sm font-bold text-neutral-950 truncate">
                                  {relName}
                                </div>
                                {rel.category?.trim() && (
                                  <div className="text-xs text-neutral-500 truncate">{rel.category}</div>
                                )}
                              </div>
                              <ArrowRight className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </aside>
              </div>

              {/* Related Guides / Articles */}
              {relatedPosts.length > 0 && (
                <div className="pt-8 border-t border-neutral-200/80 space-y-5">
                  <div className="flex items-center justify-between gap-4">
                    <h2 className="font-display text-2xl font-bold tracking-tight text-neutral-950">
                      Guides &amp; Stories
                    </h2>
                    <Link
                      to="/blog"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7c3aed] hover:text-[#f58a4f]"
                    >
                      <span>View blog</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                    {relatedPosts.map((post) => {
                      const parentPg = post.pageId
                        ? customPages.find((pg) => pg.id === post.pageId && pg.status === 'published')
                        : null;
                      const postTo = parentPg
                        ? `/${parentPg.slug}/${post.slug}`
                        : `/blog/${post.slug}`;
                      return (
                        <BlogPostCard
                          key={post.id}
                          post={post}
                          to={postTo}
                          headingTag="h3"
                        />
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Screenshot Lightbox */}
          {lightboxIdx !== null && screenshots[lightboxIdx] && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`${appTitle} screenshot viewer`}
              onClick={() => setLightboxIdx(null)}
              className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4"
            >
              <button
                type="button"
                onClick={() => setLightboxIdx(null)}
                aria-label="Close screenshot viewer"
                className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 text-white hover:bg-white/25 inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>

              {screenshots.length > 1 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setLightboxIdx((lightboxIdx - 1 + screenshots.length) % screenshots.length);
                  }}
                  aria-label="Previous screenshot"
                  className="absolute left-3 sm:left-6 w-10 h-10 rounded-full bg-white/15 text-white hover:bg-white/25 inline-flex items-center justify-center cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              )}

              <div
                onClick={(e) => e.stopPropagation()}
                className="max-w-4xl max-h-[85vh] flex flex-col items-center gap-3"
              >
                <img
                  src={screenshots[lightboxIdx]}
                  alt={`${appTitle} screenshot ${lightboxIdx + 1}`}
                  referrerPolicy="no-referrer"
                  className="max-h-[78vh] w-auto max-w-full rounded-2xl object-contain shadow-2xl"
                />
                <span className="font-mono text-xs text-white/80 tabular-nums">
                  {lightboxIdx + 1} / {screenshots.length}
                </span>
              </div>

              {screenshots.length > 1 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setLightboxIdx((lightboxIdx + 1) % screenshots.length);
                  }}
                  aria-label="Next screenshot"
                  className="absolute right-3 sm:right-6 w-10 h-10 rounded-full bg-white/15 text-white hover:bg-white/25 inline-flex items-center justify-center cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              )}
            </div>
          )}
        </>
      )}
    </SiteShell>
  );
}
