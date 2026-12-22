import { parsePostDocument } from './postBlocks.ts';

export interface ParsedClientAgent {
  deviceType: 'Mobile' | 'Tablet' | 'Desktop';
  browser: string;
}

export function parseDeviceAndBrowser(userAgentRaw: string | undefined | null): ParsedClientAgent {
  const ua = String(userAgentRaw || '').trim();
  if (!ua) {
    return { deviceType: 'Desktop', browser: 'Unknown' };
  }

  let deviceType: 'Mobile' | 'Tablet' | 'Desktop' = 'Desktop';
  if (/ipad|tablet|playbook|silk|(android(?!.*mobile))/i.test(ua)) {
    deviceType = 'Tablet';
  } else if (/mobi|iphone|ipod|android|blackberry|iemobile|opera mini|windows phone/i.test(ua)) {
    deviceType = 'Mobile';
  }

  let browser = 'Other';
  if (/edg\//i.test(ua) || /edge\//i.test(ua)) browser = 'Edge';
  else if (/opr\//i.test(ua) || /opera/i.test(ua)) browser = 'Opera';
  else if (/samsungbrowser/i.test(ua)) browser = 'Samsung';
  else if (/chrome\//i.test(ua) || /crios\//i.test(ua)) browser = 'Chrome';
  else if (/firefox\//i.test(ua) || /fxios\//i.test(ua)) browser = 'Firefox';
  else if (/safari\//i.test(ua) && !/chrome/i.test(ua)) browser = 'Safari';
  else if (/msie|trident/i.test(ua)) browser = 'IE';

  return { deviceType, browser };
}

let regionDisplayNames: Intl.DisplayNames | null = null;
try {
  regionDisplayNames = new Intl.DisplayNames(['en'], { type: 'region' });
} catch {
  regionDisplayNames = null;
}

export function extractVisitorCountry(
  headers: Record<string, string | string[] | undefined>,
): string {
  const candidates = [
    headers['cf-ipcountry'],
    headers['x-vercel-ip-country'],
    headers['x-appengine-country'],
    headers['x-geo-country'],
    headers['cloudfront-viewer-country'],
    headers['fastly-client-country'],
    headers['x-country-code'],
  ];

  for (const raw of candidates) {
    const val = (Array.isArray(raw) ? raw[0] : raw || '').trim().toUpperCase();
    if (!val || val === 'XX' || val === 'ZZ' || val === 'T1' || val === 'UNKNOWN') {
      continue;
    }
    if (/^[A-Z]{2}$/.test(val)) {
      try {
        const readable = regionDisplayNames?.of(val);
        if (readable && readable !== val) return readable;
      } catch {
        // Fallback to ISO code
      }
      return val;
    }
    return val.slice(0, 48);
  }
  return 'Unknown';
}

export function stripHtmlToText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface ExtractedPostSearchData {
  tags: string[];
  labels: string[];
  seoTags: string[];
  plainBody: string;
}

/**
 * Extracts real tags/labels and clean searchable body text from a blog post's
 * content (supporting both V2 block JSON documents and legacy HTML/Markdown).
 */
export function extractPostSearchData(rawContent: string): ExtractedPostSearchData {
  const parsed = parsePostDocument(rawContent || '');
  if (!parsed) {
    return {
      tags: [],
      labels: [],
      seoTags: [],
      plainBody: stripHtmlToText(rawContent || ''),
    };
  }

  const labels = parsed.meta?.labels || [];
  const seoTags = parsed.meta?.seoTags || [];
  const tags = Array.from(
    new Set([...labels, ...seoTags].map((t) => t.trim()).filter(Boolean)),
  );

  const chunks: string[] = [];
  for (const block of parsed.blocks) {
    if (block.type === 'text') {
      chunks.push(block.heading || '', block.body || '');
    } else if (block.type === 'image') {
      chunks.push(block.caption || '', block.alt || '');
    } else if (block.type === 'image_text') {
      chunks.push(block.heading || '', block.body || '', block.alt || '');
    } else if (block.type === 'quote') {
      chunks.push(block.quote || '', block.author || '');
    } else if (block.type === 'cta') {
      chunks.push(block.title || '', block.description || '', block.buttonLabel || '');
    } else if (block.type === 'html') {
      chunks.push(stripHtmlToText(block.html || ''));
    } else if (block.type === 'columns') {
      for (const item of block.items || []) {
        chunks.push(item.title || '', item.body || '', item.alt || '');
      }
    } else if (block.type === 'code') {
      chunks.push(block.title || '', block.language || '');
    } else if (block.type === 'prompt') {
      chunks.push(block.title || '', block.description || '', block.prompt || '');
    } else if (block.type === 'faq') {
      chunks.push(block.heading || '', block.description || '');
      for (const item of block.items || []) {
        chunks.push(item.question || '', item.answer || '');
      }
    } else if (block.type === 'table') {
      chunks.push(block.heading || '', block.caption || '');
      chunks.push(...(block.columns || []).map((c) => c.label || ''));
      for (const row of block.rows || []) {
        chunks.push(...(row.cells || []));
      }
    } else if (block.type === 'gallery') {
      chunks.push(block.heading || '');
      for (const item of block.items || []) {
        chunks.push(item.alt || '', item.caption || '');
      }
    }
  }

  return {
    tags,
    labels,
    seoTags,
    plainBody: stripHtmlToText(chunks.join(' ')),
  };
}

export function normalizeStoreName(storeKey: string, storeLabel: string): string {
  const label = storeLabel.trim();
  if (label) return label.slice(0, 60);
  switch ((storeKey || '').toLowerCase()) {
    case 'playstore':
      return 'Google Play';
    case 'apple':
      return 'App Store';
    case 'softonic':
      return 'Softonic';
    case 'apkpure':
      return 'APKPure';
    case 'aptoide':
      return 'Aptoide';
    case 'uptodown':
      return 'Uptodown';
    case 'github':
      return 'GitHub';
    case 'web':
    case 'globe':
      return 'Web App';
    default:
      return 'Download';
  }
}
