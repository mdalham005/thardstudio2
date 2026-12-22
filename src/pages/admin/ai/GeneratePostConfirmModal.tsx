import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Code,
  Image as ImageIcon,
  Link2,
  Loader2,
  Search,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { useAuth } from '../../../lib/authContext.tsx';
import type {
  AiBlogIdeaItem,
  BacklinkCandidatePost,
  BlogPostArticleLength,
  BlogPostContentFormat,
  BlogPostCoverAspectRatio,
  BlogPostRequirements,
  BlogPostSeoStrength,
} from '../../../types/ai.ts';
import {
  ASPECT_RATIO_OPTIONS,
  CONTENT_FORMAT_OPTIONS,
  COVER_STYLE_OPTIONS,
} from './BlogPostRequirementsPanel.tsx';

const LENGTH_OPTIONS: Array<{
  value: BlogPostArticleLength;
  label: string;
  sub: string;
}> = [
  { value: 'short', label: 'Short', sub: '650–850 words' },
  { value: 'medium', label: 'Medium', sub: '1,000–1,350 words' },
  { value: 'long', label: 'Long', sub: '1,500–2,000 words' },
];

const SEO_STRENGTH_OPTIONS: Array<{
  value: BlogPostSeoStrength;
  label: string;
  sub: string;
}> = [
  { value: 'regular', label: 'Regular', sub: 'Light & natural' },
  { value: 'normal', label: 'Normal', sub: 'Balanced SEO' },
  { value: 'strong', label: 'Strong', sub: 'Full optimization' },
];

