import { useCallback, useEffect, useState } from 'react';
import { Coins, Cpu, RefreshCw, Zap } from 'lucide-react';
import { AdminModuleSkeleton } from '../../../components/LoadingSkeleton.tsx';
import { useAuth } from '../../../lib/authContext.tsx';
import type { AiUsageLogItem } from '../../../types/ai.ts';

interface UsageResponse {
  summary: {
    totalRequests: number;
    totalTokens: number;
    promptTokens: number;
    completionTokens: number;
    estimatedCostUsd: string;
    cacheHits: number;
    cachedEntriesCount: number;
    errorsCount: number;
  };
  byProvider: Record<string, { requests: number; tokens: number; costUsd: number; errors: number }>;
  byTask: Record<string, { requests: number; tokens: number }>;
  recentLogs: AiUsageLogItem[];
}

export function AiUsageModule() {
  const { authFetch } = useAuth();
  const [data, setData] = useState<UsageResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/admin/ai/usage');
      if (res.ok) setData((await res.json()) as UsageResponse);
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading || !data) {
    return <AdminModuleSkeleton variant="dashboard" />;
  }

  const s = data.summary;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-neutral-950">
            Token Consumption, Cache Efficiency &amp; Cost
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Track prompt/completion tokens, estimated spend by provider, and zero-token cache savings.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-neutral-200 bg-white p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-neutral-500">Total Tokens</span>
            <Cpu className="w-4 h-4 text-[#7c3aed]" />
          </div>
          <div className="font-display text-2xl font-bold text-neutral-950 tabular-nums">
            {s.totalTokens.toLocaleString()}
          </div>
          <div className="text-[11px] text-neutral-500 mt-1">
            {s.promptTokens.toLocaleString()} in · {s.completionTokens.toLocaleString()} out
          </div>
        </div>

        <div className="rounded-2xl border border-neutral-200 bg-white p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-neutral-500">Estimated Cost</span>
            <Coins className="w-4 h-4 text-[#f58a4f]" />
          </div>
          <div className="font-display text-2xl font-bold text-neutral-950 tabular-nums">
            ${Number(s.estimatedCostUsd).toFixed(4)}
          </div>
          <div className="text-[11px] text-neutral-500 mt-1">Based on configured model rates</div>
        </div>

        <div className="rounded-2xl border border-neutral-200 bg-white p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-neutral-500">Cache Hits</span>
            <Zap className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="font-display text-2xl font-bold text-emerald-700 tabular-nums">
            {s.cacheHits}
          </div>
          <div className="text-[11px] text-neutral-500 mt-1">
            {s.cachedEntriesCount} reusable cached responses
          </div>
        </div>

        <div className="rounded-2xl border border-neutral-200 bg-white p-5">
          <div className="text-xs text-neutral-500 mb-2">Requests &amp; Errors</div>
          <div className="font-display text-2xl font-bold text-neutral-950 tabular-nums">
            {s.totalRequests}
          </div>
          <div className="text-[11px] text-neutral-500 mt-1">{s.errorsCount} failed attempts</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl border border-neutral-200 bg-white p-5">
          <h3 className="font-display text-sm font-bold text-neutral-950 mb-3">
            Usage by Provider
          </h3>
          <div className="space-y-2 text-xs">
            {Object.entries(data.byProvider).length === 0 ? (
              <p className="text-neutral-500">No AI requests recorded yet.</p>
            ) : (
              Object.entries(data.byProvider).map(([slug, st]) => (
                <div
                  key={slug}
                  className="flex items-center justify-between rounded-xl bg-neutral-50 px-3.5 py-2.5"
                >
                  <span className="font-mono font-semibold text-neutral-900">{slug}</span>
                  <span className="text-neutral-600 tabular-nums">
                    {st.requests} req · {st.tokens.toLocaleString()} tokens · ${st.costUsd.toFixed(4)}
                    {st.errors > 0 ? ` · ${st.errors} err` : ''}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-neutral-200 bg-white p-5">
          <h3 className="font-display text-sm font-bold text-neutral-950 mb-3">
            Usage by Task Type
          </h3>
          <div className="space-y-2 text-xs">
            {Object.entries(data.byTask).length === 0 ? (
              <p className="text-neutral-500">No AI tasks executed yet.</p>
            ) : (
              Object.entries(data.byTask).map(([task, st]) => (
                <div
                  key={task}
                  className="flex items-center justify-between rounded-xl bg-neutral-50 px-3.5 py-2.5"
                >
                  <span className="font-mono font-semibold text-neutral-900">{task}</span>
                  <span className="text-neutral-600 tabular-nums">
                    {st.requests} calls · {st.tokens.toLocaleString()} tokens
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-neutral-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-neutral-100">
          <h3 className="font-display text-sm font-bold text-neutral-950">Recent API Logs</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-neutral-100 bg-neutral-50 text-neutral-500">
                <th className="px-4 py-3">Time</th>
                <th className="px-3 py-3">Provider / Model</th>
                <th className="px-3 py-3">Task</th>
                <th className="px-3 py-3">Tokens</th>
                <th className="px-3 py-3">Cost</th>
                <th className="px-3 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {data.recentLogs.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-neutral-500 whitespace-nowrap">
                    {new Date(l.createdAt).toLocaleString()}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[11px]">
                    {l.providerSlug} / {l.model}
                  </td>
                  <td className="px-3 py-2.5">{l.taskType}</td>
                  <td className="px-3 py-2.5 tabular-nums">{l.totalTokens.toLocaleString()}</td>
                  <td className="px-3 py-2.5 tabular-nums">${l.estimatedCostUsd}</td>
                  <td className="px-3 py-2.5">
                    <span
                      className={`font-semibold ${
                        l.status === 'error'
                          ? 'text-red-600'
                          : l.cached
                            ? 'text-emerald-700'
                            : 'text-neutral-800'
                      }`}
                    >
                      {l.cached ? 'cached' : l.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
