import { getActiveSessionToken } from './authContext.tsx';

const DEDUPE_WINDOW_MS = 2500;
const recentPaths = new Map<string, number>();

function normalizeVisitPath(rawPath: string): string {
  const trimmed = (rawPath || '/').split('?')[0].split('#')[0].trim();
  if (!trimmed.startsWith('/')) return `/${trimmed}`;
  if (trimmed.length > 1 && trimmed.endsWith('/')) return trimmed.slice(0, -1);
  return trimmed || '/';
}

/**
 * Records a public page visit while:
 * 1) Skipping /admin and /api routes
 * 2) Deduplicating rapid React StrictMode double-mounts
 * 3) Attaching the active in-memory admin Bearer token so admin self-visits
 *    are excluded even across changing networks or VPN IPs
 */
export function trackPublicVisit(rawPath: string): void {
  if (typeof window === 'undefined') return;
  const path = normalizeVisitPath(rawPath);
  if (path.startsWith('/admin') || path.startsWith('/api')) return;

  const now = Date.now();
  const prev = recentPaths.get(path);
  if (prev !== undefined && now - prev < DEDUPE_WINDOW_MS) {
    return;
  }
  recentPaths.set(path, now);

  // Keep memory map strictly bounded
  if (recentPaths.size > 40) {
    for (const [k, ts] of recentPaths.entries()) {
      if (now - ts > DEDUPE_WINDOW_MS * 4) recentPaths.delete(k);
    }
    while (recentPaths.size > 50) {
      const oldestKey = recentPaths.keys().next().value;
      if (oldestKey === undefined) break;
      recentPaths.delete(oldestKey);
    }
  }

  const bodyPayload = JSON.stringify({
    path,
    referrer: document.referrer || null,
  });

  const dispatchVisit = () => {
    const token = getActiveSessionToken();
    if (!token && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      try {
        const blob = new Blob([bodyPayload], { type: 'application/json' });
        if (navigator.sendBeacon('/api/public/visit', blob)) return;
      } catch {
        // Fallback to fetch below
      }
    }

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    fetch('/api/public/visit', {
      method: 'POST',
      headers,
      keepalive: true,
      body: bodyPayload,
    }).catch(() => {});
  };

  const scheduleIdle = () => {
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    };
    if (typeof win.requestIdleCallback === 'function') {
      win.requestIdleCallback(dispatchVisit, { timeout: 2500 });
    } else {
      window.setTimeout(dispatchVisit, 1200);
    }
  };

  if (document.readyState === 'complete') {
    scheduleIdle();
  } else {
    window.addEventListener('load', scheduleIdle, { once: true });
  }
}
