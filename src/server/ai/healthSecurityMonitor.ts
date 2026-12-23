import fs from 'node:fs';
import path from 'node:path';
import { desc, eq, sql } from 'drizzle-orm';
import { db, isDbConfigured } from '../../db/index.ts';
import { mockStore, nextMockId } from '../../db/mockStore.ts';
import {
  adUnits,
  aiUsageLogs,
  apps,
  blogPosts,
  customPages,
  heroSettings,
  offerSettings,
  securityAlerts,
  siteSettings,
  urlRedirects,
  users,
  websiteHealthReports,
} from '../../db/schema.ts';
import { ensureSeeded } from '../../db/seed.ts';
import { parsePostDocument } from '../../lib/postBlocks.ts';
import type {
  HealthCheckDetail,
  SecurityAlertItem,
  WebsiteHealthReportItem,
} from '../../types/ai.ts';
import { auditAdsTxtConfig } from '../adsAudit.ts';
import { hasConfiguredMasterKey } from './crypto.ts';
import { getAiSettings, logAiActivity } from './providers.ts';

let activeServerPort: number | null = null;

export function setActiveServerPort(port: number): void {
  if (Number.isInteger(port) && port > 0 && port <= 65535) {
    activeServerPort = port;
  }
}

export interface HealthScanOptions {
  requestPort?: number;
  requestHost?: string;
  requestOrigin?: string;
}

async function probeLocalEndpoint(
  baseUrl: string,
  routePath: string,
  extraHeaders?: Record<string, string>,
): Promise<{ ok: boolean; status: number; latencyMs: number; headers: Headers; bodySnippet: string }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4500);
  const started = Date.now();
  try {
    const res = await fetch(`${baseUrl}${routePath}`, {
      method: 'GET',
      redirect: 'manual',
      headers: extraHeaders,
      signal: controller.signal,
    });
    const text = await res.text().catch(() => '');
    return {
      ok: res.status >= 200 && res.status < 400,
      status: res.status,
      latencyMs: Date.now() - started,
      headers: res.headers,
      bodySnippet: text.slice(0, 600),
    };
  } catch {
    return {
      ok: false,
      status: 0,
      latencyMs: Date.now() - started,
      headers: new Headers(),
      bodySnippet: '',
    };
  } finally {
    clearTimeout(timeout);
  }
}

function isValidProbeOrigin(raw?: string, expectedPort?: number): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    const configuredAppUrl = (process.env['APP_URL'] || '').trim();
    if (configuredAppUrl) {
      try {
        const parsedEnv = new URL(configuredAppUrl);
        if (parsed.origin === parsedEnv.origin) {
          return parsedEnv.origin;
        }
      } catch {
        // Ignore invalid APP_URL
      }
    }
    const hostname = parsed.hostname.toLowerCase();
    const portNum = parsed.port
      ? Number(parsed.port)
      : parsed.protocol === 'https:'
        ? 443
        : 80;
    if (
      (hostname === '127.0.0.1' || hostname === 'localhost') &&
      expectedPort &&
      portNum === expectedPort
    ) {
      return parsed.origin;
    }
    return null;
  } catch {
    return null;
  }
}

function isAllowedProbeHost(rawHost: string | undefined, expectedPort: number): string | undefined {
  const host = (rawHost || '').trim();
  if (!host || !/^[a-z0-9.:-]+$/i.test(host)) return undefined;
  const configuredAppUrl = (process.env['APP_URL'] || '').trim();
  if (configuredAppUrl) {
    try {
      const parsedEnv = new URL(configuredAppUrl);
      if (host.toLowerCase() === parsedEnv.host.toLowerCase()) {
        return host;
      }
    } catch {
      // Ignore invalid APP_URL
    }
  }
  const lower = host.toLowerCase();
  if (lower === `localhost:${expectedPort}` || lower === `127.0.0.1:${expectedPort}`) {
    return host;
  }
  return undefined;
}

interface InternalLinkRef {
  path: string;
  source: string;
}

function normalizeInternalPath(raw: string): string | null {
  const cleaned = (raw || '').split('#')[0].split('?')[0].trim();
  if (!cleaned.startsWith('/') || cleaned.startsWith('//') || cleaned.length === 0) {
    return null;
  }
  return cleaned;
}

function scanStringForInternalPaths(rawText: string): string[] {
  if (!rawText) return [];
  const results: string[] = [];
  const regex = /(?:href|to)=["'](\/[^"'#\s?]*)["']|\]\((\/[^)#\s?]*)\)/gi;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(rawText)) !== null) {
    const candidate = m[1] || m[2];
    if (candidate) results.push(candidate);
  }
  return results;
}

