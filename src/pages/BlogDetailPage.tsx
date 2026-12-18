import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { ResilientImage } from '../components/ResilientImage.tsx';
import { RichContent } from '../components/RichContent.tsx';
import { SiteShell } from '../components/SiteShell.tsx';
import { NotFoundContent } from './NotFoundPage.tsx';
import type { AppItem, BlogPost, CustomPage, PublicSiteData, SiteSettings } from '../types/cms.ts';

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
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
    fetch('/api/public/site')
      .then((r) => r.json())
      .then((d: PublicSiteData) => {
        setSiteSettings(d.siteSettings);
        setCustomPages(d.customPages || []);
        setApps(d.apps || []);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    setNotFound(false);

    fetch(`/api/public/blog/${encodeURIComponent(slug)}`)
      .then(async (res) => {
        if (res.status === 404) {
          setNotFound(true);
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
        if (!d) return;
        if (pageSlug && (!d.page || d.page.slug !== pageSlug)) {
          setNotFound(true);
          return;
        }
        setPost(d.post);
        setParentPage(d.page || null);
        setRelated(d.relatedPosts || []);
        document.title = d.post.seoTitle || d.post.title;
        const metaDesc = document.querySelector('meta[name="description"]');
        if (metaDesc && d.post.seoDescription) {
          metaDesc.setAttribute('content', d.post.seoDescription);
        }
      })
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));

    fetch('/api/public/visit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        path: pageSlug ? `/${pageSlug}/${slug}` : `/blog/${slug}`,
        referrer: document.referrer || null,
      }),
    }).catch(() => {});
  }, [pageSlug, slug]);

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
        <article className="w-full py-8 sm:py-10 px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl mx-auto">
            <Link
              to={backHref}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-600 hover:text-neutral-950 mb-6"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{backLabel}</span>
            </Link>

            <div className="flex items-center gap-2.5 text-xs text-neutral-500 mb-3">
              <span className="font-semibold text-[#7c3aed]">{post.category}</span>
              <span aria-hidden="true">·</span>
              <time dateTime={post.publishedAt}>{formatDate(post.publishedAt)}</time>
            </div>

            <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-neutral-950 leading-[1.1] text-balance mb-6">
              {post.title}
            </h1>

            <div className="flex items-center gap-3 mb-8 pb-6 border-b border-neutral-100">
              {post.authorAvatar ? (
                <img
                  src={post.authorAvatar}
                  alt={post.authorName}
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 rounded-full object-cover"
                />
              ) : (
                <span className="w-10 h-10 rounded-full bg-neutral-950 text-white font-display text-sm font-bold inline-flex items-center justify-center">
                  {post.authorName.slice(0, 1)}
                </span>
              )}
              <div>
                <div className="text-sm font-semibold text-neutral-950">
                  {post.authorName}
                </div>
                <div className="text-xs text-neutral-500">
                  {parentPage ? `${parentPage.title} · ${siteSettings.brandName}` : siteSettings.brandName}
                </div>
              </div>
            </div>

            <div className="aspect-[16/10] w-full rounded-[22px] overflow-hidden border border-neutral-200/80 mb-10 bg-neutral-100">
              <ResilientImage
                src={post.coverImage}
                alt={post.title}
                className="w-full h-full object-cover"
                fallbackClassName="w-full h-full"
              />
            </div>

            <RichContent content={post.content} />
          </div>

          {related.length > 0 && (
            <div className="max-w-5xl mx-auto mt-16 pt-12 border-t border-neutral-200/80">
              <h2 className="font-display text-2xl font-bold tracking-tight text-neutral-950 mb-6">
                More in {parentPage ? parentPage.title : siteSettings.brandName}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {related.map((rel) => (
                  <Link
                    key={rel.id}
                    to={parentPage ? `/${parentPage.slug}/${rel.slug}` : `/blog/${rel.slug}`}
                    className="group rounded-[20px] border border-neutral-200/90 bg-white overflow-hidden hover:border-neutral-300 transition-all"
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden bg-neutral-100">
                      <ResilientImage
                        src={rel.coverImage}
                        alt={rel.title}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform"
                        fallbackClassName="w-full h-full"
                      />
                    </div>
                    <div className="p-5">
                      <div className="text-xs text-neutral-500 mb-1.5">
                        {rel.category} · {formatDate(rel.publishedAt)}
                      </div>
                      <h3 className="font-display text-base font-bold text-neutral-950 group-hover:text-[#7c3aed] transition-colors line-clamp-2">
                        {rel.title}
                      </h3>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </article>
      )}
    </SiteShell>
  );
}
