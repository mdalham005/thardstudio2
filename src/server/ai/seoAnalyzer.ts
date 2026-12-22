import { asc, desc, eq } from 'drizzle-orm';
import { db, isDbConfigured } from '../../db/index.ts';
import { mockStore, nextMockId } from '../../db/mockStore.ts';
import {
  apps,
  blogPosts,
  customPages,
  pageSeoScores,
  seoAuditReports,
  siteSettings,
} from '../../db/schema.ts';
import { ensureSeeded } from '../../db/seed.ts';
import { extractPostSearchData } from '../../lib/analyticsHelpers.ts';
import { extractContentHeadings, extractPostMeta, parsePostDocument } from '../../lib/postBlocks.ts';
import type {
  PageSeoIssue,
  PageSeoScoreItem,
  SeoAuditReportItem,
  SeoAuditSummary,
} from '../../types/ai.ts';
import { sha256Hex } from './crypto.ts';
import { logAiActivity, runAiTask } from './providers.ts';

interface AuditableEntity {
  entityType: 'home' | 'static' | 'app' | 'page' | 'post';
  entityId: number | null;
  url: string;
  title: string;
  metaTitle: string;
  metaDescription: string;
  focusKeyword: string;
  bodyText: string;
  h1Count: number;
  h2Count: number;
  missingAltCount: number;
  internalLinksCount: number;
  hasCanonical: boolean;
  hasOgTags: boolean;
  hasSchema: boolean;
  updatedAt: Date;
  minExpectedWords: number;
  rawSlug: string;
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'with', 'this', 'from', 'your', 'you', 'are', 'our',
  'into', 'about', 'daily', 'apps', 'app', 'make', 'more', 'how', 'why', 'what',
  'when', 'where', 'have', 'will', 'can', 'using', 'without', 'every', 'better',
]);

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter((w) => w.length > 0).length;
}

function inferFocusKeyword(title: string, explicitTags: string[]): string {
  if (explicitTags.length > 0 && explicitTags[0].trim()) {
    return explicitTags[0].trim().toLowerCase();
  }
  const words = title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  if (words.length >= 2) return `${words[0]} ${words[1]}`;
  return words[0] || 'mobile apps';
}

function computeKeywordDensity(bodyText: string, keyword: string): string {
  const words = bodyText.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (words.length === 0 || !keyword.trim()) return '0.0%';
  const kwLower = keyword.toLowerCase().trim();
  const bodyLower = bodyText.toLowerCase();
  const escaped = kwLower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const matches = bodyLower.match(new RegExp(`\\b${escaped}\\b`, 'g'));
  const count = matches ? matches.length : 0;
  const kwWordCount = Math.max(1, kwLower.split(/\s+/).length);
  const pct = (count * kwWordCount * 100) / words.length;
  return `${pct.toFixed(1)}%`;
}

function countInternalLinksInContent(rawContent: string): number {
  let count = 0;
  const hrefMatches = rawContent.match(/(?:href|to)=["']\/[^"']*["']/gi) || [];
  count += hrefMatches.length;
  const mdMatches = rawContent.match(/\]\(\/[^)]*\)/g) || [];
  count += mdMatches.length;
  const parsed = parsePostDocument(rawContent);
  if (parsed) {
    for (const blk of parsed.blocks) {
      if (blk.type === 'cta' && blk.buttonUrl?.startsWith('/')) count += 1;
      if (blk.type === 'columns') {
        for (const item of blk.items) {
          if (item.buttonUrl?.startsWith('/')) count += 1;
        }
      }
    }
  }
  return count;
}

function countMissingImageAlts(rawContent: string, coverImage: string | null, coverAlt: string): number {
  let missing = 0;
  if (coverImage && coverImage.trim() && !coverAlt.trim()) {
    missing += 1;
  }
  const parsed = parsePostDocument(rawContent);
  if (parsed) {
    for (const blk of parsed.blocks) {
      if (blk.type === 'image' && blk.imageUrl?.trim() && !blk.alt?.trim()) missing += 1;
      if (blk.type === 'image_text' && blk.imageUrl?.trim() && !blk.alt?.trim()) missing += 1;
      if (blk.type === 'columns') {
        for (const it of blk.items) {
          if (it.imageUrl?.trim() && !it.alt?.trim()) missing += 1;
        }
      }
      if (blk.type === 'gallery') {
        for (const it of blk.items) {
          if (it.imageUrl?.trim() && !it.alt?.trim()) missing += 1;
        }
      }
      if (blk.type === 'html') {
        const imgs = blk.html.match(/<img\b[^>]*>/gi) || [];
        for (const imgTag of imgs) {
          const altMatch = /\balt\s*=\s*["']([^"']*)["']/i.exec(imgTag);
          if (!altMatch || !altMatch[1].trim()) missing += 1;
        }
      }
    }
  } else if (rawContent) {
    const mdImgs = rawContent.match(/!\[([^\]]*)\]\([^)]+\)/g) || [];
    for (const img of mdImgs) {
      if (img.startsWith('![](')) missing += 1;
    }
  }
  return missing;
}