export function GeneratePostConfirmModal({
  open,
  idea,
  baseRequirements,
  generating,
  onClose,
  onConfirm,
}: {
  open: boolean;
  idea: AiBlogIdeaItem | null;
  baseRequirements: BlogPostRequirements | null;
  generating: boolean;
  onClose: () => void;
  onConfirm: (config: BlogPostRequirements, saveAsDefault: boolean) => Promise<void> | void;
}) {
  const { authFetch } = useAuth();
  const [config, setConfig] = useState<BlogPostRequirements | null>(null);
  const [saveAsDefault, setSaveAsDefault] = useState(false);
  const [candidates, setCandidates] = useState<BacklinkCandidatePost[]>([]);
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [backlinkSearch, setBacklinkSearch] = useState('');
  const lastInitKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!open || !idea) {
      lastInitKeyRef.current = null;
      return;
    }
    const initKey = `${idea.id}`;
    if (lastInitKeyRef.current === initKey) return;
    lastInitKeyRef.current = initKey;

    const base: BlogPostRequirements = baseRequirements || {
      targetAudience: 'Mobile app users, makers, and productivity-minded readers',
      language: 'English',
      tone: 'Clear, calm, practical, and authoritative without hype',
      articleLength: 'medium',
      seoStrength: 'normal',
      contentFormat: 'guide',
      primaryKeyword: '',
      secondaryKeywords: [],
      seoPreferences: {
        includeKeywordInTitle: true,
        includeKeywordInIntro: true,
        keywordDensityTarget: '1.0% - 1.5%',
        includeSchemaFaq: true,
        includeMetaTags: true,
      },
      includeFaqs: true,
      faqCount: 4,
      includeCodeBlocks: false,
      includePromptBlock: false,
      includeBacklinks: true,
      backlinkCount: 2,
      backlinkMode: 'auto',
      selectedBacklinkPostIds: [],
      internalLinkingNotes:
        'Link naturally to relevant Thard Studio apps (/apps/<slug>) and related published guides (/blog/<slug>).',
      externalLinkingNotes:
        'Reference authoritative documentation or industry research only when verified; do not invent URLs or statistics.',
      customInstructions:
        'Use concise paragraphs, actionable bullet lists, zero fluff, and realistic day-to-day examples.',
      coverImage: {
        enabled: true,
        autoGenerate: false,
        style: 'Editorial photography',
        aspectRatio: '16:9',
        customPrompt: '',
        providerSlug: 'gemini',
      },
    };
    setConfig({
      ...base,
      seoStrength: base.seoStrength || 'normal',
      includeCodeBlocks: Boolean(base.includeCodeBlocks),
      includePromptBlock: Boolean(base.includePromptBlock),
      includeBacklinks: base.includeBacklinks !== false,
      backlinkCount: Math.max(1, Math.min(8, Number(base.backlinkCount) || 2)),
      backlinkMode: base.backlinkMode === 'manual' ? 'manual' : 'auto',
      selectedBacklinkPostIds: Array.isArray(base.selectedBacklinkPostIds)
        ? [...base.selectedBacklinkPostIds]
        : [],
      primaryKeyword: base.primaryKeyword.trim() || idea.focusKeyword || '',
      coverImage: { ...base.coverImage },
      seoPreferences: { ...base.seoPreferences },
    });
    setBacklinkSearch('');
    setSaveAsDefault(false);
  }, [open, idea, baseRequirements]);

  useEffect(() => {
    if (!open || !idea) return;
    let cancelled = false;
    setLoadingCandidates(true);
    const qs = new URLSearchParams();
    if (idea.title) qs.set('topic', idea.title);
    if (idea.suggestedCategory) qs.set('category', idea.suggestedCategory);
    if (idea.focusKeyword) qs.set('keyword', idea.focusKeyword);
    if (idea.draftPostId) qs.set('excludePostId', String(idea.draftPostId));

    void authFetch(`/api/admin/ai/backlink-candidates?${qs.toString()}`)
      .then(async (res) => {
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled) {
          setCandidates(Array.isArray(data.candidates) ? data.candidates : []);
        }
      })
      .catch(() => {
        if (!cancelled) setCandidates([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingCandidates(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, idea, authFetch]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !generating) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, generating, onClose]);

  const filteredCandidates = useMemo(() => {
    const q = backlinkSearch.trim().toLowerCase();
    if (!q) return candidates;
    return candidates.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        c.url.toLowerCase().includes(q),
    );
  }, [candidates, backlinkSearch]);

  if (!open || !idea || !config) return null;

  const selectedIds = config.selectedBacklinkPostIds || [];
  const backlinkMode = config.backlinkMode || 'auto';
  const backlinkCount = Math.max(1, Math.min(8, Number(config.backlinkCount) || 2));
  const autoPreview = candidates.slice(0, backlinkCount);

  const toggleBacklinkPost = (postId: number) => {
    const exists = selectedIds.includes(postId);
    const next = exists
      ? selectedIds.filter((id) => id !== postId)
      : [...selectedIds, postId].slice(0, 8);
    setConfig({
      ...config,
      backlinkMode: 'manual',
      selectedBacklinkPostIds: next,
      backlinkCount: Math.max(1, next.length || backlinkCount),
    });
  };

  const setSeoStrength = (val: BlogPostSeoStrength) => {
    const density =
      val === 'strong' ? '1.2% - 1.8%' : val === 'regular' ? 'Natural' : '1.0% - 1.5%';
    setConfig({
      ...config,
      seoStrength: val,
      seoPreferences: {
        ...config.seoPreferences,
        includeKeywordInTitle: val !== 'regular',
        includeKeywordInIntro: val !== 'regular',
        includeSchemaFaq: val === 'strong' ? true : config.seoPreferences.includeSchemaFaq,
        includeMetaTags: true,
        keywordDensityTarget: density,
      },
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Configure and Confirm Post Generation"
      onClick={() => {
        if (!generating) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-3 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-3xl w-full max-w-2xl max-h-[92dvh] flex flex-col overflow-hidden shadow-2xl"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-neutral-200 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-[#6d28d9]">
              <Wand2 className="w-3 h-3" />
              <span>Quick Generation Setup</span>
            </div>
            <h2 className="font-display text-base font-bold text-neutral-950 truncate mt-0.5">
              {idea.title}
            </h2>
            <p className="text-[11px] text-neutral-500 mt-0.5">
              Adjust any setting below or keep your saved defaults, then confirm to generate the full blog post.
            </p>
          </div>
          <button
            type="button"
            disabled={generating}
            onClick={onClose}
            aria-label="Close setup popup"
            className="p-2 rounded-xl hover:bg-neutral-100 text-neutral-500 disabled:opacity-40 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Post Length */}
          <div>
            <label className="block text-[11px] font-semibold text-neutral-800 mb-1.5">
              Post Content Length
            </label>
            <div className="grid grid-cols-3 gap-2">
              {LENGTH_OPTIONS.map((opt) => {
                const active = config.articleLength === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={generating}
                    onClick={() => setConfig({ ...config, articleLength: opt.value })}
                    className={`rounded-xl border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-neutral-950 bg-neutral-950 text-white'
                        : 'border-neutral-200 bg-white text-neutral-800 hover:bg-neutral-50'
                    }`}
                  >
                    <div className="text-xs font-bold">{opt.label}</div>
                    <div
                      className={`text-[10px] mt-0.5 ${
                        active ? 'text-neutral-300' : 'text-neutral-500'
                      }`}
                    >
                      {opt.sub}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* SEO Type / Strength */}
          <div>
            <label className="block text-[11px] font-semibold text-neutral-800 mb-1.5">
              SEO Type / Strength
            </label>
            <div className="grid grid-cols-3 gap-2">
              {SEO_STRENGTH_OPTIONS.map((opt) => {
                const active = (config.seoStrength || 'normal') === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={generating}
                    onClick={() => setSeoStrength(opt.value)}
                    className={`rounded-xl border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-[#7c3aed] bg-[#7c3aed] text-white'
                        : 'border-neutral-200 bg-white text-neutral-800 hover:bg-neutral-50'
                    }`}
                  >
                    <div className="text-xs font-bold">{opt.label}</div>
                    <div
                      className={`text-[10px] mt-0.5 ${
                        active ? 'text-violet-100' : 'text-neutral-500'
                      }`}
                    >
                      {opt.sub}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Format, Language, Tone */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
                Content Format
              </label>
              <select
                disabled={generating}
                value={config.contentFormat}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    contentFormat: e.target.value as BlogPostContentFormat,
                  })
                }
                className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-xs"
              >
                {CONTENT_FORMAT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
                Language
              </label>
              <input
                type="text"
                disabled={generating}
                value={config.language}
                onChange={(e) => setConfig({ ...config, language: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
                Focus Keyword
              </label>
              <input
                type="text"
                disabled={generating}
                value={config.primaryKeyword}
                onChange={(e) => setConfig({ ...config, primaryKeyword: e.target.value })}
                placeholder={idea.focusKeyword}
                className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs"
              />
            </div>
          </div>

          {/* Tone & Audience */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
                Writing Tone
              </label>
              <input
                type="text"
                disabled={generating}
                value={config.tone}
                onChange={(e) => setConfig({ ...config, tone: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
                Target Audience
              </label>
              <input
                type="text"
                disabled={generating}
                value={config.targetAudience}
                onChange={(e) => setConfig({ ...config, targetAudience: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs"
              />
            </div>
          </div>

          {/* Fast Content Toggles */}
          <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-3.5 space-y-3">
            <div className="text-[11px] font-semibold text-neutral-800">
              Quick Content &amp; Cover Options
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5 text-xs text-neutral-700">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={generating}
                  checked={config.includeFaqs}
                  onChange={(e) => setConfig({ ...config, includeFaqs: e.target.checked })}
                  className="rounded border-neutral-300 accent-[#7c3aed]"
                />
                <span>Include FAQs</span>
              </label>

              {config.includeFaqs && (
                <div className="inline-flex items-center gap-1.5">
                  <span className="text-[11px] text-neutral-500">Count:</span>
                  <input
                    type="number"
                    min={1}
                    max={8}
                    disabled={generating}
                    value={config.faqCount}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        faqCount: Math.max(1, Math.min(8, Number(e.target.value) || 4)),
                      })
                    }
                    className="w-14 px-2 py-1 rounded-lg border border-neutral-200 bg-white text-xs"
                  />
                </div>
              )}

              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={generating}
                  checked={Boolean(config.includeCodeBlocks)}
                  onChange={(e) =>
                    setConfig({ ...config, includeCodeBlocks: e.target.checked })
                  }
                  className="rounded border-neutral-300 accent-[#7c3aed]"
                />
                <Code className="w-3.5 h-3.5 text-neutral-500" />
                <span>Code examples</span>
              </label>

              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={generating}
                  checked={Boolean(config.includePromptBlock)}
                  onChange={(e) =>
                    setConfig({ ...config, includePromptBlock: e.target.checked })
                  }
                  className="rounded border-neutral-300 accent-[#7c3aed]"
                />
                <Sparkles className="w-3.5 h-3.5 text-[#7c3aed]" />
                <span>Copyable prompt</span>
              </label>

              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={generating}
                  checked={config.coverImage.enabled}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      coverImage: {
                        ...config.coverImage,
                        enabled: e.target.checked,
                        autoGenerate: false,
                      },
                    })
                  }
                  className="rounded border-neutral-300 accent-[#7c3aed]"
                />
                <ImageIcon className="w-3.5 h-3.5 text-[#f58a4f]" />
                <span>Prepare cover prompt</span>
              </label>
            </div>

            {config.coverImage.enabled && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-neutral-200/80">
                <div>
                  <label className="block text-[10px] font-semibold text-neutral-600 mb-1">
                    Cover Prompt Style
                  </label>
                  <select
                    disabled={generating}
                    value={config.coverImage.style}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        coverImage: { ...config.coverImage, style: e.target.value, autoGenerate: false },
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs"
                  >
                    {COVER_STYLE_OPTIONS.map((style) => (
                      <option key={style} value={style}>
                        {style}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-neutral-600 mb-1">
                    Aspect Ratio
                  </label>
                  <select
                    disabled={generating}
                    value={config.coverImage.aspectRatio}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        coverImage: {
                          ...config.coverImage,
                          aspectRatio: e.target.value as BlogPostCoverAspectRatio,
                          autoGenerate: false,
                        },
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs"
                  >
                    {ASPECT_RATIO_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* Backlinks to Existing Related Blog Posts */}
          <div className="rounded-2xl border border-violet-200/80 bg-violet-50/40 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-900 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={generating}
                  checked={config.includeBacklinks !== false}
                  onChange={(e) =>
                    setConfig({ ...config, includeBacklinks: e.target.checked })
                  }
                  className="rounded border-neutral-300 accent-[#7c3aed]"
                />
                <Link2 className="w-3.5 h-3.5 text-[#7c3aed]" />
                <span>Link back to existing related blog posts</span>
              </label>

              {config.includeBacklinks !== false && (
                <div className="inline-flex rounded-lg border border-neutral-200 bg-white p-0.5 gap-0.5">
                  <button
                    type="button"
                    disabled={generating}
                    onClick={() => setConfig({ ...config, backlinkMode: 'auto' })}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                      backlinkMode === 'auto'
                        ? 'bg-[#7c3aed] text-white'
                        : 'text-neutral-600 hover:bg-neutral-100'
                    }`}
                  >
                    Auto-match related
                  </button>
                  <button
                    type="button"
                    disabled={generating}
                    onClick={() => setConfig({ ...config, backlinkMode: 'manual' })}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                      backlinkMode === 'manual'
                        ? 'bg-[#7c3aed] text-white'
                        : 'text-neutral-600 hover:bg-neutral-100'
                    }`}
                  >
                    Pick multiple ({selectedIds.length})
                  </button>
                </div>
              )}
            </div>

            {config.includeBacklinks !== false && (
              <>
                {loadingCandidates ? (
                  <div className="flex items-center gap-2 text-[11px] text-neutral-500">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Scanning published blog posts for related links...</span>
                  </div>
                ) : candidates.length === 0 ? (
                  <div className="text-[11px] text-neutral-500">
                    No other published blog posts available yet. Once you publish posts, AI will automatically link back to them.
                  </div>
                ) : backlinkMode === 'auto' ? (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-neutral-600">
                        Backlinks to weave into sections:
                      </span>
                      <div className="inline-flex rounded-lg border border-neutral-200 bg-white p-0.5 gap-0.5">
                        {[1, 2, 3, 4, 5].map((cnt) => (
                          <button
                            key={cnt}
                            type="button"
                            disabled={generating}
                            onClick={() => setConfig({ ...config, backlinkCount: cnt })}
                            className={`px-2.5 py-0.5 rounded-md text-[11px] font-semibold cursor-pointer ${
                              backlinkCount === cnt
                                ? 'bg-neutral-950 text-white'
                                : 'text-neutral-600 hover:bg-neutral-100'
                            }`}
                          >
                            {cnt}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="rounded-xl border border-neutral-200/80 bg-white p-2.5 space-y-1.5">
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-neutral-500">
                        Top matched existing posts ({autoPreview.length})
                      </div>
                      {autoPreview.map((post) => (
                        <div
                          key={post.id}
                          className="flex items-center justify-between gap-2 text-[11px]"
                        >
                          <span className="font-medium text-neutral-800 truncate">
                            {post.title}
                          </span>
                          <span className="font-mono text-[10px] text-[#7c3aed] shrink-0">
                            {post.url}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative flex-1 min-w-[180px]">
                        <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          disabled={generating}
                          value={backlinkSearch}
                          onChange={(e) => setBacklinkSearch(e.target.value)}
                          placeholder="Filter published posts by title or slug..."
                          className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs"
                        />
                      </div>
                      {selectedIds.length > 0 && (
                        <button
                          type="button"
                          disabled={generating}
                          onClick={() =>
                            setConfig({ ...config, selectedBacklinkPostIds: [] })
                          }
                          className="px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white text-[11px] font-semibold text-neutral-600 hover:bg-neutral-100 cursor-pointer"
                        >
                          Clear ({selectedIds.length})
                        </button>
                      )}
                    </div>
                    <div className="max-h-40 overflow-y-auto rounded-xl border border-neutral-200 bg-white divide-y divide-neutral-100">
                      {filteredCandidates.map((post) => {
                        const checked = selectedIds.includes(post.id);
                        return (
                          <label
                            key={post.id}
                            className={`flex items-center justify-between gap-2 px-3 py-2 text-xs cursor-pointer hover:bg-neutral-50 ${
                              checked ? 'bg-violet-50/60' : ''
                            }`}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <input
                                type="checkbox"
                                disabled={generating}
                                checked={checked}
                                onChange={() => toggleBacklinkPost(post.id)}
                                className="rounded border-neutral-300 accent-[#7c3aed] shrink-0"
                              />
                              <span className="truncate font-medium text-neutral-800">
                                {post.title}
                              </span>
                            </span>
                            <span className="font-mono text-[10px] text-neutral-500 shrink-0">
                              {post.url}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                    <div className="text-[10px] text-neutral-500">
                      Select multiple existing posts (up to 8). If none are checked, AI falls back to the top {backlinkCount} auto-matched posts.
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Extra Instructions */}
          <div>
            <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
              Extra Instructions for This Post (optional)
            </label>
            <textarea
              rows={2}
              disabled={generating}
              value={config.customInstructions}
              onChange={(e) =>
                setConfig({ ...config, customInstructions: e.target.value })
              }
              placeholder="Any specific angle, points to highlight, or tone tweaks..."
              className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs resize-y"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-neutral-600 cursor-pointer">
            <input
              type="checkbox"
              disabled={generating}
              checked={saveAsDefault}
              onChange={(e) => setSaveAsDefault(e.target.checked)}
              className="rounded border-neutral-300 accent-[#7c3aed]"
            />
            <span>Save these settings as my default for future posts</span>
          </label>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-neutral-200 bg-neutral-50 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            disabled={generating}
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-100 disabled:opacity-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={generating}
            onClick={() => void onConfirm(config, saveAsDefault)}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#7c3aed] text-white text-xs font-semibold hover:bg-[#6d28d9] disabled:opacity-60 cursor-pointer"
          >
            {generating ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Generating Post...</span>
              </>
            ) : (
              <>
                <Wand2 className="w-3.5 h-3.5" />
                <span>Confirm &amp; Generate Post</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
