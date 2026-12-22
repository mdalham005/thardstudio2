import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  ExternalLink,
  Loader2,
  Monitor,
  MousePointerClick,
  RefreshCw,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../lib/authContext.tsx';
import type { AdAnalyticsResponse } from '../../types/ads.ts';

type RangeOption = '7d' | '30d' | '90d' | 'all';

const RANGE_LABELS: ReadonlyArray<{ id: RangeOption; label: string }> = [
  { id: '7d', label: 'Last 7 days' },
  { id: '30d', label: 'Last 30 days' },
  { id: '90d', label: 'Last 90 days' },
  { id: 'all', label: 'All time' },
];

function formatNumber(n: number): string {
  return n.toLocaleString('en-US');
}

function formatShortDate(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${Number(parts[1])}/${Number(parts[2])}`;
}

export function AdAnalyticsTab() {
  const { authFetch } = useAuth();
  const [range, setRange] = useState<RangeOption>('30d');
  const [data, setData] = useState<AdAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch(`/api/admin/ads/analytics?range=${range}`);
      if (!res.ok) throw new Error('Failed to load ad analytics');
      const json = (await res.json()) as AdAnalyticsResponse;
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load ad analytics');
    } finally {
      setLoading(false);
    }
  }, [authFetch, range]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  useEffect(() => {
    if (!confirmClear) return;
    const t = window.setTimeout(() => setConfirmClear(false), 5000);
    return () => window.clearTimeout(t);
  }, [confirmClear]);

  const handleClear = async () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    setClearing(true);
    setError(null);
    setBanner(null);
    try {
      const res = await authFetch('/api/admin/ads/analytics', { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to reset analytics');
      setConfirmClear(false);
      setBanner('Cleared recorded ad impressions and clicks.');
      await loadAnalytics();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset analytics');
    } finally {
      setClearing(false);
    }
  };

  const totals = data?.totals;
  const maxDayImpressions = Math.max(
    1,
    ...(data?.byDay || []).map((d) => Math.max(d.impressions, d.clicks)),
  );
  const totalDeviceImpressions = Math.max(
    1,
    (totals?.desktopImpressions || 0) + (totals?.mobileImpressions || 0),
  );
  const desktopPct = totals
    ? Math.round((totals.desktopImpressions / totalDeviceImpressions) * 100)
    : 0;
  const mobilePct = totals && totals.impressions > 0 ? 100 - desktopPct : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {RANGE_LABELS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setRange(opt.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                range === opt.id
                  ? 'bg-neutral-950 text-white'
                  : 'bg-white border border-neutral-200 text-neutral-700 hover:bg-neutral-50'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadAnalytics()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-50 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            disabled={clearing || !totals || (totals.impressions === 0 && totals.clicks === 0)}
            onClick={() => void handleClear()}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-40 ${
              confirmClear
                ? 'bg-red-600 text-white hover:bg-red-700'
                : 'border border-neutral-200 bg-white text-neutral-600 hover:text-red-600 hover:bg-red-50'
            }`}
          >
            {clearing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
            <span>{confirmClear ? 'Confirm Reset' : 'Reset Data'}</span>
          </button>
        </div>
      </div>

      {banner && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
          {banner}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-neutral-200 bg-white p-4">
          <div className="text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">
            Impressions
          </div>
          <div className="font-display text-2xl font-bold text-neutral-950 mt-1 tabular-nums">
            {loading && !data ? '—' : formatNumber(totals?.impressions || 0)}
          </div>
          <div className="text-[11px] text-neutral-500 mt-1">
            Counted once per viewable ad slot
          </div>
        </div>

        <div className="rounded-2xl border border-neutral-200 bg-white p-4">
          <div className="text-[11px] font-semibold text-neutral-500 uppercase tracking-wider flex items-center gap-1">
            <MousePointerClick className="w-3.5 h-3.5 text-[#7c3aed]" />
            <span>Clicks</span>
          </div>
          <div className="font-display text-2xl font-bold text-[#7c3aed] mt-1 tabular-nums">
            {loading && !data ? '—' : formatNumber(totals?.clicks || 0)}
          </div>
          <div className="text-[11px] text-neutral-500 mt-1">
            Across {totals?.trackedUnits || 0} tracked unit{totals?.trackedUnits === 1 ? '' : 's'}
          </div>
        </div>

        <div className="rounded-2xl border border-neutral-200 bg-white p-4">
          <div className="text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">
            Overall CTR
          </div>
          <div className="font-display text-2xl font-bold text-emerald-700 mt-1 tabular-nums">
            {loading && !data ? '—' : `${(totals?.ctr || 0).toFixed(2)}%`}
          </div>
          <div className="text-[11px] text-neutral-500 mt-1">
            Clicks divided by impressions
          </div>
        </div>

        <div className="rounded-2xl border border-neutral-200 bg-white p-4 space-y-2">
          <div className="text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">
            Device Split
          </div>
          <div className="flex items-center justify-between text-xs font-semibold text-neutral-800">
            <span className="inline-flex items-center gap-1">
              <Monitor className="w-3.5 h-3.5 text-blue-600" />
              <span>{totals?.impressions ? `${desktopPct}%` : '—'}</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <Smartphone className="w-3.5 h-3.5 text-orange-600" />
              <span>{totals?.impressions ? `${mobilePct}%` : '—'}</span>
            </span>
          </div>
          <div className="h-2 rounded-full bg-neutral-100 overflow-hidden flex">
            {totals && totals.impressions > 0 && (
              <>
                <div className="bg-blue-500 h-full" style={{ width: `${desktopPct}%` }} />
                <div className="bg-orange-400 h-full" style={{ width: `${mobilePct}%` }} />
              </>
            )}
          </div>
        </div>
      </div>

      {/* Daily Trend Bar Chart */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-bold text-neutral-950 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#7c3aed]" />
              <span>Daily Impressions &amp; Clicks</span>
            </h3>
            <p className="text-[11px] text-neutral-500 mt-0.5">
              Hover any day column for exact counts.
            </p>
          </div>
          <div className="flex items-center gap-4 text-[11px] font-semibold text-neutral-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-violet-500" />
              <span>Impressions</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#f58a4f]" />
              <span>Clicks</span>
            </span>
          </div>
        </div>

        {!data || data.byDay.length === 0 ? (
          <div className="py-10 text-center text-xs text-neutral-500">
            No ad events recorded in this period yet.
          </div>
        ) : (
          <div className="overflow-x-auto pb-2">
            <div className="min-w-[420px] h-44 flex items-end gap-1 pt-4 border-b border-neutral-200">
              {data.byDay.map((day) => {
                const impH =
                  day.impressions > 0 ? Math.max(4, Math.round((day.impressions / maxDayImpressions) * 100)) : 0;
                const clkH =
                  day.clicks > 0 ? Math.max(4, Math.round((day.clicks / maxDayImpressions) * 100)) : 0;
                const ctr = day.impressions > 0 ? ((day.clicks / day.impressions) * 100).toFixed(1) : '0.0';
                return (
                  <div
                    key={day.date}
                    title={`${day.date}: ${day.impressions} impressions, ${day.clicks} clicks (${ctr}% CTR)`}
                    className="flex-1 min-w-[8px] h-full flex flex-col justify-end items-center group"
                  >
                    <div className="w-full h-full flex items-end justify-center gap-[2px]">
                      <div
                        className="w-1/2 max-w-[14px] rounded-t-sm bg-violet-500/85 group-hover:bg-violet-600 transition-colors"
                        style={{ height: `${impH}%` }}
                      />
                      <div
                        className="w-1/2 max-w-[14px] rounded-t-sm bg-[#f58a4f]/90 group-hover:bg-[#ea580c] transition-colors"
                        style={{ height: `${clkH}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="min-w-[420px] flex justify-between text-[10px] font-mono text-neutral-400 mt-1.5">
              <span>{formatShortDate(data.byDay[0].date)}</span>
              {data.byDay.length > 2 && (
                <span>{formatShortDate(data.byDay[Math.floor(data.byDay.length / 2)].date)}</span>
              )}
              <span>{formatShortDate(data.byDay[data.byDay.length - 1].date)}</span>
            </div>
          </div>
        )}
      </div>

      {/* Breakdown by Ad Unit */}
      <div className="rounded-2xl border border-neutral-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-neutral-100">
          <h3 className="font-display text-sm font-bold text-neutral-950">
            Performance by Ad Unit
          </h3>
        </div>
        {!data || data.byUnit.length === 0 ? (
          <div className="p-8 text-center text-xs text-neutral-500">
            No ad units configured yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-neutral-50 text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3">Ad Unit</th>
                  <th className="px-4 py-3">Format</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Impressions</th>
                  <th className="px-4 py-3 text-right">Clicks</th>
                  <th className="px-5 py-3 text-right">CTR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {data.byUnit.map((row) => (
                  <tr key={row.key} className="hover:bg-neutral-50/70">
                    <td className="px-5 py-3">
                      <div className="font-semibold text-neutral-950">{row.name}</div>
                      <div className="font-mono text-[10px] text-neutral-500">{row.key}</div>
                    </td>
                    <td className="px-4 py-3 capitalize text-neutral-600">{row.adType}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-md ${
                          row.enabled
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-neutral-100 text-neutral-500 border border-neutral-200'
                        }`}
                      >
                        {row.enabled ? 'Active' : 'Paused'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-neutral-800">
                      {formatNumber(row.impressions)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#7c3aed] font-semibold">
                      {formatNumber(row.clicks)}
                    </td>
                    <td className="px-5 py-3 text-right font-mono tabular-nums font-semibold text-emerald-700">
                      {row.ctr.toFixed(2)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Breakdown by Post / Page */}
      <div className="rounded-2xl border border-neutral-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-neutral-100">
          <h3 className="font-display text-sm font-bold text-neutral-950">
            Performance by Post &amp; Page
          </h3>
        </div>
        {!data || data.byPage.length === 0 ? (
          <div className="p-8 text-center text-xs text-neutral-500">
            No post or page ad activity recorded in this range yet. Visit a live post or page with an active ad unit to start tracking.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-neutral-50 text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3">Post / Page</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3 text-right">Impressions</th>
                  <th className="px-4 py-3 text-right">Clicks</th>
                  <th className="px-5 py-3 text-right">CTR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {data.byPage.map((row) => (
                  <tr key={row.pagePath} className="hover:bg-neutral-50/70">
                    <td className="px-5 py-3 max-w-sm">
                      <div className="font-semibold text-neutral-950 truncate">{row.title}</div>
                      <a
                        href={row.pagePath}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-mono text-[10px] text-[#7c3aed] hover:underline"
                      >
                        <span>{row.pagePath}</span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-md ${
                          row.pageType === 'post'
                            ? 'bg-blue-50 text-blue-700 border border-blue-200'
                            : row.pageType === 'page'
                              ? 'bg-violet-50 text-[#7c3aed] border border-violet-200'
                              : 'bg-neutral-100 text-neutral-600'
                        }`}
                      >
                        {row.pageType}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-neutral-800">
                      {formatNumber(row.impressions)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#7c3aed] font-semibold">
                      {formatNumber(row.clicks)}
                    </td>
                    <td className="px-5 py-3 text-right font-mono tabular-nums font-semibold text-emerald-700">
                      {row.ctr.toFixed(2)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
