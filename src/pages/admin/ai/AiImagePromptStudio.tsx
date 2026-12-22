import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  Loader2,
  Pencil,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { copyTextToClipboard } from '../../../components/CopyableBlocks.tsx';
import { useAuth } from '../../../lib/authContext.tsx';
import type { AiImagePromptItem, AiImagePurpose } from '../../../types/ai.ts';
import type { BlogPost } from '../../../types/cms.ts';

type TargetTool = 'both' | 'chatgpt' | 'gemini';
type CountOption = 'auto' | 1 | 2 | 3 | 4 | 5 | 6;

const STYLE_PRESETS = [
  'Editorial photography',
  'Minimal flat illustration',
  'Clean 3D isometric render',
  'Soft studio product photography',
  'Modern infographic diagram',
  'Warm watercolor editorial',
];

function formatTargetTool(tool?: string): string {
  if (tool === 'chatgpt') return 'ChatGPT';
  if (tool === 'gemini') return 'Gemini';
  return 'ChatGPT & Gemini';
}

function PromptResultCard({
  item,
  linkedPostTitle,
  onSaveEdit,
  onDelete,
}: {
  item: AiImagePromptItem;
  linkedPostTitle?: string;
  onSaveEdit: (id: number, text: string) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [draftText, setDraftText] = useState(item.editedPrompt || item.generatedPrompt);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle');
  const [altCopyState, setAltCopyState] = useState<'idle' | 'copied'>('idle');

  const promptText = item.editedPrompt || item.generatedPrompt;

  useEffect(() => {
    setDraftText(item.editedPrompt || item.generatedPrompt);
  }, [item.editedPrompt, item.generatedPrompt]);

  const handleCopyPrompt = async () => {
    const ok = await copyTextToClipboard(promptText);
    setCopyState(ok ? 'copied' : 'error');
    window.setTimeout(() => setCopyState('idle'), 2000);
  };

  const handleCopyAlt = async () => {
    if (!item.altText) return;
    const ok = await copyTextToClipboard(item.altText);
    if (ok) {
      setAltCopyState('copied');
      window.setTimeout(() => setAltCopyState('idle'), 1800);
    }
  };

  const handleSave = async () => {
    if (draftText.trim().length < 5) return;
    setSaving(true);
    try {
      await onSaveEdit(item.id, draftText.trim());
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await onDelete(item.id);
    } finally {
      setDeleting(false);
    }
  };

  const effectiveBlogTitle = linkedPostTitle || item.blogTitle;

  return (
    <div className="rounded-2xl border border-[#7c3aed]/25 bg-gradient-to-br from-[#f8f6ff] via-white to-[#fff8f4] overflow-hidden shadow-xs">
      <div className="px-4 sm:px-5 pt-4 pb-3 flex flex-wrap items-start justify-between gap-3 border-b border-[#7c3aed]/10">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] font-mono font-bold uppercase tracking-wider text-[#6d28d9]">
            <span>{item.placement || item.purpose.replace(/_/g, ' ')}</span>
            <span className="text-neutral-300">·</span>
            <span className="text-neutral-600">{item.aspectRatio}</span>
            <span className="text-neutral-300">·</span>
            <span className="text-neutral-600">{formatTargetTool(item.targetTool)}</span>
          </div>
          <h3 className="font-display text-sm sm:text-base font-bold text-neutral-950 leading-snug">
            {item.title}
          </h3>
          {effectiveBlogTitle && (
            <div className="inline-flex items-center gap-1.5 text-[11px] text-neutral-500">
              <FileText className="w-3 h-3 text-[#7c3aed] shrink-0" />
              <span className="truncate">{effectiveBlogTitle}</span>
            </div>
          )}
          {item.whyNeeded && (
            <p className="text-xs text-neutral-600 leading-relaxed pt-0.5">{item.whyNeeded}</p>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!editing && (
            <button
              type="button"
              onClick={() => {
                setDraftText(promptText);
                setEditing(true);
              }}
              aria-label="Edit prompt"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-neutral-200 bg-white text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
            >
              <Pencil className="w-3 h-3" />
              <span className="hidden sm:inline">Edit</span>
            </button>
          )}
          <button
            type="button"
            disabled={deleting}
            onClick={() => void handleDelete()}
            aria-label="Delete prompt"
            className="inline-flex items-center justify-center p-1.5 rounded-xl border border-neutral-200 bg-white text-neutral-500 hover:text-red-600 hover:border-red-200 hover:bg-red-50 disabled:opacity-50 cursor-pointer"
          >
            {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => void handleCopyPrompt()}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              copyState === 'copied'
                ? 'bg-emerald-600 text-white'
                : copyState === 'error'
                  ? 'bg-red-600 text-white'
                  : 'bg-neutral-950 text-white hover:bg-neutral-800'
            }`}
          >
            {copyState === 'copied' ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Copied!</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>{copyState === 'error' ? 'Failed' : 'Copy Prompt'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      <div className="px-4 sm:px-5 py-4 space-y-3">
        {editing ? (
          <div className="space-y-2.5">
            <textarea
              rows={5}
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#7c3aed]/30 bg-white text-sm leading-relaxed text-neutral-900 focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/25"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setDraftText(promptText);
                  setEditing(false);
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-neutral-200 bg-white text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancel</span>
              </button>
              <button
                type="button"
                disabled={saving || draftText.trim().length < 5}
                onClick={() => void handleSave()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>Save Prompt</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-xl bg-white/90 border border-neutral-200/80 px-4 py-3.5 text-sm leading-relaxed text-neutral-900 whitespace-pre-wrap break-words font-sans select-all">
            {promptText}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-500">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
            <span>
              Style: <strong className="font-semibold text-neutral-700">{item.visualStyle}</strong>
            </span>
            {item.altText && (
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <span className="truncate max-w-[360px]">
                  ALT: <span className="text-neutral-700">{item.altText}</span>
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyAlt()}
                  className="text-[#7c3aed] font-semibold hover:underline cursor-pointer shrink-0"
                >
                  {altCopyState === 'copied' ? 'Copied!' : 'Copy ALT'}
                </button>
              </span>
            )}
          </div>
          <span className="text-neutral-400">Paste directly into {formatTargetTool(item.targetTool)}</span>
        </div>
      </div>
    </div>
  );
}

export function AiImagePromptStudio() {
  const { authFetch } = useAuth();
  const [items, setItems] = useState<AiImagePromptItem[]>([]);
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedPostId, setSelectedPostId] = useState<number | ''>('');
  const [countOption, setCountOption] = useState<CountOption>('auto');
  const [targetTool, setTargetTool] = useState<TargetTool>('both');
  const [visualStyle, setVisualStyle] = useState('Editorial photography');
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '4:3' | '1:1' | '3:4' | '9:16'>('16:9');
  const [notes, setNotes] = useState('');

  // Manual custom mode fields (when no blog post selected)
  const [manualTitle, setManualTitle] = useState('');
  const [purpose, setPurpose] = useState<AiImagePurpose>('featured_image');

  const [filterPost, setFilterPost] = useState<'all' | 'manual' | number>('all');
  const [copiedAll, setCopiedAll] = useState(false);

  const [generating, setGenerating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const postTitleMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const p of posts) {
      map.set(p.id, p.title);
    }
    return map;
  }, [posts]);

  const selectedPost = useMemo(
    () => (selectedPostId ? posts.find((p) => p.id === selectedPostId) || null : null),
    [posts, selectedPostId],
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [imgRes, postsRes] = await Promise.all([
        authFetch('/api/admin/ai/image-studio'),
        authFetch('/api/admin/blog'),
      ]);
      if (imgRes.ok) {
        const d = await imgRes.json();
        setItems(d.items || []);
      } else {
        const errBody = (await imgRes.json().catch(() => null)) as { error?: string } | null;
        setError(errBody?.error || 'Could not load saved image prompts.');
      }
      if (postsRes.ok) {
        const pd = await postsRes.json();
        setPosts(Array.isArray(pd) ? pd : Array.isArray(pd.posts) ? pd.posts : []);
      }
    } catch {
      setError('Failed to connect to the server while loading prompts.');
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleGenerateFromBlog = async () => {
    if (!selectedPostId) return;
    setGenerating(true);
    setError(null);
    setNotice(null);
    try {
      const res = await authFetch('/api/admin/ai/image-studio/blog-prompts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          postId: selectedPostId,
          count: countOption,
          visualStyle: visualStyle.trim() || 'Editorial photography',
          aspectRatio,
          targetTool,
          notes: notes.trim(),
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Failed to analyze blog post');
      const created: AiImagePromptItem[] = Array.isArray(d.items) ? d.items : [];
      setItems((prev) => [...created, ...prev]);
      setFilterPost(selectedPostId);
      setNotes('');
      setNotice(
        `Read "${d.postTitle}" (${d.wordCount} words, ${d.sectionsAnalyzed} section${d.sectionsAnalyzed === 1 ? '' : 's'}) and generated ${created.length} copyable prompt${created.length === 1 ? '' : 's'} for ${formatTargetTool(targetTool)}.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Blog analysis failed');
    } finally {
      setGenerating(false);
    }
  };

  const handleGenerateManual = async () => {
    if (manualTitle.trim().length < 2) {
      setError('Select a blog post or enter an image title/subject.');
      return;
    }
    setGenerating(true);
    setError(null);
    setNotice(null);
    try {
      const res = await authFetch('/api/admin/ai/image-studio/prompt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: manualTitle.trim(),
          purpose,
          visualStyle: visualStyle.trim() || 'Editorial photography',
          aspectRatio,
          sourceContext: notes.trim(),
          targetTool,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Failed to generate prompt');
      setItems((prev) => [d.item, ...prev]);
      setFilterPost('manual');
      setManualTitle('');
      setNotes('');
      setNotice(`Prompt ready! Copy and paste it directly into ${formatTargetTool(targetTool)}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Prompt creation failed');
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveEdit = async (id: number, text: string) => {
    setError(null);
    const res = await authFetch(`/api/admin/ai/image-studio/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ editedPrompt: text }),
    });
    const d = await res.json();
    if (!res.ok) {
      setError(d.error || 'Failed to save prompt edits.');
      return;
    }
    setItems((prev) => prev.map((it) => (it.id === id ? d.item : it)));
    setNotice('Prompt edits saved.');
  };

  const handleDelete = async (id: number) => {
    setError(null);
    const res = await authFetch(`/api/admin/ai/image-studio/${id}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      const d = (await res.json().catch(() => null)) as { error?: string } | null;
      setError(d?.error || 'Failed to delete prompt.');
      return;
    }
    setItems((prev) => prev.filter((it) => it.id !== id));
  };

  const filteredItems = useMemo(() => {
    if (filterPost === 'all') return items;
    if (filterPost === 'manual') return items.filter((it) => !it.postId);
    return items.filter((it) => it.postId === filterPost);
  }, [items, filterPost]);

  const linkedPostIds = useMemo(() => {
    const ids = new Set<number>();
    for (const it of items) {
      if (it.postId) ids.add(it.postId);
    }
    return Array.from(ids);
  }, [items]);

  const handleCopyAllVisible = async () => {
    if (filteredItems.length === 0) return;
    const bundle = filteredItems
      .map(
        (it, idx) =>
          `[${idx + 1}] ${it.title} (${it.placement || it.purpose.replace(/_/g, ' ')} · ${it.aspectRatio})\n${it.editedPrompt || it.generatedPrompt}${it.altText ? `\nALT: ${it.altText}` : ''}`,
      )
      .join('\n\n---\n\n');
    const ok = await copyTextToClipboard(bundle);
    if (ok) {
      setCopiedAll(true);
      setNotice(`Copied ${filteredItems.length} prompt${filteredItems.length === 1 ? '' : 's'} to clipboard.`);
      window.setTimeout(() => setCopiedAll(false), 2000);
    } else {
      setError('Could not copy prompts automatically. Please copy each block manually.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-neutral-950">
            AI Image Prompt Studio
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Prompt-only workflow — pick a blog post and AI reads the full article to write copy-paste image prompts for ChatGPT or Gemini. No images are generated here.
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs bg-white border border-neutral-200 rounded-xl px-4 py-2">
          <div>
            <span className="text-neutral-500">Prompts:</span>{' '}
            <span className="font-bold text-neutral-950 tabular-nums">{items.length}</span>
          </div>
          <div>
            <span className="text-neutral-500">Blog Posts:</span>{' '}
            <span className="font-bold text-neutral-950 tabular-nums">{linkedPostIds.length}</span>
          </div>
          <span className="text-[#7c3aed] font-semibold">ChatGPT &amp; Gemini</span>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Blog Selector + Prompt Composer */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-4">
        <div>
          <label className="block text-xs font-semibold text-neutral-800 mb-1.5">
            Select Blog Post (recommended)
          </label>
          <select
            value={selectedPostId}
            onChange={(e) => setSelectedPostId(e.target.value ? Number(e.target.value) : '')}
            className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 bg-white text-sm font-medium text-neutral-900 focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/25"
          >
            <option value="">Manual topic (no blog post selected)</option>
            {posts.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title} · {p.category} ({p.status})
              </option>
            ))}
          </select>
        </div>

        {selectedPost ? (
          <div className="rounded-xl border border-[#7c3aed]/20 bg-[#f8f6ff] px-4 py-3 flex items-start gap-3">
            <BookOpen className="w-4 h-4 text-[#7c3aed] shrink-0 mt-0.5" />
            <div className="min-w-0 space-y-0.5">
              <div className="text-xs font-bold text-neutral-950 truncate">{selectedPost.title}</div>
              <p className="text-[11px] text-neutral-600 line-clamp-2">
                {selectedPost.excerpt || 'AI will read the full article headings and body sections to decide every visual prompt this post needs.'}
              </p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Image Title / Subject
              </label>
              <input
                type="text"
                value={manualTitle}
                onChange={(e) => setManualTitle(e.target.value)}
                placeholder="e.g. Minimal morning desk with smartphone habit widget"
                className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">Purpose</label>
              <select
                value={purpose}
                onChange={(e) => setPurpose(e.target.value as AiImagePurpose)}
                className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
              >
                <option value="featured_image">Featured Image</option>
                <option value="blog_cover">Blog Cover</option>
                <option value="blog_thumbnail">Blog Thumbnail</option>
                <option value="section_illustration">Section Illustration</option>
                <option value="social_media">Social Media</option>
                <option value="custom">Custom</option>
              </select>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {selectedPost && (
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                How Many Prompts?
              </label>
              <select
                value={countOption}
                onChange={(e) => {
                  const val = e.target.value;
                  setCountOption(val === 'auto' ? 'auto' : (Number(val) as CountOption));
                }}
                className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
              >
                <option value="auto">Auto (AI decides per post)</option>
                <option value={1}>1 Prompt (Cover only)</option>
                <option value={2}>2 Prompts</option>
                <option value={3}>3 Prompts</option>
                <option value={4}>4 Prompts</option>
                <option value={5}>5 Prompts</option>
                <option value={6}>6 Prompts</option>
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Target AI Tool
            </label>
            <select
              value={targetTool}
              onChange={(e) => setTargetTool(e.target.value as TargetTool)}
              className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
            >
              <option value="both">ChatGPT &amp; Gemini</option>
              <option value="chatgpt">ChatGPT</option>
              <option value="gemini">Google Gemini</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Default Aspect Ratio
            </label>
            <select
              value={aspectRatio}
              onChange={(e) =>
                setAspectRatio(e.target.value as '16:9' | '4:3' | '1:1' | '3:4' | '9:16')
              }
              className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
            >
              <option value="16:9">16:9 (Wide Cover)</option>
              <option value="4:3">4:3 (Editorial)</option>
              <option value="1:1">1:1 (Square)</option>
              <option value="3:4">3:4 (Portrait)</option>
              <option value="9:16">9:16 (Vertical)</option>
            </select>
          </div>

          <div className={selectedPost ? '' : 'sm:col-span-2 lg:col-span-2'}>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Visual Style
            </label>
            <input
              type="text"
              value={visualStyle}
              onChange={(e) => setVisualStyle(e.target.value)}
              placeholder="Editorial photography"
              className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-sm"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {STYLE_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setVisualStyle(preset)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                visualStyle === preset
                  ? 'border-[#7c3aed]/50 bg-[#f5f3ff] text-[#6d28d9]'
                  : 'border-neutral-200 bg-neutral-50 text-neutral-600 hover:bg-neutral-100'
              }`}
            >
              {preset}
            </button>
          ))}
        </div>

        <div>
          <label className="block text-xs font-semibold text-neutral-700 mb-1">
            Optional Direction / Mood Notes
          </label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Warm daylight, clean minimal desk, pastel accents, no text inside images..."
            className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
          />
        </div>

        <button
          type="button"
          disabled={generating}
          onClick={() => void (selectedPost ? handleGenerateFromBlog() : handleGenerateManual())}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
        >
          {generating ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Sparkles className="w-3.5 h-3.5" />
          )}
          <span>
            {generating
              ? selectedPost
                ? 'Reading Blog & Writing Prompts...'
                : 'Writing Prompt...'
              : selectedPost
                ? 'Analyze Blog & Generate Prompts'
                : 'Generate Copyable Prompt'}
          </span>
        </button>
      </div>

      {/* Filter & Bulk Copy Bar */}
      {items.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold text-neutral-600">Show:</span>
            <select
              value={filterPost}
              onChange={(e) => {
                const v = e.target.value;
                if (v === 'all' || v === 'manual') setFilterPost(v);
                else setFilterPost(Number(v));
              }}
              className="px-3 py-1.5 rounded-xl border border-neutral-200 bg-white text-xs font-medium text-neutral-800"
            >
              <option value="all">All prompts ({items.length})</option>
              <option value="manual">Manual prompts ({items.filter((i) => !i.postId).length})</option>
              {linkedPostIds.map((pid) => (
                <option key={pid} value={pid}>
                  {postTitleMap.get(pid) || items.find((i) => i.postId === pid)?.blogTitle || `Post #${pid}`} (
                  {items.filter((i) => i.postId === pid).length})
                </option>
              ))}
            </select>
          </div>

          {filteredItems.length > 1 && (
            <button
              type="button"
              onClick={() => void handleCopyAllVisible()}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                copiedAll
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                  : 'border-neutral-200 bg-white text-neutral-800 hover:bg-neutral-50'
              }`}
            >
              {copiedAll ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedAll ? 'Copied All!' : `Copy All (${filteredItems.length})`}</span>
            </button>
          )}
        </div>
      )}

      {/* Prompt Cards */}
      {loading ? (
        <div className="rounded-2xl border border-neutral-200 bg-white p-10 text-center">
          <Loader2 className="w-5 h-5 animate-spin text-[#7c3aed] mx-auto" />
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-neutral-200 bg-white p-10 text-center space-y-2">
          <Sparkles className="w-7 h-7 text-[#7c3aed] mx-auto" />
          <div className="font-display text-sm font-bold text-neutral-950">
            No image prompts yet
          </div>
          <p className="text-xs text-neutral-500 max-w-md mx-auto">
            Select a blog post above and click Analyze Blog &amp; Generate Prompts to get ready-to-copy prompts tailored for ChatGPT or Gemini.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredItems.map((item) => (
            <PromptResultCard
              key={item.id}
              item={item}
              linkedPostTitle={item.postId ? postTitleMap.get(item.postId) : undefined}
              onSaveEdit={handleSaveEdit}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}
    </div>
  );
}
