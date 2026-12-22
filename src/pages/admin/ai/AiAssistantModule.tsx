import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Bot,
  Coins,
  Cpu,
  Globe,
  Lightbulb,
  Loader2,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { useAuth } from '../../../lib/authContext.tsx';
import type {
  AiBlogIdeaItem,
  AiRecommendationItem,
  PageSeoScoreItem,
  SecurityAlertItem,
  SeoAuditReportItem,
  WebsiteHealthReportItem,
} from '../../../types/ai.ts';

interface OverviewResponse {
  kpis: {
    seoScore: number | null;
    analyzedPages: number;
    criticalSeoIssues: number;
    healthScore: number | null;
    securityScore: number | null;
    openSecurityAlerts: number;
    openRecommendations: number;
    totalBlogIdeas: number;
    verifiedTrendIdeas: number;
    totalTokensUsed: number;
    estimatedCostUsd: string;
    cacheHits: number;
    activeCredentialsCount: number;
    hasEnvFallbackKey: boolean;
    hasDedicatedMasterKey: boolean;
  };
  latestSeoReport: SeoAuditReportItem | null;
  latestHealthReport: WebsiteHealthReportItem | null;
  recentRecommendations: AiRecommendationItem[];
  recentIdeas: AiBlogIdeaItem[];
  recentAlerts: SecurityAlertItem[];
  pendingSeoPages: PageSeoScoreItem[];
  defaultProviderSlug: string;
}

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  meta?: string;
}

const QUICK_PROMPTS = [
  'How is my website health?',
  'What are my biggest SEO problems?',
  'What should I publish next?',
  'Which blog posts need updating?',
  'Find my biggest content opportunities.',
  'Analyze my website security.',
];

