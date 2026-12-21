import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  Image as ImageIcon,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { copyTextToClipboard } from '../../../components/CopyableBlocks.tsx';
import { useAuth } from '../../../lib/authContext.tsx';
import type { AiImagePromptItem, AiImagePurpose } from '../../../types/ai.ts';
import type { BlogPost } from '../../../types/cms.ts';

function getImageExtensionFromSrc(src: string): string {
  const dataMatch = /^data:image\/([a-z0-9+.-]+);/i.exec(src);
  if (dataMatch) {
    const sub = dataMatch[1].toLowerCase();
    if (sub === 'jpeg' || sub === 'jpg') return 'jpg';
    if (sub === 'webp') return 'webp';
    if (sub === 'gif') return 'gif';
    if (sub === 'svg+xml') return 'svg';
    return 'png';
  }
  const cleanPath = src.split(/[?#]/)[0];
  const extMatch = /\.(png|jpe?g|webp|gif|svg)$/i.exec(cleanPath);
  if (extMatch) {
    const ext = extMatch[1].toLowerCase();
    return ext === 'jpeg' ? 'jpg' : ext;
  }
  return 'png';
}

export function AiImagePromptStudio() {
  const { authFetch } = useAuth();
  const [items, setItems] = useState<AiImagePromptItem[]>([]);
  const [stats, setStats] = useState({ totalPrompts: 0, generatedCount: 0, estimatedCostUsd: '0.0000' });
  const [posts, setPosts] = useState<BlogPost[]>([]);

  const [title, setTitle] = useState('');
  const [purpose, setPurpose] = useState<AiImagePurpose>('featured_image');
  const [visualStyle, setVisualStyle] = useState('Editorial photography');
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '4:3' | '1:1' | '3:4' | '9:16'>('16:9');
  const [sourceContext, setSourceContext] = useState('');
  const [providerSlug, setProviderSlug] = useState<'gemini' | 'openai'>('gemini');

  const [editedPrompts, setEditedPrompts] = useState<Record<number, string>>({});
  const [approvedMap, setApprovedMap] = useState<Record<number, boolean>>({});
  const [targetPostMap, setTargetPostMap] = useState<Record<number, number | ''>>({});

  const [creating, setCreating] = useState(false);
  const [generatingId, setGeneratingId] = useState<number | null>(null);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [imgRes, postsRes] = await Promise.all([
        authFetch('/api/admin/ai/image-studio'),
        authFetch('/api/admin/blog'),
      ]);
      if (imgRes.ok) {
        const d = await imgRes.json();
        setItems(d.items || []);
        if (d.stats) setStats(d.stats);
      }
      if (postsRes.ok) {
        const pd = await postsRes.json();
        setPosts(Array.isArray(pd) ? pd : Array.isArray(pd.posts) ? pd.posts : []);
      }
    } catch {
      // handled silently
    }
  }, [authFetch]);

  useEffect(() => {
    void load();
  }, [load]);

  const createPrompt = async () => {
    if (title.trim().length < 2) {
      setError('Enter an image title or subject.');
      return;
    }
    setCreating(true);
    setError(null);
    setNotice(null);
    try {
      const res = await authFetch('/api/admin/ai/image-studio/prompt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          purpose,
          visualStyle,
          aspectRatio,
          sourceContext: sourceContext.trim(),
          providerSlug,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Failed to create prompt');
      setItems((prev) => [d.item, ...prev]);
      setTitle('');
      setSourceContext('');
      setNotice('Prompt ready! Edit or copy it below, then check approval to generate the actual image.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Prompt creation failed');
    } finally {
      setCreating(false);
    }
  };

  const generateImage = async (item: AiImagePromptItem) => {
    if (!approvedMap[item.id]) {
      setError('Tick the approval box before generating an image to avoid unintended image costs.');
      return;
    }
    setGeneratingId(item.id);
    setError(null);
    setNotice(null);
    try {
      const res = await authFetch('/api/admin/ai/image-studio/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: item.id,
          approved: true,
          editedPrompt: editedPrompts[item.id] ?? item.editedPrompt ?? item.generatedPrompt,
          providerSlug,
          aspectRatio: item.aspectRatio,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Image generation failed');
      setItems((prev) => prev.map((it) => (it.id === item.id ? d.item : it)));
      setNotice('Image generated! Preview it below, download, save to Media Library, or set as a post cover.');
      void load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image generation failed');
    } finally {
      setGeneratingId(null);
    }
  };

  const saveToMedia = async (item: AiImagePromptItem) => {
    setSavingId(item.id);
    setError(null);
    try {
      const res = await authFetch(`/api/admin/ai/image-studio/${item.id}/save-media`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ altText: item.title }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Save to media failed');
      setNotice(`Saved "${item.title}" to Media Library (#${d.mediaId}).`);
      void load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSavingId(null);
    }
  };

  const setAsCover = async (item: AiImagePromptItem) => {
    const postId = targetPostMap[item.id];
    if (!postId) {
      setError('Choose a blog post first to set this image as its featured cover.');
      return;
    }
    setSavingId(item.id);
    setError(null);
    try {
      const res = await authFetch(`/api/admin/ai/image-studio/${item.id}/set-cover`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ postId: Number(postId) }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Failed to update cover');
      setNotice(`Updated featured cover image on post #${d.postId}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cover update failed');
    } finally {
      setSavingId(null);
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
            Separate workflow from blog writing. Draft editable prompts first, then approve before calling your image generation provider.
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs bg-white border border-neutral-200 rounded-xl px-4 py-2">
          <div>
            <span className="text-neutral-500">Prompts:</span>{' '}
            <span className="font-bold text-neutral-950 tabular-nums">{stats.totalPrompts}</span>
          </div>
          <div>
            <span className="text-neutral-500">Generated:</span>{' '}
            <span className="font-bold text-neutral-950 tabular-nums">{stats.generatedCount}</span>
          </div>
          <div>
            <span className="text-neutral-500">Est. Image Cost:</span>{' '}
            <span className="font-mono font-bold text-neutral-950 tabular-nums">${stats.estimatedCostUsd}</span>
          </div>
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

      {/* Prompt Builder */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Image Title / Subject
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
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
              <option value="blog_thumbnail">Blog Thumbnail</option>
              <option value="blog_cover">Blog Cover</option>
              <option value="section_illustration">Section Illustration</option>
              <option value="social_media">Social Media</option>
              <option value="custom">Custom</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">Aspect Ratio</label>
            <select
              value={aspectRatio}
              onChange={(e) => setAspectRatio(e.target.value as '16:9' | '4:3' | '1:1' | '3:4' | '9:16')}
              className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
            >
              <option value="16:9">16:9 (Wide Cover)</option>
              <option value="4:3">4:3 (Editorial)</option>
              <option value="1:1">1:1 (Square)</option>
              <option value="3:4">3:4 (Portrait)</option>
              <option value="9:16">9:16 (Mobile Story)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">Visual Style</label>
            <input
              type="text"
              value={visualStyle}
              onChange={(e) => setVisualStyle(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">Image Provider</label>
            <select
              value={providerSlug}
              onChange={(e) => setProviderSlug(e.target.value as 'gemini' | 'openai')}
              className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
            >
              <option value="gemini">Google Gemini (Image)</option>
              <option value="openai">OpenAI (gpt-image-1)</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Optional Context / Mood Notes
            </label>
            <input
              type="text"
              value={sourceContext}
              onChange={(e) => setSourceContext(e.target.value)}
              placeholder="Warm daylight, clean ceramic desk, no text inside image..."
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
            />
          </div>
        </div>
        <button
          type="button"
          disabled={creating}
          onClick={() => void createPrompt()}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
        >
          {creating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
          <span>{creating ? 'Crafting Prompt...' : 'Draft Editable Image Prompt'}</span>
        </button>
      </div>

      {/* Saved Prompts & Generated Images */}
      {items.length === 0 ? (
        <div className="rounded-2xl border border-neutral-200 bg-white p-10 text-center space-y-2">
          <ImageIcon className="w-7 h-7 text-[#7c3aed] mx-auto" />
          <div className="font-display text-sm font-bold text-neutral-950">No image prompts yet</div>
          <p className="text-xs text-neutral-500">Create a prompt above to prepare visuals without spending image credits until you approve.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((item) => {
            const promptVal = editedPrompts[item.id] ?? item.editedPrompt ?? item.generatedPrompt;
            return (
              <div key={item.id} className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] uppercase font-bold text-[#7c3aed]">
                      {item.purpose.replace(/_/g, ' ')} · {item.aspectRatio} · {item.visualStyle}
                    </div>
                    <h3 className="font-display text-sm font-bold text-neutral-950">{item.title}</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      void copyTextToClipboard(promptVal).then((ok) => {
                        if (ok) {
                          setNotice('Copied image prompt to clipboard.');
                        } else {
                          setError('Could not copy prompt. Please copy it manually.');
                        }
                      });
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    <span>Copy Prompt</span>
                  </button>
                </div>

                <textarea
                  rows={3}
                  value={promptVal}
                  onChange={(e) =>
                    setEditedPrompts((prev) => ({ ...prev, [item.id]: e.target.value }))
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-xs leading-relaxed"
                />

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-neutral-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(approvedMap[item.id])}
                      onChange={(e) =>
                        setApprovedMap((prev) => ({ ...prev, [item.id]: e.target.checked }))
                      }
                      className="accent-[#7c3aed]"
                    />
                    <span>I approve this prompt for image generation ({providerSlug})</span>
                  </label>
                  <button
                    type="button"
                    disabled={!approvedMap[item.id] || generatingId === item.id}
                    onClick={() => void generateImage(item)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#7c3aed] text-white text-xs font-semibold hover:bg-[#6d28d9] disabled:opacity-50 cursor-pointer"
                  >
                    {generatingId === item.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ImageIcon className="w-3.5 h-3.5" />
                    )}
                    <span>{generatingId === item.id ? 'Generating...' : 'Generate Image'}</span>
                  </button>
                </div>

                {item.imageUrl && (
                  <div className="pt-3 border-t border-neutral-100 grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                    <div className="md:col-span-6">
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        className="w-full rounded-xl border border-neutral-200 object-cover max-h-72"
                      />
                    </div>
                    <div className="md:col-span-6 space-y-2.5 text-xs">
                      <div className="text-neutral-500">
                        Provider: <span className="font-semibold text-neutral-800">{item.providerSlug}</span> ({item.model}) · Est. Cost: <span className="font-mono">${item.estimatedCostUsd}</span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <a
                          href={item.imageUrl}
                          download={`${item.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'image'}.${getImageExtensionFromSrc(item.imageUrl)}`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-neutral-200 bg-white font-semibold text-neutral-800 hover:bg-neutral-50"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download</span>
                        </a>
                        <button
                          type="button"
                          disabled={savingId === item.id}
                          onClick={() => void saveToMedia(item)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-neutral-950 text-white font-semibold hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
                        >
                          <span>Save to Media Library</span>
                        </button>
                      </div>
                      <div className="flex gap-2 pt-1">
                        <select
                          value={targetPostMap[item.id] ?? ''}
                          onChange={(e) =>
                            setTargetPostMap((prev) => ({
                              ...prev,
                              [item.id]: e.target.value ? Number(e.target.value) : '',
                            }))
                          }
                          className="flex-1 px-3 py-1.5 rounded-xl border border-neutral-200 bg-white text-xs"
                        >
                          <option value="">Select post to set cover...</option>
                          {posts.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.title}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={!targetPostMap[item.id] || savingId === item.id}
                          onClick={() => void setAsCover(item)}
                          className="px-3 py-1.5 rounded-xl border border-[#7c3aed]/40 bg-[#f5f3ff] text-[#6d28d9] font-semibold disabled:opacity-50 cursor-pointer shrink-0"
                        >
                          Set Cover
                        </button>
                      </div>
                    </div>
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