async function gatherSiteCatalog() {
  if (!isDbConfigured) {
    return {
      site: mockStore.siteSettings,
      apps: [...mockStore.apps].sort((a, b) => a.sortOrder - b.sortOrder),
      pages: [...mockStore.customPages].sort((a, b) => a.sortOrder - b.sortOrder),
      posts: [...mockStore.blogPosts].sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
      ),
    };
  }
  await ensureSeeded();
  const [siteRows, appRows, pageRows, postRows] = await Promise.all([
    db.select().from(siteSettings).limit(1),
    db.select().from(apps).orderBy(asc(apps.sortOrder), asc(apps.id)),
    db.select().from(customPages).orderBy(asc(customPages.sortOrder), asc(customPages.id)),
    db.select().from(blogPosts).orderBy(desc(blogPosts.updatedAt)),
  ]);
  return {
    site: siteRows[0] || mockStore.siteSettings,
    apps: appRows,
    pages: pageRows,
    posts: postRows,
  };
}

function evaluateEntity(entity: AuditableEntity): {
  score: number;
  wordCount: number;
  keywordDensity: string;
  isThinContent: boolean;
  isOutdated: boolean;
  issues: PageSeoIssue[];
  recommendations: string[];
  contentHash: string;
} {
  const issues: PageSeoIssue[] = [];
  const recommendations: string[] = [];
  let score = 100;

  const wordCount = countWords(entity.bodyText);
  const metaTitleLen = entity.metaTitle.trim().length;
  const metaDescLen = entity.metaDescription.trim().length;
  const keywordDensity = computeKeywordDensity(entity.bodyText, entity.focusKeyword);
  const densityNum = parseFloat(keywordDensity) || 0;

  if (metaTitleLen === 0) {
    score -= 18;
    issues.push({
      severity: 'critical',
      code: 'missing_title',
      title: 'Missing SEO title',
      description: 'Search engines rely on a unique <title> tag to understand the topic of this URL.',
      fix: 'Add a clear 45–60 character SEO title containing the focus keyword.',
    });
  } else if (metaTitleLen < 25 || metaTitleLen > 68) {
    score -= 7;
    issues.push({
      severity: 'warning',
      code: 'title_length',
      title: metaTitleLen < 25 ? 'SEO title is too short' : 'SEO title may truncate in SERPs',
      description: `Current title length is ${metaTitleLen} characters (recommended 35–62).`,
      fix: 'Adjust the title length to 35–62 characters with the primary keyword near the front.',
    });
  }

  if (metaDescLen === 0) {
    score -= 16;
    issues.push({
      severity: 'critical',
      code: 'missing_meta_description',
      title: 'Missing meta description',
      description: 'No explicit meta description / excerpt is configured for this page.',
      fix: 'Write a concise 120–155 character summary explaining the value to readers.',
    });
  } else if (metaDescLen < 70 || metaDescLen > 165) {
    score -= 6;
    issues.push({
      severity: 'warning',
      code: 'meta_description_length',
      title: metaDescLen < 70 ? 'Meta description is short' : 'Meta description exceeds ~160 chars',
      description: `Meta description is ${metaDescLen} characters (target 110–155 characters).`,
      fix: 'Refine the description to 110–155 characters with a clear benefit.',
    });
  }

  if (entity.h1Count === 0) {
    score -= 12;
    issues.push({
      severity: 'critical',
      code: 'missing_h1',
      title: 'Missing primary H1 heading',
      description: 'Every indexable page should present one clear H1 heading matching user intent.',
      fix: 'Ensure the main title renders inside an <h1> element.',
    });
  } else if (entity.h1Count > 1) {
    score -= 5;
    issues.push({
      severity: 'warning',
      code: 'multiple_h1',
      title: 'Multiple H1 headings detected',
      description: `Detected ${entity.h1Count} H1 tags; convert secondary headings to H2/H3.`,
      fix: 'Reserve H1 for the page title and structure sections with H2 and H3.',
    });
  }

  if (entity.entityType === 'post' && entity.h2Count === 0) {
    score -= 7;
    issues.push({
      severity: 'warning',
      code: 'no_h2_subheadings',
      title: 'No H2 section subheadings',
      description: 'Long-form posts without H2 headings are harder for readers and crawlers to scan.',
      fix: 'Break content into scannable H2 sections.',
    });
  }

  if (entity.missingAltCount > 0) {
    score -= Math.min(12, entity.missingAltCount * 4);
    issues.push({
      severity: 'warning',
      code: 'missing_image_alt',
      title: `${entity.missingAltCount} image(s) missing ALT text`,
      description: 'Descriptive ALT attributes improve accessibility and image search indexing.',
      fix: 'Add descriptive ALT text for cover and content images.',
    });
  }

  const isThinContent = wordCount < entity.minExpectedWords;
  if (isThinContent) {
    score -= entity.entityType === 'post' ? 14 : 8;
    issues.push({
      severity: entity.entityType === 'post' ? 'warning' : 'info',
      code: 'thin_content',
      title: `Thin content (${wordCount} words)`,
      description: `Recommended minimum depth for this page type is ~${entity.minExpectedWords} words.`,
      fix: 'Expand with concrete examples, user benefits, FAQs, or step-by-step guidance.',
    });
  }

  const ageDays = Math.floor((Date.now() - new Date(entity.updatedAt).getTime()) / 86_400_000);
  const isOutdated = entity.entityType === 'post' && ageDays > 180;
  if (isOutdated) {
    score -= 6;
    issues.push({
      severity: 'info',
      code: 'outdated_content',
      title: `Content last updated ${ageDays} days ago`,
      description: 'Refreshing statistics, screenshots, and links helps keep guides accurate.',
      fix: 'Review and update this post with recent product screenshots and new keywords.',
    });
  }

  if (entity.entityType === 'post' && entity.internalLinksCount === 0) {
    score -= 6;
    issues.push({
      severity: 'warning',
      code: 'missing_internal_links',
      title: 'No internal links detected',
      description: 'Internal links help visitors discover related apps and guides while improving crawl depth.',
      fix: 'Link naturally to a relevant Thard Studio app page (/apps/...) or related guide.',
    });
  }

  if (entity.entityType === 'post' && entity.focusKeyword) {
    if (densityNum === 0 && wordCount > 80) {
      score -= 6;
      recommendations.push(
        `Include focus keyword "${entity.focusKeyword}" naturally in the introduction and an H2 heading.`,
      );
    } else if (densityNum > 3.5) {
      score -= 5;
      issues.push({
        severity: 'warning',
        code: 'keyword_stuffing_risk',
        title: `High keyword density (${keywordDensity})`,
        description: `Repeating "${entity.focusKeyword}" too frequently may look unnatural.`,
        fix: 'Vary phrasing using semantic synonyms and keep density around 0.8%–2.2%.',
      });
    }
  }

  if (!entity.hasCanonical) {
    score -= 4;
    issues.push({
      severity: 'info',
      code: 'missing_canonical',
      title: 'Canonical URL is not explicitly set',
      description: 'Explicit canonical links consolidate indexing signals.',
      fix: 'Keep canonical tag active in SSR metadata injection.',
    });
  }

  if (entity.rawSlug && /[^a-z0-9-/]/.test(entity.rawSlug)) {
    score -= 4;
    recommendations.push(`Normalize slug "${entity.rawSlug}" to clean lowercase hyphenated words.`);
  }

  if (issues.length === 0) {
    recommendations.push('Strong baseline SEO! Consider adding FAQ schema or linking a new guide.');
  } else {
    for (const iss of issues.slice(0, 4)) {
      recommendations.push(iss.fix);
    }
  }

  const clampedScore = Math.max(15, Math.min(100, Math.round(score)));
  const contentHash = sha256Hex(
    JSON.stringify({
      title: entity.metaTitle,
      desc: entity.metaDescription,
      words: wordCount,
      h2: entity.h2Count,
      alt: entity.missingAltCount,
      links: entity.internalLinksCount,
    }),
  );

  return {
    score: clampedScore,
    wordCount,
    keywordDensity,
    isThinContent,
    isOutdated,
    issues,
    recommendations,
    contentHash,
  };
}

