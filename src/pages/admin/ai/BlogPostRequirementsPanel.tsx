import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Image as ImageIcon,
  Loader2,
  Save,
  SlidersHorizontal,
} from 'lucide-react';
import type {
  BlogPostArticleLength,
  BlogPostContentFormat,
  BlogPostCoverAspectRatio,
  BlogPostRequirements,
  BlogPostSeoStrength,
} from '../../../types/ai.ts';

export const COVER_STYLE_OPTIONS = [
  'Editorial photography',
  'Minimalist 3D illustration',
  'Clean flat vector editorial',
  'Studio product still life',
  'Soft architectural daylight',
  'Modern abstract geometric',
];

export const ASPECT_RATIO_OPTIONS: Array<{
  value: BlogPostCoverAspectRatio;
  label: string;
}> = [
  { value: '16:9', label: '16:9 · Landscape (Blog Hero)' },
  { value: '4:3', label: '4:3 · Classic Article' },
  { value: '1:1', label: '1:1 · Square Social' },
  { value: '3:4', label: '3:4 · Portrait' },
  { value: '9:16', label: '9:16 · Vertical Story' },
];

export const CONTENT_FORMAT_OPTIONS: Array<{
  value: BlogPostContentFormat;
  label: string;
}> = [
  { value: 'guide', label: 'Comprehensive Guide' },
  { value: 'tutorial', label: 'Step-by-Step Tutorial' },
  { value: 'listicle', label: 'Listicle / Tips' },
  { value: 'comparison', label: 'Comparison / Analysis' },
  { value: 'thought_leadership', label: 'Thought Leadership' },
  { value: 'case_study', label: 'Case Study' },
];

