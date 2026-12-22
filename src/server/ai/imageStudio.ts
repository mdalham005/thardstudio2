import { desc, eq } from 'drizzle-orm';
import { db, isDbConfigured } from '../../db/index.ts';
import { mockStore, nextMockId } from '../../db/mockStore.ts';
import { aiImagePrompts, blogPosts, mediaItems } from '../../db/schema.ts';
import { ensureSeeded } from '../../db/seed.ts';
import { parsePostDocument } from '../../lib/postBlocks.ts';
import { stripHtmlTags } from '../../lib/safeHtml.ts';
import type { AiImagePromptItem, AiImagePurpose } from '../../types/ai.ts';
import { redactSecrets, sanitizePromptInput } from './crypto.ts';
import {
  logAiActivity,
  runAiTask,
} from './providers.ts';

const VALID_ASPECT_RATIOS = new Set(['1:1', '3:4', '4:3', '9:16', '16:9']);
const VALID_PURPOSES = new Set<AiImagePurpose>([
  'featured_image',
  'blog_thumbnail',
  'blog_cover',
  'section_illustration',
  'social_media',
  'custom',
]);
const PROMPT_META_PREFIX = '<!--img_prompt_meta:';
const PROMPT_META_SUFFIX = '-->';

export type PromptTargetTool = 'both' | 'chatgpt' | 'gemini';

interface StoredPromptMeta {
  notes?: string;
  targetTool?: PromptTargetTool;
  placement?: string;
  altText?: string;
  whyNeeded?: string;
  blogTitle?: string;
}

function normalizeAspectRatio(ratio?: string): string {
  const clean = (ratio || '16:9').trim();
  return VALID_ASPECT_RATIOS.has(clean) ? clean : '16:9';
}

function normalizePurpose(purpose?: string): AiImagePurpose {
  const clean = (purpose || 'section_illustration').trim() as AiImagePurpose;
  return VALID_PURPOSES.has(clean) ? clean : 'section_illustration';
}

function normalizeTargetTool(tool?: string): PromptTargetTool {
  if (tool === 'chatgpt' || tool === 'gemini' || tool === 'both') return tool;
  return 'both';
}

function encodeSourceContext(meta: StoredPromptMeta): string {
  const cleanMeta: StoredPromptMeta = {};
  if (meta.notes?.trim()) cleanMeta.notes = meta.notes.trim().slice(0, 400);
  if (meta.targetTool) cleanMeta.targetTool = meta.targetTool;
  if (meta.placement?.trim()) cleanMeta.placement = meta.placement.trim().slice(0, 120);
  if (meta.altText?.trim()) cleanMeta.altText = meta.altText.trim().slice(0, 180);
  if (meta.whyNeeded?.trim()) cleanMeta.whyNeeded = meta.whyNeeded.trim().slice(0, 260);
  if (meta.blogTitle?.trim()) cleanMeta.blogTitle = meta.blogTitle.trim().slice(0, 160);
  const encoded = `${PROMPT_META_PREFIX}${JSON.stringify(cleanMeta)}${PROMPT_META_SUFFIX}`;
  return encoded.slice(0, 1000);
}

function hydratePromptItem(raw: AiImagePromptItem): AiImagePromptItem {
  const src = String(raw.sourceContext || '');
  if (src.startsWith(PROMPT_META_PREFIX) && src.includes(PROMPT_META_SUFFIX)) {
    const endIdx = src.indexOf(PROMPT_META_SUFFIX);
    const jsonPart = src.slice(PROMPT_META_PREFIX.length, endIdx);
    try {
      const meta = JSON.parse(jsonPart) as StoredPromptMeta;
      return {
        ...raw,
        sourceContext: meta.notes || '',
        targetTool: normalizeTargetTool(meta.targetTool),
        placement: meta.placement || undefined,
        altText: meta.altText || undefined,
        whyNeeded: meta.whyNeeded || undefined,
        blogTitle: meta.blogTitle || undefined,
      };
    } catch {
      return raw;
    }
  }
  return {
    ...raw,
    targetTool: raw.targetTool || 'both',
  };
}

function targetToolHint(tool: PromptTargetTool): string {
  if (tool === 'chatgpt') return 'ChatGPT (image generation)';
  if (tool === 'gemini') return 'Google Gemini (image generation)';
  return 'ChatGPT and Google Gemini';
}

