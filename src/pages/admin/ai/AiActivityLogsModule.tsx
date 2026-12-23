import { useCallback, useEffect, useState } from 'react';
import { History, RefreshCw } from 'lucide-react';
import { AdminModuleSkeleton } from '../../../components/LoadingSkeleton.tsx';
import { useAuth } from '../../../lib/authContext.tsx';
import type { AiActivityLogItem } from '../../../types/ai.ts';

export function AiActivityLogsModule() {
  const { authFetch } = useAuth();
  const [logs, setLogs] = useState<AiActivityLogItem[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/admin/ai/activity-logs');
      if (res.ok) {
        const d = await res.json();
        setLogs(d.logs || []);
      }
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = logs.filter((l) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return `${l.action} ${l.taskType} ${l.summary} ${l.actorEmail}`.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-neutral-950">
            AI &amp; Security Activity Audit Log
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Immutable audit trail of SEO audits, draft creations, provider key updates, security approvals, and scheduled automation runs.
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

      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Filter logs by action, actor, or summary..."
        className="w-full max-w-md px-3.5 py-2.5 rounded-xl border border-neutral-200 bg-white text-xs"
      />

      {loading ? (
        <AdminModuleSkeleton variant="list" />
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-neutral-200 bg-white p-10 text-center space-y-2">
          <History className="w-7 h-7 text-neutral-400 mx-auto" />
          <div className="text-xs text-neutral-500">No activity logs recorded yet.</div>
        </div>
      ) : (
        <div className="rounded-2xl border border-neutral-200 bg-white divide-y divide-neutral-100">
          {filtered.map((log) => (
            <div key={log.id} className="px-5 py-3.5 flex flex-wrap items-start justify-between gap-4 text-xs">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-neutral-950">{log.action}</span>
                  <span className="text-neutral-400">·</span>
                  <span className="text-neutral-500">{log.actorEmail}</span>
                  {log.tokensUsed > 0 && (
                    <>
                      <span className="text-neutral-400">·</span>
                      <span className="font-mono text-[#7c3aed]">{log.tokensUsed} tokens</span>
                    </>
                  )}
                </div>
                <p className="text-neutral-700">{log.summary}</p>
              </div>
              <span className="font-mono text-[11px] text-neutral-400 shrink-0">
                {new Date(log.createdAt).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
