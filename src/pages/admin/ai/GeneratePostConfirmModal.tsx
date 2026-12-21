import { useEffect, useRef, useState } from 'react';
import {
  Code,
  Image as ImageIcon,
  Loader2,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import type {
  AiBlogIdeaItem,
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
  const [config, setConfig] = useState<BlogPostRequirements | null>(null);
  const [saveAsDefault, setSaveAsDefault] = useState(false);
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
      internalLinkingNotes:
        'Link naturally to relevant Thard Studio apps (/apps/<slug>) and related published guides (/blog/<slug>).',
      externalLinkingNotes:
        'Reference authoritative documentation or industry research only when verified; do not invent URLs or statistics.',
      customInstructions:
        'Use concise paragraphs, actionable bullet lists, zero fluff, and realistic day-to-day examples.',
      coverImage: {
        enabled: true,
        autoGenerate: true,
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
      primaryKeyword: base.primaryKeyword.trim() || idea.focusKeyword || '',
      coverImage: { ...base.coverImage },
      seoPreferences: { ...base.seoPreferences },
    });
    setSaveAsDefault(false);
  }, [open, idea, baseRequirements]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !generating) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, generating, onClose]);

  if (!open || !idea || !config) return null;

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
              Adjust any setting below or keep your saved defaults, then confirm to generate the full post and cover image.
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
                  checked={config.coverImage.enabled && config.coverImage.autoGenerate}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      coverImage: {
                        ...config.coverImage,
                        enabled: e.target.checked ? true : config.coverImage.enabled,
                        autoGenerate: e.target.checked,
                      },
                    })
                  }
                  className="rounded border-neutral-300 accent-[#7c3aed]"
                />
                <ImageIcon className="w-3.5 h-3.5 text-[#f58a4f]" />
                <span>Auto-generate cover image</span>
              </label>
            </div>

            {config.coverImage.enabled && config.coverImage.autoGenerate && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-neutral-200/80">
                <div>
                  <label className="block text-[10px] font-semibold text-neutral-600 mb-1">
                    Cover Style
                  </label>
                  <select
                    disabled={generating}
                    value={config.coverImage.style}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        coverImage: { ...config.coverImage, style: e.target.value },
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
                <span>Generating Post &amp; Cover...</span>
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