function cleanPlainText(input: string): string {
  return stripHtmlTags(String(input || ''))
    .replace(/\s+/g, ' ')
    .trim();
}

interface ExtractedBlogContext {
  id: number;
  title: string;
  slug: string;
  category: string;
  excerpt: string;
  coverAlt: string;
  sections: Array<{ heading: string; summary: string }>;
  fullText: string;
  wordCount: number;
}

function extractBlogReadingContext(post: {
  id: number;
  title: string;
  slug: string;
  category: string;
  excerpt: string;
  content: string;
}): ExtractedBlogContext {
  const raw = String(post.content || '');
  const doc = parsePostDocument(raw);
  const sections: Array<{ heading: string; summary: string }> = [];
  const parts: string[] = [];
  let coverAlt = '';

  if (doc) {
    coverAlt = doc.meta?.coverAlt?.trim() || '';
    for (const blk of doc.blocks) {
      if (blk.hidden) continue;
      if (blk.type === 'text') {
        const heading = cleanPlainText(blk.heading || '');
        const body = cleanPlainText(blk.body || '');
        if (heading) parts.push(`## ${heading}`);
        if (body) parts.push(body);
        if (heading || body.length > 60) {
          sections.push({
            heading: heading || 'Key Section',
            summary: body.slice(0, 320),
          });
        }
      } else if (blk.type === 'image_text') {
        const heading = cleanPlainText(blk.heading || '');
        const body = cleanPlainText(blk.body || '');
        if (heading) parts.push(`## ${heading}`);
        if (body) parts.push(body);
        sections.push({
          heading: heading || 'Visual Feature',
          summary: body.slice(0, 320),
        });
      } else if (blk.type === 'columns') {
        for (const col of blk.items || []) {
          const title = cleanPlainText(col.title || '');
          const body = cleanPlainText(col.body || '');
          if (title || body) parts.push(`${title}: ${body}`.trim());
        }
      } else if (blk.type === 'quote') {
        const q = cleanPlainText(blk.quote || '');
        if (q) parts.push(`Quote: "${q}"`);
      } else if (blk.type === 'cta') {
        const t = cleanPlainText(blk.title || '');
        const d = cleanPlainText(blk.description || '');
        if (t || d) parts.push(`${t} ${d}`.trim());
      } else if (blk.type === 'html') {
        const h = cleanPlainText(blk.html || '');
        if (h) parts.push(h);
      } else if (blk.type === 'prompt') {
        const t = cleanPlainText(blk.title || '');
        const p = cleanPlainText(blk.prompt || '');
        if (t || p) parts.push(`Prompt example: ${t} ${p.slice(0, 180)}`.trim());
      }
    }
  } else {
    const headingRegex = /<h[2-3][^>]*>([\s\S]*?)<\/h[2-3]>/gi;
    let m: RegExpExecArray | null;
    while ((m = headingRegex.exec(raw)) !== null) {
      const h = cleanPlainText(m[1]);
      if (h) sections.push({ heading: h, summary: '' });
    }
    const stripped = cleanPlainText(raw);
    if (stripped) parts.push(stripped);
  }

  const fullText = parts.join('\n').trim();
  const wordCount = fullText ? fullText.split(/\s+/).filter(Boolean).length : 0;

  return {
    id: post.id,
    title: cleanPlainText(post.title),
    slug: post.slug || '',
    category: cleanPlainText(post.category || 'Blog'),
    excerpt: cleanPlainText(post.excerpt || ''),
    coverAlt,
    sections: sections.slice(0, 12),
    fullText: fullText.slice(0, 5500),
    wordCount,
  };
}

