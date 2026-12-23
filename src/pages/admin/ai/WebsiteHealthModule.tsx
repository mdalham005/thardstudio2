import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Play,
  XCircle,
} from 'lucide-react';
import { AdminModuleSkeleton } from '../../../components/LoadingSkeleton.tsx';
import { useAuth } from '../../../lib/authContext.tsx';
import type { WebsiteHealthReportItem } from '../../../types/ai.ts';

export function WebsiteHealthModule() {
  const { authFetch } = useAuth();
  const [latest, setLatest] = useState<WebsiteHealthReportItem | null>(null);
  const [history, setHistory] = useState<WebsiteHealthReportItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/admin/ai/health');
      if (!res.ok) throw new Error('Failed to load health history');
      const d = await res.json();
      setLatest(d.latest || null);
      setHistory(d.history || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Load failed');
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void load();
  }, [load]);

  const runScan = async () => {
    setScanning(true);
    setError(null);
    try {
      const res = await authFetch('/api/admin/ai/health/scan', { method: 'POST' });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Health check failed');
      setLatest(d.report);
      setHistory((prev) => [d.report, ...prev].slice(0, 20));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Scan error');
    } finally {
      setScanning(false);
    }
  };

  if (loading) {
    return <AdminModuleSkeleton variant="dashboard" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-neutral-950">
            Website Health Monitor
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Live availability probes, database latency, internal broken link detection, viewport, and manifest diagnostics.
          </p>
        </div>
        <button
          type="button"
          disabled={scanning}
          onClick={() => void runScan()}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
        >
          {scanning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
          <span>{scanning ? 'Running Live Probes...' : 'Run Health Check'}</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {!latest ? (
        <div className="rounded-2xl border border-neutral-200 bg-white p-10 text-center space-y-2">
          <Activity className="w-8 h-8 text-emerald-600 mx-auto" />
          <div className="font-display text-sm font-bold text-neutral-950">
            No health report recorded yet
          </div>
          <p className="text-xs text-neutral-500">
            Click &ldquo;Run Health Check&rdquo; to execute real availability, link, and database checks.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
            <div className="rounded-2xl border border-neutral-200 bg-white p-4">
              <div className="text-xs text-neutral-500">Health Score</div>
              <div className="font-display text-2xl font-bold text-neutral-950 mt-1 tabular-nums">
                {latest.healthScore}/100
              </div>
            </div>
            <div className="rounded-2xl border border-neutral-200 bg-white p-4">
              <div className="text-xs text-neutral-500">Avg HTTP Response</div>
              <div className="font-display text-2xl font-bold text-neutral-950 mt-1 tabular-nums">
                {latest.avgResponseMs} ms
              </div>
            </div>
            <div className="rounded-2xl border border-neutral-200 bg-white p-4">
              <div className="text-xs text-neutral-500">DB Latency</div>
              <div className="font-display text-2xl font-bold text-neutral-950 mt-1 tabular-nums">
                {latest.dbLatencyMs} ms
              </div>
            </div>
            <div className="rounded-2xl border border-neutral-200 bg-white p-4">
              <div className="text-xs text-neutral-500">Broken Internal Links</div>
              <div className="font-display text-2xl font-bold text-neutral-950 mt-1 tabular-nums">
                {latest.brokenLinksCount}
              </div>
            </div>
            <div className="rounded-2xl border border-neutral-200 bg-white p-4">
              <div className="text-xs text-neutral-500">HTTP Errors</div>
              <div className="font-display text-2xl font-bold text-neutral-950 mt-1 tabular-nums">
                {latest.httpErrorsCount}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-neutral-200 bg-white overflow-hidden">
            <div className="px-5 py-4 border-b border-neutral-100">
              <h3 className="font-display text-sm font-bold text-neutral-950">
                Diagnostic Checks
              </h3>
            </div>
            <div className="divide-y divide-neutral-100">
              {latest.checksJson
                .filter((c) => c.category === 'health')
                .map((chk) => (
                  <div key={chk.id} className="px-5 py-4 flex items-start justify-between gap-4 text-xs">
                    <div className="flex items-start gap-3">
                      {chk.status === 'pass' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                      ) : chk.status === 'warn' ? (
                        <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                      ) : (
                        <XCircle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
                      )}
                      <div>
                        <div className="font-semibold text-neutral-950">{chk.name}</div>
                        <p className="text-neutral-600 mt-0.5">{chk.detail}</p>
                        {chk.recommendedFix && (
                          <p className="text-neutral-800 font-medium mt-1">
                            Fix: {chk.recommendedFix}
                          </p>
                        )}
                      </div>
                    </div>
                    {chk.metric && (
                      <span className="font-mono text-xs text-neutral-500 shrink-0">
                        {chk.metric}
                      </span>
                    )}
                  </div>
                ))}
            </div>
          </div>

          {history.length > 1 && (
            <div className="rounded-2xl border border-neutral-200 bg-white p-5">
              <h3 className="font-display text-sm font-bold text-neutral-950 mb-3">
                Historical Health Reports
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-neutral-100 text-neutral-500">
                      <th className="py-2 pr-4">Timestamp</th>
                      <th className="py-2 pr-4">Health</th>
                      <th className="py-2 pr-4">Security</th>
                      <th className="py-2 pr-4">Avg HTTP</th>
                      <th className="py-2">Broken Links</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {history.map((h) => (
                      <tr key={h.id}>
                        <td className="py-2 pr-4 font-mono text-[11px] text-neutral-600">
                          {new Date(h.createdAt).toLocaleString()}
                        </td>
                        <td className="py-2 pr-4 font-bold">{h.healthScore}/100</td>
                        <td className="py-2 pr-4 font-bold">{h.securityScore}/100</td>
                        <td className="py-2 pr-4">{h.avgResponseMs} ms</td>
                        <td className="py-2">{h.brokenLinksCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
