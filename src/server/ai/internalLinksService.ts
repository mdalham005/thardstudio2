import { and, asc, desc, eq, lte, or } from 'drizzle-orm';
import { db, isDbConfigured } from '../../db/index.ts';
import { mockStore } from '../../db/mockStore.ts';
import { apps, blogPosts, customPages } from '../../db/schema.ts';
import { ensureSeeded } from '../../db/seed.ts';
import {
  convertContentToDocument,
  createBlockId,
  DEFAULT_BLOCK_STYLE,
  serializePostDocument,
  stripMarkdownSyntax,
  type PostBlock,
  type PostDocumentV2,
} from '../../lib/postBlocks.ts';
import { stripHtmlTags } from '../../lib/safeHtml.ts';
import type {
  ApplyInternalLinkInput,
  ApplyInternalLinksResult,
  InternalLinkAnalyzeResult,
  InternalLinkSuggestion,
  InternalLinkTargetType,
} from '../../types/ai.ts';
import { sha256Hex } from './crypto.ts';
import { logAiActivity, runAiTask } from './providers.ts';

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'with', 'this', 'from', 'your', 'you', 'are', 'our',
  'into', 'about', 'daily', 'make', 'more', 'how', 'why', 'what', 'when', 'where',
  'have', 'will', 'can', 'using', 'without', 'every', 'better', 'best', 'guide',
  'tips', 'ways', 'step', 'steps', 'complete', 'practical', 'simple', 'need',
]);

interface LinkTargetEntity {
  key: string;
  targetType: InternalLinkTargetType;
  targetId: number;
  title: string;
  url: string;
  category: string;
  summary: string;
  keywords: string[];
  preferredAnchors: string[];
}

interface TextCandidateBlock {
  id: string;
  heading: string;
  body: string;
  plainBody: string;
}