function buildDeterministicBlogPrompts(
  ctx: ExtractedBlogContext,
  options: {
    requestedCount: number | 'auto';
    visualStyle: string;
    defaultAspectRatio: string;
    targetTool: PromptTargetTool;
    notes: string;
  },
): Array<{
  title: string;
  purpose: AiImagePurpose;
  placement: string;
  aspectRatio: string;
  visualStyle: string;
  prompt: string;
  altText: string;
  whyNeeded: string;
}> {
  const autoCount = Math.min(
    6,
    Math.max(2, 1 + Math.min(ctx.sections.length, ctx.wordCount > 600 ? 4 : ctx.wordCount > 250 ? 3 : 2)),
  );
  const count = options.requestedCount === 'auto' ? autoCount : Math.min(6, Math.max(1, options.requestedCount));
  const toolLabel = targetToolHint(options.targetTool);
  const notesClause = options.notes ? ` Additional direction: ${options.notes}.` : '';
  const results: Array<{
    title: string;
    purpose: AiImagePurpose;
    placement: string;
    aspectRatio: string;
    visualStyle: string;
    prompt: string;
    altText: string;
    whyNeeded: string;
  }> = [];

  // 1. Featured cover image
  results.push({
    title: `${ctx.title} — Featured Cover`,
    purpose: 'blog_cover',
    placement: 'Top Featured / Hero Cover',
    aspectRatio: options.defaultAspectRatio,
    visualStyle: options.visualStyle,
    prompt: [
      `Create a crisp, high-resolution ${options.visualStyle} hero illustration tailored for ${toolLabel}, visually representing the blog post "${ctx.title}".`,
      ctx.excerpt ? `Core theme: ${ctx.excerpt.slice(0, 220)}.` : '',
      `Composition: Strong central focal subject with generous negative space, balanced editorial framing, soft natural daylight, warm-minimal palette (clean off-white, deep charcoal, subtle violet and coral accents).`,
      `Strict rules: Do NOT include any text, words, letters, labels, watermarks, or logos inside the image. Aspect ratio: ${options.defaultAspectRatio}.${notesClause}`,
    ]
      .filter(Boolean)
      .join(' '),
    altText: (ctx.coverAlt || `Editorial illustration representing ${ctx.title}`).slice(0, 160),
    whyNeeded: 'Primary visual shown on blog cards, social link previews, and the top of the article.',
  });

  // 2. Section illustrations
  const neededSections = Math.max(0, count - 1);
  const usableSections = ctx.sections.filter((s) => s.heading.length >= 3);
  for (let i = 0; i < neededSections; i++) {
    const sec = usableSections[i];
    if (sec) {
      results.push({
        title: sec.heading.slice(0, 120),
        purpose: 'section_illustration',
        placement: `Inside Section ${i + 1}: "${sec.heading.slice(0, 70)}"`,
        aspectRatio: i % 2 === 0 ? '4:3' : '16:9',
        visualStyle: options.visualStyle,
        prompt: [
          `Create a clean ${options.visualStyle} supporting illustration tailored for ${toolLabel} for the article section "${sec.heading}" (from the blog "${ctx.title}").`,
          sec.summary ? `Section takeaway to depict visually: ${sec.summary.slice(0, 240)}.` : '',
          `Style & lighting: Cohesive with the article cover — warm natural light, calm clutter-free background, modern ${ctx.category} aesthetic with off-white, charcoal, and subtle violet/amber accents.`,
          `Strict rules: No text, no typography, no watermarks, no distorted screenshots. Aspect ratio: ${i % 2 === 0 ? '4:3' : '16:9'}.${notesClause}`,
        ]
          .filter(Boolean)
          .join(' '),
        altText: `Illustration depicting ${sec.heading}`.slice(0, 160),
        whyNeeded: `Breaks up text under "${sec.heading}" and reinforces the key concept visually.`,
      });
    } else if (i === neededSections - 1) {
      results.push({
        title: `${ctx.title} — Social Share Card`,
        purpose: 'social_media',
        placement: 'Social Media / Share Preview',
        aspectRatio: '1:1',
        visualStyle: options.visualStyle,
        prompt: [
          `Create a bold, uncluttered square ${options.visualStyle} visual tailored for ${toolLabel} summarizing "${ctx.title}" for social sharing.`,
          ctx.excerpt ? `Key idea: ${ctx.excerpt.slice(0, 180)}.` : '',
          `Composition: Centered iconic subject with clean framing suitable for Instagram, LinkedIn, or X feed thumbnails. Soft daylight, refined off-white/charcoal/violet palette.`,
          `Strict rules: Zero text, zero letters, no watermarks. Aspect ratio: 1:1.${notesClause}`,
        ]
          .filter(Boolean)
          .join(' '),
        altText: `Square editorial graphic for ${ctx.title}`.slice(0, 160),
        whyNeeded: 'Gives you a ready-to-share square visual when promoting the blog post on social channels.',
      });
    } else {
      results.push({
        title: `${ctx.title} — Supporting Visual ${i + 1}`,
        purpose: 'section_illustration',
        placement: `Mid-Article Break #${i + 1}`,
        aspectRatio: '4:3',
        visualStyle: options.visualStyle,
        prompt: [
          `Create a clean ${options.visualStyle} editorial visual tailored for ${toolLabel} supporting a key point inside "${ctx.title}" (${ctx.category}).`,
          `Use a distinct camera angle or visual metaphor from the cover image while preserving consistent lighting, clean negative space, and a calm off-white/charcoal/terracotta/violet palette.`,
          `Strict rules: No text overlays, no words, no watermarks. Aspect ratio: 4:3.${notesClause}`,
        ].join(' '),
        altText: `Supporting visual for ${ctx.title}`.slice(0, 160),
        whyNeeded: 'Adds visual pacing to keep readers engaged through the middle of the article.',
      });
    }
  }

  return results.slice(0, count);
}

