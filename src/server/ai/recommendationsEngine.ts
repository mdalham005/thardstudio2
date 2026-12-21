import { desc, eq } from 'drizzle-orm';
import { db, isDbConfigured } from '../../db/index.ts';
import { mockStore, nextMockId } from '../../db/mockStore.ts';
import { aiRecommendations, apps, blogPosts } from '../../db/schema.ts';
import { ensureSeeded } from '../../db/seed.ts';
import type { AiRecommendationItem } from '../../types/ai.ts';
import { sha256Hex } from './crypto.ts';
import { logAiActivity, runAiTask } from './providers.ts';
import { getLatestSeoAudit, runFullSeoAudit } from './seoAnalyzer.ts';
import { discoverLiveTrends } from './trendService.ts';

export async function listRecommendations(): Promise<AiRecommendationItem[]> {
  if (!isDbConfigured) {
    return [...mockStore.aiRecommendations].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }
  await ensureSeeded();
  return (await db
    .select()
    .from(aiRecommendations)
    .orderBy(desc(aiRecommendations.createdAt))
    .limit(100)) as unknown as AiRecommendationItem[];
}

export async function updateRecommendationStatus(
  id: number,
  status: 'open' | 'pending' | 'in_progress' | 'applied' | 'completed' | 'dismissed',
  actorEmail = 'admin',
): Promise<AiRecommendationItem | null> {
  if (!isDbConfigured) {
    const idx = mockStore.aiRecommendations.findIndex((r) => r.id === id);
    if (idx === -1) return null;
    mockStore.aiRecommendations[idx] = {
      ...mockStore.aiRecommendations[idx],
      status,
      updatedAt: new Date(),
    };
    await logAiActivity({
      actorEmail,
      action: `RECOMMENDATION_${status.toUpperCase()}`,
      taskType: 'recommendations',
      summary: `Marked recommendation "${mockStore.aiRecommendations[idx].title}" as ${status}.`,
    });
    return mockStore.aiRecommendations[idx];
  }

  await ensureSeeded();
  const [updated] = await db
    .update(aiRecommendations)
    .set({ status, updatedAt: new Date() })
    .where(eq(aiRecommendations.id, id))
    .returning();
  if (!updated) return null;

  await logAiActivity({
    actorEmail,
    action: `RECOMMENDATION_${status.toUpperCase()}`,
    taskType: 'recommendations',
    summary: `Marked recommendation "${updated.title}" as ${status}.`,
  });
  return updated as unknown as AiRecommendationItem;
}

