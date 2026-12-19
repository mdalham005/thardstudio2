import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Clock } from 'lucide-react';
import { ResilientImage } from '../components/ResilientImage.tsx';
import { Reveal } from '../components/Reveal.tsx';
import { RichContent } from '../components/RichContent.tsx';
import { SiteShell } from '../components/SiteShell.tsx';
import {
  DEFAULT_PAGE_STYLE,
  extractPlainSummary,
  extractPostMeta,
  parsePostDocument,
} from '../lib/postBlocks.ts';
import { applySeoHead } from '../lib/seoHead.ts';
import { NotFoundContent } from './NotFoundPage.tsx';
import type { AppItem, BlogPost, CustomPage, PublicSiteData, SiteSettings } from '../types/cms.ts';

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
  const [siteSettings, setSiteSettings] = useState<SiteSettings | null>(null);
  const [customPages, setCustomPages] = useState<CustomPage[]>([]);
  const [apps, setApps] = useState<AppItem[]>([]);
  const [parentPage, setParentPage] = useState<CustomPage | null>(null);
  const [post, setPost] = useState<BlogPost | null>(null);
  const [related, setRelated] = useState<BlogPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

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
    setPost(null);
    setParentPage(null);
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
        setRelated(d.relatedPosts || []);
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
      body: JSON.stringify({
        path: pageSlug ? `/${pageSlug}/${slug}` : `/blog/${slug}`,
        referrer: document.referrer || null,
      }),
    }).catch(() => {});

    return () => {
      active = false;
    };
  }, [pageSlug, slug]);

  useEffect(() => {
    if (!post) return;
    const meta = extractPostMeta(post.content);
    const brandName = siteSettings?.brandName || 'Thard Studio';
    const title = post.seoTitle || post.title;
    const description = post.seoDescription || post.excerpt;
    const articlePath = pageSlug ? `/${pageSlug}/${post.slug}` : `/blog/${post.slug}`;

    const combinedKeywords = Array.from(new Set([...meta.seoTags, ...meta.labels]));

    applySeoHead({
      title,
      description,
      keywords: combinedKeywords,
      tags: combinedKeywords,
      image: post.coverImage,
      url: meta.canonicalUrl || articlePath,
      type: 'article',
      siteName: brandName,
      noIndex: meta.noIndex,
      publishedTime: post.publishedAt,
      modifiedTime: post.updatedAt,
      section: post.category,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'BlogPosting',
        headline: title,
        description,
        image: post.coverImage ? [post.coverImage] : undefined,
        keywords: combinedKeywords.length > 0 ? combinedKeywords.join(', ') : undefined,
        articleSection: post.category,
        author: {
          '@type': 'Person',
          name: post.authorName,
        },
        publisher: {
          '@type': 'Organization',
          name: brandName,
        },
        datePublished: post.publishedAt,
        dateModified: post.updatedAt || post.publishedAt,
      },
    });
  }, [post, siteSettings, pageSlug]);

  if (!siteSettings) {
    return (
      <div className="min-h-screen bg-white w-full py-10 px-6 sm:px-10 lg:px-14">
        <div className="max-w-[1400px] mx-auto min-h-[540px] animate-pulse space-y-6">
          <div className="h-10 bg-neutral-100 rounded-xl w-48" />
          <div className="h-64 bg-neutral-100 rounded-2xl max-w-3xl" />
        </div>
      </div>
    );
  }

  const backHref = parentPage ? `/${parentPage.slug}` : '/blog';
  const backLabel = parentPage ? `Back to ${parentPage.title}` : 'All blog posts';
  const isMissing = !loading && (notFound || !post);

  const parsedDoc = post ? parsePostDocument(post.content) : null;
  const pageStyle = parsedDoc?.pageStyle || DEFAULT_PAGE_STYLE;
  const postMeta = post ? extractPostMeta(post.content) : null;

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

  const headerAlignClass =
    pageStyle.headerAlign === 'center'
      ? 'text-center items-center'
      : pageStyle.headerAlign === 'right'
        ? 'text-right items-end'
        : 'text-left items-start';

  const headerRowJustifyClass =
    pageStyle.headerAlign === 'center'
      ? 'justify-center'
      : pageStyle.headerAlign === 'right'
        ? 'justify-end'
        : 'justify-start';

  const coverAspectClass =
    pageStyle.coverAspect === '16/9'
      ? 'aspect-[16/9]'
      : pageStyle.coverAspect === '21/9'
        ? 'aspect-[21/9]'
        : pageStyle.coverAspect === '4/3'
          ? 'aspect-[4/3]'
          : pageStyle.coverAspect === 'auto'
            ? ''
            : 'aspect-[16/10]';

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
        <div className="px-6 sm:px-10 py-16 max-w-3xl mx-auto space-y-6 animate-pulse">
          <div className="h-8 bg-neutral-100 rounded-xl w-2/3" />
          <div className="aspect-[16/9] bg-neutral-100 rounded-2xl" />
          <div className="h-40 bg-neutral-100 rounded-xl" />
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
        <article
          style={{
            paddingTop: `${pageStyle.topPadding}px`,
            paddingBottom: `${pageStyle.bottomPadding}px`,
          }}
          className={`w-full px-4 sm:px-6 lg:px-8 ${pageBgClass}`}
        >
          <div className={`${containerClass} mx-auto`}>
            <div className={`flex flex-col ${headerAlignClass}`}>
              <Link
                to={backHref}
                className="animate-hero-up group inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-600 hover:text-neutral-950 mb-5"
              >
                <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform duration-200" />
                <span>{backLabel}</span>
              </Link>

              <h1
                className="animate-hero-up font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-neutral-950 leading-[1.1] text-balance mb-3.5 w-full"
                style={{ animationDelay: '60ms' }}
              >
                {post.title}
              </h1>

              {postMeta?.showExcerptPublic !== false && post.excerpt?.trim() && (
                <p
                  className="animate-hero-up text-base sm:text-lg text-neutral-600 leading-relaxed max-w-2xl mb-4"
                  style={{ animationDelay: '90ms' }}
                >
                  {post.excerpt}
                </p>
              )}

              <div
                className={`animate-hero-up flex flex-wrap items-center gap-2.5 text-xs text-neutral-500 mb-6 ${headerRowJustifyClass}`}
                style={{ animationDelay: '120ms' }}
              >
                <span className="font-semibold text-[#7c3aed]">{post.category}</span>
                <span aria-hidden="true">·</span>
                <time dateTime={post.publishedAt}>{formatDate(post.publishedAt)}</time>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Clock className="w-3 h-3" />
                  <span>{estimateReadingMinutes(post.content)} min read</span>
                </span>
                {postMeta &&
                  postMeta.showLabelsPublic &&
                  postMeta.labels.map((label) => (
                    <span
                      key={label}
                      className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-[#7c3aed]/10 text-[#7c3aed] text-[11px] font-semibold"
                    >
                      {label}
                    </span>
                  ))}
              </div>

              <div
                className={`animate-hero-up w-full flex items-center gap-3 mb-8 pb-6 border-b border-neutral-200/70 ${headerRowJustifyClass}`}
                style={{ animationDelay: '150ms' }}
              >
                {post.authorAvatar ? (
                  <img
                    src={post.authorAvatar}
                    alt={post.authorName}
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 rounded-full object-cover shrink-0"
                  />
                ) : (
                  <span className="w-10 h-10 rounded-full bg-neutral-950 text-white font-display text-sm font-bold inline-flex items-center justify-center shrink-0">
                    {post.authorName.slice(0, 1)}
                  </span>
                )}
                <div className={pageStyle.headerAlign === 'center' ? 'text-left' : ''}>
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
            </div>

            {pageStyle.showCover && post.coverImage && (
              <div
                className={`animate-hero-card ${coverAspectClass} w-full ${coverRoundedClass} overflow-hidden border border-neutral-200/80 mb-10 bg-neutral-100 shadow-sm`}
                style={{ animationDelay: '190ms' }}
              >
                <ResilientImage
                  src={post.coverImage}
                  alt={postMeta?.coverAlt || post.title}
                  className={`w-full ${coverAspectClass ? 'h-full' : 'h-auto'} object-cover`}
                  fallbackClassName="w-full h-full"
                />
              </div>
            )}

            <RichContent content={post.content} />
          </div>

          {related.length > 0 && (
            <Reveal className="max-w-5xl mx-auto mt-16 pt-12 border-t border-neutral-200/80">
              <div className="flex items-center justify-between gap-4 mb-6">
                <h2 className="font-display text-2xl font-bold tracking-tight text-neutral-950">
                  More in {parentPage ? parentPage.title : siteSettings.brandName}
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
                  return (
                    <Link
                      key={rel.id}
                      to={parentPage ? `/${parentPage.slug}/${rel.slug}` : `/blog/${rel.slug}`}
                      className="group rounded-[20px] border border-neutral-200/90 bg-white overflow-hidden hover:-translate-y-1 hover:border-neutral-300 hover:shadow-[0_14px_34px_-16px_rgba(17,24,39,0.16)] transition-all duration-200"
                    >
                      <div className="aspect-[4/3] w-full overflow-hidden bg-neutral-100">
                        <ResilientImage
                          src={rel.coverImage}
                          alt={relMeta.coverAlt || rel.title}
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                          fallbackClassName="w-full h-full"
                        />
                      </div>
                      <div className="p-5">
                        <h3 className="font-display text-base font-bold text-neutral-950 group-hover:text-[#7c3aed] transition-colors line-clamp-2 mb-1.5">
                          {rel.title}
                        </h3>
                        <div className="text-xs text-neutral-500">
                          {rel.category} · {formatDate(rel.publishedAt)}
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </Reveal>
          )}
        </article>
      )}
    </SiteShell>
  );
}
