import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Clock, Loader2, Play, Save, Sliders } from 'lucide-react';
import { AdminModuleSkeleton } from '../../../components/LoadingSkeleton.tsx';
import { useAuth } from '../../../lib/authContext.tsx';
import type {
  AiAutomationConfig,
  AiProviderItem,
  AiSettingsConfig,
} from '../../../types/ai.ts';

const JOB_LABELS: Record<keyof AiAutomationConfig, { name: string; desc: string }> = {
  dailyHealthCheck: { name: 'Daily Health Check', desc: 'Probes HTTP availability, DB latency, and core endpoints.' },
  weeklySeoAudit: { name: 'Weekly SEO Audit', desc: 'Audits every page, post, app, sitemap, and robots.txt.' },
  trendDiscovery: { name: 'Trend Discovery', desc: 'Refreshes verified Google Trends & Hacker News signals.' },
  weeklyBlogIdeas: { name: 'Weekly Blog Idea Generation', desc: 'Generates non-duplicate SEO article ideas cleanly.' },
  monthlyContentGap: { name: 'Monthly Content Gap Analysis', desc: 'Finds unlinked apps and missing topic clusters.' },
  outdatedPostDetection: { name: 'Outdated Post Detection', desc: 'Flags thin or stale posts older than 180 days.' },
  brokenLinkMonitor: { name: 'Broken Link Monitor', desc: 'Checks internal CTA, nav, and post URL integrity.' },
  securityCheck: { name: 'Security Posture Check', desc: 'Verifies secrets, headers, dotfiles, and RBAC rules.' },
};

