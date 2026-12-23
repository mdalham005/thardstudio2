import { and, desc, eq, lte, or } from 'drizzle-orm';
import { db, isDbConfigured } from '../../db/index.ts';
import { mockStore, nextMockId } from '../../db/mockStore.ts';
import {
  aiBlogIdeas,
  aiCacheEntries,
  apps,
  blogPosts,
  mediaItems,
} from '../../db/schema.ts';
import { ensureSeeded } from '../../db/seed.ts';
import {
  DEFAULT_BLOCK_STYLE,
  DEFAULT_PAGE_STYLE,
  DEFAULT_POST_META,
  createBlockId,
  serializePostDocument,
  type CodeLanguage,
  type PostBlock,
  type PostDocumentV2,
} from '../../lib/postBlocks.ts';
import type {
  AiBlogIdeaItem,
  BlogPostCoverAspectRatio,
  BlogPostRequirements,
  BulkScheduleIdeasResultItem,
  BulkSchedulePostsResultItem,
  CompletePostCoverImage,
  CompletePostDraftPayload,
  CompletePostSection,
} from '../../types/ai.ts';
import { redactSecrets, sanitizeAiGeneratedHtml, sha256Hex } from './crypto.ts';
import {
  resolveRequestedBacklinks,
  weaveMissingBacklinksIntoSections,
} from './blogBacklinks.ts';
import { generateImagePrompt } from './imageStudio.ts';
import {
  ensureSeoTagsRange,
  generateAiImageAltBatch,
} from './imageAltAndTagsService.ts';
import {
  applyInternalLinksToPostContent,
  suggestInternalLinksForPost,
} from './internalLinksService.ts';
import { logAiActivity, runAiTask } from './providers.ts';

const REQUIREMENTS_CACHE_KEY = 'config:blog_post_requirements';
const FALLBACK_COVER_URL = '/src/assets/images/blog_habit_design_1797594592921.jpg';
const VALID_RATIOS = new Set<BlogPostCoverAspectRatio>(['16:9', '4:3', '1:1', '3:4', '9:16']);
const MAX_DATA_IMAGE_BYTES = 5 * 1024 * 1024;

export const DEFAULT_BLOG_POST_REQUIREMENTS: BlogPostRequirements = {
  targetAudience: 'Mobile app users, makers, and productivity-minded readers',
  language: 'English',
  tone: 'Clear, calm, practical, and authoritative without hype',
  articleLength: 'medium',
  seoStrength: 'normal',
  contentFormat: 'guide',
  primaryKeyword: '',
  secondaryKeywords: [],
  seoPreferences: {
    includeKeywordInTitle: true,
    includeKeywordInIntro: true,
    keywordDensityTarget: '1.0% - 1.5%',
    includeSchemaFaq: true,
    includeMetaTags: true,
  },
  includeFaqs: true,
  faqCount: 4,
  includeCodeBlocks: false,
  includePromptBlock: false,
  includeBacklinks: true,
  backlinkCount: 2,
  backlinkMode: 'auto',
  selectedBacklinkPostIds: [],
  internalLinkingNotes: 'Link naturally to relevant Thard Studio apps (/apps/<slug>) and related published guides (/blog/<slug>).',
  externalLinkingNotes: 'Reference authoritative documentation or industry research only when verified; do not invent URLs or statistics.',
  customInstructions: 'Use concise paragraphs, actionable bullet lists, zero fluff, and realistic day-to-day examples.',
  coverImage: {
    enabled: true,
    autoGenerate: false,
    style: 'Editorial photography',
    aspectRatio: '16:9',
    customPrompt: '',
    providerSlug: 'gemini',
  },
};

