import express from 'express';
import { desc } from 'drizzle-orm';
import { z } from 'zod';
import { db, isDbConfigured } from '../../db/index.ts';
import { mockStore } from '../../db/mockStore.ts';
import { aiActivityLogs } from '../../db/schema.ts';
import { ensureSeeded } from '../../db/seed.ts';
import { requireAdmin, requireAuth, type AuthRequest } from '../../middleware/auth.ts';
import { askAdminAssistant } from './assistantService.ts';
import {
  convertIdeaToBlogDraft,
  deleteOrDismissBlogIdea,
  generateBlogIdeas,
  getCustomIdeaCategories,
  listBlogIdeas,
  regenerateSingleBlogIdea,
  saveCustomIdeaCategories,
  toggleFavoriteBlogIdea,
} from './blogIdeasEngine.ts';
import {
  bulkGenerateAndScheduleFromIdeas,
  bulkScheduleExistingPosts,
  generateCompletePostFromIdea,
  getSavedPostRequirements,
  publishOrSaveCompletePost,
  regenerateCoverForIdea,
  savePostRequirements,
} from './ideaPostPublisher.ts';
import {
  applyInternalLinksToPostContent,
  isSafeInternalUrl,
  suggestInternalLinksForPost,
} from './internalLinksService.ts';
import { listRankedBacklinkCandidates } from './blogBacklinks.ts';
import { hasConfiguredMasterKey, redactSecrets } from './crypto.ts';
import {
  getHealthHistory,
  runHealthAndSecurityScan,
  updateSecurityAlertStatus,
} from './healthSecurityMonitor.ts';
import {
  generateAiImageAltBatch,
  isSafeImageReference,
} from './imageAltAndTagsService.ts';
import {
  createCredential,
  createCredentialsBulk,
  deleteCredential,
  getAiSettings,
  getAiUsageStats,
  getEnvFallbackKeyForProvider,
  listAiProviders,
  listMaskedCredentials,
  logAiActivity,
  runAiTask,
  testSingleCredential,
  updateAiSettings,
  updateCredential,
  upsertCustomProvider,
} from './providers.ts';
import {
  generateRecommendations,
  listRecommendations,
  updateRecommendationStatus,
} from './recommendationsEngine.ts';
import { runAutomationJob, type AutomationJobKey } from './scheduler.ts';
import {
  analyzePostOptimizationDiff,
  applyPostOptimization,
  generateArticleWithCheckpoints,
  generateSeoAssist,
  optimizeWritingPrompt,
  runSectionAction,
} from './contentWriter.ts';
import {
  applyImageToPostCover,
  deleteImagePrompt,
  generateBlogImagePrompts,
  generateImagePrompt,
  listImagePrompts,
  saveGeneratedImageToMedia,
  updateImagePromptText,
} from './imageStudio.ts';
import {
  getLatestSeoAudit,
  runFullSeoAudit,
  suggestPageSeoOptimization,
} from './seoAnalyzer.ts';
import {
  cancelTask,
  getTaskWithCheckpoints,
  listTasks,
  pauseTask,
  switchTaskProvider,
} from './taskManager.ts';
import { discoverLiveTrends } from './trendService.ts';

export const aiRouter = express.Router();

// Dedicated sliding-window rate limiter for AI endpoints
const aiRateBuckets = new Map<string, number[]>();
function aiRateLimit(maxPerMinute: number) {
  return (req: AuthRequest, res: express.Response, next: express.NextFunction) => {
    const key = `${req.authUser?.id || req.ip || 'anon'}:${req.path}`;
    const now = Date.now();
    const windowStart = now - 60_000;
    const prev = (aiRateBuckets.get(key) || []).filter((t) => t > windowStart);
    if (prev.length >= maxPerMinute) {
      res.status(429).json({
        error: 'Rate limit reached for AI operations. Please wait a moment to preserve quota.',
      });
      return;
    }
    prev.push(now);
    aiRateBuckets.set(key, prev);
    next();
  };
}

aiRouter.use(requireAuth);

// ============================================================================
// OVERVIEW & EXECUTIVE DASHBOARD
// ============================================================================
aiRouter.get('/overview', async (req: AuthRequest, res) => {
  try {
    if (isDbConfigured) {
      await ensureSeeded();
    }
    const isAdmin = req.authUser?.role === 'admin';
    const [seo, health, recs, ideas, usage, providers, credentials, settings, tasks, recentActivity] = await Promise.all([
      getLatestSeoAudit(),
      isAdmin ? getHealthHistory() : Promise.resolve({ latest: null, reports: [], alerts: [] }),
      listRecommendations(),
      listBlogIdeas(),
      isAdmin
        ? getAiUsageStats()
        : Promise.resolve({
            summary: { totalTokens: 0, totalRequests: 0, cacheHits: 0, estimatedCostUsd: '0.000000' },
            byProvider: [],
            recentLogs: [],
          }),
      listAiProviders(),
      isAdmin ? listMaskedCredentials() : Promise.resolve([]),
      getAiSettings(),
      listTasks({ limit: 30 }),
      isAdmin
        ? !isDbConfigured
          ? Promise.resolve(mockStore.aiActivityLogs.slice(0, 8))
          : db.select().from(aiActivityLogs).orderBy(desc(aiActivityLogs.createdAt)).limit(8)
        : Promise.resolve([]),
    ]);

    const openRecs = recs.filter((r) => r.status === 'open' || r.status === 'pending' || r.status === 'in_progress');
    const openAlerts = isAdmin ? health.alerts.filter((a) => a.status === 'open') : [];
    const activeTasks = tasks.filter(
      (t) => t.status === 'running' || t.status === 'awaiting_approval' || t.status === 'paused' || t.status === 'pending',
    );
    const hasAnyEnvKey = isAdmin && providers.some((p) => Boolean(getEnvFallbackKeyForProvider(p.slug)));

    res.json({
      kpis: {
        seoScore: seo.report?.overallScore ?? null,
        analyzedPages: seo.report?.analyzedCount ?? 0,
        criticalSeoIssues: seo.report?.criticalCount ?? 0,
        healthScore: isAdmin ? (health.latest?.healthScore ?? null) : null,
        securityScore: isAdmin ? (health.latest?.securityScore ?? null) : null,
        openSecurityAlerts: openAlerts.length,
        openRecommendations: openRecs.length,
        totalBlogIdeas: ideas.length,
        verifiedTrendIdeas: ideas.filter((i) => i.isVerifiedTrend).length,
        totalTokensUsed: isAdmin ? usage.summary.totalTokens : 0,
        estimatedCostUsd: isAdmin ? usage.summary.estimatedCostUsd : '0.000000',
        cacheHits: isAdmin ? usage.summary.cacheHits : 0,
        activeCredentialsCount: isAdmin ? credentials.filter((c) => c.enabled).length : 0,
        activeTasksCount: activeTasks.length,
        hasEnvFallbackKey: hasAnyEnvKey,
        hasDedicatedMasterKey: isAdmin ? hasConfiguredMasterKey() : false,
      },
      latestSeoReport: seo.report,
      latestHealthReport: isAdmin ? health.latest : null,
      recentRecommendations: openRecs.slice(0, 6),
      recentIdeas: ideas.slice(0, 6),
      recentAlerts: isAdmin ? health.alerts.slice(0, 6) : [],
      activeTasks: activeTasks.slice(0, 6),
      recentActivity,
      providerAvailability: providers.map((p) => {
        const keyCount = isAdmin
          ? credentials.filter((c) => c.providerId === p.id && c.enabled).length
          : 0;
        const envReady = isAdmin ? Boolean(getEnvFallbackKeyForProvider(p.slug)) : false;
        return {
          slug: p.slug,
          name: p.name,
          enabled: p.enabled,
          ready: p.enabled && (isAdmin ? keyCount > 0 || envReady : true),
          keyCount,
          envReady,
        };
      }),
      pendingSeoPages: [...seo.pages]
        .filter((p) => p.score < 85)
        .sort((a, b) => a.score - b.score)
        .slice(0, 6),
      providersCount: providers.filter((p) => p.enabled).length,
      defaultProviderSlug: settings.defaultProviderSlug,
    });
  } catch (err) {
    res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'Overview error') });
  }
});

