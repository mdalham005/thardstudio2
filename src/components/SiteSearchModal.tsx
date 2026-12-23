import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, FileText, Globe, Loader2, Search, Smartphone, Users, X } from 'lucide-react';
import { optimizeAppIconUrl } from '../lib/imageUrl.ts';
import { DynamicIcon } from './Icons.tsx';

interface SearchAppResult {
  id: number;
  name: string;
  slug: string;
  category: string;
  shortDescription: string;
  iconUrl: string | null;
  iconKey?: string | null;
  accentColor: string;
}

interface SearchPostResult {
  id: number;
  title: string;
  slug: string;
  category: string;
  excerpt: string;
  coverImage: string;
  parentSlug: string | null;
  tags: string[];
}

interface SearchPageResult {
  id: number;
  title: string;
  slug: string;
  subtitle: string;
}

interface SearchPayload {
  apps: SearchAppResult[];
  posts: SearchPostResult[];
  pages: SearchPageResult[];
}

interface FlatResultItem {
  key: string;
  href: string;
}

export function SiteSearchModal({
  open,
  onClose,
  brandName,
  appsVisible = true,
  blogVisible = true,
  aboutVisible = true,
}: {
  open: boolean;
  onClose: () => void;
  brandName: string;
  appsVisible?: boolean;
  blogVisible?: boolean;
  aboutVisible?: boolean;
}) {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchPayload>({ apps: [], posts: [], pages: [] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (!open) return;
    const prevFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setActiveIndex(0);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.clearTimeout(focusTimer);
      if (prevFocused && document.body.contains(prevFocused)) {
        prevFocused.focus();
      }
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setResults({ apps: [], posts: [], pages: [] });
      setLoading(false);
      setError(null);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    const timer = window.setTimeout(() => {
      fetch(`/api/public/search?q=${encodeURIComponent(trimmed)}`, {
        signal: controller.signal,
      })
        .then(async (res) => {
          if (!res.ok) throw new Error('Search is temporarily unavailable.');
          return (await res.json()) as SearchPayload;
        })
        .then((data) => {
          setResults({
            apps: data.apps || [],
            posts: data.posts || [],
            pages: data.pages || [],
          });
          setActiveIndex(0);
        })
        .catch((err) => {
          if (err?.name === 'AbortError') return;
          setError('Could not complete search. Please try again.');
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, open]);

  const flatItems = useMemo<FlatResultItem[]>(() => {
    const items: FlatResultItem[] = [];
    results.apps.forEach((a) => items.push({ key: `app-${a.id}`, href: `/apps/${a.slug}` }));
    results.posts.forEach((p) =>
      items.push({
        key: `post-${p.id}`,
        href: p.parentSlug ? `/${p.parentSlug}/${p.slug}` : `/blog/${p.slug}`,
      }),
    );
    results.pages.forEach((pg) => items.push({ key: `page-${pg.id}`, href: `/${pg.slug}` }));
    return items;
  }, [results]);

  const listContainerRef = useRef<HTMLDivElement | null>(null);

  const goTo = useCallback(
    (href: string) => {
      onClose();
      setQuery('');
      navigate(href);
    },
    [onClose, navigate],
  );

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (flatItems.length === 0) {
        if (e.key === 'Enter' && query.trim() && blogVisible) {
          e.preventDefault();
          goTo(`/blog?q=${encodeURIComponent(query.trim())}`);
        }
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (prev + 1) % flatItems.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) => (prev - 1 + flatItems.length) % flatItems.length);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const picked = flatItems[activeIndex];
        if (picked) goTo(picked.href);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, flatItems, activeIndex, query, blogVisible, onClose, goTo]);

  useEffect(() => {
    if (!open) return;
    const el = listContainerRef.current?.querySelector(`[data-search-idx="${activeIndex}"]`);
    if (el instanceof HTMLElement) {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [open, activeIndex]);

  if (!open) return null;

  const trimmed = query.trim();
  const hasAnyResult =
    results.apps.length > 0 || results.posts.length > 0 || results.pages.length > 0;
  let runningIdx = -1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Search ${brandName}`}
      className="fixed inset-0 z-[70] flex items-start justify-center pt-[max(1.5rem,env(safe-area-inset-top))] sm:pt-[12vh] pb-[max(1rem,env(safe-area-inset-bottom))] px-3 sm:px-4 bg-neutral-950/55 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl rounded-2xl bg-white border border-neutral-200 shadow-2xl overflow-hidden flex flex-col max-h-[82dvh]">
        {/* Search Input */}
        <div className="flex items-center gap-3 px-4 sm:px-5 py-3.5 border-b border-neutral-100">
          {loading ? (
            <Loader2 className="w-4 h-4 text-[#7c3aed] animate-spin shrink-0" />
          ) : (
            <Search className="w-4 h-4 text-neutral-400 shrink-0" />
          )}
          <input
            ref={inputRef}
            type="text"
            role="searchbox"
            enterKeyHint="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search apps, blog posts, or pages..."
            className="flex-1 min-w-0 text-sm sm:text-[15px] text-neutral-950 placeholder:text-neutral-400 outline-none bg-transparent"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              aria-label="Clear search query"
              className="p-1 rounded-lg text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-2 py-1 rounded-lg border border-neutral-200 text-[11px] font-semibold text-neutral-500 hover:text-neutral-800 hover:bg-neutral-50 cursor-pointer"
          >
            Esc
          </button>
        </div>

        {/* Results Body */}
        <div ref={listContainerRef} className="overflow-y-auto flex-1 p-3 sm:p-4 space-y-4">
          {!trimmed ? (
            <div className="py-4 px-2 space-y-4">
              <div className="text-xs text-neutral-500">
                Type a keyword, app name, or article title to search across {brandName}.
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {appsVisible && (
                  <button
                    type="button"
                    onClick={() => goTo('/apps')}
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-neutral-200 bg-neutral-50/70 hover:bg-[#fff0ea]/70 hover:border-[#f58a4f]/40 text-left transition-colors motion-reduce:transition-none cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-900">
                      <Smartphone className="w-3.5 h-3.5 text-[#7c3aed]" />
                      Browse apps
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-neutral-400" />
                  </button>
                )}
                {blogVisible && (
                  <button
                    type="button"
                    onClick={() => goTo('/blog')}
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-neutral-200 bg-neutral-50/70 hover:bg-[#fff0ea]/70 hover:border-[#f58a4f]/40 text-left transition-colors motion-reduce:transition-none cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-900">
                      <FileText className="w-3.5 h-3.5 text-[#f58a4f]" />
                      Explore blog
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-neutral-400" />
                  </button>
                )}
                {aboutVisible && (
                  <button
                    type="button"
                    onClick={() => goTo('/about')}
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-neutral-200 bg-neutral-50/70 hover:bg-[#fff0ea]/70 hover:border-[#f58a4f]/40 text-left transition-colors motion-reduce:transition-none cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-900">
                      <Users className="w-3.5 h-3.5 text-[#7c3aed]" />
                      About Us
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-neutral-400" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => goTo('/changelog')}
                  className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-neutral-200 bg-neutral-50/70 hover:bg-[#fff0ea]/70 hover:border-[#f58a4f]/40 text-left transition-colors motion-reduce:transition-none cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-900">
                    <Globe className="w-3.5 h-3.5 text-emerald-600" />
                    Changelog
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-neutral-400" />
                </button>
              </div>
            </div>
          ) : error ? (
            <div className="py-10 text-center text-xs text-rose-600">{error}</div>
          ) : !loading && !hasAnyResult ? (
            <div className="py-10 text-center space-y-3">
              <div className="text-sm font-semibold text-neutral-800">
                No matches found for &ldquo;{trimmed}&rdquo;
              </div>
              <p className="text-xs text-neutral-500">
                Try a shorter word, a tag name, or browse the blog archive.
              </p>
              {blogVisible && (
                <button
                  type="button"
                  onClick={() => goTo(`/blog?q=${encodeURIComponent(trimmed)}`)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 cursor-pointer"
                >
                  <span>Search in Blog</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ) : (
            <>
              {results.apps.length > 0 && (
                <section aria-label="Matching apps" className="space-y-1.5">
                  <div className="px-2 text-[11px] font-semibold text-neutral-500">
                    Apps
                  </div>
                  {results.apps.map((appItem) => {
                    runningIdx += 1;
                    const idx = runningIdx;
                    const isActive = activeIndex === idx;
                    return (
                      <button
                        key={`app-${appItem.id}`}
                        data-search-idx={idx}
                        type="button"
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => goTo(`/apps/${appItem.slug}`)}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                          isActive ? 'bg-violet-50/90' : 'hover:bg-neutral-50'
                        }`}
                      >
                        {appItem.iconUrl ? (
                          <img
                            src={optimizeAppIconUrl(appItem.iconUrl, 72)}
                            alt={appItem.name}
                            width={36}
                            height={36}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-9 h-9 rounded-xl object-cover ring-1 ring-black/[0.06] shrink-0"
                          />
                        ) : (
                          <span
                            className="w-9 h-9 rounded-xl text-white inline-flex items-center justify-center shrink-0"
                            style={{ backgroundColor: appItem.accentColor || '#7c3aed' }}
                          >
                            <DynamicIcon name={appItem.iconKey || 'Smartphone'} className="w-4 h-4" />
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-sm font-semibold text-neutral-950 truncate">
                              {appItem.name}
                            </span>
                            {appItem.category && (
                              <span className="text-[10px] font-semibold text-[#7c3aed] shrink-0">
                                {appItem.category}
                              </span>
                            )}
                          </div>
                          {appItem.shortDescription && (
                            <p className="text-xs text-neutral-500 truncate">
                              {appItem.shortDescription}
                            </p>
                          )}
                        </div>
                        <ArrowRight
                          className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                            isActive ? 'text-[#7c3aed] translate-x-0.5' : 'text-neutral-300'
                          }`}
                        />
                      </button>
                    );
                  })}
                </section>
              )}

              {results.posts.length > 0 && (
                <section aria-label="Matching blog posts" className="space-y-1.5">
                  <div className="px-2 text-[11px] font-semibold text-neutral-500">
                    Blog Posts
                  </div>
                  {results.posts.map((post) => {
                    runningIdx += 1;
                    const idx = runningIdx;
                    const isActive = activeIndex === idx;
                    const href = post.parentSlug ? `/${post.parentSlug}/${post.slug}` : `/blog/${post.slug}`;
                    return (
                      <button
                        key={`post-${post.id}`}
                        data-search-idx={idx}
                        type="button"
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => goTo(href)}
                        className={`w-full flex items-start gap-3 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                          isActive ? 'bg-violet-50/90' : 'hover:bg-neutral-50'
                        }`}
                      >
                        <span className="w-9 h-9 rounded-xl bg-orange-50 text-[#f58a4f] inline-flex items-center justify-center shrink-0 mt-0.5">
                          <FileText className="w-4 h-4" />
                        </span>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="text-sm font-semibold text-neutral-950 truncate">
                            {post.title}
                          </div>
                          <div className="text-[11px] text-neutral-500 truncate">
                            <span className="font-medium text-neutral-700">{post.category}</span>
                            {post.excerpt && (
                              <span className="text-neutral-500"> · {post.excerpt}</span>
                            )}
                          </div>
                        </div>
                        <ArrowRight
                          className={`w-3.5 h-3.5 shrink-0 mt-2.5 transition-transform ${
                            isActive ? 'text-[#7c3aed] translate-x-0.5' : 'text-neutral-300'
                          }`}
                        />
                      </button>
                    );
                  })}
                </section>
              )}

              {results.pages.length > 0 && (
                <section aria-label="Matching pages" className="space-y-1.5">
                  <div className="px-2 text-[11px] font-semibold text-neutral-500">
                    Pages
                  </div>
                  {results.pages.map((pg) => {
                    runningIdx += 1;
                    const idx = runningIdx;
                    const isActive = activeIndex === idx;
                    return (
                      <button
                        key={`page-${pg.id}`}
                        data-search-idx={idx}
                        type="button"
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => goTo(`/${pg.slug}`)}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                          isActive ? 'bg-violet-50/90' : 'hover:bg-neutral-50'
                        }`}
                      >
                        <span className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 inline-flex items-center justify-center shrink-0">
                          <Globe className="w-4 h-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold text-neutral-950 truncate">
                            {pg.title}
                          </div>
                          {pg.subtitle && (
                            <p className="text-xs text-neutral-500 truncate">{pg.subtitle}</p>
                          )}
                        </div>
                        <ArrowRight
                          className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                            isActive ? 'text-[#7c3aed] translate-x-0.5' : 'text-neutral-300'
                          }`}
                        />
                      </button>
                    );
                  })}
                </section>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-2.5 border-t border-neutral-100 bg-neutral-50/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-500">
          <div className="hidden sm:flex items-center gap-3">
            <span>
              <kbd className="px-1.5 py-0.5 rounded bg-white border border-neutral-200 font-mono text-[10px]">
                ↑↓
              </kbd>{' '}
              navigate
            </span>
            <span>
              <kbd className="px-1.5 py-0.5 rounded bg-white border border-neutral-200 font-mono text-[10px]">
                ↵
              </kbd>{' '}
              open
            </span>
          </div>
          {trimmed && blogVisible ? (
            <button
              type="button"
              onClick={() => goTo(`/blog?q=${encodeURIComponent(trimmed)}`)}
              className="inline-flex items-center gap-1 font-semibold text-[#7c3aed] hover:text-[#6d28d9] cursor-pointer ml-auto"
            >
              <span>See all blog results for &ldquo;{trimmed}&rdquo;</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          ) : (
            <span className="ml-auto hidden sm:inline">Shortcut: Ctrl+K / ⌘K</span>
          )}
        </div>
      </div>
    </div>
  );
}
