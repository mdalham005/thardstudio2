import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Link2,
  Loader2,
  Megaphone,
  Monitor,
  Play,
  RefreshCw,
  Search,
  Smartphone,
  Sparkles,
  Tablet,
  Trash2,
} from 'lucide-react';
import { copyTextToClipboard } from '../../../components/CopyableBlocks.tsx';
import { useAuth } from '../../../lib/authContext.tsx';
import type { AdUnitItem } from '../../../types/ads.ts';
import type {
  AiProviderItem,
  AiTaskItem,
  BacklinkCandidatePost,
  GeneratedArticleSection,
  WriterSeoSuggestions,
} from '../../../types/ai.ts';

interface SectionPlanItem {
  key: string;
  label: string;
  kind: 'intro' | 'section' | 'conclusion' | 'faq' | 'custom';
  heading: string;
  enabled: boolean;
}

const DEFAULT_PLAN: SectionPlanItem[] = [
  { key: 'intro', label: 'Introduction', kind: 'intro', heading: '', enabled: true },
  { key: 'sec_1', label: 'Core Concept & Why It Matters', kind: 'section', heading: '', enabled: true },
  { key: 'sec_2', label: 'Practical Step-by-Step Guide', kind: 'section', heading: '', enabled: true },
  { key: 'sec_3', label: 'Best Practices & Common Pitfalls', kind: 'section', heading: '', enabled: true },
  { key: 'faq', label: 'FAQ Section (Schema-Ready)', kind: 'faq', heading: 'Frequently Asked Questions', enabled: true },
  { key: 'conclusion', label: 'Conclusion & Key Takeaways', kind: 'conclusion', heading: 'Key takeaways', enabled: true },
];