// ============================================================================
// CENTRAL AI ADMIN ASSISTANT
// ============================================================================
const assistantAskSchema = z.object({
  question: z.string().min(2).max(1000),
});

aiRouter.post('/assistant/ask', aiRateLimit(20), async (req: AuthRequest, res) => {
  const parsed = assistantAskSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a concise question (2–1000 characters).' });
    return;
  }
  try {
    const reply = await askAdminAssistant({
      question: parsed.data.question,
      actorEmail: req.authUser?.email || 'admin',
      isAdmin: req.authUser?.role === 'admin',
    });
    res.json(reply);
  } catch (err) {
    res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'Assistant error') });
  }
});

// ============================================================================
// ADVANCED AI SEO ENGINE
// ============================================================================
aiRouter.get('/seo', async (_req: AuthRequest, res) => {
  try {
    const data = await getLatestSeoAudit();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'SEO fetch error') });
  }
});

aiRouter.post('/seo/audit', aiRateLimit(10), async (req: AuthRequest, res) => {
  try {
    const result = await runFullSeoAudit(req.authUser?.email || 'admin');
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'SEO audit failed') });
  }
});

const seoSuggestSchema = z.object({
  pageScoreId: z.number().int().positive(),
});

aiRouter.post('/seo/suggest', aiRateLimit(15), async (req: AuthRequest, res) => {
  const parsed = seoSuggestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid pageScoreId is required.' });
    return;
  }
  try {
    const suggestion = await suggestPageSeoOptimization(
      parsed.data.pageScoreId,
      req.authUser?.email || 'admin',
    );
    res.json(suggestion);
  } catch (err) {
    res.status(400).json({ error: redactSecrets(err instanceof Error ? err.message : 'Suggestion failed') });
  }
});

// ============================================================================
// AI RECOMMENDATIONS ENGINE
// ============================================================================
aiRouter.get('/recommendations', async (_req: AuthRequest, res) => {
  try {
    res.json({ recommendations: await listRecommendations() });
  } catch (err) {
    res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'Recommendations error') });
  }
});

const recGenerateSchema = z.object({
  useAi: z.boolean().optional(),
});

aiRouter.post('/recommendations/generate', aiRateLimit(8), async (req: AuthRequest, res) => {
  const parsed = recGenerateSchema.safeParse(req.body || {});
  try {
    const result = await generateRecommendations({
      useAi: parsed.success ? parsed.data.useAi : true,
      actorEmail: req.authUser?.email || 'admin',
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'Failed to generate recommendations') });
  }
});

const recStatusSchema = z.object({
  status: z.enum(['open', 'pending', 'in_progress', 'applied', 'completed', 'dismissed']),
});

aiRouter.patch('/recommendations/:id', async (req: AuthRequest, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isFinite(id) || id < 1) {
    res.status(400).json({ error: 'Invalid recommendation ID' });
    return;
  }
  const parsed = recStatusSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid status' });
    return;
  }
  try {
    const updated = await updateRecommendationStatus(
      id,
      parsed.data.status,
      req.authUser?.email || 'admin',
    );
    if (!updated) {
      res.status(404).json({ error: 'Recommendation not found' });
      return;
    }
    res.json({ recommendation: updated });
  } catch (err) {
    res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'Update failed') });
  }
});

// ============================================================================
// AI BLOG IDEA GENERATOR & DRAFT CREATOR (Strictly Drafts — Never Auto-Published)
// ============================================================================
aiRouter.get('/trends', async (req: AuthRequest, res) => {
  try {
    const force = req.query['refresh'] === '1';
    const data = await discoverLiveTrends([], force);
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'Trend lookup error') });
  }
});

aiRouter.get('/blog-ideas', async (req: AuthRequest, res) => {
  try {
    const category = typeof req.query['category'] === 'string' ? req.query['category'] : undefined;
    const keyword = typeof req.query['keyword'] === 'string' ? req.query['keyword'] : undefined;
    const favoritesOnly = req.query['favorites'] === '1';
    const ideas = await listBlogIdeas({ category, keyword, favoritesOnly });
    res.json({ ideas });
  } catch (err) {
    res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'Failed to load blog ideas') });
  }
});

const customCategoriesSchema = z.object({
  categories: z.array(z.string().trim().min(1).max(60)).max(50),
});

aiRouter.get('/blog-ideas/categories', async (_req: AuthRequest, res) => {
  try {
    const categories = await getCustomIdeaCategories();
    res.json({ categories });
  } catch (err) {
    res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'Failed to load custom categories') });
  }
});

aiRouter.put('/blog-ideas/categories', async (req: AuthRequest, res) => {
  const parsed = customCategoriesSchema.safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide up to 50 valid category names (1–60 characters each).' });
    return;
  }
  try {
    const categories = await saveCustomIdeaCategories(
      parsed.data.categories,
      req.authUser?.email || 'admin',
    );
    res.json({ categories });
  } catch (err) {
    res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'Failed to save custom categories') });
  }
});

const generateIdeasSchema = z.object({
  count: z.number().int().min(10).max(30).default(12),
  category: z.string().max(80).optional(),
  keyword: z.string().max(120).optional(),
  useAi: z.boolean().default(true),
});

aiRouter.post('/blog-ideas/generate', aiRateLimit(8), async (req: AuthRequest, res) => {
  const parsed = generateIdeasSchema.safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Idea count must be between 10 and 30.' });
    return;
  }
  try {
    const result = await generateBlogIdeas({
      count: parsed.data.count,
      category: parsed.data.category,
      keyword: parsed.data.keyword,
      useAi: parsed.data.useAi,
      actorEmail: req.authUser?.email || 'admin',
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'Failed to generate ideas') });
  }
});

aiRouter.patch('/blog-ideas/:id/favorite', async (req: AuthRequest, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isFinite(id) || id < 1) {
    res.status(400).json({ error: 'Invalid idea ID' });
    return;
  }
  try {
    const updated = await toggleFavoriteBlogIdea(id);
    if (!updated) {
      res.status(404).json({ error: 'Idea not found' });
      return;
    }
    res.json({ idea: updated });
  } catch (err) {
    res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'Failed to toggle favorite') });
  }
});

aiRouter.post('/blog-ideas/:id/regenerate', aiRateLimit(12), async (req: AuthRequest, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isFinite(id) || id < 1) {
    res.status(400).json({ error: 'Invalid idea ID' });
    return;
  }
  try {
    const updated = await regenerateSingleBlogIdea(id, req.authUser?.email || 'admin');
    if (!updated) {
      res.status(404).json({ error: 'Idea not found' });
      return;
    }
    res.json({ idea: updated });
  } catch (err) {
    res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'Failed to regenerate idea') });
  }
});

const convertIdeaSchema = z.object({
  generateFullArticle: z.boolean().default(false),
});

aiRouter.post('/blog-ideas/:id/convert-draft', aiRateLimit(10), async (req: AuthRequest, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isFinite(id) || id < 1) {
    res.status(400).json({ error: 'Invalid idea ID' });
    return;
  }
  const parsed = convertIdeaSchema.safeParse(req.body || {});
  try {
    const result = await convertIdeaToBlogDraft({
      ideaId: id,
      generateFullArticle: parsed.success ? parsed.data.generateFullArticle : false,
      actorUserId: req.authUser?.id ?? null,
      actorName: req.authUser?.name || 'Thard Studio Team',
      actorEmail: req.authUser?.email || 'admin',
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: redactSecrets(err instanceof Error ? err.message : 'Draft conversion failed') });
  }
});

