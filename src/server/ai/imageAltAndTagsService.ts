import { logAiActivity, runAiTask } from './providers.ts';
import { sha256Hex } from './crypto.ts';

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'been', 'being', 'but', 'by', 'can', 'could',
  'did', 'do', 'does', 'doing', 'done', 'each', 'few', 'for', 'from', 'get', 'gets', 'getting',
  'had', 'has', 'have', 'having', 'he', 'her', 'here', 'hers', 'him', 'his', 'how', 'i', 'if',
  'in', 'into', 'is', 'it', 'its', 'just', 'like', 'make', 'makes', 'may', 'me', 'more', 'most',
  'my', 'no', 'nor', 'not', 'now', 'of', 'off', 'on', 'once', 'one', 'only', 'or', 'other',
  'our', 'ours', 'out', 'over', 'own', 'same', 'she', 'should', 'so', 'some', 'such', 'than',
  'that', 'the', 'their', 'theirs', 'them', 'then', 'there', 'these', 'they', 'this', 'those',
  'through', 'to', 'too', 'under', 'until', 'up', 'use', 'used', 'using', 'very', 'was', 'we',
  'were', 'what', 'when', 'where', 'which', 'while', 'who', 'whom', 'why', 'will', 'with',
  'would', 'you', 'your', 'yours', 'article', 'guide', 'post', 'blog', 'section', 'conclusion',
]);

export interface ImageAltInputItem {
  key: string;
  imageUrl?: string;
  filename?: string;
  contextHeading?: string;
  contextBody?: string;
  currentAlt?: string;
}

export interface ImageAltResultItem {
  key: string;
  altText: string;
}

export function isSafeImageReference(url: string | undefined): boolean {
  const clean = (url || '').trim();
  if (!clean) return true;
  if (clean.startsWith('/') && !clean.startsWith('//')) return true;
  if (/^https?:\/\//i.test(clean)) return true;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(clean)) return true;
  return false;
}

export function cleanFilenameClues(urlOrFilename?: string): string {
  const raw = (urlOrFilename || '').trim();
  if (!raw || raw.startsWith('data:image/')) return '';
  let tail = raw.split('?')[0].split('#')[0];
  const lastSlash = tail.lastIndexOf('/');
  if (lastSlash >= 0) tail = tail.slice(lastSlash + 1);
  tail = tail.replace(/\.(png|jpe?g|webp|gif|svg|avif)$/i, '');
  // Strip pure UUIDs or long trailing timestamps (e.g. _1797594592921)
  tail = tail
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, ' ')
    .replace(/[_-]\d{8,}$/g, '')
    .replace(/^(img|image|photo|pic|cover|blog|asset|upload|screenshot)[_-]+/i, '');
  const words = tail
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter((w) => w.length >= 2 && !/^\d+$/.test(w));
  if (words.length === 0) return '';
  return words.slice(0, 6).join(' ');
}

