import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Play,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { AdminModuleSkeleton } from '../../../components/LoadingSkeleton.tsx';
import { useAuth } from '../../../lib/authContext.tsx';
import type { SecurityAlertItem, WebsiteHealthReportItem } from '../../../types/ai.ts';

export function SecurityMonitorModule() {
  const { authFetch } = useAuth();
  const [latest, setLatest] = useState<WebsiteHealthReportItem | null>(null);
  const [alerts, setAlerts] = useState<SecurityAlertItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/admin/ai/health');
      if (!res.ok) throw new Error('Failed to load security status');
      const d = await res.json();
      setLatest(d.latest || null);
      setAlerts(d.alerts || []);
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
      if (!res.ok) throw new Error(d.error || 'Security scan failed');
      setLatest(d.report);
      setAlerts(d.alerts || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Scan error');
    } finally {
      setScanning(false);
    }
  };

  const updateAlertStatus = async (
    id: number,
    status: 'open' | 'acknowledged' | 'resolved',
  ) => {
    setError(null);
    try {
      const res = await authFetch(`/api/admin/ai/security/alerts/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || 'Failed to update security alert');
      setAlerts((prev) => prev.map((a) => (a.id === id ? d.alert : a)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update security alert');
    }
  };

  if (loading) {
    return <AdminModuleSkeleton variant="dashboard" />;
  }

  const secChecks = (latest?.checksJson || []).filter((c) => c.category === 'security');
  const openCount = alerts.filter((a) => a.status === 'open').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-neutral-950">
            Security Monitor &amp; Hardening
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Actual server checks for encryption keys, secrets, HTTP security headers, exposed dotfiles, and RBAC. AI never auto-modifies security config without admin approval.
          </p>
        </div>
        <button
          type="button"
          disabled={scanning}
          onClick={() => void runScan()}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
        >
          {scanning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
          <span>{scanning ? 'Scanning...' : 'Run Security Scan'}</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-neutral-200 bg-white p-5">
          <div className="text-xs text-neutral-500">Security Posture Score</div>
          <div className="font-display text-2xl font-bold text-neutral-950 mt-1 tabular-nums">
            {latest ? `${latest.securityScore}/100` : 'Pending Scan'}
          </div>
        </div>
        <div className="rounded-2xl border border-neutral-200 bg-white p-5">
          <div className="text-xs text-neutral-500">Open Alerts (Admin Review)</div>
          <div className="font-display text-2xl font-bold text-red-600 mt-1 tabular-nums">
            {openCount}
          </div>
        </div>
        <div className="rounded-2xl border border-neutral-200 bg-white p-5">
          <div className="text-xs text-neutral-500">Checks Verified</div>
          <div className="font-display text-2xl font-bold text-neutral-950 mt-1 tabular-nums">
            {secChecks.filter((c) => c.status === 'pass').length} / {secChecks.length}
          </div>
        </div>
      </div>

      {/* Security Alerts */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-3">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-[#f58a4f]" />
          <h3 className="font-display text-sm font-bold text-neutral-950">
            Security Warnings &amp; Approval Queue
          </h3>
        </div>
        {alerts.length === 0 ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-800 inline-flex items-center gap-2 w-full">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>No open security alerts recorded.</span>
          </div>
        ) : (
          <div className="space-y-3">
            {alerts.map((al) => (
              <div
                key={al.id}
                className="rounded-xl border border-neutral-200 p-4 space-y-2 text-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-[11px]">
                      <span
                        className={`uppercase font-bold ${
                          al.severity === 'critical'
                            ? 'text-red-600'
                            : al.severity === 'high'
                              ? 'text-[#f58a4f]'
                              : 'text-amber-700'
                        }`}
                      >
                        {al.severity}
                      </span>
                      <span className="text-neutral-400">·</span>
                      <span className="font-mono text-neutral-500">{al.category}</span>
                      <span className="text-neutral-400">·</span>
                      <span className="capitalize font-semibold text-neutral-700">
                        {al.status}
                      </span>
                    </div>
                    <div className="font-display text-sm font-bold text-neutral-950 mt-0.5">
                      {al.title}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {al.status === 'open' && (
                      <button
                        type="button"
                        onClick={() => void updateAlertStatus(al.id, 'acknowledged')}
                        className="px-3 py-1.5 rounded-xl border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                      >
                        Acknowledge
                      </button>
                    )}
                    {al.status !== 'resolved' && (
                      <button
                        type="button"
                        onClick={() => void updateAlertStatus(al.id, 'resolved')}
                        className="px-3 py-1.5 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 cursor-pointer"
                      >
                        Approve &amp; Resolve
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-neutral-600">{al.description}</p>
                <p className="text-neutral-900 font-medium">
                  Recommended Fix: {al.recommendedFix}
                </p>
                {al.resolvedBy && (
                  <p className="text-[11px] text-neutral-400">
                    Approved by {al.resolvedBy}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Deterministic Security Checks */}
      <div className="rounded-2xl border border-neutral-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-neutral-100">
          <h3 className="font-display text-sm font-bold text-neutral-950">
            Verified Environment &amp; Server Security Checks
          </h3>
        </div>
        <div className="divide-y divide-neutral-100">
          {secChecks.length === 0 ? (
            <div className="p-6 text-xs text-neutral-500">
              Run a security scan above to inspect live headers, dotfiles, and secrets config.
            </div>
          ) : (
            secChecks.map((chk) => (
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
            ))
          )}
        </div>
      </div>
    </div>
  );
}