aiRouter.delete('/blog-ideas/:id', async (req: AuthRequest, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isFinite(id) || id < 1) {
    res.status(400).json({ error: 'Invalid idea ID' });
    return;
  }
  try {
    const ok = await deleteOrDismissBlogIdea(id);
    if (!ok) {
      res.status(404).json({ error: 'Idea not found' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'Delete failed') });
  }
});

// ============================================================================
// AI BLOG IDEAS: SAVED POST REQUIREMENTS, COMPLETE GENERATION & PUBLISHING
// ============================================================================
const blogPostRequirementsSchema = z.object({
  targetAudience: z.string().max(240).optional(),
  language: z.string().max(60).optional(),
  tone: z.string().max(180).optional(),
  articleLength: z.enum(['short', 'medium', 'long']).optional(),
  seoStrength: z.enum(['regular', 'normal', 'strong']).optional(),
  contentFormat: z
    .enum(['guide', 'listicle', 'tutorial', 'comparison', 'thought_leadership', 'case_study'])
    .optional(),
  primaryKeyword: z.string().max(100).optional(),
  secondaryKeywords: z.array(z.string().max(60)).max(12).optional(),
  seoPreferences: z
    .object({
      includeKeywordInTitle: z.boolean().optional(),
      includeKeywordInIntro: z.boolean().optional(),
      keywordDensityTarget: z.string().max(40).optional(),
      includeSchemaFaq: z.boolean().optional(),
      includeMetaTags: z.boolean().optional(),
    })
    .optional(),
  includeFaqs: z.boolean().optional(),
  faqCount: z.number().int().min(0).max(8).optional(),
  includeCodeBlocks: z.boolean().optional(),
  includePromptBlock: z.boolean().optional(),
  includeBacklinks: z.boolean().optional(),
  backlinkCount: z.number().int().min(1).max(8).optional(),
  backlinkMode: z.enum(['auto', 'manual']).optional(),
  selectedBacklinkPostIds: z.array(z.number().int().positive()).max(8).optional(),
  internalLinkingNotes: z.string().max(600).optional(),
  externalLinkingNotes: z.string().max(600).optional(),
  customInstructions: z.string().max(1500).optional(),
  coverImage: z
    .object({
      enabled: z.boolean().optional(),
      autoGenerate: z.boolean().optional(),
      style: z.string().max(100).optional(),
      aspectRatio: z.enum(['16:9', '4:3', '1:1', '3:4', '9:16']).optional(),
      customPrompt: z.string().max(1200).optional(),
      providerSlug: z.enum(['gemini']).optional(),
    })
    .optional(),
});

aiRouter.get('/backlink-candidates', async (req: AuthRequest, res) => {
  try {
    const topic = typeof req.query['topic'] === 'string' ? req.query['topic'] : '';
    const category = typeof req.query['category'] === 'string' ? req.query['category'] : '';
    const keyword = typeof req.query['keyword'] === 'string' ? req.query['keyword'] : '';
    const excludePostId =
      typeof req.query['excludePostId'] === 'string' && /^\d+$/.test(req.query['excludePostId'])
        ? Number(req.query['excludePostId'])
        : null;
    const candidates = await listRankedBacklinkCandidates({
      topic,
      category,
      keywords: keyword ? [keyword] : [],
      excludePostId,
      limit: 50,
    });
    res.json({ candidates });
  } catch (err) {
    res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'Failed to load backlink candidates') });
  }
});

aiRouter.get('/blog-ideas/requirements', async (_req: AuthRequest, res) => {
  try {
    const requirements = await getSavedPostRequirements();
    res.json({ requirements });
  } catch (err) {
    res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'Failed to load requirements') });
  }
});

aiRouter.put('/blog-ideas/requirements', async (req: AuthRequest, res) => {
  const parsed = blogPostRequirementsSchema.safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid post requirements payload.' });
    return;
  }
  try {
    const requirements = await savePostRequirements(
      parsed.data as unknown as Parameters<typeof savePostRequirements>[0],
      req.authUser?.email || 'admin',
    );
    res.json({ requirements });
  } catch (err) {
    res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'Failed to save requirements') });
  }
});

aiRouter.post('/blog-ideas/:id/generate-complete', aiRateLimit(8), async (req: AuthRequest, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isFinite(id) || id < 1) {
    res.status(400).json({ error: 'Invalid idea ID' });
    return;
  }
  const overrideParsed = req.body?.requirements
    ? blogPostRequirementsSchema.safeParse(req.body.requirements)
    : null;
  if (overrideParsed && !overrideParsed.success) {
    res.status(400).json({ error: 'Invalid post requirements override.' });
    return;
  }
  try {
    const payload = await generateCompletePostFromIdea({
      ideaId: id,
      requirementsOverride: overrideParsed?.success
        ? (overrideParsed.data as unknown as Parameters<typeof generateCompletePostFromIdea>[0]['requirementsOverride'])
        : undefined,
      actorEmail: req.authUser?.email || 'admin',
    });
    res.json({ post: payload });
  } catch (err) {
    res.status(400).json({ error: redactSecrets(err instanceof Error ? err.message : 'Complete post generation failed') });
  }
});

const regenerateCoverSchema = z.object({
  title: z.string().min(2).max(200),
  excerpt: z.string().max(600).optional(),
  prompt: z.string().max(1800).optional(),
  style: z.string().min(2).max(100).default('Editorial photography'),
  aspectRatio: z.enum(['16:9', '4:3', '1:1', '3:4', '9:16']).default('16:9'),
  providerSlug: z.enum(['gemini']).default('gemini'),
  promptRecordId: z.number().int().positive().nullable().optional(),
  filename: z.string().max(100).optional(),
  altText: z.string().max(220).optional(),
  caption: z.string().max(260).optional(),
  imageUrl: z.string().max(6_000_000).optional(),
});

aiRouter.post('/blog-ideas/:id/regenerate-cover', aiRateLimit(8), async (req: AuthRequest, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isFinite(id) || id < 1) {
    res.status(400).json({ error: 'Invalid idea ID' });
    return;
  }
  const parsed = regenerateCoverSchema.safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid cover regeneration request.' });
    return;
  }
  try {
    const coverImage = await regenerateCoverForIdea({
      ideaId: id,
      ...parsed.data,
      actorEmail: req.authUser?.email || 'admin',
    });
    res.json({ coverImage });
  } catch (err) {
    res.status(400).json({ error: redactSecrets(err instanceof Error ? err.message : 'Cover regeneration failed') });
  }
});

const saveOrPublishSchema = z.object({
  mode: z.enum(['draft', 'publish']),
  confirmed: z.boolean().optional(),
  post: z.object({
    existingPostId: z.number().int().positive().nullable().optional(),
    title: z.string().min(2).max(200),
    metaTitle: z.string().max(120).default(''),
    metaDescription: z.string().max(260).default(''),
    slug: z.string().min(1).max(120),
    category: z.string().max(80).default('Guides'),
    tags: z.array(z.string().max(60)).max(25).default([]),
    focusKeyword: z.string().max(100).default(''),
    secondaryKeywords: z.array(z.string().max(60)).max(20).default([]),
    excerpt: z.string().max(400).default(''),
    intro: z.string().max(8000).default(''),
    sections: z
      .array(
        z.object({
          key: z.string().min(1).max(60),
          label: z.string().max(120).default(''),
          kind: z.literal('section').default('section'),
          heading: z.string().max(200),
          body: z.string().max(15000),
        }),
      )
      .max(12)
      .default([]),
    conclusion: z.string().max(8000).default(''),
    faqs: z
      .array(z.object({ question: z.string().max(260), answer: z.string().max(1000) }))
      .max(10)
      .default([]),
    coverImage: z.object({
      prompt: z.string().max(1800).optional(),
      imageUrl: z.string().max(7_000_000),
      filename: z.string().max(120).default('cover.png'),
      altText: z.string().max(240).default(''),
      caption: z.string().max(260).optional(),
    }),
  }),
});