function cleanSingleTag(raw: string): string {
  return raw
    .replace(/^#+/, '')
    .replace(/[#*_`[\]()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 48);
}

function extractCandidatePhrases(text: string): string[] {
  const cleaned = text
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/[#*_`[\]()>/\\|.,!?;:"'~]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return [];

  const tokens = cleaned
    .split(' ')
    .map((t) => t.trim())
    .filter((t) => t.length >= 3 && !/^\d+$/.test(t) && !STOP_WORDS.has(t.toLowerCase()));

  const phrases: string[] = [];
  const freq = new Map<string, number>();

  for (let i = 0; i < tokens.length; i += 1) {
    const w1 = tokens[i].toLowerCase();
    freq.set(w1, (freq.get(w1) || 0) + 1);
    if (i + 1 < tokens.length) {
      const bigram = `${tokens[i]} ${tokens[i + 1]}`;
      if (bigram.length <= 36) {
        phrases.push(bigram);
      }
    }
  }

  const topSingles = Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([word]) => word);

  return [...phrases.slice(0, 16), ...topSingles];
}

/**
 * Normalizes, deduplicates, and guarantees at least `minTags` (default 10, filling cleanly up to 14)
 * relevant SEO tags while preserving caller/AI tags up to `hardCap` (default 25).
 */
export function ensureSeoTagsRange(params: {
  title?: string;
  category?: string;
  focusKeyword?: string;
  secondaryKeywords?: string[];
  existingTags?: string[];
  bodySample?: string;
  minTags?: number;
  maxTarget?: number;
  hardCap?: number;
}): string[] {
  const minTags = Math.max(10, params.minTags ?? 10);
  const maxTarget = Math.max(minTags, Math.min(25, params.maxTarget ?? 14));
  const hardCap = Math.max(maxTarget, Math.min(25, params.hardCap ?? 25));

  const seen = new Set<string>();
  const out: string[] = [];

  const pushTag = (candidate: string | undefined, limit: number) => {
    if (!candidate || out.length >= limit) return;
    const clean = cleanSingleTag(candidate);
    if (clean.length < 2) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(clean);
  };

  // 1. Preserve explicit / AI-generated tags first (up to hardCap = 25)
  for (const tag of params.existingTags || []) {
    pushTag(tag, hardCap);
  }

  // If caller/AI already provided >= minTags, respect them cleanly without inflating
  if (out.length >= minTags) {
    return out;
  }

  // 2. Priority seeds: focus keyword, secondary keywords, category
  const focus = cleanSingleTag(params.focusKeyword || '');
  const category = cleanSingleTag(params.category || '');
  if (focus) pushTag(focus, maxTarget);
  for (const kw of params.secondaryKeywords || []) {
    pushTag(kw, maxTarget);
  }
  if (category) pushTag(category, maxTarget);

  // 3. Domain phrases extracted from article title & content
  const titlePhrases = extractCandidatePhrases(params.title || '');
  for (const phrase of titlePhrases) {
    if (out.length >= maxTarget) break;
    pushTag(phrase, maxTarget);
  }

  const bodyPhrases = extractCandidatePhrases((params.bodySample || '').slice(0, 3500));
  for (const phrase of bodyPhrases) {
    if (out.length >= maxTarget) break;
    pushTag(phrase, maxTarget);
  }

  // 4. Structured long-tail SEO modifiers to guarantee 10-14 high-value tags
  const anchor =
    focus ||
    cleanSingleTag((params.title || '').split(/[:—–|-]/)[0] || '') ||
    category ||
    'digital workflow';
  const modifiers = [
    `${anchor} guide`,
    `${anchor} tips`,
    `${anchor} workflow`,
    `${anchor} best practices`,
    `${anchor} checklist`,
    `how to ${anchor}`,
    `${anchor} tutorial`,
    `${anchor} tools`,
    category ? `${category} guide` : '',
    category ? `${category} tips` : '',
    'mobile app productivity',
    'daily routine optimization',
    'step by step guide',
    'digital minimalism',
    'practical workflow',
    'Thard Studio',
  ];

  for (const mod of modifiers) {
    if (out.length >= maxTarget) break;
    pushTag(mod, maxTarget);
  }

  return out;
}

function buildFallbackAltText(params: {
  postTitle: string;
  focusKeyword?: string;
  category?: string;
  item: ImageAltInputItem;
  index: number;
}): string {
  const title = (params.postTitle || 'Editorial Article').trim().slice(0, 90);
  const kw = (params.focusKeyword || '').trim().slice(0, 50);
  const heading = (params.item.contextHeading || '')
    .replace(/[#*_`[\]()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  const fileClues = cleanFilenameClues(params.item.filename || params.item.imageUrl);
  const bodySnippet = (params.item.contextBody || '')
    .replace(/[#*_`[\]()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);

  const isCover = params.item.key === 'cover' || params.item.key.startsWith('cover');

  let draft = '';
  if (isCover) {
    if (fileClues && kw && !fileClues.toLowerCase().includes(kw.toLowerCase())) {
      draft = `Minimalist editorial illustration depicting ${fileClues} and ${kw} for ${title}`;
    } else if (kw) {
      draft = `Warm minimalist editorial artwork illustrating ${kw} in "${title}"`;
    } else if (fileClues) {
      draft = `Clean editorial featured visual showcasing ${fileClues} for ${title}`;
    } else {
      draft = `Clean minimalist editorial cover illustration representing ${title}`;
    }
  } else if (heading) {
    draft = fileClues
      ? `${heading} visual showing ${fileClues}${kw ? ` (${kw})` : ''}`
      : `Step-by-step ${heading} workflow illustration for ${kw || title}`;
  } else if (fileClues) {
    draft = `${fileClues.charAt(0).toUpperCase()}${fileClues.slice(1)} diagram supporting ${kw || title}`;
  } else if (bodySnippet) {
    draft = `Visual summary illustrating ${bodySnippet.slice(0, 64)} in ${kw || title}`;
  } else {
    draft = `Supporting workflow visual ${params.index + 1} for ${kw || title}`;
  }

  return draft.replace(/\s+/g, ' ').trim().slice(0, 155);
}

export async function generateAiImageAltBatch(params: {
  postTitle: string;
  focusKeyword?: string;
  category?: string;
  images: ImageAltInputItem[];
  useAi?: boolean;
  providerSlug?: string;
  actorEmail?: string;
}): Promise<{
  results: ImageAltResultItem[];
  usedAi: boolean;
  tokensUsed: number;
}> {
  const safeImages = (params.images || []).slice(0, 20).map((item, idx) => ({
    ...item,
    key: (item.key || `img_${idx + 1}`).slice(0, 64),
    imageUrl: isSafeImageReference(item.imageUrl) ? item.imageUrl : '',
  }));

  if (safeImages.length === 0) {
    return { results: [], usedAi: false, tokensUsed: 0 };
  }

  const fallbackMap = new Map<string, string>();
  safeImages.forEach((item, idx) => {
    fallbackMap.set(
      item.key,
      buildFallbackAltText({
        postTitle: params.postTitle,
        focusKeyword: params.focusKeyword,
        category: params.category,
        item,
        index: idx,
      }),
    );
  });

  if (params.useAi === false) {
    return {
      results: safeImages.map((item) => ({
        key: item.key,
        altText: fallbackMap.get(item.key) || params.postTitle.slice(0, 120),
      })),
      usedAi: false,
      tokensUsed: 0,
    };
  }

  const compactContext = safeImages.map((item) => ({
    key: item.key,
    role: item.key === 'cover' ? 'featured_cover_image' : 'article_inline_image',
    filenameClue: cleanFilenameClues(item.filename || item.imageUrl),
    sectionHeading: (item.contextHeading || '').slice(0, 100),
    surroundingText: (item.contextBody || '').replace(/\s+/g, ' ').trim().slice(0, 220),
    existingAlt: (item.currentAlt || '').slice(0, 100),
  }));

  const aiRes = await runAiTask({
    taskType: 'seo_meta',
    complexity: 'light',
    providerSlug: params.providerSlug,
    systemInstruction: [
      'You are an accessibility & technical SEO specialist writing concise HTML image ALT attributes.',
      'Return STRICT JSON only: {"items":[{"key":string,"altText":string}]}.',
      'Rules: Write natural 8–16 word descriptions (max 150 chars each).',
      'Never start with "image of", "picture of", or "photo of".',
      'Weave in the visual subject, filename/section context, and focus keyword naturally without keyword stuffing.',
    ].join(' '),
    prompt: JSON.stringify({
      postTitle: params.postTitle.slice(0, 150),
      focusKeyword: (params.focusKeyword || '').slice(0, 80),
      category: (params.category || '').slice(0, 60),
      images: compactContext,
    }),
    expectJson: true,
    maxOutputTokens: 700,
    contentHash: sha256Hex(`imgalt|${params.postTitle}|${JSON.stringify(compactContext)}`),
  });

  if (!aiRes.ok) {
    return {
      results: safeImages.map((item) => ({
        key: item.key,
        altText: fallbackMap.get(item.key) || params.postTitle.slice(0, 120),
      })),
      usedAi: false,
      tokensUsed: 0,
    };
  }

  let parsedItems: Array<{ key?: string; altText?: string }> = [];
  try {
    const cleanJson = aiRes.text.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const parsed = JSON.parse(cleanJson) as { items?: Array<{ key?: string; altText?: string }> };
    if (Array.isArray(parsed.items)) {
      parsedItems = parsed.items;
    }
  } catch {
    parsedItems = [];
  }

  const aiAltByKey = new Map<string, string>();
  for (const row of parsedItems) {
    const key = String(row?.key || '').trim();
    const altText = String(row?.altText || '')
      .replace(/^(image|picture|photo|graphic)\s+of\s+/i, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 180);
    if (key && altText.length >= 6) {
      aiAltByKey.set(key, altText);
    }
  }

  if (params.actorEmail && aiAltByKey.size > 0) {
    await logAiActivity({
      actorEmail: params.actorEmail,
      action: 'AI_IMAGE_ALT_GENERATED',
      taskType: 'seo_meta',
      summary: `Generated AI alt text for ${aiAltByKey.size} image(s) on "${params.postTitle.slice(0, 80)}".`,
      tokensUsed: aiRes.totalTokens,
    });
  }

  return {
    results: safeImages.map((item) => ({
      key: item.key,
      altText:
        aiAltByKey.get(item.key) ||
        fallbackMap.get(item.key) ||
        params.postTitle.slice(0, 120),
    })),
    usedAi: aiAltByKey.size > 0,
    tokensUsed: aiRes.totalTokens,
  };
}
