import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { trackPublicVisit } from '../lib/trackVisit.ts';
import { ArrowLeft, ArrowRight, ArrowUp, Clock, ListOrdered } from 'lucide-react';
import { AutoPostAds } from '../components/AdSlotView.tsx';
import { AppDownloadButtons, resolveAppDetailHref } from '../components/AppsShowcaseSection.tsx';
import { DynamicIcon } from '../components/Icons.tsx';
import { ResilientImage } from '../components/ResilientImage.tsx';
import { Reveal } from '../components/Reveal.tsx';
import { RichContent, RichMarkdown } from '../components/RichContent.tsx';
import { ShareControl } from '../components/ShareControl.tsx';
import { PublicPageSkeleton, ShimmerBar } from '../components/LoadingSkeleton.tsx';
import { SiteShell } from '../components/SiteShell.tsx';
import {
  DEFAULT_PAGE_STYLE,
  extractContentHeadings,
  extractPlainSummary,
  extractPostMeta,
  extractSchemaFaqs,
  extractVisibleFaqs,
  getCoverAspectClass,
  getCoverSizeClass,
  parsePostDocument,
} from '../lib/postBlocks.ts';
import { optimizeAppIconUrl } from '../lib/imageUrl.ts';
import { getPublicSiteData, peekPublicSiteData } from '../lib/publicSiteCache.ts';
import { applySeoHead } from '../lib/seoHead.ts';
import { NotFoundContent } from './NotFoundPage.tsx';
import type { AppItem, BlogPost, CustomPage, SiteSettings } from '../types/cms.ts';

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

