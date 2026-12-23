const GOOGLE_IMAGE_HOSTS = new Set([
  'lh3.googleusercontent.com',
  'lh4.googleusercontent.com',
  'lh5.googleusercontent.com',
  'lh6.googleusercontent.com',
  'play-lh.googleusercontent.com',
]);

function isGoogleImageHost(hostname: string): boolean {
  return GOOGLE_IMAGE_HOSTS.has(hostname.toLowerCase());
}

/**
 * Returns a size-constrained URL for Google-hosted images
 * (e.g. Google Play / lh3.googleusercontent.com) with width and/or height
 * parameters. Non-Google URLs are returned unchanged.
 */
export function sizedImageUrl(
  rawUrl: string | null | undefined,
  opts: { w?: number; h?: number; webp?: boolean } = {},
): string {
  const url = (rawUrl || '').trim();
  if (!url) return '';
  if (url.startsWith('/') || url.startsWith('data:image/')) return url;

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return url;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return '';
  }

  if (!isGoogleImageHost(parsed.hostname)) {
    return url;
  }

  const parts: string[] = [];
  if (typeof opts.w === 'number' && Number.isFinite(opts.w) && opts.w > 0) {
    parts.push(`w${Math.round(opts.w)}`);
  }
  if (typeof opts.h === 'number' && Number.isFinite(opts.h) && opts.h > 0) {
    parts.push(`h${Math.round(opts.h)}`);
  }
  if (parts.length === 0) {
    return parsed.toString();
  }
  if (opts.webp !== false) {
    parts.push('rw');
  }

  const suffix = `=${parts.join('-')}`;
  const eqIdx = parsed.pathname.lastIndexOf('=');
  const slashIdx = parsed.pathname.lastIndexOf('/');
  if (eqIdx > slashIdx) {
    parsed.pathname = `${parsed.pathname.slice(0, eqIdx)}${suffix}`;
  } else {
    parsed.pathname = `${parsed.pathname}${suffix}`;
  }

  return parsed.toString();
}

/**
 * Returns a size-constrained WebP URL for Google-hosted app icons
 * so small UI avatars do not download full 512x512 assets. Never
 * upscales icons that already declare a smaller size suffix.
 * Other URLs are returned unchanged.
 */
export function optimizeAppIconUrl(rawUrl: string | null | undefined, displaySizePx = 96): string {
  const url = (rawUrl || '').trim();
  if (!url) return '';
  if (url.startsWith('/') || url.startsWith('data:image/')) return url;

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return url;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return '';
  }

  if (!isGoogleImageHost(parsed.hostname)) {
    return url;
  }

  const targetSize = Math.max(32, Math.min(512, Math.round(displaySizePx)));
  const eqIdx = parsed.pathname.lastIndexOf('=');
  const slashIdx = parsed.pathname.lastIndexOf('/');

  // Preserve smaller already-sized icons instead of upscaling them.
  if (eqIdx > slashIdx) {
    const existingParams = parsed.pathname.slice(eqIdx + 1);
    const existingSizeMatch = /\b[swh](\d+)\b/i.exec(existingParams);
    if (existingSizeMatch) {
      const existingSize = Number(existingSizeMatch[1]);
      if (Number.isFinite(existingSize) && existingSize > 0 && existingSize <= targetSize) {
        return parsed.toString();
      }
    }
    parsed.pathname = `${parsed.pathname.slice(0, eqIdx)}=s${targetSize}-rw`;
  } else {
    parsed.pathname = `${parsed.pathname}=s${targetSize}-rw`;
  }

  return parsed.toString();
}
