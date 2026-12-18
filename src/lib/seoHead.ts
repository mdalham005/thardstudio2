export interface SeoHeadInput {
  title: string;
  description: string;
  keywords?: string[];
  image?: string;
  url?: string;
  type?: 'website' | 'article';
  siteName?: string;
  noIndex?: boolean;
  publishedTime?: string;
  modifiedTime?: string;
  section?: string;
  tags?: string[];
  jsonLd?: Record<string, unknown> | null;
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function removeMeta(attr: 'name' | 'property', key: string) {
  document.head.querySelectorAll(`meta[${attr}="${key}"]`).forEach((node) => node.remove());
}

function upsertCanonical(href: string) {
  let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

function toAbsoluteUrl(rawUrl: string): string {
  const val = rawUrl.trim();
  if (!val) return '';
  if (/^https?:\/\//i.test(val)) return val;
  if (typeof window === 'undefined') return val;
  return new URL(val.startsWith('/') ? val : `/${val}`, window.location.origin).toString();
}

export function applySeoHead(input: SeoHeadInput) {
  if (typeof document === 'undefined') return;

  const title = input.title.trim();
  const description = input.description.trim();
  const resolvedUrl =
    toAbsoluteUrl(input.url || '') ||
    (typeof window !== 'undefined' ? window.location.origin + window.location.pathname : '');
  const resolvedImage = input.image ? toAbsoluteUrl(input.image) : '';

  if (title) {
    document.title = title;
    upsertMeta('property', 'og:title', title);
    upsertMeta('name', 'twitter:title', title);
  }

  if (description) {
    upsertMeta('name', 'description', description);
    upsertMeta('property', 'og:description', description);
    upsertMeta('name', 'twitter:description', description);
  }

  const allKeywords = Array.from(
    new Set([...(input.keywords || []), ...(input.tags || [])].map((t) => t.trim()).filter(Boolean)),
  );
  if (allKeywords.length > 0) {
    upsertMeta('name', 'keywords', allKeywords.join(', '));
  } else {
    removeMeta('name', 'keywords');
  }

  upsertMeta('name', 'robots', input.noIndex ? 'noindex, follow' : 'index, follow');

  if (resolvedUrl) {
    upsertCanonical(resolvedUrl);
    upsertMeta('property', 'og:url', resolvedUrl);
  }

  upsertMeta('property', 'og:type', input.type || 'website');
  if (input.siteName) {
    upsertMeta('property', 'og:site_name', input.siteName);
  }

  if (resolvedImage) {
    upsertMeta('property', 'og:image', resolvedImage);
    upsertMeta('name', 'twitter:image', resolvedImage);
    upsertMeta('name', 'twitter:card', 'summary_large_image');
  } else {
    removeMeta('property', 'og:image');
    removeMeta('name', 'twitter:image');
  }

  if (input.type === 'article') {
    if (input.publishedTime) upsertMeta('property', 'article:published_time', input.publishedTime);
    if (input.modifiedTime) upsertMeta('property', 'article:modified_time', input.modifiedTime);
    if (input.section) upsertMeta('property', 'article:section', input.section);

    removeMeta('property', 'article:tag');
    allKeywords.forEach((tag) => {
      const meta = document.createElement('meta');
      meta.setAttribute('property', 'article:tag');
      meta.setAttribute('content', tag);
      document.head.appendChild(meta);
    });
  } else {
    removeMeta('property', 'article:published_time');
    removeMeta('property', 'article:modified_time');
    removeMeta('property', 'article:section');
    removeMeta('property', 'article:tag');
  }

  const existingJsonLd = document.getElementById('dynamic-seo-jsonld');
  if (input.jsonLd) {
    const script =
      (existingJsonLd as HTMLScriptElement | null) || document.createElement('script');
    script.id = 'dynamic-seo-jsonld';
    script.type = 'application/ld+json';
    script.textContent = JSON.stringify(input.jsonLd);
    if (!existingJsonLd) {
      document.head.appendChild(script);
    }
  } else if (existingJsonLd) {
    existingJsonLd.remove();
  }
}
