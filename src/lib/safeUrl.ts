const CONTROL_CHAR_RE = /[\u0000-\u001f\u007f]/;

export function isSafeHref(raw: string | null | undefined): boolean {
  if (typeof raw !== 'string') return false;
  const val = raw.trim();
  if (!val || CONTROL_CHAR_RE.test(val)) return false;
  if (val.startsWith('//') || val.startsWith('/\\')) return false;
  if (val.startsWith('/') || val.startsWith('#')) return true;
  if (val.toLowerCase().startsWith('mailto:')) {
    return val.length > 'mailto:'.length;
  }
  try {
    const parsed = new URL(val);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isInternalSafePath(raw: string | null | undefined): boolean {
  if (typeof raw !== 'string') return false;
  const val = raw.trim();
  if (!val || CONTROL_CHAR_RE.test(val)) return false;
  return val.startsWith('/') && !val.startsWith('//') && !val.startsWith('/\\');
}

export function toSafeHref(raw: string | null | undefined, fallback = '#'): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  return isSafeHref(trimmed) ? trimmed : fallback;
}