aiRouter.post('/blog-ideas/:id/save-or-publish', aiRateLimit(12), async (req: AuthRequest, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isFinite(id) || id < 1) {
    res.status(400).json({ error: 'Invalid idea ID' });
    return;
  }
  const parsed = saveOrPublishSchema.safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid post save/publish payload.' });
    return;
  }
  if (parsed.data.mode === 'publish' && !parsed.data.confirmed) {
    res.status(400).json({ error: 'Explicit confirmation is required before publishing.' });
    return;
  }
  try {
    const result = await publishOrSaveCompletePost({
      ideaId: id,
      mode: parsed.data.mode,
      confirmed: parsed.data.confirmed,
      post: parsed.data.post,
      actorUserId: req.authUser?.id ?? null,
      actorName: req.authUser?.name || 'Thard Studio Team',
      actorEmail: req.authUser?.email || 'admin',
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: redactSecrets(err instanceof Error ? err.message : 'Failed to save or publish post') });
  }
});

// ============================================================================
// BULK AI POST SCHEDULING & SMART INTERNAL LINK SUGGESTIONS
// ============================================================================
const bulkScheduleIdeasSchema = z.object({
  ideaIds: z.array(z.number().int().positive()).min(1).max(15),
  startAt: z.string().min(4).max(80),
  intervalHours: z.number().int().min(1).max(720).default(24),
  targetStatus: z.enum(['scheduled', 'draft']).default('scheduled'),
  pageId: z.number().int().positive().nullable().optional(),
  linkedAppId: z.number().int().positive().nullable().optional(),
  useAi: z.boolean().default(true),
  autoInternalLinks: z.boolean().default(true),
  requirements: blogPostRequirementsSchema.optional(),
});

aiRouter.post('/blog-ideas/bulk-schedule', aiRateLimit(5), async (req: AuthRequest, res) => {
  const parsed = bulkScheduleIdeasSchema.safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({
      error: 'Select 1 to 15 blog ideas, a valid start date/time, and an interval between 1 and 720 hours.',
    });
    return;
  }
  try {
    const result = await bulkGenerateAndScheduleFromIdeas({
      ideaIds: parsed.data.ideaIds,
      startAt: parsed.data.startAt,
      intervalHours: parsed.data.intervalHours,
      targetStatus: parsed.data.targetStatus,
      pageId: parsed.data.pageId ?? null,
      linkedAppId: parsed.data.linkedAppId ?? null,
      useAi: parsed.data.useAi,
      autoInternalLinks: parsed.data.autoInternalLinks,
      requirementsOverride: parsed.data.requirements as
        | Parameters<typeof bulkGenerateAndScheduleFromIdeas>[0]['requirementsOverride']
        | undefined,
      actorUserId: req.authUser?.id ?? null,
      actorName: req.authUser?.name || 'Thard Studio Team',
      actorEmail: req.authUser?.email || 'admin',
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({
      error: redactSecrets(err instanceof Error ? err.message : 'Bulk schedule failed'),
    });
  }
});

const bulkSchedulePostsSchema = z.object({
  postIds: z.array(z.number().int().positive()).min(1).max(30),
  startAt: z.string().min(4).max(80),
  intervalHours: z.number().int().min(1).max(720).default(24),
  targetStatus: z.enum(['scheduled', 'draft', 'published']).default('scheduled'),
  confirmed: z.boolean().optional(),
  autoInternalLinks: z.boolean().default(false),
});

aiRouter.post('/blog-posts/bulk-schedule', aiRateLimit(10), async (req: AuthRequest, res) => {
  const parsed = bulkSchedulePostsSchema.safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({
      error: 'Select 1 to 30 posts, a valid start date/time, and an interval between 1 and 720 hours.',
    });
    return;
  }
  if (parsed.data.targetStatus === 'published' && !parsed.data.confirmed) {
    res.status(400).json({
      error: 'Explicit confirmation is required before bulk publishing posts live.',
    });
    return;
  }
  try {
    const result = await bulkScheduleExistingPosts({
      postIds: parsed.data.postIds,
      startAt: parsed.data.startAt,
      intervalHours: parsed.data.intervalHours,
      targetStatus: parsed.data.targetStatus,
      confirmed: parsed.data.confirmed,
      autoInternalLinks: parsed.data.autoInternalLinks,
      actorEmail: req.authUser?.email || 'admin',
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({
      error: redactSecrets(err instanceof Error ? err.message : 'Bulk post scheduling failed'),
    });
  }
});

const suggestInternalLinksSchema = z.object({
  postId: z.number().int().positive().nullable().optional(),
  title: z.string().max(220).optional(),
  slug: z.string().max(140).optional(),
  category: z.string().max(80).optional(),
  focusKeyword: z.string().max(120).optional(),
  rawContent: z.string().max(500_000).default(''),
  limit: z.number().int().min(1).max(20).default(10),
  useAi: z.boolean().default(false),
  includeAlreadyLinked: z.boolean().default(false),
});

aiRouter.post('/internal-links/suggest', aiRateLimit(20), async (req: AuthRequest, res) => {
  const parsed = suggestInternalLinksSchema.safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid internal link analysis request.' });
    return;
  }
  try {
    const result = await suggestInternalLinksForPost({
      ...parsed.data,
      actorEmail: req.authUser?.email || 'admin',
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({
      error: redactSecrets(err instanceof Error ? err.message : 'Failed to analyze internal links'),
    });
  }
});

const applyInternalLinksSchema = z.object({
  postId: z.number().int().positive().nullable().optional(),
  rawContent: z.string().max(500_000).optional(),
  saveToPost: z.boolean().default(false),
  links: z
    .array(
      z.object({
        url: z
          .string()
          .min(1)
          .max(240)
          .refine((u) => isSafeInternalUrl(u), {
            message: 'Internal links must use safe site-relative paths starting with "/".',
          }),
        anchorText: z.string().min(2).max(120),
        sentence: z.string().max(320).optional(),
        blockId: z.string().max(80).nullable().optional(),
      }),
    )
    .min(1)
    .max(12),
});

aiRouter.post('/internal-links/apply', aiRateLimit(20), async (req: AuthRequest, res) => {
  const parsed = applyInternalLinksSchema.safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({
      error: 'Provide valid internal link selections with safe relative URLs.',
    });
    return;
  }
  if (!parsed.data.postId && !parsed.data.rawContent?.trim()) {
    res.status(400).json({ error: 'Provide either postId or rawContent to insert links into.' });
    return;
  }
  try {
    const result = await applyInternalLinksToPostContent({
      ...parsed.data,
      actorEmail: req.authUser?.email || 'admin',
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({
      error: redactSecrets(err instanceof Error ? err.message : 'Failed to insert internal links'),
    });
  }
});

// ============================================================================
// WEBSITE HEALTH & SECURITY MONITOR (Admin Only)
// ============================================================================
aiRouter.get('/health', requireAdmin, async (_req: AuthRequest, res) => {
  try {
    res.json(await getHealthHistory());
  } catch (err) {
    res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'Health history error') });
  }
});

aiRouter.post('/health/scan', requireAdmin, aiRateLimit(8), async (req: AuthRequest, res) => {
  try {
    const configuredAppUrl = (process.env['APP_URL'] || '').trim();
    const result = await runHealthAndSecurityScan(req.authUser?.email || 'admin', {
      requestPort: req.socket.localPort || undefined,
      requestHost: req.get('host') || undefined,
      requestOrigin: configuredAppUrl || undefined,
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'Health scan failed') });
  }
});

const securityAlertPatchSchema = z.object({
  status: z.enum(['open', 'acknowledged', 'resolved']),
});

