import { desc, eq } from 'drizzle-orm';
import { db, isDbConfigured } from '../../db/index.ts';
import { mockStore, nextMockId } from '../../db/mockStore.ts';
import { aiBlogIdeas, aiCacheEntries, apps, blogPosts } from '../../db/schema.ts';
import { ensureSeeded } from '../../db/seed.ts';
import {
  createBlockId,
  DEFAULT_BLOCK_STYLE,
  DEFAULT_PAGE_STYLE,
  DEFAULT_POST_META,
  serializePostDocument,
  type PostBlock,
} from '../../lib/postBlocks.ts';
import type { AiBlogIdeaItem } from '../../types/ai.ts';
import {
  resolveRequestedBacklinks,
  weaveMissingBacklinksIntoSections,
} from './blogBacklinks.ts';
import { sanitizeAiGeneratedHtml, sha256Hex } from './crypto.ts';
import {
  ensureSeoTagsRange,
  generateAiImageAltBatch,
} from './imageAltAndTagsService.ts';
import { logAiActivity, runAiTask } from './providers.ts';
import { discoverLiveTrends, type TrendTopic } from './trendService.ts';

function slugifyTitle(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]+/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 72);
  return base || `article-${Date.now().toString(36)}`;
}

const CUSTOM_CATEGORIES_CACHE_KEY = 'config:blog_idea_categories';

function normalizeCustomCategories(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const cleaned = item.replace(/\s+/g, ' ').trim().slice(0, 60);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (key === 'all' || seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
    if (out.length >= 50) break;
  }
  return out;
}

export async function getCustomIdeaCategories(): Promise<string[]> {
  if (!isDbConfigured) {
    const entry = mockStore.aiCacheEntries.find((c) => c.cacheKey === CUSTOM_CATEGORIES_CACHE_KEY);
    if (!entry) return [];
    try {
      const parsed = JSON.parse(entry.responseText) as { categories?: unknown };
      return normalizeCustomCategories(parsed.categories);
    } catch {
      return [];
    }
  }
  await ensureSeeded();
  const [entry] = await db
    .select()
    .from(aiCacheEntries)
    .where(eq(aiCacheEntries.cacheKey, CUSTOM_CATEGORIES_CACHE_KEY))
    .limit(1);
  if (!entry) return [];
  try {
    const parsed = JSON.parse(entry.responseText) as { categories?: unknown };
    return normalizeCustomCategories(parsed.categories);
  } catch {
    return [];
  }
}

