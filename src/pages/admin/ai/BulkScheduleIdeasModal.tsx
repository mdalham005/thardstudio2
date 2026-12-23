import { useEffect, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Link2,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuth } from '../../../lib/authContext.tsx';
import type {
  AiBlogIdeaItem,
  BulkScheduleIdeasResultItem,
} from '../../../types/ai.ts';
import type { AppItem, CustomPage } from '../../../types/cms.ts';

function defaultTomorrowLocal(): string {
  const d = new Date(Date.now() + 24 * 3_600_000);
  d.setHours(9, 0, 0, 0);
  const offset = d.getTimezoneOffset() * 60_000;
  return new Date(d.getTime() - offset).toISOString().slice(0, 16);
}

const CADENCE_PRESETS = [
  { label: 'Every 12h', hours: 12 },
  { label: 'Daily (24h)', hours: 24 },
  { label: 'Every 2 days (48h)', hours: 48 },
  { label: 'Every 3 days (72h)', hours: 72 },
  { label: 'Weekly (168h)', hours: 168 },
];

export function BulkScheduleIdeasModal({
  open,
  ideas,
  onClose,
  onCompleted,
  onOpenPostsManager,
}: {
  open: boolean;
  ideas: AiBlogIdeaItem[];
  onClose: () => void;
  onCompleted: (summary: {
    createdCount: number;
    failedCount: number;
    totalLinksAdded: number;
    results: BulkScheduleIdeasResultItem[];
  }) => void;
  onOpenPostsManager?: () => void;
}) {
  const { authFetch } = useAuth();
  const [startAt, setStartAt] = useState(defaultTomorrowLocal);
  const [intervalHours, setIntervalHours] = useState(24);
  const [targetStatus, setTargetStatus] = useState<'scheduled' | 'draft'>('scheduled');
  const [pageId, setPageId] = useState<string>('');
  const [linkedAppId, setLinkedAppId] = useState<string>('');
  const [useAi, setUseAi] = useState(true);
  const [autoInternalLinks, setAutoInternalLinks] = useState(true);
  const [pages, setPages] = useState<CustomPage[]>([]);
  const [apps, setApps] = useState<AppItem[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<BulkScheduleIdeasResultItem[] | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setResults(null);
    Promise.all([authFetch('/api/admin/pages'), authFetch('/api/admin/apps')])
      .then(async ([pRes, aRes]) => {
        if (pRes.ok) {
          const pData = await pRes.json();
          if (Array.isArray(pData)) setPages(pData);
        }
        if (aRes.ok) {
          const aData = await aRes.json();
          if (Array.isArray(aData)) setApps(aData);
        }
      })
      .catch(() => {});
  }, [open, authFetch]);

  if (!open) return null;

  const baseMs = new Date(startAt).getTime();
  const validStart = !Number.isNaN(baseMs);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (ideas.length === 0 || submitting) return;
    if (!validStart) {
      setError('Choose a valid starting date and time.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await authFetch('/api/admin/ai/blog-ideas/bulk-schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ideaIds: ideas.map((i) => i.id),
          startAt: new Date(baseMs).toISOString(),
          intervalHours,
          targetStatus,
          pageId: pageId ? Number(pageId) : null,
          linkedAppId: linkedAppId ? Number(linkedAppId) : null,
          useAi,
          autoInternalLinks,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Bulk scheduling failed');
      setResults(data.results || []);
      onCompleted({
        createdCount: data.createdCount || 0,
        failedCount: data.failedCount || 0,
        totalLinksAdded: data.totalLinksAdded || 0,
        results: data.results || [],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bulk scheduling failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-neutral-200 shadow-2xl p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7c3aed]">
              <CalendarClock className="w-4 h-4" />
              <span>AI Bulk Post Scheduler</span>
            </div>
            <h3 className="font-display text-lg font-bold text-neutral-950 mt-0.5">
              Generate &amp; Schedule {ideas.length} Selected Idea{ideas.length === 1 ? '' : 's'}
            </h3>
            <p className="text-xs text-neutral-500 mt-0.5">
              Automatically drafts complete articles using your saved Post Requirements, inserts contextual internal links, and staggers publish dates.
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close bulk schedule modal"
            className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-800 hover:bg-neutral-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
            {error}
          </div>
        )}

        {results ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                Completed batch: {results.filter((r) => r.status !== 'failed').length} post(s) saved
                {results.some((r) => r.status === 'failed')
                  ? `, ${results.filter((r) => r.status === 'failed').length} failed`
                  : ''}
                .
              </span>
            </div>
            <div className="divide-y divide-neutral-100 rounded-xl border border-neutral-200 max-h-72 overflow-y-auto">
              {results.map((item) => (
                <div key={item.ideaId} className="p-3 text-xs flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-neutral-900 truncate">{item.title}</div>
                    <div className="text-[11px] text-neutral-500 flex flex-wrap items-center gap-2 mt-0.5">
                      <span
                        className={`font-semibold uppercase ${
                          item.status === 'scheduled'
                            ? 'text-amber-700'
                            : item.status === 'draft'
                              ? 'text-neutral-600'
                              : 'text-red-600'
                        }`}
                      >
                        {item.status}
                      </span>
                      {item.publishedAt && (
                        <span>{new Date(item.publishedAt).toLocaleString()}</span>
                      )}
                      {item.internalLinksAdded > 0 && (
                        <span className="text-[#7c3aed] font-medium">
                          +{item.internalLinksAdded} internal link{item.internalLinksAdded === 1 ? '' : 's'}
                        </span>
                      )}
                    </div>
                    {item.error && <div className="text-[11px] text-red-600 mt-0.5">{item.error}</div>}
                  </div>
                  {item.postId && (
                    <span className="font-mono text-[11px] text-neutral-500 shrink-0">
                      Post #{item.postId}
                    </span>
                  )}
                </div>
              ))}
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              {onOpenPostsManager && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenPostsManager();
                  }}
                  className="px-4 py-2 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 cursor-pointer"
                >
                  Review in Posts Manager
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-800 hover:bg-neutral-50 cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  First Post Start Date &amp; Time
                </label>
                <input
                  type="datetime-local"
                  required
                  value={startAt}
                  onChange={(e) => setStartAt(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Stagger Interval (Hours)
                </label>
                <div className="flex gap-2">
                  <select
                    value={CADENCE_PRESETS.some((p) => p.hours === intervalHours) ? intervalHours : 'custom'}
                    onChange={(e) => {
                      if (e.target.value !== 'custom') setIntervalHours(Number(e.target.value));
                    }}
                    className="flex-1 px-3 py-2 rounded-xl border border-neutral-200 text-xs bg-white"
                  >
                    {CADENCE_PRESETS.map((p) => (
                      <option key={p.hours} value={p.hours}>
                        {p.label}
                      </option>
                    ))}
                    <option value="custom">Custom hours</option>
                  </select>
                  <input
                    type="number"
                    min={1}
                    max={720}
                    value={intervalHours}
                    onChange={(e) => setIntervalHours(Math.max(1, Math.min(720, Number(e.target.value) || 24)))}
                    aria-label="Interval hours"
                    className="w-20 px-2.5 py-2 rounded-xl border border-neutral-200 text-xs tabular-nums"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Queue Status
                </label>
                <select
                  value={targetStatus}
                  onChange={(e) => setTargetStatus(e.target.value as 'scheduled' | 'draft')}
                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs bg-white"
                >
                  <option value="scheduled">Scheduled (auto-goes live on date)</option>
                  <option value="draft">Drafts (hold for manual review)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Publish Under
                </label>
                <select
                  value={pageId}
                  onChange={(e) => setPageId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs bg-white"
                >
                  <option value="">Main Blog (/blog)</option>
                  {pages.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title} (/{p.slug})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Link App (optional)
                </label>
                <select
                  value={linkedAppId}
                  onChange={(e) => setLinkedAppId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs bg-white"
                >
                  <option value="">None</option>
                  {apps.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-5 rounded-xl bg-neutral-50 border border-neutral-200 px-4 py-3 text-xs">
              <label className="inline-flex items-center gap-2 text-neutral-800 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={useAi}
                  onChange={(e) => setUseAi(e.target.checked)}
                  className="accent-[#7c3aed]"
                />
                <Sparkles className="w-3.5 h-3.5 text-[#7c3aed]" />
                <span>Generate prose with AI Writer (off = instant local templates)</span>
              </label>
              <label className="inline-flex items-center gap-2 text-neutral-800 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoInternalLinks}
                  onChange={(e) => setAutoInternalLinks(e.target.checked)}
                  className="accent-[#7c3aed]"
                />
                <Link2 className="w-3.5 h-3.5 text-[#7c3aed]" />
                <span>Auto-insert relevant internal links</span>
              </label>
            </div>

            {/* Schedule Preview */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-neutral-600">
                Staggered Queue Preview ({ideas.length} post{ideas.length === 1 ? '' : 's'})
              </div>
              <div className="max-h-44 overflow-y-auto divide-y divide-neutral-100 rounded-xl border border-neutral-200 bg-neutral-50/50">
                {ideas.map((idea, idx) => {
                  const slotTime = validStart
                    ? new Date(baseMs + idx * intervalHours * 3_600_000).toLocaleString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : '—';
                  return (
                    <div key={idea.id} className="px-3 py-2 text-xs flex items-center justify-between gap-3">
                      <span className="truncate font-medium text-neutral-800">
                        {idx + 1}. {idea.title}
                      </span>
                      <span className="font-mono text-[11px] text-[#7c3aed] shrink-0">{slotTime}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
              >
                {submitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CalendarClock className="w-3.5 h-3.5" />
                )}
                <span>
                  {submitting
                    ? `Scheduling ${ideas.length} post${ideas.length === 1 ? '' : 's'}...`
                    : targetStatus === 'scheduled'
                      ? `Generate & Schedule (${ideas.length})`
                      : `Generate Drafts (${ideas.length})`}
                </span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