aiRouter.patch('/security/alerts/:id', requireAdmin, async (req: AuthRequest, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isFinite(id) || id < 1) {
    res.status(400).json({ error: 'Invalid alert ID' });
    return;
  }
  const parsed = securityAlertPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid alert status' });
    return;
  }
  try {
    const updated = await updateSecurityAlertStatus(
      id,
      parsed.data.status,
      req.authUser?.email || 'admin',
    );
    if (!updated) {
      res.status(404).json({ error: 'Security alert not found' });
      return;
    }
    res.json({ alert: updated });
  } catch (err) {
    res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'Failed to update alert') });
  }
});

// ============================================================================
// MULTI-PROVIDER AI MANAGEMENT & ENCRYPTED CREDENTIALS (Admin Only)
// ============================================================================
aiRouter.get('/providers', requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const [providers, credentials, settings] = await Promise.all([
      listAiProviders(),
      listMaskedCredentials(),
      getAiSettings(),
    ]);
    res.json({
      providers,
      credentials,
      settings,
      envKeysConfigured: {
        gemini: Boolean(getEnvFallbackKeyForProvider('gemini')),
        groq: Boolean(getEnvFallbackKeyForProvider('groq')),
        cerebras: Boolean(getEnvFallbackKeyForProvider('cerebras')),
        sambanova: Boolean(getEnvFallbackKeyForProvider('sambanova')),
        mistral: Boolean(getEnvFallbackKeyForProvider('mistral')),
        openrouter: Boolean(getEnvFallbackKeyForProvider('openrouter')),
        huggingface: Boolean(getEnvFallbackKeyForProvider('huggingface')),
        cohere: Boolean(getEnvFallbackKeyForProvider('cohere')),
        masterEncryptionKey: hasConfiguredMasterKey(),
      },
    });
  } catch (err) {
    res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'Failed to load providers') });
  }
});

const providerUpsertSchema = z.object({
  id: z.number().int().positive().optional(),
  slug: z.string().min(2).max(40).regex(/^[a-z0-9-]+$/i),
  name: z.string().min(2).max(80),
  providerType: z.enum(['gemini', 'openai_compatible']),
  baseUrl: z.string().max(240),
  enabled: z.boolean(),
  isDefault: z.boolean(),
  priority: z.number().int().min(1).max(100),
  defaultLightModel: z.string().min(1).max(120),
  defaultStandardModel: z.string().min(1).max(120),
  defaultAdvancedModel: z.string().min(1).max(120),
  rateLimitRpm: z.number().int().min(1).max(10000),
});

aiRouter.post('/providers', requireAdmin, async (req: AuthRequest, res) => {
  const parsed = providerUpsertSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid provider configuration. Use lowercase slug and valid HTTPS URL.' });
    return;
  }
  try {
    const provider = await upsertCustomProvider(parsed.data);
    if (parsed.data.isDefault) {
      await updateAiSettings({ defaultProviderSlug: provider.slug });
    }
    await logAiActivity({
      actorUserId: req.authUser?.id,
      actorEmail: req.authUser?.email || 'admin',
      action: parsed.data.id ? 'PROVIDER_UPDATED' : 'PROVIDER_ADDED',
      taskType: 'provider_config',
      summary: `Configured AI provider "${provider.name}" (${provider.slug}).`,
    });
    res.json({ provider });
  } catch (err) {
    res.status(400).json({ error: redactSecrets(err instanceof Error ? err.message : 'Provider save failed') });
  }
});

const credentialCreateSchema = z.object({
  providerId: z.number().int().positive(),
  label: z.string().min(2).max(80),
  apiKey: z.string().min(8).max(300),
  priority: z.number().int().min(1).max(100).default(1),
  dailyTokenLimit: z.number().int().min(0).max(50_000_000).default(250_000),
  enabled: z.boolean().default(true),
});

aiRouter.post('/credentials', requireAdmin, async (req: AuthRequest, res) => {
  const parsed = credentialCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a label and valid API key (minimum 8 characters).' });
    return;
  }
  try {
    const credential = await createCredential(parsed.data);
    await logAiActivity({
      actorUserId: req.authUser?.id,
      actorEmail: req.authUser?.email || 'admin',
      action: 'CREDENTIAL_ADDED',
      taskType: 'provider_config',
      summary: `Encrypted and stored API key "${credential.label}" ending in ${credential.keyLast4}.`,
    });
    res.status(201).json({ credential });
  } catch (err) {
    res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'Failed to store credential') });
  }
});

const credentialBulkSchema = z.object({
  providerId: z.number().int().positive(),
  entries: z
    .array(
      z.object({
        label: z.string().max(80).optional(),
        apiKey: z.string().min(8).max(300),
        dailyTokenLimit: z.number().int().min(0).max(50_000_000).optional(),
      }),
    )
    .min(1)
    .max(25),
  startingPriority: z.number().int().min(1).max(100).optional(),
  dailyTokenLimit: z.number().int().min(0).max(50_000_000).default(250_000),
  enabled: z.boolean().default(true),
});

aiRouter.post('/credentials/bulk', requireAdmin, async (req: AuthRequest, res) => {
  const parsed = credentialBulkSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Provide 1 to 25 valid API keys (each minimum 8 characters).',
    });
    return;
  }
  try {
    const result = await createCredentialsBulk(parsed.data);
    await logAiActivity({
      actorUserId: req.authUser?.id,
      actorEmail: req.authUser?.email || 'admin',
      action: 'CREDENTIALS_BULK_ADDED',
      taskType: 'provider_config',
      summary: `Encrypted and stored ${result.created.length} API keys (${result.skippedCount} skipped).`,
    });
    res.status(201).json(result);
  } catch (err) {
    res.status(500).json({
      error: redactSecrets(err instanceof Error ? err.message : 'Failed to store multiple keys'),
    });
  }
});

aiRouter.post('/credentials/:id/test', requireAdmin, aiRateLimit(15), async (req: AuthRequest, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isFinite(id) || id < 1) {
    res.status(400).json({ error: 'Invalid credential ID' });
    return;
  }
  try {
    const result = await testSingleCredential(id);
    await logAiActivity({
      actorUserId: req.authUser?.id,
      actorEmail: req.authUser?.email || 'admin',
      action: 'CREDENTIAL_TESTED',
      taskType: 'provider_config',
      summary: `Tested key "${result.label}" (${result.maskedKey}) -> ${result.ok ? `OK in ${result.latencyMs}ms` : 'FAILED'}`,
      status: result.ok ? 'success' : 'warning',
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({
      error: redactSecrets(err instanceof Error ? err.message : 'Key test failed'),
    });
  }
});

const credentialPatchSchema = z.object({
  label: z.string().min(2).max(80).optional(),
  apiKey: z.string().min(8).max(300).optional(),
  enabled: z.boolean().optional(),
  priority: z.number().int().min(1).max(100).optional(),
  dailyTokenLimit: z.number().int().min(0).max(50_000_000).optional(),
  resetCooldown: z.boolean().optional(),
});

aiRouter.patch('/credentials/:id', requireAdmin, async (req: AuthRequest, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isFinite(id) || id < 1) {
    res.status(400).json({ error: 'Invalid credential ID' });
    return;
  }
  const parsed = credentialPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid credential update payload' });
    return;
  }
  try {
    const updated = await updateCredential(id, parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Credential not found' });
      return;
    }
    await logAiActivity({
      actorUserId: req.authUser?.id,
      actorEmail: req.authUser?.email || 'admin',
      action: 'CREDENTIAL_UPDATED',
      taskType: 'provider_config',
      summary: `Updated API credential "${updated.label}" (enabled=${updated.enabled}).`,
    });
    res.json({ credential: updated });
  } catch (err) {
    res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'Update failed') });
  }
});

aiRouter.delete('/credentials/:id', requireAdmin, async (req: AuthRequest, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isFinite(id) || id < 1) {
    res.status(400).json({ error: 'Invalid credential ID' });
    return;
  }
  try {
    const ok = await deleteCredential(id);
    if (!ok) {
      res.status(404).json({ error: 'Credential not found' });
      return;
    }
    await logAiActivity({
      actorUserId: req.authUser?.id,
      actorEmail: req.authUser?.email || 'admin',
      action: 'CREDENTIAL_DELETED',
      taskType: 'provider_config',
      summary: `Removed AI API credential #${id}.`,
    });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'Delete failed') });
  }
});