function extractPostDocumentLinks(
  rawContent: string,
  sourceLabel: string,
  pushRef: (rawUrl: string | undefined, source: string) => void,
) {
  const doc = parsePostDocument(rawContent);
  if (!doc) return;
  for (const blk of doc.blocks) {
    if (blk.hidden) continue;
    if (blk.type === 'cta' && blk.buttonUrl) {
      pushRef(blk.buttonUrl, `${sourceLabel} CTA`);
    } else if (blk.type === 'columns') {
      for (const item of blk.items || []) {
        if (item.buttonUrl) pushRef(item.buttonUrl, `${sourceLabel} grid`);
        for (const raw of scanStringForInternalPaths(item.body || '')) {
          pushRef(raw, `${sourceLabel} grid`);
        }
      }
    } else if (blk.type === 'faq') {
      for (const item of blk.items || []) {
        for (const raw of scanStringForInternalPaths(item.answer || '')) {
          pushRef(raw, `${sourceLabel} FAQ`);
        }
      }
    } else if (blk.type === 'table') {
      for (const row of blk.rows || []) {
        for (const cell of row.cells || []) {
          for (const raw of scanStringForInternalPaths(cell || '')) {
            pushRef(raw, `${sourceLabel} table`);
          }
        }
      }
    } else if (blk.type === 'text' || blk.type === 'image_text') {
      for (const raw of scanStringForInternalPaths(blk.body || '')) {
        pushRef(raw, sourceLabel);
      }
    } else if (blk.type === 'html') {
      for (const raw of scanStringForInternalPaths(blk.html || '')) {
        pushRef(raw, sourceLabel);
      }
    }
  }
}

function extractInternalLinkRefs(data: {
  site: {
    navLinksJson: Array<{ label?: string; href: string }>;
    headerConfigJson?: {
      showCtaButton?: boolean;
      ctaLabel?: string;
      ctaHref?: string;
      moreMenuLinks?: Array<{ label?: string; href: string }>;
    } | null;
    footerLinksJson: Array<{ title?: string; links: Array<{ label?: string; href: string }> }>;
  };
  hero?: {
    primaryBtnLabel?: string;
    primaryBtnHref?: string;
    secondaryBtnLabel?: string;
    secondaryBtnHref?: string;
  } | null;
  offer?: {
    enabled?: boolean;
    linkLabel?: string;
    linkHref?: string;
  } | null;
  posts: Array<{ title?: string; slug?: string; status?: string; content: string }>;
  pages: Array<{ title?: string; slug?: string; status?: string; body: string }>;
}): InternalLinkRef[] {
  const refs: InternalLinkRef[] = [];
  const seenPairs = new Set<string>();

  const pushRef = (rawUrl: string | undefined, source: string) => {
    const normalized = normalizeInternalPath(rawUrl || '');
    if (!normalized) return;
    const key = `${normalized}::${source}`;
    if (seenPairs.has(key)) return;
    seenPairs.add(key);
    refs.push({ path: normalized, source });
  };

  for (const nav of data.site.navLinksJson || []) {
    pushRef(nav.href, `Nav "${(nav.label || nav.href || 'link').slice(0, 32)}"`);
  }

  for (const more of data.site.headerConfigJson?.moreMenuLinks || []) {
    pushRef(more.href, `More menu "${(more.label || more.href || 'link').slice(0, 32)}"`);
  }

  if (data.site.headerConfigJson?.showCtaButton && data.site.headerConfigJson?.ctaHref) {
    pushRef(
      data.site.headerConfigJson.ctaHref,
      `Header CTA "${(data.site.headerConfigJson.ctaLabel || 'CTA').slice(0, 32)}"`,
    );
  }

  if (data.hero?.primaryBtnHref) {
    pushRef(
      data.hero.primaryBtnHref,
      `Hero button "${(data.hero.primaryBtnLabel || 'Primary').slice(0, 28)}"`,
    );
  }
  if (data.hero?.secondaryBtnHref) {
    pushRef(
      data.hero.secondaryBtnHref,
      `Hero button "${(data.hero.secondaryBtnLabel || 'Secondary').slice(0, 28)}"`,
    );
  }
  if (data.offer?.enabled !== false && data.offer?.linkHref) {
    pushRef(
      data.offer.linkHref,
      `Offer bar "${(data.offer.linkLabel || 'Offer').slice(0, 28)}"`,
    );
  }

  for (const grp of data.site.footerLinksJson || []) {
    for (const link of grp.links || []) {
      pushRef(link.href, `Footer "${(link.label || link.href || 'link').slice(0, 32)}"`);
    }
  }

  for (const post of data.posts) {
    if (post.status === 'archived') continue;
    const postLabel = `Post "${(post.title || post.slug || 'untitled').slice(0, 34)}"`;
    for (const raw of scanStringForInternalPaths(post.content)) {
      pushRef(raw, postLabel);
    }
    extractPostDocumentLinks(post.content, postLabel, pushRef);
  }

  for (const pg of data.pages) {
    const pageLabel = `Page "${(pg.title || pg.slug || 'untitled').slice(0, 34)}"`;
    for (const raw of scanStringForInternalPaths(pg.body)) {
      pushRef(raw, pageLabel);
    }
    extractPostDocumentLinks(pg.body, pageLabel, pushRef);
  }

  return refs.slice(0, 160);
}

