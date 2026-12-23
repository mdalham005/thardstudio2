const prefetchedKeys = new Set<string>();

type ChunkLoader = () => Promise<unknown>;

function resolveRouteLoader(rawPath: string): { key: string; load: ChunkLoader } | null {
  const pathOnly = (rawPath || '').split('?')[0]?.split('#')[0]?.trim() || '';
  if (!pathOnly.startsWith('/') || pathOnly.startsWith('//')) return null;

  if (pathOnly === '/' || pathOnly === '') return null;
  if (pathOnly === '/apps') {
    return { key: 'apps', load: () => import('../pages/AppsPage.tsx') };
  }
  if (pathOnly.startsWith('/apps/')) {
    const rest = pathOnly.slice('/apps/'.length).split('/').filter(Boolean);
    if (rest.length >= 2) {
      return { key: 'app-legal', load: () => import('../pages/AppLegalPage.tsx') };
    }
    return { key: 'app-detail', load: () => import('../pages/AppDetailPage.tsx') };
  }
  if (pathOnly === '/blog') {
    return { key: 'blog-list', load: () => import('../pages/BlogListPage.tsx') };
  }
  if (pathOnly.startsWith('/blog/')) {
    return { key: 'blog-detail', load: () => import('../pages/BlogDetailPage.tsx') };
  }
  if (pathOnly === '/about' || pathOnly === '/about-us') {
    return { key: 'about', load: () => import('../pages/AboutPage.tsx') };
  }
  if (pathOnly === '/changelog') {
    return { key: 'changelog', load: () => import('../pages/ChangelogPage.tsx') };
  }
  if (pathOnly === '/privacy-policy' || pathOnly === '/privacy') {
    return { key: 'privacy', load: () => import('../pages/PrivacyPolicyPage.tsx') };
  }
  if (pathOnly.startsWith('/admin')) {
    return { key: 'admin', load: () => import('../pages/admin/AdminLayout.tsx') };
  }

  const segments = pathOnly.slice(1).split('/').filter(Boolean);
  if (segments.length === 1) {
    return { key: 'custom-page', load: () => import('../pages/CustomPageView.tsx') };
  }
  if (segments.length >= 2) {
    return { key: 'blog-detail', load: () => import('../pages/BlogDetailPage.tsx') };
  }
  return null;
}

export function prefetchRoute(href: string): void {
  if (typeof window === 'undefined') return;
  const resolved = resolveRouteLoader(href);
  if (!resolved || prefetchedKeys.has(resolved.key)) return;
  prefetchedKeys.add(resolved.key);
  resolved.load().catch(() => {
    prefetchedKeys.delete(resolved.key);
  });
}

export function scheduleIdleRoutePrefetch(paths: string[]): () => void {
  if (typeof window === 'undefined') return () => {};
  const nav = navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string };
  };
  if (nav.connection?.saveData || nav.connection?.effectiveType === '2g') {
    return () => {};
  }

  const run = () => {
    for (const p of paths) {
      prefetchRoute(p);
    }
  };

  const w = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    cancelIdleCallback?: (id: number) => void;
  };
  if (typeof w.requestIdleCallback === 'function') {
    const idleId = w.requestIdleCallback(run, { timeout: 2500 });
    return () => w.cancelIdleCallback?.(idleId);
  }
  const timerId = window.setTimeout(run, 1500);
  return () => window.clearTimeout(timerId);
}
