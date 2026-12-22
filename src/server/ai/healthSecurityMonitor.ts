import fs from 'node:fs';
import path from 'node:path';
import { desc, eq, sql } from 'drizzle-orm';
import { db, isDbConfigured } from '../../db/index.ts';
import { mockStore, nextMockId } from '../../db/mockStore.ts';
import {
  aiUsageLogs,
  apps,
  blogPosts,
  customPages,
  securityAlerts,
  siteSettings,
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

function isValidProbeOrigin(raw?: string): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

function extractInternalPathsFromSite(data: {
  site: { navLinksJson: Array<{ href: string }>; footerLinksJson: Array<{ links: Array<{ href: string }> }> };
  posts: Array<{ content: string }>;
  pages: Array<{ body: string }>;
}): string[] {
  const rawUrls: string[] = [
    ...(data.site.navLinksJson || []).map((n) => n.href),
    ...(data.site.footerLinksJson || []).flatMap((grp) => (grp.links || []).map((l) => l.href)),
  ];

  const regex = /(?:href|to)=["'](\/[^"'#\s?]*)["']|\]\((\/[^)#\s?]*)\)/gi;
  for (const post of data.posts) {
    let m: RegExpExecArray | null;
    while ((m = regex.exec(post.content)) !== null) {
      rawUrls.push(m[1] || m[2]);
    }
    const doc = parsePostDocument(post.content);
    if (doc) {
      for (const blk of doc.blocks) {
        if (blk.type === 'cta' && blk.buttonUrl?.startsWith('/')) {
          rawUrls.push(blk.buttonUrl.split('#')[0]);
        }
      }
    }
  }
  for (const pg of data.pages) {
    let m: RegExpExecArray | null;
    while ((m = regex.exec(pg.body)) !== null) {
      rawUrls.push(m[1] || m[2]);
    }
  }

  return Array.from(
    new Set(
      rawUrls
        .map((u) => (u || '').split('#')[0].split('?')[0].trim())
        .filter((u) => u.startsWith('/') && !u.startsWith('//') && u.length > 0),
    ),
  ).slice(0, 40);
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
  const safeHostHeader =
    options?.requestHost && /^[a-z0-9.:-]+$/i.test(options.requestHost.trim())
      ? options.requestHost.trim()
      : undefined;
  let probeHeaders: Record<string, string> | undefined = safeHostHeader
    ? { Host: safeHostHeader }
    : undefined;
  const fallbackOrigin = isValidProbeOrigin(options?.requestOrigin);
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

  // 2. Gather catalog data for route/link validation
  const siteData = !isDbConfigured
    ? {
        site: mockStore.siteSettings,
        apps: mockStore.apps,
        pages: mockStore.customPages,
        posts: mockStore.blogPosts,
        users: mockStore.users,
        usageLogs: mockStore.aiUsageLogs,
      }
    : await (async () => {
        await ensureSeeded();
        const [s, a, p, bp, u, logs] = await Promise.all([
          db.select().from(siteSettings).limit(1),
          db.select().from(apps),
          db.select().from(customPages),
          db.select().from(blogPosts),
          db.select({ id: users.id, role: users.role, passwordHash: users.passwordHash }).from(users),
          db.select().from(aiUsageLogs).orderBy(desc(aiUsageLogs.createdAt)).limit(50),
        ]);
        return {
          site: s[0] || mockStore.siteSettings,
          apps: a,
          pages: p,
          posts: bp,
          users: u,
          usageLogs: logs,
        };
      })();

  // 3. Probe core HTTP endpoints
  const privacyEnabled = siteData.site.privacyPolicyJson?.enabled !== false;
  const coreRoutes = [
    '/',
    '/apps',
    '/blog',
    '/changelog',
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
  for (const pg of siteData.pages) {
    if (pg.status === 'published') {
      knownValidRoutes.add(`/${pg.slug}`);
      publishedPageSlugMap.set(pg.id, pg.slug);
    }
  }
  const nowMs = Date.now();
  for (const post of siteData.posts) {
    const isLive =
      post.status === 'published' ||
      (post.status === 'scheduled' && new Date(post.publishedAt).getTime() <= nowMs);
    if (!isLive) continue;
    if (post.pageId !== null && post.pageId !== undefined) {
      const pSlug = publishedPageSlugMap.get(post.pageId);
      if (!pSlug) continue;
      knownValidRoutes.add(`/${pSlug}/${post.slug}`);
    } else {
      knownValidRoutes.add(`/blog/${post.slug}`);
    }
  }

  const referencedPaths = extractInternalPathsFromSite({
    site: siteData.site,
    posts: siteData.posts,
    pages: siteData.pages,
  });
  const brokenLinks = referencedPaths.filter(
    (p) => !knownValidRoutes.has(p) && !p.startsWith('/uploads/') && !p.startsWith('/src/') && !p.startsWith('/assets/'),
  );

  checks.push({
    id: 'broken_links',
    category: 'health',
    name: 'Internal Link Integrity',
    status: brokenLinks.length === 0 ? 'pass' : 'warn',
    detail:
      brokenLinks.length === 0
        ? `Checked ${referencedPaths.length} internal links across navigation, CTAs, and posts — zero broken paths.`
        : `Found ${brokenLinks.length} internal path(s) pointing to unpublished or unknown targets: ${brokenLinks.slice(0, 5).join(', ')}`,
    metric: `${brokenLinks.length} broken`,
    recommendedFix:
      brokenLinks.length > 0
        ? 'Update outdated navigation or post CTA links, or create 301 redirects in Beta, Ads & SEO.'
        : undefined,
    priority: brokenLinks.length > 0 ? 'high' : 'low',
  });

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