function slugify(value: string): string {
  const clean = (value || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]+/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 72);
  return clean || `article-${Date.now().toString(36)}`;
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeParseJson<T>(raw: string): T | null {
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

function normalizeAspectRatio(ratio?: string): BlogPostCoverAspectRatio {
  const clean = (ratio || '16:9').trim() as BlogPostCoverAspectRatio;
  return VALID_RATIOS.has(clean) ? clean : '16:9';
}

function normalizeRequirements(raw?: Partial<BlogPostRequirements> | null): BlogPostRequirements {
  const base = DEFAULT_BLOG_POST_REQUIREMENTS;
  const src = raw || {};
  const secondaryKeywords = Array.isArray(src.secondaryKeywords)
    ? src.secondaryKeywords
        .map((s) => String(s || '').trim())
        .filter(Boolean)
        .slice(0, 12)
    : base.secondaryKeywords;

  const lengthVal =
    src.articleLength === 'short' || src.articleLength === 'long' || src.articleLength === 'medium'
      ? src.articleLength
      : base.articleLength;

  const allowedFormats = new Set([
    'guide',
    'listicle',
    'tutorial',
    'comparison',
    'thought_leadership',
    'case_study',
  ]);
  const formatVal =
    src.contentFormat && allowedFormats.has(src.contentFormat)
      ? src.contentFormat
      : base.contentFormat;

  const faqCountNum = Number(src.faqCount);
  const faqCount = Number.isFinite(faqCountNum)
    ? Math.max(0, Math.min(8, Math.round(faqCountNum)))
    : base.faqCount;

  const seoStrengthVal =
    src.seoStrength === 'regular' || src.seoStrength === 'strong' || src.seoStrength === 'normal'
      ? src.seoStrength
      : 'normal';

  return {
    targetAudience: String(src.targetAudience ?? base.targetAudience).trim().slice(0, 240) || base.targetAudience,
    language: String(src.language ?? base.language).trim().slice(0, 60) || base.language,
    tone: String(src.tone ?? base.tone).trim().slice(0, 180) || base.tone,
    articleLength: lengthVal,
    seoStrength: seoStrengthVal,
    contentFormat: formatVal,
    primaryKeyword: String(src.primaryKeyword ?? '').trim().slice(0, 100),
    secondaryKeywords,
    seoPreferences: {
      includeKeywordInTitle: src.seoPreferences?.includeKeywordInTitle ?? base.seoPreferences.includeKeywordInTitle,
      includeKeywordInIntro: src.seoPreferences?.includeKeywordInIntro ?? base.seoPreferences.includeKeywordInIntro,
      keywordDensityTarget:
        String(src.seoPreferences?.keywordDensityTarget ?? base.seoPreferences.keywordDensityTarget)
          .trim()
          .slice(0, 40) || base.seoPreferences.keywordDensityTarget,
      includeSchemaFaq: src.seoPreferences?.includeSchemaFaq ?? base.seoPreferences.includeSchemaFaq,
      includeMetaTags: src.seoPreferences?.includeMetaTags ?? base.seoPreferences.includeMetaTags,
    },
    includeFaqs: Boolean(src.includeFaqs ?? base.includeFaqs),
    faqCount,
    includeCodeBlocks: Boolean(src.includeCodeBlocks ?? false),
    includePromptBlock: Boolean(src.includePromptBlock ?? false),
    includeBacklinks: src.includeBacklinks !== false,
    backlinkCount: Math.max(1, Math.min(8, Math.round(Number(src.backlinkCount) || 2))),
    backlinkMode: src.backlinkMode === 'manual' ? 'manual' : 'auto',
    selectedBacklinkPostIds: Array.isArray(src.selectedBacklinkPostIds)
      ? Array.from(
          new Set(
            src.selectedBacklinkPostIds
              .map((n) => Math.round(Number(n)))
              .filter((n) => Number.isFinite(n) && n > 0),
          ),
        ).slice(0, 8)
      : [],
    internalLinkingNotes: String(src.internalLinkingNotes ?? base.internalLinkingNotes).trim().slice(0, 600),
    externalLinkingNotes: String(src.externalLinkingNotes ?? base.externalLinkingNotes).trim().slice(0, 600),
    customInstructions: String(src.customInstructions ?? base.customInstructions).trim().slice(0, 1500),
    coverImage: {
      enabled: Boolean(src.coverImage?.enabled ?? base.coverImage.enabled),
      autoGenerate: false,
      style: String(src.coverImage?.style ?? base.coverImage.style).trim().slice(0, 100) || base.coverImage.style,
      aspectRatio: normalizeAspectRatio(src.coverImage?.aspectRatio || base.coverImage.aspectRatio),
      customPrompt: String(src.coverImage?.customPrompt ?? '').trim().slice(0, 1200),
      providerSlug: 'gemini',
    },
    updatedAt: src.updatedAt || new Date().toISOString(),
  };
}

export async function getSavedPostRequirements(): Promise<BlogPostRequirements> {
  if (!isDbConfigured) {
    const entry = mockStore.aiCacheEntries.find((c) => c.cacheKey === REQUIREMENTS_CACHE_KEY);
    if (!entry) return { ...DEFAULT_BLOG_POST_REQUIREMENTS };
    const parsed = safeParseJson<Partial<BlogPostRequirements>>(entry.responseText);
    return normalizeRequirements(parsed);
  }
  await ensureSeeded();
  const [entry] = await db
    .select()
    .from(aiCacheEntries)
    .where(eq(aiCacheEntries.cacheKey, REQUIREMENTS_CACHE_KEY))
    .limit(1);
  if (!entry) return { ...DEFAULT_BLOG_POST_REQUIREMENTS };
  const parsed = safeParseJson<Partial<BlogPostRequirements>>(entry.responseText);
  return normalizeRequirements(parsed);
}

export async function savePostRequirements(
  input: Partial<BlogPostRequirements>,
  actorEmail = 'admin',
): Promise<BlogPostRequirements> {
  const normalized = normalizeRequirements({
    ...input,
    updatedAt: new Date().toISOString(),
  });
  const payload = JSON.stringify(normalized);
  const farFuture = new Date('2099-01-01T00:00:00.000Z');
  const hash = sha256Hex(payload);

  if (!isDbConfigured) {
    const existing = mockStore.aiCacheEntries.find((c) => c.cacheKey === REQUIREMENTS_CACHE_KEY);
    if (existing) {
      existing.responseText = payload;
      existing.contentHash = hash;
      existing.expiresAt = farFuture;
    } else {
      mockStore.aiCacheEntries.push({
        id: nextMockId(),
        cacheKey: REQUIREMENTS_CACHE_KEY,
        taskType: 'config',
        contentHash: hash,
        model: 'system',
        responseText: payload,
        promptTokensSaved: 0,
        hits: 0,
        expiresAt: farFuture,
        createdAt: new Date(),
      });
    }
  } else {
    await ensureSeeded();
    const [existing] = await db
      .select({ id: aiCacheEntries.id })
      .from(aiCacheEntries)
      .where(eq(aiCacheEntries.cacheKey, REQUIREMENTS_CACHE_KEY))
      .limit(1);
    if (existing) {
      await db
        .update(aiCacheEntries)
        .set({ responseText: payload, contentHash: hash, expiresAt: farFuture })
        .where(eq(aiCacheEntries.id, existing.id));
    } else {
      await db.insert(aiCacheEntries).values({
        cacheKey: REQUIREMENTS_CACHE_KEY,
        taskType: 'config',
        contentHash: hash,
        model: 'system',
        responseText: payload,
        promptTokensSaved: 0,
        hits: 0,
        expiresAt: farFuture,
      });
    }
  }

  await logAiActivity({
    actorEmail,
    action: 'BLOG_POST_REQUIREMENTS_SAVED',
    taskType: 'config',
    summary: `Saved reusable AI post requirements (${normalized.articleLength}, ${normalized.contentFormat}, ${normalized.language}).`,
  });

  return normalized;
}

function renderMarkdownParagraphsToHtml(body: string): string {
  const lines = String(body || '').split('\n');
  const out: string[] = [];
  let inList = false;

  const formatInline = (text: string): string => {
    const escaped = escapeHtml(text);
    return escaped
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>')
      .replace(
        /\[([^\]]+)\]\((https?:\/\/[^\s)]+|\/[a-zA-Z0-9\-_/.?#=&]*)\)/g,
        '<a href="$2">$1</a>',
      );
  };

  let inCodeFence = false;
  let codeFenceLang = '';
  let codeLines: string[] = [];

  const flushCode = () => {
    const cls = codeFenceLang && /^[a-z0-9_-]+$/i.test(codeFenceLang)
      ? ` class="language-${codeFenceLang.toLowerCase()}"`
      : '';
    out.push(`<pre><code${cls}>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
    codeLines = [];
    codeFenceLang = '';
    inCodeFence = false;
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (trimmed.startsWith('```')) {
      if (inList) {
        out.push('</ul>');
        inList = false;
      }
      if (!inCodeFence) {
        inCodeFence = true;
        codeFenceLang = trimmed.slice(3).trim().split(/\s+/)[0] || '';
        codeLines = [];
      } else {
        flushCode();
      }
      continue;
    }
    if (inCodeFence) {
      codeLines.push(rawLine);
      continue;
    }
    const line = trimmed;
    if (!line) {
      if (inList) {
        out.push('</ul>');
        inList = false;
      }
      continue;
    }
    if (/^[-*]\s+/.test(line)) {
      if (!inList) {
        out.push('<ul>');
        inList = true;
      }
      out.push(`<li>${formatInline(line.replace(/^[-*]\s+/, ''))}</li>`);
      continue;
    }
    if (inList) {
      out.push('</ul>');
      inList = false;
    }
    if (line.startsWith('### ')) {
      out.push(`<h3>${formatInline(line.slice(4))}</h3>`);
    } else if (line.startsWith('## ')) {
      out.push(`<h2>${formatInline(line.slice(3))}</h2>`);
    } else {
      out.push(`<p>${formatInline(line)}</p>`);
    }
  }
  if (inCodeFence) flushCode();
  if (inList) out.push('</ul>');
  return out.join('\n');
}

const CODE_LANG_ALIAS: Record<string, CodeLanguage> = {
  dart: 'dart',
  flutter: 'dart',
  js: 'javascript',
  jsx: 'javascript',
  javascript: 'javascript',
  ts: 'typescript',
  tsx: 'typescript',
  typescript: 'typescript',
  py: 'python',
  python: 'python',
  php: 'php',
  html: 'html',
  htm: 'html',
  css: 'css',
  scss: 'css',
  java: 'java',
  kt: 'kotlin',
  kotlin: 'kotlin',
  sql: 'sql',
  json: 'json',
  xml: 'xml',
  svg: 'xml',
  sh: 'bash',
  shell: 'bash',
  zsh: 'bash',
  bash: 'bash',
  yml: 'yaml',
  yaml: 'yaml',
  text: 'plaintext',
  txt: 'plaintext',
  plaintext: 'plaintext',
};

function resolveCodeLanguage(raw: string): CodeLanguage {
  const key = raw.trim().toLowerCase();
  return CODE_LANG_ALIAS[key] || 'plaintext';
}

function splitMarkdownIntoPostBlocks(
  heading: string,
  body: string,
  headingSize: 'sm' | 'md' = 'md',
): PostBlock[] {
  const cleanHeading = heading.trim();
  const lines = String(body || '').replace(/\r\n/g, '\n').split('\n');
  const blocks: PostBlock[] = [];
  let textBuffer: string[] = [];
  let headingUsed = false;
  let inFence = false;
  let fenceTag = '';
  let fenceLines: string[] = [];

  const pushTextBuffer = () => {
    const text = textBuffer.join('\n').trim();
    textBuffer = [];
    if (!text) return;
    blocks.push({
      id: createBlockId(),
      type: 'text',
      heading: !headingUsed && cleanHeading ? cleanHeading : '',
      headingSize,
      body: text,
      fontSize: 'base',
      style: { ...DEFAULT_BLOCK_STYLE },
      hidden: false,
    });
    headingUsed = true;
  };

  const pushFence = () => {
    const content = fenceLines.join('\n').replace(/\n+$/, '');
    const tag = fenceTag.toLowerCase();
    fenceLines = [];
    fenceTag = '';
    inFence = false;
    if (!content.trim()) return;

    if (!headingUsed && cleanHeading) {
      blocks.push({
        id: createBlockId(),
        type: 'text',
        heading: cleanHeading,
        headingSize,
        body: '',
        fontSize: 'base',
        style: { ...DEFAULT_BLOCK_STYLE },
        hidden: false,
      });
      headingUsed = true;
    }

    if (tag === 'prompt') {
      blocks.push({
        id: createBlockId(),
        type: 'prompt',
        title: cleanHeading ? `${cleanHeading} Prompt` : 'Copyable Prompt',
        description: '',
        prompt: content,
        style: { ...DEFAULT_BLOCK_STYLE },
        hidden: false,
      });
    } else {
      blocks.push({
        id: createBlockId(),
        type: 'code',
        language: resolveCodeLanguage(tag),
        title: '',
        code: content,
        showLineNumbers: true,
        style: { ...DEFAULT_BLOCK_STYLE },
        hidden: false,
      });
    }
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (trimmed.startsWith('```')) {
      if (!inFence) {
        pushTextBuffer();
        inFence = true;
        fenceTag = trimmed.slice(3).trim().split(/\s+/)[0] || '';
        fenceLines = [];
      } else {
        pushFence();
      }
      continue;
    }
    if (inFence) {
      fenceLines.push(rawLine);
    } else {
      textBuffer.push(rawLine);
    }
  }
  if (inFence) pushFence();
  pushTextBuffer();

  if (blocks.length === 0 && cleanHeading) {
    blocks.push({
      id: createBlockId(),
      type: 'text',
      heading: cleanHeading,
      headingSize,
      body: '',
      fontSize: 'base',
      style: { ...DEFAULT_BLOCK_STYLE },
      hidden: false,
    });
  }
  return blocks;
}

export function buildPublicationHtml(params: {
  title: string;
  intro: string;
  sections: CompletePostSection[];
  conclusion: string;
  faqs: Array<{ question: string; answer: string }>;
  coverImage?: { imageUrl?: string; altText?: string; caption?: string };
}): string {
  const parts: string[] = [`<article>`];
  parts.push(`<h1>${escapeHtml(params.title)}</h1>`);

  if (params.coverImage?.imageUrl && !params.coverImage.imageUrl.startsWith('data:')) {
    parts.push(`<figure>`);
    parts.push(
      `<img src="${escapeHtml(params.coverImage.imageUrl)}" alt="${escapeHtml(params.coverImage.altText || params.title)}" width="1200" height="675" loading="eager" decoding="async" />`,
    );
    if (params.coverImage.caption) {
      parts.push(`<figcaption>${escapeHtml(params.coverImage.caption)}</figcaption>`);
    }
    parts.push(`</figure>`);
  }

  if (params.intro.trim()) {
    parts.push(renderMarkdownParagraphsToHtml(params.intro));
  }
  for (const sec of params.sections) {
    if (sec.heading.trim()) {
      parts.push(`<h2>${escapeHtml(sec.heading)}</h2>`);
    }
    if (sec.body.trim()) {
      parts.push(renderMarkdownParagraphsToHtml(sec.body));
    }
  }
  if (params.conclusion.trim()) {
    parts.push(`<h2>Conclusion</h2>`);
    parts.push(renderMarkdownParagraphsToHtml(params.conclusion));
  }
  if (params.faqs.length > 0) {
    parts.push(`<section class="faq">`);
    parts.push(`<h2>Frequently Asked Questions</h2>`);
    for (const faq of params.faqs) {
      parts.push(`<h3>${escapeHtml(faq.question)}</h3>`);
      parts.push(`<p>${escapeHtml(faq.answer)}</p>`);
    }
    parts.push(`</section>`);
  }
  parts.push(`</article>`);
  return sanitizeAiGeneratedHtml(parts.join('\n'));
}

async function getIdeaById(ideaId: number): Promise<AiBlogIdeaItem | null> {
  if (!isDbConfigured) {
    return mockStore.aiBlogIdeas.find((i) => i.id === ideaId) || null;
  }
  await ensureSeeded();
  const [row] = await db
    .select()
    .from(aiBlogIdeas)
    .where(eq(aiBlogIdeas.id, ideaId))
    .limit(1);
  return (row as unknown as AiBlogIdeaItem) || null;
}

async function getCatalogContext() {
  const now = new Date();
  const nowTime = now.getTime();
  if (!isDbConfigured) {
    return {
      apps: mockStore.apps.filter((a) => a.visible),
      posts: mockStore.blogPosts.filter(
        (p) =>
          p.status === 'published' ||
          (p.status === 'scheduled' && new Date(p.publishedAt).getTime() <= nowTime),
      ),
    };
  }
  await ensureSeeded();
  const [appRows, postRows] = await Promise.all([
    db.select().from(apps).where(eq(apps.visible, true)),
    db
      .select()
      .from(blogPosts)
      .where(
        or(
          eq(blogPosts.status, 'published'),
          and(eq(blogPosts.status, 'scheduled'), lte(blogPosts.publishedAt, now)),
        ),
      )
      .orderBy(desc(blogPosts.updatedAt))
      .limit(20),
  ]);
  return { apps: appRows, posts: postRows };
}

function buildCoverFilename(slug: string): string {
  const clean = slugify(slug).slice(0, 56);
  return `${clean}-cover.png`;
}

export async function generateCompletePostFromIdea(params: {
  ideaId: number;
  requirementsOverride?: Partial<BlogPostRequirements>;
  useAi?: boolean;
  actorEmail?: string;
}): Promise<CompletePostDraftPayload> {
  const actorEmail = params.actorEmail || 'admin';
  const idea = await getIdeaById(params.ideaId);
  if (!idea) {
    throw new Error('Blog idea not found.');
  }

  const savedReq = await getSavedPostRequirements();
  const req: BlogPostRequirements = params.requirementsOverride
    ? normalizeRequirements({
        ...savedReq,
        ...params.requirementsOverride,
        seoPreferences: {
          ...savedReq.seoPreferences,
          ...(params.requirementsOverride.seoPreferences || {}),
        },
        coverImage: {
          ...savedReq.coverImage,
          ...(params.requirementsOverride.coverImage || {}),
        },
      })
    : savedReq;

  const catalog = await getCatalogContext();
  const focusKeyword = (req.primaryKeyword.trim() || idea.focusKeyword || idea.title).trim();
  const secondaryKeywords = Array.from(
    new Set([
      ...(req.secondaryKeywords || []),
      ...(idea.secondaryKeywordsJson || []),
    ]),
  )
    .filter(Boolean)
    .slice(0, 8);

  const lengthSpec =
    req.articleLength === 'short'
      ? '650–850 words (3 focused H2 sections)'
      : req.articleLength === 'long'
        ? '1,500–2,000 words (5 detailed H2 sections)'
        : '1,000–1,350 words (4 well-developed H2 sections)';

  const backlinkTargets = await resolveRequestedBacklinks({
    topic: idea.title,
    category: idea.suggestedCategory,
    keywords: [focusKeyword, ...secondaryKeywords],
    excludePostId: idea.draftPostId ?? null,
    excludeSlug: idea.slug,
    includeBacklinks: req.includeBacklinks !== false,
    backlinkMode: req.backlinkMode || 'auto',
    backlinkCount: req.backlinkCount || 2,
    selectedPostIds: req.selectedBacklinkPostIds || [],
  });

  const internalTargets = Array.from(
    new Set([
      ...backlinkTargets.map((b) => `${b.title} (${b.url})`),
      ...idea.relatedInternalLinksJson.slice(0, 3).map((l) => `${l.title} (${l.url})`),
      ...catalog.apps.slice(0, 3).map((a) => `${a.name} (/apps/${a.slug})`),
      ...catalog.posts.slice(0, 3).map((p) => `${p.title} (/blog/${p.slug})`),
    ]),
  ).slice(0, 10);

  const defaultHeadings =
    idea.headingsJson.length >= 3
      ? idea.headingsJson.slice(0, req.articleLength === 'long' ? 5 : req.articleLength === 'short' ? 3 : 4)
      : [
          `Why ${focusKeyword} Matters Right Now`,
          `Core Principles Behind Effective ${focusKeyword}`,
          `Step-by-Step Guide to Apply ${focusKeyword}`,
          `Common Mistakes to Avoid`,
        ];

  const primaryLink = idea.relatedInternalLinksJson[0];
  const fallbackSections: CompletePostSection[] = defaultHeadings.map((heading, idx) => ({
    key: `sec_${idx + 1}`,
    label: heading.slice(0, 48),
    kind: 'section',
    heading,
    body: [
      `Approaching ${focusKeyword} with a ${req.contentFormat.replace('_', ' ')} mindset makes daily progress far more predictable for ${req.targetAudience.toLowerCase()}.`,
      idx === 2 && primaryLink
        ? `If you want a lightweight companion tool, explore [${primaryLink.title}](${primaryLink.url}) and apply these steps gradually:`
        : `Focus on simple, repeatable checkpoints:`,
      '',
      '- Define one clear outcome before adding new tools or rules.',
      '- Keep friction low so the workflow works on busy days as well as quiet ones.',
      '- Review results weekly and cut anything that adds clutter without value.',
    ].join('\n'),
  }));

  const fallbackFaqs =
    req.includeFaqs && req.faqCount > 0
      ? [
          {
            question: `What is the best way to get started with ${focusKeyword}?`,
            answer: `Begin with one small workflow step from this ${req.contentFormat.replace('_', ' ')}, keep your setup lightweight, and refine it after a week of real usage.`,
          },
          {
            question: `Who benefits most from ${focusKeyword}?`,
            answer: `This guide is tailored for ${req.targetAudience}, especially anyone looking for calm, sustainable results without unnecessary complexity.`,
          },
          {
            question: `How often should I review my ${focusKeyword} routine?`,
            answer: `A brief weekly check-in keeps your habits aligned with your goals without creating notification fatigue or rigid overhead.`,
          },
          {
            question: `Can I apply these steps without switching platforms?`,
            answer: `Yes. The core principles work across mobile and desktop setups using simple tools you already have available.`,
          },
        ].slice(0, req.faqCount)
      : [];

  let title = idea.title;
  let metaTitle = title.length <= 58 ? `${title} | Thard Studio` : title.slice(0, 58);
  let metaDescription = idea.metaDescription.slice(0, 158);
  let slug = slugify(idea.slug || idea.title);
  let category = idea.suggestedCategory || 'Guides';
  let tags = ensureSeoTagsRange({
    title,
    category,
    focusKeyword,
    secondaryKeywords,
    bodySample: `${idea.whyPublish}\n${fallbackSections.map((s) => `${s.heading} ${s.body}`).join('\n')}`,
    minTags: 10,
    maxTarget: 14,
    hardCap: 25,
  });
  let intro = `Understanding ${focusKeyword} can transform how you approach everyday workflows. In this practical ${req.contentFormat.replace('_', ' ')}, we walk through clear, realistic steps tailored for ${req.targetAudience.toLowerCase()}—no hype, no cluttered checklists.`;
  let sections = fallbackSections;
  let conclusion = `Mastering ${focusKeyword} is less about chasing perfection and more about consistent, low-friction habits. Start with one step from this guide today and revisit your workflow next week to measure what actually helped.`;
  let faqs = fallbackFaqs;
  let excerpt = intro.slice(0, 180);
  let coverAlt = '';
  let coverCaption = `${title}: a practical ${req.contentFormat.replace('_', ' ')} for ${req.targetAudience.toLowerCase()}.`;
  let suggestedCoverPrompt = '';

  let usedAi = false;
  let tokensUsed = 0;
  let note: string | undefined;

  const systemInstruction = [
    `You are a senior SEO editorial writer crafting a complete publication-ready blog article in ${req.language}.`,
    `Return STRICT JSON only (no markdown fences) with schema:`,
    `{"title":string,"metaTitle":string,"metaDescription":string,"slug":string,"category":string,"tags":string[],"excerpt":string,"intro":string,"sections":[{"heading":string,"body":string}],"conclusion":string,"faqs":[{"question":string,"answer":string}],"coverPrompt":string,"coverAlt":string,"coverCaption":string}.`,
    `Rules: Never invent statistics, never invent fake external URLs, never guarantee Google rankings. Use clean Markdown (paragraphs and "- " bullets, no H1 inside body). Provide 10 to 14 unique, high-relevance SEO tags in "tags" (minimum 10). Write a descriptive 8-16 word accessible & SEO image alt text in "coverAlt" without starting with "image of" or "picture of".`,
  ].join(' ');

  const seoStrength = req.seoStrength || 'normal';
  const seoStrengthDirective =
    seoStrength === 'strong'
      ? 'STRONG SEO: Place the primary keyword naturally in metaTitle, opening paragraph, at least 2 H2 headings, and conclusion; weave secondary keywords evenly; aim for 1.2%–1.8% density without stuffing; write crisp high-CTR metaDescription (140–158 chars) and include relevant internal links.'
      : seoStrength === 'regular'
        ? 'REGULAR SEO: Prioritize effortless, human readability and storytelling over keyword placement. Include clean meta title/description and natural headings only.'
        : 'NORMAL SEO: Balanced readability and SEO. Include the primary keyword in the title and intro, use clear H2/H3 structure, and include concise meta tags.';

  const extrasInstructions = [
    req.includeCodeBlocks
      ? 'Include at least 1–2 concise, practical code examples wrapped in fenced markdown blocks with the language tag (e.g. ```dart, ```javascript, ```python).'
      : '',
    req.includePromptBlock
      ? 'Include a practical, reusable copy-ready AI prompt template wrapped in a ```prompt ... ``` fenced block inside one of the sections.'
      : '',
  ]
    .filter(Boolean)
    .join(' ');

  const backlinkDirective =
    req.includeBacklinks !== false && backlinkTargets.length > 0
      ? `MUST include natural contextual Markdown backlinks ([Post Title](url)) to these existing related blog posts across different body sections: ${backlinkTargets
          .map((b) => `[${b.title}](${b.url})`)
          .join(', ')}.`
      : '';

  const aiPrompt = JSON.stringify({
    idea: {
      title: idea.title,
      whyPublish: idea.whyPublish,
      trendRelevance: idea.trendRelevance,
      suggestedCategory: idea.suggestedCategory,
      suggestedHeadings: idea.headingsJson,
      outline: idea.outlineJson,
    },
    requirements: {
      targetAudience: req.targetAudience,
      language: req.language,
      tone: req.tone,
      articleLength: lengthSpec,
      seoStrength,
      seoStrengthDirective,
      contentFormat: req.contentFormat,
      primaryKeyword: focusKeyword,
      secondaryKeywords,
      seoPreferences: req.seoPreferences,
      includeFaqs: req.includeFaqs,
      faqCount: req.includeFaqs ? req.faqCount : 0,
      includeCodeBlocks: Boolean(req.includeCodeBlocks),
      includePromptBlock: Boolean(req.includePromptBlock),
      internalLinkingNotes: [req.internalLinkingNotes, backlinkDirective].filter(Boolean).join(' '),
      externalLinkingNotes: req.externalLinkingNotes,
      customInstructions: [req.customInstructions, extrasInstructions].filter(Boolean).join(' '),
      requiredBacklinks: backlinkTargets.map((b) => ({ title: b.title, url: b.url, category: b.category })),
      availableInternalLinks: internalTargets,
    },
  });

  const aiRes =
    params.useAi === false
      ? { ok: false, text: '', totalTokens: 0 }
      : await runAiTask({
          taskType: 'blog_draft',
          complexity: 'advanced',
          systemInstruction,
          prompt: aiPrompt,
          expectJson: true,
          maxOutputTokens: 2800,
          contentHash: sha256Hex(`completepost|${idea.id}|${aiPrompt}`),
        });

  if (aiRes.ok) {
    const parsed = safeParseJson<{
      title?: string;
      metaTitle?: string;
      metaDescription?: string;
      slug?: string;
      category?: string;
      tags?: string[];
      excerpt?: string;
      intro?: string;
      sections?: Array<{ heading?: string; body?: string }>;
      conclusion?: string;
      faqs?: Array<{ question?: string; answer?: string }>;
      coverPrompt?: string;
      coverAlt?: string;
      coverCaption?: string;
    }>(aiRes.text);

    if (parsed && (parsed.intro || (Array.isArray(parsed.sections) && parsed.sections.length > 0))) {
      usedAi = true;
      tokensUsed = aiRes.totalTokens;
      if (parsed.title?.trim()) title = parsed.title.trim().slice(0, 160);
      if (parsed.metaTitle?.trim()) metaTitle = parsed.metaTitle.trim().slice(0, 70);
      if (parsed.metaDescription?.trim()) metaDescription = parsed.metaDescription.trim().slice(0, 160);
      if (parsed.slug?.trim()) slug = slugify(parsed.slug);
      if (parsed.category?.trim()) category = parsed.category.trim().slice(0, 80);
      if (Array.isArray(parsed.tags) && parsed.tags.length > 0) {
        tags = ensureSeoTagsRange({
          title,
          category,
          focusKeyword,
          secondaryKeywords,
          existingTags: parsed.tags.map((t) => String(t).trim()).filter(Boolean),
          bodySample: `${intro}\n${(parsed.sections || []).map((s) => `${s?.heading || ''} ${s?.body || ''}`).join('\n')}`,
          minTags: 10,
          maxTarget: 14,
          hardCap: 25,
        });
      }
      if (parsed.intro?.trim()) intro = parsed.intro.trim();
      if (Array.isArray(parsed.sections) && parsed.sections.length > 0) {
        sections = parsed.sections
          .filter((s) => s && (s.heading || s.body))
          .slice(0, 8)
          .map((s, idx) => ({
            key: `sec_${idx + 1}`,
            label: String(s.heading || `Section ${idx + 1}`).trim().slice(0, 48),
            kind: 'section',
            heading: String(s.heading || `Section ${idx + 1}`).trim().slice(0, 160),
            body: String(s.body || '').trim(),
          }));
      }
      if (parsed.conclusion?.trim()) conclusion = parsed.conclusion.trim();
      if (req.includeFaqs && Array.isArray(parsed.faqs) && parsed.faqs.length > 0) {
        faqs = parsed.faqs
          .filter((f) => f && f.question && f.answer)
          .slice(0, Math.max(1, req.faqCount))
          .map((f) => ({
            question: String(f.question).trim().slice(0, 240),
            answer: String(f.answer).trim().slice(0, 800),
          }));
      } else if (!req.includeFaqs) {
        faqs = [];
      }
      if (parsed.excerpt?.trim()) {
        excerpt = parsed.excerpt.trim().slice(0, 220);
      } else {
        excerpt = intro.replace(/[#*_`[\]()]/g, '').replace(/\s+/g, ' ').trim().slice(0, 180);
      }
      if (parsed.coverPrompt?.trim()) suggestedCoverPrompt = parsed.coverPrompt.trim().slice(0, 1200);
      if (parsed.coverAlt?.trim()) {
        coverAlt = parsed.coverAlt
          .trim()
          .replace(/^(image|picture|photo|graphic)\s+of\s+/i, '')
          .slice(0, 180);
      }
      if (parsed.coverCaption?.trim()) coverCaption = parsed.coverCaption.trim().slice(0, 220);
    } else {
      note = 'AI returned unstructured output — used clean structured template so you can edit immediately.';
    }
  } else {
    note =
      params.useAi === false
        ? 'Built fast structured article locally (0 tokens) based on saved Post Requirements.'
        : 'No live AI provider key available — built a complete structured draft locally (0 tokens). Add a key in AI System & API to generate with live AI.';
  }

  // Ensure at least 10-14+ SEO tags and a crisp descriptive coverAlt are always present
  tags = ensureSeoTagsRange({
    title,
    category,
    focusKeyword,
    secondaryKeywords,
    existingTags: tags,
    bodySample: `${intro}\n${sections.map((s) => `${s.heading} ${s.body}`).join('\n')}`,
    minTags: 10,
    maxTarget: 14,
    hardCap: 25,
  });

  if (!coverAlt || coverAlt.length < 10 || /editorial featured cover image/i.test(coverAlt)) {
    const altRes = await generateAiImageAltBatch({
      postTitle: title,
      focusKeyword,
      category,
      images: [
        {
          key: 'cover',
          imageUrl: FALLBACK_COVER_URL,
          contextHeading: title,
          contextBody: excerpt,
        },
      ],
      useAi: usedAi,
      actorEmail,
    });
    coverAlt = altRes.results[0]?.altText || `Clean editorial cover illustration for ${title}`.slice(0, 160);
  }

  // Ensure keyword requirement in metaTitle if requested
  if (req.seoPreferences.includeKeywordInTitle && !metaTitle.toLowerCase().includes(focusKeyword.toLowerCase())) {
    const candidate = `${title} — ${focusKeyword}`;
    metaTitle = candidate.length <= 68 ? candidate : metaTitle;
  }

  // Guarantee requested existing-post backlinks appear cleanly distributed across sections
  let appliedBacklinks = [] as typeof backlinkTargets;
  if (req.includeBacklinks !== false && backlinkTargets.length > 0) {
    const woven = weaveMissingBacklinksIntoSections({
      sections,
      conclusion,
      targets: backlinkTargets,
    });
    sections = woven.sections;
    conclusion = woven.conclusion;
    appliedBacklinks = woven.usedTargets;
  }

  // Step 2: Cover image prompt only (no automatic image generation — copy prompt for ChatGPT or Gemini)
  const coverFilename = buildCoverFilename(slug);
  let coverImage: CompletePostCoverImage = {
    prompt: req.coverImage.customPrompt.trim() || suggestedCoverPrompt || '',
    imageUrl: FALLBACK_COVER_URL,
    filename: coverFilename,
    altText: coverAlt,
    caption: coverCaption,
    aspectRatio: req.coverImage.aspectRatio,
    style: req.coverImage.style,
    providerSlug: req.coverImage.providerSlug,
    generatedByAi: false,
    promptRecordId: null,
  };

  if (req.coverImage.enabled) {
    const contextSummary = `${excerpt} Sections: ${sections.map((s) => s.heading).join(', ')}`;
    try {
      const promptRes = await generateImagePrompt({
        title,
        purpose: 'blog_cover',
        visualStyle: req.coverImage.style,
        aspectRatio: req.coverImage.aspectRatio,
        sourceContext: req.coverImage.customPrompt.trim()
          ? `${req.coverImage.customPrompt.trim()}. Article: ${contextSummary}`
          : contextSummary,
        postId: idea.draftPostId ?? null,
        targetTool: 'both',
        placement: 'Featured Cover',
        altText: coverAlt,
        actorEmail,
      });

      const finalPrompt = req.coverImage.customPrompt.trim() || promptRes.item.editedPrompt || suggestedCoverPrompt;
      coverImage.prompt = finalPrompt;
      coverImage.promptRecordId = promptRes.item.id;
      coverImage.note = 'Cover prompt ready — copy it into ChatGPT or Gemini, then upload your image or pick from Media Library.';
    } catch (promptErr) {
      coverImage.prompt =
        req.coverImage.customPrompt.trim() ||
        `Create a clean, high-resolution ${req.coverImage.style} blog cover image representing "${title}". Balanced composition, warm-minimal editorial palette, no text overlays or watermarks. Aspect ratio ${req.coverImage.aspectRatio}.`;
      coverImage.note = redactSecrets(
        promptErr instanceof Error ? promptErr.message : 'Prepared local cover image prompt.',
      );
    }
  } else {
    coverImage.note = 'Cover prompt skipped. You can upload a custom image or pick from Media Library.';
  }

  const htmlContent = buildPublicationHtml({
    title,
    intro,
    sections,
    conclusion,
    faqs,
    coverImage: {
      imageUrl: coverImage.imageUrl,
      altText: coverImage.altText,
      caption: coverImage.caption,
    },
  });

  await logAiActivity({
    actorEmail,
    action: 'BLOG_IDEA_COMPLETE_GENERATED',
    taskType: 'blog_draft',
    summary: `Generated complete post preview for idea #${idea.id} "${title}" (${sections.length} sections, ${faqs.length} FAQs, coverAi=${coverImage.generatedByAi}).`,
    tokensUsed,
  });

  return {
    ideaId: idea.id,
    existingPostId: idea.draftPostId ?? null,
    title,
    metaTitle,
    metaDescription,
    slug,
    category,
    tags,
    focusKeyword,
    secondaryKeywords,
    excerpt,
    intro,
    sections,
    conclusion,
    faqs,
    htmlContent,
    coverImage,
    appliedBacklinks,
    usedAi,
    tokensUsed,
    note,
  };
}

export async function regenerateCoverForIdea(params: {
  ideaId: number;
  title: string;
  excerpt?: string;
  prompt?: string;
  style: string;
  aspectRatio: BlogPostCoverAspectRatio;
  providerSlug?: 'gemini';
  promptRecordId?: number | null;
  filename?: string;
  altText?: string;
  caption?: string;
  imageUrl?: string;
  actorEmail?: string;
}): Promise<CompletePostCoverImage> {
  const actorEmail = params.actorEmail || 'admin';
  const aspectRatio = normalizeAspectRatio(params.aspectRatio);
  const promptRes = await generateImagePrompt({
    title: params.title,
    purpose: 'blog_cover',
    visualStyle: params.style,
    aspectRatio,
    sourceContext: [params.prompt, params.excerpt].filter(Boolean).join('. ') || params.title,
    targetTool: 'both',
    placement: 'Featured Cover',
    altText: (params.altText || '').trim() || `${params.title} — editorial cover image`,
    actorEmail,
  });

  const slug = slugify(params.title);
  return {
    prompt: promptRes.item.editedPrompt || promptRes.item.generatedPrompt,
    imageUrl: params.imageUrl?.trim() || FALLBACK_COVER_URL,
    filename: (params.filename || '').trim() || buildCoverFilename(slug),
    altText: (params.altText || '').trim() || `${params.title} — editorial cover image`,
    caption: (params.caption || '').trim() || `${params.title}`,
    aspectRatio,
    style: params.style,
    providerSlug: 'gemini',
    generatedByAi: false,
    promptRecordId: promptRes.item.id,
    note: 'Fresh cover prompt generated — copy it into ChatGPT or Gemini, then upload your image.',
  };
}

function isSafeCoverUrl(url: string): boolean {
  const clean = (url || '').trim();
  if (!clean) return false;
  if (clean.startsWith('/') && !clean.startsWith('//')) return true;
  if (/^https?:\/\//i.test(clean)) return true;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(clean)) {
    return Math.round(clean.length * 0.75) <= MAX_DATA_IMAGE_BYTES;
  }
  return false;
}

function detectMimeFromDataUrl(dataUrl: string): string {
  const m = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,/i);
  if (!m) return 'image/png';
  return m[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : m[1].toLowerCase();
}

function mimeToExtension(mimeType: string): string {
  if (mimeType === 'image/jpeg') return '.jpg';
  if (mimeType === 'image/webp') return '.webp';
  if (mimeType === 'image/gif') return '.gif';
  return '.png';
}

async function storeCoverInMediaIfDataUrl(params: {
  imageUrl: string;
  filename: string;
  altText: string;
}): Promise<{ finalUrl: string; mediaId: number | null }> {
  const url = params.imageUrl.trim();
  if (!url.startsWith('data:image/')) {
    return { finalUrl: url || FALLBACK_COVER_URL, mediaId: null };
  }

  const mimeType = detectMimeFromDataUrl(url);
  const cleanedName =
    params.filename
      .trim()
      .replace(/[^a-zA-Z0-9._-]+/g, '-')
      .slice(0, 74) || `cover-${Date.now()}`;
  const safeFilename = /\.(png|jpe?g|webp|gif)$/i.test(cleanedName)
    ? cleanedName
    : `${cleanedName}${mimeToExtension(mimeType)}`;
  const sizeBytes = Math.round(url.length * 0.75);
  const altText = params.altText.trim().slice(0, 200) || safeFilename;

  if (!isDbConfigured) {
    const entry = {
      id: nextMockId(),
      filename: safeFilename,
      url,
      mimeType,
      sizeBytes,
      altText,
      createdAt: new Date(),
    };
    mockStore.mediaItems.unshift(entry);
    return { finalUrl: url, mediaId: entry.id };
  }
  await ensureSeeded();
  const [inserted] = await db
    .insert(mediaItems)
    .values({
      filename: safeFilename,
      url,
      mimeType,
      sizeBytes,
      altText,
    })
    .returning({ id: mediaItems.id });
  return { finalUrl: url, mediaId: inserted.id };
}

export async function publishOrSaveCompletePost(params: {
  ideaId: number;
  mode: 'draft' | 'publish';
  confirmed?: boolean;
  post: {
    existingPostId?: number | null;
    title: string;
    metaTitle: string;
    metaDescription: string;
    slug: string;
    category: string;
    tags: string[];
    focusKeyword: string;
    secondaryKeywords: string[];
    excerpt: string;
    intro: string;
    sections: CompletePostSection[];
    conclusion: string;
    faqs: Array<{ question: string; answer: string }>;
    coverImage: {
      prompt?: string;
      imageUrl: string;
      filename: string;
      altText: string;
      caption?: string;
    };
  };
  actorUserId?: number | null;
  actorName?: string;
  actorEmail?: string;
}): Promise<{
  ok: true;
  postId: number;
  slug: string;
  title: string;
  status: 'draft' | 'published';
  coverImageUrl: string;
  mediaId: number | null;
  htmlContent: string;
}> {
  if (params.mode === 'publish' && !params.confirmed) {
    throw new Error('Explicit administrator confirmation is required before publishing.');
  }

  const actorEmail = params.actorEmail || 'admin';
  const idea = await getIdeaById(params.ideaId);
  if (!idea) {
    throw new Error('Blog idea not found.');
  }

  const p = params.post;
  const rawCover = (p.coverImage?.imageUrl || '').trim() || FALLBACK_COVER_URL;
  if (!isSafeCoverUrl(rawCover)) {
    throw new Error('Invalid cover image URL or image exceeds the 5 MB limit.');
  }

  const { finalUrl: coverImageUrl, mediaId } = await storeCoverInMediaIfDataUrl({
    imageUrl: rawCover,
    filename: p.coverImage?.filename || buildCoverFilename(p.slug || p.title),
    altText: p.coverImage?.altText || p.title,
  });

  const blocks: PostBlock[] = [];
  if (p.intro.trim()) {
    blocks.push(...splitMarkdownIntoPostBlocks('', p.intro.trim(), 'sm'));
  }
  for (const sec of p.sections) {
    if (!sec.heading.trim() && !sec.body.trim()) continue;
    blocks.push(...splitMarkdownIntoPostBlocks(sec.heading, sec.body, 'md'));
  }
  if (p.conclusion.trim()) {
    blocks.push(...splitMarkdownIntoPostBlocks('Conclusion', p.conclusion.trim(), 'md'));
  }

  const tags = Array.from(new Set(p.tags.map((t) => t.trim()).filter(Boolean))).slice(0, 25);
  const doc: PostDocumentV2 = {
    version: 2,
    pageStyle: { ...DEFAULT_PAGE_STYLE },
    meta: {
      ...DEFAULT_POST_META,
      coverAlt: (p.coverImage?.altText || p.title).trim().slice(0, 200),
      labels: tags.slice(0, 12),
      seoTags: tags,
      metaTitle: (p.metaTitle || p.title).trim().slice(0, 120),
      focusKeyword: (p.focusKeyword || '').trim().slice(0, 100),
      secondaryKeywords: (p.secondaryKeywords || []).slice(0, 20),
      ogTitle: (p.metaTitle || p.title).trim().slice(0, 120),
      ogDescription: (p.metaDescription || p.excerpt).trim().slice(0, 220),
      faqs: (p.faqs || []).slice(0, 10),
      showFaqsPublic: (p.faqs || []).length > 0,
      optimizedPrompt: (p.coverImage?.prompt || '').slice(0, 1200),
    },
    blocks,
  };

  const serializedContent = serializePostDocument(doc);
  const status: 'draft' | 'published' = params.mode === 'publish' ? 'published' : 'draft';
  const baseSlug = slugify(p.slug || p.title);
  const excerpt = (p.excerpt || p.intro || p.title).replace(/\s+/g, ' ').trim().slice(0, 240);
  const targetPostId = p.existingPostId || idea.draftPostId || null;

  let savedPostId = 0;
  let finalSlug = baseSlug;
  const now = new Date();

  if (!isDbConfigured) {
    const existing = targetPostId
      ? mockStore.blogPosts.find((bp) => bp.id === targetPostId)
      : undefined;
    if (existing) {
      const slugConflict = mockStore.blogPosts.some(
        (bp) => bp.id !== existing.id && bp.slug === baseSlug,
      );
      finalSlug = slugConflict ? `${baseSlug}-${existing.id}` : baseSlug;
      existing.title = p.title.trim();
      existing.slug = finalSlug;
      existing.category = p.category.trim() || 'Guides';
      existing.excerpt = excerpt;
      existing.content = serializedContent;
      existing.coverImage = coverImageUrl;
      existing.seoTitle = (p.metaTitle || p.title).trim().slice(0, 120);
      existing.seoDescription = (p.metaDescription || excerpt).trim().slice(0, 220);
      existing.status = status;
      if (status === 'published') existing.publishedAt = now;
      existing.updatedAt = now;
      savedPostId = existing.id;
    } else {
      const slugConflict = mockStore.blogPosts.some((bp) => bp.slug === baseSlug);
      finalSlug = slugConflict ? `${baseSlug}-${Date.now().toString(36).slice(-4)}` : baseSlug;
      const newPost = {
        id: nextMockId(),
        pageId: null,
        linkedAppId: null,
        title: p.title.trim(),
        slug: finalSlug,
        category: p.category.trim() || 'Guides',
        excerpt,
        content: serializedContent,
        coverImage: coverImageUrl,
        authorName: params.actorName || 'Thard Studio Team',
        authorAvatar: null,
        seoTitle: (p.metaTitle || p.title).trim().slice(0, 120),
        seoDescription: (p.metaDescription || excerpt).trim().slice(0, 220),
        status,
        publishedAt: now,
        createdAt: now,
        updatedAt: now,
      };
      mockStore.blogPosts.unshift(newPost);
      savedPostId = newPost.id;
    }

    const mockIdea = mockStore.aiBlogIdeas.find((i) => i.id === idea.id);
    if (mockIdea) {
      mockIdea.draftPostId = savedPostId;
      mockIdea.status = status === 'published' ? 'published' : 'draft_created';
    }
  } else {
    await ensureSeeded();
    const existingRow = targetPostId
      ? (await db.select({ id: blogPosts.id }).from(blogPosts).where(eq(blogPosts.id, targetPostId)).limit(1))[0]
      : undefined;

    if (existingRow) {
      const conflicts = await db
        .select({ id: blogPosts.id })
        .from(blogPosts)
        .where(eq(blogPosts.slug, baseSlug))
        .limit(2);
      const hasOther = conflicts.some((c) => c.id !== existingRow.id);
      finalSlug = hasOther ? `${baseSlug}-${existingRow.id}` : baseSlug;
      await db
        .update(blogPosts)
        .set({
          title: p.title.trim(),
          slug: finalSlug,
          category: p.category.trim() || 'Guides',
          excerpt,
          content: serializedContent,
          coverImage: coverImageUrl,
          seoTitle: (p.metaTitle || p.title).trim().slice(0, 120),
          seoDescription: (p.metaDescription || excerpt).trim().slice(0, 220),
          status,
          ...(status === 'published' ? { publishedAt: now } : {}),
          updatedAt: now,
        })
        .where(eq(blogPosts.id, existingRow.id));
      savedPostId = existingRow.id;
    } else {
      const conflicts = await db
        .select({ id: blogPosts.id })
        .from(blogPosts)
        .where(eq(blogPosts.slug, baseSlug))
        .limit(1);
      finalSlug = conflicts.length > 0 ? `${baseSlug}-${Date.now().toString(36).slice(-4)}` : baseSlug;
      const [inserted] = await db
        .insert(blogPosts)
        .values({
          pageId: null,
          linkedAppId: null,
          title: p.title.trim(),
          slug: finalSlug,
          category: p.category.trim() || 'Guides',
          excerpt,
          content: serializedContent,
          coverImage: coverImageUrl,
          authorName: params.actorName || 'Thard Studio Team',
          authorAvatar: null,
          seoTitle: (p.metaTitle || p.title).trim().slice(0, 120),
          seoDescription: (p.metaDescription || excerpt).trim().slice(0, 220),
          status,
          publishedAt: now,
        })
        .returning({ id: blogPosts.id });
      savedPostId = inserted.id;
    }

    await db
      .update(aiBlogIdeas)
      .set({
        draftPostId: savedPostId,
        status: status === 'published' ? 'published' : 'draft_created',
      })
      .where(eq(aiBlogIdeas.id, idea.id));
  }

  await logAiActivity({
    actorUserId: params.actorUserId ?? null,
    actorEmail,
    action: status === 'published' ? 'BLOG_IDEA_PUBLISHED' : 'BLOG_IDEA_DRAFT_SAVED',
    taskType: 'blog_draft',
    summary: `${status === 'published' ? 'Published' : 'Saved draft'} post #${savedPostId} "${p.title}" from idea #${idea.id}${mediaId ? ` (cover saved to media #${mediaId})` : ''}.`,
  });

  const htmlContent = buildPublicationHtml({
    title: p.title,
    intro: p.intro,
    sections: p.sections,
    conclusion: p.conclusion,
    faqs: p.faqs,
    coverImage: {
      imageUrl: coverImageUrl,
      altText: p.coverImage?.altText || p.title,
      caption: p.coverImage?.caption || '',
    },
  });

  return {
    ok: true,
    postId: savedPostId,
    slug: finalSlug,
    title: p.title.trim(),
    status,
    coverImageUrl,
    mediaId,
    htmlContent,
  };
}

function buildSerializedDocFromPayload(p: CompletePostDraftPayload): string {
  const blocks: PostBlock[] = [];
  if (p.intro.trim()) {
    blocks.push(...splitMarkdownIntoPostBlocks('', p.intro.trim(), 'sm'));
  }
  for (const sec of p.sections) {
    if (!sec.heading.trim() && !sec.body.trim()) continue;
    blocks.push(...splitMarkdownIntoPostBlocks(sec.heading, sec.body, 'md'));
  }
  if (p.conclusion.trim()) {
    blocks.push(...splitMarkdownIntoPostBlocks('Conclusion', p.conclusion.trim(), 'md'));
  }

  const tags = ensureSeoTagsRange({
    title: p.title,
    category: p.category,
    focusKeyword: p.focusKeyword,
    secondaryKeywords: p.secondaryKeywords,
    existingTags: p.tags,
    bodySample: `${p.intro}\n${p.sections.map((s) => `${s.heading} ${s.body}`).join('\n')}`,
    minTags: 10,
    maxTarget: 14,
    hardCap: 25,
  });
  const doc: PostDocumentV2 = {
    version: 2,
    pageStyle: { ...DEFAULT_PAGE_STYLE },
    meta: {
      ...DEFAULT_POST_META,
      coverAlt: (p.coverImage?.altText || p.title).trim().slice(0, 200),
      labels: tags.slice(0, 12),
      seoTags: tags,
      metaTitle: (p.metaTitle || p.title).trim().slice(0, 120),
      focusKeyword: (p.focusKeyword || '').trim().slice(0, 100),
      secondaryKeywords: (p.secondaryKeywords || []).slice(0, 20),
      ogTitle: (p.metaTitle || p.title).trim().slice(0, 120),
      ogDescription: (p.metaDescription || p.excerpt).trim().slice(0, 220),
      faqs: (p.faqs || []).slice(0, 10),
      showFaqsPublic: (p.faqs || []).length > 0,
      optimizedPrompt: (p.coverImage?.prompt || '').slice(0, 1200),
    },
    blocks,
  };
  return serializePostDocument(doc);
}

export async function bulkGenerateAndScheduleFromIdeas(params: {
  ideaIds: number[];
  startAt: string;
  intervalHours: number;
  targetStatus: 'scheduled' | 'draft';
  pageId?: number | null;
  linkedAppId?: number | null;
  useAi?: boolean;
  autoInternalLinks?: boolean;
  requirementsOverride?: Partial<BlogPostRequirements>;
  actorUserId?: number | null;
  actorName?: string;
  actorEmail?: string;
}): Promise<{
  ok: true;
  createdCount: number;
  failedCount: number;
  totalTokensUsed: number;
  totalLinksAdded: number;
  results: BulkScheduleIdeasResultItem[];
}> {
  const uniqueIds = Array.from(
    new Set(params.ideaIds.filter((id) => Number.isInteger(id) && id > 0)),
  ).slice(0, 15);
  if (uniqueIds.length === 0) {
    throw new Error('Select at least one blog idea to bulk schedule.');
  }

  const parsedStart = new Date(params.startAt);
  if (Number.isNaN(parsedStart.getTime())) {
    throw new Error('Provide a valid start date & time.');
  }
  const intervalHours = Math.max(1, Math.min(720, Math.round(params.intervalHours || 24)));
  const startMs = parsedStart.getTime();
  const actorEmail = params.actorEmail || 'admin';
  const targetPageId = params.pageId ?? null;
  const targetAppId = params.linkedAppId ?? null;
  const targetStatus: 'scheduled' | 'draft' =
    params.targetStatus === 'draft' ? 'draft' : 'scheduled';

  const results: BulkScheduleIdeasResultItem[] = [];
  let createdCount = 0;
  let failedCount = 0;
  let totalTokensUsed = 0;
  let totalLinksAdded = 0;

  for (let idx = 0; idx < uniqueIds.length; idx++) {
    const ideaId = uniqueIds[idx];
    const scheduledAt = new Date(startMs + idx * intervalHours * 3_600_000);

    try {
      const idea = await getIdeaById(ideaId);
      if (!idea) {
        failedCount += 1;
        results.push({
          ideaId,
          title: `Idea #${ideaId}`,
          postId: null,
          slug: '',
          status: 'failed',
          publishedAt: null,
          internalLinksAdded: 0,
          usedAi: false,
          tokensUsed: 0,
          error: 'Blog idea not found.',
        });
        continue;
      }

      const generated = await generateCompletePostFromIdea({
        ideaId,
        useAi: params.useAi !== false,
        requirementsOverride: params.requirementsOverride,
        actorEmail,
      });

      let serializedContent = buildSerializedDocFromPayload(generated);
      let internalLinksAdded = 0;

      if (params.autoInternalLinks !== false) {
        const analysis = await suggestInternalLinksForPost({
          postId: idea.draftPostId ?? null,
          title: generated.title,
          slug: generated.slug,
          category: generated.category,
          focusKeyword: generated.focusKeyword,
          rawContent: serializedContent,
          limit: 4,
          useAi: false,
        });
        const topLinks = analysis.suggestions
          .filter((s) => !s.alreadyLinked && s.score >= 28)
          .slice(0, 3);
        if (topLinks.length > 0) {
          const applied = await applyInternalLinksToPostContent({
            rawContent: serializedContent,
            saveToPost: false,
            links: topLinks.map((s) => ({
              url: s.url,
              anchorText: s.suggestedAnchor,
              sentence: s.suggestedSentence,
              blockId: s.matchedBlockId,
            })),
          });
          serializedContent = applied.updatedContent;
          internalLinksAdded = applied.addedCount;
        }
      }

      const baseSlug = slugify(generated.slug || generated.title);
      const excerpt = (generated.excerpt || generated.intro || generated.title)
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 240);
      const targetPostId = generated.existingPostId || idea.draftPostId || null;
      const coverUrl = generated.coverImage?.imageUrl || FALLBACK_COVER_URL;

      let savedPostId = 0;
      let finalSlug = baseSlug;
      const now = new Date();

      if (!isDbConfigured) {
        const existing = targetPostId
          ? mockStore.blogPosts.find((bp) => bp.id === targetPostId)
          : undefined;
        if (existing) {
          const conflict = mockStore.blogPosts.some(
            (bp) => bp.id !== existing.id && bp.slug === baseSlug,
          );
          finalSlug = conflict ? `${baseSlug}-${existing.id}` : baseSlug;
          existing.pageId = targetPageId;
          existing.linkedAppId = targetAppId;
          existing.title = generated.title.trim();
          existing.slug = finalSlug;
          existing.category = generated.category.trim() || 'Guides';
          existing.excerpt = excerpt;
          existing.content = serializedContent;
          existing.coverImage = coverUrl;
          existing.seoTitle = (generated.metaTitle || generated.title).trim().slice(0, 120);
          existing.seoDescription = (generated.metaDescription || excerpt).trim().slice(0, 220);
          existing.status = targetStatus;
          existing.publishedAt = scheduledAt;
          existing.updatedAt = now;
          savedPostId = existing.id;
        } else {
          const conflict = mockStore.blogPosts.some((bp) => bp.slug === baseSlug);
          finalSlug = conflict ? `${baseSlug}-${Date.now().toString(36).slice(-4)}-${idx}` : baseSlug;
          const newPost = {
            id: nextMockId(),
            pageId: targetPageId,
            linkedAppId: targetAppId,
            title: generated.title.trim(),
            slug: finalSlug,
            category: generated.category.trim() || 'Guides',
            excerpt,
            content: serializedContent,
            coverImage: coverUrl,
            authorName: params.actorName || 'Thard Studio Team',
            authorAvatar: null,
            seoTitle: (generated.metaTitle || generated.title).trim().slice(0, 120),
            seoDescription: (generated.metaDescription || excerpt).trim().slice(0, 220),
            status: targetStatus,
            publishedAt: scheduledAt,
            createdAt: now,
            updatedAt: now,
          };
          mockStore.blogPosts.unshift(newPost);
          savedPostId = newPost.id;
        }

        const mockIdea = mockStore.aiBlogIdeas.find((i) => i.id === idea.id);
        if (mockIdea) {
          mockIdea.draftPostId = savedPostId;
          mockIdea.status = 'draft_created';
        }
      } else {
        await ensureSeeded();
        const existingRow = targetPostId
          ? (
              await db
                .select({ id: blogPosts.id })
                .from(blogPosts)
                .where(eq(blogPosts.id, targetPostId))
                .limit(1)
            )[0]
          : undefined;

        if (existingRow) {
          const conflicts = await db
            .select({ id: blogPosts.id })
            .from(blogPosts)
            .where(eq(blogPosts.slug, baseSlug))
            .limit(2);
          const hasOther = conflicts.some((c) => c.id !== existingRow.id);
          finalSlug = hasOther ? `${baseSlug}-${existingRow.id}` : baseSlug;
          await db
            .update(blogPosts)
            .set({
              pageId: targetPageId,
              linkedAppId: targetAppId,
              title: generated.title.trim(),
              slug: finalSlug,
              category: generated.category.trim() || 'Guides',
              excerpt,
              content: serializedContent,
              coverImage: coverUrl,
              seoTitle: (generated.metaTitle || generated.title).trim().slice(0, 120),
              seoDescription: (generated.metaDescription || excerpt).trim().slice(0, 220),
              status: targetStatus,
              publishedAt: scheduledAt,
              updatedAt: now,
            })
            .where(eq(blogPosts.id, existingRow.id));
          savedPostId = existingRow.id;
        } else {
          const conflicts = await db
            .select({ id: blogPosts.id })
            .from(blogPosts)
            .where(eq(blogPosts.slug, baseSlug))
            .limit(1);
          finalSlug =
            conflicts.length > 0
              ? `${baseSlug}-${Date.now().toString(36).slice(-4)}-${idx}`
              : baseSlug;
          const [inserted] = await db
            .insert(blogPosts)
            .values({
              pageId: targetPageId,
              linkedAppId: targetAppId,
              title: generated.title.trim(),
              slug: finalSlug,
              category: generated.category.trim() || 'Guides',
              excerpt,
              content: serializedContent,
              coverImage: coverUrl,
              authorName: params.actorName || 'Thard Studio Team',
              authorAvatar: null,
              seoTitle: (generated.metaTitle || generated.title).trim().slice(0, 120),
              seoDescription: (generated.metaDescription || excerpt).trim().slice(0, 220),
              status: targetStatus,
              publishedAt: scheduledAt,
            })
            .returning({ id: blogPosts.id });
          savedPostId = inserted.id;
        }

        await db
          .update(aiBlogIdeas)
          .set({
            draftPostId: savedPostId,
            status: 'draft_created',
          })
          .where(eq(aiBlogIdeas.id, idea.id));
      }

      createdCount += 1;
      totalTokensUsed += generated.tokensUsed;
      totalLinksAdded += internalLinksAdded;
      results.push({
        ideaId,
        title: generated.title.trim(),
        postId: savedPostId,
        slug: finalSlug,
        status: targetStatus,
        publishedAt: scheduledAt.toISOString(),
        internalLinksAdded,
        usedAi: generated.usedAi,
        tokensUsed: generated.tokensUsed,
      });
    } catch (err) {
      failedCount += 1;
      results.push({
        ideaId,
        title: `Idea #${ideaId}`,
        postId: null,
        slug: '',
        status: 'failed',
        publishedAt: null,
        internalLinksAdded: 0,
        usedAi: false,
        tokensUsed: 0,
        error: redactSecrets(err instanceof Error ? err.message : 'Generation failed'),
      });
    }
  }

  await logAiActivity({
    actorUserId: params.actorUserId ?? null,
    actorEmail,
    action: 'BLOG_IDEAS_BULK_SCHEDULED',
    taskType: 'blog_draft',
    summary: `Bulk ${targetStatus === 'scheduled' ? `scheduled (${intervalHours}h cadence)` : 'drafted'} ${createdCount}/${uniqueIds.length} AI blog posts (${totalLinksAdded} internal links inserted).`,
    tokensUsed: totalTokensUsed,
  });

  return {
    ok: true,
    createdCount,
    failedCount,
    totalTokensUsed,
    totalLinksAdded,
    results,
  };
}

export async function bulkScheduleExistingPosts(params: {
  postIds: number[];
  startAt: string;
  intervalHours: number;
  targetStatus: 'scheduled' | 'draft' | 'published';
  confirmed?: boolean;
  autoInternalLinks?: boolean;
  actorEmail?: string;
}): Promise<{
  ok: true;
  updatedCount: number;
  failedCount: number;
  totalLinksAdded: number;
  results: BulkSchedulePostsResultItem[];
}> {
  if (params.targetStatus === 'published' && !params.confirmed) {
    throw new Error('Explicit confirmation is required before bulk publishing posts live.');
  }

  const uniqueIds = Array.from(
    new Set(params.postIds.filter((id) => Number.isInteger(id) && id > 0)),
  ).slice(0, 30);
  if (uniqueIds.length === 0) {
    throw new Error('Select at least one post to schedule.');
  }

  const parsedStart = new Date(params.startAt);
  if (Number.isNaN(parsedStart.getTime())) {
    throw new Error('Provide a valid start date & time.');
  }
  const intervalHours = Math.max(1, Math.min(720, Math.round(params.intervalHours || 24)));
  const startMs = parsedStart.getTime();
  const actorEmail = params.actorEmail || 'admin';

  const results: BulkSchedulePostsResultItem[] = [];
  let updatedCount = 0;
  let failedCount = 0;
  let totalLinksAdded = 0;

  for (let idx = 0; idx < uniqueIds.length; idx++) {
    const postId = uniqueIds[idx];
    const scheduledAt = new Date(startMs + idx * intervalHours * 3_600_000);
    const now = new Date();

    try {
      if (!isDbConfigured) {
        const post = mockStore.blogPosts.find((p) => p.id === postId);
        if (!post) {
          failedCount += 1;
          results.push({
            postId,
            title: `Post #${postId}`,
            slug: '',
            status: 'failed',
            publishedAt: null,
            internalLinksAdded: 0,
            error: 'Post not found.',
          });
          continue;
        }

        let linksAdded = 0;
        if (params.autoInternalLinks) {
          const analysis = await suggestInternalLinksForPost({
            postId: post.id,
            title: post.title,
            slug: post.slug,
            category: post.category,
            rawContent: post.content,
            limit: 4,
            useAi: false,
          });
          const topLinks = analysis.suggestions
            .filter((s) => !s.alreadyLinked && s.score >= 28)
            .slice(0, 3);
          if (topLinks.length > 0) {
            const applied = await applyInternalLinksToPostContent({
              postId: post.id,
              rawContent: post.content,
              saveToPost: false,
              links: topLinks.map((s) => ({
                url: s.url,
                anchorText: s.suggestedAnchor,
                sentence: s.suggestedSentence,
                blockId: s.matchedBlockId,
              })),
            });
            if (applied.addedCount > 0) {
              post.content = applied.updatedContent;
              linksAdded = applied.addedCount;
            }
          }
        }

        post.status = params.targetStatus;
        post.publishedAt = scheduledAt;
        post.updatedAt = now;

        updatedCount += 1;
        totalLinksAdded += linksAdded;
        results.push({
          postId: post.id,
          title: post.title,
          slug: post.slug,
          status: params.targetStatus,
          publishedAt: scheduledAt.toISOString(),
          internalLinksAdded: linksAdded,
        });
      } else {
        await ensureSeeded();
        const [post] = await db
          .select()
          .from(blogPosts)
          .where(eq(blogPosts.id, postId))
          .limit(1);
        if (!post) {
          failedCount += 1;
          results.push({
            postId,
            title: `Post #${postId}`,
            slug: '',
            status: 'failed',
            publishedAt: null,
            internalLinksAdded: 0,
            error: 'Post not found.',
          });
          continue;
        }

        let nextContent = post.content;
        let linksAdded = 0;
        if (params.autoInternalLinks) {
          const analysis = await suggestInternalLinksForPost({
            postId: post.id,
            title: post.title,
            slug: post.slug,
            category: post.category,
            rawContent: post.content,
            limit: 4,
            useAi: false,
          });
          const topLinks = analysis.suggestions
            .filter((s) => !s.alreadyLinked && s.score >= 28)
            .slice(0, 3);
          if (topLinks.length > 0) {
            const applied = await applyInternalLinksToPostContent({
              postId: post.id,
              rawContent: post.content,
              saveToPost: false,
              links: topLinks.map((s) => ({
                url: s.url,
                anchorText: s.suggestedAnchor,
                sentence: s.suggestedSentence,
                blockId: s.matchedBlockId,
              })),
            });
            if (applied.addedCount > 0) {
              nextContent = applied.updatedContent;
              linksAdded = applied.addedCount;
            }
          }
        }

        await db
          .update(blogPosts)
          .set({
            status: params.targetStatus,
            publishedAt: scheduledAt,
            content: nextContent,
            updatedAt: now,
          })
          .where(eq(blogPosts.id, post.id));

        updatedCount += 1;
        totalLinksAdded += linksAdded;
        results.push({
          postId: post.id,
          title: post.title,
          slug: post.slug,
          status: params.targetStatus,
          publishedAt: scheduledAt.toISOString(),
          internalLinksAdded: linksAdded,
        });
      }
    } catch (err) {
      failedCount += 1;
      results.push({
        postId,
        title: `Post #${postId}`,
        slug: '',
        status: 'failed',
        publishedAt: null,
        internalLinksAdded: 0,
        error: redactSecrets(err instanceof Error ? err.message : 'Schedule failed'),
      });
    }
  }

  await logAiActivity({
    actorEmail,
    action: 'BLOG_POSTS_BULK_SCHEDULED',
    taskType: 'blog_draft',
    summary: `Bulk updated ${updatedCount}/${uniqueIds.length} posts to "${params.targetStatus}" (${intervalHours}h cadence, ${totalLinksAdded} internal links added).`,
  });

  return {
    ok: true,
    updatedCount,
    failedCount,
    totalLinksAdded,
    results,
  };
}