function tryParseJsonArray(rawText: string): Array<Record<string, unknown>> | null {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const candidates = [cleaned];
  const firstBracket = cleaned.indexOf('[');
  const lastBracket = cleaned.lastIndexOf(']');
  if (firstBracket !== -1 && lastBracket > firstBracket) {
    candidates.push(cleaned.slice(firstBracket, lastBracket + 1));
  }
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    candidates.push(cleaned.slice(firstBrace, lastBrace + 1));
  }
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate) as unknown;
      if (Array.isArray(parsed)) {
        return parsed.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'));
      }
      if (parsed && typeof parsed === 'object') {
        const promptsArr = (parsed as { prompts?: unknown; images?: unknown }).prompts ||
          (parsed as { prompts?: unknown; images?: unknown }).images;
        if (Array.isArray(promptsArr)) {
          return promptsArr.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'));
        }
      }
    } catch {
      // try next candidate
    }
  }
  return null;
}

export async function listImagePrompts(): Promise<AiImagePromptItem[]> {
  if (!isDbConfigured) {
    return [...mockStore.aiImagePrompts]
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .map((item) => hydratePromptItem(item));
  }
  await ensureSeeded();
  const rows = (await db
    .select()
    .from(aiImagePrompts)
    .orderBy(desc(aiImagePrompts.updatedAt))
    .limit(100)) as unknown as AiImagePromptItem[];
  return rows.map((item) => hydratePromptItem(item));
}

