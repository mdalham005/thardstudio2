import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { AdminModuleSkeleton } from '../../../components/LoadingSkeleton.tsx';
import { useAuth } from '../../../lib/authContext.tsx';
import type { AiProviderItem, AiTaskCheckpointItem, AiTaskItem } from '../../../types/ai.ts';

export function AiTaskManagerPanel() {
  const { authFetch } = useAuth();
  const [tasks, setTasks] = useState<AiTaskItem[]>([]);
  const [providers, setProviders] = useState<AiProviderItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [checkpoints, setCheckpoints] = useState<Record<number, AiTaskCheckpointItem[]>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [tasksRes, provRes] = await Promise.all([
        authFetch(`/api/admin/ai/tasks${statusFilter !== 'all' ? `?status=${statusFilter}` : ''}`),
        authFetch('/api/admin/ai/providers'),
      ]);
      if (tasksRes.ok) {
        const d = await tasksRes.json();
        setTasks(d.tasks || []);
      }
      if (provRes.ok) {
        const pd = await provRes.json();
        setProviders((pd.providers || []).filter((p: AiProviderItem) => p.enabled));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load tasks');
    } finally {
      setLoading(false);
    }
  }, [authFetch, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleExpand = async (taskId: number) => {
    if (expandedId === taskId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(taskId);
    if (!checkpoints[taskId]) {
      const res = await authFetch(`/api/admin/ai/tasks/${taskId}`);
      if (res.ok) {
        const d = await res.json();
        setCheckpoints((prev) => ({ ...prev, [taskId]: d.checkpoints || [] }));
      }
    }
  };

  const runAction = async (taskId: number, action: 'pause' | 'resume' | 'retry' | 'cancel') => {
    setBusyId(taskId);
    setError(null);
    setNotice(null);
    try {
      const res = await authFetch(`/api/admin/ai/tasks/${taskId}/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || `Failed to ${action} task`);
      setNotice(`Task #${taskId} ${action} completed.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : `${action} failed`);
    } finally {
      setBusyId(null);
    }
  };

  const switchProvider = async (taskId: number, slug: string) => {
    setBusyId(taskId);
    setError(null);
    try {
      const res = await authFetch(`/api/admin/ai/tasks/${taskId}/provider`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ providerSlug: slug }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Provider switch failed');
      setTasks((prev) => prev.map((t) => (t.id === taskId ? d.task : t)));
      setNotice(`Task #${taskId} switched to provider "${slug}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Switch failed');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-neutral-950">
            AI Task Manager &amp; Checkpoint Recovery
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Track long-running AI jobs, inspect saved checkpoints, switch providers manually, and pause, resume, retry, or cancel safely.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-800 hover:bg-neutral-50 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {['all', 'awaiting_approval', 'running', 'paused', 'completed', 'failed', 'cancelled'].map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
              statusFilter === st
                ? 'bg-neutral-950 text-white'
                : 'bg-white border border-neutral-200 text-neutral-700 hover:bg-neutral-50'
            }`}
          >
            {st.replace(/_/g, ' ')}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {loading ? (
        <AdminModuleSkeleton variant="list" />
      ) : tasks.length === 0 ? (
        <div className="rounded-2xl border border-neutral-200 bg-white p-10 text-center text-xs text-neutral-500">
          No AI tasks recorded for this filter yet. Start an article draft in AI Content Studio to see live checkpoints here.
        </div>
      ) : (
        <div className="space-y-3">
          {tasks.map((t) => {
            const totalSteps =
              (t.completedStepsJson?.length || 0) + (t.remainingStepsJson?.length || 0);
            const pct = totalSteps > 0 ? Math.round(((t.completedStepsJson?.length || 0) / totalSteps) * 100) : 0;
            const isOpen = expandedId === t.id;
            return (
              <div key={t.id} className="rounded-2xl border border-neutral-200 bg-white p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => void toggleExpand(t.id)}
                    className="text-left min-w-0 flex-1 cursor-pointer"
                  >
                    <div className="flex items-center gap-2 text-[11px]">
                      <span className="font-mono text-neutral-400">#{t.id}</span>
                      <span className="uppercase font-bold text-[#7c3aed]">{t.status.replace(/_/g, ' ')}</span>
                      <span className="text-neutral-300">·</span>
                      <span className="text-neutral-500">{t.currentProviderSlug} ({t.currentModel})</span>
                      <span className="text-neutral-300">·</span>
                      <span className="font-mono text-neutral-600 tabular-nums">
                        {t.totalTokens.toLocaleString()} tok · ${t.estimatedCostUsd}
                      </span>
                    </div>
                    <div className="font-display text-sm font-bold text-neutral-950 truncate mt-0.5">
                      {t.title}
                    </div>
                  </button>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {providers.length > 0 && (
                      <select
                        value={t.currentProviderSlug}
                        disabled={busyId === t.id}
                        onChange={(e) => void switchProvider(t.id, e.target.value)}
                        className="px-2 py-1 rounded-lg border border-neutral-200 bg-white text-[11px] font-semibold"
                        aria-label="Switch AI provider"
                      >
                        {providers.map((p) => (
                          <option key={p.slug} value={p.slug}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    )}
                    {t.status === 'running' && (
                      <button
                        type="button"
                        disabled={busyId === t.id}
                        onClick={() => void runAction(t.id, 'pause')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 text-[11px] font-semibold cursor-pointer"
                      >
                        <Pause className="w-3 h-3" />
                        <span>Pause</span>
                      </button>
                    )}
                    {(t.status === 'paused' || t.status === 'awaiting_approval') && t.taskType === 'blog_article' && (
                      <button
                        type="button"
                        disabled={busyId === t.id}
                        onClick={() => void runAction(t.id, 'resume')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        {busyId === t.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
                        <span>Resume</span>
                      </button>
                    )}
                    {t.status === 'failed' && t.taskType === 'blog_article' && (
                      <button
                        type="button"
                        disabled={busyId === t.id}
                        onClick={() => void runAction(t.id, 'retry')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-neutral-950 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Retry</span>
                      </button>
                    )}
                    {t.status !== 'completed' && t.status !== 'cancelled' && (
                      <button
                        type="button"
                        disabled={busyId === t.id}
                        onClick={() => void runAction(t.id, 'cancel')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-neutral-200 text-neutral-600 text-[11px] font-semibold cursor-pointer"
                      >
                        <XCircle className="w-3 h-3" />
                        <span>Cancel</span>
                      </button>
                    )}
                  </div>
                </div>

                {totalSteps > 0 && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-neutral-500">
                      <span>
                        Completed: {t.completedStepsJson.length}/{totalSteps} step(s)
                        {t.currentStep ? ` · Current: ${t.currentStep}` : ''}
                      </span>
                      <span className="font-mono tabular-nums">{pct}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-neutral-100 overflow-hidden">
                      <div className="h-full bg-[#7c3aed]" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                )}

                {isOpen && (
                  <div className="pt-3 border-t border-neutral-100 space-y-3 text-xs">
                    <div>
                      <div className="font-bold text-neutral-800 mb-1">
                        Saved Checkpoints ({checkpoints[t.id]?.length || 0})
                      </div>
                      {(checkpoints[t.id] || []).length === 0 ? (
                        <div className="text-neutral-500">No checkpoints saved yet.</div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                          {(checkpoints[t.id] || []).map((cp) => (
                            <div key={cp.id} className="rounded-lg bg-neutral-50 border border-neutral-200 p-2.5">
                              <div className="font-semibold text-neutral-900">{cp.stepKey}</div>
                              <div className="text-[11px] text-neutral-500">
                                {cp.providerSlug} · {cp.tokensUsed} tok
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                    {t.errorHistoryJson?.length > 0 && (
                      <div>
                        <div className="font-bold text-red-700 mb-1">Error &amp; Failover History</div>
                        <div className="space-y-1">
                          {t.errorHistoryJson.map((e, i) => (
                            <div key={i} className="rounded-lg bg-red-50 border border-red-200 px-3 py-1.5 text-[11px] text-red-800">
                              <span className="font-semibold">{e.stepKey}</span> ({e.providerSlug}): {e.message}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
