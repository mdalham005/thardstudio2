export interface SeoHeadInput {
  title: string;
  description: string;
  keywords?: string[];
  image?: string;
  imageAlt?: string;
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
  if (!val || /[\u0000-\u001f\u007f]/.test(val) || val.startsWith('//') || val.startsWith('/\\')) return '';
  if (/^https?:\/\//i.test(val)) return val;
  if (!val.startsWith('/') && /^[a-z][a-z0-9+.-]*:/i.test(val)) return '';
  if (typeof window === 'undefined') return val;
  try {
    return new URL(val.startsWith('/') ? val : `/${val}`, window.location.origin).toString();
  } catch {
    return '';
  }
}

function isSafeFaviconUrl(rawUrl: string): boolean {
  const val = rawUrl.trim();
  if (!val || /[\u0000-\u001f\u007f]/.test(val)) return false;
  if (val.startsWith('/') && !val.startsWith('//') && !val.startsWith('/\\')) return true;
  if (/^data:image\/(png|jpeg|jpg|gif|webp|x-icon);base64,/i.test(val)) return true;
  try {
    const parsed = new URL(val);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function guessIconMimeType(href: string): string | null {
  if (href.startsWith('data:image/svg+xml')) return 'image/svg+xml';
  if (href.startsWith('data:image/png')) return 'image/png';
  if (href.startsWith('data:image/webp')) return 'image/webp';
  if (href.startsWith('data:image/jpeg') || href.startsWith('data:image/jpg')) return 'image/jpeg';
  const clean = href.split(/[?#]/)[0].toLowerCase();
  if (clean.endsWith('.svg')) return 'image/svg+xml';
  if (clean.endsWith('.png')) return 'image/png';
  if (clean.endsWith('.webp')) return 'image/webp';
  if (clean.endsWith('.jpg') || clean.endsWith('.jpeg')) return 'image/jpeg';
  if (clean.endsWith('.ico')) return 'image/x-icon';
  if (clean.endsWith('.gif')) return 'image/gif';
  return null;
}

function upsertIconLink(rel: 'icon' | 'shortcut icon' | 'apple-touch-icon', href: string, mimeType: string | null) {
  let link = document.head.querySelector(`link[rel="${rel}"]`) as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', rel);
    document.head.appendChild(link);
  }
  if (link.getAttribute('href') !== href) {
    link.setAttribute('href', href);
  }
  if (mimeType && rel !== 'apple-touch-icon') {
    if (link.getAttribute('type') !== mimeType) {
      link.setAttribute('type', mimeType);
    }
  } else if (link.hasAttribute('type')) {
    link.removeAttribute('type');
  }
}

export function applySiteFavicon(logoUrl?: string | null) {
  if (typeof document === 'undefined') return;
  const candidate = (logoUrl || '').trim();
  const hasValidLogo = Boolean(candidate && isSafeFaviconUrl(candidate));
  const href = hasValidLogo
    ? candidate.startsWith('data:')
      ? candidate
      : toAbsoluteUrl(candidate)
    : '/favicon.ico';
  const mimeType = hasValidLogo ? guessIconMimeType(href) : null;

  upsertIconLink('icon', href, mimeType);
  upsertIconLink('shortcut icon', href, mimeType);
  upsertIconLink('apple-touch-icon', href, null);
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

  upsertMeta(
    'name',
    'robots',
    input.noIndex
      ? 'noindex, nofollow'
      : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
  );

  if (resolvedUrl) {
    upsertCanonical(resolvedUrl);
    upsertMeta('property', 'og:url', resolvedUrl);
  }

  upsertMeta('property', 'og:locale', 'en_US');
  upsertMeta('property', 'og:type', input.type || 'website');
  if (input.siteName) {
    upsertMeta('property', 'og:site_name', input.siteName);
  }

  if (resolvedImage) {
    const imgAlt = (input.imageAlt || title || input.siteName || '').trim();
    upsertMeta('property', 'og:image', resolvedImage);
    upsertMeta('name', 'twitter:image', resolvedImage);
    if (imgAlt) {
      upsertMeta('property', 'og:image:alt', imgAlt);
      upsertMeta('name', 'twitter:image:alt', imgAlt);
    }
    upsertMeta('name', 'twitter:card', 'summary_large_image');
  } else {
    removeMeta('property', 'og:image');
    removeMeta('property', 'og:image:alt');
    removeMeta('name', 'twitter:image');
    removeMeta('name', 'twitter:image:alt');
    upsertMeta('name', 'twitter:card', 'summary');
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

  document.head
    .querySelectorAll('script[type="application/ld+json"]:not(#dynamic-seo-jsonld)')
    .forEach((node) => node.remove());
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
