import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { BlogPostCard } from '../components/BlogPostCard.tsx';
import { HorizontalScrollStrip } from '../components/HorizontalScrollStrip.tsx';
import { SiteShell } from '../components/SiteShell.tsx';
import { applySeoHead } from '../lib/seoHead.ts';
import type { AppItem, BlogPost, CustomPage, PublicSiteData, SiteSettings } from '../types/cms.ts';

export function BlogListPage() {
  const [siteSettings, setSiteSettings] = useState<SiteSettings | null>(null);
  const [customPages, setCustomPages] = useState<CustomPage[]>([]);
  const [apps, setApps] = useState<AppItem[]>([]);
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [activeCategory, setActiveCategory] = useState('All');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 220);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    let active = true;
    fetch('/api/public/site')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: PublicSiteData | null) => {
        if (!active || !d) return;
        setSiteSettings(d.siteSettings);
        setCustomPages(d.customPages || []);
        setApps(d.apps || []);
        applySeoHead({
          title: `Blog — ${d.siteSettings.brandName}`,
          description:
            'Stories on mobile product design, everyday software craft, and updates across our app suite.',
          url: '/blog',
          type: 'website',
          siteName: d.siteSettings.brandName,
        });
      })
      .catch(() => {});

    fetch('/api/public/visit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: '/blog', referrer: document.referrer || null }),
    }).catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams({
      page: String(page),
      limit: '16',
    });
    if (activeCategory !== 'All') params.set('category', activeCategory);
    if (debouncedSearch) params.set('q', debouncedSearch);

    fetch(`/api/public/blog?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('Failed to load posts'))))
      .then((d) => {
        if (!active) return;
        setPosts(d.posts || []);
        setCategories(d.categories || []);
        setTotalPages(d.totalPages || 1);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [activeCategory, debouncedSearch, page]);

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
          Thard Studio Blog
        </h1>
        <p className="mt-3 text-base text-neutral-600 max-w-2xl leading-relaxed">
          Stories on mobile product design, everyday software craft, and updates across our app suite.
        </p>

        {/* Search + Interactive Category Filter Tabs */}
        <div className="mt-7 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="relative w-full md:max-w-sm shrink-0">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search articles..."
              aria-label="Search blog articles"
              className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-white border border-neutral-200/90 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-[#7c3aed] outline-none"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                aria-label="Clear search"
                className="p-1 rounded-lg text-neutral-400 hover:text-neutral-800 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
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
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[0, 1, 2].map((i) => (
              <div key={i} className="rounded-[20px] border border-neutral-100 h-80 bg-neutral-50 animate-pulse" />
            ))}
          </div>
        ) : posts.length === 0 ? (
          <div className="text-center py-16 border border-dashed border-neutral-200 rounded-2xl space-y-2">
            <p className="font-display text-lg font-semibold text-neutral-900">
              {debouncedSearch
                ? `No articles matching “${debouncedSearch}”`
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
          <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
            {posts.map((post) => (
              <BlogPostCard key={post.id} post={post} to={`/blog/${post.slug}`} headingTag="h2" />
            ))}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="mt-12 flex items-center justify-center gap-3">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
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
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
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