export function AiBlogWriterPanel({
  onOpenPostInEditor,
}: {
  onOpenPostInEditor?: (postId: number) => void;
}) {
  const { authFetch } = useAuth();
  const [providers, setProviders] = useState<AiProviderItem[]>([]);
  const [topic, setTopic] = useState('');
  const [prompt, setPrompt] = useState('');
  const [category, setCategory] = useState('Guides');
  const [targetAudience, setTargetAudience] = useState('');
  const [tone, setTone] = useState('Clear, practical, and editorial');
  const [focusKeyword, setFocusKeyword] = useState('');
  const [secondaryKeywords, setSecondaryKeywords] = useState('');
  const [articleLength, setArticleLength] = useState<'short' | 'medium' | 'long'>('medium');
  const [providerSlug, setProviderSlug] = useState('gemini');
  const [sectionPlan, setSectionPlan] = useState<SectionPlanItem[]>(DEFAULT_PLAN);

  // Approval gate state
  const [task, setTask] = useState<AiTaskItem | null>(null);
  const [originalPrompt, setOriginalPrompt] = useState('');
  const [optimizedPrompt, setOptimizedPrompt] = useState('');
  const [promptApproved, setPromptApproved] = useState(false);

  // Centralized Ads Controller state (zero raw ad code emitted by AI)
  const [adUnits, setAdUnits] = useState<AdUnitItem[]>([]);
  const [adShowAds, setAdShowAds] = useState(true);
  const [adShowAutoAds, setAdShowAutoAds] = useState(true);
  const [adSlotCount, setAdSlotCount] = useState<0 | 1 | 2 | 3>(0);
  const [adUnitKey, setAdUnitKey] = useState('');

  // Related Post Backlinks Controller state (supports multiple existing blog links)
  const [includeBacklinks, setIncludeBacklinks] = useState(true);
  const [backlinkMode, setBacklinkMode] = useState<'auto' | 'manual'>('auto');
  const [backlinkCount, setBacklinkCount] = useState(2);
  const [selectedBacklinkIds, setSelectedBacklinkIds] = useState<number[]>([]);
  const [backlinkCandidates, setBacklinkCandidates] = useState<BacklinkCandidatePost[]>([]);
  const [loadingBacklinks, setLoadingBacklinks] = useState(false);
  const [backlinkSearch, setBacklinkSearch] = useState('');

  // Generated article state
  const [sections, setSections] = useState<GeneratedArticleSection[]>([]);
  const [seo, setSeo] = useState<WriterSeoSuggestions | null>(null);
  const [draftPostId, setDraftPostId] = useState<number | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [showPreview, setShowPreview] = useState(false);

  const [optimizing, setOptimizing] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [actingKey, setActingKey] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadProviders = useCallback(async () => {
    try {
      const res = await authFetch('/api/admin/ai/providers');
      if (res.ok) {
        const d = await res.json();
        const enabled = (d.providers || []).filter((p: AiProviderItem) => p.enabled);
        setProviders(enabled);
        if (enabled.length > 0 && d.settings?.defaultProviderSlug) {
          setProviderSlug(d.settings.defaultProviderSlug);
        }
      }
    } catch {
      // Non-admin editors can still use default server routing
    }
  }, [authFetch]);

  const loadAdUnits = useCallback(async () => {
    try {
      const res = await authFetch('/api/admin/ads');
      if (res.ok) {
        const d = await res.json();
        setAdUnits(Array.isArray(d.ads) ? d.ads : []);
      }
    } catch {
      // Ads Manager may be restricted or unavailable
    }
  }, [authFetch]);

  useEffect(() => {
    void loadProviders();
    void loadAdUnits();
  }, [loadProviders, loadAdUnits]);

  useEffect(() => {
    const onAdsUpdated = () => void loadAdUnits();
    window.addEventListener('thard-ads-updated', onAdsUpdated);
    return () => window.removeEventListener('thard-ads-updated', onAdsUpdated);
  }, [loadAdUnits]);

  const loadBacklinkCandidates = useCallback(async () => {
    setLoadingBacklinks(true);
    try {
      const qs = new URLSearchParams();
      if (topic.trim()) qs.set('topic', topic.trim());
      if (category.trim()) qs.set('category', category.trim());
      if (focusKeyword.trim()) qs.set('keyword', focusKeyword.trim());
      if (draftPostId) qs.set('excludePostId', String(draftPostId));
      const res = await authFetch(`/api/admin/ai/backlink-candidates?${qs.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setBacklinkCandidates(Array.isArray(data.candidates) ? data.candidates : []);
      }
    } catch {
      // Ignore transient errors
    } finally {
      setLoadingBacklinks(false);
    }
  }, [authFetch, topic, category, focusKeyword, draftPostId]);

  useEffect(() => {
    if (task) {
      void loadBacklinkCandidates();
    }
  }, [task, loadBacklinkCandidates]);

  const filteredBacklinkCandidates = useMemo(() => {
    const q = backlinkSearch.trim().toLowerCase();
    if (!q) return backlinkCandidates;
    return backlinkCandidates.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        c.url.toLowerCase().includes(q),
    );
  }, [backlinkCandidates, backlinkSearch]);

  const toggleBacklinkCandidate = (postId: number) => {
    setBacklinkMode('manual');
    setSelectedBacklinkIds((prev) =>
      prev.includes(postId)
        ? prev.filter((id) => id !== postId)
        : [...prev, postId].slice(0, 8),
    );
  };

  const copyText = (text: string, label: string) => {
    setError(null);
    void copyTextToClipboard(text).then((ok) => {
      if (ok) {
        setStatusNote(`Copied ${label} to clipboard.`);
      } else {
        setError(`Could not copy ${label}. Please copy it manually.`);
      }
    });
  };

  const handleOptimizePrompt = async () => {
    if (topic.trim().length < 3) {
      setError('Enter a blog topic (at least 3 characters).');
      return;
    }
    setOptimizing(true);
    setError(null);
    setStatusNote(null);
    setPromptApproved(false);
    try {
      const res = await authFetch('/api/admin/ai/writer/optimize-prompt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: topic.trim(),
          prompt: prompt.trim(),
          targetAudience: targetAudience.trim(),
          tone: tone.trim(),
          category,
          focusKeyword: focusKeyword.trim() || undefined,
          secondaryKeywords: secondaryKeywords
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          articleLength,
          providerSlug,
          sections: sectionPlan,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Prompt optimization failed');
      setTask(d.task);
      setOriginalPrompt(d.originalPrompt);
      setOptimizedPrompt(d.optimizedPrompt);
      if (Array.isArray(d.suggestedSections) && d.suggestedSections.length > 0) {
        setSectionPlan(d.suggestedSections);
      }
      setStatusNote(
        d.note ||
          'Optimized prompt ready. Review side by side, check approval, and generate your draft.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Prompt optimization error');
    } finally {
      setOptimizing(false);
    }
  };

  const handleGenerateArticle = async () => {
    if (!task) return;
    if (!promptApproved) {
      setError('Please tick the approval checkbox before generating the full article.');
      return;
    }
    const enabledCount = sectionPlan.filter((s) => s.enabled).length;
    if (enabledCount === 0) {
      setError('Enable at least one section to generate.');
      return;
    }
    setGenerating(true);
    setError(null);
    setStatusNote(null);
    try {
      const res = await authFetch('/api/admin/ai/writer/generate-article', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          taskId: task.id,
          approved: true,
          optimizedPrompt,
          sections: sectionPlan,
          providerSlug,
          adSettings: {
            showAds: adShowAds,
            showAutoAds: adShowAds && adShowAutoAds,
            adSlotCount: adShowAds ? adSlotCount : 0,
            adUnitKey: adUnitKey || undefined,
          },
          backlinkSettings: {
            includeBacklinks,
            backlinkMode,
            backlinkCount,
            selectedPostIds: selectedBacklinkIds,
          },
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Article generation failed');
      setTask(d.task);
      setSections(d.sections || []);
      setSeo(d.seo || null);
      setDraftPostId(d.draftPostId || null);
      const adsInfo = d.adSummary
        ? ` Ads: ${d.adSummary.showAds ? 'ON' : 'OFF'}${
            d.adSummary.showAds
              ? ` · Auto ${d.adSummary.showAutoAds ? 'Shown' : 'Hidden'} · ${d.adSummary.insertedSlots} inline slot(s)${
                  d.adSummary.adUnitKey ? ` (${d.adSummary.adUnitKey})` : ''
                }`
              : ''
          }.`
        : '';
      const backlinkInfo =
        d.backlinkSummary?.appliedLinks?.length > 0
          ? ` Backlinks: ${d.backlinkSummary.appliedLinks.length} related post link(s) added.`
          : '';
      setStatusNote(
        `Draft saved (#${d.draftPostId}) with ${d.sections?.length || 0} section(s).${adsInfo}${backlinkInfo} Never auto-published — review below or open in editor.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Generation error');
    } finally {
      setGenerating(false);
    }
  };

  const handleSectionAction = async (
    sec: GeneratedArticleSection,
    action: 'regenerate' | 'improve' | 'expand' | 'shorten' | 'rewrite',
  ) => {
    setActingKey(`${sec.key}:${action}`);
    setError(null);
    try {
      const res = await authFetch('/api/admin/ai/writer/section-action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          topic: topic || task?.title || 'Blog Article',
          providerSlug,
          section: sec,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Section action failed');
      setSections((prev) => prev.map((s) => (s.key === sec.key ? d.section : s)));
      setStatusNote(`Updated "${sec.label}" (${action}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Section action error');
    } finally {
      setActingKey(null);
    }
  };

  const visibleSections = sections.filter((s) => !s.hidden);
  const fullPlainArticle = visibleSections
    .map((s) => {
      if (s.kind === 'faq') {
        return `## ${s.heading}\n\n${(s.faqs || []).map((f) => `### ${f.question}\n${f.answer}`).join('\n\n')}`;
      }
      return s.heading ? `## ${s.heading}\n\n${s.body}` : s.body;
    })
    .join('\n\n');

  const previewWidthClass =
    previewDevice === 'mobile'
      ? 'max-w-[390px] mx-auto border-x border-neutral-200'
      : previewDevice === 'tablet'
        ? 'max-w-[768px] mx-auto border-x border-neutral-200'
        : 'w-full';

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-lg font-bold text-neutral-950">
          AI Blog Writer (Approval &amp; Checkpoint Workflow)
        </h2>
        <p className="text-xs text-neutral-500 mt-0.5">
          Step 1: Optimize your brief → Step 2: Review &amp; approve prompt → Step 3: Generate only enabled sections (token-saving) into a saved Draft.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}
      {statusNote && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusNote}</span>
        </div>
      )}

      {/* Step 1: Brief & Section Selection */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Blog Topic / Working Title
            </label>
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g. How to build a calm morning routine with habit widgets"
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Preferred AI Provider
            </label>
            <select
              value={providerSlug}
              onChange={(e) => setProviderSlug(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
            >
              {(providers.length > 0
                ? providers
                : [
                    { slug: 'gemini', name: 'Google Gemini (Free Tier)' },
                    { slug: 'groq', name: 'Groq (Open-Weight Free Tier)' },
                    { slug: 'cerebras', name: 'Cerebras Inference (Free Tier)' },
                    { slug: 'sambanova', name: 'SambaNova Cloud (Free Tier)' },
                    { slug: 'mistral', name: 'Mistral AI (Free Experiment Tier)' },
                    { slug: 'github-models', name: 'GitHub Models (Free Dev Tier)' },
                    { slug: 'huggingface', name: 'Hugging Face Router (Open Source)' },
                    { slug: 'openrouter', name: 'OpenRouter (:free Open Models)' },
                    { slug: 'cohere', name: 'Cohere (Free Trial API)' },
                    { slug: 'nvidia-nim', name: 'NVIDIA NIM (Free Dev Credits)' },
                    { slug: 'zhipu', name: 'Zhipu GLM (GLM-4-Flash Free)' },
                  ]
              ).map((p) => (
                <option key={p.slug} value={p.slug}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">Focus Keyword</label>
            <input
              type="text"
              value={focusKeyword}
              onChange={(e) => setFocusKeyword(e.target.value)}
              placeholder="e.g. morning routine app"
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Secondary Keywords (comma-separated)
            </label>
            <input
              type="text"
              value={secondaryKeywords}
              onChange={(e) => setSecondaryKeywords(e.target.value)}
              placeholder="habit tracker, daily focus, android widgets"
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">Category</label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">Length</label>
              <select
                value={articleLength}
                onChange={(e) => setArticleLength(e.target.value as 'short' | 'medium' | 'long')}
                className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
              >
                <option value="short">Short</option>
                <option value="medium">Medium</option>
                <option value="long">Long</option>
              </select>
            </div>
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Your Raw Brief / Instructions
            </label>
            <textarea
              rows={2}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Share key points, examples, angles, or apps you want mentioned..."
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
            />
          </div>
          <div className="space-y-2">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">Tone</label>
              <input
                type="text"
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                className="w-full px-3 py-1.5 rounded-xl border border-neutral-200 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">Audience</label>
              <input
                type="text"
                value={targetAudience}
                onChange={(e) => setTargetAudience(e.target.value)}
                placeholder="e.g. Android users & makers"
                className="w-full px-3 py-1.5 rounded-xl border border-neutral-200 text-xs"
              />
            </div>
          </div>
        </div>

        {/* Section toggles (token saving) */}
        <div className="pt-2 border-t border-neutral-100 space-y-2">
          <div className="text-xs font-bold text-neutral-800">
            Select Sections to Generate (unchecked sections are completely skipped to save tokens)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {sectionPlan.map((sec, idx) => (
              <label
                key={sec.key}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs cursor-pointer ${
                  sec.enabled
                    ? 'bg-[#f5f3ff]/60 border-[#7c3aed]/30 text-neutral-900'
                    : 'bg-neutral-50 border-neutral-200 text-neutral-400'
                }`}
              >
                <input
                  type="checkbox"
                  checked={sec.enabled}
                  onChange={(e) => {
                    const next = [...sectionPlan];
                    next[idx] = { ...next[idx], enabled: e.target.checked };
                    setSectionPlan(next);
                  }}
                  className="accent-[#7c3aed]"
                />
                <span className="truncate font-medium">{sec.label}</span>
              </label>
            ))}
          </div>
        </div>

        <button
          type="button"
          disabled={optimizing}
          onClick={() => void handleOptimizePrompt()}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
        >
          {optimizing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
          <span>{optimizing ? 'Optimizing Prompt...' : 'Step 1: Optimize Prompt for Approval'}</span>
        </button>
      </div>

      {/* Step 2: Side-by-Side Prompt Comparison & Explicit Approval Gate */}
      {task && (
        <div className="rounded-2xl border border-[#7c3aed]/30 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-neutral-950">
                Step 2: Review &amp; Approve Prompt (Task #{task.id} · {task.status.replace('_', ' ')})
              </h3>
              <p className="text-[11px] text-neutral-500">
                Edit the optimized prompt if desired. Full article generation will not start until you approve.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => copyText(originalPrompt, 'original prompt')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                <span>Copy Original</span>
              </button>
              <button
                type="button"
                onClick={() => copyText(optimizedPrompt, 'optimized prompt')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                <span>Copy Optimized</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-bold uppercase text-neutral-500 mb-1">
                Original Prompt
              </label>
              <textarea
                rows={6}
                readOnly
                value={originalPrompt}
                className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 bg-neutral-50 text-xs text-neutral-700"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-[#7c3aed] mb-1">
                Optimized Prompt (Editable)
              </label>
              <textarea
                rows={6}
                value={optimizedPrompt}
                onChange={(e) => setOptimizedPrompt(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#7c3aed]/40 bg-white text-xs text-neutral-900"
              />
            </div>
          </div>

          {/* Centralized Ads Controller (managed in Ads Manager, zero raw ad code from AI) */}
          <div className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-amber-700" />
                <div>
                  <div className="text-xs font-bold text-neutral-900">
                    Ads Controller (Managed via Ads Manager)
                  </div>
                  <div className="text-[11px] text-neutral-600">
                    Configure ad visibility and optional managed Ad Slot blocks for this generated draft. AI never writes raw ad code.
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAdShowAds((v) => !v)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                    adShowAds
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white text-neutral-700 border-neutral-300'
                  }`}
                >
                  All Ads: {adShowAds ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  disabled={!adShowAds}
                  onClick={() => setAdShowAutoAds((v) => !v)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer disabled:opacity-40 ${
                    adShowAds && adShowAutoAds
                      ? 'bg-neutral-950 text-white border-neutral-950'
                      : 'bg-white text-neutral-700 border-neutral-300'
                  }`}
                >
                  Auto Top/Bottom: {adShowAds && adShowAutoAds ? 'Shown' : 'Hidden'}
                </button>
              </div>
            </div>

            {adShowAds && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-amber-200/60">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
                    Inline Ad Slot Blocks to Insert
                  </label>
                  <div className="inline-flex rounded-lg border border-neutral-200 bg-white p-0.5 gap-0.5">
                    {([0, 1, 2, 3] as const).map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => setAdSlotCount(cnt)}
                        className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                          adSlotCount === cnt
                            ? 'bg-amber-600 text-white'
                            : 'text-neutral-600 hover:bg-neutral-100'
                        }`}
                      >
                        {cnt === 0 ? 'None' : `${cnt} Slot${cnt > 1 ? 's' : ''}`}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
                    Ad Unit Key (from Ads Manager)
                  </label>
                  <select
                    value={adUnitKey}
                    disabled={adSlotCount === 0}
                    onChange={(e) => setAdUnitKey(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs text-neutral-800 disabled:opacity-45"
                  >
                    <option value="">Unassigned (pick later in editor)</option>
                    {adUnits.map((u) => (
                      <option key={u.id} value={u.key}>
                        {u.name} ({u.key}){u.enabled ? '' : ' — Paused'}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* Related Post Backlinks Controller */}
          <div className="rounded-xl border border-violet-200/80 bg-violet-50/40 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Link2 className="w-4 h-4 text-[#7c3aed]" />
                <div>
                  <div className="text-xs font-bold text-neutral-900">
                    Related Post Backlinks (Multiple Internal Links)
                  </div>
                  <div className="text-[11px] text-neutral-600">
                    Automatically or manually link back to one or multiple existing published blog posts across this article.
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIncludeBacklinks((v) => !v)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                    includeBacklinks
                      ? 'bg-[#7c3aed] text-white border-[#7c3aed]'
                      : 'bg-white text-neutral-700 border-neutral-300'
                  }`}
                >
                  Backlinks: {includeBacklinks ? 'ON' : 'OFF'}
                </button>
                {includeBacklinks && (
                  <div className="inline-flex rounded-lg border border-neutral-200 bg-white p-0.5 gap-0.5">
                    <button
                      type="button"
                      onClick={() => setBacklinkMode('auto')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                        backlinkMode === 'auto'
                          ? 'bg-neutral-950 text-white'
                          : 'text-neutral-600 hover:bg-neutral-100'
                      }`}
                    >
                      Auto-match
                    </button>
                    <button
                      type="button"
                      onClick={() => setBacklinkMode('manual')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                        backlinkMode === 'manual'
                          ? 'bg-neutral-950 text-white'
                          : 'text-neutral-600 hover:bg-neutral-100'
                      }`}
                    >
                      Pick multiple ({selectedBacklinkIds.length})
                    </button>
                  </div>
                )}
              </div>
            </div>

            {includeBacklinks && (
              <div className="pt-2 border-t border-violet-200/60 space-y-2.5">
                {loadingBacklinks ? (
                  <div className="flex items-center gap-2 text-[11px] text-neutral-500">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Finding related published blog posts...</span>
                  </div>
                ) : backlinkCandidates.length === 0 ? (
                  <div className="text-[11px] text-neutral-500">
                    No published blog posts found yet. Once posts are published, AI can automatically add backlinks here.
                  </div>
                ) : backlinkMode === 'auto' ? (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-neutral-700">
                        Backlinks per article
                      </span>
                      <div className="inline-flex rounded-lg border border-neutral-200 bg-white p-0.5 gap-0.5">
                        {[1, 2, 3, 4, 5].map((cnt) => (
                          <button
                            key={cnt}
                            type="button"
                            onClick={() => setBacklinkCount(cnt)}
                            className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                              backlinkCount === cnt
                                ? 'bg-[#7c3aed] text-white'
                                : 'text-neutral-600 hover:bg-neutral-100'
                            }`}
                          >
                            {cnt} {cnt === 1 ? 'link' : 'links'}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="rounded-xl border border-neutral-200 bg-white p-2.5 space-y-1.5">
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-neutral-500">
                        Related posts that will be linked ({Math.min(backlinkCount, backlinkCandidates.length)})
                      </div>
                      {backlinkCandidates.slice(0, backlinkCount).map((c) => (
                        <div key={c.id} className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-medium text-neutral-800 truncate">{c.title}</span>
                          <span className="font-mono text-[10px] text-[#7c3aed] shrink-0">{c.url}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative flex-1 min-w-[200px]">
                        <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={backlinkSearch}
                          onChange={(e) => setBacklinkSearch(e.target.value)}
                          placeholder="Search existing blog posts..."
                          className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs"
                        />
                      </div>
                      {selectedBacklinkIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedBacklinkIds([])}
                          className="px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white text-[11px] font-semibold text-neutral-600 hover:bg-neutral-100 cursor-pointer"
                        >
                          Clear ({selectedBacklinkIds.length})
                        </button>
                      )}
                    </div>
                    <div className="max-h-40 overflow-y-auto rounded-xl border border-neutral-200 bg-white divide-y divide-neutral-100">
                      {filteredBacklinkCandidates.map((c) => {
                        const checked = selectedBacklinkIds.includes(c.id);
                        return (
                          <label
                            key={c.id}
                            className={`flex items-center justify-between gap-2 px-3 py-2 text-xs cursor-pointer hover:bg-neutral-50 ${
                              checked ? 'bg-violet-50/60' : ''
                            }`}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleBacklinkCandidate(c.id)}
                                className="rounded border-neutral-300 accent-[#7c3aed] shrink-0"
                              />
                              <span className="truncate font-medium text-neutral-800">{c.title}</span>
                            </span>
                            <span className="font-mono text-[10px] text-neutral-500 shrink-0">{c.url}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-neutral-100">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-800 cursor-pointer">
              <input
                type="checkbox"
                checked={promptApproved}
                onChange={(e) => setPromptApproved(e.target.checked)}
                className="w-4 h-4 accent-[#7c3aed]"
              />
              <span>
                I approve this prompt and want to generate {sectionPlan.filter((s) => s.enabled).length} enabled section(s) as a Draft
              </span>
            </label>
            <button
              type="button"
              disabled={!promptApproved || generating}
              onClick={() => void handleGenerateArticle()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#7c3aed] text-white text-xs font-semibold hover:bg-[#6d28d9] disabled:opacity-50 cursor-pointer"
            >
              {generating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
              <span>{generating ? 'Generating Checkpointed Draft...' : 'Generate Draft Article'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Step 3: Generated Sections with Visibility, Delete Confirm, Actions & Live Preview */}
      {sections.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-display text-sm font-bold text-neutral-950">
              Generated Draft Sections ({visibleSections.length} visible / {sections.length} total)
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => copyText(fullPlainArticle, 'visible article')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Article</span>
              </button>
              <button
                type="button"
                onClick={() => setShowPreview((v) => !v)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>{showPreview ? 'Hide Preview' : 'Responsive Preview'}</span>
              </button>
              {draftPostId && onOpenPostInEditor && (
                <button
                  type="button"
                  onClick={() => onOpenPostInEditor(draftPostId)}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 cursor-pointer"
                >
                  <span>Open Draft #{draftPostId} in Full Editor</span>
                </button>
              )}
            </div>
          </div>

          {showPreview && (
            <div className="rounded-2xl border border-neutral-200 bg-neutral-50 overflow-hidden">
              <div className="px-4 py-2 border-b border-neutral-200 flex items-center justify-between text-xs">
                <span className="font-semibold text-neutral-700">Live Preview (Hidden sections excluded)</span>
                <div className="inline-flex rounded-lg border border-neutral-200 bg-white p-0.5">
                  {([
                    { id: 'desktop', Icon: Monitor },
                    { id: 'tablet', Icon: Tablet },
                    { id: 'mobile', Icon: Smartphone },
                  ] as const).map(({ id, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setPreviewDevice(id)}
                      className={`p-1.5 rounded-md cursor-pointer ${
                        previewDevice === id ? 'bg-neutral-950 text-white' : 'text-neutral-500'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </button>
                  ))}
                </div>
              </div>
              <div className={`bg-white p-6 space-y-5 ${previewWidthClass}`}>
                <h1 className="font-display text-2xl font-extrabold text-neutral-950">{topic}</h1>
                {visibleSections.map((sec) => (
                  <div key={sec.key} className="space-y-2">
                    {sec.heading && (
                      <h2 className="font-display text-lg font-bold text-neutral-900">{sec.heading}</h2>
                    )}
                    {sec.kind === 'faq' ? (
                      <div className="space-y-2">
                        {(sec.faqs || []).map((f, i) => (
                          <details key={i} className="rounded-xl border border-neutral-200 p-3">
                            <summary className="text-sm font-semibold text-neutral-900 cursor-pointer">
                              {f.question}
                            </summary>
                            <p className="text-xs text-neutral-600 mt-1.5">{f.answer}</p>
                          </details>
                        ))}
                      </div>
                    ) : (
                      <div className="text-sm text-neutral-700 whitespace-pre-line leading-relaxed">
                        {sec.body}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {sections.map((sec) => (
            <div
              key={sec.key}
              className={`rounded-2xl border bg-white p-4 space-y-3 ${
                sec.hidden ? 'opacity-60 border-dashed border-amber-300 bg-amber-50/20' : 'border-neutral-200'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold uppercase text-[#7c3aed]">{sec.label}</span>
                  {sec.hidden && (
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-amber-100 text-amber-800">
                      Hidden from public
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {(['regenerate', 'improve', 'expand', 'shorten', 'rewrite'] as const).map((act) => (
                    <button
                      key={act}
                      type="button"
                      disabled={actingKey === `${sec.key}:${act}`}
                      onClick={() => void handleSectionAction(sec, act)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-neutral-200 text-[11px] font-semibold text-neutral-700 hover:bg-neutral-50 capitalize disabled:opacity-50 cursor-pointer"
                    >
                      {actingKey === `${sec.key}:${act}` ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : act === 'regenerate' ? (
                        <RefreshCw className="w-3 h-3" />
                      ) : null}
                      <span>{act}</span>
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      setSections((prev) =>
                        prev.map((s) => (s.key === sec.key ? { ...s, hidden: !s.hidden } : s)),
                      )
                    }
                    className="p-1.5 rounded-lg border border-neutral-200 text-neutral-600 hover:bg-neutral-100 cursor-pointer"
                    title={sec.hidden ? 'Show section' : 'Hide section'}
                  >
                    {sec.hidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                  {confirmDeleteKey === sec.key ? (
                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-red-50 border border-red-200 text-[11px]">
                      <button
                        type="button"
                        onClick={() => {
                          setSections((prev) => prev.filter((s) => s.key !== sec.key));
                          setConfirmDeleteKey(null);
                        }}
                        className="font-bold text-red-700 cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteKey(null)}
                        className="text-neutral-500 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteKey(sec.key)}
                      className="p-1.5 rounded-lg border border-neutral-200 text-neutral-400 hover:text-red-600 cursor-pointer"
                      title="Delete section"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {sec.kind !== 'intro' && (
                <input
                  type="text"
                  value={sec.heading}
                  onChange={(e) =>
                    setSections((prev) =>
                      prev.map((s) => (s.key === sec.key ? { ...s, heading: e.target.value } : s)),
                    )
                  }
                  placeholder="Section heading"
                  className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 text-sm font-semibold"
                />
              )}
              {sec.kind === 'faq' ? (
                <div className="space-y-2">
                  {(sec.faqs || []).map((f, i) => (
                    <div key={i} className="rounded-xl bg-neutral-50 p-3 space-y-1 text-xs">
                      <div className="font-semibold text-neutral-900">{f.question}</div>
                      <div className="text-neutral-600">{f.answer}</div>
                    </div>
                  ))}
                </div>
              ) : (
                <textarea
                  rows={4}
                  value={sec.body}
                  onChange={(e) =>
                    setSections((prev) =>
                      prev.map((s) => (s.key === sec.key ? { ...s, body: e.target.value } : s)),
                    )
                  }
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs leading-relaxed"
                />
              )}
            </div>
          ))}

          {seo && (
            <div className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-2 text-xs">
              <div className="font-display text-sm font-bold text-neutral-950">
                Generated SEO Snapshot (Saved into Draft #{draftPostId})
              </div>
              <div>
                <span className="font-semibold text-neutral-700">SEO Title:</span> {seo.seoTitle}
              </div>
              <div>
                <span className="font-semibold text-neutral-700">Meta Description:</span> {seo.metaDescription}
              </div>
              <div>
                <span className="font-semibold text-neutral-700">Slug:</span>{' '}
                <span className="font-mono text-[#7c3aed]">/blog/{seo.slug}</span>
              </div>
              <div>
                <span className="font-semibold text-neutral-700">Focus Keyword:</span> {seo.focusKeyword}
              </div>
              {seo.tags.length > 0 && (
                <div>
                  <span className="font-semibold text-neutral-700">Tags:</span> {seo.tags.join(', ')}
                </div>
              )}
              {seo.internalLinks && seo.internalLinks.length > 0 && (
                <div>
                  <span className="font-semibold text-neutral-700">Backlinks to Existing Posts:</span>{' '}
                  <span className="font-mono text-[#7c3aed]">{seo.internalLinks.join(', ')}</span>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