export function BlogPostRequirementsPanel({
  requirements,
  saving,
  savedMessage,
  onSave,
}: {
  requirements: BlogPostRequirements;
  saving: boolean;
  savedMessage?: string | null;
  onSave: (next: BlogPostRequirements) => Promise<void> | void;
}) {
  const [draft, setDraft] = useState<BlogPostRequirements>(requirements);
  const [secondaryText, setSecondaryText] = useState(
    requirements.secondaryKeywords.join(', '),
  );

  useEffect(() => {
    setDraft(requirements);
    setSecondaryText(requirements.secondaryKeywords.join(', '));
  }, [requirements]);

  const handleSave = async () => {
    const parsedSecondary = secondaryText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 12);
    await onSave({
      ...draft,
      secondaryKeywords: parsedSecondary,
    });
  };

  return (
    <div className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-[#7c3aed]" />
          <div>
            <h3 className="font-display text-sm font-bold text-neutral-950">
              AI Post &amp; Cover Image Requirements
            </h3>
            <p className="text-[11px] text-neutral-500">
              Saved settings are automatically applied whenever you click &ldquo;Generate Complete Post&rdquo;.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {savedMessage && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {savedMessage}
            </span>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>{saving ? 'Saving...' : 'Save & Reuse'}</span>
          </button>
        </div>
      </div>

      {/* Article Settings */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="lg:col-span-2">
          <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
            Target Audience
          </label>
          <input
            type="text"
            value={draft.targetAudience}
            onChange={(e) => setDraft({ ...draft, targetAudience: e.target.value })}
            placeholder="e.g. Mobile app users, indie makers, founders"
            className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs focus:border-[#7c3aed] outline-none"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
            Content Language
          </label>
          <input
            type="text"
            value={draft.language}
            onChange={(e) => setDraft({ ...draft, language: e.target.value })}
            placeholder="English"
            className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs focus:border-[#7c3aed] outline-none"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
            Article Length
          </label>
          <select
            value={draft.articleLength}
            onChange={(e) =>
              setDraft({ ...draft, articleLength: e.target.value as BlogPostArticleLength })
            }
            className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs bg-white focus:border-[#7c3aed] outline-none"
          >
            <option value="short">Short (650–850 words)</option>
            <option value="medium">Medium (1,000–1,350 words)</option>
            <option value="long">Long (1,500–2,000 words)</option>
          </select>
        </div>

        <div className="lg:col-span-2">
          <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
            Writing Tone
          </label>
          <input
            type="text"
            value={draft.tone}
            onChange={(e) => setDraft({ ...draft, tone: e.target.value })}
            placeholder="Clear, calm, practical, authoritative"
            className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs focus:border-[#7c3aed] outline-none"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
            Content Format
          </label>
          <select
            value={draft.contentFormat}
            onChange={(e) =>
              setDraft({ ...draft, contentFormat: e.target.value as BlogPostContentFormat })
            }
            className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs bg-white focus:border-[#7c3aed] outline-none"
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
            FAQ Inclusion
          </label>
          <div className="flex items-center gap-2 h-9">
            <label className="inline-flex items-center gap-1.5 text-xs text-neutral-700 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.includeFaqs}
                onChange={(e) => setDraft({ ...draft, includeFaqs: e.target.checked })}
                className="rounded border-neutral-300"
              />
              <span>Include</span>
            </label>
            <input
              type="number"
              min={1}
              max={8}
              disabled={!draft.includeFaqs}
              value={draft.faqCount}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  faqCount: Math.max(1, Math.min(8, Number(e.target.value) || 4)),
                })
              }
              aria-label="FAQ count"
              className="w-16 px-2 py-1.5 rounded-lg border border-neutral-200 text-xs disabled:opacity-50"
            />
            <span className="text-[11px] text-neutral-500">FAQs</span>
          </div>
        </div>

        <div className="lg:col-span-2">
          <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
            Primary Keyword Override (optional)
          </label>
          <input
            type="text"
            value={draft.primaryKeyword}
            onChange={(e) => setDraft({ ...draft, primaryKeyword: e.target.value })}
            placeholder="Leave blank to use each idea's focus keyword"
            className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs focus:border-[#7c3aed] outline-none"
          />
        </div>

        <div className="lg:col-span-2">
          <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
            Secondary Keywords (comma-separated)
          </label>
          <input
            type="text"
            value={secondaryText}
            onChange={(e) => setSecondaryText(e.target.value)}
            placeholder="offline apps, calm productivity, daily routine"
            className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs focus:border-[#7c3aed] outline-none"
          />
        </div>
      </div>

      {/* SEO Preferences */}
      <div className="rounded-xl bg-neutral-50 p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-neutral-800">
            SEO Optimization Preferences
          </span>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <label className="text-[11px] text-neutral-600">SEO Strength:</label>
              <select
                value={draft.seoStrength || 'normal'}
                onChange={(e) =>
                  setDraft({ ...draft, seoStrength: e.target.value as BlogPostSeoStrength })
                }
                className="px-2 py-1 rounded-lg border border-neutral-200 bg-white text-[11px]"
              >
                <option value="regular">Regular</option>
                <option value="normal">Normal</option>
                <option value="strong">Strong</option>
              </select>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-[11px] text-neutral-600">Target Density:</label>
              <input
                type="text"
                value={draft.seoPreferences.keywordDensityTarget}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    seoPreferences: {
                      ...draft.seoPreferences,
                      keywordDensityTarget: e.target.value,
                    },
                  })
                }
                className="w-28 px-2 py-1 rounded-lg border border-neutral-200 bg-white text-[11px]"
              />
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-neutral-700">
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.seoPreferences.includeKeywordInTitle}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  seoPreferences: {
                    ...draft.seoPreferences,
                    includeKeywordInTitle: e.target.checked,
                  },
                })
              }
              className="rounded border-neutral-300"
            />
            <span>Keyword in meta title</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.seoPreferences.includeKeywordInIntro}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  seoPreferences: {
                    ...draft.seoPreferences,
                    includeKeywordInIntro: e.target.checked,
                  },
                })
              }
              className="rounded border-neutral-300"
            />
            <span>Keyword in introduction</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.seoPreferences.includeSchemaFaq}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  seoPreferences: {
                    ...draft.seoPreferences,
                    includeSchemaFaq: e.target.checked,
                  },
                })
              }
              className="rounded border-neutral-300"
            />
            <span>Emit FAQ schema</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.seoPreferences.includeMetaTags}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  seoPreferences: {
                    ...draft.seoPreferences,
                    includeMetaTags: e.target.checked,
                  },
                })
              }
              className="rounded border-neutral-300"
            />
            <span>Generate meta tags &amp; slug</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(draft.includeCodeBlocks)}
              onChange={(e) =>
                setDraft({ ...draft, includeCodeBlocks: e.target.checked })
              }
              className="rounded border-neutral-300"
            />
            <span>Include code examples</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(draft.includePromptBlock)}
              onChange={(e) =>
                setDraft({ ...draft, includePromptBlock: e.target.checked })
              }
              className="rounded border-neutral-300"
            />
            <span>Include copyable prompt</span>
          </label>
        </div>
      </div>

      {/* Linking & Custom Instructions */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
            Internal Linking Instructions
          </label>
          <textarea
            rows={2}
            value={draft.internalLinkingNotes}
            onChange={(e) => setDraft({ ...draft, internalLinkingNotes: e.target.value })}
            className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs focus:border-[#7c3aed] outline-none resize-y"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
            External Linking Instructions
          </label>
          <textarea
            rows={2}
            value={draft.externalLinkingNotes}
            onChange={(e) => setDraft({ ...draft, externalLinkingNotes: e.target.value })}
            className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs focus:border-[#7c3aed] outline-none resize-y"
          />
        </div>
        <div className="md:col-span-2">
          <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
            Custom Writing Instructions
          </label>
          <textarea
            rows={2}
            value={draft.customInstructions}
            onChange={(e) => setDraft({ ...draft, customInstructions: e.target.value })}
            placeholder="Structure rules, brand voice reminders, topics to avoid..."
            className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs focus:border-[#7c3aed] outline-none resize-y"
          />
        </div>
      </div>

      {/* AI Cover Image Requirements */}
      <div className="pt-4 border-t border-neutral-100 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ImageIcon className="w-4 h-4 text-[#f58a4f]" />
            <span className="text-xs font-bold text-neutral-900">
              AI Cover Image Requirements
            </span>
          </div>
          <div className="flex items-center gap-4 text-xs text-neutral-700">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.coverImage.enabled}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    coverImage: { ...draft.coverImage, enabled: e.target.checked },
                  })
                }
                className="rounded border-neutral-300"
              />
              <span>Prepare cover prompt</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                disabled={!draft.coverImage.enabled}
                checked={draft.coverImage.autoGenerate}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    coverImage: { ...draft.coverImage, autoGenerate: e.target.checked },
                  })
                }
                className="rounded border-neutral-300"
              />
              <span>Auto-generate image</span>
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
              Image Style
            </label>
            <select
              value={draft.coverImage.style}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  coverImage: { ...draft.coverImage, style: e.target.value },
                })
              }
              className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs bg-white focus:border-[#7c3aed] outline-none"
            >
              {COVER_STYLE_OPTIONS.map((style) => (
                <option key={style} value={style}>
                  {style}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
              Dimensions / Aspect Ratio
            </label>
            <select
              value={draft.coverImage.aspectRatio}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  coverImage: {
                    ...draft.coverImage,
                    aspectRatio: e.target.value as BlogPostCoverAspectRatio,
                  },
                })
              }
              className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs bg-white focus:border-[#7c3aed] outline-none"
            >
              {ASPECT_RATIO_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
              Image Provider
            </label>
            <select
              value={draft.coverImage.providerSlug}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  coverImage: {
                    ...draft.coverImage,
                    providerSlug: e.target.value === 'openai' ? 'openai' : 'gemini',
                  },
                })
              }
              className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs bg-white focus:border-[#7c3aed] outline-none"
            >
              <option value="gemini">Google Gemini (Image)</option>
              <option value="openai">OpenAI (gpt-image-1)</option>
            </select>
          </div>
          <div className="md:col-span-3">
            <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
              Custom Cover Prompt Override (optional)
            </label>
            <textarea
              rows={2}
              value={draft.coverImage.customPrompt}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  coverImage: { ...draft.coverImage, customPrompt: e.target.value },
                })
              }
              placeholder="Leave blank to auto-generate a tailored prompt from each article's topic and sections."
              className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs focus:border-[#7c3aed] outline-none resize-y"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
