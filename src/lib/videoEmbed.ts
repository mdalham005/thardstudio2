export interface ParsedVideoEmbed {
  kind: 'youtube' | 'vimeo' | 'direct';
  embedUrl: string;
  watchUrl: string;
  thumbnailUrl?: string;
  label: string;
}

function isSafeHttpOrRelative(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function parseVideoEmbed(rawUrl?: string | null): ParsedVideoEmbed | null {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed || !isSafeHttpOrRelative(trimmed)) return null;

  // Direct video file check (relative /uploads/... or http(s)://.../*.mp4|webm|mov|m4v)
  const cleanPath = trimmed.split('?')[0].split('#')[0].toLowerCase();
  if (
    cleanPath.endsWith('.mp4') ||
    cleanPath.endsWith('.webm') ||
    cleanPath.endsWith('.mov') ||
    cleanPath.endsWith('.m4v') ||
    cleanPath.endsWith('.ogg')
  ) {
    return {
      kind: 'direct',
      embedUrl: trimmed,
      watchUrl: trimmed,
      label: 'Video',
    };
  }

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();

    // YouTube formats
    if (host === 'youtu.be') {
      const id = parsed.pathname.replace(/^\//, '').split('/')[0];
      if (id && /^[a-zA-Z0-9_-]{6,20}$/.test(id)) {
        return {
          kind: 'youtube',
          embedUrl: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`,
          watchUrl: `https://www.youtube.com/watch?v=${id}`,
          thumbnailUrl: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
          label: 'YouTube',
        };
      }
    }

    if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      let id = parsed.searchParams.get('v') || '';
      if (!id) {
        const match = /^\/(?:embed|shorts|live)\/([a-zA-Z0-9_-]{6,20})/.exec(
          parsed.pathname,
        );
        if (match) id = match[1];
      }
      if (id && /^[a-zA-Z0-9_-]{6,20}$/.test(id)) {
        return {
          kind: 'youtube',
          embedUrl: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`,
          watchUrl: `https://www.youtube.com/watch?v=${id}`,
          thumbnailUrl: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
          label: 'YouTube',
        };
      }
    }

    // Vimeo formats
    if (host === 'vimeo.com' || host === 'player.vimeo.com') {
      const match = /\/(?:video\/)?(\d{6,14})/.exec(parsed.pathname);
      if (match) {
        const id = match[1];
        return {
          kind: 'vimeo',
          embedUrl: `https://player.vimeo.com/video/${id}?autoplay=1`,
          watchUrl: `https://vimeo.com/${id}`,
          label: 'Vimeo',
        };
      }
    }
  } catch {
    return null;
  }

  return null;
}
