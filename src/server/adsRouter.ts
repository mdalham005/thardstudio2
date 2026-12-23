import express from 'express';
import { asc, eq, gte } from 'drizzle-orm';
import { z } from 'zod';
import { db, isDbConfigured } from '../db/index.ts';
import { mockStore, nextMockId } from '../db/mockStore.ts';
import { adEvents, adUnits, blogPosts, customPages, siteSettings } from '../db/schema.ts';
import { ensureSeeded } from '../db/seed.ts';
import { parsePostDocument, serializePostDocument } from '../lib/postBlocks.ts';
import { requireAdmin, requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { auditAdsTxtConfig } from './adsAudit.ts';
import type {
  AdAlignOption,
  AdAnalyticsDayRow,
  AdAnalyticsPageRow,
  AdAnalyticsResponse,
  AdAnalyticsUnitRow,
  AdDeviceTarget,
  AdFormatType,
  AdPlacementType,
  AdRenderMode,
  AdUnitItem,
  AdUnitUsedPost,
} from '../types/ads.ts';

export const adsPublicRouter = express.Router();
export const adsAdminRouter = express.Router();

const adTypeEnum = z.enum(['html', 'script', 'adsense', 'iframe', 'banner', 'native', 'custom']);
const placementEnum = z.enum(['post_inline', 'post_top', 'post_bottom', 'global', 'sidebar', 'custom']);
const renderModeEnum = z.enum(['iframe', 'direct']);
const deviceTargetEnum = z.enum(['all', 'desktop', 'mobile']);
const alignEnum = z.enum(['left', 'center', 'right', 'full']);

const adKeySchema = z
  .string()
  .trim()
  .min(2)
  .max(64)
  .regex(/^[a-z0-9][a-z0-9-_]*$/i, 'Use letters, numbers, hyphens, or underscores');

const createAdSchema = z.object({
  key: adKeySchema,
  name: z.string().trim().min(2).max(100),
  adType: adTypeEnum.default('html'),
  placement: placementEnum.default('post_inline'),
  code: z.string().max(50000).default(''),
  renderMode: renderModeEnum.default('iframe'),
  deviceTarget: deviceTargetEnum.default('all'),
  enabled: z.boolean().default(true),
  label: z.string().trim().max(40).default('Advertisement'),
  showLabel: z.boolean().default(true),
  align: alignEnum.default('center'),
  maxWidth: z.number().int().min(0).max(2000).default(0),
  minHeight: z.number().int().min(0).max(1200).default(0),
  notes: z.string().trim().max(500).default(''),
});

const updateAdSchema = createAdSchema.partial().extend({
  propagateKeyRename: z.boolean().optional(),
});

const bulkToggleSchema = z.object({
  enabled: z.boolean(),
});

function normalizeKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

function toAdUnitItem(
  row: typeof adUnits.$inferSelect | AdUnitItem,
  usedPosts?: AdUnitUsedPost[],
): AdUnitItem {
  return {
    id: row.id,
    key: row.key,
    name: row.name,
    adType: row.adType as AdFormatType,
    placement: row.placement as AdPlacementType,
    code: row.code || '',
    renderMode: (row.renderMode === 'direct' ? 'direct' : 'iframe') as AdRenderMode,
    deviceTarget: (['all', 'desktop', 'mobile'].includes(row.deviceTarget)
      ? row.deviceTarget
      : 'all') as AdDeviceTarget,
    enabled: Boolean(row.enabled),
    label: row.label || 'Advertisement',
    showLabel: row.showLabel !== false,
    align: (['left', 'center', 'right', 'full'].includes(row.align)
      ? row.align
      : 'center') as AdAlignOption,
    maxWidth: Number.isFinite(row.maxWidth) ? row.maxWidth : 0,
    minHeight: Number.isFinite(row.minHeight) ? row.minHeight : 0,
    notes: row.notes || '',
    ...(usedPosts !== undefined ? { usedInPosts: usedPosts.length, usedPosts } : {}),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function stripCodeForSummary(unit: AdUnitItem) {
  return {
    id: unit.id,
    key: unit.key,
    name: unit.name,
    adType: unit.adType,
    placement: unit.placement,
    renderMode: unit.renderMode,
    deviceTarget: unit.deviceTarget,
    enabled: unit.enabled,
    label: unit.label,
    showLabel: unit.showLabel,
    align: unit.align,
    maxWidth: unit.maxWidth,
    minHeight: unit.minHeight,
    hasCode: Boolean(unit.code && unit.code.trim().length > 0),
    usedInPosts: unit.usedInPosts ?? 0,
    usedPosts: unit.usedPosts ?? [],
  };
}

async function computeAdUsageMap(): Promise<Map<string, AdUnitUsedPost[]>> {
  const map = new Map<string, AdUnitUsedPost[]>();
  const postRows = !isDbConfigured
    ? mockStore.blogPosts.map((p) => ({
        id: p.id,
        title: p.title,
        slug: p.slug,
        status: p.status,
        content: p.content,
      }))
    : await db
        .select({
          id: blogPosts.id,
          title: blogPosts.title,
          slug: blogPosts.slug,
          status: blogPosts.status,
          content: blogPosts.content,
        })
        .from(blogPosts);

  const pageRows = !isDbConfigured
    ? mockStore.customPages.map((pg) => ({
        id: pg.id,
        title: pg.title,
        slug: pg.slug,
        status: pg.status,
        content: pg.body,
      }))
    : await db
        .select({
          id: customPages.id,
          title: customPages.title,
          slug: customPages.slug,
          status: customPages.status,
          content: customPages.body,
        })
        .from(customPages);

  const recordUsage = (
    rows: Array<{ id: number; title: string; slug: string; status: string; content: string }>,
    kind: 'post' | 'page',
  ) => {
    for (const row of rows) {
      const doc = parsePostDocument(row.content || '');
      if (!doc) continue;
      const seenKeys = new Set<string>();
      for (const block of doc.blocks) {
        if (block.type === 'ad' && block.adUnitKey) {
          seenKeys.add(block.adUnitKey);
        }
      }
      const ref: AdUnitUsedPost = {
        id: row.id,
        title: row.title,
        slug: row.slug,
        status: row.status,
        kind,
      };
      for (const key of seenKeys) {
        const list = map.get(key) || [];
        list.push(ref);
        map.set(key, list);
      }
    }
  };

  recordUsage(postRows, 'post');
  recordUsage(pageRows, 'page');
  return map;
}

async function propagateAdKeyRename(oldKey: string, newKey: string): Promise<number> {
  if (!oldKey || !newKey || oldKey === newKey) return 0;
  let updatedCount = 0;

  if (!isDbConfigured) {
    for (const post of mockStore.blogPosts) {
      const doc = parsePostDocument(post.content || '');
      if (!doc) continue;
      let changed = false;
      const nextBlocks = doc.blocks.map((block) => {
        if (block.type === 'ad' && block.adUnitKey === oldKey) {
          changed = true;
          return { ...block, adUnitKey: newKey };
        }
        return block;
      });
      if (changed) {
        post.content = serializePostDocument({ ...doc, blocks: nextBlocks });
        post.updatedAt = new Date();
        updatedCount += 1;
      }
    }
    for (const pg of mockStore.customPages) {
      const doc = parsePostDocument(pg.body || '');
      if (!doc) continue;
      let changed = false;
      const nextBlocks = doc.blocks.map((block) => {
        if (block.type === 'ad' && block.adUnitKey === oldKey) {
          changed = true;
          return { ...block, adUnitKey: newKey };
        }
        return block;
      });
      if (changed) {
        pg.body = serializePostDocument({ ...doc, blocks: nextBlocks });
        pg.updatedAt = new Date();
        updatedCount += 1;
      }
    }
    return updatedCount;
  }

  const rows = await db
    .select({ id: blogPosts.id, content: blogPosts.content })
    .from(blogPosts);

  for (const row of rows) {
    const doc = parsePostDocument(row.content || '');
    if (!doc) continue;
    let changed = false;
    const nextBlocks = doc.blocks.map((block) => {
      if (block.type === 'ad' && block.adUnitKey === oldKey) {
        changed = true;
        return { ...block, adUnitKey: newKey };
      }
      return block;
    });
    if (changed) {
      await db
        .update(blogPosts)
        .set({
          content: serializePostDocument({ ...doc, blocks: nextBlocks }),
          updatedAt: new Date(),
        })
        .where(eq(blogPosts.id, row.id));
      updatedCount += 1;
    }
  }

  const pageRows = await db
    .select({ id: customPages.id, body: customPages.body })
    .from(customPages);

  for (const row of pageRows) {
    const doc = parsePostDocument(row.body || '');
    if (!doc) continue;
    let changed = false;
    const nextBlocks = doc.blocks.map((block) => {
      if (block.type === 'ad' && block.adUnitKey === oldKey) {
        changed = true;
        return { ...block, adUnitKey: newKey };
      }
      return block;
    });
    if (changed) {
      await db
        .update(customPages)
        .set({
          body: serializePostDocument({ ...doc, blocks: nextBlocks }),
          updatedAt: new Date(),
        })
        .where(eq(customPages.id, row.id));
      updatedCount += 1;
    }
  }
  return updatedCount;
}

// ---------- PUBLIC ROUTE (Enabled ad units only) ----------
adsPublicRouter.get('/', async (_req, res) => {
  try {
    let items: AdUnitItem[];
    if (!isDbConfigured) {
      items = mockStore.adUnits
        .filter((u) => u.enabled && u.code.trim().length > 0)
        .map((u) => toAdUnitItem(u));
    } else {
      await ensureSeeded();
      const rows = await db
        .select()
        .from(adUnits)
        .where(eq(adUnits.enabled, true))
        .orderBy(asc(adUnits.id));
      items = rows.filter((r) => (r.code || '').trim().length > 0).map((r) => toAdUnitItem(r));
    }

    res.json({
      ads: items.map((u) => ({
        id: u.id,
        key: u.key,
        name: u.name,
        adType: u.adType,
        placement: u.placement,
        code: u.code,
        renderMode: u.renderMode,
        deviceTarget: u.deviceTarget,
        enabled: u.enabled,
        label: u.label,
        showLabel: u.showLabel,
        align: u.align,
        maxWidth: u.maxWidth,
        minHeight: u.minHeight,
      })),
    });
  } catch (err) {
    console.error('Public ads fetch error:', err);
    res.status(500).json({ error: 'Failed to load ad units' });
  }
});

function detectFrameMinHeight(code: string, configuredMinHeight: number): number {
  if (configuredMinHeight >= 40) return Math.min(1200, configuredMinHeight);
  if (/\batOptions\s*=/i.test(code || '')) {
    const hMatch = code.match(/['"]?height['"]?\s*:\s*(\d{2,4})/i);
    const parsedH = hMatch ? Number(hMatch[1]) : 0;
    if (parsedH >= 40 && parsedH <= 1200) return parsedH;
  }
  return 90;
}

adsPublicRouter.get('/frame/:key', async (req, res) => {
  const keyCheck = adKeySchema.safeParse(req.params.key);
  if (!keyCheck.success) {
    res.status(400).type('text/plain').send('Invalid ad slot key');
    return;
  }
  const normalizedKey = normalizeKey(keyCheck.data);

  try {
    let unit: AdUnitItem | null = null;
    if (!isDbConfigured) {
      const found = mockStore.adUnits.find(
        (u) => u.key === normalizedKey && u.enabled && u.code.trim().length > 0,
      );
      unit = found ? toAdUnitItem(found) : null;
    } else {
      await ensureSeeded();
      const [row] = await db
        .select()
        .from(adUnits)
        .where(eq(adUnits.key, normalizedKey))
        .limit(1);
      if (row && row.enabled && (row.code || '').trim().length > 0) {
        unit = toAdUnitItem(row);
      }
    }

    if (!unit) {
      res.status(404).type('text/plain').send('Ad slot not available');
      return;
    }

    const safeMin = detectFrameMinHeight(unit.code, unit.minHeight);
    const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<meta name="robots" content="noindex,nofollow" />
<meta http-equiv="Content-Security-Policy" content="object-src 'none'; base-uri 'none';" />
<style>
  html, body {
    margin: 0;
    padding: 0;
    background: transparent;
    font-family: system-ui, -apple-system, sans-serif;
    overflow: hidden;
    display: flex;
    justify-content: center;
    align-items: center;
    min-height: ${safeMin}px;
  }
  img, video { max-width: 100%; height: auto; }
  iframe { max-width: 100%; border: 0; border-radius: 0; display: block; }
  .ad-root { width: 100%; display: flex; justify-content: center; align-items: center; overflow: visible; }
</style>
</head>
<body>
<div class="ad-root" id="ad-root">${unit.code}</div>
<script>
  (function () {
    var targetOrigin = '*';
    try {
      if (document.referrer) {
        targetOrigin = new URL(document.referrer).origin;
      }
    } catch (e) {
      targetOrigin = '*';
    }
    function sendHeight() {
      var root = document.getElementById('ad-root') || document.body;
      var innerFrame = root.querySelector('iframe');
      var frameH = innerFrame ? (Number(innerFrame.getAttribute('height')) || innerFrame.offsetHeight || 0) : 0;
      var h = Math.max(frameH, root.offsetHeight, root.scrollHeight, ${safeMin});
      if (h > 0 && h <= 1600) {
        parent.postMessage({ type: 'thard-ad-height', height: Math.ceil(h) }, targetOrigin);
      }
    }
    document.addEventListener('click', function (e) {
      var target = e.target;
      if (target && target.closest && target.closest('a, button, [data-ad-click]')) {
        parent.postMessage({ type: 'thard-ad-click' }, targetOrigin);
      }
    }, true);
    window.addEventListener('load', sendHeight);
    setTimeout(sendHeight, 300);
    setTimeout(sendHeight, 1200);
    setTimeout(sendHeight, 2500);
    if (window.ResizeObserver) {
      new ResizeObserver(sendHeight).observe(document.body);
    }
  })();
</script>
</body>
</html>`;

    res
      .status(200)
      .setHeader('Content-Type', 'text/html; charset=utf-8')
      .setHeader('Content-Security-Policy', "frame-ancestors 'self'; object-src 'none'; base-uri 'none'")
      .setHeader('X-Content-Type-Options', 'nosniff')
      .setHeader('X-Robots-Tag', 'noindex, nofollow')
      .setHeader('Cache-Control', 'no-store')
      .send(html);
  } catch (err) {
    console.error('Public ad frame error:', err);
    res.status(500).type('text/plain').send('Ad frame error');
  }
});

// ---------- PUBLIC EVENT TRACKING (Impression / Click) ----------
const adEventSchema = z.object({
  adUnitKey: adKeySchema,
  eventType: z.enum(['impression', 'click']),
  pagePath: z.string().trim().max(240).default('/'),
  pageType: z.enum(['post', 'page', 'other']).default('other'),
  deviceType: z.enum(['desktop', 'mobile']).default('desktop'),
});

const eventRateMap = new Map<string, { count: number; resetAt: number }>();

function checkAdEventRate(ip: string): boolean {
  const now = Date.now();
  const key = ip || 'unknown';
  const entry = eventRateMap.get(key);
  if (!entry || entry.resetAt <= now) {
    if (eventRateMap.size > 2000) eventRateMap.clear();
    eventRateMap.set(key, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 120) return false;
  entry.count += 1;
  return true;
}

function sanitizePagePath(raw: string): string {
  const cleaned = (raw || '/').split('?')[0].split('#')[0].trim();
  if (!cleaned.startsWith('/')) return '/';
  return cleaned.slice(0, 200);
}

adsPublicRouter.post('/event', async (req, res) => {
  if (!checkAdEventRate(req.ip || '')) {
    res.status(429).json({ error: 'Too many events' });
    return;
  }
  const parsed = adEventSchema.safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid ad event payload' });
    return;
  }

  const normalizedKey = normalizeKey(parsed.data.adUnitKey);
  const safePath = sanitizePagePath(parsed.data.pagePath);

  try {
    if (!isDbConfigured) {
      const exists = mockStore.adUnits.some((u) => u.key === normalizedKey && u.enabled);
      if (!exists) {
        res.json({ recorded: false });
        return;
      }
      mockStore.adEvents.push({
        id: nextMockId(),
        adUnitKey: normalizedKey,
        eventType: parsed.data.eventType,
        pagePath: safePath,
        pageType: parsed.data.pageType,
        deviceType: parsed.data.deviceType,
        createdAt: new Date(),
      });
      if (mockStore.adEvents.length > 50000) {
        mockStore.adEvents.splice(0, mockStore.adEvents.length - 50000);
      }
      res.status(201).json({ recorded: true });
      return;
    }

    await ensureSeeded();
    const [exists] = await db
      .select({ id: adUnits.id })
      .from(adUnits)
      .where(eq(adUnits.key, normalizedKey))
      .limit(1);
    if (!exists) {
      res.json({ recorded: false });
      return;
    }

    await db.insert(adEvents).values({
      adUnitKey: normalizedKey,
      eventType: parsed.data.eventType,
      pagePath: safePath,
      pageType: parsed.data.pageType,
      deviceType: parsed.data.deviceType,
    });
    res.status(201).json({ recorded: true });
  } catch (err) {
    console.error('Public ad event error:', err);
    res.status(500).json({ error: 'Failed to record event' });
  }
});

// ---------- ADMIN / EDITOR ROUTES (all require authentication) ----------
adsAdminRouter.use(requireAuth);

adsAdminRouter.get('/', async (req: AuthRequest, res) => {
  try {
    const isAdmin = req.authUser?.role === 'admin';
    let rows: Array<typeof adUnits.$inferSelect | AdUnitItem>;
    if (!isDbConfigured) {
      rows = [...mockStore.adUnits].sort((a, b) => a.id - b.id);
    } else {
      await ensureSeeded();
      rows = await db.select().from(adUnits).orderBy(asc(adUnits.id));
    }

    const usageMap = await computeAdUsageMap().catch(() => new Map<string, AdUnitUsedPost[]>());
    const items = rows.map((r) => toAdUnitItem(r, usageMap.get(r.key) || []));

    res.json({
      ads: isAdmin ? items : items.map(stripCodeForSummary),
    });
  } catch (err) {
    console.error('Admin ads list error:', err);
    res.status(500).json({ error: 'Failed to load ad units' });
  }
});

// ---------- ADMIN AD ANALYTICS ----------
function calcCtr(clicks: number, impressions: number): number {
  if (impressions <= 0) return 0;
  return Number(((clicks / impressions) * 100).toFixed(2));
}

adsAdminRouter.get('/analytics', requireAdmin, async (req: AuthRequest, res) => {
  const rawRange = String(req.query.range || '30d');
  const range: '7d' | '30d' | '90d' | 'all' =
    rawRange === '7d' || rawRange === '90d' || rawRange === 'all' ? rawRange : '30d';

  const days = range === '7d' ? 7 : range === '30d' ? 30 : range === '90d' ? 90 : null;
  const since = days ? new Date(Date.now() - days * 86_400_000) : null;

  try {
    let units: Array<{
      key: string;
      name: string;
      adType: string;
      placement: string;
      enabled: boolean;
    }>;
    let events: Array<{
      adUnitKey: string;
      eventType: string;
      pagePath: string;
      pageType: string;
      deviceType: string;
      createdAt: Date | string;
    }>;
    let postTitles = new Map<string, string>();
    let pageTitles = new Map<string, string>();

    if (!isDbConfigured) {
      units = mockStore.adUnits.map((u) => ({
        key: u.key,
        name: u.name,
        adType: u.adType,
        placement: u.placement,
        enabled: u.enabled,
      }));
      events = since
        ? mockStore.adEvents.filter((e) => new Date(e.createdAt).getTime() >= since.getTime())
        : [...mockStore.adEvents];
      for (const p of mockStore.blogPosts) postTitles.set(p.slug, p.title);
      for (const pg of mockStore.customPages) pageTitles.set(pg.slug, pg.title);
    } else {
      await ensureSeeded();
      units = await db
        .select({
          key: adUnits.key,
          name: adUnits.name,
          adType: adUnits.adType,
          placement: adUnits.placement,
          enabled: adUnits.enabled,
        })
        .from(adUnits)
        .orderBy(asc(adUnits.id));
      events = since
        ? await db
            .select({
              adUnitKey: adEvents.adUnitKey,
              eventType: adEvents.eventType,
              pagePath: adEvents.pagePath,
              pageType: adEvents.pageType,
              deviceType: adEvents.deviceType,
              createdAt: adEvents.createdAt,
            })
            .from(adEvents)
            .where(gte(adEvents.createdAt, since))
        : await db
            .select({
              adUnitKey: adEvents.adUnitKey,
              eventType: adEvents.eventType,
              pagePath: adEvents.pagePath,
              pageType: adEvents.pageType,
              deviceType: adEvents.deviceType,
              createdAt: adEvents.createdAt,
            })
            .from(adEvents);
      const pRows = await db.select({ slug: blogPosts.slug, title: blogPosts.title }).from(blogPosts);
      const pgRows = await db
        .select({ slug: customPages.slug, title: customPages.title })
        .from(customPages);
      for (const p of pRows) postTitles.set(p.slug, p.title);
      for (const pg of pgRows) pageTitles.set(pg.slug, pg.title);
    }

    const unitLookup = new Map(units.map((u) => [u.key, u]));
    const unitStats = new Map<string, { impressions: number; clicks: number }>();
    const pageStats = new Map<
      string,
      { pageType: 'post' | 'page' | 'other'; impressions: number; clicks: number }
    >();
    const dayStats = new Map<string, { impressions: number; clicks: number }>();

    let impressions = 0;
    let clicks = 0;
    let desktopImpressions = 0;
    let mobileImpressions = 0;
    let desktopClicks = 0;
    let mobileClicks = 0;

    for (const ev of events) {
      const isClick = ev.eventType === 'click';
      const isMobile = ev.deviceType === 'mobile';
      if (isClick) {
        clicks += 1;
        if (isMobile) mobileClicks += 1;
        else desktopClicks += 1;
      } else {
        impressions += 1;
        if (isMobile) mobileImpressions += 1;
        else desktopImpressions += 1;
      }

      const uEntry = unitStats.get(ev.adUnitKey) || { impressions: 0, clicks: 0 };
      if (isClick) uEntry.clicks += 1;
      else uEntry.impressions += 1;
      unitStats.set(ev.adUnitKey, uEntry);

      const safePath = sanitizePagePath(ev.pagePath);
      const pType: 'post' | 'page' | 'other' =
        ev.pageType === 'post' || ev.pageType === 'page' ? ev.pageType : 'other';
      const pEntry = pageStats.get(safePath) || { pageType: pType, impressions: 0, clicks: 0 };
      if (isClick) pEntry.clicks += 1;
      else pEntry.impressions += 1;
      pageStats.set(safePath, pEntry);

      const dayKey = new Date(ev.createdAt).toISOString().slice(0, 10);
      const dEntry = dayStats.get(dayKey) || { impressions: 0, clicks: 0 };
      if (isClick) dEntry.clicks += 1;
      else dEntry.impressions += 1;
      dayStats.set(dayKey, dEntry);
    }

    const byUnitKeys = new Set<string>([...units.map((u) => u.key), ...unitStats.keys()]);
    const byUnit: AdAnalyticsUnitRow[] = Array.from(byUnitKeys)
      .map((key) => {
        const meta = unitLookup.get(key);
        const s = unitStats.get(key) || { impressions: 0, clicks: 0 };
        return {
          key,
          name: meta?.name || key,
          adType: meta?.adType || 'custom',
          placement: meta?.placement || 'custom',
          enabled: meta ? meta.enabled : false,
          impressions: s.impressions,
          clicks: s.clicks,
          ctr: calcCtr(s.clicks, s.impressions),
        };
      })
      .sort((a, b) => b.impressions - a.impressions || b.clicks - a.clicks);

    const byPage: AdAnalyticsPageRow[] = Array.from(pageStats.entries())
      .map(([pagePath, s]) => {
        const parts = pagePath.split('/').filter(Boolean);
        const lastSlug = parts[parts.length - 1] || '';
        const title =
          s.pageType === 'post'
            ? postTitles.get(lastSlug) || pagePath
            : s.pageType === 'page'
              ? pageTitles.get(lastSlug) || pagePath
              : pagePath === '/'
                ? 'Home'
                : pagePath;
        return {
          pagePath,
          pageType: s.pageType,
          title,
          impressions: s.impressions,
          clicks: s.clicks,
          ctr: calcCtr(s.clicks, s.impressions),
        };
      })
      .sort((a, b) => b.impressions - a.impressions || b.clicks - a.clicks)
      .slice(0, 50);

    const dayCount = days || 30;
    const byDay: AdAnalyticsDayRow[] = [];
    if (range !== 'all' || dayStats.size === 0) {
      for (let i = dayCount - 1; i >= 0; i -= 1) {
        const d = new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10);
        const s = dayStats.get(d) || { impressions: 0, clicks: 0 };
        byDay.push({ date: d, impressions: s.impressions, clicks: s.clicks });
      }
    } else {
      for (const [date, s] of Array.from(dayStats.entries()).sort((a, b) => a[0].localeCompare(b[0]))) {
        byDay.push({ date, impressions: s.impressions, clicks: s.clicks });
      }
    }

    const payload: AdAnalyticsResponse = {
      range,
      totals: {
        impressions,
        clicks,
        ctr: calcCtr(clicks, impressions),
        trackedUnits: Array.from(unitStats.keys()).length,
        desktopImpressions,
        mobileImpressions,
        desktopClicks,
        mobileClicks,
      },
      byUnit,
      byPage,
      byDay,
    };

    res.json(payload);
  } catch (err) {
    console.error('Admin ad analytics error:', err);
    res.status(500).json({ error: 'Failed to load ad analytics' });
  }
});

adsAdminRouter.delete('/analytics', requireAdmin, async (_req: AuthRequest, res) => {
  try {
    if (!isDbConfigured) {
      const removed = mockStore.adEvents.length;
      mockStore.adEvents = [];
      res.json({ cleared: true, removed });
      return;
    }
    await ensureSeeded();
    const deleted = await db.delete(adEvents).returning({ id: adEvents.id });
    res.json({ cleared: true, removed: deleted.length });
  } catch (err) {
    console.error('Admin ad analytics clear error:', err);
    res.status(500).json({ error: 'Failed to clear ad analytics' });
  }
});

// ---------- ADMIN ADS.TXT & MONETIZATION AUDIT ----------
adsAdminRouter.get('/audit', requireAdmin, async (_req: AuthRequest, res) => {
  try {
    let adsTxt = '';
    let appAdsTxt = '';
    let units: Array<{ key: string; name: string; adType: string; code: string; enabled: boolean }> = [];

    if (!isDbConfigured) {
      adsTxt = mockStore.siteSettings.adsTxt || '';
      appAdsTxt = mockStore.siteSettings.appAdsTxt || '';
      units = mockStore.adUnits.map((u) => ({
        key: u.key,
        name: u.name,
        adType: u.adType,
        code: u.code || '',
        enabled: Boolean(u.enabled),
      }));
    } else {
      await ensureSeeded();
      const [[site], unitRows] = await Promise.all([
        db
          .select({ adsTxt: siteSettings.adsTxt, appAdsTxt: siteSettings.appAdsTxt })
          .from(siteSettings)
          .limit(1),
        db
          .select({
            key: adUnits.key,
            name: adUnits.name,
            adType: adUnits.adType,
            code: adUnits.code,
            enabled: adUnits.enabled,
          })
          .from(adUnits)
          .orderBy(asc(adUnits.id)),
      ]);
      adsTxt = site?.adsTxt || '';
      appAdsTxt = site?.appAdsTxt || '';
      units = unitRows.map((u) => ({
        key: u.key,
        name: u.name,
        adType: u.adType,
        code: u.code || '',
        enabled: Boolean(u.enabled),
      }));
    }

    const audit = auditAdsTxtConfig({ adsTxt, appAdsTxt, units });
    res.json({ audit });
  } catch (err) {
    console.error('Admin ads.txt audit error:', err);
    res.status(500).json({ error: 'Failed to run ads.txt audit' });
  }
});

// ---------- ADMIN BULK PAUSE / ENABLE ----------
adsAdminRouter.post('/bulk-toggle', requireAdmin, async (req: AuthRequest, res) => {
  const parsed = bulkToggleSchema.safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid bulk toggle payload.' });
    return;
  }

  try {
    if (!isDbConfigured) {
      const now = new Date();
      for (const u of mockStore.adUnits) {
        u.enabled = parsed.data.enabled;
        u.updatedAt = now;
      }
      res.json({ updated: mockStore.adUnits.length, enabled: parsed.data.enabled });
      return;
    }

    await ensureSeeded();
    const updated = await db
      .update(adUnits)
      .set({ enabled: parsed.data.enabled, updatedAt: new Date() })
      .returning({ id: adUnits.id });
    res.json({ updated: updated.length, enabled: parsed.data.enabled });
  } catch (err) {
    console.error('Admin ads bulk toggle error:', err);
    res.status(500).json({ error: 'Failed to update ad units' });
  }
});

// ---------- ADMIN CREATE ----------
adsAdminRouter.post('/', requireAdmin, async (req: AuthRequest, res) => {
  const parsed = createAdSchema.safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid ad unit payload.',
    });
    return;
  }

  const normalizedKey = normalizeKey(parsed.data.key);
  if (normalizedKey.length < 2) {
    res.status(400).json({ error: 'Ad unit key must be at least 2 valid characters.' });
    return;
  }

  try {
    if (!isDbConfigured) {
      if (mockStore.adUnits.some((u) => u.key === normalizedKey)) {
        res.status(409).json({ error: `Ad unit key "${normalizedKey}" already exists.` });
        return;
      }
      const now = new Date();
      const created: AdUnitItem = {
        id: nextMockId(),
        ...parsed.data,
        key: normalizedKey,
        usedInPosts: 0,
        createdAt: now,
        updatedAt: now,
      };
      mockStore.adUnits.push(created);
      res.status(201).json({ ad: created });
      return;
    }

    await ensureSeeded();
    const [existing] = await db
      .select({ id: adUnits.id })
      .from(adUnits)
      .where(eq(adUnits.key, normalizedKey))
      .limit(1);
    if (existing) {
      res.status(409).json({ error: `Ad unit key "${normalizedKey}" already exists.` });
      return;
    }

    const [inserted] = await db
      .insert(adUnits)
      .values({
        key: normalizedKey,
        name: parsed.data.name,
        adType: parsed.data.adType,
        placement: parsed.data.placement,
        code: parsed.data.code,
        renderMode: parsed.data.renderMode,
        deviceTarget: parsed.data.deviceTarget,
        enabled: parsed.data.enabled,
        label: parsed.data.label,
        showLabel: parsed.data.showLabel,
        align: parsed.data.align,
        maxWidth: parsed.data.maxWidth,
        minHeight: parsed.data.minHeight,
        notes: parsed.data.notes,
      })
      .returning();

    res.status(201).json({ ad: toAdUnitItem(inserted, []) });
  } catch (err) {
    console.error('Admin ads create error:', err);
    res.status(500).json({ error: 'Failed to create ad unit' });
  }
});

// ---------- ADMIN UPDATE ----------
async function handleUpdateAd(req: AuthRequest, res: express.Response) {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isFinite(id) || id < 1) {
    res.status(400).json({ error: 'Invalid ad unit ID.' });
    return;
  }

  const parsed = updateAdSchema.safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid ad unit update payload.',
    });
    return;
  }

  const nextKey = parsed.data.key !== undefined ? normalizeKey(parsed.data.key) : undefined;
  if (nextKey !== undefined && nextKey.length < 2) {
    res.status(400).json({ error: 'Ad unit key must be at least 2 valid characters.' });
    return;
  }

  try {
    if (!isDbConfigured) {
      const idx = mockStore.adUnits.findIndex((u) => u.id === id);
      if (idx === -1) {
        res.status(404).json({ error: 'Ad unit not found.' });
        return;
      }
      if (nextKey && mockStore.adUnits.some((u) => u.key === nextKey && u.id !== id)) {
        res.status(409).json({ error: `Ad unit key "${nextKey}" is already in use.` });
        return;
      }
      const oldKey = mockStore.adUnits[idx].key;
      const { propagateKeyRename = true, ...fields } = parsed.data;
      const updated: AdUnitItem = {
        ...mockStore.adUnits[idx],
        ...fields,
        ...(nextKey !== undefined ? { key: nextKey } : {}),
        updatedAt: new Date(),
      };
      mockStore.adUnits[idx] = updated;
      let updatedPostsCount = 0;
      if (nextKey && nextKey !== oldKey && propagateKeyRename) {
        updatedPostsCount = await propagateAdKeyRename(oldKey, nextKey).catch(() => 0);
      }
      const usageMap = await computeAdUsageMap().catch(() => new Map<string, AdUnitUsedPost[]>());
      res.json({
        ad: toAdUnitItem(updated, usageMap.get(updated.key) || []),
        updatedPostsCount,
      });
      return;
    }

    await ensureSeeded();
    const [existing] = await db.select().from(adUnits).where(eq(adUnits.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Ad unit not found.' });
      return;
    }

    if (nextKey && nextKey !== existing.key) {
      const [conflict] = await db
        .select({ id: adUnits.id })
        .from(adUnits)
        .where(eq(adUnits.key, nextKey))
        .limit(1);
      if (conflict && conflict.id !== id) {
        res.status(409).json({ error: `Ad unit key "${nextKey}" is already in use.` });
        return;
      }
    }

    const { propagateKeyRename = true } = parsed.data;
    const [updated] = await db
      .update(adUnits)
      .set({
        ...(nextKey !== undefined ? { key: nextKey } : {}),
        ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
        ...(parsed.data.adType !== undefined ? { adType: parsed.data.adType } : {}),
        ...(parsed.data.placement !== undefined ? { placement: parsed.data.placement } : {}),
        ...(parsed.data.code !== undefined ? { code: parsed.data.code } : {}),
        ...(parsed.data.renderMode !== undefined ? { renderMode: parsed.data.renderMode } : {}),
        ...(parsed.data.deviceTarget !== undefined ? { deviceTarget: parsed.data.deviceTarget } : {}),
        ...(parsed.data.enabled !== undefined ? { enabled: parsed.data.enabled } : {}),
        ...(parsed.data.label !== undefined ? { label: parsed.data.label } : {}),
        ...(parsed.data.showLabel !== undefined ? { showLabel: parsed.data.showLabel } : {}),
        ...(parsed.data.align !== undefined ? { align: parsed.data.align } : {}),
        ...(parsed.data.maxWidth !== undefined ? { maxWidth: parsed.data.maxWidth } : {}),
        ...(parsed.data.minHeight !== undefined ? { minHeight: parsed.data.minHeight } : {}),
        ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes } : {}),
        updatedAt: new Date(),
      })
      .where(eq(adUnits.id, id))
      .returning();

    let updatedPostsCount = 0;
    if (nextKey && nextKey !== existing.key && propagateKeyRename) {
      updatedPostsCount = await propagateAdKeyRename(existing.key, nextKey).catch(() => 0);
    }

    const usageMap = await computeAdUsageMap().catch(() => new Map<string, AdUnitUsedPost[]>());
    res.json({
      ad: toAdUnitItem(updated, usageMap.get(updated.key) || []),
      updatedPostsCount,
    });
  } catch (err) {
    console.error('Admin ads update error:', err);
    res.status(500).json({ error: 'Failed to update ad unit' });
  }
}

adsAdminRouter.put('/:id', requireAdmin, handleUpdateAd);
adsAdminRouter.patch('/:id', requireAdmin, handleUpdateAd);

// ---------- ADMIN DUPLICATE ----------
adsAdminRouter.post('/:id/duplicate', requireAdmin, async (req: AuthRequest, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isFinite(id) || id < 1) {
    res.status(400).json({ error: 'Invalid ad unit ID.' });
    return;
  }

  const pickUniqueKey = (baseKey: string, existingKeys: Set<string>): string => {
    const trimmedBase = normalizeKey(baseKey).slice(0, 52) || 'ad-unit';
    let candidate = `${trimmedBase}-copy`;
    let suffix = 2;
    while (existingKeys.has(candidate)) {
      candidate = `${trimmedBase}-copy-${suffix}`;
      suffix += 1;
    }
    return candidate.slice(0, 64);
  };

  try {
    if (!isDbConfigured) {
      const source = mockStore.adUnits.find((u) => u.id === id);
      if (!source) {
        res.status(404).json({ error: 'Ad unit not found.' });
        return;
      }
      const existingKeys = new Set(mockStore.adUnits.map((u) => u.key));
      const now = new Date();
      const cloned: AdUnitItem = {
        ...source,
        id: nextMockId(),
        key: pickUniqueKey(source.key, existingKeys),
        name: `${source.name} (Copy)`.slice(0, 100),
        enabled: false,
        usedInPosts: 0,
        usedPosts: [],
        createdAt: now,
        updatedAt: now,
      };
      mockStore.adUnits.push(cloned);
      res.status(201).json({ ad: cloned });
      return;
    }

    await ensureSeeded();
    const [source] = await db.select().from(adUnits).where(eq(adUnits.id, id)).limit(1);
    if (!source) {
      res.status(404).json({ error: 'Ad unit not found.' });
      return;
    }
    const allKeys = await db.select({ key: adUnits.key }).from(adUnits);
    const nextKey = pickUniqueKey(
      source.key,
      new Set(allKeys.map((r) => r.key)),
    );

    const [inserted] = await db
      .insert(adUnits)
      .values({
        key: nextKey,
        name: `${source.name} (Copy)`.slice(0, 100),
        adType: source.adType,
        placement: source.placement,
        code: source.code,
        renderMode: source.renderMode,
        deviceTarget: source.deviceTarget,
        enabled: false,
        label: source.label,
        showLabel: source.showLabel,
        align: source.align,
        maxWidth: source.maxWidth,
        minHeight: source.minHeight,
        notes: source.notes,
      })
      .returning();

    res.status(201).json({ ad: toAdUnitItem(inserted, []) });
  } catch (err) {
    console.error('Admin ads duplicate error:', err);
    res.status(500).json({ error: 'Failed to duplicate ad unit' });
  }
});

// ---------- ADMIN DELETE ----------
adsAdminRouter.delete('/:id', requireAdmin, async (req: AuthRequest, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isFinite(id) || id < 1) {
    res.status(400).json({ error: 'Invalid ad unit ID.' });
    return;
  }

  try {
    if (!isDbConfigured) {
      const idx = mockStore.adUnits.findIndex((u) => u.id === id);
      if (idx === -1) {
        res.status(404).json({ error: 'Ad unit not found.' });
        return;
      }
      mockStore.adUnits.splice(idx, 1);
      res.json({ deleted: true, id });
      return;
    }

    await ensureSeeded();
    const deleted = await db
      .delete(adUnits)
      .where(eq(adUnits.id, id))
      .returning({ id: adUnits.id });
    if (deleted.length === 0) {
      res.status(404).json({ error: 'Ad unit not found.' });
      return;
    }
    res.json({ deleted: true, id });
  } catch (err) {
    console.error('Admin ads delete error:', err);
    res.status(500).json({ error: 'Failed to delete ad unit' });
  }
});
