import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  Sparkles,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../../lib/authContext.tsx';
import type { AiRecommendationItem } from '../../../types/ai.ts';

export function AiRecommendationsModule() {
  const { authFetch } = useAuth();
  const [items, setItems] = useState<AiRecommendationItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<'pending' | 'in_progress' | 'completed' | 'dismissed' | 'all'>('pending');
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const normalizeStatus = (s: AiRecommendationItem['status']): 'pending' | 'in_progress' | 'completed' | 'dismissed' => {
    if (s === 'open') return 'pending';
    if (s === 'applied') return 'completed';
    return s;
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/admin/ai/recommendations');
      if (!res.ok) throw new Error('Failed to load recommendations');
      const d = await res.json();
      setItems(d.recommendations || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Load error');
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void load();
  }, [load]);

  const generate = async () => {
    setGenerating(true);
    setError(null);
    try {
      const res = await authFetch('/api/admin/ai/recommendations/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ useAi: true }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Failed to generate recommendations');
      setItems(d.recommendations || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Generation failed');
    } finally {
      setGenerating(false);
    }
  };

  const setStatus = async (id: number, status: 'pending' | 'in_progress' | 'completed' | 'dismissed') => {
    setError(null);
    try {
      const res = await authFetch(`/api/admin/ai/recommendations/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || 'Failed to update recommendation status');
      setItems((prev) => prev.map((it) => (it.id === id ? d.recommendation : it)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update recommendation status');
    }
  };

  const visible = items.filter((it) => statusFilter === 'all' || normalizeStatus(it.status) === statusFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-neutral-950">
            AI Content &amp; Growth Recommendations
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Actionable opportunities for what to publish next, posts to refresh, internal links, and content gaps.
          </p>
        </div>
        <button
          type="button"
          disabled={generating}
          onClick={() => void generate()}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
        >
          {generating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
          <span>{generating ? 'Analyzing Site...' : 'Refresh Recommendations'}</span>
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {(['pending', 'in_progress', 'completed', 'dismissed', 'all'] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatusFilter(s)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
              statusFilter === s
                ? 'bg-neutral-950 text-white'
                : 'bg-white border border-neutral-200 text-neutral-700 hover:bg-neutral-50'
            }`}
          >
            {s === 'in_progress' ? 'In Progress' : s.charAt(0).toUpperCase() + s.slice(1)}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-3 animate-pulse">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-32 rounded-2xl bg-neutral-200/60" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-2xl border border-neutral-200 bg-white p-10 text-center space-y-2">
          <TrendingUp className="w-7 h-7 text-[#f58a4f] mx-auto" />
          <div className="font-display text-sm font-bold text-neutral-950">
            No recommendations in &ldquo;{statusFilter.replace('_', ' ')}&rdquo;
          </div>
          <p className="text-xs text-neutral-500">
            Click &ldquo;Refresh Recommendations&rdquo; to scan your SEO audit, posts, apps, and live trends.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visible.map((rec) => {
            const norm = normalizeStatus(rec.status);
            return (
            <div key={rec.id} className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="uppercase font-bold text-[#7c3aed]">
                      {rec.category.replace('_', ' ')}
                    </span>
                    <span className="text-neutral-300">·</span>
                    <span
                      className={`uppercase font-bold ${
                        rec.priority === 'critical'
                          ? 'text-red-600'
                          : rec.priority === 'high'
                            ? 'text-[#f58a4f]'
                            : 'text-neutral-600'
                      }`}
                    >
                      {rec.priority} priority
                    </span>
                    <span className="text-neutral-300">·</span>
                    <span className="text-neutral-500">Source: {rec.source}</span>
                    <span className="text-neutral-300">·</span>
                    <span className="uppercase font-semibold text-neutral-600">{norm.replace('_', ' ')}</span>
                  </div>
                  <h3 className="font-display text-sm font-bold text-neutral-950">
                    {rec.title}
                  </h3>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {norm !== 'in_progress' && norm !== 'completed' && (
                    <button
                      type="button"
                      onClick={() => void setStatus(rec.id, 'in_progress')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold hover:bg-amber-100 cursor-pointer"
                    >
                      <span>Start</span>
                    </button>
                  )}
                  {norm !== 'completed' && (
                    <button
                      type="button"
                      onClick={() => void setStatus(rec.id, 'completed')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold hover:bg-emerald-100 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Complete</span>
                    </button>
                  )}
                  {norm !== 'dismissed' && (
                    <button
                      type="button"
                      onClick={() => void setStatus(rec.id, 'dismissed')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-neutral-200 text-neutral-600 text-xs font-semibold hover:bg-neutral-50 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Dismiss</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div className="rounded-xl bg-neutral-50 p-3">
                  <div className="font-semibold text-neutral-800 mb-1">Reason</div>
                  <div className="text-neutral-600">{rec.reason}</div>
                </div>
                <div className="rounded-xl bg-neutral-50 p-3">
                  <div className="font-semibold text-neutral-800 mb-1">Potential SEO Benefit</div>
                  <div className="text-neutral-600">{rec.seoBenefit}</div>
                </div>
                <div className="rounded-xl bg-neutral-50 p-3">
                  <div className="font-semibold text-neutral-800 mb-1">Suggested Action</div>
                  <div className="text-neutral-700">{rec.suggestedAction}</div>
                </div>
              </div>

              {(rec.keywordsJson.length > 0 || rec.relatedContentJson.length > 0) && (
                <div className="flex flex-wrap items-center gap-4 text-[11px] text-neutral-600 pt-1">
                  {rec.keywordsJson.length > 0 && (
                    <div>
                      <span className="font-semibold text-neutral-800">Keywords:</span>{' '}
                      <span className="font-mono">{rec.keywordsJson.join(', ')}</span>
                    </div>
                  )}
                  {rec.relatedContentJson.length > 0 && (
                    <div>
                      <span className="font-semibold text-neutral-800">Related:</span>{' '}
                      {rec.relatedContentJson.map((c) => `${c.title} (${c.url})`).join(' · ')}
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