function estimateReadingMinutes(content: string): number {
  const text = extractPlainSummary(content);
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

export function BlogDetailPage() {
  const { pageSlug, slug } = useParams<{ pageSlug?: string; slug: string }>();
  const [initialData] = useState(() => peekPublicSiteData());
  const [siteSettings, setSiteSettings] = useState<SiteSettings | null>(() => initialData?.siteSettings ?? null);
  const [customPages, setCustomPages] = useState<CustomPage[]>(() => initialData?.customPages || []);
  const [apps, setApps] = useState<AppItem[]>(() => initialData?.apps || []);
  const [parentPage, setParentPage] = useState<CustomPage | null>(null);
  const [linkedApp, setLinkedApp] = useState<AppItem | null>(null);
  const [post, setPost] = useState<BlogPost | null>(null);
  const [related, setRelated] = useState<BlogPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [readProgress, setReadProgress] = useState(0);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [activeHeadingId, setActiveHeadingId] = useState<string>('');
  const [pastInlineToc, setPastInlineToc] = useState(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(null);
  const articleRef = useRef<HTMLElement | null>(null);
  const inlineTocRef = useRef<HTMLElement | null>(null);

  const tocHeadings = useMemo(
    () => (post ? extractContentHeadings(post.content) : []),
    [post],
  );

  useEffect(() => {
    if (!post) {
      setReadProgress(0);
      setShowBackToTop(false);
      setActiveHeadingId('');
      setPastInlineToc(false);
      return;
    }
    let rafId = 0;
    const updateScrollState = () => {
      const el = articleRef.current;
      setShowBackToTop(window.scrollY > 400);
      if (el) {
        const rect = el.getBoundingClientRect();
        const totalScrollable = Math.max(1, el.offsetHeight - window.innerHeight);
        const passed = Math.max(0, -rect.top);
        const pct = Math.min(100, Math.max(0, Math.round((passed / totalScrollable) * 100)));
        setReadProgress(pct);
      }

      if (inlineTocRef.current) {
        const tocRect = inlineTocRef.current.getBoundingClientRect();
        setPastInlineToc(tocRect.bottom < 80);
      } else {
        setPastInlineToc(window.scrollY > 360);
      }

      if (tocHeadings.length > 0) {
        let currentId = tocHeadings[0].id;
        for (const item of tocHeadings) {
          const hEl = document.getElementById(item.id);
          if (!hEl) continue;
          const top = hEl.getBoundingClientRect().top;
          if (top <= 145) {
            currentId = item.id;
          } else {
            break;
          }
        }
        setActiveHeadingId(currentId);
      } else {
        setActiveHeadingId('');
      }
    };

    const scheduleUpdate = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        updateScrollState();
      });
    };

    updateScrollState();
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
    };
  }, [post, tocHeadings]);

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
    setAvatarFailed(false);
    setOpenFaqIdx(null);
    setPost(null);
    setParentPage(null);
    setLinkedApp(null);
    setRelated([]);

    fetch(`/api/public/blog/${encodeURIComponent(slug)}`)
      .then(async (res) => {
        if (res.status === 404) {
          if (active) setNotFound(true);
          return null;
        }
        if (!res.ok) throw new Error('Failed to load article');
        return (await res.json()) as {
          post: BlogPost;
          page: CustomPage | null;
          linkedApp?: AppItem | null;
          relatedPosts: BlogPost[];
        };
      })
      .then((d) => {
        if (!active || !d) return;
        if (pageSlug && (!d.page || d.page.slug !== pageSlug)) {
          setNotFound(true);
          return;
        }
        setPost(d.post);
        setParentPage(d.page || null);
        setLinkedApp(d.linkedApp || null);
        setRelated(d.relatedPosts || []);
      })
      .catch(() => {
        if (active) setNotFound(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    trackPublicVisit(pageSlug ? `/${pageSlug}/${slug}` : `/blog/${slug}`);

    return () => {
      active = false;
    };
  }, [pageSlug, slug]);

  useEffect(() => {
    if (!post) return;
    const meta = extractPostMeta(post.content);
    const schemaFaqs = extractSchemaFaqs(post.content);
    const brandName = siteSettings?.brandName || 'Thard Studio';
    const title = meta.metaTitle || post.seoTitle || post.title;
    const description = post.seoDescription || post.excerpt;
    const articlePath = pageSlug
      ? `/${pageSlug}/${post.slug}`
      : parentPage
        ? `/${parentPage.slug}/${post.slug}`
        : `/blog/${post.slug}`;

    const combinedKeywords = Array.from(
      new Set([
        ...(meta.focusKeyword ? [meta.focusKeyword] : []),
        ...(meta.secondaryKeywords || []),
        ...meta.seoTags,
        ...meta.labels,
      ]),
    );

    const origin = window.location.origin;
    const breadcrumbItems = [
      { '@type': 'ListItem', position: 1, name: 'Home', item: origin },
      parentPage
        ? { '@type': 'ListItem', position: 2, name: parentPage.title, item: `${origin}/${parentPage.slug}` }
        : { '@type': 'ListItem', position: 2, name: 'Blog', item: `${origin}/blog` },
      { '@type': 'ListItem', position: 3, name: post.title, item: `${origin}${articlePath}` },
    ];

    const graphNodes: Record<string, unknown>[] = [
      {
        '@type': 'BlogPosting',
        '@id': `${origin}${articlePath}#article`,
        headline: title,
        description,
        url: `${origin}${articlePath}`,
        inLanguage: 'en',
        image: post.coverImage ? [post.coverImage] : undefined,
        keywords: combinedKeywords.length > 0 ? combinedKeywords.join(', ') : undefined,
        articleSection: post.category,
        timeRequired: `PT${Math.max(1, Math.ceil((extractPlainSummary(post.content).split(/\s+/).filter(Boolean).length || 300) / 220))}M`,
        author: meta.showAuthorPublic
          ? {
              '@type': 'Person',
              name: post.authorName,
            }
          : {
              '@type': 'Organization',
              name: brandName,
              url: origin,
            },
        publisher: {
          '@type': 'Organization',
          name: brandName,
          url: origin,
        },
        mainEntityOfPage: {
          '@type': 'WebPage',
          '@id': `${origin}${articlePath}`,
        },
        datePublished: post.publishedAt,
        dateModified: post.updatedAt || post.publishedAt,
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: breadcrumbItems,
      },
    ];

    if (schemaFaqs.length > 0) {
      graphNodes.push({
        '@type': 'FAQPage',
        mainEntity: schemaFaqs.map((faq) => ({
          '@type': 'Question',
          name: faq.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: faq.answer,
          },
        })),
      });
    }

    applySeoHead({
      title: meta.ogTitle || title,
      description: meta.ogDescription || description,
      keywords: combinedKeywords,
      tags: combinedKeywords,
      image: post.coverImage,
      imageAlt: meta.coverAlt || post.title,
      url: meta.canonicalUrl || articlePath,
      type: 'article',
      siteName: brandName,
      noIndex: meta.noIndex,
      publishedTime: post.publishedAt,
      modifiedTime: post.updatedAt,
      section: post.category,
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': graphNodes,
      },
    });
  }, [post, siteSettings, pageSlug, parentPage]);

  if (!siteSettings) {
    return <PublicPageSkeleton variant="article" />;
  }

  const backHref = parentPage ? `/${parentPage.slug}` : '/blog';
  const backLabel = parentPage ? `Back to ${parentPage.title}` : 'All blog posts';
  const isMissing = !loading && (notFound || !post);

  const parsedDoc = post ? parsePostDocument(post.content) : null;
  const pageStyle = parsedDoc?.pageStyle || DEFAULT_PAGE_STYLE;
  const postMeta = post ? extractPostMeta(post.content) : null;
  const resolvedLinkedApp =
    linkedApp ||
    (post?.linkedAppId ? apps.find((a) => a.id === post.linkedAppId) || null : null);

  const containerClass =
    pageStyle.containerWidth === 'narrow'
      ? 'max-w-2xl'
      : pageStyle.containerWidth === 'wide'
        ? 'max-w-5xl'
        : pageStyle.containerWidth === 'full'
          ? 'max-w-6xl'
          : 'max-w-3xl';

  const pageBgClass =
    pageStyle.pageBg === 'warm'
      ? 'bg-[#fff9f6]'
      : pageStyle.pageBg === 'soft'
        ? 'bg-neutral-50/70'
        : 'bg-white';

  const coverSizeClass = getCoverSizeClass(pageStyle.coverSize);
  const coverAspectClass = getCoverAspectClass(pageStyle.coverAspect);

  const coverRoundedClass =
    pageStyle.coverRounded === 'none'
      ? 'rounded-none'
      : pageStyle.coverRounded === 'md'
        ? 'rounded-xl'
        : pageStyle.coverRounded === '2xl'
          ? 'rounded-3xl'
          : 'rounded-[22px]';

  return (
    <SiteShell
      siteSettings={siteSettings}
      customPages={customPages}
      apps={apps}
      heroBgHeader={isMissing}
    >
      {loading ? (
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10" aria-busy="true">
          <div className="skeleton-card rounded-3xl p-6 sm:p-8 space-y-5">
            <ShimmerBar warm className="h-4 w-28 rounded-md" />
            <ShimmerBar className="h-9 w-11/12 rounded-xl" />
            <ShimmerBar className="h-9 w-2/3 rounded-xl" />
            <ShimmerBar className="aspect-[16/9] w-full rounded-2xl" />
            <div className="space-y-3">
              <ShimmerBar className="h-4 w-full rounded-md" />
              <ShimmerBar className="h-4 w-5/6 rounded-md" />
              <ShimmerBar className="h-4 w-3/4 rounded-md" />
            </div>
          </div>
        </div>
      ) : isMissing || !post ? (
        <NotFoundContent
          brandName={siteSettings.brandName}
          title="That article could"
          accentTitle="not be found"
          description="The post you are looking for may have moved, been renamed, or is still in draft."
          backTo={pageSlug ? '/' : '/blog'}
          backLabel={pageSlug ? 'Back to home' : 'Return to blog'}
          appsVisible={siteSettings.appsVisible !== false}
          blogVisible={siteSettings.blogVisible !== false}
        />
      ) : (
        <>
          <div
            aria-hidden="true"
            className="fixed top-0 left-0 right-0 z-50 h-[3px] bg-transparent pointer-events-none"
          >
            <div
              className="h-full w-full origin-left bg-gradient-to-r from-[#7c3aed] via-[#c026d3] to-[#f58a4f] transition-transform duration-100 motion-reduce:transition-none will-change-transform"
              style={{ transform: `scaleX(${readProgress / 100})` }}
            />
          </div>
          <article
            ref={articleRef}
            style={{
              paddingTop: `${pageStyle.topPadding}px`,
              paddingBottom: `${pageStyle.bottomPadding}px`,
            }}
            className={`w-full px-4 sm:px-6 lg:px-8 ${pageBgClass}`}
          >
          <div className={`${containerClass} mx-auto`}>
            <div className="flex flex-col text-left items-start">
              <Link
                to={backHref}
                className="animate-hero-up group inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-600 hover:text-neutral-950 mb-5"
              >
                <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform duration-200" />
                <span>{backLabel}</span>
              </Link>

              <h1
                className="animate-hero-up font-display text-2xl sm:text-5xl font-extrabold tracking-tight text-neutral-950 leading-[1.1] text-left mb-4 w-full break-words"
                style={{ animationDelay: '60ms' }}
              >
                {post.title}
              </h1>

              <div
                className="animate-hero-up relative z-30 flex flex-wrap items-center justify-start gap-2.5 text-xs text-neutral-500 mb-6 pb-5 border-b border-neutral-200/70 w-full"
                style={{ animationDelay: '120ms' }}
              >
                <Link
                  to={`/blog?category=${encodeURIComponent(post.category)}`}
                  className="font-semibold text-[#7c3aed] hover:underline underline-offset-4"
                >
                  {post.category}
                </Link>
                <span aria-hidden="true">·</span>
                <time dateTime={post.publishedAt}>{formatDate(post.publishedAt)}</time>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Clock className="w-3 h-3" />
                  <span>{estimateReadingMinutes(post.content)} min read</span>
                </span>
                <span aria-hidden="true">·</span>
                <ShareControl
                  title={post.title}
                  text={post.seoDescription || post.excerpt}
                  align="left"
                  variant="text"
                />
                {postMeta &&
                  postMeta.showLabelsPublic &&
                  postMeta.labels.map((label) => (
                    <Link
                      key={label}
                      to={`/blog?tag=${encodeURIComponent(label)}`}
                      className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-[#7c3aed]/10 hover:bg-[#7c3aed]/20 text-[#7c3aed] text-[11px] font-semibold transition-colors"
                    >
                      {label}
                    </Link>
                  ))}
              </div>

              {postMeta?.showAuthorPublic && (
                <div
                  className="animate-hero-up relative z-20 w-full flex flex-wrap items-center justify-start gap-3 mb-7 pb-5 border-b border-neutral-200/70"
                  style={{ animationDelay: '150ms' }}
                >
                  {post.authorAvatar?.trim() && !avatarFailed ? (
                    <img
                      src={post.authorAvatar.trim()}
                      alt={post.authorName}
                      width={40}
                      height={40}
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarFailed(true)}
                      className="w-10 h-10 rounded-full object-cover shrink-0 border border-neutral-200/70"
                    />
                  ) : null}
                  <div>
                    <div className="text-sm font-semibold text-neutral-950">
                      {post.authorName}
                    </div>
                    <div className="text-xs text-neutral-500">
                      {parentPage
                        ? `${parentPage.title} · ${siteSettings.brandName}`
                        : siteSettings.brandName}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {pageStyle.showCover && post.coverImage && (
            <div className="max-w-6xl mx-auto">
              <div
                className={`animate-hero-card relative z-0 w-full ${coverSizeClass} mx-auto ${coverRoundedClass} overflow-hidden border border-neutral-200/80 mb-10 bg-neutral-100 shadow-sm`}
                style={{ animationDelay: '190ms' }}
              >
                <ResilientImage
                  src={post.coverImage}
                  alt={postMeta?.coverAlt || post.title}
                  width={1200}
                  height={675}
                  loading="eager"
                  fetchPriority="high"
                  className={`block w-full ${coverAspectClass} object-cover object-center`}
                  fallbackClassName={`w-full ${coverAspectClass}`}
                />
              </div>
            </div>
          )}

          <div
            className={
              tocHeadings.length >= 2
                ? 'max-w-[1320px] mx-auto xl:flex xl:items-start xl:justify-center xl:gap-10'
                : `${containerClass} mx-auto`
            }
          >
            <div className={tocHeadings.length >= 2 ? `${containerClass} w-full mx-auto xl:mx-0 min-w-0 flex-1` : 'w-full min-w-0'}>

            {tocHeadings.length >= 2 && (
              <nav
                ref={inlineTocRef}
                id="article-toc"
                aria-label="Table of contents"
                className="mb-8 rounded-2xl border border-neutral-200/80 bg-neutral-50/70 p-4 sm:p-5 scroll-mt-24"
              >
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-neutral-700">
                    <ListOrdered className="w-3.5 h-3.5 text-[#7c3aed]" />
                    <span>In this article</span>
                  </div>
                  <span className="font-mono text-[11px] font-semibold text-neutral-500 tabular-nums">
                    {tocHeadings.length} sections
                  </span>
                </div>
                <ul className="space-y-1.5 text-sm">
                  {tocHeadings.map((item) => {
                    const isActive = activeHeadingId === item.id;
                    return (
                      <li key={item.id} className={item.level === 3 ? 'pl-4' : ''}>
                        <a
                          href={`#${item.id}`}
                          aria-current={isActive ? 'location' : undefined}
                          onClick={(e) => {
                            e.preventDefault();
                            setActiveHeadingId(item.id);
                            document
                              .getElementById(item.id)
                              ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }}
                          className={`inline-flex items-baseline gap-2 transition-colors ${
                            isActive
                              ? 'font-semibold text-[#7c3aed]'
                              : 'text-neutral-700 hover:text-[#7c3aed]'
                          }`}
                        >
                          <span className="text-[#7c3aed]/70 text-xs" aria-hidden="true">
                            {item.level === 3 ? '↳' : '•'}
                          </span>
                          <span>{item.text}</span>
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </nav>
            )}

            {postMeta?.showAds !== false && postMeta?.showAutoAds !== false && (
              <AutoPostAds placement="post_top" className="mb-8" />
            )}

            <RichContent content={post.content} />

            {postMeta?.showAds !== false && postMeta?.showAutoAds !== false && (
              <AutoPostAds placement="post_bottom" className="mt-8" />
            )}

            {(() => {
              const visibleFaqs = extractVisibleFaqs(post.content);
              if (visibleFaqs.length === 0) return null;
              return (
                <section
                  aria-label="Frequently Asked Questions"
                  className="mt-10 rounded-2xl border border-neutral-200 bg-neutral-50/60 p-5 sm:p-7 space-y-4"
                >
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-neutral-950">
                    Frequently Asked Questions
                  </h2>
                  <div className="space-y-3">
                    {visibleFaqs.map((faq, idx) => {
                      const isOpen = openFaqIdx === idx;
                      const triggerId = `post-faq-trigger-${idx}`;
                      const panelId = `post-faq-panel-${idx}`;
                      return (
                        <div
                          key={`${faq.question}-${idx}`}
                          className="rounded-xl border border-neutral-200 bg-white overflow-hidden"
                        >
                          <button
                            id={triggerId}
                            type="button"
                            aria-expanded={isOpen}
                            aria-controls={panelId}
                            onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                            className="w-full px-4 py-3 text-left flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <span className="font-display text-sm font-semibold text-neutral-950">
                              {faq.question}
                            </span>
                            <span
                              aria-hidden="true"
                              className={`text-[#7c3aed] text-base leading-none shrink-0 transition-transform duration-200 motion-reduce:transition-none ${
                                isOpen ? 'rotate-45' : ''
                              }`}
                            >
                              +
                            </span>
                          </button>
                          <div
                            id={panelId}
                            role="region"
                            aria-labelledby={triggerId}
                            aria-hidden={!isOpen}
                            className={`grid transition-[grid-template-rows,opacity] duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
                              isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                            }`}
                          >
                            <div className="overflow-hidden">
                              <div className="px-4 pb-3 -mt-1 text-sm text-neutral-600 leading-relaxed">
                                <RichMarkdown content={faq.answer} fontSize="sm" compact />
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })()}

            {resolvedLinkedApp && (() => {
              const appTitle = resolvedLinkedApp.name?.trim() || resolvedLinkedApp.slug;
              const appHref = resolveAppDetailHref(resolvedLinkedApp, customPages);
              return (
                <section
                  aria-label={`Featured app: ${appTitle}`}
                  className="mt-12 rounded-[24px] border border-neutral-200/90 bg-[#fff9f6] p-5 sm:p-7 shadow-xs"
                >
                  <Link to={appHref} className="group flex items-start gap-4 sm:gap-5 min-w-0">
                    {resolvedLinkedApp.iconUrl ? (
                      <img
                        src={optimizeAppIconUrl(resolvedLinkedApp.iconUrl, 96)}
                        alt={`${appTitle} icon`}
                        width={96}
                        height={96}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        decoding="async"
                        className="w-20 h-20 sm:w-24 sm:h-24 rounded-[22px] object-cover shrink-0 ring-1 ring-black/[0.06] shadow-[0_14px_30px_-8px_rgba(17,24,39,0.28)]"
                      />
                    ) : (
                      <span
                        className="w-20 h-20 sm:w-24 sm:h-24 rounded-[22px] text-white inline-flex items-center justify-center shrink-0 ring-1 ring-black/[0.06] shadow-[0_14px_30px_-8px_rgba(17,24,39,0.28)]"
                        style={{ backgroundColor: resolvedLinkedApp.accentColor }}
                      >
                        <DynamicIcon name={resolvedLinkedApp.iconKey} className="w-10 h-10" />
                      </span>
                    )}
                    <div className="min-w-0 min-h-20 sm:min-h-24 flex flex-col justify-center gap-1 sm:gap-1.5">
                      {resolvedLinkedApp.category?.trim() && (
                        <span className="inline-block text-[11px] sm:text-xs font-semibold uppercase tracking-wide text-[#7c3aed] leading-none">
                          {resolvedLinkedApp.category}
                        </span>
                      )}
                      <h2 className="font-display text-xl sm:text-[28px] md:text-[32px] font-extrabold tracking-tight text-neutral-950 leading-[1.12] break-words group-hover:text-[#7c3aed] transition-colors">
                        {appTitle}
                      </h2>
                      {resolvedLinkedApp.shortDescription?.trim() && (
                        <p className="text-xs sm:text-[15px] text-neutral-600 max-w-2xl leading-snug">
                          {resolvedLinkedApp.shortDescription}
                        </p>
                      )}
                    </div>
                  </Link>

                  <div className="mt-6 pt-5 border-t border-black/[0.06] flex flex-wrap items-center justify-between gap-3">
                    <AppDownloadButtons app={resolvedLinkedApp} align="left" />

                    <Link
                      to={appHref}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-900 hover:border-neutral-300 hover:bg-neutral-50 transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>View app</span>
                      <ArrowRight className="w-3.5 h-3.5 text-[#7c3aed]" />
                    </Link>
                  </div>
                </section>
              );
            })()}

            <div className="mt-12 pt-6 border-t border-neutral-200/70 flex flex-wrap items-center justify-between gap-4">
              <span className="text-sm font-semibold text-neutral-700">
                Share this article
              </span>
              <ShareControl
                title={post.title}
                text={post.seoDescription || post.excerpt}
                align="right"
              />
            </div>
            </div>

            {tocHeadings.length >= 2 && (
              <aside
                aria-label="Live article navigation"
                className="hidden xl:block w-64 shrink-0 sticky top-24 self-start"
              >
                <div className="rounded-2xl border border-neutral-200/90 bg-white/95 p-4 shadow-xs space-y-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                      <span className="inline-flex items-center gap-1.5 text-neutral-800">
                        <ListOrdered className="w-3.5 h-3.5 text-[#7c3aed]" />
                        <span>On this page</span>
                      </span>
                      <span className="font-mono text-[#7c3aed] tabular-nums">{readProgress}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-neutral-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#7c3aed] via-[#c026d3] to-[#f58a4f] transition-[width] duration-150"
                        style={{ width: `${readProgress}%` }}
                      />
                    </div>
                  </div>
                  <ul className="space-y-1 text-xs max-h-[60vh] overflow-y-auto pr-1">
                    {tocHeadings.map((item) => {
                      const isActive = activeHeadingId === item.id;
                      return (
                        <li key={item.id}>
                          <a
                            href={`#${item.id}`}
                            aria-current={isActive ? 'location' : undefined}
                            onClick={(e) => {
                              e.preventDefault();
                              setActiveHeadingId(item.id);
                              document
                                .getElementById(item.id)
                                ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            }}
                            className={`block rounded-lg px-2.5 py-1.5 leading-snug transition-colors ${
                              item.level === 3 ? 'pl-5 text-[11px]' : ''
                            } ${
                              isActive
                                ? 'bg-[#7c3aed]/10 text-[#7c3aed] font-semibold'
                                : 'text-neutral-600 hover:bg-neutral-50 hover:text-neutral-950'
                            }`}
                          >
                            {item.text}
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </aside>
            )}
          </div>

          {related.length > 0 && (
            <Reveal className="max-w-5xl mx-auto mt-16 pt-12 border-t border-neutral-200/80">
              <div className="flex items-center justify-between gap-4 mb-6">
                <h2 className="font-display text-2xl font-bold tracking-tight text-neutral-950">
                  {parentPage ? `More in ${parentPage.title}` : 'Related Articles'}
                </h2>
                <Link
                  to={backHref}
                  className="group inline-flex items-center gap-1.5 text-xs font-semibold text-[#7c3aed] hover:text-[#f58a4f] transition-colors"
                >
                  <span>View all</span>
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform duration-200" />
                </Link>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {related.map((rel) => {
                  const relMeta = extractPostMeta(rel.content);
                  const relPage =
                    rel.pageId !== null
                      ? customPages.find((pg) => pg.id === rel.pageId && pg.status === 'published')
                      : null;
                  const relHref = relPage ? `/${relPage.slug}/${rel.slug}` : `/blog/${rel.slug}`;
                  const relMins = estimateReadingMinutes(rel.content);
                  return (
                    <Link
                      key={rel.id}
                      to={relHref}
                      className="group flex flex-col h-full rounded-[20px] border border-neutral-200/90 bg-white overflow-hidden hover:-translate-y-1 hover:border-neutral-300 hover:shadow-[0_14px_34px_-16px_rgba(17,24,39,0.16)] transition-[transform,border-color] duration-200"
                    >
                      <div className="aspect-[16/10] w-full overflow-hidden bg-neutral-950/[0.04] shrink-0">
                        <ResilientImage
                          src={rel.coverImage}
                          alt={relMeta.coverAlt || rel.title}
                          width={640}
                          height={400}
                          className="w-full h-full object-cover object-center group-hover:scale-[1.03] transition-transform duration-300"
                          fallbackClassName="w-full h-full"
                        />
                      </div>
                      <div className="p-5 flex flex-col flex-1 min-w-0">
                        <h3 className="font-display text-base font-bold text-neutral-950 group-hover:text-[#7c3aed] transition-colors line-clamp-2 mb-1.5">
                          {rel.title}
                        </h3>
                        <div className="text-xs text-neutral-500 flex flex-wrap items-center gap-1.5">
                          <span>{rel.category}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatDate(rel.publishedAt)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{relMins} min</span>
                        </div>
                        {relMeta.showExcerptPublic !== false && rel.excerpt?.trim() && (
                          <p className="mt-2 text-xs text-neutral-600 leading-relaxed line-clamp-3">
                            {rel.excerpt.trim()}
                          </p>
                        )}
                      </div>
                    </Link>
                  );
                })}
              </div>
            </Reveal>
          )}
        </article>
        {tocHeadings.length >= 2 && (
          <a
            href="#article-toc"
            onClick={(e) => {
              e.preventDefault();
              document
                .getElementById('article-toc')
                ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            aria-label="Jump to table of contents"
            className={`xl:hidden fixed left-4 sm:left-6 bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-40 inline-flex items-center gap-2 max-w-[65vw] px-3.5 py-2.5 rounded-full bg-white/95 border border-neutral-200 text-neutral-900 shadow-[0_10px_26px_-8px_rgba(0,0,0,0.22)] backdrop-blur-xs text-xs font-semibold transition-[transform,opacity] duration-200 ${
              pastInlineToc
                ? 'opacity-100 translate-y-0 pointer-events-auto'
                : 'opacity-0 translate-y-3 pointer-events-none'
            }`}
          >
            <ListOrdered className="w-3.5 h-3.5 text-[#7c3aed] shrink-0" />
            <span className="truncate">
              {tocHeadings.find((h) => h.id === activeHeadingId)?.text || 'Contents'}
            </span>
            <span className="font-mono text-[11px] text-[#7c3aed] tabular-nums shrink-0">
              {readProgress}%
            </span>
          </a>
        )}
        <button
          type="button"
          onClick={() => {
            const prefersReduced =
              typeof window !== 'undefined' &&
              window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            window.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' });
          }}
          aria-label="Scroll to top"
          title="Back to top"
          tabIndex={showBackToTop ? 0 : -1}
          className={`fixed right-4 sm:right-6 bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-40 inline-flex items-center justify-center w-11 h-11 rounded-full bg-neutral-950 text-white shadow-[0_10px_26px_-8px_rgba(0,0,0,0.45)] hover:bg-[#7c3aed] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7c3aed] focus-visible:ring-offset-2 transition-[transform,opacity,background-color] duration-200 cursor-pointer ${
            showBackToTop
              ? 'opacity-100 translate-y-0 pointer-events-auto'
              : 'opacity-0 translate-y-3 pointer-events-none'
          }`}
        >
          <ArrowUp className="w-4 h-4" />
        </button>
        </>
      )}
    </SiteShell>
  );
}
