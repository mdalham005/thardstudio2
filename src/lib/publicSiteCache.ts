import type { PublicSiteData } from '../types/cms.ts';

declare global {
  interface Window {
    __INITIAL_SITE_DATA__?: PublicSiteData;
  }
}

let cachedSiteData: PublicSiteData | null = null;
let inflightSiteRequest: Promise<PublicSiteData> | null = null;

function readInitialWindowData(): PublicSiteData | null {
  if (typeof window === 'undefined') return null;
  const payload = window.__INITIAL_SITE_DATA__;
  if (!payload || typeof payload !== 'object' || !payload.siteSettings) return null;
  cachedSiteData = payload;
  delete window.__INITIAL_SITE_DATA__;
  return payload;
}

export function peekPublicSiteData(): PublicSiteData | null {
  if (cachedSiteData) return cachedSiteData;
  return readInitialWindowData();
}

export function invalidatePublicSiteCache(): void {
  cachedSiteData = null;
  inflightSiteRequest = null;
}

export async function getPublicSiteData(forceRefresh = false): Promise<PublicSiteData> {
  if (!forceRefresh) {
    const existing = peekPublicSiteData();
    if (existing) return existing;
    if (inflightSiteRequest) return inflightSiteRequest;
  }

  inflightSiteRequest = fetch('/api/public/site')
    .then(async (res) => {
      if (!res.ok) throw new Error('Unable to load website content');
      const data = (await res.json()) as PublicSiteData;
      if (data?.siteSettings) {
        cachedSiteData = data;
      }
      return data;
    })
    .finally(() => {
      inflightSiteRequest = null;
    });

  return inflightSiteRequest;
}