const testProviderSchema = z.object({
  providerSlug: z.string().min(2).max(40),
  model: z.string().max(120).optional(),
});

aiRouter.post('/providers/test', requireAdmin, aiRateLimit(10), async (req: AuthRequest, res) => {
  const parsed = testProviderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid providerSlug required' });
    return;
  }
  try {
    const result = await runAiTask({
      taskType: 'seo_title',
      complexity: 'light',
      providerSlug: parsed.data.providerSlug,
      modelOverride: parsed.data.model,
      systemInstruction: 'Reply with strictly one word: OK.',
      prompt: 'Health test ping.',
      bypassCache: true,
      maxOutputTokens: 16,
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'Provider test failed') });
  }
});

// ============================================================================
// TOKEN USAGE, ACTIVITY LOGS & AI SETTINGS + AUTOMATION JOBS (Admin Only)
// ============================================================================
aiRouter.get('/usage', requireAdmin, async (_req: AuthRequest, res) => {
  try {
    res.json(await getAiUsageStats());
  } catch (err) {
    res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'Usage stats error') });
  }
});

aiRouter.get('/activity-logs', requireAdmin, async (_req: AuthRequest, res) => {
  try {
    if (!isDbConfigured) {
      res.json({ logs: mockStore.aiActivityLogs.slice(0, 120) });
      return;
    }
    await ensureSeeded();
    const logs = await db
      .select()
      .from(aiActivityLogs)
      .orderBy(desc(aiActivityLogs.createdAt))
      .limit(120);
    res.json({ logs });
  } catch (err) {
    res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'Failed to load activity logs') });
  }
});

aiRouter.get('/settings', requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const [settings, providers] = await Promise.all([getAiSettings(), listAiProviders()]);
    res.json({ settings, providers });
  } catch (err) {
    res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'Failed to load AI settings') });
  }
});

const settingsPatchSchema = z.object({
  defaultProviderSlug: z.string().min(2).max(40).optional(),
  fallbackOrderJson: z.array(z.string().max(40)).max(15).optional(),
  taskModelsJson: z
    .record(
      z.string(),
      z.object({
        complexity: z.enum(['light', 'standard', 'advanced']),
        providerSlug: z.string().min(1).max(40),
        model: z.string().min(1).max(120),
      }),
    )
    .optional(),
  dailyTokenBudget: z.number().int().min(0).max(100_000_000).optional(),
  monthlyCostBudgetUsd: z.string().max(20).optional(),
  maxResponseTokens: z.number().int().min(64).max(4000).optional(),
  cacheTtlMinutes: z.number().int().min(0).max(10080).optional(),
  dedupeWindowSeconds: z.number().int().min(0).max(3600).optional(),
  enableAiForSimpleTasks: z.boolean().optional(),
  automationConfigJson: z
    .record(
      z.string(),
      z.object({
        enabled: z.boolean(),
        intervalHours: z.number().int().min(1).max(8760),
        lastRunAt: z.string().nullable(),
        lastStatus: z.string().nullable(),
      }),
    )
    .optional(),
});

aiRouter.put('/settings', requireAdmin, async (req: AuthRequest, res) => {
  const parsed = settingsPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid AI settings configuration payload.' });
    return;
  }
  try {
    const updated = await updateAiSettings(parsed.data as Parameters<typeof updateAiSettings>[0]);
    await logAiActivity({
      actorUserId: req.authUser?.id,
      actorEmail: req.authUser?.email || 'admin',
      action: 'AI_SETTINGS_UPDATED',
      taskType: 'settings',
      summary: `Updated AI routing, budget (${updated.dailyTokenBudget} daily tokens), and automation config.`,
    });
    res.json({ settings: updated });
  } catch (err) {
    res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'Failed to save AI settings') });
  }
});

const runJobSchema = z.object({
  jobKey: z.enum([
    'dailyHealthCheck',
    'weeklySeoAudit',
    'trendDiscovery',
    'weeklyBlogIdeas',
    'monthlyContentGap',
    'outdatedPostDetection',
    'brokenLinkMonitor',
    'securityCheck',
  ]),
});

aiRouter.post('/automation/run', requireAdmin, aiRateLimit(8), async (req: AuthRequest, res) => {
  const parsed = runJobSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid automation job key.' });
    return;
  }
  try {
    const result = await runAutomationJob(
      parsed.data.jobKey as AutomationJobKey,
      'manual',
      req.authUser?.email || 'admin',
    );
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'Job execution failed') });
  }
});

// ============================================================================
// V5: AI BLOG WRITER (Prompt Optimization -> Approval -> Checkpointed Drafts)
// ============================================================================
const writerSectionPlanSchema = z.object({
  key: z.string().min(1).max(60),
  label: z.string().min(1).max(80),
  kind: z.enum(['intro', 'section', 'conclusion', 'faq', 'custom']),
  heading: z.string().max(160),
  enabled: z.boolean(),
});

const optimizePromptSchema = z.object({
  topic: z.string().min(3).max(200),
  prompt: z.string().max(4000).default(''),
  targetAudience: z.string().max(200).optional(),
  tone: z.string().max(120).optional(),
  category: z.string().max(80).optional(),
  focusKeyword: z.string().max(100).optional(),
  secondaryKeywords: z.array(z.string().max(60)).max(12).optional(),
  articleLength: z.enum(['short', 'medium', 'long']).optional(),
  providerSlug: z.string().max(40).optional(),
  model: z.string().max(120).optional(),
  sections: z.array(writerSectionPlanSchema).max(16).optional(),
});

aiRouter.post('/writer/optimize-prompt', aiRateLimit(12), async (req: AuthRequest, res) => {
  const parsed = optimizePromptSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a topic (at least 3 characters) to prepare your prompt.' });
    return;
  }
  try {
    const result = await optimizeWritingPrompt({
      ...parsed.data,
      actorEmail: req.authUser?.email || 'admin',
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'Prompt optimization failed') });
  }
});

const generateArticleSchema = z.object({
  taskId: z.number().int().positive(),
  approved: z.boolean(),
  optimizedPrompt: z.string().max(6000).optional(),
  sections: z.array(writerSectionPlanSchema).max(16).optional(),
  providerSlug: z.string().max(40).optional(),
  model: z.string().max(120).optional(),
  adSettings: z
    .object({
      showAds: z.boolean().optional(),
      showAutoAds: z.boolean().optional(),
      adSlotCount: z.number().int().min(0).max(3).optional(),
      adUnitKey: z.string().max(64).optional(),
    })
    .optional(),
  backlinkSettings: z
    .object({
      includeBacklinks: z.boolean().optional(),
      backlinkCount: z.number().int().min(1).max(8).optional(),
      backlinkMode: z.enum(['auto', 'manual']).optional(),
      selectedPostIds: z.array(z.number().int().positive()).max(8).optional(),
    })
    .optional(),
});

aiRouter.post('/writer/generate-article', aiRateLimit(8), async (req: AuthRequest, res) => {
  const parsed = generateArticleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid article generation request.' });
    return;
  }
  if (!parsed.data.approved) {
    res.status(400).json({
      error: 'Explicit approval is required before generating the full article.',
    });
    return;
  }
  try {
    const result = await generateArticleWithCheckpoints({
      ...parsed.data,
      actorUserId: req.authUser?.id ?? null,
      actorName: req.authUser?.name || 'Thard Studio Team',
      actorEmail: req.authUser?.email || 'admin',
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: redactSecrets(err instanceof Error ? err.message : 'Article generation failed') });
  }
});

