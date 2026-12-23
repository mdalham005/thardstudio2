import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Link2,
  Loader2,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../lib/authContext.tsx';
import type {
  ApplyInternalLinksResult,
  InternalLinkSuggestion,
} from '../types/ai.ts';

export function InternalLinkAssistantPanel({
  postId,
  title,
  slug,
  category,
  focusKeyword,
  serializedContent,
  onContentUpdated,
}: {
  postId?: number | null;
  title: string;
  slug: string;
  category: string;
  focusKeyword: string;
  serializedContent: string;
  onContentUpdated: (updatedSerializedContent: string) => void;
}) {
  const { authFetch } = useAuth();
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [useAi, setUseAi] = useState(false);
  const [suggestions, setSuggestions] = useState<InternalLinkSuggestion[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [anchors, setAnchors] = useState<Record<string, string>>({});
  const [existingCount, setExistingCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [hasAnalyzed, setHasAnalyzed] = useState(false);

  const analyzeLinks = useCallback(
    async (withAi: boolean) => {
      setLoading(true);
      setError(null);
      setStatusNote(null);
      try {
        const res = await authFetch('/api/admin/ai/internal-links/suggest', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            postId: postId ?? null,
            title,
            slug,
            category,
            focusKeyword,
            rawContent: serializedContent,
            limit: 8,
            useAi: withAi,
            includeAlreadyLinked: false,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to analyze internal links');
        const nextList: InternalLinkSuggestion[] = Array.isArray(data.suggestions)
          ? data.suggestions
          : [];
        setSuggestions(nextList);
        setExistingCount(Number(data.existingLinksCount) || 0);
        setAnchors(
          Object.fromEntries(nextList.map((s) => [s.id, s.suggestedAnchor])),
        );
        setSelectedIds(
          new Set(nextList.filter((s) => s.score >= 45).slice(0, 3).map((s) => s.id)),
        );
        setHasAnalyzed(true);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Analysis failed');
      } finally {
        setLoading(false);
      }
    },
    [authFetch, postId, title, slug, category, focusKeyword, serializedContent],
  );

  useEffect(() => {
    setHasAnalyzed(false);
    setSuggestions([]);
    setSelectedIds(new Set());
    setStatusNote(null);
  }, [postId]);

  const applyLinks = async (items: InternalLinkSuggestion[]) => {
    if (items.length === 0 || applying) return;
    setApplying(true);
    setError(null);
    setStatusNote(null);
    try {
      const res = await authFetch('/api/admin/ai/internal-links/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          postId: postId ?? null,
          rawContent: serializedContent,
          saveToPost: false,
          links: items.map((s) => ({
            url: s.url,
            anchorText: (anchors[s.id] || s.suggestedAnchor).trim() || s.title,
            sentence: s.suggestedSentence,
            blockId: s.matchedBlockId,
          })),
        }),
      });
      const data = (await res.json()) as ApplyInternalLinksResult & { error?: string };
      if (!res.ok) throw new Error(data.error || 'Failed to insert internal links');

      if (data.addedCount > 0) {
        onContentUpdated(data.updatedContent);
        const appliedUrls = new Set(data.appliedLinks.map((l) => l.url));
        setSuggestions((prev) => prev.filter((s) => !appliedUrls.has(s.url)));
        setSelectedIds(new Set());
        setExistingCount((prev) => prev + data.addedCount);
        const inlineCount = data.appliedLinks.filter((l) => l.mode === 'inline').length;
        const ctxCount = data.appliedLinks.filter((l) => l.mode === 'contextual').length;
        setStatusNote(
          `Inserted ${data.addedCount} link${data.addedCount === 1 ? '' : 's'} into post blocks (${inlineCount} inline anchor${inlineCount === 1 ? '' : 's'}, ${ctxCount} contextual sentence${ctxCount === 1 ? '' : 's'}). Click Update / Save Post to persist.`,
        );
      } else {
        setStatusNote('Selected URLs were already linked inside this article.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Insert failed');
    } finally {
      setApplying(false);
    }
  };

  const toggleItem = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Link2 className="w-4 h-4 text-[#7c3aed]" />
            <h3 className="font-display text-base font-bold text-neutral-950">
              Smart Internal Link Suggestions
            </h3>
            {hasAnalyzed && (
              <span className="font-mono text-[11px] text-neutral-500">
                {existingCount} existing link{existingCount === 1 ? '' : 's'} detected
              </span>
            )}
          </div>
          <p className="text-xs text-neutral-500 mt-0.5">
            Find relevant apps, guides, and pages missing from this article and weave links cleanly into matching content blocks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 text-xs text-neutral-700 cursor-pointer px-2.5 py-1.5 rounded-xl border border-neutral-200 bg-neutral-50">
            <input
              type="checkbox"
              checked={useAi}
              onChange={(e) => setUseAi(e.target.checked)}
              className="accent-[#7c3aed]"
            />
            <Sparkles className="w-3.5 h-3.5 text-[#7c3aed]" />
            <span>AI Anchors</span>
          </label>
          <button
            type="button"
            disabled={loading}
            onClick={() => void analyzeLinks(useAi)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
          >
            {loading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            <span>{loading ? 'Scanning...' : hasAnalyzed ? 'Refresh Suggestions' : 'Suggest Internal Links'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
          {error}
        </div>
      )}

      {statusNote && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{statusNote}</span>
        </div>
      )}

      {hasAnalyzed && suggestions.length === 0 && (
        <div className="rounded-xl border border-dashed border-neutral-200 bg-neutral-50 px-4 py-4 text-xs text-neutral-600 text-center">
          No additional unlinked internal targets matched right now — your article already covers the closest related links.
        </div>
      )}

      {suggestions.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-neutral-600 font-medium">
              {selectedIds.size} of {suggestions.length} selected
            </span>
            <button
              type="button"
              disabled={applying || selectedIds.size === 0}
              onClick={() => void applyLinks(suggestions.filter((s) => selectedIds.has(s.id)))}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#7c3aed] text-white text-xs font-semibold hover:bg-[#6d28d9] disabled:opacity-50 cursor-pointer"
            >
              {applying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Link2 className="w-3.5 h-3.5" />}
              <span>Insert Selected ({selectedIds.size})</span>
            </button>
          </div>

          <div className="divide-y divide-neutral-100 rounded-xl border border-neutral-200">
            {suggestions.map((item) => {
              const checked = selectedIds.has(item.id);
              return (
                <div key={item.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleItem(item.id)}
                      aria-label={`Select link ${item.title}`}
                      className="mt-1 accent-[#7c3aed] cursor-pointer"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-[#7c3aed] uppercase text-[10px]">
                          {item.targetType === 'blog_post'
                            ? 'Post'
                            : item.targetType === 'app'
                              ? 'App'
                              : 'Page'}
                        </span>
                        <span className="font-semibold text-neutral-950 truncate">
                          {item.title}
                        </span>
                        <span className="font-mono text-[11px] text-neutral-500">
                          {item.url}
                        </span>
                        <span className="font-mono text-[11px] font-bold text-emerald-700">
                          Score {item.score}
                        </span>
                        {item.inlineAnchorMatch && (
                          <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                            Inline match
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-neutral-600">
                        {item.reason}
                        {item.matchedBlockHeading ? ` · Section: "${item.matchedBlockHeading}"` : ''}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <span className="text-[11px] text-neutral-500">Anchor:</span>
                        <input
                          type="text"
                          value={anchors[item.id] ?? item.suggestedAnchor}
                          onChange={(e) =>
                            setAnchors((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          aria-label={`Anchor text for ${item.title}`}
                          className="flex-1 min-w-[160px] max-w-xs px-2.5 py-1 rounded-lg border border-neutral-200 text-[11px]"
                        />
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={applying}
                    onClick={() => void applyLinks([item])}
                    className="self-end sm:self-center shrink-0 px-3 py-1.5 rounded-lg border border-neutral-200 bg-white text-[11px] font-semibold text-neutral-800 hover:bg-neutral-50 disabled:opacity-50 cursor-pointer"
                  >
                    Insert
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
