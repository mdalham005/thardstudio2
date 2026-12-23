import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { trackPublicVisit } from '../lib/trackVisit.ts';
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { AutoPostAds, usePublicAds } from '../components/AdSlotView.tsx';
import { AppDownloadButtons } from '../components/AppsShowcaseSection.tsx';
import { BlogPostCard } from '../components/BlogPostCard.tsx';
import { HorizontalScrollStrip } from '../components/HorizontalScrollStrip.tsx';
import { DynamicIcon } from '../components/Icons.tsx';
import { ResilientImage } from '../components/ResilientImage.tsx';
import { RichContent } from '../components/RichContent.tsx';
import { ShareControl } from '../components/ShareControl.tsx';
import { BlogCardGridSkeleton, PublicPageSkeleton, ShimmerBar } from '../components/LoadingSkeleton.tsx';
import { SiteShell } from '../components/SiteShell.tsx';
import {
  extractPostMeta,
  getCoverMaxHeightClass,
  getCoverSizeClass,
} from '../lib/postBlocks.ts';
import { optimizeAppIconUrl } from '../lib/imageUrl.ts';
import { getPublicSiteData, peekPublicSiteData } from '../lib/publicSiteCache.ts';
import { applySeoHead } from '../lib/seoHead.ts';
import { buildBlogCollectionJsonLdGraph } from '../lib/structuredData.ts';
import { NotFoundContent } from './NotFoundPage.tsx';
import type { AppItem, BlogPost, CustomPage, SiteSettings } from '../types/cms.ts';