const sectionActionSchema = z.object({
  action: z.enum(['regenerate', 'improve', 'expand', 'shorten', 'rewrite']),
  topic: z.string().min(1).max(200),
  instruction: z.string().max(500).optional(),
  providerSlug: z.string().max(40).optional(),
  section: z.object({
    key: z.string().min(1).max(60),
    label: z.string().min(1).max(80),
    kind: z.enum(['intro', 'section', 'conclusion', 'faq', 'custom']),
    heading: z.string().max(200),
    body: z.string().max(12000),
    hidden: z.boolean().default(false),
    faqs: z
      .array(z.object({ question: z.string().max(240), answer: z.string().max(800) }))
      .max(10)
      .optional(),
  }),
});

aiRouter.post('/writer/section-action', aiRateLimit(20), async (req: AuthRequest, res) => {
  const parsed = sectionActionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid section action payload.' });
    return;
  }
  try {
    const result = await runSectionAction({
      ...parsed.data,
      actorEmail: req.authUser?.email || 'admin',
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'Section action failed') });
  }
});

const seoAssistSchema = z.object({
  title: z.string().min(1).max(200),
  excerpt: z.string().max(500).optional(),
  contentText: z.string().max(15000).optional(),
  focusKeyword: z.string().max(100).optional(),
  secondaryKeywords: z.array(z.string().max(60)).max(20).optional(),
  useAi: z.boolean().optional(),
  providerSlug: z.string().max(40).optional(),
});

aiRouter.post('/writer/seo-assist', aiRateLimit(15), async (req: AuthRequest, res) => {
  const parsed = seoAssistSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a post title for SEO assistance.' });
    return;
  }
  try {
    const seo = await generateSeoAssist({
      ...parsed.data,
      actorEmail: req.authUser?.email || 'admin',
    });
    res.json({ seo });
  } catch (err) {
    res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'SEO assist failed') });
  }
});

const generateImageAltSchema = z.object({
  postTitle: z.string().min(1).max(200),
  focusKeyword: z.string().max(100).optional(),
  category: z.string().max(80).optional(),
  useAi: z.boolean().default(true),
  providerSlug: z.string().max(40).optional(),
  images: z
    .array(
      z.object({
        key: z.string().min(1).max(64),
        imageUrl: z.string().max(6_500_000).optional(),
        filename: z.string().max(180).optional(),
        contextHeading: z.string().max(180).optional(),
        contextBody: z.string().max(600).optional(),
        currentAlt: z.string().max(220).optional(),
      }),
    )
    .min(1)
    .max(20),
});

aiRouter.post('/image-alt/generate', aiRateLimit(20), async (req: AuthRequest, res) => {
  const parsed = generateImageAltSchema.safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a valid title and 1 to 20 images for alt text generation.' });
    return;
  }
  const unsafeItem = parsed.data.images.find((img) => img.imageUrl && !isSafeImageReference(img.imageUrl));
  if (unsafeItem) {
    res.status(400).json({ error: 'Image reference uses an unsupported URL scheme.' });
    return;
  }
  try {
    const out = await generateAiImageAltBatch({
      postTitle: parsed.data.postTitle,
      focusKeyword: parsed.data.focusKeyword,
      category: parsed.data.category,
      images: parsed.data.images,
      useAi: parsed.data.useAi,
      providerSlug: parsed.data.providerSlug,
      actorEmail: req.authUser?.email || 'admin',
    });
    res.json({ ok: true, ...out });
  } catch (err) {
    res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'Image alt generation failed') });
  }
});

// ============================================================================
// V5: EXISTING BLOG OPTIMIZATION DIFF & APPROVAL WORKFLOW
// ============================================================================
const optimizePostSchema = z.object({
  postId: z.number().int().positive(),
  useAi: z.boolean().default(true),
});

aiRouter.post('/seo/optimize-post', aiRateLimit(12), async (req: AuthRequest, res) => {
  const parsed = optimizePostSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid postId is required.' });
    return;
  }
  try {
    const diff = await analyzePostOptimizationDiff(
      parsed.data.postId,
      parsed.data.useAi,
      req.authUser?.email || 'admin',
    );
    res.json(diff);
  } catch (err) {
    res.status(400).json({ error: redactSecrets(err instanceof Error ? err.message : 'Optimization analysis failed') });
  }
});

const applyOptSchema = z.object({
  postId: z.number().int().positive(),
  approved: z.boolean(),
  applyFields: z.object({
    seoTitle: z.boolean().optional(),
    metaTitle: z.boolean().optional(),
    seoDescription: z.boolean().optional(),
    focusKeyword: z.boolean().optional(),
    coverAlt: z.boolean().optional(),
    tags: z.boolean().optional(),
    faqs: z.boolean().optional(),
  }),
  suggested: z.object({
    seoTitle: z.string().max(120).optional(),
    metaTitle: z.string().max(120).optional(),
    metaDescription: z.string().max(260).optional(),
    focusKeyword: z.string().max(100).optional(),
    coverAlt: z.string().max(220).optional(),
    tags: z.array(z.string().max(48)).max(25).optional(),
    faqs: z
      .array(z.object({ question: z.string().max(240), answer: z.string().max(800) }))
      .max(10)
      .optional(),
  }),
});

aiRouter.post('/seo/apply-optimization', async (req: AuthRequest, res) => {
  const parsed = applyOptSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid optimization approval payload.' });
    return;
  }
  if (!parsed.data.approved) {
    res.status(400).json({ error: 'Approval required before updating an existing post.' });
    return;
  }
  try {
    const result = await applyPostOptimization({
      ...parsed.data,
      actorEmail: req.authUser?.email || 'admin',
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: redactSecrets(err instanceof Error ? err.message : 'Apply failed') });
  }
});

// ============================================================================
// V5: SEPARATE AI IMAGE PROMPT STUDIO
// ============================================================================
aiRouter.get('/image-studio', async (_req: AuthRequest, res) => {
  try {
    const items = await listImagePrompts();
    const usage = await getAiUsageStats();
    const imageLogs = usage.recentLogs.filter((l) => l.taskType === 'image_generation');
    const imageCostUsd = imageLogs.reduce(
      (sum, l) => sum + (Number(l.estimatedCostUsd || 0) || 0),
      0,
    );
    res.json({
      items,
      stats: {
        totalPrompts: items.length,
        generatedCount: items.filter((i) => Boolean(i.imageUrl)).length,
        estimatedCostUsd: imageCostUsd.toFixed(4),
      },
    });
  } catch (err) {
    res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'Image studio fetch error') });
  }
});

const imagePromptCreateSchema = z.object({
  title: z.string().min(2).max(160),
  purpose: z
    .enum([
      'featured_image',
      'blog_thumbnail',
      'blog_cover',
      'section_illustration',
      'social_media',
      'custom',
    ])
    .default('featured_image'),
  visualStyle: z.string().min(2).max(100).default('Editorial photography'),
  aspectRatio: z.enum(['1:1', '3:4', '4:3', '9:16', '16:9']).default('16:9'),
  sourceContext: z.string().max(1000).default(''),
  postId: z.number().int().positive().nullable().optional(),
  providerSlug: z.string().max(40).optional(),
  targetTool: z.enum(['both', 'chatgpt', 'gemini']).default('both'),
  placement: z.string().max(120).optional(),
  altText: z.string().max(180).optional(),
});

aiRouter.post('/image-studio/prompt', aiRateLimit(15), async (req: AuthRequest, res) => {
  const parsed = imagePromptCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a title and valid style/aspect ratio.' });
    return;
  }
  try {
    const result = await generateImagePrompt({
      ...parsed.data,
      actorEmail: req.authUser?.email || 'admin',
    });
    res.status(201).json(result);
  } catch (err) {
    res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'Image prompt error') });
  }
});

const blogPromptsCreateSchema = z.object({
  postId: z.number().int().positive(),
  count: z.union([z.literal('auto'), z.number().int().min(1).max(6)]).default('auto'),
  visualStyle: z.string().min(2).max(100).default('Editorial photography'),
  aspectRatio: z.enum(['1:1', '3:4', '4:3', '9:16', '16:9']).default('16:9'),
  targetTool: z.enum(['both', 'chatgpt', 'gemini']).default('both'),
  notes: z.string().max(400).default(''),
});