export function AiSettingsModule() {
  const { authFetch } = useAuth();
  const [settings, setSettings] = useState<AiSettingsConfig | null>(null);
  const [providers, setProviders] = useState<AiProviderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [runningJob, setRunningJob] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/admin/ai/settings');
      if (!res.ok) throw new Error('Failed to load AI settings');
      const d = await res.json();
      setSettings(d.settings);
      setProviders(d.providers || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Load failed');
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async () => {
    if (!settings) return;
    setSaving(true);
    setBanner(null);
    setError(null);
    try {
      const res = await authFetch('/api/admin/ai/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          defaultProviderSlug: settings.defaultProviderSlug,
          fallbackOrderJson: settings.fallbackOrderJson,
          taskModelsJson: settings.taskModelsJson,
          dailyTokenBudget: settings.dailyTokenBudget,
          monthlyCostBudgetUsd: settings.monthlyCostBudgetUsd,
          maxResponseTokens: settings.maxResponseTokens,
          cacheTtlMinutes: settings.cacheTtlMinutes,
          dedupeWindowSeconds: settings.dedupeWindowSeconds,
          enableAiForSimpleTasks: settings.enableAiForSimpleTasks,
          automationConfigJson: settings.automationConfigJson,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Failed to save settings');
      setSettings(d.settings);
      setBanner('Saved AI routing, token budgets, and automation schedule.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save error');
    } finally {
      setSaving(false);
    }
  };

  const runNow = async (jobKey: keyof AiAutomationConfig) => {
    setRunningJob(jobKey);
    setBanner(null);
    setError(null);
    try {
      const res = await authFetch('/api/admin/ai/automation/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jobKey }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Job failed');
      setBanner(`${JOB_LABELS[jobKey].name}: ${d.message}`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Run failed');
    } finally {
      setRunningJob(null);
    }
  };

  if (loading || !settings) {
    return <AdminModuleSkeleton variant="form" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-neutral-950">
            AI Routing, Token Budget &amp; Automation Settings
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Control complexity-based model selection, daily token caps, response caching, and recurring background jobs.
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
        >
          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
          <span>Save Settings</span>
        </button>
      </div>

      {banner && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{banner}</span>
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Token Efficiency & Budgets */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Sliders className="w-4 h-4 text-[#7c3aed]" />
          <h3 className="font-display text-sm font-bold text-neutral-950">
            Token Efficiency &amp; Cost Guardrails
          </h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div>
            <label className="block font-semibold text-neutral-600 mb-1">
              Default Provider
            </label>
            <select
              value={settings.defaultProviderSlug}
              onChange={(e) =>
                setSettings({ ...settings, defaultProviderSlug: e.target.value })
              }
              className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white"
            >
              {providers.map((p) => (
                <option key={p.slug} value={p.slug}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-neutral-600 mb-1">
              Daily Token Budget
            </label>
            <input
              type="number"
              min={0}
              value={settings.dailyTokenBudget}
              onChange={(e) =>
                setSettings({ ...settings, dailyTokenBudget: Number(e.target.value) })
              }
              className="w-full px-3 py-2 rounded-xl border border-neutral-200"
            />
          </div>

          <div>
            <label className="block font-semibold text-neutral-600 mb-1">
              Max Response Tokens
            </label>
            <input
              type="number"
              min={128}
              max={4000}
              value={settings.maxResponseTokens}
              onChange={(e) =>
                setSettings({ ...settings, maxResponseTokens: Number(e.target.value) })
              }
              className="w-full px-3 py-2 rounded-xl border border-neutral-200"
            />
          </div>

          <div>
            <label className="block font-semibold text-neutral-600 mb-1">
              Response Cache TTL (minutes)
            </label>
            <input
              type="number"
              min={0}
              max={10080}
              value={settings.cacheTtlMinutes}
              onChange={(e) =>
                setSettings({ ...settings, cacheTtlMinutes: Number(e.target.value) })
              }
              className="w-full px-3 py-2 rounded-xl border border-neutral-200"
            />
          </div>
        </div>
      </div>

      {/* Per-Task Complexity Model Routing */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-3">
        <h3 className="font-display text-sm font-bold text-neutral-950">
          Smart Per-Task Model Selection
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {Object.entries(settings.taskModelsJson).map(([taskKey, cfg]) => (
            <div
              key={taskKey}
              className="rounded-xl border border-neutral-200 p-3 flex flex-wrap items-center justify-between gap-2"
            >
              <div>
                <div className="font-mono font-semibold text-neutral-950">{taskKey}</div>
                <div className="text-[11px] text-neutral-500 capitalize">
                  Tier: {cfg.complexity}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={cfg.providerSlug}
                  onChange={(e) => {
                    const newSlug = e.target.value;
                    const prov = providers.find((p) => p.slug === newSlug);
                    const defaultModel =
                      cfg.complexity === 'light'
                        ? prov?.defaultLightModel || cfg.model
                        : cfg.complexity === 'advanced'
                          ? prov?.defaultAdvancedModel || cfg.model
                          : prov?.defaultStandardModel || cfg.model;
                    setSettings({
                      ...settings,
                      taskModelsJson: {
                        ...settings.taskModelsJson,
                        [taskKey]: { ...cfg, providerSlug: newSlug, model: defaultModel },
                      },
                    });
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white text-[11px]"
                >
                  {providers.map((p) => (
                    <option key={p.slug} value={p.slug}>
                      {p.slug}
                    </option>
                  ))}
                </select>
                <input
                  value={cfg.model}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      taskModelsJson: {
                        ...settings.taskModelsJson,
                        [taskKey]: { ...cfg, model: e.target.value },
                      },
                    })
                  }
                  className="w-44 px-2.5 py-1.5 rounded-lg border border-neutral-200 font-mono text-[11px]"
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 8 Background Automation Jobs */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-[#f58a4f]" />
          <h3 className="font-display text-sm font-bold text-neutral-950">
            Background Automation Schedule
          </h3>
        </div>
        <div className="divide-y divide-neutral-100">
          {(Object.keys(JOB_LABELS) as Array<keyof AiAutomationConfig>).map((jobKey) => {
            const jobCfg = settings.automationConfigJson[jobKey];
            const meta = JOB_LABELS[jobKey];
            const isRunning = runningJob === jobKey;
            return (
              <div
                key={jobKey}
                className="py-3.5 flex flex-wrap items-center justify-between gap-4 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-neutral-950">{meta.name}</div>
                  <div className="text-neutral-500">{meta.desc}</div>
                  {jobCfg?.lastStatus && (
                    <div className="text-[11px] font-mono text-neutral-400 mt-1">
                      Last run: {jobCfg.lastRunAt ? new Date(jobCfg.lastRunAt).toLocaleString() : '—'} ·{' '}
                      {jobCfg.lastStatus}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(jobCfg?.enabled)}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          automationConfigJson: {
                            ...settings.automationConfigJson,
                            [jobKey]: { ...jobCfg, enabled: e.target.checked },
                          },
                        })
                      }
                      className="rounded border-neutral-300"
                    />
                    <span>Enabled</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={8760}
                    value={jobCfg?.intervalHours || 24}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        automationConfigJson: {
                          ...settings.automationConfigJson,
                          [jobKey]: { ...jobCfg, intervalHours: Number(e.target.value) || 24 },
                        },
                      })
                    }
                    className="w-16 px-2 py-1.5 rounded-lg border border-neutral-200 text-center"
                    title="Interval in hours"
                  />
                  <span className="text-neutral-400">hrs</span>
                  <button
                    type="button"
                    disabled={isRunning}
                    onClick={() => void runNow(jobKey)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-neutral-200 bg-white font-semibold text-neutral-800 hover:bg-neutral-50 disabled:opacity-50 cursor-pointer"
                  >
                    {isRunning ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
                    <span>Run Now</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