export async function generateRecommendations(params: {
  useAi?: boolean;
  actorEmail?: string;
}): Promise<{
  recommendations: AiRecommendationItem[];
  usedAi: boolean;
  tokensUsed: number;
  aiNote?: string;
}> {
  const actorEmail = params.actorEmail || 'system';
  let { report, pages } = await getLatestSeoAudit();
  if (!report || pages.length === 0) {
    const fresh = await runFullSeoAudit(actorEmail);
    report = fresh.report;
    pages = fresh.pages;
  }

  const allApps = !isDbConfigured
    ? mockStore.apps.filter((a) => a.visible)
    : await db.select().from(apps).where(eq(apps.visible, true));

  const allPosts = !isDbConfigured
    ? mockStore.blogPosts
    : await db.select().from(blogPosts);

  const siteKeywords = Array.from(
    new Set([
      ...allApps.map((a) => a.name),
      ...allApps.map((a) => a.category),
      ...allPosts.map((p) => p.category),
    ]),
  );

  const trendResult = await discoverLiveTrends(siteKeywords);
  const candidates: Array<{
    category: string;
    title: string;
    reason: string;
    seoBenefit: string;
    priority: 'critical' | 'high' | 'medium' | 'low';
    suggestedAction: string;
    keywordsJson: string[];
    relatedContentJson: Array<{ title: string; url: string; type: string }>;
    source: 'deterministic' | 'ai';
  }> = [];

  // 1. Pages needing immediate SEO improvements
  for (const page of pages.filter((p) => p.score < 78).slice(0, 4)) {
    const mainIssue = page.issuesJson[0];
    candidates.push({
      category: 'seo_fix',
      title: `Improve on-page SEO for ${page.url} (${page.score}/100)`,
      reason: mainIssue
        ? `${mainIssue.title}: ${mainIssue.description}`
        : `Page scored ${page.score}/100 due to metadata or structure gaps.`,
      seoBenefit: 'Higher metadata completeness, stronger crawl clarity, and better search snippet CTR.',
      priority: page.score < 60 ? 'critical' : 'high',
      suggestedAction: mainIssue?.fix || 'Update title, meta description, and heading structure.',
      keywordsJson: page.focusKeyword ? [page.focusKeyword] : [],
      relatedContentJson: [{ title: page.title, url: page.url, type: page.entityType }],
      source: 'deterministic',
    });
  }

  // 2. Outdated or thin blog posts to update
  for (const page of pages.filter((p) => p.entityType === 'post' && (p.isThinContent || p.isOutdated)).slice(0, 3)) {
    candidates.push({
      category: 'update_post',
      title: `Refresh & expand guide: "${page.title}"`,
      reason: page.isThinContent
        ? `Post currently has ${page.wordCount} words, below the 250-word depth threshold.`
        : 'Post has not been updated in over 180 days.',
      seoBenefit: 'Reduces thin-content signals and boosts topical depth with fresh examples.',
      priority: 'high',
      suggestedAction: 'Add 2 new H2 sections, an FAQ block, fresh screenshots, and 2 internal links.',
      keywordsJson: [page.focusKeyword, `${page.focusKeyword} tips`].filter(Boolean),
      relatedContentJson: [{ title: page.title, url: page.url, type: 'post' }],
      source: 'deterministic',
    });
  }

  // 3. Internal link opportunities
  for (const opp of report.summaryJson.internalLinkOpportunities.slice(0, 3)) {
    candidates.push({
      category: 'internal_link',
      title: `Link "${opp.fromTitle}" to ${opp.toTitle}`,
      reason: opp.reason,
      seoBenefit: 'Improves internal link equity flow toward flagship app landing pages.',
      priority: 'medium',
      suggestedAction: `Add a contextual link or CTA block pointing to ${opp.toUrl} inside ${opp.fromUrl}.`,
      keywordsJson: [opp.toTitle.toLowerCase()],
      relatedContentJson: [
        { title: opp.fromTitle, url: opp.fromUrl, type: 'post' },
        { title: opp.toTitle, url: opp.toUrl, type: 'app' },
      ],
      source: 'deterministic',
    });
  }

  // 4. Content gap: Apps without dedicated blog articles
  for (const app of allApps) {
    const linkedPosts = allPosts.filter(
      (p) => p.linkedAppId === app.id || p.title.toLowerCase().includes(app.name.toLowerCase()),
    );
    if (linkedPosts.length === 0) {
      candidates.push({
        category: 'content_gap',
        title: `Publish launch & workflow guide for ${app.name}`,
        reason: `${app.name} (${app.category}) currently has zero dedicated blog posts linking to it.`,
        seoBenefit: 'Captures informational search intent around the app use case and feeds organic visits.',
        priority: 'high',
        suggestedAction: `Create a how-to draft in AI Blog Ideas targeting "${app.name} workflow" and link to /apps/${app.slug}.`,
        keywordsJson: [app.name.toLowerCase(), `${app.category.toLowerCase()} app`],
        relatedContentJson: [{ title: app.name, url: `/apps/${app.slug}`, type: 'app' }],
        source: 'deterministic',
      });
    }
  }

  // 5. Trend-backed traffic & new content opportunities
  if (trendResult.trends.length > 0) {
    for (const tr of trendResult.trends.slice(0, 3)) {
      candidates.push({
        category: 'traffic_opportunity',
        title: `Bridge trend "${tr.topic.slice(0, 75)}" to Thard Studio apps`,
        reason: `Observed live trend from ${tr.source} (${tr.trafficNote}).`,
        seoBenefit: 'Captures timely informational searches with verified external momentum.',
        priority: tr.relevanceScore >= 75 ? 'high' : 'medium',
        suggestedAction: 'Convert this angle into a practical tutorial or comparison post draft.',
        keywordsJson: [tr.topic.slice(0, 45).toLowerCase(), tr.categoryHint.toLowerCase()],
        relatedContentJson: allApps.slice(0, 2).map((a) => ({
          title: a.name,
          url: `/apps/${a.slug}`,
          type: 'app',
        })),
        source: 'deterministic',
      });
    }
  } else {
    candidates.push({
      category: 'new_content',
      title: 'Publish an evergreen comparison & daily workflow guide',
      reason: 'Live external trend feeds were unreachable; suggestion derived from existing app categories.',
      seoBenefit: 'Targets high-intent evergreen readers searching for practical daily software workflows.',
      priority: 'medium',
      suggestedAction: 'Generate 10+ structured drafts in the AI Blog Ideas workspace.',
      keywordsJson: siteKeywords.slice(0, 4).map((k) => k.toLowerCase()),
      relatedContentJson: allApps.slice(0, 2).map((a) => ({
        title: a.name,
        url: `/apps/${a.slug}`,
        type: 'app',
      })),
      source: 'deterministic',
    });
  }

  // 6. Optional AI strategic layer (compact summary, strict JSON)
  let usedAi = false;
  let tokensUsed = 0;
  let aiNote: string | undefined;

  if (params.useAi !== false) {
    const compactContext = [
      `Site overall SEO score: ${report.overallScore}/100 across ${pages.length} URLs.`,
      `Apps: ${allApps.map((a) => `${a.name} (${a.category})`).join(', ')}`,
      `Existing posts (${allPosts.length}): ${allPosts.slice(0, 8).map((p) => `${p.title} [${p.category}]`).join('; ')}`,
      `Live trends: ${trendResult.trends.slice(0, 5).map((t) => `${t.topic} (${t.source})`).join('; ') || 'Unavailable'}`,
      `Return strict JSON {"recommendations":[{category,title,reason,seoBenefit,priority,suggestedAction,keywords}]} with 3 high-impact non-duplicate ideas using allowed categories: new_content, keyword_target, content_gap. Never promise rankings.`,
    ].join('\n');

    const aiRes = await runAiTask({
      taskType: 'recommendations',
      complexity: 'standard',
      systemInstruction:
        'You are a senior SaaS & mobile app SEO strategist. Respond strictly in JSON with realistic, actionable recommendations grounded in the provided site catalog.',
      prompt: compactContext,
      expectJson: true,
      contentHash: sha256Hex(`recs|${allApps.length}|${allPosts.length}|${report.id}|${trendResult.verifiedCount}`),
      maxOutputTokens: 900,
    });

    if (aiRes.ok) {
      usedAi = true;
      tokensUsed = aiRes.totalTokens;
      try {
        const cleanJson = aiRes.text.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
        const parsed = JSON.parse(cleanJson) as {
          recommendations?: Array<{
            category?: string;
            title?: string;
            reason?: string;
            seoBenefit?: string;
            priority?: string;
            suggestedAction?: string;
            keywords?: string[];
          }>;
        };
        for (const item of parsed.recommendations || []) {
          if (!item.title || !item.reason) continue;
          const prio =
            item.priority === 'critical' ||
            item.priority === 'high' ||
            item.priority === 'low'
              ? item.priority
              : 'medium';
          candidates.unshift({
            category: String(item.category || 'new_content'),
            title: String(item.title),
            reason: String(item.reason),
            seoBenefit: String(item.seoBenefit || 'Expands topical coverage and organic discovery.'),
            priority: prio,
            suggestedAction: String(item.suggestedAction || 'Draft and review in Admin Blog Manager.'),
            keywordsJson: Array.isArray(item.keywords) ? item.keywords.slice(0, 6).map(String) : [],
            relatedContentJson: allApps.slice(0, 2).map((a) => ({
              title: a.name,
              url: `/apps/${a.slug}`,
              type: 'app',
            })),
            source: 'ai',
          });
        }
      } catch {
        aiNote = 'AI strategy summary returned invalid JSON; deterministic recommendations saved.';
      }
    } else {
      aiNote = aiRes.error;
    }
  }

  // Persist deduplicated open recommendations
  const existing = await listRecommendations();
  const existingTitles = new Set(existing.map((e) => e.title.toLowerCase()));
  const inserted: AiRecommendationItem[] = [];

  for (const cand of candidates.slice(0, 14)) {
    if (existingTitles.has(cand.title.toLowerCase())) continue;
    existingTitles.add(cand.title.toLowerCase());

    if (!isDbConfigured) {
      const row: AiRecommendationItem = {
        id: nextMockId(),
        category: cand.category,
        title: cand.title,
        reason: cand.reason,
        seoBenefit: cand.seoBenefit,
        priority: cand.priority,
        suggestedAction: cand.suggestedAction,
        keywordsJson: cand.keywordsJson,
        relatedContentJson: cand.relatedContentJson,
        status: 'open',
        source: cand.source,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      mockStore.aiRecommendations.unshift(row);
      inserted.push(row);
    } else {
      const [row] = await db
        .insert(aiRecommendations)
        .values({
          category: cand.category,
          title: cand.title,
          reason: cand.reason,
          seoBenefit: cand.seoBenefit,
          priority: cand.priority,
          suggestedAction: cand.suggestedAction,
          keywordsJson: cand.keywordsJson,
          relatedContentJson: cand.relatedContentJson,
          status: 'open',
          source: cand.source,
        })
        .returning();
      inserted.push(row as unknown as AiRecommendationItem);
    }
  }

  await logAiActivity({
    actorEmail,
    action: 'RECOMMENDATIONS_GENERATED',
    taskType: 'recommendations',
    summary: `Generated ${inserted.length} new SEO/content recommendations (${usedAi ? 'AI + deterministic' : 'deterministic only'}).`,
    tokensUsed,
  });

  const updatedList = await listRecommendations();
  return { recommendations: updatedList, usedAi, tokensUsed, aiNote };
}