export async function runFullSeoAudit(actorEmail = 'system'): Promise<{
  report: SeoAuditReportItem;
  pages: PageSeoScoreItem[];
}> {
  const catalog = await gatherSiteCatalog();
  const entities: AuditableEntity[] = [];

  // 1. Homepage
  entities.push({
    entityType: 'home',
    entityId: null,
    url: '/',
    title: `${catalog.site.brandName} — Home`,
    metaTitle: catalog.site.seoTitle || catalog.site.brandName,
    metaDescription: catalog.site.seoDescription || catalog.site.description || catalog.site.tagline,
    focusKeyword: inferFocusKeyword(catalog.site.seoTitle || catalog.site.brandName, []),
    bodyText: `${catalog.site.brandName} ${catalog.site.tagline} ${catalog.site.description} ${catalog.apps.map((a) => `${a.name} ${a.shortDescription}`).join(' ')}`,
    h1Count: 1,
    h2Count: 4,
    missingAltCount: 0,
    internalLinksCount: Math.max(3, catalog.apps.length),
    hasCanonical: true,
    hasOgTags: true,
    hasSchema: true,
    updatedAt: new Date(catalog.site.updatedAt || Date.now()),
    minExpectedWords: 80,
    rawSlug: '',
  });

  // 2. Core directory & utility routes
  const coreRoutes: Array<{ url: string; title: string; desc: string; body: string }> = [
    {
      url: '/apps',
      title: `Apps Directory — ${catalog.site.brandName}`,
      desc: `Explore every mobile app crafted by ${catalog.site.brandName}.`,
      body: catalog.apps.map((a) => `${a.name} ${a.category} ${a.shortDescription}`).join(' '),
    },
    {
      url: '/blog',
      title: `Blog — ${catalog.site.brandName}`,
      desc: `Product craft notes, mobile UI design, and updates from ${catalog.site.brandName}.`,
      body: catalog.posts.map((p) => `${p.title} ${p.excerpt}`).join(' '),
    },
    {
      url: '/changelog',
      title: `Release Changelog — ${catalog.site.brandName}`,
      desc: `Latest release notes and updates across ${catalog.site.brandName} apps.`,
      body: catalog.apps
        .map((a) =>
          `${a.name} ${(a.changelogsJson || []).map((c) => `${c.version} ${c.notes || ''}`).join(' ')}`,
        )
        .join(' '),
    },
    ...(catalog.site.aboutUsJson?.enabled !== false
      ? [
          {
            url: '/about',
            title: catalog.site.aboutUsJson?.seoTitle || `About Us — ${catalog.site.brandName}`,
            desc:
              catalog.site.aboutUsJson?.seoDescription ||
              catalog.site.aboutUsJson?.subtitle ||
              `Meet the team and product philosophy behind ${catalog.site.brandName}.`,
            body:
              catalog.site.aboutUsJson?.storyContent ||
              `${catalog.site.brandName} ${catalog.site.description}`,
          },
        ]
      : []),
    {
      url: '/privacy-policy',
      title: `Privacy Policy — ${catalog.site.brandName}`,
      desc: `Privacy commitments and data handling across ${catalog.site.brandName} applications.`,
      body: catalog.site.privacyPolicyJson?.content || 'Privacy Policy',
    },
  ];
  for (const r of coreRoutes) {
    entities.push({
      entityType: 'static',
      entityId: null,
      url: r.url,
      title: r.title,
      metaTitle: r.title,
      metaDescription: r.desc,
      focusKeyword: inferFocusKeyword(r.title, []),
      bodyText: r.body,
      h1Count: 1,
      h2Count: 2,
      missingAltCount: 0,
      internalLinksCount: 2,
      hasCanonical: true,
      hasOgTags: true,
      hasSchema: true,
      updatedAt: new Date(catalog.site.updatedAt || Date.now()),
      minExpectedWords: 45,
      rawSlug: r.url,
    });
  }

  // 3. Apps
  for (const app of catalog.apps) {
    if (!app.visible) continue;
    entities.push({
      entityType: 'app',
      entityId: app.id,
      url: `/apps/${app.slug}`,
      title: `${app.name} — ${catalog.site.brandName}`,
      metaTitle: `${app.name} — ${app.category} | ${catalog.site.brandName}`,
      metaDescription: app.shortDescription || app.fullDescription.slice(0, 155),
      focusKeyword: inferFocusKeyword(app.name, [app.name, app.category]),
      bodyText: `${app.name} ${app.category} ${app.shortDescription} ${app.fullDescription}`,
      h1Count: 1,
      h2Count: (app.changelogsJson?.length || 0) > 0 ? 2 : 1,
      missingAltCount: app.featureImageUrl && !app.name ? 1 : 0,
      internalLinksCount: 2,
      hasCanonical: true,
      hasOgTags: true,
      hasSchema: true,
      updatedAt: new Date(app.createdAt || Date.now()),
      minExpectedWords: 60,
      rawSlug: app.slug,
    });
  }

  // 4. Custom Pages
  for (const page of catalog.pages) {
    entities.push({
      entityType: 'page',
      entityId: page.id,
      url: `/${page.slug}`,
      title: page.title,
      metaTitle: page.seoTitle || page.title,
      metaDescription: page.seoDescription || page.subtitle || page.body.slice(0, 155),
      focusKeyword: inferFocusKeyword(page.title, []),
      bodyText: `${page.title} ${page.subtitle} ${page.body}`,
      h1Count: 1,
      h2Count: (page.body.match(/^##\s+/gm) || []).length,
      missingAltCount: 0,
      internalLinksCount: countInternalLinksInContent(page.body),
      hasCanonical: true,
      hasOgTags: true,
      hasSchema: true,
      updatedAt: new Date(page.updatedAt || Date.now()),
      minExpectedWords: 120,
      rawSlug: page.slug,
    });
  }

  // 5. Blog Posts
  const pageSlugMap = new Map(catalog.pages.map((p) => [p.id, p.slug]));
  for (const post of catalog.posts) {
    const parentSlug = post.pageId ? pageSlugMap.get(post.pageId) : null;
    const url = parentSlug ? `/${parentSlug}/${post.slug}` : `/blog/${post.slug}`;
    const meta = extractPostMeta(post.content);
    const searchData = extractPostSearchData(post.content);
    const headings = extractContentHeadings(post.content);
    const bodyText = `${post.title} ${post.excerpt} ${searchData.plainBody}`;
    const explicitTags = [...(meta.seoTags || []), ...(meta.labels || [])];
    const focusKw = inferFocusKeyword(post.title, explicitTags);

    entities.push({
      entityType: 'post',
      entityId: post.id,
      url,
      title: post.title,
      metaTitle: post.title,
      metaDescription: post.excerpt,
      focusKeyword: focusKw,
      bodyText,
      h1Count: 1,
      h2Count: headings.filter((h) => h.level === 2).length,
      missingAltCount: countMissingImageAlts(post.content, post.coverImage, meta.coverAlt || ''),
      internalLinksCount: countInternalLinksInContent(post.content),
      hasCanonical: true,
      hasOgTags: true,
      hasSchema: true,
      updatedAt: new Date(post.updatedAt || Date.now()),
      minExpectedWords: 250,
      rawSlug: post.slug,
    });
  }

  // Duplicate detection
  const titleMap = new Map<string, string[]>();
  const descMap = new Map<string, string[]>();
  for (const ent of entities) {
    const tKey = ent.metaTitle.trim().toLowerCase();
    if (tKey) {
      titleMap.set(tKey, [...(titleMap.get(tKey) || []), ent.url]);
    }
    const dKey = ent.metaDescription.trim().toLowerCase();
    if (dKey) {
      descMap.set(dKey, [...(descMap.get(dKey) || []), ent.url]);
    }
  }
  const duplicateTitles = Array.from(titleMap.entries())
    .filter(([, urls]) => urls.length > 1)
    .map(([title, urls]) => ({ title, urls }));
  const duplicateDescriptions = Array.from(descMap.entries())
    .filter(([, urls]) => urls.length > 1)
    .map(([description, urls]) => ({ description, urls }));

  const pageEvaluations = entities.map((ent) => {
    const res = evaluateEntity(ent);
    const hasDupTitle = duplicateTitles.some((d) => d.urls.includes(ent.url));
    const hasDupDesc = duplicateDescriptions.some((d) => d.urls.includes(ent.url));
    if (hasDupTitle) {
      res.score = Math.max(15, res.score - 8);
      res.issues.push({
        severity: 'warning',
        code: 'duplicate_title',
        title: 'Duplicate SEO title detected',
        description: 'Another URL shares an identical title tag.',
        fix: 'Differentiate the title with page-specific value props or target keyword.',
      });
    }
    if (hasDupDesc) {
      res.score = Math.max(15, res.score - 6);
      res.issues.push({
        severity: 'warning',
        code: 'duplicate_description',
        title: 'Duplicate meta description detected',
        description: 'Another URL uses the same meta description.',
        fix: 'Write a unique meta description tailored specifically to this page.',
      });
    }
    return { ent, res };
  });

  // Robots & Sitemap validation
  const robotsTxt = (catalog.site.robotsTxt || '').trim();
  const robotsRecommendations: string[] = [];
  const sitemapRecommendations: string[] = [];
  const schemaRecommendations: string[] = [];

  let robotsStatus = 'ok';
  if (robotsTxt) {
    if (!/Disallow:\s*\/admin/i.test(robotsTxt)) {
      robotsStatus = 'warn';
      robotsRecommendations.push('Add "Disallow: /admin" in custom robots.txt so admin screens are not crawled.');
    }
    if (!/Sitemap:/i.test(robotsTxt)) {
      robotsStatus = 'warn';
      robotsRecommendations.push('Include "Sitemap: https://yourdomain.com/sitemap.xml" at the bottom of robots.txt.');
    }
  } else {
    robotsRecommendations.push('Dynamic /robots.txt is active and includes Disallow: /admin and Sitemap link.');
  }

  const nowMs = Date.now();
  const publishedPageIds = new Set(
    catalog.pages.filter((pg) => pg.status === 'published').map((pg) => pg.id),
  );
  const liveIndexablePostCount = catalog.posts.filter((p) => {
    const isLive =
      p.status === 'published' ||
      (p.status === 'scheduled' && new Date(p.publishedAt).getTime() <= nowMs);
    if (!isLive) return false;
    if (p.pageId !== null && p.pageId !== undefined && !publishedPageIds.has(p.pageId)) {
      return false;
    }
    return !parsePostDocument(p.content || '')?.meta?.noIndex;
  }).length;
  const visibleAppsCount = catalog.apps.filter((a) => a.visible).length;
  const appSubpageCount = catalog.apps
    .filter((a) => a.visible)
    .reduce(
      (sum, a) =>
        sum +
        (a.privacyEnabled && a.privacyPolicy?.trim() ? 1 : 0) +
        (a.dataDeletionEnabled && a.dataDeletionInfo?.trim() ? 1 : 0),
      0,
    );
  const coreStaticCount =
    4 + (catalog.site.privacyPolicyJson?.enabled !== false ? 1 : 0);
  const publishedSitemapUrlCount =
    coreStaticCount + visibleAppsCount + appSubpageCount + publishedPageIds.size + liveIndexablePostCount;

  const sitemapStatus = 'ok';
  sitemapRecommendations.push(
    `Dynamic XML sitemap at /sitemap.xml automatically indexes ${publishedSitemapUrlCount} published URLs.`,
  );

  if (catalog.apps.length > 0) {
    schemaRecommendations.push('Organization, SoftwareApplication, Article, and BreadcrumbList JSON-LD are active.');
  }
  const faqCheck = pageEvaluations.some((p) => p.ent.entityType === 'post' && !p.res.isThinContent);
  if (faqCheck) {
    schemaRecommendations.push('Consider adding FAQPage JSON-LD snippets to in-depth how-to guides for rich answer visibility.');
  }

  // Internal link opportunities (keyword overlap between posts and apps)
  const internalLinkOpportunities: SeoAuditSummary['internalLinkOpportunities'] = [];
  for (const post of catalog.posts.slice(0, 12)) {
    const postUrl = post.pageId
      ? `/${pageSlugMap.get(post.pageId) || 'blog'}/${post.slug}`
      : `/blog/${post.slug}`;
    for (const app of catalog.apps.filter((a) => a.visible)) {
      const appUrl = `/apps/${app.slug}`;
      const mentionsApp = post.content.toLowerCase().includes(app.name.toLowerCase());
      const linksApp = post.content.includes(appUrl);
      if (mentionsApp && !linksApp) {
        internalLinkOpportunities.push({
          fromUrl: postUrl,
          fromTitle: post.title,
          toUrl: appUrl,
          toTitle: app.name,
          reason: `Post mentions "${app.name}" without linking directly to ${appUrl}.`,
        });
      }
    }
  }

  const technicalChecks: SeoAuditSummary['technicalChecks'] = [
    {
      name: 'robots.txt configuration',
      status: robotsStatus === 'ok' ? 'pass' : 'warn',
      detail: robotsRecommendations[0] || 'Robots rules valid.',
    },
    {
      name: 'XML Sitemap availability',
      status: sitemapStatus === 'ok' ? 'pass' : 'warn',
      detail: sitemapRecommendations[0] || 'Sitemap reachable.',
    },
    {
      name: 'Duplicate SEO titles',
      status: duplicateTitles.length === 0 ? 'pass' : 'warn',
      detail: duplicateTitles.length === 0 ? 'No duplicate titles detected.' : `${duplicateTitles.length} duplicate title group(s) found.`,
    },
    {
      name: 'Duplicate meta descriptions',
      status: duplicateDescriptions.length === 0 ? 'pass' : 'warn',
      detail: duplicateDescriptions.length === 0 ? 'No duplicate descriptions detected.' : `${duplicateDescriptions.length} duplicate description group(s) found.`,
    },
    {
      name: 'Structured Data (JSON-LD)',
      status: 'pass',
      detail: 'SSR injects Organization, WebSite, SoftwareApplication, and BlogPosting JSON-LD.',
    },
  ];

  const criticalCount = pageEvaluations.reduce(
    (sum, x) => sum + x.res.issues.filter((i) => i.severity === 'critical').length,
    0,
  );
  const warningCount = pageEvaluations.reduce(
    (sum, x) => sum + x.res.issues.filter((i) => i.severity === 'warning').length,
    0,
  );
  const passedCount = pageEvaluations.filter((x) => x.res.score >= 80).length;
  const overallScore = pageEvaluations.length
    ? Math.round(pageEvaluations.reduce((sum, x) => sum + x.res.score, 0) / pageEvaluations.length)
    : 100;

  const summaryJson: SeoAuditSummary = {
    duplicateTitles,
    duplicateDescriptions,
    sitemapRecommendations,
    robotsRecommendations,
    schemaRecommendations,
    internalLinkOpportunities: internalLinkOpportunities.slice(0, 15),
    technicalChecks,
  };

  let savedReport: SeoAuditReportItem;
  const savedPages: PageSeoScoreItem[] = [];

  if (!isDbConfigured) {
    savedReport = {
      id: nextMockId(),
      overallScore,
      analyzedCount: pageEvaluations.length,
      criticalCount,
      warningCount,
      passedCount,
      duplicateTitlesCount: duplicateTitles.length,
      duplicateDescriptionsCount: duplicateDescriptions.length,
      robotsStatus,
      sitemapStatus,
      structuredDataStatus: 'ok',
      summaryJson,
      createdAt: new Date(),
    };
    mockStore.seoAuditReports.unshift(savedReport);

    // Keep latest page scores accessible cleanly
    mockStore.pageSeoScores = mockStore.pageSeoScores.filter((p) => p.reportId !== savedReport.id);
    for (const item of pageEvaluations) {
      const row: PageSeoScoreItem = {
        id: nextMockId(),
        reportId: savedReport.id,
        entityType: item.ent.entityType,
        entityId: item.ent.entityId,
        url: item.ent.url,
        title: item.ent.title,
        score: item.res.score,
        wordCount: item.res.wordCount,
        focusKeyword: item.ent.focusKeyword,
        keywordDensity: item.res.keywordDensity,
        metaTitleLength: item.ent.metaTitle.trim().length,
        metaDescriptionLength: item.ent.metaDescription.trim().length,
        h1Count: item.ent.h1Count,
        h2Count: item.ent.h2Count,
        missingAltCount: item.ent.missingAltCount,
        internalLinksCount: item.ent.internalLinksCount,
        hasCanonical: item.ent.hasCanonical,
        hasOgTags: item.ent.hasOgTags,
        hasSchema: item.ent.hasSchema,
        isThinContent: item.res.isThinContent,
        isOutdated: item.res.isOutdated,
        issuesJson: item.res.issues,
        recommendationsJson: item.res.recommendations,
        aiEnhanced: false,
        contentHash: item.res.contentHash,
        updatedAt: new Date(),
      };
      mockStore.pageSeoScores.push(row);
      savedPages.push(row);
    }
  } else {
    const [inserted] = await db
      .insert(seoAuditReports)
      .values({
        overallScore,
        analyzedCount: pageEvaluations.length,
        criticalCount,
        warningCount,
        passedCount,
        duplicateTitlesCount: duplicateTitles.length,
        duplicateDescriptionsCount: duplicateDescriptions.length,
        robotsStatus,
        sitemapStatus,
        structuredDataStatus: 'ok',
        summaryJson: summaryJson as unknown as Record<string, unknown>,
      })
      .returning();

    savedReport = inserted as unknown as SeoAuditReportItem;

    for (const item of pageEvaluations) {
      const [row] = await db
        .insert(pageSeoScores)
        .values({
          reportId: savedReport.id,
          entityType: item.ent.entityType,
          entityId: item.ent.entityId,
          url: item.ent.url,
          title: item.ent.title,
          score: item.res.score,
          wordCount: item.res.wordCount,
          focusKeyword: item.ent.focusKeyword,
          keywordDensity: item.res.keywordDensity,
          metaTitleLength: item.ent.metaTitle.trim().length,
          metaDescriptionLength: item.ent.metaDescription.trim().length,
          h1Count: item.ent.h1Count,
          h2Count: item.ent.h2Count,
          missingAltCount: item.ent.missingAltCount,
          internalLinksCount: item.ent.internalLinksCount,
          hasCanonical: item.ent.hasCanonical,
          hasOgTags: item.ent.hasOgTags,
          hasSchema: item.ent.hasSchema,
          isThinContent: item.res.isThinContent,
          isOutdated: item.res.isOutdated,
          issuesJson: item.res.issues,
          recommendationsJson: item.res.recommendations,
          aiEnhanced: false,
          contentHash: item.res.contentHash,
        })
        .returning();
      savedPages.push(row as unknown as PageSeoScoreItem);
    }
  }

  await logAiActivity({
    actorEmail,
    action: 'SEO_AUDIT_COMPLETED',
    taskType: 'seo_analysis',
    summary: `Analyzed ${pageEvaluations.length} URLs. Overall SEO score: ${overallScore}/100 (${criticalCount} critical, ${warningCount} warnings).`,
    status: criticalCount > 0 ? 'warning' : 'success',
  });

  return { report: savedReport, pages: savedPages };
}

export async function getLatestSeoAudit(): Promise<{
  report: SeoAuditReportItem | null;
  pages: PageSeoScoreItem[];
  history: SeoAuditReportItem[];
}> {
  if (!isDbConfigured) {
    const history = [...mockStore.seoAuditReports].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
    const latest = history[0] || null;
    const pages = latest
      ? mockStore.pageSeoScores
          .filter((p) => p.reportId === latest.id)
          .sort((a, b) => a.score - b.score)
      : [];
    return { report: latest, pages, history: history.slice(0, 12) };
  }

  await ensureSeeded();
  const history = (await db
    .select()
    .from(seoAuditReports)
    .orderBy(desc(seoAuditReports.createdAt))
    .limit(12)) as unknown as SeoAuditReportItem[];

  const latest = history[0] || null;
  const pages = latest
    ? ((await db
        .select()
        .from(pageSeoScores)
        .where(eq(pageSeoScores.reportId, latest.id))
        .orderBy(asc(pageSeoScores.score))) as unknown as PageSeoScoreItem[])
    : [];

  return { report: latest, pages, history };
}

export interface SeoAiSuggestionResult {
  usedAi: boolean;
  cached: boolean;
  providerSlug: string;
  model: string;
  suggestedTitle: string;
  suggestedMetaDescription: string;
  suggestedSlug: string;
  focusKeyword: string;
  relatedKeywords: string[];
  faqSuggestions: Array<{ question: string; answer: string }>;
  actionableTips: string[];
  error?: string;
}

export async function suggestPageSeoOptimization(
  pageScoreId: number,
  actorEmail = 'admin',
): Promise<SeoAiSuggestionResult> {
  const { pages } = await getLatestSeoAudit();
  const target = pages.find((p) => p.id === pageScoreId);
  if (!target) {
    throw new Error('Analyzed page score record not found. Run an SEO audit first.');
  }

  const slugBase = target.url.split('/').filter(Boolean).pop() || 'home';
  const deterministicFallback: SeoAiSuggestionResult = {
    usedAi: false,
    cached: false,
    providerSlug: 'deterministic',
    model: 'rules-engine',
    suggestedTitle: target.title.slice(0, 60),
    suggestedMetaDescription: `Discover ${target.title.replace(/—.*/, '').trim()} on Thard Studio — practical workflows, features, and helpful mobile insights.`,
    suggestedSlug: slugBase.toLowerCase().replace(/[^a-z0-9-]+/g, '-'),
    focusKeyword: target.focusKeyword || 'mobile app',
    relatedKeywords: [
      `${target.focusKeyword} app`,
      `${target.focusKeyword} guide`,
      'thard studio',
      'mobile productivity',
    ],
    faqSuggestions: [
      {
        question: `What makes ${target.title.split('—')[0].trim()} helpful for everyday users?`,
        answer: 'It prioritizes fast offline-capable workflows, calm design, and clear privacy controls.',
      },
    ],
    actionableTips: target.recommendationsJson.length
      ? target.recommendationsJson
      : ['Ensure H2 headings include related keywords and link to a companion app page.'],
  };

  const compactPrompt = [
    `Analyze this page and provide concise, measurable SEO metadata & FAQ schema suggestions (never promise rankings).`,
    `URL: ${target.url}`,
    `Title: ${target.title}`,
    `Score: ${target.score}/100 | Words: ${target.wordCount} | Focus keyword: ${target.focusKeyword} (${target.keywordDensity})`,
    `Issues: ${target.issuesJson.map((i) => i.title).join('; ') || 'None'}`,
    `Return strict JSON with keys: suggestedTitle (max 62 chars), suggestedMetaDescription (115-155 chars), suggestedSlug, focusKeyword, relatedKeywords (array max 6), faqSuggestions (array of 2 {question,answer}), actionableTips (array max 4).`,
  ].join('\n');

  const aiResult = await runAiTask({
    taskType: 'seo_analysis',
    complexity: 'standard',
    systemInstruction:
      'You are a technical SEO specialist. Return strictly valid JSON with practical, measurable metadata and FAQ suggestions. Never promise search rankings.',
    prompt: compactPrompt,
    expectJson: true,
    contentHash: sha256Hex(`seo-page|${target.id}|${target.contentHash}`),
    maxOutputTokens: 700,
  });

  if (!aiResult.ok) {
    return {
      ...deterministicFallback,
      error: aiResult.error,
    };
  }

  try {
    const cleanJson = aiResult.text
      .replace(/^```json\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    const parsed = JSON.parse(cleanJson) as Partial<SeoAiSuggestionResult>;
    const merged: SeoAiSuggestionResult = {
      usedAi: true,
      cached: aiResult.cached,
      providerSlug: aiResult.providerSlug,
      model: aiResult.model,
      suggestedTitle: String(parsed.suggestedTitle || deterministicFallback.suggestedTitle).slice(0, 70),
      suggestedMetaDescription: String(
        parsed.suggestedMetaDescription || deterministicFallback.suggestedMetaDescription,
      ).slice(0, 165),
      suggestedSlug: String(parsed.suggestedSlug || deterministicFallback.suggestedSlug)
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-'),
      focusKeyword: String(parsed.focusKeyword || deterministicFallback.focusKeyword),
      relatedKeywords: Array.isArray(parsed.relatedKeywords)
        ? parsed.relatedKeywords.slice(0, 6).map(String)
        : deterministicFallback.relatedKeywords,
      faqSuggestions: Array.isArray(parsed.faqSuggestions)
        ? parsed.faqSuggestions.slice(0, 3).map((q) => ({
            question: String(q.question || ''),
            answer: String(q.answer || ''),
          }))
        : deterministicFallback.faqSuggestions,
      actionableTips: Array.isArray(parsed.actionableTips)
        ? parsed.actionableTips.slice(0, 5).map(String)
        : deterministicFallback.actionableTips,
    };

    if (!isDbConfigured) {
      const idx = mockStore.pageSeoScores.findIndex((p) => p.id === target.id);
      if (idx >= 0) mockStore.pageSeoScores[idx].aiEnhanced = true;
    } else {
      await db
        .update(pageSeoScores)
        .set({ aiEnhanced: true, updatedAt: new Date() })
        .where(eq(pageSeoScores.id, target.id));
    }

    await logAiActivity({
      actorEmail,
      action: 'AI_SEO_SUGGESTION',
      taskType: 'seo_analysis',
      summary: `Generated SEO optimization plan for ${target.url} via ${aiResult.providerSlug}/${aiResult.model}.`,
      tokensUsed: aiResult.totalTokens,
    });

    return merged;
  } catch {
    return {
      ...deterministicFallback,
      error: 'AI response could not be parsed cleanly; showing deterministic suggestions.',
    };
  }
}
