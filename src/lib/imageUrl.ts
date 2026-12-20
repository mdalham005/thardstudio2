/**
 * Adjusts Google-hosted image URLs (*.googleusercontent.com, e.g. Play Store)
 * so cropped box suffixes like =w512-h512 or =s512 preserve original aspect ratio.
 * Non-Google URLs and URLs without a size suffix are returned unchanged.
 */
export function sizedImageUrl(
  url: string,
  opts?: { w?: number; h?: number },
): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return url;

  const targetToken =
    typeof opts?.h === 'number' && Number.isFinite(opts.h) && opts.h > 0
      ? `=h${Math.round(opts.h)}`
      : typeof opts?.w === 'number' && Number.isFinite(opts.w) && opts.w > 0
        ? `=w${Math.round(opts.w)}`
        : '';
  if (!targetToken) return url;

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (host !== 'googleusercontent.com' && !host.endsWith('.googleusercontent.com')) {
      return url;
    }

    const sizeSuffixRe = /=(?:w\d+|h\d+|s\d+)(?:-[a-z0-9]+)*$/i;
    if (!sizeSuffixRe.test(parsed.pathname)) {
      return url;
    }

    parsed.pathname = parsed.pathname.replace(sizeSuffixRe, targetToken);
    return parsed.toString();
  } catch {
    return url;
  }
}
