import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, ChevronLeft, ChevronRight, RefreshCw, Search, X } from 'lucide-react';
import { resolveAppDetailHref } from '../components/AppsShowcaseSection.tsx';
import { BlogPostCard } from '../components/BlogPostCard.tsx';
import { HorizontalScrollStrip } from '../components/HorizontalScrollStrip.tsx';
import { DynamicIcon } from '../components/Icons.tsx';
import { BlogCardGridSkeleton, PublicPageSkeleton } from '../components/LoadingSkeleton.tsx';
import { SiteShell } from '../components/SiteShell.tsx';
import { optimizeAppIconUrl } from '../lib/imageUrl.ts';
import { getPublicSiteData, peekPublicSiteData } from '../lib/publicSiteCache.ts';
import { applySeoHead } from '../lib/seoHead.ts';
import { buildBlogCollectionJsonLdGraph } from '../lib/structuredData.ts';
import { trackPublicVisit } from '../lib/trackVisit.ts';
import type { AppItem, BlogPost, CustomPage, SiteSettings } from '../types/cms.ts';

export function BlogListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlQuery = searchParams.get('q') || '';
  const urlTag = searchParams.get('tag') || '';
  const urlCategory = searchParams.get('category') || 'All';

  const [initialData] = useState(() => peekPublicSiteData());
  const [siteSettings, setSiteSettings] = useState<SiteSettings | null>(() => initialData?.siteSettings ?? null);
  const [customPages, setCustomPages] = useState<CustomPage[]>(() => initialData?.customPages || []);
  const [apps, setApps] = useState<AppItem[]>(() => initialData?.apps || []);
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [matchedApps, setMatchedApps] = useState<AppItem[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [activeCategory, setActiveCategory] = useState(urlCategory);
  const [activeTag, setActiveTag] = useState(urlTag);
  const [searchInput, setSearchInput] = useState(urlQuery);
  const [debouncedSearch, setDebouncedSearch] = useState(urlQuery.trim());
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const prevFilterKeyRef = useRef(`${urlQuery.trim()}|${urlTag}|${urlCategory}`);

  useEffect(() => {
    setSearchInput(urlQuery);
    setDebouncedSearch(urlQuery.trim());
    setActiveTag(urlTag);
    setActiveCategory(urlCategory);
  }, [urlQuery, urlTag, urlCategory]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      const next = searchInput.trim();
      const nextKey = `${next}|${activeTag}|${activeCategory}`;
      if (nextKey !== prevFilterKeyRef.current) {
        prevFilterKeyRef.current = nextKey;
        setPage(1);
      }
      setDebouncedSearch(next);
      const nextParams = new URLSearchParams(searchParams);
      if (next) nextParams.set('q', next);
      else nextParams.delete('q');
      if (activeTag) nextParams.set('tag', activeTag);
      else nextParams.delete('tag');
      if (activeCategory && activeCategory !== 'All') nextParams.set('category', activeCategory);
      else nextParams.delete('category');
      if (nextParams.toString() !== searchParams.toString()) {
        setSearchParams(nextParams, { replace: true });
      }
    }, 220);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput, activeTag, activeCategory]);

  useEffect(() => {
    let active = true;
    if (!initialData) {
      getPublicSiteData()
        .then((d) => {
          if (!active || !d) return;
          setSiteSettings(d.siteSettings);
          setCustomPages(d.customPages || []);
          setApps(d.apps || []);
        })
        .catch(() => {});
    }

    trackPublicVisit('/blog');

    return () => {
      active = false;
    };
  }, [initialData]);

  useEffect(() => {
    if (!siteSettings) return;
    const title = `Blog — ${siteSettings.brandName}`;
    const desc =
      'Stories on mobile product design, everyday software craft, and updates across our app suite.';
    const origin = window.location.origin;
    applySeoHead({
      title,
      description: desc,
      image: siteSettings.logoUrl || undefined,
      imageAlt: title,
      url: '/blog',
      type: 'website',
      siteName: siteSettings.brandName,
      jsonLd: buildBlogCollectionJsonLdGraph({
        origin,
        siteName: siteSettings.brandName,
        title,
        description: desc,
        pageUrl: `${origin}/blog`,
        posts: posts.map((p) => ({
          slug: p.slug,
          title: p.title,
          excerpt: p.excerpt,
          parentSlug: p.parentSlug || null,
        })),
        breadcrumbName: 'Blog',
      }),
    });
  }, [siteSettings, posts]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);
    const params = new URLSearchParams({
      page: String(page),
      limit: '16',
    });
    if (activeCategory !== 'All') params.set('category', activeCategory);
    if (activeTag) params.set('tag', activeTag);
    if (debouncedSearch) params.set('q', debouncedSearch);

    fetch(`/api/public/blog?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('Failed to load articles'))))
      .then((d) => {
        if (!active) return;
        setPosts(d.posts || []);
        setMatchedApps(d.matchedApps || []);
        setCategories(d.categories || []);
        setTotal(Number(d.total || 0));
        setTotalPages(d.totalPages || 1);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Unable to load articles right now.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [activeCategory, activeTag, debouncedSearch, page, reloadKey]);

  if (!siteSettings) {
    return <PublicPageSkeleton variant="listing" />;
  }

  const isFiltered = Boolean(debouncedSearch) || Boolean(activeTag) || activeCategory !== 'All';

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
          <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-neutral-950">
            {siteSettings.brandName} Blog
          </h1>
          <p className="mt-3 text-base text-neutral-600 max-w-2xl leading-relaxed">
            Stories on mobile product design, everyday software craft, and updates across our app suite.
          </p>

          {/* Search + Interactive Category Filter Tabs */}
          <div className="mt-7 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="relative w-full md:max-w-sm shrink-0">
              <Search className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                role="searchbox"
                enterKeyHint="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search articles, topics, or apps..."
                aria-label="Search blog articles"
                className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-white border border-neutral-300 text-sm text-neutral-950 placeholder:text-neutral-500 focus:border-[#7c3aed] outline-none shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput('')}
                  aria-label="Clear search"
                  className="p-1 rounded-lg text-neutral-500 hover:text-neutral-900 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <HorizontalScrollStrip
              pill
              fadeColor="#ffffff"
              className="min-w-0 flex-1"
              innerClassName="gap-1.5"
              ariaLabel="Blog categories"
            >
              {['All', ...categories].map((cat) => {
                const active = activeCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setActiveCategory(cat);
                      setPage(1);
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
        </div>
      </section>

      <section className="w-full py-8 sm:py-10 bg-white">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          {/* Active Search Result Count */}
          {!loading && !loadError && isFiltered && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-600">
              <div className="flex flex-wrap items-center gap-2">
                <span>
                  Found <strong className="text-neutral-950">{total}</strong>{' '}
                  {total === 1 ? 'article' : 'articles'}
                  {debouncedSearch ? ` matching “${debouncedSearch}”` : ''}
                  {activeCategory !== 'All' ? ` in ${activeCategory}` : ''}
                  {matchedApps.length > 0
                    ? ` and ${matchedApps.length} matching ${matchedApps.length === 1 ? 'app' : 'apps'}`
                    : ''}
                </span>
                {activeTag && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTag('');
                      setPage(1);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#7c3aed]/10 text-[#7c3aed] font-semibold hover:bg-[#7c3aed]/20 transition-colors cursor-pointer"
                    aria-label={`Remove tag filter ${activeTag}`}
                  >
                    <span>#{activeTag}</span>
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setActiveTag('');
                  setActiveCategory('All');
                  setPage(1);
                }}
                className="font-semibold text-[#7c3aed] hover:underline cursor-pointer"
              >
                Reset filters
              </button>
            </div>
          )}

          {/* Matching Apps (when searching) */}
          {!loading && debouncedSearch && matchedApps.length > 0 && (
            <div className="space-y-3">
              <h2 className="font-display text-xs font-bold uppercase tracking-wider text-neutral-500">
                Matching Apps
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {matchedApps.map((app) => (
                  <Link
                    key={app.id}
                    to={resolveAppDetailHref(app, customPages)}
                    className="flex items-center gap-3 p-3.5 rounded-2xl border border-neutral-200 bg-white hover:border-[#7c3aed]/50 transition-colors"
                  >
                    {app.iconUrl ? (
                      <img
                        src={optimizeAppIconUrl(app.iconUrl, 40)}
                        alt={app.name}
                        width={40}
                        height={40}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-xl object-cover shrink-0 border border-neutral-100"
                      />
                    ) : (
                      <span
                        className="w-10 h-10 rounded-xl text-white flex items-center justify-center shrink-0"
                        style={{ backgroundColor: app.accentColor || '#7c3aed' }}
                      >
                        <DynamicIcon name={app.iconKey} className="w-5 h-5" />
                      </span>
                    )}
                    <div className="min-w-0">
                      <div className="font-display text-sm font-bold text-neutral-950 truncate">
                        {app.name}
                      </div>
                      <div className="text-[11px] text-neutral-500 truncate">{app.category}</div>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {loading ? (
            <BlogCardGridSkeleton count={4} />
          ) : loadError ? (
            <div className="rounded-2xl border border-red-200 bg-red-50/80 p-8 text-center space-y-3">
              <AlertCircle className="w-7 h-7 text-red-500 mx-auto" />
              <p className="text-sm font-semibold text-red-800">{loadError}</p>
              <button
                type="button"
                onClick={() => setReloadKey((k) => k + 1)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-red-200 text-xs font-semibold text-red-700 hover:bg-red-100/60 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
            </div>
          ) : posts.length === 0 ? (
            <div className="text-center py-16 border border-dashed border-neutral-200 rounded-2xl space-y-2">
              <p className="font-display text-lg font-semibold text-neutral-900">
                {debouncedSearch
                  ? `No articles matching “${debouncedSearch}”`
                  : activeTag
                    ? `No articles tagged #${activeTag}`
                    : 'No articles in this category yet'}
              </p>
              <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
                {debouncedSearch && (
                  <button
                    type="button"
                    onClick={() => setSearchInput('')}
                    className="px-4 py-2 rounded-xl border border-neutral-200 text-xs font-semibold text-neutral-800 cursor-pointer"
                  >
                    Clear search
                  </button>
                )}
                {activeTag && (
                  <button
                    type="button"
                    onClick={() => setActiveTag('')}
                    className="px-4 py-2 rounded-xl border border-neutral-200 text-xs font-semibold text-neutral-800 cursor-pointer"
                  >
                    Clear tag
                  </button>
                )}
                {activeCategory !== 'All' && (
                  <button
                    type="button"
                    onClick={() => setActiveCategory('All')}
                    className="px-4 py-2 rounded-xl bg-neutral-950 text-white text-xs font-semibold cursor-pointer"
                  >
                    Show all articles
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 min-[380px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
              {posts.map((post) => (
                <BlogPostCard
                  key={post.id}
                  post={post}
                  to={post.parentSlug ? `/${post.parentSlug}/${post.slug}` : `/blog/${post.slug}`}
                  headingTag="h2"
                />
              ))}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="mt-12 flex items-center justify-center gap-3">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => {
                  setPage((p) => Math.max(1, p - 1));
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-neutral-200 text-xs font-semibold text-neutral-800 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Previous</span>
              </button>
              <span className="font-mono text-xs text-neutral-600 tabular-nums">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => {
                  setPage((p) => Math.min(totalPages, p + 1));
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-neutral-200 text-xs font-semibold text-neutral-800 disabled:opacity-40 cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </section>
    </SiteShell>
  );
}
