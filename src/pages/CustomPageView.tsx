import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { ResilientImage } from '../components/ResilientImage.tsx';
import { RichContent } from '../components/RichContent.tsx';
import { SiteShell } from '../components/SiteShell.tsx';
import { extractPostMeta } from '../lib/postBlocks.ts';
import { applySeoHead } from '../lib/seoHead.ts';
import { NotFoundContent } from './NotFoundPage.tsx';
import type { AppItem, BlogPost, CustomPage, PublicSiteData, SiteSettings } from '../types/cms.ts';

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function CustomPageView() {
  const { slug } = useParams<{ slug: string }>();
  const [siteSettings, setSiteSettings] = useState<SiteSettings | null>(null);
  const [customPages, setCustomPages] = useState<CustomPage[]>([]);
  const [apps, setApps] = useState<AppItem[]>([]);
  const [pageData, setPageData] = useState<CustomPage | null>(null);
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [activeCategory, setActiveCategory] = useState('All');
  const [pageNum, setPageNum] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    setPageData(null);
    setPosts([]);
    setCategories([]);
    setActiveCategory('All');
    setPageNum(1);
  }, [slug]);

  useEffect(() => {
    let active = true;
    fetch('/api/public/site')
      .then((r) => r.json())
      .then((d: PublicSiteData) => {
        if (!active) return;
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

    const params = new URLSearchParams({
      page: String(pageNum),
      limit: '6',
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
          posts: BlogPost[];
          categories: string[];
          totalPages: number;
        };
      })
      .then((d) => {
        if (!active || !d) return;
        setPageData(d.page);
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

    fetch('/api/public/visit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: `/${slug}`, referrer: document.referrer || null }),
    }).catch(() => {});

    return () => {
      active = false;
    };
  }, [slug, activeCategory, pageNum]);

  useEffect(() => {
    if (!pageData) return;
    applySeoHead({
      title: pageData.seoTitle || pageData.title,
      description: pageData.seoDescription || pageData.subtitle,
      image: pageData.coverImage || undefined,
      url: `/${pageData.slug}`,
      type: 'website',
      siteName: siteSettings?.brandName || 'Thard Studio',
    });
  }, [pageData, siteSettings]);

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

  const isMissing = !loading && (notFound || !pageData);

  return (
    <SiteShell
      siteSettings={siteSettings}
      customPages={customPages}
      apps={apps}
      heroBgHeader={isMissing}
    >
      {loading && !pageData ? (
        <div className="px-6 sm:px-10 py-16 space-y-6 animate-pulse">
          <div className="h-10 bg-neutral-100 rounded-xl w-1/2" />
          <div className="h-5 bg-neutral-100 rounded-xl w-2/3" />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-6">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-72 bg-neutral-100 rounded-[20px]" />
            ))}
          </div>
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
          <section className="w-full py-8 sm:py-10 bg-[#fff0ea]/70 border-b border-neutral-100">
            <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-600 hover:text-neutral-950 mb-4"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to home</span>
            </Link>

            <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-neutral-950 text-balance">
              {pageData.title}
            </h1>
            <p className="mt-3 text-base text-neutral-600 max-w-2xl leading-relaxed">
              {pageData.subtitle}
            </p>

            {categories.length > 0 && (
              <div className="mt-8 inline-flex flex-wrap items-center gap-1.5 p-1.5 bg-white/90 border border-neutral-200/80 rounded-xl">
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
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-neutral-950 text-white shadow-xs'
                          : 'text-neutral-600 hover:text-neutral-950'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            )}
            </div>
          </section>

          {(pageData.coverImage || pageData.body?.trim()) && (
            <section className="w-full pt-8 pb-2 bg-white">
              <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
              <div className="max-w-3xl space-y-8">
                {pageData.coverImage && (
                  <div className="aspect-[16/9] w-full rounded-[22px] overflow-hidden border border-neutral-200/80 bg-neutral-100">
                    <ResilientImage
                      src={pageData.coverImage}
                      alt={pageData.title}
                      className="w-full h-full object-cover"
                      fallbackClassName="w-full h-full"
                    />
                  </div>
                )}
                {pageData.body?.trim() && <RichContent content={pageData.body} />}
              </div>
              </div>
            </section>
          )}

          <section className="w-full py-8 sm:py-10 bg-white">
            <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="rounded-[20px] border border-neutral-100 h-80 bg-neutral-50 animate-pulse"
                  />
                ))}
              </div>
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
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {posts.map((post) => {
                  const postMeta = extractPostMeta(post.content);
                  return (
                    <Link
                      key={post.id}
                      to={`/${pageData.slug}/${post.slug}`}
                      className="group rounded-[20px] border border-neutral-200/90 bg-white overflow-hidden hover:border-neutral-300 hover:shadow-[0_14px_34px_-16px_rgba(17,24,39,0.16)] transition-all flex flex-col"
                    >
                      <div className="aspect-[4/3] w-full overflow-hidden bg-neutral-100">
                        <ResilientImage
                          src={post.coverImage}
                          alt={postMeta.coverAlt || post.title}
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                          fallbackClassName="w-full h-full"
                        />
                      </div>
                      <div className="p-4 sm:p-5 flex flex-col flex-1 justify-between">
                        <div>
                          <h2 className="font-display text-lg font-bold tracking-tight text-neutral-950 group-hover:text-[#7c3aed] transition-colors mb-1.5">
                            {post.title}
                          </h2>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 mb-2.5">
                            <span className="font-medium text-neutral-700">{post.category}</span>
                            <span aria-hidden="true">·</span>
                            <time dateTime={post.publishedAt}>{formatDate(post.publishedAt)}</time>
                            {postMeta.showLabelsPublic &&
                              postMeta.labels.slice(0, 2).map((label) => (
                                <span
                                  key={label}
                                  className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#7c3aed]/10 text-[#7c3aed] text-[11px] font-semibold"
                                >
                                  {label}
                                </span>
                              ))}
                          </div>
                          {postMeta.showExcerptPublic !== false && post.excerpt?.trim() && (
                            <p className="text-sm text-neutral-600 leading-relaxed line-clamp-3">
                              {post.excerpt}
                            </p>
                          )}
                        </div>
                        <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#7c3aed]">
                          <span>Read post</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </Link>
                  );
                })}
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
