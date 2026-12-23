import { useCallback, useEffect, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  FileEdit,
  Filter,
  Flame,
  Lightbulb,
  Loader2,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { AdminModuleSkeleton } from '../../../components/LoadingSkeleton.tsx';
import { useAuth } from '../../../lib/authContext.tsx';
import type {
  AiBlogIdeaItem,
  BlogPostRequirements,
  CompletePostDraftPayload,
} from '../../../types/ai.ts';
import { BlogPostRequirementsPanel } from './BlogPostRequirementsPanel.tsx';
import { BulkScheduleIdeasModal } from './BulkScheduleIdeasModal.tsx';
import { CompletePostPreviewModal } from './CompletePostPreviewModal.tsx';
import { GeneratePostConfirmModal } from './GeneratePostConfirmModal.tsx';

interface LiveTrendItem {
  topic: string;
  source: string;
  isVerifiedTrend: boolean;
  trafficNote: string;
  relevanceScore: number;
  categoryHint: string;
}

export function AiBlogIdeasModule({
  onOpenPostsManager,
}: {
  onOpenPostsManager?: () => void;
}) {
  const { authFetch } = useAuth();
  const [ideas, setIdeas] = useState<AiBlogIdeaItem[]>([]);
  const [trends, setTrends] = useState<LiveTrendItem[]>([]);
  const [count, setCount] = useState(12);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [customCategories, setCustomCategories] = useState<string[]>([]);
  const [showAddCategory, setShowAddCategory] = useState(false);
  const [newCategoryInput, setNewCategoryInput] = useState('');
  const [savingCategories, setSavingCategories] = useState(false);
  const [keywordFilter, setKeywordFilter] = useState('');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [useAi, setUseAi] = useState(true);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [busyIdeaId, setBusyIdeaId] = useState<number | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showRequirements, setShowRequirements] = useState(false);
  const [requirements, setRequirements] = useState<BlogPostRequirements | null>(null);
  const [savingReq, setSavingReq] = useState(false);
  const [reqSavedMsg, setReqSavedMsg] = useState<string | null>(null);
  const [generatingCompleteId, setGeneratingCompleteId] = useState<number | null>(null);
  const [confirmIdea, setConfirmIdea] = useState<AiBlogIdeaItem | null>(null);
  const [lastUsedConfig, setLastUsedConfig] = useState<BlogPostRequirements | null>(null);
  const [previewPost, setPreviewPost] = useState<CompletePostDraftPayload | null>(null);
  const [selectedIdeaIds, setSelectedIdeaIds] = useState<number[]>([]);
  const [bulkScheduleOpen, setBulkScheduleOpen] = useState(false);

  const loadIdeasAndTrends = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (categoryFilter && categoryFilter !== 'all') qs.set('category', categoryFilter);
      if (keywordFilter.trim()) qs.set('keyword', keywordFilter.trim());
      if (favoritesOnly) qs.set('favorites', '1');

      const [ideasRes, trendsRes, reqRes, catsRes] = await Promise.all([
        authFetch(`/api/admin/ai/blog-ideas?${qs.toString()}`),
        authFetch('/api/admin/ai/trends'),
        authFetch('/api/admin/ai/blog-ideas/requirements'),
        authFetch('/api/admin/ai/blog-ideas/categories'),
      ]);
      if (ideasRes.ok) {
        const d = await ideasRes.json();
        setIdeas(d.ideas || []);
      }
      if (trendsRes.ok) {
        const t = await trendsRes.json();
        setTrends(t.trends || []);
      }
      if (reqRes.ok) {
        const r = await reqRes.json();
        if (r.requirements) setRequirements(r.requirements);
      }
      if (catsRes.ok) {
        const c = await catsRes.json();
        if (Array.isArray(c.categories)) setCustomCategories(c.categories);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load blog ideas');
    } finally {
      setLoading(false);
    }
  }, [authFetch, categoryFilter, keywordFilter, favoritesOnly]);

  useEffect(() => {
    void loadIdeasAndTrends();
  }, [loadIdeasAndTrends]);

  const handleGenerate = async () => {
    setGenerating(true);
    setBanner(null);
    setError(null);
    try {
      const res = await authFetch('/api/admin/ai/blog-ideas/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          count,
          category: categoryFilter === 'all' ? undefined : categoryFilter,
          keyword: keywordFilter.trim() || undefined,
          useAi,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Generation failed');
      setIdeas(data.ideas || []);
      setBanner(
        `Generated ${data.newlyCreatedCount} non-duplicate ideas (${data.trendMeta?.verifiedCount ?? 0} verified external trends scanned)${data.aiNote ? `. Note: ${data.aiNote}` : '.'}`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Generation error');
    } finally {
      setGenerating(false);
    }
  };

  const toggleFavorite = async (id: number) => {
    setBusyIdeaId(id);
    try {
      const res = await authFetch(`/api/admin/ai/blog-ideas/${id}/favorite`, {
        method: 'PATCH',
      });
      if (res.ok) {
        const d = await res.json();
        setIdeas((prev) => prev.map((it) => (it.id === id ? d.idea : it)));
      }
    } finally {
      setBusyIdeaId(null);
    }
  };

  const regenerateIdea = async (id: number) => {
    setBusyIdeaId(id);
    try {
      const res = await authFetch(`/api/admin/ai/blog-ideas/${id}/regenerate`, {
        method: 'POST',
      });
      if (res.ok) {
        const d = await res.json();
        setIdeas((prev) => prev.map((it) => (it.id === id ? d.idea : it)));
      }
    } finally {
      setBusyIdeaId(null);
    }
  };

  const convertToDraft = async (id: number, generateFullArticle: boolean) => {
    setBusyIdeaId(id);
    setBanner(null);
    setError(null);
    try {
      const res = await authFetch(`/api/admin/ai/blog-ideas/${id}/convert-draft`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ generateFullArticle }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Draft creation failed');
      setIdeas((prev) =>
        prev.map((it) =>
          it.id === id ? { ...it, status: 'draft_created', draftPostId: data.postId } : it,
        ),
      );
      setBanner(
        `Saved strictly as DRAFT post #${data.postId}: "${data.title}" (never auto-published). Review and edit it in Posts Manager.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Draft conversion error');
    } finally {
      setBusyIdeaId(null);
    }
  };

  const deleteIdea = async (id: number) => {
    setBusyIdeaId(id);
    try {
      const res = await authFetch(`/api/admin/ai/blog-ideas/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setIdeas((prev) => prev.filter((it) => it.id !== id));
      }
    } finally {
      setBusyIdeaId(null);
    }
  };

  const handleSaveRequirements = async (next: BlogPostRequirements) => {
    setSavingReq(true);
    setReqSavedMsg(null);
    setError(null);
    try {
      const res = await authFetch('/api/admin/ai/blog-ideas/requirements', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save requirements');
      setRequirements(data.requirements);
      setReqSavedMsg('Saved for reuse');
      window.setTimeout(() => setReqSavedMsg(null), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save post requirements');
    } finally {
      setSavingReq(false);
    }
  };

  const handleGenerateCompletePost = async (
    ideaId: number,
    overrideConfig?: BlogPostRequirements,
    saveAsDefault?: boolean,
  ) => {
    const activeConfig = overrideConfig || lastUsedConfig || requirements || undefined;
    setGeneratingCompleteId(ideaId);
    setError(null);
    setBanner(null);
    try {
      if (saveAsDefault && overrideConfig) {
        const reqRes = await authFetch('/api/admin/ai/blog-ideas/requirements', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(overrideConfig),
        });
        const reqData = await reqRes.json();
        if (!reqRes.ok) throw new Error(reqData.error || 'Failed to save default requirements');
        setRequirements(reqData.requirements);
        setReqSavedMsg('Saved for reuse');
        window.setTimeout(() => setReqSavedMsg(null), 2500);
      }
      const res = await authFetch(`/api/admin/ai/blog-ideas/${ideaId}/generate-complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(activeConfig ? { requirements: activeConfig } : {}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Complete post generation failed');
      if (activeConfig) setLastUsedConfig(activeConfig);
      setConfirmIdea(null);
      setPreviewPost(data.post);
    } catch (err) {
      setConfirmIdea(null);
      setError(err instanceof Error ? err.message : 'Complete post generation error');
    } finally {
      setGeneratingCompleteId(null);
    }
  };

  const saveCustomCategoriesList = async (nextList: string[]) => {
    setSavingCategories(true);
    setError(null);
    try {
      const res = await authFetch('/api/admin/ai/blog-ideas/categories', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ categories: nextList }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save custom categories');
      const saved = Array.isArray(data.categories) ? data.categories : nextList;
      setCustomCategories(saved);
      return saved as string[];
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save custom categories');
      return null;
    } finally {
      setSavingCategories(false);
    }
  };

  const handleAddCustomCategory = async () => {
    const cleaned = newCategoryInput.replace(/\s+/g, ' ').trim();
    if (!cleaned) return;
    if (cleaned.length > 60) {
      setError('Custom category name must be 60 characters or fewer.');
      return;
    }
    if (cleaned.toLowerCase() === 'all') {
      setError('"All" is reserved for showing all categories.');
      return;
    }
    const existingMatch = categories.find(
      (cat) => cat.toLowerCase() === cleaned.toLowerCase(),
    );
    if (existingMatch) {
      setCategoryFilter(existingMatch);
      setNewCategoryInput('');
      setShowAddCategory(false);
      setBanner(`Selected existing category "${existingMatch}".`);
      return;
    }
    const saved = await saveCustomCategoriesList([...customCategories, cleaned]);
    if (saved) {
      const added = saved.find((c) => c.toLowerCase() === cleaned.toLowerCase()) || cleaned;
      setCategoryFilter(added);
      setNewCategoryInput('');
      setShowAddCategory(false);
      setBanner(`Added custom category "${added}". Click Generate Ideas to create ideas for it.`);
    }
  };

  const handleRemoveCustomCategory = async (target: string) => {
    const nextList = customCategories.filter((c) => c.toLowerCase() !== target.toLowerCase());
    const saved = await saveCustomCategoriesList(nextList);
    if (saved) {
      if (categoryFilter.toLowerCase() === target.toLowerCase()) {
        setCategoryFilter('all');
      }
      setBanner(`Removed custom category "${target}".`);
    }
  };

  const categories = (() => {
    const seen = new Set<string>();
    const merged: string[] = [];
    for (const raw of [
      'Product Design',
      'Productivity',
      'Engineering',
      'Guides',
      ...customCategories,
      ...ideas.map((i) => i.suggestedCategory),
    ]) {
      const cleaned = raw?.trim();
      if (!cleaned) continue;
      const key = cleaned.toLowerCase();
      if (key === 'all' || seen.has(key)) continue;
      seen.add(key);
      merged.push(cleaned);
    }
    return merged;
  })();

  const isSelectedCustom = customCategories.some(
    (c) => c.toLowerCase() === categoryFilter.toLowerCase(),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-neutral-950">
            AI Blog Ideas &amp; Trend Discovery
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Generate 10–30 non-duplicate ideas combining live trend feeds and your app catalog. Drafts never auto-publish.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowRequirements((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
              showRequirements
                ? 'border-[#7c3aed] bg-[#f5f3ff] text-[#6d28d9]'
                : 'border-neutral-200 bg-white text-neutral-800 hover:bg-neutral-50'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>AI Post Requirements</span>
          </button>
          {onOpenPostsManager && (
            <button
              type="button"
              onClick={onOpenPostsManager}
              className="px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-800 hover:bg-neutral-50 cursor-pointer"
            >
              Open Posts Manager
            </button>
          )}
        </div>
      </div>

      {showRequirements && requirements && (
        <BlogPostRequirementsPanel
          requirements={requirements}
          saving={savingReq}
          savedMessage={reqSavedMsg}
          onSave={handleSaveRequirements}
        />
      )}

      {/* Controls */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <div>
            <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
              Idea Count (10–30)
            </label>
            <select
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs bg-white"
            >
              <option value={10}>10 ideas</option>
              <option value={12}>12 ideas</option>
              <option value={18}>18 ideas</option>
              <option value={24}>24 ideas</option>
              <option value={30}>30 ideas</option>
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block text-[11px] font-semibold text-neutral-600">
                Category Filter
              </label>
              <div className="flex items-center gap-2">
                {isSelectedCustom && (
                  <button
                    type="button"
                    disabled={savingCategories}
                    onClick={() => void handleRemoveCustomCategory(categoryFilter)}
                    title={`Remove custom category "${categoryFilter}"`}
                    className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-red-600 hover:text-red-700 disabled:opacity-50 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                    <span>Remove</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setShowAddCategory((prev) => !prev);
                    setError(null);
                  }}
                  className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#7c3aed] hover:text-[#6d28d9] cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>{showAddCategory ? 'Close' : 'Custom'}</span>
                </button>
              </div>
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs bg-white"
            >
              <option value="all">All Categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
              Keyword Filter
            </label>
            <div className="relative">
              <Filter className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={keywordFilter}
                onChange={(e) => setKeywordFilter(e.target.value)}
                placeholder="e.g. habit, sleep, offline"
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-neutral-200 text-xs"
              />
            </div>
          </div>

          <div className="flex items-center gap-4 h-9">
            <label className="inline-flex items-center gap-2 text-xs text-neutral-700 cursor-pointer">
              <input
                type="checkbox"
                checked={favoritesOnly}
                onChange={(e) => setFavoritesOnly(e.target.checked)}
                className="rounded border-neutral-300"
              />
              <span>Favorites</span>
            </label>
            <label className="inline-flex items-center gap-2 text-xs text-neutral-700 cursor-pointer">
              <input
                type="checkbox"
                checked={useAi}
                onChange={(e) => setUseAi(e.target.checked)}
                className="rounded border-neutral-300"
              />
              <span>Use AI</span>
            </label>
          </div>

          <button
            type="button"
            disabled={generating}
            onClick={() => void handleGenerate()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
          >
            {generating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            <span>{generating ? 'Generating...' : 'Generate Ideas'}</span>
          </button>
        </div>

        {/* Inline Custom Category Creator */}
        {showAddCategory && (
          <div className="pt-3 border-t border-neutral-100 flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={newCategoryInput}
              onChange={(e) => setNewCategoryInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleAddCustomCategory();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  setShowAddCategory(false);
                  setNewCategoryInput('');
                }
              }}
              maxLength={60}
              placeholder="Add custom category (e.g. Flutter, AI Tools, UI Patterns)"
              className="flex-1 min-w-[220px] px-3 py-2 rounded-xl border border-neutral-200 text-xs bg-white"
              autoFocus
            />
            <button
              type="button"
              disabled={savingCategories || !newCategoryInput.trim()}
              onClick={() => void handleAddCustomCategory()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#7c3aed] text-white text-xs font-semibold hover:bg-[#6d28d9] disabled:opacity-50 cursor-pointer"
            >
              {savingCategories ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              <span>Add Category</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowAddCategory(false);
                setNewCategoryInput('');
              }}
              className="px-3 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
            >
              Cancel
            </button>
            {customCategories.length > 0 && (
              <div className="w-full flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[10px] font-semibold text-neutral-500 mr-1">Saved custom:</span>
                {customCategories.map((cat) => (
                  <span
                    key={cat}
                    className="inline-flex items-center gap-1 pl-2.5 pr-1 py-0.5 rounded-lg bg-[#f5f3ff] border border-[#ddd6fe] text-[11px] text-[#6d28d9]"
                  >
                    <button
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      className="cursor-pointer hover:underline"
                    >
                      {cat}
                    </button>
                    <button
                      type="button"
                      disabled={savingCategories}
                      onClick={() => void handleRemoveCustomCategory(cat)}
                      aria-label={`Remove ${cat}`}
                      className="p-0.5 rounded hover:bg-[#ede9fe] cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Live Trend Strip */}
        {trends.length > 0 && (
          <div className="pt-3 border-t border-neutral-100">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-neutral-700 mb-2">
              <Flame className="w-3.5 h-3.5 text-[#f58a4f]" />
              <span>Verified Live Trends Detected (Google Trends / Hacker News)</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {trends.slice(0, 8).map((t, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setKeywordFilter(t.topic.split(/\s+/).slice(0, 2).join(' '))}
                  className="px-2.5 py-1 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-[11px] text-neutral-700 cursor-pointer text-left truncate max-w-[260px]"
                  title={`${t.topic} — ${t.source} (${t.trafficNote})`}
                >
                  {t.topic}
                </button>
              ))}
            </div>
          </div>
        )}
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

      {loading ? (
        <AdminModuleSkeleton variant="cards" />
      ) : ideas.length === 0 ? (
        <div className="rounded-2xl border border-neutral-200 bg-white p-10 text-center space-y-2">
          <Lightbulb className="w-7 h-7 text-[#7c3aed] mx-auto" />
          <div className="font-display text-sm font-bold text-neutral-950">
            No blog ideas match the current filter
          </div>
          <p className="text-xs text-neutral-500">
            Click &ldquo;Generate Ideas&rdquo; above to create 10–30 fresh SEO article concepts.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Bulk Selection & Scheduling Toolbar */}
          <div className="rounded-2xl border border-neutral-200 bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-neutral-800">
                {selectedIdeaIds.length > 0
                  ? `${selectedIdeaIds.length} selected (max 15)`
                  : 'Select ideas to bulk generate & schedule'}
              </span>
              <button
                type="button"
                onClick={() =>
                  setSelectedIdeaIds(
                    ideas
                      .filter((i) => i.status === 'idea')
                      .slice(0, 15)
                      .map((i) => i.id),
                  )
                }
                className="px-2.5 py-1 rounded-lg border border-neutral-200 bg-neutral-50 text-[11px] font-semibold text-neutral-700 hover:bg-neutral-100 cursor-pointer"
              >
                Select Unscheduled
              </button>
              <button
                type="button"
                onClick={() =>
                  setSelectedIdeaIds(
                    ideas
                      .filter((i) => i.isFavorite)
                      .slice(0, 15)
                      .map((i) => i.id),
                  )
                }
                className="px-2.5 py-1 rounded-lg border border-neutral-200 bg-neutral-50 text-[11px] font-semibold text-neutral-700 hover:bg-neutral-100 cursor-pointer"
              >
                Select Favorites
              </button>
              {selectedIdeaIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedIdeaIds([])}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-neutral-500 hover:text-neutral-900 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            <button
              type="button"
              disabled={selectedIdeaIds.length === 0}
              onClick={() => setBulkScheduleOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#7c3aed] text-white text-xs font-semibold hover:bg-[#6d28d9] disabled:opacity-40 cursor-pointer"
            >
              <CalendarClock className="w-3.5 h-3.5" />
              <span>Bulk Generate &amp; Schedule ({selectedIdeaIds.length})</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {ideas.map((idea) => {
              const busy = busyIdeaId === idea.id;
              const isSelected = selectedIdeaIds.includes(idea.id);
              return (
                <div
                  key={idea.id}
                  className={`rounded-2xl border bg-white p-5 flex flex-col justify-between gap-4 transition-colors ${
                    isSelected ? 'border-[#7c3aed] bg-[#f5f3ff]/20' : 'border-neutral-200'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          aria-label={`Select idea ${idea.title}`}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedIdeaIds((prev) =>
                                prev.includes(idea.id) || prev.length >= 15
                                  ? prev
                                  : [...prev, idea.id],
                              );
                            } else {
                              setSelectedIdeaIds((prev) => prev.filter((id) => id !== idea.id));
                            }
                          }}
                          className="w-3.5 h-3.5 rounded accent-[#7c3aed] cursor-pointer"
                        />
                        <span className="font-semibold text-[#7c3aed]">{idea.suggestedCategory}</span>
                      <span className="text-neutral-400">·</span>
                      <span className="capitalize text-neutral-600">{idea.searchIntent}</span>
                      <span className="text-neutral-400">·</span>
                      <span
                        className={
                          idea.isVerifiedTrend ? 'text-emerald-700 font-semibold' : 'text-neutral-500'
                        }
                      >
                        {idea.isVerifiedTrend ? 'Verified Trend' : 'Estimated / Catalog Gap'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="font-mono text-xs font-bold text-neutral-900 mr-1">
                        {idea.opportunityScore}
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void toggleFavorite(idea.id)}
                        aria-label="Favorite idea"
                        className="p-1.5 rounded-lg hover:bg-neutral-100 cursor-pointer"
                      >
                        <Star
                          className={`w-4 h-4 ${
                            idea.isFavorite ? 'fill-amber-400 text-amber-500' : 'text-neutral-400'
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  <h3 className="font-display text-sm font-bold text-neutral-950 leading-snug">
                    {idea.title}
                  </h3>

                  <p className="text-xs text-neutral-600">{idea.metaDescription}</p>

                  <div className="rounded-xl bg-neutral-50 p-3 text-[11px] space-y-1">
                    <div>
                      <span className="font-semibold text-neutral-800">Focus Keyword:</span>{' '}
                      <span className="font-mono text-neutral-700">{idea.focusKeyword}</span>
                    </div>
                    <div>
                      <span className="font-semibold text-neutral-800">Slug:</span>{' '}
                      <span className="font-mono text-neutral-600">/blog/{idea.slug}</span>
                    </div>
                    <div>
                      <span className="font-semibold text-neutral-800">Why Publish:</span>{' '}
                      <span className="text-neutral-600">{idea.whyPublish}</span>
                    </div>
                    {idea.headingsJson.length > 0 && (
                      <div>
                        <span className="font-semibold text-neutral-800">Headings:</span>{' '}
                        <span className="text-neutral-600">{idea.headingsJson.join(' → ')}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-neutral-100">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busy || generatingCompleteId === idea.id}
                      onClick={() => setConfirmIdea(idea)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#7c3aed] text-white text-xs font-semibold hover:bg-[#6d28d9] disabled:opacity-50 cursor-pointer"
                    >
                      {generatingCompleteId === idea.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Wand2 className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {generatingCompleteId === idea.id
                          ? 'Generating Post...'
                          : 'Generate Complete Post'}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void convertToDraft(idea.id, false)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-800 hover:bg-neutral-50 disabled:opacity-50 cursor-pointer"
                    >
                      <FileEdit className="w-3.5 h-3.5" />
                      <span>
                        {idea.status === 'published'
                          ? `Published #${idea.draftPostId}`
                          : idea.status === 'draft_created'
                            ? `Draft #${idea.draftPostId}`
                            : 'Convert to Draft'}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void convertToDraft(idea.id, true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
                    >
                      {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                      <span>Full AI Article Draft</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void regenerateIdea(idea.id)}
                      title="Regenerate this idea"
                      className="p-2 rounded-lg hover:bg-neutral-100 text-neutral-500 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void deleteIdea(idea.id)}
                      title="Remove idea"
                      className="p-2 rounded-lg hover:bg-red-50 text-neutral-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
              );
            })}
          </div>
        </div>
      )}

      <GeneratePostConfirmModal
        open={Boolean(confirmIdea)}
        idea={confirmIdea}
        baseRequirements={requirements}
        generating={confirmIdea ? generatingCompleteId === confirmIdea.id : false}
        onClose={() => {
          if (generatingCompleteId === null) setConfirmIdea(null);
        }}
        onConfirm={(cfg, saveAsDefault) => {
          if (confirmIdea) {
            void handleGenerateCompletePost(confirmIdea.id, cfg, saveAsDefault);
          }
        }}
      />

      <CompletePostPreviewModal
        open={Boolean(previewPost)}
        initialPost={previewPost}
        regeneratingFull={previewPost ? generatingCompleteId === previewPost.ideaId : false}
        onClose={() => setPreviewPost(null)}
        onRegenerateFull={async () => {
          if (previewPost) {
            await handleGenerateCompletePost(previewPost.ideaId, lastUsedConfig || undefined);
          }
        }}
        onSavedOrPublished={(result) => {
          setIdeas((prev) =>
            prev.map((it) =>
              it.id === result.ideaId
                ? {
                    ...it,
                    status: result.status === 'published' ? 'published' : 'draft_created',
                    draftPostId: result.postId,
                  }
                : it,
            ),
          );
          setBanner(
            result.status === 'published'
              ? `Published post #${result.postId} "${result.title}" live at /blog/${result.slug}${result.mediaId ? ` (cover saved to Media #${result.mediaId})` : ''}.`
              : `Saved draft post #${result.postId} "${result.title}"${result.mediaId ? ` with cover in Media #${result.mediaId}` : ''}. Review it in Posts Manager anytime.`,
          );
        }}
      />

      <BulkScheduleIdeasModal
        open={bulkScheduleOpen}
        ideas={ideas.filter((i) => selectedIdeaIds.includes(i.id))}
        onClose={() => setBulkScheduleOpen(false)}
        onOpenPostsManager={onOpenPostsManager}
        onCompleted={({ createdCount, failedCount, totalLinksAdded, results }) => {
          const resultMap = new Map(results.map((r) => [r.ideaId, r]));
          setIdeas((prev) =>
            prev.map((it) => {
              const r = resultMap.get(it.id);
              if (!r || r.status === 'failed' || !r.postId) return it;
              return { ...it, status: 'draft_created', draftPostId: r.postId };
            }),
          );
          setSelectedIdeaIds([]);
          setBanner(
            `Bulk generated & queued ${createdCount} post(s)${failedCount ? ` (${failedCount} failed)` : ''} with ${totalLinksAdded} smart internal link${totalLinksAdded === 1 ? '' : 's'} inserted.`,
          );
        }}
      />
    </div>
  );
}