aiRouter.post('/image-studio/blog-prompts', aiRateLimit(10), async (req: AuthRequest, res) => {
  const parsed = blogPromptsCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Select a valid blog post and prompt options.' });
    return;
  }
  try {
    const result = await generateBlogImagePrompts({
      ...parsed.data,
      actorEmail: req.authUser?.email || 'admin',
    });
    res.status(201).json(result);
  } catch (err) {
    res.status(400).json({ error: redactSecrets(err instanceof Error ? err.message : 'Failed to analyze blog post') });
  }
});

aiRouter.patch('/image-studio/:id', async (req: AuthRequest, res) => {
  const id = Number.parseInt(req.params.id, 10);
  const editedPrompt = typeof req.body?.editedPrompt === 'string' ? req.body.editedPrompt : '';
  if (!Number.isFinite(id) || id < 1 || editedPrompt.trim().length < 5) {
    res.status(400).json({ error: 'Valid prompt ID and prompt text are required.' });
    return;
  }
  try {
    const updated = await updateImagePromptText(id, editedPrompt);
    if (!updated) {
      res.status(404).json({ error: 'Image prompt not found.' });
      return;
    }
    res.json({ item: updated });
  } catch (err) {
    res.status(400).json({ error: redactSecrets(err instanceof Error ? err.message : 'Update failed') });
  }
});

aiRouter.delete('/image-studio/:id', async (req: AuthRequest, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isFinite(id) || id < 1) {
    res.status(400).json({ error: 'Invalid image prompt ID.' });
    return;
  }
  try {
    const ok = await deleteImagePrompt(id);
    if (!ok) {
      res.status(404).json({ error: 'Image prompt not found.' });
      return;
    }
    res.json({ ok: true, id });
  } catch (err) {
    res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'Delete failed') });
  }
});

aiRouter.post('/image-studio/generate', aiRateLimit(6), async (_req: AuthRequest, res) => {
  res.status(410).json({
    error: 'Direct AI image generation is disabled. Copy the generated prompt and paste it into ChatGPT or Gemini.',
  });
});

aiRouter.post('/image-studio/:id/save-media', async (req: AuthRequest, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isFinite(id) || id < 1) {
    res.status(400).json({ error: 'Invalid image prompt ID.' });
    return;
  }
  const altText = typeof req.body?.altText === 'string' ? req.body.altText : undefined;
  try {
    const saved = await saveGeneratedImageToMedia(id, altText, req.authUser?.email || 'admin');
    res.json(saved);
  } catch (err) {
    res.status(400).json({ error: redactSecrets(err instanceof Error ? err.message : 'Save to media failed') });
  }
});

aiRouter.post('/image-studio/:id/set-cover', async (req: AuthRequest, res) => {
  const id = Number.parseInt(req.params.id, 10);
  const postId = Number.parseInt(String(req.body?.postId || ''), 10);
  if (!Number.isFinite(id) || id < 1 || !Number.isFinite(postId) || postId < 1) {
    res.status(400).json({ error: 'Valid image ID and postId are required.' });
    return;
  }
  try {
    const result = await applyImageToPostCover(id, postId, req.authUser?.email || 'admin');
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: redactSecrets(err instanceof Error ? err.message : 'Set cover failed') });
  }
});

// ============================================================================
// V5: PERSISTENT AI TASK MANAGER & RECOVERY
// ============================================================================
aiRouter.get('/tasks', async (req: AuthRequest, res) => {
  try {
    const status = typeof req.query['status'] === 'string' ? req.query['status'] : undefined;
    const taskType = typeof req.query['taskType'] === 'string' ? req.query['taskType'] : undefined;
    const tasks = await listTasks({ status, taskType, limit: 80 });
    res.json({ tasks });
  } catch (err) {
    res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'Failed to load tasks') });
  }
});

aiRouter.get('/tasks/:id', async (req: AuthRequest, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isFinite(id) || id < 1) {
    res.status(400).json({ error: 'Invalid task ID.' });
    return;
  }
  try {
    const data = await getTaskWithCheckpoints(id);
    if (!data) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: redactSecrets(err instanceof Error ? err.message : 'Failed to load task') });
  }
});

aiRouter.post('/tasks/:id/pause', async (req: AuthRequest, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isFinite(id) || id < 1) {
    res.status(400).json({ error: 'Invalid task ID.' });
    return;
  }
  const updated = await pauseTask(id, req.authUser?.email || 'admin');
  if (!updated) {
    res.status(404).json({ error: 'Task not found.' });
    return;
  }
  res.json({ task: updated });
});

aiRouter.post('/tasks/:id/cancel', async (req: AuthRequest, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isFinite(id) || id < 1) {
    res.status(400).json({ error: 'Invalid task ID.' });
    return;
  }
  const updated = await cancelTask(id, req.authUser?.email || 'admin');
  if (!updated) {
    res.status(404).json({ error: 'Task not found.' });
    return;
  }
  res.json({ task: updated });
});

aiRouter.post('/tasks/:id/resume', aiRateLimit(8), async (req: AuthRequest, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isFinite(id) || id < 1) {
    res.status(400).json({ error: 'Invalid task ID.' });
    return;
  }
  const record = await getTaskWithCheckpoints(id);
  if (!record) {
    res.status(404).json({ error: 'Task not found.' });
    return;
  }
  if (record.task.taskType !== 'blog_article') {
    res.status(400).json({ error: 'Only checkpointed blog article tasks can be resumed here.' });
    return;
  }
  try {
    const result = await generateArticleWithCheckpoints({
      taskId: id,
      approved: true,
      providerSlug:
        typeof req.body?.providerSlug === 'string' ? req.body.providerSlug : undefined,
      model: typeof req.body?.model === 'string' ? req.body.model : undefined,
      actorUserId: req.authUser?.id ?? null,
      actorName: req.authUser?.name || 'Thard Studio Team',
      actorEmail: req.authUser?.email || 'admin',
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: redactSecrets(err instanceof Error ? err.message : 'Resume failed') });
  }
});

aiRouter.post('/tasks/:id/retry', aiRateLimit(8), async (req: AuthRequest, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isFinite(id) || id < 1) {
    res.status(400).json({ error: 'Invalid task ID.' });
    return;
  }
  const record = await getTaskWithCheckpoints(id);
  if (!record) {
    res.status(404).json({ error: 'Task not found.' });
    return;
  }
  if (record.task.taskType !== 'blog_article') {
    res.status(400).json({ error: 'Only checkpointed blog article tasks can be retried here.' });
    return;
  }
  try {
    const result = await generateArticleWithCheckpoints({
      taskId: id,
      approved: true,
      providerSlug:
        typeof req.body?.providerSlug === 'string' ? req.body.providerSlug : undefined,
      model: typeof req.body?.model === 'string' ? req.body.model : undefined,
      actorUserId: req.authUser?.id ?? null,
      actorName: req.authUser?.name || 'Thard Studio Team',
      actorEmail: req.authUser?.email || 'admin',
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: redactSecrets(err instanceof Error ? err.message : 'Retry failed') });
  }
});

const switchProviderSchema = z.object({
  providerSlug: z.string().min(2).max(40),
  model: z.string().max(120).optional(),
});

aiRouter.patch('/tasks/:id/provider', async (req: AuthRequest, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isFinite(id) || id < 1) {
    res.status(400).json({ error: 'Invalid task ID.' });
    return;
  }
  const parsed = switchProviderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid providerSlug required.' });
    return;
  }
  const updated = await switchTaskProvider(
    id,
    parsed.data.providerSlug,
    parsed.data.model,
    req.authUser?.email || 'admin',
  );
  if (!updated) {
    res.status(404).json({ error: 'Task not found.' });
    return;
  }
  res.json({ task: updated });
});

