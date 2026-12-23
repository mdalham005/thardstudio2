import { listBlogIdeas } from './blogIdeasEngine.ts';
import { sha256Hex } from './crypto.ts';
import { getHealthHistory } from './healthSecurityMonitor.ts';
import { getAiUsageStats, logAiActivity, runAiTask } from './providers.ts';
import { listRecommendations } from './recommendationsEngine.ts';
import { getLatestSeoAudit } from './seoAnalyzer.ts';

export interface AssistantReply {
  answer: string;
  usedAi: boolean;
  cached: boolean;
  providerSlug: string;
  model: string;
  tokensUsed: number;
  estimatedCostUsd: string;
  highlights: Array<{ label: string; value: string; tab?: string }>;
  error?: string;
}

export async function askAdminAssistant(params: {
  question: string;
  actorEmail?: string;
  isAdmin?: boolean;
}): Promise<AssistantReply> {
  const question = params.question.trim();
  const isAdmin = Boolean(params.isAdmin);
  const [seo, health, recs, ideas, usage] = await Promise.all([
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
  ]);

  const openRecs = recs.filter((r) => r.status === 'open');
  const openAlerts = isAdmin ? health.alerts.filter((a) => a.status === 'open') : [];
  const worstPages = [...seo.pages].sort((a, b) => a.score - b.score).slice(0, 5);
  const outdatedPosts = seo.pages.filter((p) => p.isOutdated || p.isThinContent);

  const highlights: AssistantReply['highlights'] = [
    {
      label: 'SEO Score',
      value: seo.report ? `${seo.report.overallScore}/100` : 'Not audited yet',
      tab: 'ai-seo',
    },
    ...(isAdmin
      ? [
          {
            label: 'Health Score',
            value: health.latest ? `${health.latest.healthScore}/100` : 'Not scanned yet',
            tab: 'ai-health',
          },
          {
            label: 'Security Alerts',
            value: `${openAlerts.length} open`,
            tab: 'ai-security',
          },
        ]
      : []),
    {
      label: 'Recommendations',
      value: `${openRecs.length} open`,
      tab: 'ai-recommendations',
    },
  ];

  // Compact, sanitized snapshot — strictly NO keys, passwords, emails, or server secrets
  const compactSnapshot = {
    seoSummary: seo.report
      ? {
          overallScore: seo.report.overallScore,
          analyzedUrls: seo.report.analyzedCount,
          criticalIssues: seo.report.criticalCount,
          warnings: seo.report.warningCount,
          weakestPages: worstPages.map((p) => ({
            url: p.url,
            score: p.score,
            topIssue: p.issuesJson[0]?.title || 'None',
          })),
          outdatedOrThin: outdatedPosts.map((p) => ({
            url: p.url,
            title: p.title,
            words: p.wordCount,
            outdated: p.isOutdated,
            thin: p.isThinContent,
          })),
        }
      : 'No SEO audit recorded yet.',
    ...(isAdmin
      ? {
          healthSummary: health.latest
            ? {
                healthScore: health.latest.healthScore,
                securityScore: health.latest.securityScore,
                uptimeStatus: health.latest.uptimeStatus,
                brokenLinksCount: health.latest.brokenLinksCount,
                httpErrorsCount: health.latest.httpErrorsCount,
                failingChecks: health.latest.checksJson
                  .filter((c) => c.status !== 'pass')
                  .map((c) => `${c.name}: ${c.detail}`),
              }
            : 'No health check recorded yet.',
          openSecurityAlerts: openAlerts.slice(0, 5).map((a) => ({
            severity: a.severity,
            title: a.title,
            recommendedFix: a.recommendedFix,
          })),
          usageSummary: usage.summary,
        }
      : {
          accessScope: 'editor (SEO & content recommendations only; health/security/billing are admin-restricted)',
        }),
    topRecommendations: openRecs.slice(0, 6).map((r) => ({
      category: r.category,
      priority: r.priority,
      title: r.title,
      action: r.suggestedAction,
    })),
    topBlogIdeas: ideas.slice(0, 5).map((i) => ({
      title: i.title,
      focusKeyword: i.focusKeyword,
      opportunityScore: i.opportunityScore,
      verifiedTrend: i.isVerifiedTrend,
    })),
  };

  // Deterministic grounded fallback answer (0 tokens)
  const buildDeterministicAnswer = (): string => {
    const q = question.toLowerCase();
    const parts: string[] = [];

    if (q.includes('health') || q.includes('security') || q.includes('error') || q.includes('broken')) {
      if (!isAdmin) {
        parts.push('Website health checks, security alerts, and AI infrastructure usage metrics are restricted to Administrator accounts.');
      } else {
        parts.push(
          health.latest
            ? `Website Health is ${health.latest.healthScore}/100 (${health.latest.uptimeStatus}) and Security Score is ${health.latest.securityScore}/100 with ${health.latest.brokenLinksCount} broken links and ${openAlerts.length} open security alerts.`
            : 'No health scan has run yet — click "Run Health Check" in Website Health to probe routes and links.',
        );
        if (openAlerts.length > 0) {
          parts.push(
            `Open security items:\n${openAlerts.slice(0, 4).map((a) => `- [${a.severity.toUpperCase()}] ${a.title} -> ${a.recommendedFix}`).join('\n')}`,
          );
        }
      }
    }

    if (q.includes('seo') || q.includes('problem') || q.includes('update') || q.includes('post') || q.includes('publish') || parts.length === 0) {
      if (seo.report) {
        parts.push(
          `Current SEO Score is ${seo.report.overallScore}/100 across ${seo.report.analyzedCount} URLs (${seo.report.criticalCount} critical, ${seo.report.warningCount} warnings).`,
        );
        if (worstPages.length > 0) {
          parts.push(
            `Lowest-scoring pages:\n${worstPages.map((p) => `- ${p.url} (${p.score}/100): ${p.issuesJson[0]?.title || 'Needs review'}`).join('\n')}`,
          );
        }
      } else {
        parts.push('No SEO audit has been saved yet — run an audit in AI SEO Center for page-by-page scores.');
      }

      if (openRecs.length > 0) {
        parts.push(
          `Top recommended actions:\n${openRecs.slice(0, 4).map((r) => `- [${r.priority}] ${r.title}: ${r.suggestedAction}`).join('\n')}`,
        );
      }
      if (ideas.length > 0) {
        parts.push(
          `Top next article ideas:\n${ideas.slice(0, 3).map((i) => `- "${i.title}" (keyword: ${i.focusKeyword}, score: ${i.opportunityScore})`).join('\n')}`,
        );
      }
    }

    return parts.join('\n\n');
  };

  const aiRes = await runAiTask({
    taskType: 'admin_assistant',
    complexity: 'standard',
    systemInstruction:
      'You are the Thard Studio Admin Operations & SEO Assistant. Answer concisely in clear bullet points strictly grounded in the provided JSON metrics. Never promise Google ranking increases, never invent metrics, and never request or reveal secrets.',
    prompt: `Admin Question: ${question}\n\nVerified Site Snapshot JSON:\n${JSON.stringify(compactSnapshot)}`,
    contentHash: sha256Hex(`assistant|${isAdmin ? 'admin' : 'editor'}|${question.toLowerCase()}|${JSON.stringify(compactSnapshot)}`),
    maxOutputTokens: 900,
  });

  if (aiRes.ok) {
    await logAiActivity({
      actorEmail: params.actorEmail || 'admin',
      action: 'AI_ASSISTANT_QUERY',
      taskType: 'admin_assistant',
      summary: `Answered admin question: "${question.slice(0, 120)}"`,
      tokensUsed: aiRes.totalTokens,
    });
    return {
      answer: aiRes.text,
      usedAi: true,
      cached: aiRes.cached,
      providerSlug: aiRes.providerSlug,
      model: aiRes.model,
      tokensUsed: aiRes.totalTokens,
      estimatedCostUsd: aiRes.estimatedCostUsd,
      highlights,
    };
  }

  return {
    answer: buildDeterministicAnswer(),
    usedAi: false,
    cached: false,
    providerSlug: 'deterministic',
    model: 'grounded-snapshot',
    tokensUsed: 0,
    estimatedCostUsd: '0.000000',
    highlights,
    error: aiRes.error,
  };
}
