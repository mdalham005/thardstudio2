import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
import {
  Check,
  Code2,
  Copy,
  Eye,
  FileEdit,
  Globe,
  Image as ImageIcon,
  Loader2,
  Monitor,
  Plus,
  RefreshCw,
  Send,
  Smartphone,
  Sparkles,
  Tablet,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../../../lib/authContext.tsx';
import type {
  BlogPostCoverAspectRatio,
  CompletePostDraftPayload,
  CompletePostSection,
} from '../../../types/ai.ts';
import { copyTextToClipboard } from '../../../components/CopyableBlocks.tsx';
import { MediaPickerModal } from '../MediaModule.tsx';
import {
  ASPECT_RATIO_OPTIONS,
  COVER_STYLE_OPTIONS,
} from './BlogPostRequirementsPanel.tsx';

type PreviewTab = 'edit' | 'cover' | 'preview' | 'html';
type ViewportSize = 'desktop' | 'tablet' | 'mobile';

function escapeHtmlClient(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function markdownBodyToHtmlPreview(body: string): string {
  const lines = String(body || '').split('\n');
  const out: string[] = [];
  let inList = false;
  let inCodeFence = false;
  let codeFenceLang = '';
  let codeLines: string[] = [];

  const flushCode = () => {
    const cls =
      codeFenceLang && /^[a-z0-9_-]+$/i.test(codeFenceLang)
        ? ` class="language-${codeFenceLang.toLowerCase()}"`
        : '';
    out.push(`<pre><code${cls}>${escapeHtmlClient(codeLines.join('\n'))}</code></pre>`);
    codeLines = [];
    codeFenceLang = '';
    inCodeFence = false;
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (trimmed.startsWith('```')) {
      if (inList) {
        out.push('</ul>');
        inList = false;
      }
      if (!inCodeFence) {
        inCodeFence = true;
        codeFenceLang = trimmed.slice(3).trim().split(/\s+/)[0] || '';
        codeLines = [];
      } else {
        flushCode();
      }
      continue;
    }
    if (inCodeFence) {
      codeLines.push(rawLine);
      continue;
    }
    const line = trimmed;
    if (!line) {
      if (inList) {
        out.push('</ul>');
        inList = false;
      }
      continue;
    }
    if (/^[-*]\s+/.test(line)) {
      if (!inList) {
        out.push('<ul>');
        inList = true;
      }
      out.push(`<li>${escapeHtmlClient(line.replace(/^[-*]\s+/, ''))}</li>`);
      continue;
    }
    if (inList) {
      out.push('</ul>');
      inList = false;
    }
    out.push(`<p>${escapeHtmlClient(line)}</p>`);
  }
  if (inCodeFence) flushCode();
  if (inList) out.push('</ul>');
  return out.join('\n');
}

function buildHtmlSnapshot(post: CompletePostDraftPayload): string {
  const parts: string[] = ['<article>'];
  parts.push(`<h1>${escapeHtmlClient(post.title)}</h1>`);
  if (post.coverImage.imageUrl && !post.coverImage.imageUrl.startsWith('data:')) {
    parts.push('<figure>');
    parts.push(
      `<img src="${escapeHtmlClient(post.coverImage.imageUrl)}" alt="${escapeHtmlClient(post.coverImage.altText || post.title)}" width="1200" height="675" loading="eager" decoding="async" />`,
    );
    if (post.coverImage.caption) {
      parts.push(`<figcaption>${escapeHtmlClient(post.coverImage.caption)}</figcaption>`);
    }
    parts.push('</figure>');
  }
  if (post.intro.trim()) parts.push(markdownBodyToHtmlPreview(post.intro));
  for (const s of post.sections) {
    if (s.heading.trim()) parts.push(`<h2>${escapeHtmlClient(s.heading)}</h2>`);
    if (s.body.trim()) parts.push(markdownBodyToHtmlPreview(s.body));
  }
  if (post.conclusion.trim()) {
    parts.push('<h2>Conclusion</h2>');
    parts.push(markdownBodyToHtmlPreview(post.conclusion));
  }
  if (post.faqs.length > 0) {
    parts.push('<section class="faq">');
    parts.push('<h2>Frequently Asked Questions</h2>');
    for (const faq of post.faqs) {
      parts.push(`<h3>${escapeHtmlClient(faq.question)}</h3>`);
      parts.push(`<p>${escapeHtmlClient(faq.answer)}</p>`);
    }
    parts.push('</section>');
  }
  parts.push('</article>');
  return parts.join('\n');
}

export function CompletePostPreviewModal({
  open,
  initialPost,
  regeneratingFull,
  onClose,
  onRegenerateFull,
  onSavedOrPublished,
}: {
  open: boolean;
  initialPost: CompletePostDraftPayload | null;
  regeneratingFull: boolean;
  onClose: () => void;
  onRegenerateFull: () => Promise<void> | void;
  onSavedOrPublished: (result: {
    ideaId: number;
    postId: number;
    status: 'draft' | 'published';
    title: string;
    slug: string;
    mediaId: number | null;
  }) => void;
}) {
  const { authFetch } = useAuth();
  const [post, setPost] = useState<CompletePostDraftPayload | null>(initialPost);
  const [tagsInput, setTagsInput] = useState('');
  const [secondaryInput, setSecondaryInput] = useState('');
  const [activeTab, setActiveTab] = useState<PreviewTab>('preview');
  const [viewport, setViewport] = useState<ViewportSize>('desktop');
  const [regenSectionKey, setRegenSectionKey] = useState<string | null>(null);
  const [regenCoverBusy, setRegenCoverBusy] = useState(false);
  const [autoAltBusy, setAutoAltBusy] = useState(false);
  const [autoTagsBusy, setAutoTagsBusy] = useState(false);
  const [savingMode, setSavingMode] = useState<'draft' | 'publish' | null>(null);
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [mediaOpen, setMediaOpen] = useState(false);
  const [copiedHtml, setCopiedHtml] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setPost(initialPost);
    setTagsInput(initialPost?.tags.join(', ') || '');
    setSecondaryInput(initialPost?.secondaryKeywords.join(', ') || '');
    setConfirmPublish(false);
    setNotice(null);
    setError(null);
    setActiveTab('preview');
  }, [initialPost]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key === 'Escape' &&
        !mediaOpen &&
        !savingMode &&
        !regeneratingFull &&
        !regenCoverBusy &&
        !regenSectionKey
      ) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, mediaOpen, savingMode, regeneratingFull, regenCoverBusy, regenSectionKey, onClose]);

  const htmlOutput = useMemo(() => (post ? buildHtmlSnapshot(post) : ''), [post]);

  if (!open || !post) return null;

  const parseTags = () =>
    tagsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 25);

  const parseSecondary = () =>
    secondaryInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 20);

  const handleRegenerateSection = async (
    target: 'intro' | 'conclusion' | string,
  ) => {
    setRegenSectionKey(target);
    setError(null);
    setNotice(null);
    try {
      const secObj =
        target === 'intro'
          ? { key: 'intro', label: 'Introduction', kind: 'intro' as const, heading: '', body: post.intro, hidden: false }
          : target === 'conclusion'
            ? {
                key: 'conclusion',
                label: 'Conclusion',
                kind: 'conclusion' as const,
                heading: 'Conclusion',
                body: post.conclusion,
                hidden: false,
              }
            : (() => {
                const found = post.sections.find((s) => s.key === target);
                return found
                  ? {
                      key: found.key,
                      label: found.label || found.heading,
                      kind: 'section' as const,
                      heading: found.heading,
                      body: found.body,
                      hidden: false,
                    }
                  : null;
              })();

      if (!secObj) return;
      const res = await authFetch('/api/admin/ai/writer/section-action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'regenerate',
          topic: post.title,
          section: secObj,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Section regeneration failed');
      const updated = data.section as { heading?: string; body?: string };
      if (target === 'intro') {
        setPost((prev) => (prev ? { ...prev, intro: updated.body || prev.intro } : prev));
      } else if (target === 'conclusion') {
        setPost((prev) =>
          prev ? { ...prev, conclusion: updated.body || prev.conclusion } : prev,
        );
      } else {
        setPost((prev) =>
          prev
            ? {
                ...prev,
                sections: prev.sections.map((s) =>
                  s.key === target
                    ? {
                        ...s,
                        heading: updated.heading || s.heading,
                        body: updated.body || s.body,
                      }
                    : s,
                ),
              }
            : prev,
        );
      }
      setNotice(
        data.usedAi
          ? `Regenerated "${secObj.label}" with AI.`
          : `No live AI key available — kept "${secObj.label}" editable locally.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Section regeneration error');
    } finally {
      setRegenSectionKey(null);
    }
  };

  const handleRefreshCoverPrompt = async () => {
    setRegenCoverBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await authFetch(`/api/admin/ai/blog-ideas/${post.ideaId}/regenerate-cover`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: post.title,
          excerpt: post.excerpt,
          prompt: post.coverImage.prompt,
          style: post.coverImage.style,
          aspectRatio: post.coverImage.aspectRatio,
          providerSlug: post.coverImage.providerSlug,
          promptRecordId: post.coverImage.promptRecordId,
          filename: post.coverImage.filename,
          altText: post.coverImage.altText,
          caption: post.coverImage.caption,
          imageUrl: post.coverImage.imageUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not refresh cover prompt');
      setPost((prev) => (prev ? { ...prev, coverImage: data.coverImage } : prev));
      setNotice('Refreshed cover prompt — copy it into ChatGPT or Gemini, then upload your image.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Prompt refresh error');
    } finally {
      setRegenCoverBusy(false);
    }
  };

  const handleCopyCoverPrompt = async () => {
    const ok = await copyTextToClipboard(post.coverImage.prompt || '');
    if (ok) {
      setCopiedPrompt(true);
      setNotice('Copied cover image prompt to clipboard.');
      window.setTimeout(() => setCopiedPrompt(false), 1800);
    } else {
      setError('Could not copy prompt automatically.');
    }
  };

  const generateAutoCoverAlt = async (overrideImageUrl?: string, overrideFilename?: string) => {
    setAutoAltBusy(true);
    setError(null);
    try {
      const res = await authFetch('/api/admin/ai/image-alt/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          postTitle: post.title,
          focusKeyword: post.focusKeyword,
          category: post.category,
          useAi: true,
          images: [
            {
              key: 'cover',
              imageUrl: overrideImageUrl ?? post.coverImage.imageUrl,
              filename: overrideFilename ?? post.coverImage.filename,
              contextHeading: post.title,
              contextBody: post.excerpt || post.metaDescription,
              currentAlt: post.coverImage.altText,
            },
          ],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not generate AI alt text');
      const generated = data.results?.[0]?.altText;
      if (generated) {
        setPost((prev) =>
          prev
            ? { ...prev, coverImage: { ...prev.coverImage, altText: generated } }
            : prev,
        );
        setNotice(
          data.usedAi
            ? 'AI generated SEO alt text for the cover image.'
            : 'Generated descriptive SEO alt text for the cover image.',
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI alt text error');
    } finally {
      setAutoAltBusy(false);
    }
  };

  const handleAutoGenerateTags = async () => {
    setAutoTagsBusy(true);
    setError(null);
    try {
      const contentSample = [post.intro, ...post.sections.map((s) => `${s.heading} ${s.body}`)]
        .join('\n')
        .slice(0, 5000);
      const res = await authFetch('/api/admin/ai/writer/seo-assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: post.title,
          excerpt: post.excerpt || post.metaDescription,
          contentText: contentSample,
          focusKeyword: post.focusKeyword,
          secondaryKeywords: parseSecondary(),
          useAi: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not generate SEO tags');
      const suggested: string[] = Array.isArray(data?.seo?.tags) ? data.seo.tags : [];
      const current = parseTags();
      const seen = new Set(current.map((t) => t.toLowerCase()));
      const merged = [...current];
      for (const t of suggested) {
        const clean = String(t).trim();
        if (!clean || seen.has(clean.toLowerCase())) continue;
        seen.add(clean.toLowerCase());
        merged.push(clean);
        if (merged.length >= 25) break;
      }
      setTagsInput(merged.join(', '));
      setPost((prev) => (prev ? { ...prev, tags: merged } : prev));
      setNotice(`Expanded SEO tags to ${merged.length} tags.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Tag generation error');
    } finally {
      setAutoTagsBusy(false);
    }
  };

  const handleUploadCustomCover = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) {
      setError('Upload a PNG, JPG, WEBP, or GIF image.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setError('Image must be 4 MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (!dataUrl.startsWith('data:image/')) {
        setError('Could not read uploaded image.');
        return;
      }
      const cleanName = file.name.toLowerCase().replace(/[^a-z0-9._-]+/g, '-');
      setPost({
        ...post,
        coverImage: {
          ...post.coverImage,
          imageUrl: dataUrl,
          filename: cleanName,
          generatedByAi: false,
          note: 'Custom image uploaded — will be stored in Media Library when saved or published.',
        },
      });
      setNotice(`Loaded custom cover image "${file.name}".`);
      setError(null);
      if (!post.coverImage.altText?.trim() || /editorial/i.test(post.coverImage.altText)) {
        void generateAutoCoverAlt('', cleanName);
      }
    };
    reader.onerror = () => setError('Failed to read selected file.');
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (mode: 'draft' | 'publish') => {
    if (mode === 'publish' && !confirmPublish) {
      setConfirmPublish(true);
      return;
    }
    setSavingMode(mode);
    setError(null);
    setNotice(null);
    try {
      const res = await authFetch(`/api/admin/ai/blog-ideas/${post.ideaId}/save-or-publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          confirmed: mode === 'publish',
          post: {
            existingPostId: post.existingPostId ?? null,
            title: post.title,
            metaTitle: post.metaTitle,
            metaDescription: post.metaDescription,
            slug: post.slug,
            category: post.category,
            tags: parseTags(),
            focusKeyword: post.focusKeyword,
            secondaryKeywords: parseSecondary(),
            excerpt: post.excerpt,
            intro: post.intro,
            sections: post.sections,
            conclusion: post.conclusion,
            faqs: post.faqs.filter((f) => f.question.trim() && f.answer.trim()),
            coverImage: {
              prompt: post.coverImage.prompt,
              imageUrl: post.coverImage.imageUrl,
              filename: post.coverImage.filename,
              altText: post.coverImage.altText,
              caption: post.coverImage.caption,
            },
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Failed to ${mode}`);
      setConfirmPublish(false);
      onSavedOrPublished({
        ideaId: post.ideaId,
        postId: data.postId,
        status: data.status,
        title: data.title,
        slug: data.slug,
        mediaId: data.mediaId ?? null,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to ${mode}`);
    } finally {
      setSavingMode(null);
    }
  };

  const handleCopyHtml = async () => {
    const ok = await copyTextToClipboard(htmlOutput);
    if (ok) {
      setCopiedHtml(true);
      window.setTimeout(() => setCopiedHtml(false), 1800);
    } else {
      setError('Clipboard unavailable.');
    }
  };

  const updateSection = (idx: number, patch: Partial<CompletePostSection>) => {
    setPost({
      ...post,
      sections: post.sections.map((s, i) => (i === idx ? { ...s, ...patch } : s)),
    });
  };

  const addSection = () => {
    const nextIdx = post.sections.length + 1;
    setPost({
      ...post,
      sections: [
        ...post.sections,
        {
          key: `sec_${Date.now().toString(36)}`,
          label: `Section ${nextIdx}`,
          kind: 'section',
          heading: `New Section ${nextIdx}`,
          body: '',
        },
      ],
    });
  };

  const removeSection = (idx: number) => {
    setPost({
      ...post,
      sections: post.sections.filter((_, i) => i !== idx),
    });
  };

  const previewWidthClass =
    viewport === 'mobile'
      ? 'max-w-[390px]'
      : viewport === 'tablet'
        ? 'max-w-[768px]'
        : 'max-w-3xl';

  const busy = Boolean(savingMode || regeneratingFull || regenCoverBusy || regenSectionKey);

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Preview and Publish Complete AI Post"
        onClick={() => {
          if (!busy) onClose();
        }}
        className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-2 sm:p-4"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="bg-white rounded-3xl w-full max-w-6xl max-h-[92dvh] flex flex-col overflow-hidden shadow-2xl"
        >
          {/* Header */}
          <div className="px-4 sm:px-6 py-3.5 border-b border-neutral-200 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-base font-bold text-neutral-950 truncate">
                  Complete Post Preview &amp; Publisher
                </h2>
                <span className="text-[11px] font-medium text-neutral-500">
                  {post.usedAi ? `${post.tokensUsed} tokens` : 'Local structured draft'}
                </span>
              </div>
              <p className="text-[11px] text-neutral-500 truncate">
                Review, edit sections or cover image, then save as draft or explicitly publish to your blog CMS.
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              aria-label="Close preview"
              className="p-2 rounded-xl hover:bg-neutral-100 text-neutral-600 disabled:opacity-40 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Tab Bar */}
          <div className="px-4 sm:px-6 py-2.5 border-b border-neutral-100 bg-neutral-50 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                { id: 'preview' as const, label: 'Live Preview', icon: Eye },
                { id: 'edit' as const, label: 'Edit Content & SEO', icon: FileEdit },
                { id: 'cover' as const, label: 'Edit Cover Image', icon: ImageIcon },
                { id: 'html' as const, label: 'Publication HTML', icon: Code2 },
              ].map((t) => {
                const Icon = t.icon;
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-neutral-950 text-white'
                        : 'text-neutral-600 hover:bg-neutral-200/70'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {activeTab === 'preview' && (
              <div className="inline-flex items-center gap-1 rounded-xl border border-neutral-200 bg-white p-0.5">
                {[
                  { id: 'desktop' as const, icon: Monitor, label: 'Desktop' },
                  { id: 'tablet' as const, icon: Tablet, label: 'Tablet' },
                  { id: 'mobile' as const, icon: Smartphone, label: 'Mobile' },
                ].map((vp) => {
                  const Icon = vp.icon;
                  return (
                    <button
                      key={vp.id}
                      type="button"
                      onClick={() => setViewport(vp.id)}
                      aria-label={`${vp.label} preview`}
                      className={`p-1.5 rounded-lg cursor-pointer ${
                        viewport === vp.id
                          ? 'bg-neutral-950 text-white'
                          : 'text-neutral-500 hover:text-neutral-800'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Alerts */}
          {(post.note || post.coverImage.note || notice || error) && (
            <div className="px-4 sm:px-6 pt-3 space-y-2">
              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700">
                  {error}
                </div>
              )}
              {notice && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-800">
                  {notice}
                </div>
              )}
              {post.note && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-[11px] text-amber-800">
                  {post.note}
                </div>
              )}
              {post.coverImage.note && (
                <div className="rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-2 text-[11px] text-neutral-700">
                  Cover image: {post.coverImage.note}
                </div>
              )}
            </div>
          )}

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            {activeTab === 'preview' && (
              <div className={`mx-auto ${previewWidthClass} space-y-6 transition-all`}>
                <div className="rounded-2xl border border-neutral-200 bg-white p-5 sm:p-8 space-y-5">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-neutral-500">
                      <span className="font-semibold text-[#7c3aed]">{post.category}</span>
                      <span>·</span>
                      <span className="font-mono">/blog/{post.slug}</span>
                    </div>
                    <h1 className="font-display text-2xl sm:text-3xl font-bold text-neutral-950 leading-tight">
                      {post.title}
                    </h1>
                    <p className="text-sm text-neutral-600">{post.excerpt}</p>
                  </div>

                  {post.coverImage.imageUrl && (
                    <figure className="space-y-1.5">
                      <img
                        src={post.coverImage.imageUrl}
                        alt={post.coverImage.altText || post.title}
                        width={1200}
                        height={675}
                        decoding="async"
                        className="w-full rounded-2xl object-cover max-h-[420px] bg-neutral-100"
                      />
                      {post.coverImage.caption && (
                        <figcaption className="text-[11px] text-neutral-500 text-center">
                          {post.coverImage.caption}
                        </figcaption>
                      )}
                    </figure>
                  )}

                  {post.intro && (
                    <div className="text-sm leading-relaxed text-neutral-800 whitespace-pre-line">
                      {post.intro}
                    </div>
                  )}

                  {post.sections.map((sec) => (
                    <section key={sec.key} className="space-y-2">
                      <h2 className="font-display text-lg font-bold text-neutral-950">
                        {sec.heading}
                      </h2>
                      <div className="text-sm leading-relaxed text-neutral-700 whitespace-pre-line">
                        {sec.body}
                      </div>
                    </section>
                  ))}

                  {post.conclusion && (
                    <section className="space-y-2 pt-2 border-t border-neutral-100">
                      <h2 className="font-display text-lg font-bold text-neutral-950">
                        Conclusion
                      </h2>
                      <div className="text-sm leading-relaxed text-neutral-700 whitespace-pre-line">
                        {post.conclusion}
                      </div>
                    </section>
                  )}

                  {post.faqs.length > 0 && (
                    <section className="space-y-3 pt-4 border-t border-neutral-100">
                      <h2 className="font-display text-lg font-bold text-neutral-950">
                        Frequently Asked Questions
                      </h2>
                      <div className="space-y-2.5">
                        {post.faqs.map((faq, idx) => (
                          <div key={idx} className="rounded-xl bg-neutral-50 p-3.5 space-y-1">
                            <div className="text-xs font-bold text-neutral-900">
                              {faq.question}
                            </div>
                            <div className="text-xs text-neutral-600 leading-relaxed">
                              {faq.answer}
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {post.appliedBacklinks && post.appliedBacklinks.length > 0 && (
                    <div className="rounded-xl border border-violet-200 bg-violet-50/40 p-4 text-[11px] space-y-1.5">
                      <div className="font-semibold text-neutral-900">
                        Backlinks to Existing Related Posts ({post.appliedBacklinks.length})
                      </div>
                      <div className="space-y-1">
                        {post.appliedBacklinks.map((link) => (
                          <div key={link.id} className="flex items-center justify-between gap-2">
                            <span className="font-medium text-neutral-800 truncate">
                              {link.title}
                            </span>
                            <span className="font-mono text-[10px] text-[#7c3aed] shrink-0">
                              {link.url}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 text-[11px] space-y-1">
                    <div className="font-semibold text-neutral-800">Search Snippet Preview</div>
                    <div className="text-[#1a0dab] text-sm font-medium truncate">
                      {post.metaTitle || post.title}
                    </div>
                    <div className="text-emerald-700 font-mono truncate">
                      /blog/{post.slug}
                    </div>
                    <div className="text-neutral-600">{post.metaDescription}</div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'edit' && (
              <div className="space-y-5 max-w-4xl mx-auto">
                {/* Core & SEO Meta */}
                <div className="rounded-2xl border border-neutral-200 p-4 space-y-3">
                  <h3 className="text-xs font-bold text-neutral-900">Article &amp; SEO Metadata</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="md:col-span-2">
                      <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                        Title
                      </label>
                      <input
                        type="text"
                        value={post.title}
                        onChange={(e) => setPost({ ...post, title: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                        URL Slug
                      </label>
                      <input
                        type="text"
                        value={post.slug}
                        onChange={(e) => setPost({ ...post, slug: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                        Category
                      </label>
                      <input
                        type="text"
                        value={post.category}
                        onChange={(e) => setPost({ ...post, category: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                        Meta Title ({post.metaTitle.length}/70)
                      </label>
                      <input
                        type="text"
                        value={post.metaTitle}
                        onChange={(e) => setPost({ ...post, metaTitle: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                        Focus Keyword
                      </label>
                      <input
                        type="text"
                        value={post.focusKeyword}
                        onChange={(e) => setPost({ ...post, focusKeyword: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                        Meta Description ({post.metaDescription.length}/160)
                      </label>
                      <textarea
                        rows={2}
                        value={post.metaDescription}
                        onChange={(e) => setPost({ ...post, metaDescription: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs resize-y"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label className="text-[11px] font-semibold text-neutral-600">
                          Tags ({parseTags().length}/25 · recommended 10–14+)
                        </label>
                        <button
                          type="button"
                          disabled={busy || autoTagsBusy}
                          onClick={() => void handleAutoGenerateTags()}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#7c3aed] hover:underline disabled:opacity-50 cursor-pointer"
                        >
                          {autoTagsBusy ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Sparkles className="w-3 h-3" />
                          )}
                          <span>{autoTagsBusy ? 'Generating...' : 'Auto Tags (10–14+)'}</span>
                        </button>
                      </div>
                      <input
                        type="text"
                        value={tagsInput}
                        onChange={(e) => setTagsInput(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                        Secondary Keywords (comma-separated)
                      </label>
                      <input
                        type="text"
                        value={secondaryInput}
                        onChange={(e) => setSecondaryInput(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                        Excerpt
                      </label>
                      <textarea
                        rows={2}
                        value={post.excerpt}
                        onChange={(e) => setPost({ ...post, excerpt: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs resize-y"
                      />
                    </div>
                  </div>
                </div>

                {/* Intro */}
                <div className="rounded-2xl border border-neutral-200 p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-neutral-900">Introduction</span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleRegenerateSection('intro')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-neutral-200 text-[11px] font-semibold text-neutral-700 hover:bg-neutral-50 disabled:opacity-50 cursor-pointer"
                    >
                      {regenSectionKey === 'intro' ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <RefreshCw className="w-3 h-3" />
                      )}
                      <span>Regenerate</span>
                    </button>
                  </div>
                  <textarea
                    rows={4}
                    value={post.intro}
                    onChange={(e) => setPost({ ...post, intro: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs resize-y"
                  />
                </div>

                {/* Sections */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold text-neutral-900">Body Sections</h3>
                    <button
                      type="button"
                      onClick={addSection}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-neutral-200 text-[11px] font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add Section</span>
                    </button>
                  </div>
                  {post.sections.map((sec, idx) => (
                    <div key={sec.key} className="rounded-2xl border border-neutral-200 p-4 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <input
                          type="text"
                          value={sec.heading}
                          onChange={(e) => updateSection(idx, { heading: e.target.value })}
                          className="flex-1 px-3 py-1.5 rounded-lg border border-neutral-200 text-xs font-semibold"
                        />
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleRegenerateSection(sec.key)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 text-[11px] font-semibold text-neutral-700 hover:bg-neutral-50 disabled:opacity-50 cursor-pointer"
                        >
                          {regenSectionKey === sec.key ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <RefreshCw className="w-3 h-3" />
                          )}
                          <span>Regenerate</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => removeSection(idx)}
                          aria-label="Remove section"
                          className="p-1.5 rounded-lg text-neutral-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <textarea
                        rows={5}
                        value={sec.body}
                        onChange={(e) => updateSection(idx, { body: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs resize-y"
                      />
                    </div>
                  ))}
                </div>

                {/* Conclusion */}
                <div className="rounded-2xl border border-neutral-200 p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-neutral-900">Conclusion</span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleRegenerateSection('conclusion')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-neutral-200 text-[11px] font-semibold text-neutral-700 hover:bg-neutral-50 disabled:opacity-50 cursor-pointer"
                    >
                      {regenSectionKey === 'conclusion' ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <RefreshCw className="w-3 h-3" />
                      )}
                      <span>Regenerate</span>
                    </button>
                  </div>
                  <textarea
                    rows={3}
                    value={post.conclusion}
                    onChange={(e) => setPost({ ...post, conclusion: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs resize-y"
                  />
                </div>

                {/* FAQs */}
                <div className="rounded-2xl border border-neutral-200 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-neutral-900">FAQs (FAQPage Schema)</span>
                    <button
                      type="button"
                      onClick={() =>
                        setPost({
                          ...post,
                          faqs: [...post.faqs, { question: '', answer: '' }],
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-neutral-200 text-[11px] font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add FAQ</span>
                    </button>
                  </div>
                  {post.faqs.map((faq, idx) => (
                    <div key={idx} className="rounded-xl bg-neutral-50 p-3 space-y-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={faq.question}
                          onChange={(e) =>
                            setPost({
                              ...post,
                              faqs: post.faqs.map((f, i) =>
                                i === idx ? { ...f, question: e.target.value } : f,
                              ),
                            })
                          }
                          placeholder="Question"
                          className="flex-1 px-3 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs font-semibold"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setPost({
                              ...post,
                              faqs: post.faqs.filter((_, i) => i !== idx),
                            })
                          }
                          aria-label="Delete FAQ"
                          className="p-1.5 rounded-lg text-neutral-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <textarea
                        rows={2}
                        value={faq.answer}
                        onChange={(e) =>
                          setPost({
                            ...post,
                            faqs: post.faqs.map((f, i) =>
                              i === idx ? { ...f, answer: e.target.value } : f,
                            ),
                          })
                        }
                        placeholder="Answer"
                        className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs resize-y"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'cover' && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 max-w-5xl mx-auto">
                <div className="space-y-3">
                  <div className="rounded-2xl border border-neutral-200 bg-neutral-100 overflow-hidden">
                    <img
                      src={post.coverImage.imageUrl}
                      alt={post.coverImage.altText || post.title}
                      width={1200}
                      height={675}
                      decoding="async"
                      className="w-full aspect-video object-cover"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-800 hover:bg-neutral-50 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Custom Image</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        onChange={handleUploadCustomCover}
                        className="sr-only"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => setMediaOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-800 hover:bg-neutral-50 cursor-pointer"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>Pick from Media Library</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="block text-[11px] font-semibold text-neutral-700">
                        Cover Image Prompt (for ChatGPT / Gemini)
                      </label>
                      <button
                        type="button"
                        onClick={() => void handleCopyCoverPrompt()}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#7c3aed] hover:underline cursor-pointer"
                      >
                        {copiedPrompt ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedPrompt ? 'Copied!' : 'Copy Prompt'}</span>
                      </button>
                    </div>
                    <textarea
                      rows={4}
                      value={post.coverImage.prompt}
                      onChange={(e) =>
                        setPost({
                          ...post,
                          coverImage: { ...post.coverImage, prompt: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs resize-y"
                    />
                    <p className="text-[10px] text-neutral-500 mt-1">
                      No images are generated here. Copy this prompt into ChatGPT or Gemini, then upload the result on the left.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
                        Style
                      </label>
                      <select
                        value={post.coverImage.style}
                        onChange={(e) =>
                          setPost({
                            ...post,
                            coverImage: { ...post.coverImage, style: e.target.value },
                          })
                        }
                        className="w-full px-2.5 py-2 rounded-xl border border-neutral-200 text-xs bg-white"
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
                        Ratio
                      </label>
                      <select
                        value={post.coverImage.aspectRatio}
                        onChange={(e) =>
                          setPost({
                            ...post,
                            coverImage: {
                              ...post.coverImage,
                              aspectRatio: e.target.value as BlogPostCoverAspectRatio,
                            },
                          })
                        }
                        className="w-full px-2.5 py-2 rounded-xl border border-neutral-200 text-xs bg-white"
                      >
                        {ASPECT_RATIO_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.value}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={regenCoverBusy}
                    onClick={() => void handleRefreshCoverPrompt()}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
                  >
                    {regenCoverBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    <span>{regenCoverBusy ? 'Drafting Prompt...' : 'Refresh Cover Prompt'}</span>
                  </button>

                  <div className="pt-2 border-t border-neutral-100 space-y-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
                        SEO Filename
                      </label>
                      <input
                        type="text"
                        value={post.coverImage.filename}
                        onChange={(e) =>
                          setPost({
                            ...post,
                            coverImage: { ...post.coverImage, filename: e.target.value },
                          })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label className="text-[11px] font-semibold text-neutral-700">
                          ALT Text (SEO)
                        </label>
                        <button
                          type="button"
                          disabled={busy || autoAltBusy}
                          onClick={() => void generateAutoCoverAlt()}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#7c3aed] hover:underline disabled:opacity-50 cursor-pointer"
                        >
                          {autoAltBusy ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Sparkles className="w-3 h-3" />
                          )}
                          <span>{autoAltBusy ? 'Generating Alt...' : 'Auto AI Alt'}</span>
                        </button>
                      </div>
                      <input
                        type="text"
                        value={post.coverImage.altText}
                        onChange={(e) =>
                          setPost({
                            ...post,
                            coverImage: { ...post.coverImage, altText: e.target.value },
                          })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
                        Caption
                      </label>
                      <input
                        type="text"
                        value={post.coverImage.caption}
                        onChange={(e) =>
                          setPost({
                            ...post,
                            coverImage: { ...post.coverImage, caption: e.target.value },
                          })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'html' && (
              <div className="max-w-4xl mx-auto space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-neutral-700">
                    Publication-Ready Sanitized HTML
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyHtml()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                  >
                    {copiedHtml ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy HTML</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="rounded-2xl border border-neutral-200 bg-neutral-950 text-neutral-100 p-4 text-[11px] font-mono overflow-x-auto whitespace-pre-wrap leading-relaxed">
                  {htmlOutput}
                </pre>
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <div className="px-4 sm:px-6 py-3.5 border-t border-neutral-200 bg-neutral-50">
            {confirmPublish ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-neutral-800">
                  <Globe className="w-4 h-4 text-[#7c3aed] shrink-0" />
                  <span>
                    Publish <strong>&ldquo;{post.title}&rdquo;</strong> live at{' '}
                    <span className="font-mono">/blog/{post.slug}</span> with its featured cover and SEO metadata?
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmPublish(false)}
                    className="px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSubmit('publish')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                  >
                    {savingMode === 'publish' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    <span>{savingMode === 'publish' ? 'Publishing...' : 'Confirm & Publish Now'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void onRegenerateFull()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-800 hover:bg-neutral-50 disabled:opacity-50 cursor-pointer"
                  >
                    {regeneratingFull ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    <span>Regenerate Post</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setActiveTab('cover')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-800 hover:bg-neutral-50 disabled:opacity-50 cursor-pointer"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>Edit Cover</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSubmit('draft')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-neutral-300 bg-white text-xs font-semibold text-neutral-900 hover:bg-neutral-100 disabled:opacity-50 cursor-pointer"
                  >
                    {savingMode === 'draft' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <FileEdit className="w-3.5 h-3.5" />
                    )}
                    <span>{savingMode === 'draft' ? 'Saving...' : 'Save as Draft'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSubmit('publish')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Publish Now</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <MediaPickerModal
        open={mediaOpen}
        onClose={() => setMediaOpen(false)}
        onSelect={(url, altText) => {
          const cleanAlt = (altText || '').trim();
          setPost((prev) =>
            prev
              ? {
                  ...prev,
                  coverImage: {
                    ...prev.coverImage,
                    imageUrl: url,
                    altText: cleanAlt || prev.coverImage.altText,
                    generatedByAi: false,
                    note: 'Selected from Media Library.',
                  },
                }
              : prev,
          );
          setNotice('Updated cover image from Media Library.');
          if (!cleanAlt) {
            void generateAutoCoverAlt(url);
          }
        }}
      />
    </>
  );
}
