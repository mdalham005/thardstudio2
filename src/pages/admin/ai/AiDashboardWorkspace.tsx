import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Bot,
  CheckCircle2,
  Coins,
  Lightbulb,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../../lib/authContext.tsx';
import type { AiActivityLogItem, AiTaskItem } from '../../../types/ai.ts';
import { AiAssistantModule } from './AiAssistantModule.tsx';

interface DashboardOverview {
  kpis: {
    seoScore: number | null;
    healthScore: number | null;
    securityScore: number | null;
    openSecurityAlerts: number;
    openRecommendations: number;
    totalBlogIdeas: number;
    totalTokensUsed: number;
    estimatedCostUsd: string;
    activeTasksCount?: number;
  };
  providerAvailability?: Array<{
    slug: string;
    name: string;
    enabled: boolean;
    ready: boolean;
    keyCount: number;
    envReady: boolean;
  }>;
  activeTasks?: AiTaskItem[];
  recentActivity?: AiActivityLogItem[];
}

export function AiDashboardWorkspace({
  onNavigate,
}: {
  onNavigate: (tab: string) => void;
}) {
  const { authFetch } = useAuth();
  const [overview, setOverview] = useState<DashboardOverview | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await authFetch('/api/admin/ai/overview');
      if (res.ok) setOverview(await res.json());
    } catch {
      // Child AiAssistantModule handles its own error display
    }
  }, [authFetch]);

  useEffect(() => {
    void load();
  }, [load]);

  const providers = overview?.providerAvailability || [];
  const activeTasks = overview?.activeTasks || [];
  const recentActivity = overview?.recentActivity || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-extrabold text-neutral-950">AI Dashboard</h1>
          <p className="text-xs text-neutral-500 mt-0.5">
            Central command view for SEO performance, health, security alerts, active AI tasks, provider availability, and your assistant.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onNavigate('ai-seo-growth')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-800 hover:bg-neutral-50 cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" />
            <span>SEO &amp; Growth</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('ai-content-studio')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 cursor-pointer"
          >
            <Bot className="w-3.5 h-3.5" />
            <span>Open Content Studio</span>
          </button>
        </div>
      </div>

      {/* Executive Quick Snapshot */}
      {overview && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-neutral-200 bg-white p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-bold text-neutral-900">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>Provider Availability</span>
              </span>
              <button
                type="button"
                onClick={() => onNavigate('ai-system')}
                className="text-[11px] text-[#7c3aed] font-semibold hover:underline cursor-pointer"
              >
                Manage
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {providers.length === 0 ? (
                <span className="text-xs text-neutral-500">No providers configured.</span>
              ) : (
                providers.map((p) => (
                  <div
                    key={p.slug}
                    className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold ${
                      p.ready
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-neutral-50 border-neutral-200 text-neutral-500'
                    }`}
                  >
                    {p.name} · {p.ready ? `${p.keyCount || (p.envReady ? 'Env' : '0')} Ready` : 'No Key'}
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-neutral-200 bg-white p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-bold text-neutral-900">
              <span className="inline-flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-[#7c3aed]" />
                <span>Active AI Tasks ({overview.kpis.activeTasksCount ?? activeTasks.length})</span>
              </span>
              <button
                type="button"
                onClick={() => onNavigate('ai-system')}
                className="text-[11px] text-[#7c3aed] font-semibold hover:underline cursor-pointer"
              >
                View Tasks
              </button>
            </div>
            {activeTasks.length === 0 ? (
              <p className="text-xs text-neutral-500">All caught up — no pending or paused tasks.</p>
            ) : (
              <div className="space-y-1.5 text-xs">
                {activeTasks.slice(0, 3).map((t) => (
                  <div key={t.id} className="flex items-center justify-between gap-2">
                    <span className="truncate text-neutral-800 font-medium">{t.title}</span>
                    <span className="text-[10px] uppercase font-bold text-[#7c3aed] shrink-0">
                      {t.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-neutral-200 bg-white p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-bold text-neutral-900">
              <span className="inline-flex items-center gap-1.5">
                <Coins className="w-3.5 h-3.5 text-[#f58a4f]" />
                <span>Recent AI Activity</span>
              </span>
              <button
                type="button"
                onClick={() => onNavigate('ai-health-security')}
                className="inline-flex items-center gap-1 text-[11px] text-[#7c3aed] font-semibold hover:underline cursor-pointer"
              >
                <ShieldCheck className="w-3 h-3" />
                <span>Health</span>
              </button>
            </div>
            {recentActivity.length === 0 ? (
              <p className="text-xs text-neutral-500">No recent activity logged yet.</p>
            ) : (
              <div className="space-y-1.5 text-[11px]">
                {recentActivity.slice(0, 3).map((a) => (
                  <div key={a.id} className="truncate text-neutral-600">
                    <span className="font-semibold text-neutral-900">{a.action.replace(/_/g, ' ')}:</span>{' '}
                    {a.summary}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Existing Central AI Assistant, KPIs & Recommendations */}
      <AiAssistantModule onNavigate={onNavigate} />

      <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 pt-1">
        <Lightbulb className="w-3.5 h-3.5 text-[#f58a4f]" />
        <span>
          Need trending topics, keyword gaps, or existing post SEO diffs? Open{' '}
          <button
            type="button"
            onClick={() => onNavigate('ai-seo-growth')}
            className="text-[#7c3aed] font-semibold hover:underline cursor-pointer"
          >
            AI SEO &amp; Growth
          </button>
          .
        </span>
      </div>
    </div>
  );
}