export function isSafeInternalUrl(raw: string): boolean {
  const val = (raw || '').trim();
  if (!val || val.length > 240) return false;
  if (!val.startsWith('/') || val.startsWith('//')) return false;
  if (val.toLowerCase().startsWith('/admin')) return false;
  if (/[\s<>"'`\\]/.test(val)) return false;
  return true;
}

function normalizeUrlPath(raw: string): string {
  const clean = (raw || '').trim().split('#')[0].split('?')[0].toLowerCase();
  if (clean.length > 1 && clean.endsWith('/')) return clean.slice(0, -1);
  return clean;
}

function tokenize(raw: string): string[] {
  return (raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]+/g, ' ')
    .split(/[\s-]+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}

function safeJsonParse<T>(raw: string): T | null {
  try {
    const clean = raw
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    return JSON.parse(clean) as T;
  } catch {
    return null;
  }
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function extractUrlsFromText(text: string, out: Set<string>) {
  if (!text) return;
  const mdRegex = /\]\((\/[^)\s]+)\)/g;
  let m: RegExpExecArray | null;
  while ((m = mdRegex.exec(text)) !== null) {
    out.add(normalizeUrlPath(m[1]));
  }
  const hrefRegex = /(?:href|to)=["'](\/[^"']+)["']/gi;
  while ((m = hrefRegex.exec(text)) !== null) {
    out.add(normalizeUrlPath(m[1]));
  }
}

function collectExistingInternalLinks(doc: PostDocumentV2, rawContent: string): Set<string> {
  const urls = new Set<string>();
  extractUrlsFromText(rawContent, urls);
  for (const blk of doc.blocks) {
    if (blk.type === 'text' || blk.type === 'image_text') {
      extractUrlsFromText(blk.body, urls);
    } else if (blk.type === 'html') {
      extractUrlsFromText(blk.html, urls);
    } else if (blk.type === 'cta' && blk.buttonUrl?.startsWith('/')) {
      urls.add(normalizeUrlPath(blk.buttonUrl));
    } else if (blk.type === 'columns') {
      for (const item of blk.items) {
        extractUrlsFromText(item.body, urls);
        if (item.buttonUrl?.startsWith('/')) {
          urls.add(normalizeUrlPath(item.buttonUrl));
        }
      }
    } else if (blk.type === 'faq') {
      for (const item of blk.items) {
        extractUrlsFromText(item.answer, urls);
      }
    }
  }
  return urls;
}

function collectCandidateTextBlocks(doc: PostDocumentV2): TextCandidateBlock[] {
  const blocks: TextCandidateBlock[] = [];
  for (const blk of doc.blocks) {
    if (blk.hidden) continue;
    if (blk.type === 'text' || blk.type === 'image_text') {
      const body = blk.body || '';
      const plainBody = stripMarkdownSyntax(body);
      if (body.trim() || blk.heading?.trim()) {
        blocks.push({
          id: blk.id,
          heading: blk.heading?.trim() || '',
          body,
          plainBody,
        });
      }
    }
  }
  return blocks;
}

function pickShortAnchorForTitle(title: string): string {
  const clean = title.trim();
  const splitColon = clean.split(/[:—–|]/)[0]?.trim() || clean;
  if (splitColon.length >= 6 && splitColon.length <= 58) return splitColon;
  if (clean.length <= 60) return clean;
  return `${clean.slice(0, 57).trim()}...`;
}

function containsUnlinkedPhrase(markdownBody: string, phrase: string): { found: boolean; index: number } {
  const cleanPhrase = phrase.trim();
  if (cleanPhrase.length < 3) return { found: false, index: -1 };
  const escaped = escapeRegExp(cleanPhrase);
  const regex = new RegExp(`(^|[^a-zA-Z0-9_/\\[])${escaped}(?=$|[^a-zA-Z0-9_\\]])`, 'i');

  const lines = markdownBody.split('\n');
  let inCodeFence = false;
  let offset = 0;

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('```')) {
      inCodeFence = !inCodeFence;
      offset += line.length + 1;
      continue;
    }
    if (inCodeFence || /^#{1,6}\s/.test(trimmed)) {
      offset += line.length + 1;
      continue;
    }

    // Mask markdown links and inline code so we never nest links inside [link](url) or `code`
    const masked = line
      .replace(/\[[^\]]*\]\([^)]*\)/g, (m) => ' '.repeat(m.length))
      .replace(/`[^`]*`/g, (m) => ' '.repeat(m.length))
      .replace(/<a\b[^>]*>[\s\S]*?<\/a>/gi, (m) => ' '.repeat(m.length));

    const match = regex.exec(masked);
    if (match) {
      const startInLine = match.index + (match[1]?.length || 0);
      return { found: true, index: offset + startInLine };
    }
    offset += line.length + 1;
  }

  return { found: false, index: -1 };
}

function insertInlineLink(markdownBody: string, phrase: string, url: string): { updated: string; applied: boolean } {
  const hit = containsUnlinkedPhrase(markdownBody, phrase);
  if (!hit.found || hit.index < 0) return { updated: markdownBody, applied: false };
  const len = phrase.trim().length;
  const exactOriginal = markdownBody.slice(hit.index, hit.index + len);
  if (!exactOriginal) return { updated: markdownBody, applied: false };
  const updated =
    markdownBody.slice(0, hit.index) +
    `[${exactOriginal}](${url})` +
    markdownBody.slice(hit.index + len);
  return { updated, applied: true };
}

async function gatherInternalTargetCatalog(params: {
  excludePostId?: number | null;
  excludeSlug?: string;
}): Promise<LinkTargetEntity[]> {
  const now = new Date();
  const nowTime = now.getTime();
  const cleanExcludeSlug = (params.excludeSlug || '').trim().toLowerCase();

  let appRows: Array<{
    id: number;
    name: string;
    slug: string;
    tagline: string;
    description: string;
    category: string;
    linkedPageSlug: string | null;
  }> = [];
  let pageRows: Array<{
    id: number;
    title: string;
    slug: string;
    subtitle: string;
    description: string;
    linkedAppId: number | null;
  }> = [];
  let postRows: Array<{
    id: number;
    pageId: number | null;
    title: string;
    slug: string;
    category: string;
    excerpt: string;
    seoTitle: string;
    seoDescription: string;
  }> = [];

  if (!isDbConfigured) {
    appRows = mockStore.apps
      .filter((a) => a.visible)
      .map((a) => ({
        id: a.id,
        name: a.name,
        slug: a.slug,
        tagline: a.shortDescription || a.heroTitle || '',
        description: a.fullDescription || '',
        category: a.category || 'Apps',
        linkedPageSlug: a.linkedPageSlug ?? null,
      }));
    pageRows = mockStore.customPages
      .filter((p) => p.status === 'published')
      .map((p) => ({
        id: p.id,
        title: p.title,
        slug: p.slug,
        subtitle: p.subtitle || '',
        description: p.seoDescription || p.body || '',
        linkedAppId: p.linkedAppId ?? null,
      }));
    postRows = mockStore.blogPosts
      .filter(
        (p) =>
          p.status === 'published' ||
          (p.status === 'scheduled' && new Date(p.publishedAt).getTime() <= nowTime),
      )
      .map((p) => ({
        id: p.id,
        pageId: p.pageId ?? null,
        title: p.title,
        slug: p.slug,
        category: p.category || 'Guides',
        excerpt: p.excerpt || '',
        seoTitle: p.seoTitle || '',
        seoDescription: p.seoDescription || '',
      }));
  } else {
    await ensureSeeded();
    const [dbApps, dbPages, dbPosts] = await Promise.all([
      db
        .select({
          id: apps.id,
          name: apps.name,
          slug: apps.slug,
          tagline: apps.shortDescription,
          description: apps.fullDescription,
          category: apps.category,
          linkedPageSlug: apps.linkedPageSlug,
        })
        .from(apps)
        .where(eq(apps.visible, true))
        .orderBy(asc(apps.sortOrder), asc(apps.id)),
      db
        .select({
          id: customPages.id,
          title: customPages.title,
          slug: customPages.slug,
          subtitle: customPages.subtitle,
          description: customPages.seoDescription,
          linkedAppId: customPages.linkedAppId,
        })
        .from(customPages)
        .where(eq(customPages.status, 'published'))
        .orderBy(asc(customPages.sortOrder), asc(customPages.id)),
      db
        .select({
          id: blogPosts.id,
          pageId: blogPosts.pageId,
          title: blogPosts.title,
          slug: blogPosts.slug,
          category: blogPosts.category,
          excerpt: blogPosts.excerpt,
          seoTitle: blogPosts.seoTitle,
          seoDescription: blogPosts.seoDescription,
        })
        .from(blogPosts)
        .where(
          or(
            eq(blogPosts.status, 'published'),
            and(eq(blogPosts.status, 'scheduled'), lte(blogPosts.publishedAt, now)),
          ),
        )
        .orderBy(desc(blogPosts.publishedAt))
        .limit(120),
    ]);
    appRows = dbApps;
    pageRows = dbPages;
    postRows = dbPosts;
  }

  const pageMap = new Map(pageRows.map((p) => [p.id, p]));
  const pageByLinkedApp = new Map<number, string>();
  for (const pg of pageRows) {
    if (pg.linkedAppId) pageByLinkedApp.set(pg.linkedAppId, pg.slug);
  }

  const entities: LinkTargetEntity[] = [];
  const seenUrls = new Set<string>();

  // 1. Visible Apps
  for (const app of appRows) {
    const linkedSlug =
      pageByLinkedApp.get(app.id) ||
      (app.linkedPageSlug && pageRows.some((p) => p.slug === app.linkedPageSlug)
        ? app.linkedPageSlug
        : null);
    const url = linkedSlug ? `/${linkedSlug}` : `/apps/${app.slug}`;
    const normUrl = normalizeUrlPath(url);
    if (!isSafeInternalUrl(url) || seenUrls.has(normUrl)) continue;
    seenUrls.add(normUrl);

    const shortName = app.name.split(':')[0]?.trim() || app.name;
    entities.push({
      key: `app:${app.id}`,
      targetType: 'app',
      targetId: app.id,
      title: app.name,
      url,
      category: app.category || 'Apps',
      summary: stripHtmlTags(`${app.tagline} ${app.description}`).slice(0, 260),
      keywords: tokenize(`${app.name} ${app.tagline} ${app.category}`),
      preferredAnchors: Array.from(new Set([shortName, app.name].filter((s) => s.length >= 3))),
    });
  }

  // 2. Published Custom Pages (that aren't purely app landing duplicates already added)
  for (const pg of pageRows) {
    const url = `/${pg.slug}`;
    const normUrl = normalizeUrlPath(url);
    if (!isSafeInternalUrl(url) || seenUrls.has(normUrl)) continue;
    seenUrls.add(normUrl);

    entities.push({
      key: `page:${pg.id}`,
      targetType: 'page',
      targetId: pg.id,
      title: pg.title,
      url,
      category: 'Collection Page',
      summary: stripHtmlTags(`${pg.subtitle} ${pg.description}`).slice(0, 260),
      keywords: tokenize(`${pg.title} ${pg.subtitle} ${pg.description}`),
      preferredAnchors: [pickShortAnchorForTitle(pg.title)],
    });
  }

  // 3. Published / Live Scheduled Blog Posts
  for (const post of postRows) {
    if (params.excludePostId && post.id === params.excludePostId) continue;
    if (cleanExcludeSlug && post.slug.toLowerCase() === cleanExcludeSlug) continue;
    if (post.pageId !== null && post.pageId !== undefined && !pageMap.has(post.pageId)) {
      continue;
    }
    const parent = post.pageId ? pageMap.get(post.pageId) : undefined;
    const url = parent ? `/${parent.slug}/${post.slug}` : `/blog/${post.slug}`;
    const normUrl = normalizeUrlPath(url);
    if (!isSafeInternalUrl(url) || seenUrls.has(normUrl)) continue;
    seenUrls.add(normUrl);

    const shortTitle = pickShortAnchorForTitle(post.title);
    entities.push({
      key: `post:${post.id}`,
      targetType: 'blog_post',
      targetId: post.id,
      title: post.title,
      url,
      category: post.category || 'Guides',
      summary: stripHtmlTags(`${post.excerpt} ${post.seoDescription}`).slice(0, 260),
      keywords: tokenize(`${post.title} ${post.category} ${post.excerpt} ${post.seoTitle}`),
      preferredAnchors: Array.from(new Set([shortTitle, post.title].filter((s) => s.length >= 4))),
    });
  }

  return entities;
}

export async function suggestInternalLinksForPost(params: {
  postId?: number | null;
  title?: string;
  slug?: string;
  category?: string;
  focusKeyword?: string;
  rawContent: string;
  limit?: number;
  useAi?: boolean;
  includeAlreadyLinked?: boolean;
  actorEmail?: string;
}): Promise<InternalLinkAnalyzeResult> {
  let effectiveTitle = (params.title || '').trim();
  let effectiveSlug = (params.slug || '').trim();
  let effectiveCategory = (params.category || '').trim();
  let effectiveContent = params.rawContent || '';

  if ((!effectiveContent.trim() || !effectiveTitle) && params.postId) {
    if (!isDbConfigured) {
      const found = mockStore.blogPosts.find((p) => p.id === params.postId);
      if (found) {
        effectiveTitle = effectiveTitle || found.title;
        effectiveSlug = effectiveSlug || found.slug;
        effectiveCategory = effectiveCategory || found.category;
        effectiveContent = effectiveContent || found.content;
      }
    } else {
      await ensureSeeded();
      const [found] = await db
        .select()
        .from(blogPosts)
        .where(eq(blogPosts.id, params.postId))
        .limit(1);
      if (found) {
        effectiveTitle = effectiveTitle || found.title;
        effectiveSlug = effectiveSlug || found.slug;
        effectiveCategory = effectiveCategory || found.category;
        effectiveContent = effectiveContent || found.content;
      }
    }
  }

  const doc = convertContentToDocument(effectiveContent);
  const existingUrlSet = collectExistingInternalLinks(doc, effectiveContent);
  const textBlocks = collectCandidateTextBlocks(doc);

  const combinedBody = textBlocks.map((b) => `${b.heading} ${b.plainBody}`).join(' ');
  const analyzedWordCount = combinedBody.trim()
    ? combinedBody.trim().split(/\s+/).filter(Boolean).length
    : 0;

  const sourceTokens = new Set(
    tokenize(
      [
        effectiveTitle,
        effectiveCategory,
        params.focusKeyword || doc.meta?.focusKeyword || '',
        ...(doc.meta?.secondaryKeywords || []),
        ...(doc.meta?.seoTags || []),
        combinedBody.slice(0, 5000),
      ].join(' '),
    ),
  );
  const titleTokens = new Set(
    tokenize(`${effectiveTitle} ${params.focusKeyword || doc.meta?.focusKeyword || ''}`),
  );

  const catalog = await gatherInternalTargetCatalog({
    excludePostId: params.postId ?? null,
    excludeSlug: effectiveSlug,
  });

  const rawScored: Array<InternalLinkSuggestion & { _rawPoints: number }> = [];

  for (const target of catalog) {
    const normUrl = normalizeUrlPath(target.url);
    const alreadyLinked = existingUrlSet.has(normUrl);
    if (alreadyLinked && !params.includeAlreadyLinked) continue;

    let points = 0;
    const reasons: string[] = [];

    if (
      effectiveCategory &&
      target.category &&
      effectiveCategory.toLowerCase() === target.category.toLowerCase()
    ) {
      points += 14;
      reasons.push(`Same category (${target.category})`);
    }

    let tokenOverlap = 0;
    let titleOverlap = 0;
    for (const kw of target.keywords) {
      if (sourceTokens.has(kw)) tokenOverlap += 1;
      if (titleTokens.has(kw)) titleOverlap += 1;
    }
    if (tokenOverlap > 0) {
      points += Math.min(34, tokenOverlap * 6 + titleOverlap * 8);
      reasons.push(`${tokenOverlap} shared topic keyword${tokenOverlap === 1 ? '' : 's'}`);
    }

    // Find best matching block + detect inline anchor opportunity
    let bestBlock: TextCandidateBlock | null = null;
    let bestBlockScore = -1;
    let matchedInlineAnchor: string | null = null;

    textBlocks.forEach((blk, idx) => {
      let blkScore = 0;
      const blkTokens = new Set(tokenize(`${blk.heading} ${blk.plainBody}`));
      for (const kw of target.keywords) {
        if (blkTokens.has(kw)) blkScore += 4;
      }

      for (const candAnchor of target.preferredAnchors) {
        const hit = containsUnlinkedPhrase(blk.body, candAnchor);
        if (hit.found) {
          blkScore += 30;
          if (!matchedInlineAnchor) {
            matchedInlineAnchor = candAnchor;
            bestBlock = blk;
            bestBlockScore = blkScore;
          }
          break;
        }
      }

      // Slightly prefer body sections over the very first intro block when relevance is tied
      if (idx > 0 && idx < textBlocks.length - 1) blkScore += 1;

      if (blkScore > bestBlockScore && !matchedInlineAnchor) {
        bestBlockScore = blkScore;
        bestBlock = blk;
      }
    });

    if (!bestBlock && textBlocks.length > 0) {
      bestBlock = textBlocks.length > 2 ? textBlocks[1] : textBlocks[textBlocks.length - 1];
    }

    const inlineAnchorMatch = Boolean(matchedInlineAnchor);
    if (inlineAnchorMatch) {
      points += 32;
      reasons.unshift(`Exact mention of "${matchedInlineAnchor}" in section`);
    }

    if (target.targetType === 'app' && (tokenOverlap > 0 || inlineAnchorMatch)) {
      points += 10;
    }

    if (points === 0) {
      points = target.targetType === 'app' ? 8 : 6;
    }

    const chosenAnchor = matchedInlineAnchor || target.preferredAnchors[0] || target.title;
    const defaultSentence =
      target.targetType === 'app'
        ? `If you want a practical tool for this workflow, check out [${chosenAnchor}](${target.url}).`
        : target.targetType === 'page'
          ? `Browse more resources in our [${chosenAnchor}](${target.url}) hub.`
          : `For a deeper walkthrough on this topic, read our guide on [${chosenAnchor}](${target.url}).`;

    const normalizedScore = Math.max(18, Math.min(98, Math.round(points * 1.15 + 18)));

    rawScored.push({
      id: target.key,
      targetType: target.targetType,
      targetId: target.targetId,
      title: target.title,
      url: target.url,
      category: target.category,
      score: normalizedScore,
      reason: reasons.length > 0 ? reasons.slice(0, 2).join(' · ') : `Related ${target.targetType === 'app' ? 'Thard Studio app' : 'published resource'}`,
      suggestedAnchor: chosenAnchor,
      suggestedSentence: defaultSentence,
      matchedBlockId: bestBlock?.id ?? null,
      matchedBlockHeading: bestBlock?.heading || null,
      inlineAnchorMatch,
      alreadyLinked,
      _rawPoints: points,
    });
  }

  rawScored.sort((a, b) => {
    if (a.alreadyLinked !== b.alreadyLinked) return a.alreadyLinked ? 1 : -1;
    if (b.score !== a.score) return b.score - a.score;
    return b._rawPoints - a._rawPoints;
  });

  const limit = Math.max(1, Math.min(20, params.limit ?? 8));
  let suggestions: InternalLinkSuggestion[] = rawScored
    .slice(0, limit)
    .map(({ _rawPoints: _drop, ...item }) => item);

  let usedAi = false;
  let tokensUsed = 0;

  // Optional AI refinement for top unlinked candidates (strictly preserving canonical URLs)
  const unlinkedTop = suggestions.filter((s) => !s.alreadyLinked).slice(0, 6);
  if (params.useAi && unlinkedTop.length > 0) {
    const aiPrompt = JSON.stringify({
      article: {
        title: effectiveTitle,
        category: effectiveCategory,
        focusKeyword: params.focusKeyword || doc.meta?.focusKeyword || '',
        excerpt: combinedBody.slice(0, 1200),
      },
      candidates: unlinkedTop.map((s) => ({
        id: s.id,
        title: s.title,
        url: s.url,
        targetType: s.targetType,
        matchedBlockHeading: s.matchedBlockHeading,
        inlineAnchorMatch: s.inlineAnchorMatch,
        currentAnchor: s.suggestedAnchor,
      })),
    });

    const aiRes = await runAiTask({
      taskType: 'seo_suggest',
      complexity: 'light',
      systemInstruction:
        'You are an editorial SEO assistant. Given an article summary and verified internal link targets, improve each item\'s suggestedAnchor (2-6 natural words), suggestedSentence (1 short sentence embedding markdown [anchor](EXACT_URL) naturally), and a concise 8-word reason. NEVER modify or invent URLs. Return STRICT JSON array: [{"id":string,"suggestedAnchor":string,"suggestedSentence":string,"reason":string}].',
      prompt: aiPrompt,
      expectJson: true,
      maxOutputTokens: 700,
      contentHash: sha256Hex(`internallinks|${effectiveTitle}|${aiPrompt}`),
    });

    if (aiRes.ok) {
      const parsed = safeJsonParse<
        Array<{
          id?: string;
          suggestedAnchor?: string;
          suggestedSentence?: string;
          reason?: string;
        }>
      >(aiRes.text);
      if (Array.isArray(parsed) && parsed.length > 0) {
        usedAi = true;
        tokensUsed = aiRes.totalTokens;
        const map = new Map(parsed.filter((p) => p?.id).map((p) => [String(p.id), p]));
        suggestions = suggestions.map((item) => {
          const rec = map.get(item.id);
          if (!rec) return item;
          const cleanAnchor =
            !item.inlineAnchorMatch && rec.suggestedAnchor?.trim()
              ? rec.suggestedAnchor.trim().slice(0, 72)
              : item.suggestedAnchor;
          const candidateSentence = rec.suggestedSentence?.trim() || '';
          const preservesExactUrl =
            candidateSentence.includes(`(${item.url})`) &&
            candidateSentence.length <= 260;
          return {
            ...item,
            suggestedAnchor: cleanAnchor,
            suggestedSentence: preservesExactUrl ? candidateSentence : item.suggestedSentence,
            reason: rec.reason?.trim() ? rec.reason.trim().slice(0, 120) : item.reason,
          };
        });
      }
    }
  }

  return {
    existingLinksCount: existingUrlSet.size,
    alreadyLinkedUrls: Array.from(existingUrlSet),
    suggestions,
    analyzedWordCount,
    usedAi,
    tokensUsed,
  };
}

export async function applyInternalLinksToPostContent(params: {
  postId?: number | null;
  rawContent?: string;
  links: ApplyInternalLinkInput[];
  saveToPost?: boolean;
  actorEmail?: string;
}): Promise<ApplyInternalLinksResult> {
  const validLinks = (params.links || []).filter((l) => isSafeInternalUrl(l.url));
  if (validLinks.length === 0) {
    throw new Error('Provide at least one valid internal link starting with "/".');
  }

  let effectiveRawContent = typeof params.rawContent === 'string' ? params.rawContent : '';
  let postTitleForLog = '';

  if (params.postId) {
    if (!isDbConfigured) {
      const existing = mockStore.blogPosts.find((p) => p.id === params.postId);
      if (!existing) throw new Error('Blog post not found.');
      postTitleForLog = existing.title;
      if (!effectiveRawContent.trim()) effectiveRawContent = existing.content;
    } else {
      await ensureSeeded();
      const [existing] = await db
        .select()
        .from(blogPosts)
        .where(eq(blogPosts.id, params.postId))
        .limit(1);
      if (!existing) throw new Error('Blog post not found.');
      postTitleForLog = existing.title;
      if (!effectiveRawContent.trim()) effectiveRawContent = existing.content;
    }
  }

  const doc = convertContentToDocument(effectiveRawContent);
  const existingUrls = collectExistingInternalLinks(doc, serializePostDocument(doc));

  const nextBlocks: PostBlock[] = doc.blocks.map((b) => ({ ...b }));
  const appliedLinks: ApplyInternalLinksResult['appliedLinks'] = [];
  let skippedCount = 0;

  const findEligibleBlockIndices = (): number[] =>
    nextBlocks
      .map((blk, idx) => (!blk.hidden && (blk.type === 'text' || blk.type === 'image_text') ? idx : -1))
      .filter((idx) => idx >= 0);

  let contextualCursor = 0;

  for (const link of validLinks) {
    const cleanUrl = link.url.trim();
    const normUrl = normalizeUrlPath(cleanUrl);
    if (existingUrls.has(normUrl)) {
      skippedCount += 1;
      continue;
    }

    const cleanAnchor = (link.anchorText || '').trim() || 'read more here';
    const rawSentence = (link.sentence || '').trim();
    const contextualSentence =
      rawSentence && rawSentence.includes(`(${cleanUrl})`)
        ? rawSentence
        : `Explore [${cleanAnchor}](${cleanUrl}) for related workflows and practical tips.`;

    let appliedMode: 'inline' | 'contextual' | null = null;
    let appliedBlockId: string | null = null;

    // Step 1: Try exact inline replacement inside requested block first, then any eligible block
    const blockIndices = findEligibleBlockIndices();
    const prioritizedIndices = link.blockId
      ? [
          ...blockIndices.filter((i) => nextBlocks[i].id === link.blockId),
          ...blockIndices.filter((i) => nextBlocks[i].id !== link.blockId),
        ]
      : blockIndices;

    for (const idx of prioritizedIndices) {
      const blk = nextBlocks[idx];
      if (blk.type !== 'text' && blk.type !== 'image_text') continue;
      const inlineAttempt = insertInlineLink(blk.body || '', cleanAnchor, cleanUrl);
      if (inlineAttempt.applied) {
        nextBlocks[idx] = { ...blk, body: inlineAttempt.updated };
        appliedMode = 'inline';
        appliedBlockId = blk.id;
        break;
      }
    }

    // Step 2: Contextual paragraph append distributed cleanly across body blocks
    if (!appliedMode) {
      if (prioritizedIndices.length > 0) {
        const distributedList =
          prioritizedIndices.length > 2 && !link.blockId
            ? [...prioritizedIndices.slice(1, -1), prioritizedIndices[0], prioritizedIndices[prioritizedIndices.length - 1]]
            : prioritizedIndices;
        const targetIdx =
          link.blockId && nextBlocks[prioritizedIndices[0]]?.id === link.blockId
            ? prioritizedIndices[0]
            : distributedList[contextualCursor % distributedList.length];
        contextualCursor += 1;

        const targetBlk = nextBlocks[targetIdx];
        if (targetBlk && (targetBlk.type === 'text' || targetBlk.type === 'image_text')) {
          const curr = (targetBlk.body || '').trim();
          nextBlocks[targetIdx] = {
            ...targetBlk,
            body: curr ? `${curr}\n\n${contextualSentence}` : contextualSentence,
          };
          appliedMode = 'contextual';
          appliedBlockId = targetBlk.id;
        }
      } else {
        const newBlock: PostBlock = {
          id: createBlockId(),
          type: 'text',
          heading: 'Related Reading',
          headingSize: 'md',
          body: contextualSentence,
          fontSize: 'base',
          style: { ...DEFAULT_BLOCK_STYLE },
          hidden: false,
        };
        nextBlocks.push(newBlock);
        appliedMode = 'contextual';
        appliedBlockId = newBlock.id;
      }
    }

    if (appliedMode) {
      existingUrls.add(normUrl);
      appliedLinks.push({
        url: cleanUrl,
        anchorText: cleanAnchor,
        mode: appliedMode,
        blockId: appliedBlockId,
      });
    }
  }

  const nextDoc: PostDocumentV2 = {
    ...doc,
    blocks: nextBlocks,
  };
  const updatedContent = serializePostDocument(nextDoc);

  if (params.postId && params.saveToPost !== false && appliedLinks.length > 0) {
    const now = new Date();
    if (!isDbConfigured) {
      const existing = mockStore.blogPosts.find((p) => p.id === params.postId);
      if (existing) {
        existing.content = updatedContent;
        existing.updatedAt = now;
      }
    } else {
      await db
        .update(blogPosts)
        .set({ content: updatedContent, updatedAt: now })
        .where(eq(blogPosts.id, params.postId));
    }

    await logAiActivity({
      actorEmail: params.actorEmail || 'admin',
      action: 'INTERNAL_LINKS_APPLIED',
      taskType: 'seo_suggest',
      summary: `Inserted ${appliedLinks.length} internal link${appliedLinks.length === 1 ? '' : 's'} into post #${params.postId}${postTitleForLog ? ` "${postTitleForLog}"` : ''}.`,
    });
  }

  return {
    ok: true,
    postId: params.postId ?? null,
    addedCount: appliedLinks.length,
    skippedCount,
    updatedContent,
    appliedLinks,
  };
}