export async function saveCustomIdeaCategories(
  categories: string[],
  actorEmail = 'admin',
): Promise<string[]> {
  const normalized = normalizeCustomCategories(categories);
  const payload = JSON.stringify({ categories: normalized, updatedAt: new Date().toISOString() });
  const farFuture = new Date('2099-01-01T00:00:00.000Z');
  const hash = sha256Hex(payload);

  if (!isDbConfigured) {
    const existing = mockStore.aiCacheEntries.find((c) => c.cacheKey === CUSTOM_CATEGORIES_CACHE_KEY);
    if (existing) {
      existing.responseText = payload;
      existing.contentHash = hash;
      existing.expiresAt = farFuture;
    } else {
      mockStore.aiCacheEntries.push({
        id: nextMockId(),
        cacheKey: CUSTOM_CATEGORIES_CACHE_KEY,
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
      .where(eq(aiCacheEntries.cacheKey, CUSTOM_CATEGORIES_CACHE_KEY))
      .limit(1);
    if (existing) {
      await db
        .update(aiCacheEntries)
        .set({ responseText: payload, contentHash: hash, expiresAt: farFuture })
        .where(eq(aiCacheEntries.id, existing.id));
    } else {
      await db.insert(aiCacheEntries).values({
        cacheKey: CUSTOM_CATEGORIES_CACHE_KEY,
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
    action: 'blog_idea_categories_updated',
    taskType: 'config',
    status: 'success',
    summary: `Updated custom AI blog idea categories (${normalized.length})`,
    actorEmail,
    metadataJson: { count: normalized.length },
  });

  return normalized;
}

async function getSiteContentContext() {
  if (!isDbConfigured) {
    return {
      apps: mockStore.apps.filter((a) => a.visible),
      posts: mockStore.blogPosts,
      categories: mockStore.siteSettings.savedCategoriesJson.length
        ? mockStore.siteSettings.savedCategoriesJson
        : ['Product Design', 'Engineering', 'Productivity', 'Guides'],
    };
  }
  await ensureSeeded();
  const [appRows, postRows] = await Promise.all([
    db.select().from(apps).where(eq(apps.visible, true)),
    db.select().from(blogPosts).orderBy(desc(blogPosts.updatedAt)),
  ]);
  const categories = Array.from(
    new Set([...postRows.map((p) => p.category), ...appRows.map((a) => a.category), 'Product Design', 'Engineering', 'Productivity']),
  );
  return { apps: appRows, posts: postRows, categories };
}

function buildDeterministicIdeas(params: {
  count: number;
  categoryFilter?: string;
  keywordFilter?: string;
  trends: TrendTopic[];
  apps: Array<{ name: string; slug: string; category: string; shortDescription: string }>;
  existingTitles: Set<string>;
  categories: string[];
}): Array<Omit<AiBlogIdeaItem, 'id' | 'isFavorite' | 'status' | 'draftPostId' | 'createdAt'>> {
  const results: Array<Omit<AiBlogIdeaItem, 'id' | 'isFavorite' | 'status' | 'draftPostId' | 'createdAt'>> = [];
  const usedTitles = new Set(params.existingTitles);

  const pushUnique = (idea: Omit<AiBlogIdeaItem, 'id' | 'isFavorite' | 'status' | 'draftPostId' | 'createdAt'>) => {
    const key = idea.title.toLowerCase().trim();
    if (usedTitles.has(key)) return false;
    if (params.categoryFilter && !idea.suggestedCategory.toLowerCase().includes(params.categoryFilter.toLowerCase())) {
      return false;
    }
    if (
      params.keywordFilter &&
      !`${idea.title} ${idea.focusKeyword} ${idea.secondaryKeywordsJson.join(' ')}`
        .toLowerCase()
        .includes(params.keywordFilter.toLowerCase())
    ) {
      return false;
    }
    usedTitles.add(key);
    results.push(idea);
    return true;
  };

  // 1. Convert live verified trends first
  for (const tr of params.trends) {
    if (results.length >= params.count) break;
    const matchedApp =
      params.apps.find((a) => tr.topic.toLowerCase().includes(a.category.split(' ')[0].toLowerCase())) ||
      params.apps[0];
    const cleanTopic = tr.topic.slice(0, 68).replace(/[?.!]+$/, '');
    const title = `How "${cleanTopic}" Shapes Calm Everyday Mobile Workflows`;
    const focusKw = cleanTopic
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 3)
      .slice(0, 3)
      .join(' ') || 'mobile productivity';

    pushUnique({
      title,
      focusKeyword: focusKw,
      secondaryKeywordsJson: [
        `${focusKw} guide`,
        matchedApp ? `${matchedApp.name.toLowerCase()} workflow` : 'daily mobile apps',
        'offline-first apps',
      ],
      searchIntent: 'informational',
      suggestedCategory: tr.categoryHint || params.categories[0] || 'Guides',
      slug: slugifyTitle(title),
      metaDescription: `Explore how ${cleanTopic} impacts modern mobile design and practical daily routines at Thard Studio.`,
      headingsJson: [
        `Why ${cleanTopic} matters right now`,
        'Where traditional mobile tools create friction',
        `Practical workflow steps ${matchedApp ? `with ${matchedApp.name}` : ''}`.trim(),
        'Key takeaways for product builders',
      ],
      outlineJson: [
        `Context behind trend observed via ${tr.source}`,
        '3 actionable UX lessons for everyday users',
        'Step-by-step daily checklist & privacy considerations',
      ],
      relatedInternalLinksJson: matchedApp
        ? [{ title: matchedApp.name, url: `/apps/${matchedApp.slug}` }, { title: 'All Studio Apps', url: '/apps' }]
        : [{ title: 'All Studio Apps', url: '/apps' }],
      whyPublish: `Connects live search interest (${tr.source}) directly to your product catalog.`,
      trendRelevance: `${tr.trafficNote} (${tr.source})`,
      trendSource: tr.source,
      isVerifiedTrend: tr.isVerifiedTrend,
      opportunityScore: tr.relevanceScore,
    });
  }

  // 2. App-grounded evergreen topics & templates
  const templates = [
    (app: { name: string; slug: string; category: string }) => ({
      title: `The 5-Minute Morning Routine Built Around ${app.name}`,
      focusKeyword: `${app.name.toLowerCase()} morning routine`,
      intent: 'informational',
      cat: app.category || 'Productivity',
      why: `Builds top-of-funnel organic traffic around ${app.name}'s core daily habit use case.`,
    }),
    (app: { name: string; slug: string; category: string }) => ({
      title: `Offline-First Privacy in ${app.category}: Inside ${app.name}`,
      focusKeyword: `offline ${app.category.toLowerCase()} app`,
      intent: 'commercial',
      cat: 'Engineering',
      why: 'Addresses user demand for private, account-free mobile software.',
    }),
    (app: { name: string; slug: string; category: string }) => ({
      title: `How We Designed ${app.name} Without Notification Fatigue`,
      focusKeyword: `calm ${app.category.toLowerCase()} design`,
      intent: 'informational',
      cat: 'Product Design',
      why: 'Showcases design craft and attracts UI/UX and founder audiences.',
    }),
    (app: { name: string; slug: string; category: string }) => ({
      title: `${app.name} Checklist: Best Settings for First-Time Users`,
      focusKeyword: `${app.name.toLowerCase()} tips`,
      intent: 'navigational',
      cat: 'Guides',
      why: 'Captures branded help queries and improves onboarding activation.',
    }),
    (app: { name: string; slug: string; category: string }) => ({
      title: `Minimalist ${app.category} Workflows That Stick for 30+ Days`,
      focusKeyword: `${app.category.toLowerCase()} workflow`,
      intent: 'informational',
      cat: app.category || 'Guides',
      why: 'Fills high-intent evergreen search gaps without needing constant rewrites.',
    }),
  ];

  let idx = 0;
  while (results.length < params.count && idx < templates.length * Math.max(1, params.apps.length) * 2) {
    const app = params.apps[idx % Math.max(1, params.apps.length)] || {
      name: 'Thard Studio',
      slug: '',
      category: params.categories[0] || 'Product Design',
      shortDescription: 'Calm everyday apps',
    };
    const tpl = templates[Math.floor(idx / Math.max(1, params.apps.length)) % templates.length](app);
    idx += 1;

    pushUnique({
      title: tpl.title,
      focusKeyword: tpl.focusKeyword,
      secondaryKeywordsJson: [app.name.toLowerCase(), 'thard studio', `${app.category.toLowerCase()} app`],
      searchIntent: tpl.intent,
      suggestedCategory: tpl.cat,
      slug: slugifyTitle(tpl.title),
      metaDescription: `Practical guide to ${tpl.focusKeyword} — clear workflows, privacy tips, and design highlights from Thard Studio.`,
      headingsJson: [
        'Why simple daily workflows outperform complex setups',
        `Step-by-step setup with ${app.name}`,
        'Common mistakes to avoid',
        'Summary checklist',
      ],
      outlineJson: [
        'Identify the core friction users face daily',
        'Walk through a clean 3-step routine',
        `Link naturally to ${app.name} and related guides`,
      ],
      relatedInternalLinksJson: app.slug
        ? [{ title: app.name, url: `/apps/${app.slug}` }, { title: 'Studio Blog', url: '/blog' }]
        : [{ title: 'All Studio Apps', url: '/apps' }],
      whyPublish: tpl.why,
      trendRelevance: 'Estimated from site catalog & category gaps (not verified external volume)',
      trendSource: 'site_catalog_analysis',
      isVerifiedTrend: false,
      opportunityScore: 76 - (idx % 12),
    });
  }

  // 3. If a custom category filter yielded fewer ideas than requested, synthesize tailored entries
  if (results.length < params.count && params.categoryFilter?.trim()) {
    const customCat = params.categoryFilter.trim();
    const kwBase = params.keywordFilter?.trim() || customCat.toLowerCase();
    const customTemplates = [
      (topic: string) => ({
        title: `Complete Beginner's Guide to ${topic} in Everyday Workflows`,
        focusKeyword: `${topic.toLowerCase()} guide`,
        intent: 'informational',
        why: `Targets foundational organic search demand in your custom "${customCat}" category.`,
      }),
      (topic: string) => ({
        title: `Common ${topic} Mistakes to Avoid (And How to Fix Them)`,
        focusKeyword: `${topic.toLowerCase()} mistakes`,
        intent: 'informational',
        why: `Captures problem-aware readers actively looking for solutions around ${topic}.`,
      }),
      (topic: string) => ({
        title: `Practical ${topic} Checklist: Step-by-Step Setup for Faster Results`,
        focusKeyword: `${topic.toLowerCase()} checklist`,
        intent: 'navigational',
        why: `High bookmark and share potential for your "${customCat}" content pillar.`,
      }),
      (topic: string) => ({
        title: `Best Practices for ${topic}: Proven Tips That Actually Scale`,
        focusKeyword: `${topic.toLowerCase()} best practices`,
        intent: 'commercial',
        why: `Positions your site as a trusted authority on ${topic}.`,
      }),
      (topic: string) => ({
        title: `${topic} vs Traditional Approaches: What Works Best Today?`,
        focusKeyword: `${topic.toLowerCase()} comparison`,
        intent: 'commercial',
        why: `Answers comparison queries that tend to convert well from search.`,
      }),
      (topic: string) => ({
        title: `How to Build a Consistent ${topic} Routine in 15 Minutes a Day`,
        focusKeyword: `${topic.toLowerCase()} routine`,
        intent: 'informational',
        why: `Connects "${customCat}" cleanly to practical daily habits.`,
      }),
    ];

    const poolApps = params.apps.length > 0 ? params.apps : [
      { name: 'Thard Studio', slug: '', category: customCat, shortDescription: '' },
    ];
    let cIdx = 0;
    while (results.length < params.count && cIdx < customTemplates.length * 4) {
      const tpl = customTemplates[cIdx % customTemplates.length](
        cIdx < customTemplates.length ? customCat : `${customCat} Part ${Math.floor(cIdx / customTemplates.length) + 1}`,
      );
      const app = poolApps[cIdx % poolApps.length];
      cIdx += 1;
      pushUnique({
        title: tpl.title,
        focusKeyword: params.keywordFilter?.trim() ? `${kwBase} ${tpl.focusKeyword}`.trim() : tpl.focusKeyword,
        secondaryKeywordsJson: [customCat.toLowerCase(), `${customCat.toLowerCase()} tips`, app.name.toLowerCase()],
        searchIntent: tpl.intent,
        suggestedCategory: customCat,
        slug: slugifyTitle(tpl.title),
        metaDescription: `Actionable ${customCat.toLowerCase()} insights covering ${tpl.focusKeyword}, clear steps, and tips from Thard Studio.`,
        headingsJson: [
          `Why ${customCat} matters right now`,
          'Core principles and setup steps',
          'Common pitfalls to avoid',
          'Quick action checklist',
        ],
        outlineJson: [
          `Introduce the main goal behind ${customCat}`,
          'Walk through practical examples step by step',
          'Summarize key takeaways and internal links',
        ],
        relatedInternalLinksJson: app.slug
          ? [{ title: app.name, url: `/apps/${app.slug}` }, { title: 'Studio Blog', url: '/blog' }]
          : [{ title: 'All Studio Apps', url: '/apps' }],
        whyPublish: tpl.why,
        trendRelevance: `Tailored for custom category "${customCat}" (not verified external volume)`,
        trendSource: 'custom_category',
        isVerifiedTrend: false,
        opportunityScore: 78 - (cIdx % 10),
      });
    }
  }

  return results.slice(0, params.count);
}

export async function listBlogIdeas(filters?: {
  category?: string;
  keyword?: string;
  favoritesOnly?: boolean;
}): Promise<AiBlogIdeaItem[]> {
  const rows: AiBlogIdeaItem[] = !isDbConfigured
    ? [...mockStore.aiBlogIdeas].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      )
    : ((await ensureSeeded(),
      await db.select().from(aiBlogIdeas).orderBy(desc(aiBlogIdeas.createdAt)).limit(120)) as unknown as AiBlogIdeaItem[]);

  return rows.filter((r) => {
    if (filters?.favoritesOnly && !r.isFavorite) return false;
    if (
      filters?.category &&
      filters.category !== 'all' &&
      !r.suggestedCategory.toLowerCase().includes(filters.category.toLowerCase())
    ) {
      return false;
    }
    if (filters?.keyword?.trim()) {
      const q = filters.keyword.toLowerCase().trim();
      const hay = `${r.title} ${r.focusKeyword} ${r.secondaryKeywordsJson.join(' ')} ${r.suggestedCategory}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export async function generateBlogIdeas(params: {
  count?: number;
  category?: string;
  keyword?: string;
  useAi?: boolean;
  actorEmail?: string;
}): Promise<{
  ideas: AiBlogIdeaItem[];
  newlyCreatedCount: number;
  usedAi: boolean;
  tokensUsed: number;
  trendMeta: { verifiedCount: number; fetchedAt: string; errors: string[] };
  aiNote?: string;
}> {
  const count = Math.max(10, Math.min(30, params.count ?? 12));
  const actorEmail = params.actorEmail || 'admin';
  const context = await getSiteContentContext();
  const existingIdeas = await listBlogIdeas();
  const existingTitles = new Set<string>([
    ...context.posts.map((p) => p.title.toLowerCase().trim()),
    ...existingIdeas.map((i) => i.title.toLowerCase().trim()),
  ]);

  const keywords = [
    ...context.apps.map((a) => a.name),
    ...context.categories,
    ...(params.keyword ? [params.keyword] : []),
  ];
  const trendResult = await discoverLiveTrends(keywords);

  const generatedIdeas: Array<
    Omit<AiBlogIdeaItem, 'id' | 'isFavorite' | 'status' | 'draftPostId' | 'createdAt'>
  > = [];
  let usedAi = false;
  let tokensUsed = 0;
  let aiNote: string | undefined;

  if (params.useAi !== false) {
    const prompt = [
      `Generate ${Math.min(count, 15)} unique, SEO-grounded blog ideas for Thard Studio.`,
      `Apps: ${context.apps.map((a) => `${a.name} (/apps/${a.slug}, ${a.category})`).join('; ')}`,
      `Existing post titles to AVOID duplicating: ${context.posts.slice(0, 12).map((p) => p.title).join(' | ')}`,
      params.category ? `Focus category filter: "${params.category}" (set suggestedCategory to "${params.category}" for these ideas)` : '',
      params.keyword ? `Focus keyword filter: ${params.keyword}` : '',
      `Verified live trend topics: ${trendResult.trends.slice(0, 10).map((t) => `"${t.topic}" [${t.source}]`).join('; ') || 'None fetched — mark isVerifiedTrend false and use site catalog gap reasoning.'}`,
      `Return strict JSON {"ideas":[{title,focusKeyword,secondaryKeywords,searchIntent,suggestedCategory,slug,metaDescription,headings,outline,relatedInternalLinks:[{title,url}],whyPublish,trendRelevance,trendSource,isVerifiedTrend,opportunityScore}]}. Never mark fabricated trends as verified.`,
    ]
      .filter(Boolean)
      .join('\n');

    const aiRes = await runAiTask({
      taskType: 'blog_ideas',
      complexity: 'standard',
      systemInstruction:
        'You are a technical content strategist. Output strictly valid JSON. Only set isVerifiedTrend=true if referencing a live trend provided in the prompt; otherwise set isVerifiedTrend=false.',
      prompt,
      expectJson: true,
      contentHash: sha256Hex(
        `ideas|${count}|${params.category || ''}|${params.keyword || ''}|${context.posts.length}|${trendResult.trends[0]?.topic || ''}`,
      ),
      maxOutputTokens: 2200,
    });

    if (aiRes.ok) {
      usedAi = true;
      tokensUsed = aiRes.totalTokens;
      try {
        const cleanJson = aiRes.text.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
        const parsed = JSON.parse(cleanJson) as {
          ideas?: Array<Record<string, unknown>>;
        };
        for (const item of parsed.ideas || []) {
          const title = String(item['title'] || '').trim();
          if (!title || existingTitles.has(title.toLowerCase())) continue;
          existingTitles.add(title.toLowerCase());
          const verifiedMatch = trendResult.trends.some((t) =>
            title.toLowerCase().includes(t.topic.slice(0, 15).toLowerCase()) ||
            String(item['trendRelevance'] || '').toLowerCase().includes(t.source.toLowerCase()),
          );
          generatedIdeas.push({
            title,
            focusKeyword: String(item['focusKeyword'] || 'mobile apps'),
            secondaryKeywordsJson: Array.isArray(item['secondaryKeywords'])
              ? item['secondaryKeywords'].slice(0, 5).map(String)
              : [],
            searchIntent: String(item['searchIntent'] || 'informational'),
            suggestedCategory: String(item['suggestedCategory'] || params.category || 'Guides'),
            slug: slugifyTitle(String(item['slug'] || title)),
            metaDescription: String(item['metaDescription'] || title).slice(0, 160),
            headingsJson: Array.isArray(item['headings'])
              ? item['headings'].slice(0, 6).map(String)
              : [],
            outlineJson: Array.isArray(item['outline'])
              ? item['outline'].slice(0, 6).map(String)
              : [],
            relatedInternalLinksJson: Array.isArray(item['relatedInternalLinks'])
              ? item['relatedInternalLinks'].slice(0, 4).map((l: unknown) => {
                  const obj = l as { title?: string; url?: string };
                  return { title: String(obj.title || 'Studio Apps'), url: String(obj.url || '/apps') };
                })
              : [{ title: 'All Studio Apps', url: '/apps' }],
            whyPublish: String(item['whyPublish'] || 'Addresses an editorial content gap.'),
            trendRelevance: String(
              item['trendRelevance'] || 'Estimated from studio app catalog & keyword alignment',
            ),
            trendSource: verifiedMatch
              ? String(item['trendSource'] || 'live_trend_feed')
              : 'ai_content_gap_analysis',
            isVerifiedTrend: Boolean(item['isVerifiedTrend']) && verifiedMatch,
            opportunityScore: Math.max(40, Math.min(98, Number(item['opportunityScore']) || 78)),
          });
        }
      } catch {
        aiNote = 'AI output could not be parsed; filled ideas from verified trend feeds & content gap analyzer.';
      }
    } else {
      aiNote = aiRes.error;
    }
  }

  // Fill remaining requested count deterministically so user always gets 10-30 actionable ideas
  if (generatedIdeas.length < count) {
    const remaining = count - generatedIdeas.length;
    const det = buildDeterministicIdeas({
      count: remaining,
      categoryFilter: params.category,
      keywordFilter: params.keyword,
      trends: trendResult.trends,
      apps: context.apps,
      existingTitles,
      categories: context.categories,
    });
    generatedIdeas.push(...det);
  }

  const saved: AiBlogIdeaItem[] = [];
  for (const idea of generatedIdeas.slice(0, count)) {
    if (!isDbConfigured) {
      const row: AiBlogIdeaItem = {
        id: nextMockId(),
        ...idea,
        isFavorite: false,
        status: 'idea',
        draftPostId: null,
        createdAt: new Date(),
      };
      mockStore.aiBlogIdeas.unshift(row);
      saved.push(row);
    } else {
      const [row] = await db
        .insert(aiBlogIdeas)
        .values({
          title: idea.title,
          focusKeyword: idea.focusKeyword,
          secondaryKeywordsJson: idea.secondaryKeywordsJson,
          searchIntent: idea.searchIntent,
          suggestedCategory: idea.suggestedCategory,
          slug: idea.slug,
          metaDescription: idea.metaDescription,
          headingsJson: idea.headingsJson,
          outlineJson: idea.outlineJson,
          relatedInternalLinksJson: idea.relatedInternalLinksJson,
          whyPublish: idea.whyPublish,
          trendRelevance: idea.trendRelevance,
          trendSource: idea.trendSource,
          isVerifiedTrend: idea.isVerifiedTrend,
          opportunityScore: idea.opportunityScore,
          isFavorite: false,
          status: 'idea',
        })
        .returning();
      saved.push(row as unknown as AiBlogIdeaItem);
    }
  }

  await logAiActivity({
    actorEmail,
    action: 'BLOG_IDEAS_GENERATED',
    taskType: 'blog_ideas',
    summary: `Generated ${saved.length} blog ideas (${trendResult.verifiedCount} verified external trends scanned).`,
    tokensUsed,
  });

  return {
    ideas: await listBlogIdeas({ category: params.category, keyword: params.keyword }),
    newlyCreatedCount: saved.length,
    usedAi,
    tokensUsed,
    trendMeta: {
      verifiedCount: trendResult.verifiedCount,
      fetchedAt: trendResult.fetchedAt,
      errors: trendResult.errors,
    },
    aiNote,
  };
}

export async function toggleFavoriteBlogIdea(id: number): Promise<AiBlogIdeaItem | null> {
  if (!isDbConfigured) {
    const idx = mockStore.aiBlogIdeas.findIndex((i) => i.id === id);
    if (idx === -1) return null;
    mockStore.aiBlogIdeas[idx].isFavorite = !mockStore.aiBlogIdeas[idx].isFavorite;
    return mockStore.aiBlogIdeas[idx];
  }
  await ensureSeeded();
  const [existing] = await db.select().from(aiBlogIdeas).where(eq(aiBlogIdeas.id, id)).limit(1);
  if (!existing) return null;
  const [updated] = await db
    .update(aiBlogIdeas)
    .set({ isFavorite: !existing.isFavorite })
    .where(eq(aiBlogIdeas.id, id))
    .returning();
  return updated as unknown as AiBlogIdeaItem;
}

export async function deleteOrDismissBlogIdea(id: number): Promise<boolean> {
  if (!isDbConfigured) {
    const before = mockStore.aiBlogIdeas.length;
    mockStore.aiBlogIdeas = mockStore.aiBlogIdeas.filter((i) => i.id !== id);
    return mockStore.aiBlogIdeas.length < before;
  }
  await ensureSeeded();
  const deleted = await db
    .delete(aiBlogIdeas)
    .where(eq(aiBlogIdeas.id, id))
    .returning({ id: aiBlogIdeas.id });
  return deleted.length > 0;
}

export async function regenerateSingleBlogIdea(
  id: number,
  actorEmail = 'admin',
): Promise<AiBlogIdeaItem | null> {
  const all = await listBlogIdeas();
  const existing = all.find((i) => i.id === id);
  if (!existing) return null;

  const context = await getSiteContentContext();
  const trendResult = await discoverLiveTrends([existing.focusKeyword, existing.suggestedCategory]);

  const aiRes = await runAiTask({
    taskType: 'blog_ideas',
    complexity: 'standard',
    systemInstruction:
      'Generate ONE fresh non-duplicate SEO blog idea in strict JSON {title,focusKeyword,secondaryKeywords,searchIntent,suggestedCategory,slug,metaDescription,headings,outline,whyPublish,opportunityScore}.',
    prompt: `Replace this idea with a sharper, fresher angle in category "${existing.suggestedCategory}". Previous title to avoid: "${existing.title}". Apps: ${context.apps.map((a) => a.name).join(', ')}. Trends: ${trendResult.trends.slice(0, 4).map((t) => t.topic).join('; ')}`,
    expectJson: true,
    bypassCache: true,
    maxOutputTokens: 700,
  });

  let patch: {
    title: string;
    focusKeyword?: string;
    secondaryKeywordsJson?: string[];
    slug: string;
    metaDescription?: string;
    headingsJson?: string[];
    outlineJson?: string[];
    whyPublish: string;
    opportunityScore: number;
  } | null = null;
  if (aiRes.ok) {
    try {
      const cleanJson = aiRes.text.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
      const parsed = JSON.parse(cleanJson) as Record<string, unknown>;
      if (parsed['title']) {
        patch = {
          title: String(parsed['title']),
          focusKeyword: String(parsed['focusKeyword'] || existing.focusKeyword),
          secondaryKeywordsJson: Array.isArray(parsed['secondaryKeywords'])
            ? parsed['secondaryKeywords'].slice(0, 5).map(String)
            : existing.secondaryKeywordsJson,
          slug: slugifyTitle(String(parsed['slug'] || parsed['title'])),
          metaDescription: String(parsed['metaDescription'] || existing.metaDescription).slice(0, 160),
          headingsJson: Array.isArray(parsed['headings'])
            ? parsed['headings'].slice(0, 6).map(String)
            : existing.headingsJson,
          outlineJson: Array.isArray(parsed['outline'])
            ? parsed['outline'].slice(0, 6).map(String)
            : existing.outlineJson,
          whyPublish: String(parsed['whyPublish'] || existing.whyPublish),
          opportunityScore: Math.max(45, Math.min(98, Number(parsed['opportunityScore']) || 80)),
        };
      }
    } catch {
      patch = null;
    }
  }

  if (!patch) {
    const newTitle = `Practical Guide: ${existing.focusKeyword} Workflows for Busy Teams`;
    patch = {
      title: newTitle,
      slug: slugifyTitle(newTitle),
      whyPublish: 'Regenerated fresh workflow-oriented angle based on existing keyword cluster.',
      opportunityScore: Math.min(95, existing.opportunityScore + 3),
    };
  }

  if (!isDbConfigured) {
    const idx = mockStore.aiBlogIdeas.findIndex((i) => i.id === id);
    if (idx === -1) return null;
    mockStore.aiBlogIdeas[idx] = { ...mockStore.aiBlogIdeas[idx], ...patch };
    return mockStore.aiBlogIdeas[idx];
  }

  const [updated] = await db
    .update(aiBlogIdeas)
    .set(patch)
    .where(eq(aiBlogIdeas.id, id))
    .returning();

  await logAiActivity({
    actorEmail,
    action: 'BLOG_IDEA_REGENERATED',
    taskType: 'blog_ideas',
    summary: `Regenerated blog idea #${id}: "${updated.title}".`,
    tokensUsed: aiRes.totalTokens,
  });

  return updated as unknown as AiBlogIdeaItem;
}

export async function convertIdeaToBlogDraft(params: {
  ideaId: number;
  generateFullArticle: boolean;
  actorUserId?: number | null;
  actorName?: string;
  actorEmail?: string;
}): Promise<{
  postId: number;
  slug: string;
  title: string;
  status: 'draft';
  usedAi: boolean;
  tokensUsed: number;
  aiNote?: string;
}> {
  const all = await listBlogIdeas();
  const idea = all.find((i) => i.id === params.ideaId);
  if (!idea) {
    throw new Error('Blog idea not found');
  }

  let sections: Array<{ heading: string; body: string }> = idea.headingsJson.map((h, i) => ({
    heading: h,
    body:
      idea.outlineJson[i] ||
      `Draft notes for "${h}". Focus naturally on "${idea.focusKeyword}" with concrete examples and calm user guidance.`,
  }));

  if (sections.length === 0) {
    sections = [
      { heading: 'Why This Matters', body: idea.whyPublish },
      { heading: 'Practical Workflow', body: `Step-by-step insights around ${idea.focusKeyword}.` },
    ];
  }

  let usedAi = false;
  let tokensUsed = 0;
  let aiNote: string | undefined;

  const backlinkTargets = await resolveRequestedBacklinks({
    topic: idea.title,
    category: idea.suggestedCategory,
    keywords: [idea.focusKeyword, ...(idea.secondaryKeywordsJson || [])],
    excludePostId: idea.draftPostId ?? null,
    excludeSlug: idea.slug,
    includeBacklinks: true,
    backlinkCount: 2,
  });

  if (params.generateFullArticle) {
    const internalHints = [
      ...backlinkTargets.map((b) => `${b.title} (${b.url})`),
      ...idea.relatedInternalLinksJson.map((l) => `${l.title} (${l.url})`),
    ];
    const aiRes = await runAiTask({
      taskType: 'full_article',
      complexity: 'advanced',
      systemInstruction:
        'You are a senior product & mobile software writer for Thard Studio. Write a helpful, human, non-fluffy SEO article. Return strictly valid JSON {"sections":[{"heading":"...","body":"..."}]} with 4-6 well-written sections (each 2 concise paragraphs). Never include <script> tags or false claims.',
      prompt: [
        `Title: ${idea.title}`,
        `Focus keyword: ${idea.focusKeyword}`,
        `Secondary keywords: ${idea.secondaryKeywordsJson.join(', ')}`,
        `Meta description: ${idea.metaDescription}`,
        `Planned headings: ${idea.headingsJson.join(' | ')}`,
        `Outline points: ${idea.outlineJson.join(' | ')}`,
        `Internal links to existing related posts & pages to include naturally: ${internalHints.join(', ')}`,
      ].join('\n'),
      expectJson: true,
      maxOutputTokens: 2800,
    });

    if (aiRes.ok) {
      usedAi = true;
      tokensUsed = aiRes.totalTokens;
      try {
        const cleanJson = aiRes.text.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
        const parsed = JSON.parse(cleanJson) as {
          sections?: Array<{ heading?: string; body?: string }>;
        };
        if (Array.isArray(parsed.sections) && parsed.sections.length >= 2) {
          sections = parsed.sections.map((s) => ({
            heading: sanitizeAiGeneratedHtml(String(s.heading || 'Section')),
            body: sanitizeAiGeneratedHtml(String(s.body || '')),
          }));
        }
      } catch {
        aiNote = 'Full AI article JSON could not be parsed cleanly; created structured draft outline instead.';
      }
    } else {
      aiNote = aiRes.error;
    }

    if (backlinkTargets.length > 0) {
      const woven = weaveMissingBacklinksIntoSections({
        sections,
        targets: backlinkTargets,
      });
      sections = woven.sections;
    }
  }

  const blocks: PostBlock[] = sections.map((sec) => ({
    id: createBlockId(),
    type: 'text',
    heading: sec.heading,
    headingSize: 'md',
    body: sec.body,
    fontSize: 'base',
    style: { ...DEFAULT_BLOCK_STYLE },
  }));

  const primaryLink = idea.relatedInternalLinksJson[0];
  if (primaryLink) {
    blocks.push({
      id: createBlockId(),
      type: 'cta',
      title: `Explore ${primaryLink.title}`,
      description: 'Built by Thard Studio for fast, distraction-free daily routines.',
      buttonLabel: `Open ${primaryLink.title}`,
      buttonUrl: primaryLink.url.startsWith('/') ? primaryLink.url : '/apps',
      buttonAlign: 'left',
      style: {
        ...DEFAULT_BLOCK_STYLE,
        paddingX: 24,
        paddingY: 24,
        bgColor: '#f5f3ff',
        borderRadius: 20,
        border: true,
      },
    });
  }

  const draftBodySample = sections.map((sec) => `${sec.heading} ${sec.body}`).join('\n');
  const seoTags = ensureSeoTagsRange({
    title: idea.title,
    category: idea.suggestedCategory,
    focusKeyword: idea.focusKeyword,
    secondaryKeywords: idea.secondaryKeywordsJson,
    bodySample: draftBodySample,
    minTags: 10,
    maxTarget: 14,
    hardCap: 25,
  });
  const coverAltRes = await generateAiImageAltBatch({
    postTitle: idea.title,
    focusKeyword: idea.focusKeyword,
    category: idea.suggestedCategory,
    images: [
      {
        key: 'cover',
        imageUrl: '/src/assets/images/blog_habit_design_1797594592921.jpg',
        contextHeading: idea.title,
        contextBody: idea.metaDescription || idea.whyPublish,
      },
    ],
    useAi: Boolean(params.generateFullArticle),
    actorEmail: params.actorEmail,
  });
  const generatedCoverAlt = coverAltRes.results[0]?.altText || '';

  const serializedContent = serializePostDocument({
    version: 2,
    pageStyle: { ...DEFAULT_PAGE_STYLE },
    meta: {
      ...DEFAULT_POST_META,
      coverAlt: generatedCoverAlt,
      seoTags,
      focusKeyword: idea.focusKeyword || '',
      secondaryKeywords: idea.secondaryKeywordsJson || [],
      labels: [idea.suggestedCategory].filter(Boolean),
    },
    blocks,
  });

  // Ensure unique slug among existing blog_posts
  const existingPosts = !isDbConfigured
    ? mockStore.blogPosts
    : await db.select({ slug: blogPosts.slug }).from(blogPosts);
  const usedSlugs = new Set(existingPosts.map((p) => p.slug));
  let finalSlug = idea.slug || slugifyTitle(idea.title);
  if (usedSlugs.has(finalSlug)) {
    finalSlug = `${finalSlug}-${Date.now().toString(36).slice(-4)}`;
  }

  let createdPostId = 0;

  if (!isDbConfigured) {
    createdPostId = nextMockId();
    mockStore.blogPosts.unshift({
      id: createdPostId,
      pageId: null,
      linkedAppId: null,
      title: idea.title,
      slug: finalSlug,
      category: idea.suggestedCategory || 'Guides',
      excerpt: idea.metaDescription || idea.whyPublish,
      content: serializedContent,
      coverImage: '/src/assets/images/blog_habit_design_1797594592921.jpg',
      authorName: params.actorName || 'Thard Studio Team',
      authorAvatar: null,
      seoTitle: `${idea.title.slice(0, 60)} | Thard Studio`,
      seoDescription: (idea.metaDescription || idea.whyPublish).slice(0, 160),
      status: 'draft', // STRICTLY DRAFT - NEVER AUTO-PUBLISHED
      publishedAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const idx = mockStore.aiBlogIdeas.findIndex((i) => i.id === idea.id);
    if (idx >= 0) {
      mockStore.aiBlogIdeas[idx].status = 'draft_created';
      mockStore.aiBlogIdeas[idx].draftPostId = createdPostId;
    }
  } else {
    const [inserted] = await db
      .insert(blogPosts)
      .values({
        pageId: null,
        linkedAppId: null,
        title: idea.title,
        slug: finalSlug,
        category: idea.suggestedCategory || 'Guides',
        excerpt: idea.metaDescription || idea.whyPublish,
        content: serializedContent,
        coverImage: '/src/assets/images/blog_habit_design_1797594592921.jpg',
        authorName: params.actorName || 'Thard Studio Team',
        authorAvatar: null,
        seoTitle: `${idea.title.slice(0, 60)} | Thard Studio`,
        seoDescription: (idea.metaDescription || idea.whyPublish).slice(0, 160),
        status: 'draft', // STRICTLY DRAFT - NEVER AUTO-PUBLISHED
        publishedAt: new Date(),
      })
      .returning({ id: blogPosts.id });
    createdPostId = inserted.id;
    await db
      .update(aiBlogIdeas)
      .set({ status: 'draft_created', draftPostId: createdPostId })
      .where(eq(aiBlogIdeas.id, idea.id));
  }

  await logAiActivity({
    actorUserId: params.actorUserId ?? null,
    actorEmail: params.actorEmail || 'admin',
    action: params.generateFullArticle ? 'AI_FULL_ARTICLE_DRAFT' : 'IDEA_CONVERTED_TO_DRAFT',
    taskType: 'full_article',
    summary: `Saved strictly as draft post #${createdPostId}: "${idea.title}" (never auto-published).`,
    tokensUsed,
  });

  return {
    postId: createdPostId,
    slug: finalSlug,
    title: idea.title,
    status: 'draft',
    usedAi,
    tokensUsed,
    aiNote,
  };
}