export function CustomPageView() {
  const { slug } = useParams<{ slug: string }>();
  const [initialData] = useState(() => peekPublicSiteData());
  const [siteSettings, setSiteSettings] = useState<SiteSettings | null>(() => initialData?.siteSettings ?? null);
  const [customPages, setCustomPages] = useState<CustomPage[]>(() => initialData?.customPages || []);
  const [apps, setApps] = useState<AppItem[]>(() => initialData?.apps || []);
  const [pageData, setPageData] = useState<CustomPage | null>(null);
  const [linkedApp, setLinkedApp] = useState<AppItem | null>(null);
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [activeCategory, setActiveCategory] = useState('All');
  const [pageNum, setPageNum] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const { ads: publicAds } = usePublicAds();
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    setPageData(null);
    setLinkedApp(null);
    setPosts([]);
    setCategories([]);
    setActiveCategory('All');
    setPageNum(1);
  }, [slug]);

  useEffect(() => {
    if (initialData) return;
    let active = true;
    getPublicSiteData()
      .then((d) => {
        if (!active) return;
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

    const params = new URLSearchParams({
      page: String(pageNum),
      limit: '16',
    });
    if (activeCategory !== 'All') params.set('category', activeCategory);

    fetch(`/api/public/pages/${encodeURIComponent(slug)}?${params.toString()}`)
      .then(async (res) => {
        if (res.status === 404) {
          if (active) setNotFound(true);
          return null;
        }
        if (!res.ok) throw new Error('Failed to load page');
        return (await res.json()) as {
          page: CustomPage;
          linkedApp?: AppItem | null;
          posts: BlogPost[];
          categories: string[];
          totalPages: number;
        };
      })
      .then((d) => {
        if (!active || !d) return;
        setPageData(d.page);
        setLinkedApp(d.linkedApp || null);
        setPosts(d.posts || []);
        setCategories(d.categories || []);
        setTotalPages(d.totalPages || 1);
      })
      .catch(() => {
        if (active) setNotFound(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    trackPublicVisit(`/${slug}`);

    return () => {
      active = false;
    };
  }, [slug, activeCategory, pageNum]);

  useEffect(() => {
    if (!pageData) return;
    const brandName = siteSettings?.brandName || 'Thard Studio';
    const title = pageData.seoTitle || pageData.title;
    const description = pageData.seoDescription || pageData.subtitle;
    const origin = window.location.origin;
    const pageUrl = `${origin}/${encodeURIComponent(pageData.slug)}`;
    applySeoHead({
      title,
      description,
      image: pageData.coverImage || siteSettings?.logoUrl || undefined,
      imageAlt: pageData.title,
      url: `/${pageData.slug}`,
      type: 'website',
      siteName: brandName,
      jsonLd: buildBlogCollectionJsonLdGraph({
        origin,
        siteName: brandName,
        title,
        description,
        pageUrl,
        posts: posts.map((p) => ({
          slug: p.slug,
          title: p.title,
          excerpt: p.excerpt,
          parentSlug: pageData.slug,
        })),
        breadcrumbName: pageData.title,
      }),
    });
  }, [pageData, siteSettings, posts]);

  if (!siteSettings) {
    return <PublicPageSkeleton variant="detail" />;
  }

  const isMissing = !loading && (notFound || !pageData);
  const pageMeta = pageData ? extractPostMeta(pageData.body || '') : null;
  const pageAllowsAutoAds =
    pageMeta ? pageMeta.showAds !== false && pageMeta.showAutoAds !== false : true;
  const hasAutoTopAds =
    pageAllowsAutoAds && publicAds.some((a) => a.placement === 'post_top' && a.enabled && a.code.trim().length > 0);
  const hasAutoBottomAds =
    pageAllowsAutoAds && publicAds.some((a) => a.placement === 'post_bottom' && a.enabled && a.code.trim().length > 0);

  return (
    <SiteShell
      siteSettings={siteSettings}
      customPages={customPages}
      apps={apps}
      heroBgHeader={isMissing}
    >
      {loading && !pageData ? (
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6" aria-busy="true">
          <div className="skeleton-card rounded-3xl p-6 sm:p-8 space-y-3">
            <ShimmerBar warm className="h-4 w-24 rounded-md" />
            <ShimmerBar className="h-9 w-1/2 rounded-xl" />
            <ShimmerBar className="h-4 w-2/3 rounded-md" />
          </div>
          <BlogCardGridSkeleton count={4} />
        </div>
      ) : isMissing || !pageData ? (
        <NotFoundContent
          brandName={siteSettings.brandName}
          description="The page you requested does not exist, has moved, or is currently in draft."
          appsVisible={siteSettings.appsVisible !== false}
          blogVisible={siteSettings.blogVisible !== false}
        />
      ) : (
        <>
          <section className="relative z-30 w-full py-8 sm:py-10 bg-[#fff0ea]/70 border-b border-neutral-100">
            <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="flex items-center justify-between gap-4 mb-5">
                <Link
                  to="/"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-600 hover:text-neutral-950"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to home</span>
                </Link>

                <ShareControl
                  title={pageData.title}
                  text={pageData.seoDescription || pageData.subtitle}
                  align="right"
                />
              </div>

              <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-neutral-950 text-left leading-[1.1]">
                {pageData.title}
              </h1>

              {linkedApp && (
                <div className="mt-6 rounded-[20px] border border-neutral-200/90 bg-white p-4 sm:p-5 shadow-xs space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      {linkedApp.iconUrl ? (
                        <img
                          src={optimizeAppIconUrl(linkedApp.iconUrl, 48)}
                          alt={`${linkedApp.name || linkedApp.slug} icon`}
                          width={48}
                          height={48}
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="w-12 h-12 rounded-2xl object-cover shrink-0 ring-1 ring-black/[0.05] shadow-[0_6px_16px_-4px_rgba(17,24,39,0.22)]"
                        />
                      ) : (
                        <span
                          className="w-12 h-12 rounded-2xl text-white inline-flex items-center justify-center shrink-0 ring-1 ring-black/[0.05] shadow-[0_6px_16px_-4px_rgba(17,24,39,0.22)]"
                          style={{ backgroundColor: linkedApp.accentColor }}
                        >
                          <DynamicIcon name={linkedApp.iconKey} className="w-6 h-6" />
                        </span>
                      )}
                      <div className="min-w-0">
                        <div className="font-display text-lg font-bold text-neutral-950 truncate">
                          {linkedApp.name || linkedApp.slug}
                        </div>
                        {linkedApp.category?.trim() && (
                          <div className="text-xs font-medium text-neutral-500 truncate">
                            {linkedApp.category}
                          </div>
                        )}
                      </div>
                    </div>

                    <Link
                      to={`/apps/${linkedApp.slug}`}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7c3aed] hover:text-[#f58a4f] transition-colors shrink-0"
                    >
                      <span>App details &amp; screenshots</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>

                  <AppDownloadButtons app={linkedApp} align="left" />
                </div>
              )}

              {categories.length > 0 && (
                <div className="mt-8 flex justify-start">
                  <HorizontalScrollStrip
                    pill
                    fadeColor="#ffffff"
                    innerClassName="gap-1.5"
                    ariaLabel="Page categories"
                  >
                    {['All', ...categories].map((cat) => {
                      const active = activeCategory === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => {
                            setActiveCategory(cat);
                            setPageNum(1);
                          }}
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
                </div>
              )}
            </div>
          </section>

          {(pageData.coverImage || pageData.body?.trim() || hasAutoTopAds || hasAutoBottomAds) && (
            <section className="relative z-0 w-full pt-8 pb-2 bg-white">
              <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
                {pageData.coverImage && (
                  <div
                    className={`w-fit max-w-full ${getCoverSizeClass(pageData.coverSize)} mx-auto rounded-[22px] overflow-hidden border border-neutral-200/80 bg-white shadow-sm`}
                  >
                    <ResilientImage
                      src={pageData.coverImage}
                      alt={pageData.title}
                      width={1200}
                      height={675}
                      loading="eager"
                      fetchPriority="high"
                      className={`block w-auto max-w-full h-auto ${getCoverMaxHeightClass(pageData.coverSize)}`}
                      fallbackClassName="w-80 sm:w-[440px] aspect-[16/9]"
                    />
                  </div>
                )}
                {hasAutoTopAds && <AutoPostAds placement="post_top" />}
                {pageData.body?.trim() && <RichContent content={pageData.body} />}
                {hasAutoBottomAds && <AutoPostAds placement="post_bottom" />}
              </div>
            </section>
          )}

          <section className="relative z-0 w-full py-8 sm:py-10 bg-white">
            <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
            {loading ? (
              <BlogCardGridSkeleton count={4} />
            ) : posts.length === 0 ? (
              <div className="text-center py-14 border border-dashed border-neutral-200 rounded-2xl">
                <p className="font-display text-lg font-semibold text-neutral-900">
                  No posts published on this page yet
                </p>
                {activeCategory !== 'All' && (
                  <button
                    type="button"
                    onClick={() => setActiveCategory('All')}
                    className="mt-4 px-4 py-2 rounded-xl bg-neutral-950 text-white text-xs font-semibold cursor-pointer"
                  >
                    Show all posts
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 min-[380px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                {posts.map((post) => (
                  <BlogPostCard
                    key={post.id}
                    post={post}
                    to={`/${pageData.slug}/${post.slug}`}
                    headingTag="h2"
                  />
                ))}
              </div>
            )}

            {totalPages > 1 && (
              <div className="mt-12 flex items-center justify-center gap-3">
                <button
                  type="button"
                  disabled={pageNum <= 1}
                  onClick={() => setPageNum((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-neutral-200 text-xs font-semibold text-neutral-800 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Previous</span>
                </button>
                <span className="font-mono text-xs text-neutral-600 tabular-nums">
                  Page {pageNum} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={pageNum >= totalPages}
                  onClick={() => setPageNum((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-neutral-200 text-xs font-semibold text-neutral-800 disabled:opacity-40 cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
            </div>
          </section>
        </>
      )}
    </SiteShell>
  );
}