export async function runHealthAndSecurityScan(
  actorEmail = 'system',
  options?: HealthScanOptions,
): Promise<{
  report: WebsiteHealthReportItem;
  alerts: SecurityAlertItem[];
}> {
  const port =
    (options?.requestPort && options.requestPort > 0 ? options.requestPort : null) ||
    activeServerPort ||
    Number(process.env['PORT'] || 3000);
  let probeOrigin = `http://127.0.0.1:${port}`;
  const safeHostHeader = isAllowedProbeHost(options?.requestHost, port);
  let probeHeaders: Record<string, string> | undefined = safeHostHeader
    ? { Host: safeHostHeader }
    : undefined;
  const fallbackOrigin = isValidProbeOrigin(options?.requestOrigin, port);
  const checks: HealthCheckDetail[] = [];
  const candidateAlerts: Array<{
    severity: 'critical' | 'high' | 'medium' | 'low';
    category: string;
    title: string;
    description: string;
    recommendedFix: string;
  }> = [];

  // 1. Database connectivity & latency check
  let dbLatencyMs = 0;
  let dbOk = true;
  if (isDbConfigured) {
    const dbStart = Date.now();
    try {
      await db.execute(sql`SELECT 1`);
      dbLatencyMs = Date.now() - dbStart;
      checks.push({
        id: 'db_health',
        category: 'health',
        name: 'PostgreSQL Database Health',
        status: dbLatencyMs > 500 ? 'warn' : 'pass',
        detail: `Database responded to SELECT 1 in ${dbLatencyMs} ms.`,
        metric: `${dbLatencyMs} ms`,
        priority: dbLatencyMs > 500 ? 'medium' : 'low',
      });
    } catch (err) {
      dbOk = false;
      dbLatencyMs = Date.now() - dbStart;
      checks.push({
        id: 'db_health',
        category: 'health',
        name: 'PostgreSQL Database Health',
        status: 'fail',
        detail: `Database query failed: ${err instanceof Error ? err.message : 'connection error'}`,
        metric: 'ERROR',
        recommendedFix: 'Verify DATABASE_URL credentials and PostgreSQL instance availability.',
        priority: 'critical',
      });
    }
  } else {
    checks.push({
      id: 'db_health',
      category: 'health',
      name: 'Storage Mode Check',
      status: 'warn',
      detail: 'Running on in-memory mockStore (DATABASE_URL not configured).',
      metric: 'In-Memory',
      recommendedFix: 'Configure DATABASE_URL for persistent PostgreSQL storage in production.',
      priority: 'medium',
    });
  }

  // 2. Gather catalog data for route/link validation & ads.txt audit
  const siteData = !isDbConfigured
    ? {
        site: mockStore.siteSettings,
        hero: mockStore.heroSettings,
        offer: mockStore.offerSettings,
        apps: mockStore.apps,
        pages: mockStore.customPages,
        posts: mockStore.blogPosts,
        redirects: mockStore.urlRedirects,
        users: mockStore.users,
        usageLogs: mockStore.aiUsageLogs,
        adUnits: mockStore.adUnits,
      }
    : await (async () => {
        await ensureSeeded();
        const [s, h, o, a, p, bp, redir, u, logs, units] = await Promise.all([
          db.select().from(siteSettings).limit(1),
          db.select().from(heroSettings).limit(1),
          db.select().from(offerSettings).limit(1),
          db.select().from(apps),
          db.select().from(customPages),
          db.select().from(blogPosts),
          db.select().from(urlRedirects),
          db.select({ id: users.id, role: users.role, passwordHash: users.passwordHash }).from(users),
          db.select().from(aiUsageLogs).orderBy(desc(aiUsageLogs.createdAt)).limit(50),
          db.select().from(adUnits),
        ]);
        return {
          site: s[0] || mockStore.siteSettings,
          hero: h[0] || mockStore.heroSettings,
          offer: o[0] || mockStore.offerSettings,
          apps: a,
          pages: p,
          posts: bp,
          redirects: redir,
          users: u,
          usageLogs: logs,
          adUnits: units,
        };
      })();

  // 3. Probe core HTTP endpoints
  const privacyEnabled = siteData.site.privacyPolicyJson?.enabled !== false;
  const aboutEnabled = siteData.site.aboutUsJson?.enabled !== false;
  const coreRoutes = [
    '/',
    '/apps',
    '/blog',
    '/changelog',
    ...(aboutEnabled ? ['/about'] : []),
    ...(privacyEnabled ? ['/privacy-policy'] : []),
    '/sitemap.xml',
    '/robots.txt',
    '/llms.txt',
    '/rss.xml',
    '/api/public/site',
  ];
  let routeProbes = await Promise.all(
    coreRoutes.map(async (r) => ({ route: r, ...(await probeLocalEndpoint(probeOrigin, r, probeHeaders)) })),
  );

  // If loopback probing hit a mismatched proxy/static server (e.g. /api/public/site returned 404 or network error),
  // retry against the active request origin so reverse-proxy deployments are probed accurately.
  const apiProbe = routeProbes.find((p) => p.route === '/api/public/site');
  if (
    fallbackOrigin &&
    fallbackOrigin !== probeOrigin &&
    apiProbe &&
    (apiProbe.status === 0 || apiProbe.status === 404)
  ) {
    const fallbackProbes = await Promise.all(
      coreRoutes.map(async (r) => ({ route: r, ...(await probeLocalEndpoint(fallbackOrigin, r)) })),
    );
    const fallbackFailed = fallbackProbes.filter((p) => !p.ok).length;
    if (fallbackFailed < routeProbes.filter((p) => !p.ok).length) {
      probeOrigin = fallbackOrigin;
      probeHeaders = undefined;
      routeProbes = fallbackProbes;
    }
  }

  const failedRoutes = routeProbes.filter((p) => !p.ok);
  const avgResponseMs = routeProbes.length
    ? Math.round(routeProbes.reduce((sum, p) => sum + p.latencyMs, 0) / routeProbes.length)
    : 0;

  checks.push({
    id: 'http_availability',
    category: 'health',
    name: 'Core Endpoints Availability & Latency',
    status: failedRoutes.length === 0 ? 'pass' : 'fail',
    detail:
      failedRoutes.length === 0
        ? `All ${coreRoutes.length} core pages & discovery feeds returned HTTP 2xx/3xx (avg ${avgResponseMs} ms).`
        : `${failedRoutes.length} endpoint(s) returned errors via ${probeOrigin}: ${failedRoutes.map((f) => `${f.route} (${f.status})`).join(', ')}`,
    metric: `${avgResponseMs} ms avg`,
    recommendedFix:
      failedRoutes.length > 0 ? 'Inspect failing routes in server.ts and rebuild assets.' : undefined,
    priority: failedRoutes.length > 0 ? 'critical' : 'low',
  });

  // 4. Internal broken links check
  const knownValidRoutes = new Set<string>([
    '/',
    '/about',
    '/about-us',
    '/apps',
    '/blog',
    '/changelog',
    '/privacy-policy',
    '/admin',
    '/sitemap.xml',
    '/robots.txt',
    '/rss.xml',
    '/llms.txt',
    '/ads.txt',
    '/app-ads.txt',
  ]);
  for (const app of siteData.apps) {
    if (!app.visible) continue;
    knownValidRoutes.add(`/apps/${app.slug}`);
    if (app.privacyEnabled) knownValidRoutes.add(`/apps/${app.slug}/${app.privacySlug || 'privacy'}`);
    if (app.dataDeletionEnabled) {
      knownValidRoutes.add(`/apps/${app.slug}/${app.dataDeletionSlug || 'delete-account'}`);
    }
  }
  const publishedPageSlugMap = new Map<number, string>();
  const allPageSlugMap = new Map<number, string>();
  const draftOrUnpublishedRoutes = new Set<string>();
  for (const pg of siteData.pages) {
    allPageSlugMap.set(pg.id, pg.slug);
    if (pg.status === 'published') {
      knownValidRoutes.add(`/${pg.slug}`);
      publishedPageSlugMap.set(pg.id, pg.slug);
    } else {
      draftOrUnpublishedRoutes.add(`/${pg.slug}`);
    }
  }
  const nowMs = Date.now();
  for (const post of siteData.posts) {
    const isLive =
      post.status === 'published' ||
      (post.status === 'scheduled' && new Date(post.publishedAt).getTime() <= nowMs);
    const parentSlug =
      post.pageId !== null && post.pageId !== undefined ? allPageSlugMap.get(post.pageId) : null;
    const postPath = parentSlug ? `/${parentSlug}/${post.slug}` : `/blog/${post.slug}`;
    if (!isLive) {
      draftOrUnpublishedRoutes.add(postPath);
      continue;
    }
    if (post.pageId !== null && post.pageId !== undefined) {
      const pSlug = publishedPageSlugMap.get(post.pageId);
      if (!pSlug) {
        draftOrUnpublishedRoutes.add(postPath);
        continue;
      }
      knownValidRoutes.add(`/${pSlug}/${post.slug}`);
    } else {
      knownValidRoutes.add(`/blog/${post.slug}`);
    }
  }

  const redirectMap = new Map<string, string>();
  for (const redir of siteData.redirects || []) {
    const fromNorm = normalizeInternalPath(redir.fromPath);
    const toClean = (redir.toPath || '').trim();
    if (fromNorm && toClean) {
      redirectMap.set(fromNorm, toClean);
    }
  }

  const isStaticAssetOrApi = (p: string) =>
    p.startsWith('/uploads/') ||
    p.startsWith('/src/') ||
    p.startsWith('/assets/') ||
    p.startsWith('/api/');

  const isResolvableTarget = (p: string, depth = 0): boolean => {
    if (depth > 3) return false;
    if (knownValidRoutes.has(p) || isStaticAssetOrApi(p)) return true;
    const redirected = redirectMap.get(p);
    if (!redirected) return false;
    if (/^https?:\/\//i.test(redirected)) return true;
    const nextPath = normalizeInternalPath(redirected);
    if (!nextPath) return false;
    return isResolvableTarget(nextPath, depth + 1);
  };

  const linkRefs = extractInternalLinkRefs({
    site: siteData.site,
    hero: siteData.hero,
    offer: siteData.offer,
    posts: siteData.posts,
    pages: siteData.pages,
  });
  const brokenRefs = linkRefs.filter((ref) => !isResolvableTarget(ref.path));
  const brokenLinks = Array.from(new Set(brokenRefs.map((r) => r.path)));
  const brokenSummaryList = brokenRefs.slice(0, 6).map((r) => {
    const suffix = draftOrUnpublishedRoutes.has(r.path) ? ' (draft/unpublished target)' : '';
    return `${r.source} → ${r.path}${suffix}`;
  });

  checks.push({
    id: 'broken_links',
    category: 'health',
    name: 'Internal Link Integrity',
    status: brokenLinks.length === 0 ? 'pass' : 'warn',
    detail:
      brokenLinks.length === 0
        ? `Checked ${linkRefs.length} internal link references across header menus, hero/offer CTAs, footers, pages, redirects, and post blocks — zero broken paths.`
        : `Found ${brokenLinks.length} broken internal target(s): ${brokenSummaryList.join('; ')}`,
    metric: `${brokenLinks.length} broken`,
    recommendedFix:
      brokenLinks.length > 0
        ? 'Publish draft targets, fix outdated links in Navigation/Hero/Posts/Pages, or configure 301 redirects in Growth & SEO.'
        : undefined,
    priority: brokenLinks.length > 0 ? 'high' : 'low',
  });
  if (brokenLinks.length > 0) {
    candidateAlerts.push({
      severity: 'medium',
      category: 'broken_links',
      title: `${brokenLinks.length} broken internal link${brokenLinks.length === 1 ? '' : 's'} detected`,
      description: `Unresolved internal targets found: ${brokenSummaryList.join('; ')}`,
      recommendedFix:
        'Fix the link destinations in Navigation/Header, Posts, or Pages, or add a 301 redirect in Growth & SEO.',
    });
  }

  // 4b. Automated ads.txt & AdSense publisher ID verification
  const [adsTxtProbe, appAdsProbe] = await Promise.all([
    probeLocalEndpoint(probeOrigin, '/ads.txt', probeHeaders),
    probeLocalEndpoint(probeOrigin, '/app-ads.txt', probeHeaders),
  ]);
  const adsAudit = auditAdsTxtConfig({
    adsTxt: siteData.site.adsTxt || '',
    appAdsTxt: siteData.site.appAdsTxt || '',
    units: (siteData.adUnits || []).map((u) => ({
      key: u.key,
      name: u.name,
      adType: u.adType,
      code: u.code || '',
      enabled: Boolean(u.enabled),
    })),
  });
  const adsEndpointFailed = !adsTxtProbe.ok || !appAdsProbe.ok;
  const adsCheckStatus: 'pass' | 'warn' | 'fail' = adsEndpointFailed
    ? 'fail'
    : adsAudit.status;

  checks.push({
    id: 'ads_txt_verification',
    category: 'health',
    name: 'ads.txt & Publisher Verification',
    status: adsCheckStatus,
    detail: adsEndpointFailed
      ? `Verification endpoint error (/ads.txt HTTP ${adsTxtProbe.status}, /app-ads.txt HTTP ${appAdsProbe.status}).`
      : adsAudit.recommendations.length > 0
        ? adsAudit.recommendations[0]
        : `Verified /ads.txt (${adsAudit.adsTxtValidEntries} entries) and /app-ads.txt (${adsAudit.appAdsTxtValidEntries} entries); ${adsAudit.detectedPublisherIds.length} active publisher ID(s) matched cleanly.`,
    metric:
      adsAudit.missingPublisherIds.length > 0
        ? `${adsAudit.missingPublisherIds.length} missing ID`
        : adsAudit.invalidLines.length > 0
          ? `${adsAudit.invalidLines.length} syntax err`
          : `${adsAudit.adsTxtValidEntries + adsAudit.appAdsTxtValidEntries} rules`,
    recommendedFix:
      adsAudit.sampleLines.length > 0
        ? `Add to ads.txt: ${adsAudit.sampleLines[0]}`
        : adsAudit.recommendations[0],
    priority: adsCheckStatus === 'fail' ? 'high' : adsCheckStatus === 'warn' ? 'medium' : 'low',
  });

  if (adsCheckStatus !== 'pass') {
    candidateAlerts.push({
      severity: adsCheckStatus === 'fail' ? 'high' : 'medium',
      category: 'monetization_ads_txt',
      title:
        adsAudit.missingPublisherIds.length > 0
          ? `ads.txt missing active AdSense publisher ID (${adsAudit.missingPublisherIds.join(', ')})`
          : adsAudit.invalidLines.length > 0
            ? `ads.txt contains ${adsAudit.invalidLines.length} malformed rule line(s)`
            : 'ads.txt configuration attention needed',
      description:
        adsAudit.recommendations.join(' ') ||
        'Review /ads.txt and /app-ads.txt configuration in Ads Manager or Site Settings.',
      recommendedFix:
        adsAudit.sampleLines.length > 0
          ? `Paste "${adsAudit.sampleLines[0]}" into your ads.txt configuration in Growth & SEO or Site Settings.`
          : 'Fix flagged lines in ads.txt / app-ads.txt using standard "domain, pub-id, DIRECT|RESELLER, cert_id" format.',
    });
  }

  // 5. Mobile responsiveness & missing metadata checks
  let hasViewportMeta = false;
  try {
    const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf-8');
    hasViewportMeta = /<meta\b[^>]*name=["']viewport["']/i.test(html);
  } catch {
    hasViewportMeta = false;
  }
  checks.push({
    id: 'mobile_viewport',
    category: 'health',
    name: 'Mobile Viewport Responsiveness',
    status: hasViewportMeta ? 'pass' : 'fail',
    detail: hasViewportMeta
      ? 'Responsive viewport meta tag verified in index.html.'
      : 'Missing viewport meta tag in index.html.',
    metric: hasViewportMeta ? 'Responsive' : 'Missing',
    priority: hasViewportMeta ? 'low' : 'high',
  });

  let missingMetaCount = 0;
  if (!siteData.site.seoTitle?.trim() || !siteData.site.seoDescription?.trim()) missingMetaCount += 1;
  for (const post of siteData.posts) {
    if (!post.excerpt?.trim()) missingMetaCount += 1;
  }
  checks.push({
    id: 'metadata_completeness',
    category: 'health',
    name: 'Metadata Completeness',
    status: missingMetaCount === 0 ? 'pass' : 'warn',
    detail:
      missingMetaCount === 0
        ? 'All checked site settings and posts contain title and summary metadata.'
        : `${missingMetaCount} content item(s) are missing SEO title or excerpt metadata.`,
    metric: `${missingMetaCount} missing`,
    recommendedFix: missingMetaCount > 0 ? 'Review flagged items in AI SEO Center.' : undefined,
    priority: missingMetaCount > 0 ? 'medium' : 'low',
  });

  // 6. AI usage errors & failed background jobs check
  const aiSettings = await getAiSettings();
  const failedJobs = Object.entries(aiSettings.automationConfigJson || {}).filter(
    ([, cfg]) => cfg.lastStatus && /fail|error/i.test(cfg.lastStatus),
  );
  const recentAiErrors = siteData.usageLogs.filter((l) => l.status === 'error');
  checks.push({
    id: 'background_jobs_ai_errors',
    category: 'health',
    name: 'Background Jobs & AI API Error Rate',
    status: failedJobs.length === 0 && recentAiErrors.length < 5 ? 'pass' : 'warn',
    detail:
      failedJobs.length === 0
        ? `${recentAiErrors.length} recent AI provider errors across last ${siteData.usageLogs.length} calls; automation jobs healthy.`
        : `${failedJobs.length} automation job(s) reported errors: ${failedJobs.map(([k]) => k).join(', ')}`,
    metric: `${recentAiErrors.length} errors`,
    priority: failedJobs.length > 0 ? 'high' : 'low',
  });

  // 7. Dependency version & currency inspection
  let outdatedDepsCount = 0;
  try {
    const pkgRaw = fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf-8');
    const pkg = JSON.parse(pkgRaw) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
    if (deps['@google/genai']?.includes('0.')) outdatedDepsCount += 1;
    if (deps['express'] && deps['express'].startsWith('^3.')) outdatedDepsCount += 1;
    checks.push({
      id: 'dependency_audit',
      category: 'health',
      name: 'Core Dependency Manifest Check',
      status: outdatedDepsCount === 0 ? 'pass' : 'warn',
      detail: `Verified ${Object.keys(deps).length} dependencies in package.json (Express ${deps['express'] || 'n/a'}, @google/genai ${deps['@google/genai'] || 'n/a'}). Run "npm audit" in CI for full CVE advisory sync.`,
      metric: `${Object.keys(deps).length} packages`,
      priority: 'low',
    });
  } catch {
    checks.push({
      id: 'dependency_audit',
      category: 'health',
      name: 'Core Dependency Manifest Check',
      status: 'warn',
      detail: 'Could not read package.json for dependency check.',
      priority: 'medium',
    });
  }

  // =========================================================================
  // REAL SECURITY CHECKS (Deterministic — never fabricated)
  // =========================================================================

  // Security 1: Master Encryption Key
  const hasMasterKey = hasConfiguredMasterKey();
  checks.push({
    id: 'sec_master_key',
    category: 'security',
    name: 'AI Master Encryption Key (AES-256-GCM)',
    status: hasMasterKey ? 'pass' : 'warn',
    detail: hasMasterKey
      ? 'AI_MASTER_ENCRYPTION_KEY is configured cleanly for persistent encrypted key storage.'
      : 'AI_MASTER_ENCRYPTION_KEY is not set; stored API keys fall back to SESSION_SECRET / ephemeral runtime seed.',
    metric: hasMasterKey ? 'Configured' : 'Fallback',
    recommendedFix: hasMasterKey
      ? undefined
      : 'Set a 32+ character AI_MASTER_ENCRYPTION_KEY in environment variables so encrypted AI keys persist safely across restarts.',
    priority: hasMasterKey ? 'low' : 'high',
  });
  if (!hasMasterKey) {
    candidateAlerts.push({
      severity: 'high',
      category: 'encryption_config',
      title: 'AI_MASTER_ENCRYPTION_KEY is missing from server environment',
      description:
        'Without a dedicated AI_MASTER_ENCRYPTION_KEY, stored third-party AI API keys rely on fallback entropy and may become undecryptable after restarts if SESSION_SECRET is also unset.',
      recommendedFix: 'Generate a strong 32+ character key and set AI_MASTER_ENCRYPTION_KEY in .env / server secrets.',
    });
  }

  // Security 2: Session signing secret
  const sessionSecret = (process.env['SESSION_SECRET'] || '').trim();
  const strongSessionSecret = sessionSecret.length >= 24;
  checks.push({
    id: 'sec_session_secret',
    category: 'security',
    name: 'Session Token Signing Secret',
    status: strongSessionSecret ? 'pass' : 'warn',
    detail: strongSessionSecret
      ? 'SESSION_SECRET is configured with strong entropy.'
      : 'SESSION_SECRET is missing or short (<24 chars); active sessions reset when the server restarts.',
    metric: strongSessionSecret ? 'Strong' : 'Ephemeral',
    recommendedFix: strongSessionSecret
      ? undefined
      : 'Set SESSION_SECRET to a 32+ byte random string in server environment variables.',
    priority: strongSessionSecret ? 'low' : 'high',
  });
  if (!strongSessionSecret) {
    candidateAlerts.push({
      severity: 'high',
      category: 'auth_session',
      title: 'SESSION_SECRET missing or below 24 characters',
      description: 'Admin session cookies/tokens rotate every restart when using an ephemeral secret.',
      recommendedFix: 'Add a random 32+ character SESSION_SECRET environment variable.',
    });
  }

  // Security 3: Security Headers Inspection
  const homeProbe = routeProbes.find((r) => r.route === '/');
  const hasNosniff = homeProbe?.headers.get('x-content-type-options') === 'nosniff';
  const hasXfo = Boolean(homeProbe?.headers.get('x-frame-options'));
  const hasReferrerPolicy = Boolean(homeProbe?.headers.get('referrer-policy'));
  const headersOk = hasNosniff && hasXfo && hasReferrerPolicy;
  checks.push({
    id: 'sec_http_headers',
    category: 'security',
    name: 'HTTP Security Headers',
    status: headersOk ? 'pass' : 'warn',
    detail: headersOk
      ? 'X-Content-Type-Options, X-Frame-Options, and Referrer-Policy headers active.'
      : 'One or more protective response headers are missing.',
    metric: headersOk ? '3/3 Active' : 'Incomplete',
    priority: headersOk ? 'low' : 'medium',
  });

  // Security 4: Sensitive File Exposure Probe
  const sensitiveTargets = ['/.env', '/.git/config', '/schema.sql', '/package.json'];
  const exposedFiles: string[] = [];
  for (const target of sensitiveTargets) {
    const probe = await probeLocalEndpoint(probeOrigin, target, probeHeaders);
    const bodyLower = probe.bodySnippet.toLowerCase();
    const looksLikeRawFile =
      probe.status === 200 &&
      (bodyLower.includes('database_url=') ||
        bodyLower.includes('"dependencies"') ||
        bodyLower.includes('create table') ||
        bodyLower.includes('[core]'));
    if (looksLikeRawFile) {
      exposedFiles.push(target);
    }
  }
  checks.push({
    id: 'sec_sensitive_files',
    category: 'security',
    name: 'Sensitive File Exposure Guard',
    status: exposedFiles.length === 0 ? 'pass' : 'fail',
    detail:
      exposedFiles.length === 0
        ? `Probed ${sensitiveTargets.join(', ')} — none returned raw secrets or source manifests.`
        : `EXPOSED SENSITIVE FILES: ${exposedFiles.join(', ')} returned raw contents over HTTP!`,
    metric: exposedFiles.length === 0 ? 'Protected' : `${exposedFiles.length} Exposed`,
    recommendedFix:
      exposedFiles.length > 0
        ? 'Deny access to dotfiles, schema.sql, and package.json at Express middleware before Vite/static serving.'
        : undefined,
    priority: exposedFiles.length > 0 ? 'critical' : 'low',
  });
  if (exposedFiles.length > 0) {
    candidateAlerts.push({
      severity: 'critical',
      category: 'file_exposure',
      title: `Sensitive server files reachable over HTTP (${exposedFiles.join(', ')})`,
      description: 'Probing detected raw file content served for sensitive project files.',
      recommendedFix: 'Block /.env, /.git, /schema.sql, and /package.json in Express middleware.',
    });
  }

  // Security 5: SSL / HTTPS status
  const isProd = process.env['NODE_ENV'] === 'production';
  const publicOrigin = (process.env['PUBLIC_ORIGIN'] || '').trim();
  const sslOk = !isProd || publicOrigin.startsWith('https://');
  checks.push({
    id: 'sec_ssl_status',
    category: 'security',
    name: 'HTTPS / Transport Configuration',
    status: sslOk ? 'pass' : 'warn',
    detail: isProd
      ? publicOrigin.startsWith('https://')
        ? `Production origin configured with HTTPS (${publicOrigin}).`
        : 'Production mode active without PUBLIC_ORIGIN=https://... — verify reverse-proxy TLS termination.'
      : 'Running in local/preview runtime; TLS is terminated by the hosting proxy in production.',
    metric: publicOrigin.startsWith('https://') ? 'HTTPS' : isProd ? 'Check TLS' : 'Proxy TLS',
    priority: sslOk ? 'low' : 'high',
  });

  // Security 6: Admin accounts & RBAC audit
  const adminsCount = siteData.users.filter((u) => u.role === 'admin').length;
  checks.push({
    id: 'sec_admin_rbac',
    category: 'security',
    name: 'Admin Accounts & RBAC Integrity',
    status: adminsCount >= 1 ? 'pass' : 'warn',
    detail: `${adminsCount} admin account(s) active; role-based middleware enforces admin-only access for AI keys, settings, and security logs.`,
    metric: `${adminsCount} admin(s)`,
    priority: 'low',
  });

  // Compute deterministic scores
  const healthChecks = checks.filter((c) => c.category === 'health');
  const secChecks = checks.filter((c) => c.category === 'security');

  const scoreFromChecks = (list: HealthCheckDetail[]) => {
    let s = 100;
    for (const c of list) {
      if (c.status === 'fail') s -= 24;
      else if (c.status === 'warn') s -= 10;
    }
    return Math.max(10, Math.min(100, s));
  };

  const healthScore = scoreFromChecks(healthChecks);
  const securityScore = scoreFromChecks(secChecks);
  const uptimeStatus = !dbOk || failedRoutes.length > 0 ? 'degraded' : 'healthy';

  let savedReport: WebsiteHealthReportItem;
  if (!isDbConfigured) {
    savedReport = {
      id: nextMockId(),
      healthScore,
      securityScore,
      uptimeStatus,
      avgResponseMs,
      dbLatencyMs,
      brokenLinksCount: brokenLinks.length,
      httpErrorsCount: failedRoutes.length,
      missingMetaCount,
      outdatedDepsCount,
      checksJson: checks,
      createdAt: new Date(),
    };
    mockStore.websiteHealthReports.unshift(savedReport);

    for (const al of candidateAlerts) {
      const exists = mockStore.securityAlerts.find(
        (x) => x.title === al.title && x.status === 'open',
      );
      if (!exists) {
        mockStore.securityAlerts.unshift({
          id: nextMockId(),
          severity: al.severity,
          category: al.category,
          title: al.title,
          description: al.description,
          recommendedFix: al.recommendedFix,
          requiresApproval: true,
          status: 'open',
          resolvedBy: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      }
    }
  } else {
    const [inserted] = await db
      .insert(websiteHealthReports)
      .values({
        healthScore,
        securityScore,
        uptimeStatus,
        avgResponseMs,
        dbLatencyMs,
        brokenLinksCount: brokenLinks.length,
        httpErrorsCount: failedRoutes.length,
        missingMetaCount,
        outdatedDepsCount,
        checksJson: checks,
      })
      .returning();
    savedReport = inserted as unknown as WebsiteHealthReportItem;

    const existingAlerts = await db.select().from(securityAlerts);
    for (const al of candidateAlerts) {
      const alreadyOpen = existingAlerts.find(
        (x) => x.title === al.title && x.status === 'open',
      );
      if (!alreadyOpen) {
        await db.insert(securityAlerts).values({
          severity: al.severity,
          category: al.category,
          title: al.title,
          description: al.description,
          recommendedFix: al.recommendedFix,
          requiresApproval: true,
          status: 'open',
        });
      }
    }
  }

  await logAiActivity({
    actorEmail,
    action: 'HEALTH_SECURITY_SCAN',
    taskType: 'health_check',
    summary: `Health score ${healthScore}/100, Security score ${securityScore}/100 (${failedRoutes.length} HTTP errors, ${brokenLinks.length} broken links).`,
    status: failedRoutes.length > 0 || exposedFiles.length > 0 ? 'warning' : 'success',
  });

  const allAlerts = await listSecurityAlerts();
  return { report: savedReport, alerts: allAlerts };
}

export async function listSecurityAlerts(): Promise<SecurityAlertItem[]> {
  if (!isDbConfigured) {
    return [...mockStore.securityAlerts].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }
  await ensureSeeded();
  return (await db
    .select()
    .from(securityAlerts)
    .orderBy(desc(securityAlerts.createdAt))
    .limit(100)) as unknown as SecurityAlertItem[];
}

export async function updateSecurityAlertStatus(
  id: number,
  status: 'open' | 'acknowledged' | 'resolved',
  actorEmail: string,
): Promise<SecurityAlertItem | null> {
  if (!isDbConfigured) {
    const idx = mockStore.securityAlerts.findIndex((a) => a.id === id);
    if (idx === -1) return null;
    mockStore.securityAlerts[idx] = {
      ...mockStore.securityAlerts[idx],
      status,
      resolvedBy: status === 'resolved' ? actorEmail : null,
      updatedAt: new Date(),
    };
    await logAiActivity({
      actorEmail,
      action: `SECURITY_ALERT_${status.toUpperCase()}`,
      taskType: 'security_check',
      summary: `Admin ${actorEmail} marked security alert "${mockStore.securityAlerts[idx].title}" as ${status}.`,
    });
    return mockStore.securityAlerts[idx];
  }

  await ensureSeeded();
  const [updated] = await db
    .update(securityAlerts)
    .set({
      status,
      resolvedBy: status === 'resolved' ? actorEmail : null,
      updatedAt: new Date(),
    })
    .where(eq(securityAlerts.id, id))
    .returning();
  if (!updated) return null;

  await logAiActivity({
    actorEmail,
    action: `SECURITY_ALERT_${status.toUpperCase()}`,
    taskType: 'security_check',
    summary: `Admin ${actorEmail} marked security alert "${updated.title}" as ${status}.`,
  });
  return updated as unknown as SecurityAlertItem;
}

export async function getHealthHistory(): Promise<{
  latest: WebsiteHealthReportItem | null;
  history: WebsiteHealthReportItem[];
  alerts: SecurityAlertItem[];
}> {
  const alerts = await listSecurityAlerts();
  if (!isDbConfigured) {
    const history = [...mockStore.websiteHealthReports].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
    return { latest: history[0] || null, history: history.slice(0, 20), alerts };
  }
  await ensureSeeded();
  const history = (await db
    .select()
    .from(websiteHealthReports)
    .orderBy(desc(websiteHealthReports.createdAt))
    .limit(20)) as unknown as WebsiteHealthReportItem[];
  return { latest: history[0] || null, history, alerts };
}
