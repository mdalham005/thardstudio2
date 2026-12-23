import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { trackPublicVisit } from '../lib/trackVisit.ts';
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  History,
  Mail,
  Play,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  AppDownloadButtons,
  getAppDownloadLinks,
  isSafeLinkHref,
  resolveAppDetailHref,
} from '../components/AppsShowcaseSection.tsx';
import { BlogPostCard } from '../components/BlogPostCard.tsx';
import { DynamicIcon } from '../components/Icons.tsx';
import { ResilientImage } from '../components/ResilientImage.tsx';
import { RichContent, RichMarkdown } from '../components/RichContent.tsx';
import { ShareControl } from '../components/ShareControl.tsx';
import { PublicPageSkeleton, ShimmerBar } from '../components/LoadingSkeleton.tsx';
import { SiteShell } from '../components/SiteShell.tsx';
import { optimizeAppIconUrl, sizedImageUrl } from '../lib/imageUrl.ts';
import { getPublicSiteData, peekPublicSiteData } from '../lib/publicSiteCache.ts';
import { applySeoHead } from '../lib/seoHead.ts';
import { buildAppDetailJsonLdGraph } from '../lib/structuredData.ts';
import { parseVideoEmbed, type ParsedVideoEmbed } from '../lib/videoEmbed.ts';
import type {
  AppItem,
  BlogPost,
  CustomPage,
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
  const [initialData] = useState(() => peekPublicSiteData());
  const [siteSettings, setSiteSettings] = useState<SiteSettings | null>(() => initialData?.siteSettings ?? null);
  const [customPages, setCustomPages] = useState<CustomPage[]>(() => initialData?.customPages || []);
  const [apps, setApps] = useState<AppItem[]>(() => initialData?.apps || []);
  const [detail, setDetail] = useState<AppDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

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

    trackPublicVisit(`/apps/${slug}`);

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
      app.featureImageUrl?.trim() || app.screenshotsJson?.[0] || app.iconUrl || undefined;
    const origin = window.location.origin;

    applySeoHead({
      title: `${appName}${app.category ? ` — ${app.category}` : ''} | ${brandName}`,
      description,
      image,
      imageAlt: appName,
      url: `/apps/${app.slug}`,
      type: 'website',
      siteName: brandName,
      jsonLd: buildAppDetailJsonLdGraph({
        origin,
        siteName: brandName,
        app,
        canonicalUrl: `${origin}/apps/${encodeURIComponent(app.slug)}`,
      }),
    });
  }, [detail, siteSettings]);

  const mediaItems = useMemo(() => {
    type GalleryItem =
      | { kind: 'video'; embed: ParsedVideoEmbed; poster?: string; label: string }
      | { kind: 'feature'; src: string; thumb: string; label: string }
      | { kind: 'screenshot'; src: string; thumb: string; label: string; screenshotNumber: number };

    const items: GalleryItem[] = [];
    const currentApp = detail?.app;
    if (!currentApp) return items;

    const featureUrl = (currentApp.featureImageUrl || '').trim();
    const firstShot = currentApp.screenshotsJson?.find(Boolean) || '';
    const parsedVideo = parseVideoEmbed(currentApp.videoUrl);
    if (parsedVideo) {
      items.push({
        kind: 'video',
        embed: parsedVideo,
        poster:
          (featureUrl ? sizedImageUrl(featureUrl, { h: 640 }) : '') ||
          parsedVideo.thumbnailUrl ||
          (firstShot ? sizedImageUrl(firstShot, { h: 640 }) : '') ||
          undefined,
        label: 'Promo video',
      });
    }

    if (featureUrl) {
      items.push({
        kind: 'feature',
        src: sizedImageUrl(featureUrl, { w: 1920 }),
        thumb: sizedImageUrl(featureUrl, { h: 640 }),
        label: 'Feature graphic',
      });
    }

    const shots = currentApp.screenshotsJson?.filter(Boolean) || [];
    shots.forEach((rawSrc, i) => {
      items.push({
        kind: 'screenshot',
        src: sizedImageUrl(rawSrc, { w: 1600 }),
        thumb: sizedImageUrl(rawSrc, { h: 640 }),
        label: `Screenshot ${i + 1}`,
        screenshotNumber: i + 1,
      });
    });

    return items;
  }, [detail]);

  useEffect(() => {
    if (lightboxIdx === null) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIdx(null);
      if (e.key === 'ArrowRight' && mediaItems.length > 1) {
        setLightboxIdx((prev) => (prev === null ? 0 : (prev + 1) % mediaItems.length));
      }
      if (e.key === 'ArrowLeft' && mediaItems.length > 1) {
        setLightboxIdx((prev) =>
          prev === null ? 0 : (prev - 1 + mediaItems.length) % mediaItems.length,
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [lightboxIdx, mediaItems.length]);

  useEffect(() => {
    if (lightboxIdx === null || mediaItems.length < 2) return;
    const neighbors = [
      mediaItems[(lightboxIdx + 1) % mediaItems.length],
      mediaItems[(lightboxIdx - 1 + mediaItems.length) % mediaItems.length],
    ];
    for (const item of neighbors) {
      if (item && item.kind !== 'video' && item.src) {
        const img = new Image();
        img.referrerPolicy = 'no-referrer';
        img.src = item.src;
      }
    }
  }, [lightboxIdx, mediaItems]);

  if (!siteSettings) {
    return <PublicPageSkeleton variant="detail" />;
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
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6" aria-busy="true">
          <div className="skeleton-card rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center gap-5">
            <ShimmerBar className="w-20 h-20 sm:w-24 sm:h-24 rounded-[22px] shrink-0" />
            <div className="flex-1 space-y-3">
              <ShimmerBar warm className="h-4 w-24 rounded-md" />
              <ShimmerBar className="h-8 w-64 rounded-xl" />
              <ShimmerBar className="h-4 w-full max-w-xl rounded-md" />
            </div>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 skeleton-card rounded-2xl p-6 space-y-3">
              <ShimmerBar className="h-6 w-44 rounded-lg" />
              <ShimmerBar className="h-4 w-full rounded-md" />
              <ShimmerBar className="h-4 w-5/6 rounded-md" />
              <ShimmerBar className="h-48 w-full rounded-xl mt-2" />
            </div>
            <div className="lg:col-span-4 skeleton-card rounded-2xl p-6 space-y-3">
              <ShimmerBar className="h-5 w-36 rounded-lg" />
              <ShimmerBar className="h-12 w-full rounded-xl" />
              <ShimmerBar className="h-12 w-full rounded-xl" />
            </div>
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
                      src={optimizeAppIconUrl(app.iconUrl, 96)}
                      alt={`${appTitle} icon`}
                      width={96}
                      height={96}
                      loading="eager"
                      fetchPriority="high"
                      decoding="async"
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

                  <div className="min-w-0 min-h-20 sm:min-h-24 flex flex-col justify-center gap-1 sm:gap-1.5">
                    {app.category?.trim() && (
                      <span className="inline-block text-[11px] sm:text-xs font-semibold uppercase tracking-wide text-[#7c3aed] leading-none">
                        {app.category}
                      </span>
                    )}
                    <h1 className="font-display text-xl sm:text-[28px] md:text-[32px] font-extrabold tracking-tight text-neutral-950 leading-[1.12] break-words">
                      {appTitle}
                    </h1>
                    {app.shortDescription?.trim() && (
                      <p className="text-xs sm:text-[15px] text-neutral-600 max-w-2xl leading-snug">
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

              {getAppDownloadLinks(app).some((btn) => isSafeLinkHref(btn.url)) && (
                <div className="mt-6 pt-5 border-t border-black/[0.06]">
                  <AppDownloadButtons app={app} align="left" />
                </div>
              )}
            </div>
          </section>

          {/* Main Content */}
          <section className="w-full py-8 sm:py-11 bg-white">
            <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
              {/* Play Store Style Media Strip: 1. Video -> 2. Feature Graphic (1024x500) -> 3. Screenshots */}
              {mediaItems.length > 0 && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-4">
                    <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-neutral-950">
                      Preview &amp; Screenshots
                    </h2>
                    <span className="font-mono text-xs text-neutral-500 tabular-nums">
                      {mediaItems.length} {mediaItems.length === 1 ? 'item' : 'items'}
                    </span>
                  </div>

                  <div className="flex items-stretch gap-4 overflow-x-auto pb-2 snap-x snap-mandatory [scrollbar-width:thin]">
                    {mediaItems.map((item, idx) => {
                      if (item.kind === 'video') {
                        return (
                          <button
                            key={`video-${idx}`}
                            type="button"
                            onClick={() => setLightboxIdx(idx)}
                            aria-label={`Play ${appTitle} promo video`}
                            className="group relative shrink-0 snap-start h-56 sm:h-64 aspect-video rounded-[20px] overflow-hidden border border-neutral-200/90 bg-neutral-950 hover:border-[#7c3aed]/60 hover:shadow-lg transition-[border-color] cursor-pointer p-0 text-left"
                          >
                            {item.poster ? (
                              <img
                                src={item.poster}
                                alt={`${appTitle} video preview`}
                                width={455}
                                height={256}
                                loading="eager"
                                decoding="async"
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover object-center opacity-85 group-hover:scale-[1.03] group-hover:opacity-95 transition-[transform,opacity] duration-300"
                              />
                            ) : (
                              <div
                                className="w-full h-full opacity-90"
                                style={{
                                  background: `linear-gradient(135deg, ${app.accentColor} 0%, #171717 100%)`,
                                }}
                              />
                            )}
                            <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/15 to-transparent flex items-center justify-center">
                              <span className="w-14 h-14 rounded-full bg-white/95 text-neutral-950 shadow-xl inline-flex items-center justify-center group-hover:scale-105 transition-transform">
                                <Play className="w-6 h-6 fill-current ml-0.5" />
                              </span>
                            </div>
                            <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/70 backdrop-blur-xs text-white text-[11px] font-semibold">
                              <Play className="w-3 h-3 fill-current" />
                              <span>Video</span>
                            </span>
                          </button>
                        );
                      }

                      if (item.kind === 'feature') {
                        return (
                          <button
                            key={`feature-${item.src}`}
                            type="button"
                            onClick={() => setLightboxIdx(idx)}
                            aria-label={`View ${appTitle} feature graphic`}
                            className="group relative shrink-0 snap-start h-56 sm:h-64 rounded-[20px] overflow-hidden border border-neutral-200/90 bg-neutral-100 hover:border-[#7c3aed]/60 hover:shadow-lg transition-[border-color] cursor-zoom-in p-0 leading-none"
                          >
                            <ResilientImage
                              src={item.thumb}
                              alt={`${appTitle} feature graphic`}
                              width={1024}
                              height={500}
                              loading="eager"
                              fetchPriority="high"
                              className="h-full w-auto max-w-[85vw] object-contain block group-hover:scale-[1.02] transition-transform duration-300"
                              fallbackClassName="w-72 h-full"
                            />
                            <span className="absolute bottom-3 left-3 inline-flex items-center px-2.5 py-1 rounded-lg bg-black/65 backdrop-blur-xs text-white text-[11px] font-semibold opacity-95 group-hover:opacity-100">
                              Feature
                            </span>
                          </button>
                        );
                      }

                      return (
                        <button
                          key={`${item.src}-${idx}`}
                          type="button"
                          onClick={() => setLightboxIdx(idx)}
                          aria-label={`View screenshot ${item.screenshotNumber}`}
                          className="group relative shrink-0 snap-start h-56 sm:h-64 rounded-[20px] overflow-hidden border border-neutral-200/90 bg-white hover:border-[#7c3aed]/50 hover:shadow-lg transition-[border-color] cursor-zoom-in p-0 leading-none"
                        >
                          <ResilientImage
                            src={item.thumb}
                            alt={`${appTitle} screenshot ${item.screenshotNumber}`}
                            width={400}
                            height={700}
                            className="h-full w-auto max-w-[min(85vw,520px)] object-contain block group-hover:scale-[1.02] transition-transform duration-300"
                            fallbackClassName="w-40 h-full"
                          />
                        </button>
                      );
                    })}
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
                      Official support and published policy pages for {appTitle}.
                    </p>

                    <div className="space-y-2.5">
                      {app.privacyEnabled && app.privacyPolicy?.trim() && (
                        <Link
                          to={`/apps/${app.slug}/${(app.privacySlug || 'privacy').trim().toLowerCase()}`}
                          className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-800 hover:border-neutral-300 hover:bg-neutral-50 transition-colors"
                        >
                          <span className="inline-flex items-center gap-2">
                            <ShieldCheck className="w-4 h-4 text-[#7c3aed]" />
                            <span>Privacy Policy</span>
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-neutral-400" />
                        </Link>
                      )}

                      {app.dataDeletionEnabled && app.dataDeletionInfo?.trim() && (
                        <Link
                          to={`/apps/${app.slug}/${(app.dataDeletionSlug || 'delete-account').trim().toLowerCase()}`}
                          className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-800 hover:border-neutral-300 hover:bg-neutral-50 transition-colors"
                        >
                          <span className="inline-flex items-center gap-2">
                            <Trash2 className="w-4 h-4 text-[#f58a4f]" />
                            <span>Account &amp; Data Deletion</span>
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-neutral-400" />
                        </Link>
                      )}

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
                                  src={optimizeAppIconUrl(rel.iconUrl, 40)}
                                  alt={`${relName} icon`}
                                  width={40}
                                  height={40}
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
                  <div className="grid grid-cols-1 min-[380px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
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

          {/* Full-Size Play Store Style Media Lightbox */}
          {lightboxIdx !== null && mediaItems[lightboxIdx] && (() => {
            const activeItem = mediaItems[lightboxIdx];
            return (
              <div
                role="dialog"
                aria-modal="true"
                aria-label={`${appTitle} ${activeItem.label}`}
                onClick={() => setLightboxIdx(null)}
                onTouchStart={(e) => {
                  const t = e.touches[0];
                  if (t) touchStartRef.current = { x: t.clientX, y: t.clientY };
                }}
                onTouchEnd={(e) => {
                  const start = touchStartRef.current;
                  touchStartRef.current = null;
                  const t = e.changedTouches[0];
                  if (!start || !t || mediaItems.length < 2) return;
                  const dx = t.clientX - start.x;
                  const dy = t.clientY - start.y;
                  if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.2) {
                    setLightboxIdx((prev) =>
                      prev === null
                        ? 0
                        : dx < 0
                          ? (prev + 1) % mediaItems.length
                          : (prev - 1 + mediaItems.length) % mediaItems.length,
                    );
                  }
                }}
                className="fixed inset-0 z-[80] bg-black/92 backdrop-blur-sm flex items-center justify-center p-2 sm:p-6 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))]"
              >
                <button
                  type="button"
                  onClick={() => setLightboxIdx(null)}
                  aria-label="Close media viewer"
                  className="absolute top-[max(0.75rem,env(safe-area-inset-top))] right-[max(0.75rem,env(safe-area-inset-right))] sm:top-5 sm:right-5 z-20 w-11 h-11 rounded-full bg-white/15 text-white hover:bg-white/25 inline-flex items-center justify-center cursor-pointer transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>

                {mediaItems.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setLightboxIdx((lightboxIdx - 1 + mediaItems.length) % mediaItems.length);
                    }}
                    aria-label="Previous item"
                    className="absolute left-[max(0.5rem,env(safe-area-inset-left))] sm:left-5 top-1/2 -translate-y-1/2 z-20 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white/15 text-white hover:bg-white/25 inline-flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                )}

                <div
                  onClick={(e) => e.stopPropagation()}
                  className="relative flex flex-col items-center justify-center gap-3 w-full max-w-[calc(100vw-5.75rem)] sm:max-w-[calc(100vw-8.5rem)] max-h-[calc(100dvh-2rem)]"
                >
                  {activeItem.kind === 'video' ? (
                    <div className="w-full max-w-5xl aspect-video rounded-2xl overflow-hidden bg-black shadow-2xl ring-1 ring-white/10">
                      {activeItem.embed.kind === 'direct' ? (
                        <video
                          key={activeItem.embed.embedUrl}
                          src={activeItem.embed.embedUrl}
                          controls
                          autoPlay
                          playsInline
                          className="w-full h-full object-contain bg-black"
                        />
                      ) : (
                        <iframe
                          key={activeItem.embed.embedUrl}
                          src={activeItem.embed.embedUrl}
                          title={`${appTitle} promo video`}
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                          allowFullScreen
                          className="w-full h-full border-0"
                        />
                      )}
                    </div>
                  ) : (
                    <img
                      src={activeItem.src}
                      alt={`${appTitle} ${activeItem.label}`}
                      width={1200}
                      height={900}
                      loading="eager"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="block max-h-[calc(100dvh-6rem)] max-w-full w-auto h-auto rounded-xl sm:rounded-2xl object-contain shadow-2xl select-none"
                    />
                  )}

                  <div className="inline-flex items-center gap-2.5 px-3 py-1 rounded-full bg-white/10 text-white/90 text-xs font-medium backdrop-blur-xs">
                    <span>{activeItem.label}</span>
                    <span className="text-white/40" aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {lightboxIdx + 1} / {mediaItems.length}
                    </span>
                  </div>
                </div>

                {mediaItems.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setLightboxIdx((lightboxIdx + 1) % mediaItems.length);
                    }}
                    aria-label="Next item"
                    className="absolute right-[max(0.5rem,env(safe-area-inset-right))] sm:right-5 top-1/2 -translate-y-1/2 z-20 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white/15 text-white hover:bg-white/25 inline-flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                )}
              </div>
            );
          })()}
        </>
      )}
    </SiteShell>
  );
}