export async function generateImagePrompt(input: {
  title: string;
  purpose: AiImagePurpose;
  visualStyle: string;
  aspectRatio: string;
  sourceContext: string;
  postId?: number | null;
  providerSlug?: string;
  targetTool?: PromptTargetTool;
  placement?: string;
  altText?: string;
  whyNeeded?: string;
  actorEmail?: string;
}): Promise<{ item: AiImagePromptItem; usedAi: boolean }> {
  const actorEmail = input.actorEmail || 'admin';
  const aspectRatio = normalizeAspectRatio(input.aspectRatio);
  const purposeLabel = input.purpose.replace(/_/g, ' ');
  const targetTool = normalizeTargetTool(input.targetTool);
  const toolLabel = targetToolHint(targetTool);

  const deterministicPrompt = [
    `Create a clean, high-resolution ${input.visualStyle} ${purposeLabel} tailored for ${toolLabel} representing "${input.title}".`,
    input.sourceContext ? `Context & mood: ${input.sourceContext.slice(0, 320)}.` : '',
    `Composition: Balanced focal point, generous breathing room, crisp lighting, cohesive warm-minimal editorial palette (off-white, charcoal, subtle terracotta/violet accents).`,
    `Aspect ratio: ${aspectRatio}. Avoid text overlays, letters, watermarks, distorted UI mockups, or cluttered backgrounds.`,
  ]
    .filter(Boolean)
    .join(' ');

  let finalPrompt = deterministicPrompt;
  let usedAi = false;
  let tokensUsed = 0;

  const aiRes = await runAiTask({
    taskType: 'image_prompt',
    complexity: 'light',
    providerSlug: input.providerSlug,
    systemInstruction:
      `You are an editorial art director writing copy-paste image prompts specifically for ${toolLabel}. Craft a single vivid, detailed image-generation prompt (70–130 words) with NO text/words/letters rendered inside the image, clean lighting, clear subject, strong composition, camera/lens or illustration medium details, and exact aspect ratio. Return plain prompt text only (no markdown headings, no quotes).`,
    prompt: `Title: ${input.title}\nPurpose: ${purposeLabel}\nStyle: ${input.visualStyle}\nAspect Ratio: ${aspectRatio}\nTarget Tool: ${toolLabel}\nContext: ${input.sourceContext.slice(0, 600)}`,
    maxOutputTokens: 320,
  });

  if (aiRes.ok && aiRes.text.trim().length > 20) {
    finalPrompt = aiRes.text.trim().replace(/^["']|["']$/g, '');
    usedAi = true;
    tokensUsed = aiRes.totalTokens;
  }

  const storedSourceContext = encodeSourceContext({
    notes: input.sourceContext,
    targetTool,
    placement: input.placement || purposeLabel,
    altText: input.altText || input.title,
    whyNeeded: input.whyNeeded,
  });

  const now = new Date();
  let item: AiImagePromptItem;
  if (!isDbConfigured) {
    item = {
      id: nextMockId(),
      postId: input.postId ?? null,
      title: input.title.slice(0, 160),
      purpose: input.purpose,
      visualStyle: input.visualStyle.slice(0, 100),
      aspectRatio,
      sourceContext: storedSourceContext,
      generatedPrompt: finalPrompt,
      editedPrompt: finalPrompt,
      providerSlug: input.providerSlug || 'gemini',
      model: 'prompt-only',
      imageUrl: null,
      estimatedCostUsd: '0.000000',
      status: 'prompt_ready',
      createdAt: now,
      updatedAt: now,
    };
    mockStore.aiImagePrompts.unshift(item);
  } else {
    await ensureSeeded();
    const [created] = await db
      .insert(aiImagePrompts)
      .values({
        postId: input.postId ?? null,
        title: input.title.slice(0, 160),
        purpose: input.purpose,
        visualStyle: input.visualStyle.slice(0, 100),
        aspectRatio,
        sourceContext: storedSourceContext,
        generatedPrompt: finalPrompt,
        editedPrompt: finalPrompt,
        providerSlug: input.providerSlug || 'gemini',
        model: 'prompt-only',
        status: 'prompt_ready',
      })
      .returning();
    item = created as unknown as AiImagePromptItem;
  }

  await logAiActivity({
    actorEmail,
    action: 'IMAGE_PROMPT_CREATED',
    taskType: 'image_prompt',
    summary: `Drafted copyable ${purposeLabel} prompt for "${input.title}" (${toolLabel}).`,
    tokensUsed,
  });

  return { item: hydratePromptItem(item), usedAi };
}

export async function generateBlogImagePrompts(input: {
  postId: number;
  count: number | 'auto';
  visualStyle: string;
  aspectRatio: string;
  targetTool: PromptTargetTool;
  notes: string;
  actorEmail?: string;
}): Promise<{
  items: AiImagePromptItem[];
  postTitle: string;
  usedAi: boolean;
  recommendedCount: number;
  sectionsAnalyzed: number;
  wordCount: number;
}> {
  const actorEmail = input.actorEmail || 'admin';
  const defaultAspectRatio = normalizeAspectRatio(input.aspectRatio);
  const targetTool = normalizeTargetTool(input.targetTool);
  const visualStyle = (input.visualStyle || 'Editorial photography').trim().slice(0, 100);
  const notes = sanitizePromptInput(input.notes || '', 400);

  let postRow: {
    id: number;
    title: string;
    slug: string;
    category: string;
    excerpt: string;
    content: string;
  } | null = null;

  if (!isDbConfigured) {
    const found = mockStore.blogPosts.find((p) => p.id === input.postId);
    if (found) {
      postRow = {
        id: found.id,
        title: found.title,
        slug: found.slug,
        category: found.category,
        excerpt: found.excerpt,
        content: found.content,
      };
    }
  } else {
    await ensureSeeded();
    const [found] = await db
      .select({
        id: blogPosts.id,
        title: blogPosts.title,
        slug: blogPosts.slug,
        category: blogPosts.category,
        excerpt: blogPosts.excerpt,
        content: blogPosts.content,
      })
      .from(blogPosts)
      .where(eq(blogPosts.id, input.postId))
      .limit(1);
    if (found) postRow = found;
  }

  if (!postRow) {
    throw new Error('Selected blog post was not found.');
  }

  const ctx = extractBlogReadingContext(postRow);
  const deterministic = buildDeterministicBlogPrompts(ctx, {
    requestedCount: input.count,
    visualStyle,
    defaultAspectRatio,
    targetTool,
    notes,
  });

  let planned = deterministic;
  let usedAi = false;
  let tokensUsed = 0;

  const toolLabel = targetToolHint(targetTool);
  const countInstruction =
    input.count === 'auto'
      ? 'Decide how many distinct images this blog post genuinely needs (between 2 and 6): always include 1 Featured Cover image, plus 1 image prompt for each major section that benefits from a visual illustration, diagram concept, or scene.'
      : `Generate exactly ${Math.min(6, Math.max(1, input.count))} distinct image prompt(s) for this blog post, starting with a Featured Cover image when appropriate.`;

  const aiRes = await runAiTask({
    taskType: 'image_prompt',
    complexity: 'standard',
    systemInstruction: [
      `You are a senior art director who reads a blog article and writes ready-to-paste image generation prompts specifically for ${toolLabel}.`,
      'Do NOT try to generate images — output ONLY text prompts the user can copy into ChatGPT or Gemini.',
      countInstruction,
      'Each prompt must be 65–130 words, rich in subject, mood, lighting, composition, color palette, and visual medium, with NO text/words/letters/watermarks inside the generated image.',
      'Return STRICT JSON ONLY: an array of objects with exact keys:',
      '{ "title": string, "purpose": "blog_cover"|"featured_image"|"section_illustration"|"blog_thumbnail"|"social_media"|"custom", "placement": string, "aspectRatio": "16:9"|"4:3"|"1:1"|"3:4"|"9:16", "visualStyle": string, "prompt": string, "altText": string, "whyNeeded": string }',
    ].join('\n'),
    prompt: [
      `Blog Title: ${ctx.title}`,
      `Category: ${ctx.category}`,
      `Word Count: ~${ctx.wordCount}`,
      ctx.excerpt ? `Excerpt: ${ctx.excerpt}` : '',
      `Preferred Visual Style: ${visualStyle}`,
      `Default Aspect Ratio: ${defaultAspectRatio}`,
      `Target Generator: ${toolLabel}`,
      notes ? `Extra Admin Direction: ${notes}` : '',
      ctx.sections.length > 0
        ? `Section Headings:\n${ctx.sections.map((s, idx) => `${idx + 1}. ${s.heading}`).join('\n')}`
        : '',
      `\nArticle Content:\n${ctx.fullText}`,
    ]
      .filter(Boolean)
      .join('\n'),
    maxOutputTokens: 1600,
  });

  if (aiRes.ok && aiRes.text.trim()) {
    const parsedArr = tryParseJsonArray(aiRes.text);
    if (parsedArr && parsedArr.length > 0) {
      const normalized = parsedArr
        .map((entry, idx) => {
          const promptText = String(entry.prompt || '').trim();
          if (promptText.length < 25) return null;
          return {
            title: String(entry.title || `${ctx.title} — Visual ${idx + 1}`).trim().slice(0, 160),
            purpose: normalizePurpose(String(entry.purpose || (idx === 0 ? 'blog_cover' : 'section_illustration'))),
            placement: String(entry.placement || (idx === 0 ? 'Featured Cover' : `Section Visual ${idx}`)).trim().slice(0, 120),
            aspectRatio: normalizeAspectRatio(String(entry.aspectRatio || defaultAspectRatio)),
            visualStyle: String(entry.visualStyle || visualStyle).trim().slice(0, 100),
            prompt: promptText.slice(0, 2200),
            altText: String(entry.altText || ctx.title).trim().slice(0, 180),
            whyNeeded: String(entry.whyNeeded || 'Supports visual storytelling and reader engagement.').trim().slice(0, 260),
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x))
        .slice(0, input.count === 'auto' ? 6 : Math.min(6, Math.max(1, input.count)));

      if (normalized.length > 0) {
        planned = normalized;
        usedAi = true;
        tokensUsed = aiRes.totalTokens;
      }
    }
  }

  const now = new Date();
  const savedItems: AiImagePromptItem[] = [];

  for (const plan of planned) {
    const storedSourceContext = encodeSourceContext({
      notes,
      targetTool,
      placement: plan.placement,
      altText: plan.altText,
      whyNeeded: plan.whyNeeded,
      blogTitle: ctx.title,
    });

    if (!isDbConfigured) {
      const item: AiImagePromptItem = {
        id: nextMockId(),
        postId: ctx.id,
        title: plan.title,
        purpose: plan.purpose,
        visualStyle: plan.visualStyle,
        aspectRatio: plan.aspectRatio,
        sourceContext: storedSourceContext,
        generatedPrompt: plan.prompt,
        editedPrompt: plan.prompt,
        providerSlug: targetTool,
        model: 'prompt-only',
        imageUrl: null,
        estimatedCostUsd: '0.000000',
        status: 'prompt_ready',
        createdAt: now,
        updatedAt: now,
      };
      mockStore.aiImagePrompts.unshift(item);
      savedItems.push(hydratePromptItem(item));
    } else {
      const [created] = await db
        .insert(aiImagePrompts)
        .values({
          postId: ctx.id,
          title: plan.title,
          purpose: plan.purpose,
          visualStyle: plan.visualStyle,
          aspectRatio: plan.aspectRatio,
          sourceContext: storedSourceContext,
          generatedPrompt: plan.prompt,
          editedPrompt: plan.prompt,
          providerSlug: targetTool,
          model: 'prompt-only',
          status: 'prompt_ready',
        })
        .returning();
      savedItems.push(hydratePromptItem(created as unknown as AiImagePromptItem));
    }
  }

  await logAiActivity({
    actorEmail,
    action: 'BLOG_IMAGE_PROMPTS_GENERATED',
    taskType: 'image_prompt',
    summary: `Analyzed blog "${ctx.title}" and generated ${savedItems.length} copyable image prompt(s) for ${toolLabel}.`,
    tokensUsed,
  });

  return {
    items: savedItems,
    postTitle: ctx.title,
    usedAi,
    recommendedCount: savedItems.length,
    sectionsAnalyzed: ctx.sections.length,
    wordCount: ctx.wordCount,
  };
}

export async function updateImagePromptText(
  id: number,
  editedPrompt: string,
): Promise<AiImagePromptItem | null> {
  const clean = sanitizePromptInput(editedPrompt, 2400);
  if (clean.length < 5) {
    throw new Error('Prompt text cannot be empty.');
  }
  if (!isDbConfigured) {
    const existing = mockStore.aiImagePrompts.find((p) => p.id === id);
    if (!existing) return null;
    existing.editedPrompt = clean;
    existing.updatedAt = new Date();
    return hydratePromptItem(existing);
  }
  await ensureSeeded();
  const [updated] = await db
    .update(aiImagePrompts)
    .set({ editedPrompt: clean, updatedAt: new Date() })
    .where(eq(aiImagePrompts.id, id))
    .returning();
  return updated ? hydratePromptItem(updated as unknown as AiImagePromptItem) : null;
}

export async function deleteImagePrompt(id: number): Promise<boolean> {
  if (!isDbConfigured) {
    const idx = mockStore.aiImagePrompts.findIndex((p) => p.id === id);
    if (idx === -1) return false;
    mockStore.aiImagePrompts.splice(idx, 1);
    return true;
  }
  await ensureSeeded();
  const deleted = await db
    .delete(aiImagePrompts)
    .where(eq(aiImagePrompts.id, id))
    .returning({ id: aiImagePrompts.id });
  return deleted.length > 0;
}

export async function saveGeneratedImageToMedia(
  id: number,
  altText?: string,
  actorEmail = 'admin',
): Promise<{ mediaId: number; url: string }> {
  const existing = !isDbConfigured
    ? mockStore.aiImagePrompts.find((p) => p.id === id)
    : (await (ensureSeeded(), db.select().from(aiImagePrompts).where(eq(aiImagePrompts.id, id)).limit(1)))[0];
  if (!existing || !existing.imageUrl) {
    throw new Error('Generated image not found. Generate an image first.');
  }

  const rawUrl = existing.imageUrl.trim();
  const dataUriMatch = /^data:(image\/(png|jpeg|jpg|webp|gif));base64,(.+)$/i.exec(rawUrl);
  let mimeType = 'image/png';
  let ext = 'png';
  let sizeBytes = 0;

  if (dataUriMatch) {
    const rawSub = dataUriMatch[2].toLowerCase();
    mimeType = rawSub === 'jpg' ? 'image/jpeg' : `image/${rawSub}`;
    ext = rawSub === 'jpeg' ? 'jpg' : rawSub;
    sizeBytes = Buffer.byteLength(dataUriMatch[3], 'base64');
  } else {
    const pathPart = rawUrl.split(/[?#]/)[0].toLowerCase();
    if (pathPart.endsWith('.jpg') || pathPart.endsWith('.jpeg')) {
      mimeType = 'image/jpeg';
      ext = 'jpg';
    } else if (pathPart.endsWith('.webp')) {
      mimeType = 'image/webp';
      ext = 'webp';
    } else if (pathPart.endsWith('.gif')) {
      mimeType = 'image/gif';
      ext = 'gif';
    }
  }

  const baseName =
    existing.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) ||
    'studio-visual';
  const filename = `${baseName}.${ext}`;
  const alt = (altText || existing.title).slice(0, 180);

  let mediaId = 0;
  if (!isDbConfigured) {
    const entry = {
      id: nextMockId(),
      filename,
      url: existing.imageUrl,
      mimeType,
      sizeBytes,
      altText: alt,
      createdAt: new Date(),
    };
    mockStore.mediaItems.unshift(entry);
    mediaId = entry.id;
    existing.status = 'saved';
    existing.updatedAt = new Date();
  } else {
    const [inserted] = await db
      .insert(mediaItems)
      .values({
        filename,
        url: existing.imageUrl,
        mimeType,
        sizeBytes,
        altText: alt,
      })
      .returning({ id: mediaItems.id });
    mediaId = inserted.id;
    await db
      .update(aiImagePrompts)
      .set({ status: 'saved', updatedAt: new Date() })
      .where(eq(aiImagePrompts.id, existing.id));
  }

  await logAiActivity({
    actorEmail,
    action: 'IMAGE_SAVED_MEDIA',
    taskType: 'image_generation',
    summary: `Saved AI-generated image "${existing.title}" to Media Library (#${mediaId}).`,
  });

  return { mediaId, url: existing.imageUrl };
}

export async function applyImageToPostCover(
  id: number,
  postId: number,
  actorEmail = 'admin',
): Promise<{ ok: boolean; postId: number }> {
  const existing = !isDbConfigured
    ? mockStore.aiImagePrompts.find((p) => p.id === id)
    : (await (ensureSeeded(), db.select().from(aiImagePrompts).where(eq(aiImagePrompts.id, id)).limit(1)))[0];
  if (!existing || !existing.imageUrl) {
    throw new Error('Generated image not found.');
  }

  if (!isDbConfigured) {
    const post = mockStore.blogPosts.find((p) => p.id === postId);
    if (!post) throw new Error('Target blog post not found.');
    post.coverImage = existing.imageUrl;
    post.updatedAt = new Date();
    existing.postId = postId;
    existing.status = 'saved';
    existing.updatedAt = new Date();
  } else {
    const [updated] = await db
      .update(blogPosts)
      .set({ coverImage: existing.imageUrl, updatedAt: new Date() })
      .where(eq(blogPosts.id, postId))
      .returning({ id: blogPosts.id });
    if (!updated) throw new Error('Target blog post not found.');
    await db
      .update(aiImagePrompts)
      .set({ postId, status: 'saved', updatedAt: new Date() })
      .where(eq(aiImagePrompts.id, existing.id));
  }

  await logAiActivity({
    actorEmail,
    action: 'IMAGE_SET_COVER',
    taskType: 'image_generation',
    summary: `Set generated image "${existing.title}" as featured cover on post #${postId}.`,
  });

  return { ok: true, postId };
}