export function AiAssistantModule({
  onNavigate,
}: {
  onNavigate: (tab: string) => void;
}) {
  const { authFetch } = useAuth();
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      text: 'Ask anything about your website SEO, health checks, security status, content gaps, or next blog posts. Answers are grounded strictly in verified audits and cached metrics to minimize token usage.',
    },
  ]);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/admin/ai/overview');
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error || `Failed to load AI dashboard overview (HTTP ${res.status})`);
      }
      setOverview((await res.json()) as OverviewResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Load failed');
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const askQuestion = async (promptText: string) => {
    const clean = promptText.trim();
    if (!clean || asking) return;
    setMessages((prev) => [...prev, { role: 'user', text: clean }]);
    setQuestion('');
    setAsking(true);
    try {
      const res = await authFetch('/api/admin/ai/assistant/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: clean }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          { role: 'assistant', text: payload.error || 'Assistant request failed.' },
        ]);
        return;
      }
      const meta = payload.usedAi
        ? `${payload.providerSlug}/${payload.model} · ${payload.cached ? 'Cached (0 new tokens)' : `${payload.tokensUsed} tokens`}`
        : `Deterministic local analysis${payload.error ? ` (${payload.error})` : ''}`;
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: payload.answer, meta },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: err instanceof Error ? err.message : 'Network error' },
      ]);
    } finally {
      setAsking(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-24 rounded-2xl bg-neutral-200/60" />
          ))}
        </div>
        <div className="h-80 rounded-2xl bg-neutral-200/50" />
      </div>
    );
  }

  const kpis = overview?.kpis;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-neutral-950">
            Central AI Operations Assistant
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Real-time website health, technical SEO, content opportunities, and security posture.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadOverview()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh Snapshot</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {kpis && kpis.activeCredentialsCount === 0 && !kpis.hasEnvFallbackKey && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-amber-900">
            <strong>Deterministic mode active:</strong> Add an encrypted API key in{' '}
            <span className="font-semibold">AI Provider Management</span> (Gemini, OpenAI, Groq, or OpenRouter) to unlock generative titles, ideas, and full article drafts.
          </div>
          <button
            type="button"
            onClick={() => onNavigate('ai-providers')}
            className="px-3.5 py-1.5 rounded-xl bg-amber-900 text-white text-xs font-semibold hover:bg-amber-800 cursor-pointer"
          >
            Configure AI Provider
          </button>
        </div>
      )}

      {/* Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('ai-seo')}
          className="text-left rounded-2xl border border-neutral-200 bg-white p-5 hover:border-neutral-300 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-neutral-500">Website SEO Score</span>
            <Globe className="w-4 h-4 text-[#7c3aed]" />
          </div>
          <div className="font-display text-2xl font-bold text-neutral-950 tabular-nums">
            {kpis?.seoScore !== null && kpis?.seoScore !== undefined ? `${kpis.seoScore}/100` : 'Not Audited'}
          </div>
          <div className="text-xs text-neutral-500 mt-1">
            {kpis?.analyzedPages ?? 0} pages analyzed · {kpis?.criticalSeoIssues ?? 0} critical
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('ai-health')}
          className="text-left rounded-2xl border border-neutral-200 bg-white p-5 hover:border-neutral-300 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-neutral-500">Website Health Score</span>
            <Activity className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="font-display text-2xl font-bold text-neutral-950 tabular-nums">
            {kpis?.healthScore !== null && kpis?.healthScore !== undefined ? `${kpis.healthScore}/100` : 'Not Scanned'}
          </div>
          <div className="text-xs text-neutral-500 mt-1">
            {overview?.latestHealthReport
              ? `${overview.latestHealthReport.avgResponseMs}ms avg · ${overview.latestHealthReport.brokenLinksCount} broken links`
              : 'Run initial availability & link probe'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('ai-security')}
          className="text-left rounded-2xl border border-neutral-200 bg-white p-5 hover:border-neutral-300 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-neutral-500">Security Status</span>
            <ShieldAlert className="w-4 h-4 text-[#f58a4f]" />
          </div>
          <div className="font-display text-2xl font-bold text-neutral-950 tabular-nums">
            {kpis?.securityScore !== null && kpis?.securityScore !== undefined
              ? `${kpis.securityScore}/100`
              : 'Pending'}
          </div>
          <div className="text-xs text-neutral-500 mt-1">
            {kpis?.openSecurityAlerts ?? 0} open security alert(s)
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('ai-blog-ideas')}
          className="text-left rounded-2xl border border-neutral-200 bg-white p-5 hover:border-neutral-300 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-neutral-500">Blog Ideas &amp; Trends</span>
            <Lightbulb className="w-4 h-4 text-[#7c3aed]" />
          </div>
          <div className="font-display text-2xl font-bold text-neutral-950 tabular-nums">
            {kpis?.totalBlogIdeas ?? 0}
          </div>
          <div className="text-xs text-neutral-500 mt-1">
            {kpis?.verifiedTrendIdeas ?? 0} verified external trends matched
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('ai-recommendations')}
          className="text-left rounded-2xl border border-neutral-200 bg-white p-5 hover:border-neutral-300 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-neutral-500">AI Recommendations</span>
            <TrendingUp className="w-4 h-4 text-[#f58a4f]" />
          </div>
          <div className="font-display text-2xl font-bold text-neutral-950 tabular-nums">
            {kpis?.openRecommendations ?? 0}
          </div>
          <div className="text-xs text-neutral-500 mt-1">Open growth &amp; content opportunities</div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('ai-usage')}
          className="text-left rounded-2xl border border-neutral-200 bg-white p-5 hover:border-neutral-300 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-neutral-500">AI Token Usage &amp; Cost</span>
            <Coins className="w-4 h-4 text-neutral-500" />
          </div>
          <div className="font-display text-2xl font-bold text-neutral-950 tabular-nums">
            {(kpis?.totalTokensUsed ?? 0).toLocaleString()}
          </div>
          <div className="text-xs text-neutral-500 mt-1">
            Est. ${Number(kpis?.estimatedCostUsd || 0).toFixed(4)} · {kpis?.cacheHits ?? 0} cache hits
          </div>
        </button>
      </div>

      {/* Central Assistant Chat */}
      <div className="rounded-2xl border border-neutral-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-neutral-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-violet-50 text-[#7c3aed] inline-flex items-center justify-center">
              <Bot className="w-4 h-4" />
            </span>
            <div>
              <h3 className="font-display text-sm font-bold text-neutral-950">
                Ask the Website Assistant
              </h3>
              <p className="text-[11px] text-neutral-500">
                Default router: <span className="font-mono">{overview?.defaultProviderSlug || 'gemini'}</span> · Secrets redacted
              </p>
            </div>
          </div>
          <Cpu className="w-4 h-4 text-neutral-400" />
        </div>

        <div className="p-4 sm:p-5 space-y-3 max-h-[360px] overflow-y-auto bg-neutral-50/50">
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs leading-relaxed whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'bg-neutral-950 text-white'
                    : 'bg-white border border-neutral-200 text-neutral-800'
                }`}
              >
                <div>{m.text}</div>
                {m.meta && (
                  <div className="mt-2 pt-1.5 border-t border-neutral-100 text-[10px] text-neutral-400 font-mono">
                    {m.meta}
                  </div>
                )}
              </div>
            </div>
          ))}
          {asking && (
            <div className="flex justify-start">
              <div className="rounded-2xl px-4 py-2.5 bg-white border border-neutral-200 text-xs text-neutral-500 inline-flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#7c3aed]" />
                <span>Analyzing cached SEO, health, and security context...</span>
              </div>
            </div>
          )}
        </div>

        <div className="px-4 py-3 border-t border-neutral-100 bg-white space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={asking}
                onClick={() => void askQuestion(q)}
                className="px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-neutral-50 hover:bg-neutral-100 text-[11px] font-medium text-neutral-700 cursor-pointer disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void askQuestion(question);
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask about SEO gaps, next blog topics, broken links, or security..."
              className="flex-1 px-3.5 py-2.5 rounded-xl border border-neutral-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/30"
            />
            <button
              type="submit"
              disabled={asking || !question.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Ask</span>
            </button>
          </form>
        </div>
      </div>

      {/* Bottom Summary Lists */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="rounded-2xl border border-neutral-200 bg-white p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-sm font-bold text-neutral-950">
              Pending SEO Fixes
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('ai-seo')}
              className="text-xs font-semibold text-[#7c3aed] hover:underline cursor-pointer"
            >
              Open SEO Center
            </button>
          </div>
          <div className="space-y-2.5">
            {(overview?.pendingSeoPages || []).length === 0 ? (
              <p className="text-xs text-neutral-500">
                Run an SEO audit to see page-level improvements.
              </p>
            ) : (
              overview?.pendingSeoPages.map((p) => (
                <div key={p.id} className="rounded-xl border border-neutral-100 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold text-neutral-900 truncate">
                      {p.url}
                    </span>
                    <span className="text-xs font-bold tabular-nums text-amber-700 shrink-0">
                      {p.score}/100
                    </span>
                  </div>
                  <p className="text-[11px] text-neutral-500 mt-1 truncate">
                    {p.issuesJson[0]?.title || 'Metadata refinement available'}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-neutral-200 bg-white p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-sm font-bold text-neutral-950">
              Recent Recommendations
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('ai-recommendations')}
              className="text-xs font-semibold text-[#7c3aed] hover:underline cursor-pointer"
            >
              View all
            </button>
          </div>
          <div className="space-y-2.5">
            {(overview?.recentRecommendations || []).length === 0 ? (
              <p className="text-xs text-neutral-500">
                No recommendations generated yet.
              </p>
            ) : (
              overview?.recentRecommendations.map((r) => (
                <div key={r.id} className="rounded-xl border border-neutral-100 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-neutral-900 truncate">
                      {r.title}
                    </span>
                    <span className="text-[10px] uppercase font-bold text-[#7c3aed] shrink-0">
                      {r.priority}
                    </span>
                  </div>
                  <p className="text-[11px] text-neutral-500 mt-1 line-clamp-2">{r.reason}</p>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-neutral-200 bg-white p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-sm font-bold text-neutral-950">
              Security &amp; Alerts
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('ai-security')}
              className="text-xs font-semibold text-[#7c3aed] hover:underline cursor-pointer"
            >
              Security Monitor
            </button>
          </div>
          <div className="space-y-2.5">
            {(overview?.recentAlerts || []).length === 0 ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 inline-flex items-center gap-2 w-full">
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>No open security alerts recorded.</span>
              </div>
            ) : (
              overview?.recentAlerts.map((a) => (
                <div key={a.id} className="rounded-xl border border-neutral-100 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-neutral-900 truncate">
                      {a.title}
                    </span>
                    <span className="text-[10px] uppercase font-bold text-red-600 shrink-0">
                      {a.severity}
                    </span>
                  </div>
                  <p className="text-[11px] text-neutral-500 mt-1">{a.status}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
