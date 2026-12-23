import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  ExternalLink,
  Eye,
  EyeOff,
  FilePlus2,
  GripVertical,
  Image as ImageIcon,
  Loader2,
  Megaphone,
  Minus,
  Pencil,
  Pilcrow,
  Plus,
  Trash2,
} from 'lucide-react';
import { AdPlacementPreview } from '../../components/AdPlacementPreview.tsx';
import { AdBlockView } from '../../components/AdSlotView.tsx';
import type { PreviewImageTarget } from '../../components/PreviewInlineEditor.tsx';
import { useAuth } from '../../lib/authContext.tsx';
import {
  DEFAULT_PAGE_STYLE,
  DEFAULT_POST_META,
  extractPostMeta,
  makeDefaultBlock,
  parsePostDocument,
  serializePostDocument,
  type PostBlock,
  type PostDocumentV2,
} from '../../lib/postBlocks.ts';
import type { AdUnitSummaryItem } from '../../types/ads.ts';
import type { AppItem, CustomPage } from '../../types/cms.ts';
import { MediaPickerModal } from './MediaModule.tsx';

const RESERVED_SLUGS = new Set([
  'about',
  'about-us',
  'apps',
  'changelog',
  'privacy',
  'privacy-policy',
  'blog',
  'admin',
  'api',
  'uploads',
  'app-ads.txt',
  'ads.txt',
  'rss.xml',
  'sitemap.xml',
  'robots.txt',
  '404',
  'favicon.ico',
]);

function bodyToPageDoc(rawBody: string | undefined): PostDocumentV2 {
  const existing = parsePostDocument(rawBody || '');
  if (existing) {
    return {
      ...existing,
      meta: {
        ...DEFAULT_POST_META,
        ...(existing.meta || {}),
      },
    };
  }
  const trimmed = (rawBody || '').trim();
  const blocks: PostBlock[] = trimmed
    ? [
        {
          ...makeDefaultBlock('text'),
          type: 'text',
          heading: '',
          body: trimmed,
        } as PostBlock,
      ]
    : [];
  return {
    version: 2,
    pageStyle: { ...DEFAULT_PAGE_STYLE },
    meta: { ...DEFAULT_POST_META },
    blocks,
  };
}

export function PagesModule({
  onCreatePostForPage,
}: {
  onCreatePostForPage?: (pageId: number) => void;
}) {
  const { authFetch } = useAuth();
  const [pages, setPages] = useState<CustomPage[]>([]);
  const [apps, setApps] = useState<AppItem[]>([]);
  const [adUnits, setAdUnits] = useState<AdUnitSummaryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Partial<CustomPage> | null>(null);
  const [pageDoc, setPageDoc] = useState<PostDocumentV2>(() => bodyToPageDoc(''));
  const [activeBlockId, setActiveBlockId] = useState<string | null>(null);
  const [dragBlockIndex, setDragBlockIndex] = useState<number | null>(null);
  const [dragOverBlockIndex, setDragOverBlockIndex] = useState<number | null>(null);
  const [pageEditorTab, setPageEditorTab] = useState<'edit' | 'ad_preview'>('edit');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pickerTarget, setPickerTarget] = useState<PreviewImageTarget | null>(null);

  const loadAdUnits = useCallback(async () => {
    try {
      const res = await authFetch('/api/admin/ads');
      if (!res.ok) return;
      const data = (await res.json()) as { ads?: AdUnitSummaryItem[] };
      setAdUnits(Array.isArray(data.ads) ? data.ads : []);
    } catch {
      // Ignore transient ad list refresh errors
    }
  }, [authFetch]);

  const loadPages = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [pagesRes, appsRes] = await Promise.all([
        authFetch('/api/admin/pages'),
        authFetch('/api/admin/apps'),
      ]);
      if (!pagesRes.ok) throw new Error('Failed to load custom pages');
      const data = await pagesRes.json();
      setPages(Array.isArray(data) ? data : []);
      if (appsRes.ok) {
        const appsData = await appsRes.json();
        setApps(Array.isArray(appsData) ? appsData : []);
      }
      void loadAdUnits();
    } catch {
      setError('Failed to load custom pages');
    } finally {
      setLoading(false);
    }
  }, [authFetch, loadAdUnits]);

  useEffect(() => {
    loadPages();
  }, [loadPages]);

  useEffect(() => {
    const refresh = () => void loadAdUnits();
    window.addEventListener('thard-ads-updated', refresh);
    return () => window.removeEventListener('thard-ads-updated', refresh);
  }, [loadAdUnits]);

  const openEditor = (page: Partial<CustomPage>) => {
    setError(null);
    setEditing(page);
    const parsed = bodyToPageDoc(page.body);
    setPageDoc(parsed);
    setActiveBlockId(parsed.blocks[0]?.id ?? null);
    setDragBlockIndex(null);
    setDragOverBlockIndex(null);
    setPageEditorTab('edit');
    void loadAdUnits();
  };

  const addPageBlock = (type: 'text' | 'ad' | 'divider') => {
    const next = makeDefaultBlock(type);
    setPageDoc((prev) => ({
      ...prev,
      blocks: [...prev.blocks, next],
    }));
    setActiveBlockId(next.id);
  };

  const updatePageBlock = (blockId: string, updater: (b: PostBlock) => PostBlock) => {
    setPageDoc((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) => (b.id === blockId ? updater(b) : b)),
    }));
  };

  const movePageBlock = (index: number, direction: -1 | 1) => {
    setPageDoc((prev) => {
      const next = [...prev.blocks];
      const target = index + direction;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return { ...prev, blocks: next };
    });
  };

  const reorderPageBlock = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return;
    setPageDoc((prev) => {
      if (fromIndex >= prev.blocks.length || toIndex >= prev.blocks.length) return prev;
      const next = [...prev.blocks];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return { ...prev, blocks: next };
    });
  };

  const removePageBlock = (blockId: string) => {
    setPageDoc((prev) => ({
      ...prev,
      blocks: prev.blocks.filter((b) => b.id !== blockId),
    }));
    if (activeBlockId === blockId) setActiveBlockId(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const cleanSlug = (editing.slug || '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-|-$/g, '');

    if (RESERVED_SLUGS.has(cleanSlug)) {
      setError(`"${cleanSlug}" is a reserved route. Please choose a different page slug.`);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const serializedBody =
        pageDoc.blocks.length > 0 ||
        pageDoc.meta?.showAds === false ||
        pageDoc.meta?.showAutoAds === false
          ? serializePostDocument(pageDoc)
          : '';
      const url = editing.id ? `/api/admin/pages/${editing.id}` : '/api/admin/pages';
      const method = editing.id ? 'PUT' : 'POST';
      const res = await authFetch(url, {
        method,
        body: JSON.stringify({
          title: editing.title || '',
          slug: cleanSlug,
          subtitle: editing.subtitle || '',
          body: serializedBody,
          coverImage: editing.coverImage || null,
          coverSize: editing.coverSize || 'md',
          linkedAppId: editing.linkedAppId ?? null,
          showInNav: editing.showInNav ?? true,
          status: editing.status || 'published',
          seoTitle: editing.seoTitle || editing.title || '',
          seoDescription: editing.seoDescription || editing.subtitle || '',
          sortOrder: Number(editing.sortOrder ?? pages.length + 1),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to save page');
      setEditing(null);
      await loadPages();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  useEffect(() => {
    if (confirmDeleteId === null) return;
    const t = window.setTimeout(() => setConfirmDeleteId(null), 4000);
    return () => window.clearTimeout(t);
  }, [confirmDeleteId]);

  const handleDelete = async (id: number) => {
    setError(null);
    try {
      const res = await authFetch(`/api/admin/pages/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || 'Failed to delete page');
      }
      setConfirmDeleteId(null);
      setPages((prev) => prev.filter((p) => p.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete page');
    }
  };

  if (editing) {
    const pageAdsEnabled = pageDoc.meta?.showAds !== false;
    const pageAutoAdsEnabled = pageDoc.meta?.showAutoAds !== false;

    return (
      <form onSubmit={handleSave} className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold text-neutral-950">
            {editing.id ? 'Edit Custom Page' : 'Create Custom Page'}
          </h2>
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setError(null);
            }}
            className="px-3.5 py-2 rounded-xl border border-neutral-200 text-xs font-semibold cursor-pointer"
          >
            Cancel
          </button>
        </div>

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700">
            {error}
          </div>
        )}

        {/* Mode Switcher: Edit Blocks vs Visual Ad Placement Preview */}
        <div className="inline-flex flex-wrap items-center gap-1.5 p-1.5 rounded-xl bg-neutral-100 border border-neutral-200/80">
          <button
            type="button"
            onClick={() => setPageEditorTab('edit')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              pageEditorTab === 'edit'
                ? 'bg-white text-neutral-950 shadow-xs'
                : 'text-neutral-600 hover:text-neutral-950'
            }`}
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>Edit Page &amp; Blocks ({pageDoc.blocks.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setPageEditorTab('ad_preview')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              pageEditorTab === 'ad_preview'
                ? 'bg-white text-[#7c3aed] shadow-xs'
                : 'text-neutral-600 hover:text-neutral-950'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Visual Ad Preview</span>
          </button>
        </div>

        {pageEditorTab === 'ad_preview' ? (
          <AdPlacementPreview
            kind="page"
            title={editing.title || ''}
            subtitle={editing.subtitle || ''}
            coverImage={editing.coverImage || undefined}
            coverAlt={editing.title || 'Page cover'}
            coverSize={editing.coverSize || 'md'}
            doc={pageDoc}
            adUnits={adUnits}
            onReorderBlocks={reorderPageBlock}
            onToggleBlockHidden={(blockId) =>
              updatePageBlock(blockId, (b) => ({ ...b, hidden: !b.hidden }))
            }
            onToggleAllAds={() =>
              setPageDoc((prev) => ({
                ...prev,
                meta: {
                  ...(prev.meta || DEFAULT_POST_META),
                  showAds: prev.meta?.showAds === false ? true : false,
                },
              }))
            }
            onToggleAutoAds={() =>
              setPageDoc((prev) => ({
                ...prev,
                meta: {
                  ...(prev.meta || DEFAULT_POST_META),
                  showAutoAds: prev.meta?.showAutoAds === false ? true : false,
                },
              }))
            }
            onInsertAdBlockAt={(insertIdx) => {
              const newAd = makeDefaultBlock('ad');
              setPageDoc((prev) => {
                const next = [...prev.blocks];
                next.splice(Math.max(0, Math.min(next.length, insertIdx)), 0, newAd);
                return { ...prev, blocks: next };
              });
            }}
            onChangeAdUnitKey={(blockId, adUnitKey) =>
              updatePageBlock(blockId, (b) => (b.type === 'ad' ? { ...b, adUnitKey } : b))
            }
            onRemoveBlock={removePageBlock}
            onUpdateTitle={(title) =>
              setEditing((prev) =>
                prev
                  ? {
                      ...prev,
                      title,
                      slug: prev.id
                        ? prev.slug
                        : title
                            .toLowerCase()
                            .replace(/[^a-z0-9]+/g, '-')
                            .replace(/^-|-$/g, ''),
                    }
                  : prev,
              )
            }
            onUpdateSubtitle={(subtitle) =>
              setEditing((prev) => (prev ? { ...prev, subtitle } : prev))
            }
            onUpdateCoverImage={(coverImage) =>
              setEditing((prev) => (prev ? { ...prev, coverImage } : prev))
            }
            onUpdateCoverAlt={(coverAlt) =>
              setPageDoc((prev) => ({
                ...prev,
                meta: {
                  ...(prev.meta || DEFAULT_POST_META),
                  coverAlt,
                },
              }))
            }
            onUpdateBlock={updatePageBlock}
            onPickImage={(target) => setPickerTarget(target)}
          />
        ) : (
        <>
        <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Page Title
              </label>
              <input
                type="text"
                required
                value={editing.title || ''}
                onChange={(e) => {
                  const title = e.target.value;
                  setEditing({
                    ...editing,
                    title,
                    slug: editing.id
                      ? editing.slug
                      : title
                          .toLowerCase()
                          .replace(/[^a-z0-9]+/g, '-')
                          .replace(/^-|-$/g, ''),
                  });
                }}
                placeholder="e.g. App Guides"
                className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                URL Slug (/{editing.slug || 'page-slug'})
              </label>
              <input
                type="text"
                required
                value={editing.slug || ''}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''),
                  })
                }
                placeholder="guides"
                className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Subtitle / Intro Summary
            </label>
            <input
              type="text"
              required
              value={editing.subtitle || ''}
              onChange={(e) => setEditing({ ...editing, subtitle: e.target.value })}
              placeholder="Step-by-step tips and updates for this section."
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">Status</label>
              <select
                value={editing.status || 'published'}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    status: e.target.value as 'draft' | 'published',
                  })
                }
                className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm bg-white"
              >
                <option value="published">Published</option>
                <option value="draft">Draft</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Display Order
              </label>
              <input
                type="number"
                value={editing.sortOrder ?? 0}
                onChange={(e) =>
                  setEditing({ ...editing, sortOrder: Number(e.target.value) || 0 })
                }
                className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm font-mono tabular-nums"
              />
            </div>

            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2.5 text-xs font-semibold text-neutral-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editing.showInNav ?? true}
                  onChange={(e) => setEditing({ ...editing, showInNav: e.target.checked })}
                  className="w-4 h-4 accent-[#7c3aed]"
                />
                <span>Show link in top navbar</span>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Cover / Feature Image URL (Optional)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={editing.coverImage || ''}
                  onChange={(e) => setEditing({ ...editing, coverImage: e.target.value })}
                  placeholder="/src/assets/images/..."
                  className="flex-1 px-3.5 py-2 rounded-xl border border-neutral-200 text-sm font-mono min-w-0"
                />
                <button
                  type="button"
                  onClick={() => setPickerTarget({ kind: 'cover' })}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-neutral-200 text-xs font-semibold hover:bg-neutral-50 cursor-pointer whitespace-nowrap"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Library</span>
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Feature Image Size
              </label>
              <select
                value={editing.coverSize || 'md'}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    coverSize: e.target.value as 'sm' | 'md' | 'lg' | 'full',
                  })
                }
                className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
              >
                <option value="sm">Small (384px)</option>
                <option value="md">Medium (512px)</option>
                <option value="lg">Large (672px)</option>
                <option value="full">Full Width (768px)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Link App Download Buttons (Optional — reuses app download links on this page)
            </label>
            <select
              value={editing.linkedAppId ?? ''}
              onChange={(e) =>
                setEditing({
                  ...editing,
                  linkedAppId: e.target.value ? Number(e.target.value) : null,
                })
              }
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
            >
              <option value="">None (Standard editorial page)</option>
              {apps.map((app) => (
                <option key={app.id} value={String(app.id)}>
                  {app.name || app.slug} (/{app.slug})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-neutral-100">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                SEO Title
              </label>
              <input
                type="text"
                required
                value={editing.seoTitle || ''}
                onChange={(e) => setEditing({ ...editing, seoTitle: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                SEO Description
              </label>
              <input
                type="text"
                required
                value={editing.seoDescription || ''}
                onChange={(e) => setEditing({ ...editing, seoDescription: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
              />
            </div>
          </div>
        </div>

        {/* Page Ads Controller & Draggable Content Blocks */}
        <div className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-bold text-neutral-950">
                Page Content &amp; Ad Blocks
              </h3>
              <p className="text-xs text-neutral-500 mt-0.5">
                Drag blocks using the <GripVertical className="w-3 h-3 inline -mt-0.5" /> handle to reorder. Ad slots pull code directly from Ads Manager — no raw ad code is stored in this page.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => addPageBlock('text')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 bg-white text-neutral-800 text-xs font-semibold hover:bg-neutral-50 cursor-pointer"
              >
                <Pilcrow className="w-3.5 h-3.5" />
                <span>+ Text</span>
              </button>
              <button
                type="button"
                onClick={() => addPageBlock('ad')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 text-xs font-semibold hover:bg-amber-100 cursor-pointer"
              >
                <Megaphone className="w-3.5 h-3.5" />
                <span>+ Ad Slot</span>
              </button>
              <button
                type="button"
                onClick={() => addPageBlock('divider')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 bg-white text-neutral-800 text-xs font-semibold hover:bg-neutral-50 cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
                <span>+ Divider</span>
              </button>
            </div>
          </div>

          {/* Page Ads Controller */}
          <div className="pt-3 border-t border-neutral-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-neutral-800">
                <Megaphone className="w-3.5 h-3.5 text-[#7c3aed]" />
                <span>Page Ads Controller:</span>
              </span>
              <button
                type="button"
                onClick={() =>
                  setPageDoc((prev) => ({
                    ...prev,
                    meta: {
                      ...(prev.meta || DEFAULT_POST_META),
                      showAds: prev.meta?.showAds === false ? true : false,
                    },
                  }))
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                  pageAdsEnabled
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                    : 'bg-red-50 border-red-200 text-red-700 hover:bg-red-100'
                }`}
              >
                {pageAdsEnabled ? (
                  <>
                    <Eye className="w-3 h-3" />
                    <span>All Ads: ON</span>
                  </>
                ) : (
                  <>
                    <EyeOff className="w-3 h-3" />
                    <span>All Ads: OFF (Hidden)</span>
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={!pageAdsEnabled}
                onClick={() =>
                  setPageDoc((prev) => ({
                    ...prev,
                    meta: {
                      ...(prev.meta || DEFAULT_POST_META),
                      showAutoAds: prev.meta?.showAutoAds === false ? true : false,
                    },
                  }))
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold disabled:opacity-40 cursor-pointer ${
                  pageAutoAdsEnabled
                    ? 'bg-neutral-50 border-neutral-200 text-neutral-800 hover:bg-neutral-100'
                    : 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
                }`}
              >
                <span>Auto Top/Bottom: {pageAutoAdsEnabled ? 'Shown' : 'Hidden'}</span>
              </button>
              <button
                type="button"
                onClick={() => setPageEditorTab('ad_preview')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#7c3aed]/35 bg-[#7c3aed]/10 text-[#7c3aed] text-[11px] font-semibold hover:bg-[#7c3aed]/15 cursor-pointer"
              >
                <Eye className="w-3 h-3" />
                <span>Visual Ad Preview</span>
              </button>
            </div>

            {pageDoc.blocks.some((b) => b.type === 'ad' || b.hidden) && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                {pageDoc.blocks.some((b) => b.type === 'ad' && !b.hidden) && (
                  <button
                    type="button"
                    onClick={() =>
                      setPageDoc((prev) => ({
                        ...prev,
                        blocks: prev.blocks.map((b) =>
                          b.type === 'ad' ? { ...b, hidden: true } : b,
                        ),
                      }))
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-200 bg-amber-50 text-amber-900 font-semibold hover:bg-amber-100 cursor-pointer"
                  >
                    <EyeOff className="w-3 h-3" />
                    <span>Hide All Ads</span>
                  </button>
                )}
                {pageDoc.blocks.some((b) => b.type === 'ad' && b.hidden) && (
                  <button
                    type="button"
                    onClick={() =>
                      setPageDoc((prev) => ({
                        ...prev,
                        blocks: prev.blocks.map((b) =>
                          b.type === 'ad' ? { ...b, hidden: false } : b,
                        ),
                      }))
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 font-semibold hover:bg-emerald-100 cursor-pointer"
                  >
                    <Eye className="w-3 h-3" />
                    <span>Show All Ads</span>
                  </button>
                )}
                {pageDoc.blocks.some((b) => b.hidden) && (
                  <button
                    type="button"
                    onClick={() =>
                      setPageDoc((prev) => ({
                        ...prev,
                        blocks: prev.blocks.map((b) => ({ ...b, hidden: false })),
                      }))
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-neutral-200 bg-white text-neutral-700 font-semibold hover:bg-neutral-50 cursor-pointer"
                  >
                    <Eye className="w-3 h-3" />
                    <span>Show All Hidden</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {pageDoc.blocks.length === 0 ? (
            <div className="rounded-xl border border-dashed border-neutral-200 p-6 text-center text-xs text-neutral-500">
              No blocks yet. Add a <strong>Text</strong> section, <strong>Ad Slot</strong>, or <strong>Divider</strong> above.
            </div>
          ) : (
            <div className="space-y-2.5">
              {pageDoc.blocks.map((block, idx) => {
                const isOpen = activeBlockId === block.id;
                const isDragging = dragBlockIndex === idx;
                const isDragOver =
                  dragOverBlockIndex === idx &&
                  dragBlockIndex !== null &&
                  dragBlockIndex !== idx;
                const badge =
                  block.type === 'ad'
                    ? 'Ad Slot'
                    : block.type === 'divider'
                      ? 'Divider'
                      : 'Text';
                const summary =
                  block.type === 'ad'
                    ? block.adUnitKey
                      ? `${block.adUnitKey}${block.placementNote ? ` · ${block.placementNote}` : ''}`
                      : 'Unassigned Ad Slot (Ads Manager)'
                    : block.type === 'divider'
                      ? `${block.variant} (${block.height}px)`
                      : block.type === 'text'
                        ? block.heading || block.body.slice(0, 55) || 'Text section'
                        : block.type;

                return (
                  <div
                    key={block.id}
                    onDragOver={(e) => {
                      if (dragBlockIndex === null) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverBlockIndex !== idx) setDragOverBlockIndex(idx);
                    }}
                    onDragLeave={() => {
                      if (dragOverBlockIndex === idx) setDragOverBlockIndex(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (dragBlockIndex !== null && dragBlockIndex !== idx) {
                        reorderPageBlock(dragBlockIndex, idx);
                      }
                      setDragBlockIndex(null);
                      setDragOverBlockIndex(null);
                    }}
                    className={`rounded-xl border bg-white transition-all ${
                      isDragOver
                        ? 'ring-2 ring-[#7c3aed] border-[#7c3aed] bg-violet-50/30'
                        : isDragging
                          ? 'opacity-45 border-[#7c3aed]/60'
                          : block.hidden
                            ? 'opacity-65 border-dashed border-amber-300 bg-amber-50/20'
                            : isOpen
                              ? 'border-[#7c3aed]/50 shadow-xs'
                              : 'border-neutral-200'
                    }`}
                  >
                    <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span
                          draggable
                          onDragStart={(e) => {
                            setDragBlockIndex(idx);
                            e.dataTransfer.effectAllowed = 'move';
                            e.dataTransfer.setData('text/plain', String(idx));
                          }}
                          onDragEnd={() => {
                            setDragBlockIndex(null);
                            setDragOverBlockIndex(null);
                          }}
                          title="Drag to reorder block"
                          aria-label={`Drag to reorder block ${idx + 1}`}
                          className="p-1 -ml-1 rounded-md text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 cursor-grab active:cursor-grabbing shrink-0"
                        >
                          <GripVertical className="w-4 h-4" />
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveBlockId(isOpen ? null : block.id)}
                          className="flex items-center gap-2 text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <span className="font-mono text-[11px] font-semibold text-neutral-400 tabular-nums shrink-0">
                            #{idx + 1}
                          </span>
                          <span
                            className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded shrink-0 ${
                              block.type === 'ad'
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-neutral-100 text-neutral-700'
                            }`}
                          >
                            {badge}
                          </span>
                          {block.hidden && (
                            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-amber-100 text-amber-800 shrink-0">
                              Hidden
                            </span>
                          )}
                          <span className="text-xs font-semibold text-neutral-900 truncate">
                            {summary}
                          </span>
                        </button>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            updatePageBlock(block.id, (b) => ({ ...b, hidden: !b.hidden }))
                          }
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                            block.hidden
                              ? 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                              : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
                          }`}
                        >
                          {block.hidden ? (
                            <>
                              <EyeOff className="w-3.5 h-3.5" />
                              <span>Hidden</span>
                            </>
                          ) : (
                            <>
                              <Eye className="w-3.5 h-3.5" />
                              <span>Visible</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => movePageBlock(idx, -1)}
                          disabled={idx === 0}
                          aria-label="Move block up"
                          className="p-1.5 rounded-lg text-neutral-500 hover:bg-neutral-100 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => movePageBlock(idx, 1)}
                          disabled={idx === pageDoc.blocks.length - 1}
                          aria-label="Move block down"
                          className="p-1.5 rounded-lg text-neutral-500 hover:bg-neutral-100 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removePageBlock(block.id)}
                          aria-label="Remove block"
                          className="p-1.5 rounded-lg text-neutral-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {isOpen && (
                      <div className="px-4 pb-4 pt-3 border-t border-neutral-100 space-y-3 bg-neutral-50/40 rounded-b-xl">
                        {block.type === 'text' && (
                          <>
                            <div>
                              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                Section Heading (Optional)
                              </label>
                              <input
                                type="text"
                                value={block.heading}
                                onChange={(e) =>
                                  updatePageBlock(block.id, (b) =>
                                    b.type === 'text' ? { ...b, heading: e.target.value } : b,
                                  )
                                }
                                placeholder="e.g. Getting Started"
                                className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                Body Content (Markdown supported)
                              </label>
                              <textarea
                                rows={5}
                                value={block.body}
                                onChange={(e) =>
                                  updatePageBlock(block.id, (b) =>
                                    b.type === 'text' ? { ...b, body: e.target.value } : b,
                                  )
                                }
                                placeholder="Write page overview content displayed above posts published under this page..."
                                className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 bg-white text-sm font-mono leading-relaxed"
                              />
                            </div>
                          </>
                        )}

                        {block.type === 'ad' && (
                          <div className="space-y-3">
                            <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-[11px] text-amber-900 flex flex-wrap items-center justify-between gap-2">
                              <span>
                                Ad code is managed strictly in <strong>Ads Manager</strong> — no raw code is saved in this page.
                              </span>
                              <Link
                                to="/admin?tab=ads"
                                className="inline-flex items-center gap-1 font-semibold underline hover:text-neutral-950"
                              >
                                <span>Open Ads Manager</span>
                                <ExternalLink className="w-3 h-3" />
                              </Link>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                              <div className="sm:col-span-2">
                                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                  Select Ad Unit (from Ads Manager)
                                </label>
                                <select
                                  value={block.adUnitKey}
                                  onChange={(e) =>
                                    updatePageBlock(block.id, (b) =>
                                      b.type === 'ad' ? { ...b, adUnitKey: e.target.value } : b,
                                    )
                                  }
                                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                                >
                                  <option value="">— Choose an ad unit —</option>
                                  {adUnits.map((unit) => (
                                    <option key={unit.id} value={unit.key}>
                                      {unit.name} ({unit.key}) · {unit.enabled ? 'Visible' : 'Hidden'}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                  Alignment
                                </label>
                                <select
                                  value={block.align}
                                  onChange={(e) =>
                                    updatePageBlock(block.id, (b) =>
                                      b.type === 'ad'
                                        ? {
                                            ...b,
                                            align: e.target.value as
                                              | 'left'
                                              | 'center'
                                              | 'right'
                                              | 'full',
                                          }
                                        : b,
                                    )
                                  }
                                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                                >
                                  <option value="center">Center</option>
                                  <option value="left">Left</option>
                                  <option value="right">Right</option>
                                  <option value="full">Full Width</option>
                                </select>
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                  Label
                                </label>
                                <select
                                  value={block.labelOverride}
                                  onChange={(e) =>
                                    updatePageBlock(block.id, (b) =>
                                      b.type === 'ad'
                                        ? {
                                            ...b,
                                            labelOverride: e.target.value as
                                              | 'inherit'
                                              | 'show'
                                              | 'hide',
                                          }
                                        : b,
                                    )
                                  }
                                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                                >
                                  <option value="inherit">Ads Manager default</option>
                                  <option value="show">Always Show</option>
                                  <option value="hide">Always Hide</option>
                                </select>
                              </div>
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                Internal Note (optional)
                              </label>
                              <input
                                type="text"
                                value={block.placementNote}
                                onChange={(e) =>
                                  updatePageBlock(block.id, (b) =>
                                    b.type === 'ad' ? { ...b, placementNote: e.target.value } : b,
                                  )
                                }
                                placeholder="e.g. Between intro and post grid"
                                className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                              />
                            </div>
                            <div className="rounded-xl border border-dashed border-neutral-300 bg-white p-3">
                              <AdBlockView block={block} preview forceSandbox />
                            </div>
                          </div>
                        )}

                        {block.type === 'divider' && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                Style
                              </label>
                              <select
                                value={block.variant}
                                onChange={(e) =>
                                  updatePageBlock(block.id, (b) =>
                                    b.type === 'divider'
                                      ? {
                                          ...b,
                                          variant: e.target.value as 'line' | 'dots' | 'space',
                                        }
                                      : b,
                                  )
                                }
                                className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                              >
                                <option value="line">Line</option>
                                <option value="dots">Dots</option>
                                <option value="space">Spacer</option>
                              </select>
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                Height (px)
                              </label>
                              <input
                                type="number"
                                min={8}
                                max={120}
                                value={block.height}
                                onChange={(e) =>
                                  updatePageBlock(block.id, (b) =>
                                    b.type === 'divider'
                                      ? {
                                          ...b,
                                          height: Math.max(8, Math.min(120, Number(e.target.value) || 24)),
                                        }
                                      : b,
                                  )
                                }
                                className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
        </>
        )}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-neutral-950 text-white text-sm font-semibold hover:bg-neutral-800 cursor-pointer"
        >
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}
          <span>{editing.id ? 'Update Page' : 'Create Page'}</span>
        </button>

        <MediaPickerModal
          open={pickerTarget !== null}
          onClose={() => setPickerTarget(null)}
          onSelect={(url, altText) => {
            if (!pickerTarget) return;
            if (pickerTarget.kind === 'cover') {
              setEditing((prev) => (prev ? { ...prev, coverImage: url } : prev));
              if (altText) {
                setPageDoc((prev) => ({
                  ...prev,
                  meta: {
                    ...(prev.meta || DEFAULT_POST_META),
                    coverAlt: prev.meta?.coverAlt?.trim() ? prev.meta.coverAlt : altText,
                  },
                }));
              }
            } else if (pickerTarget.kind === 'html-block') {
              const safeAlt = (altText || 'Page image').replace(/"/g, '&quot;');
              const imgTag = `<img src="${url}" alt="${safeAlt}" width="1200" height="675" loading="lazy" decoding="async" style="max-width:100%; height:auto; border-radius:16px;" />\n`;
              updatePageBlock(pickerTarget.blockId, (b) =>
                b.type === 'html'
                  ? {
                      ...b,
                      html: `${b.html}${b.html && !b.html.endsWith('\n') ? '\n' : ''}${imgTag}`,
                    }
                  : b,
              );
            } else if (pickerTarget.kind === 'grid-cell') {
              updatePageBlock(pickerTarget.blockId, (b) =>
                b.type === 'columns'
                  ? {
                      ...b,
                      items: b.items.map((it) =>
                        it.id === pickerTarget.cellId
                          ? {
                              ...it,
                              imageUrl: url,
                              imagePosition: it.imagePosition === 'none' ? 'top' : it.imagePosition,
                              alt: it.alt?.trim() ? it.alt : altText || it.alt,
                            }
                          : it,
                      ),
                    }
                  : b,
              );
            } else if (pickerTarget.kind === 'gallery-item') {
              updatePageBlock(pickerTarget.blockId, (b) =>
                b.type === 'gallery'
                  ? {
                      ...b,
                      items: b.items.map((it) =>
                        it.id === pickerTarget.itemId
                          ? {
                              ...it,
                              imageUrl: url,
                              alt: it.alt?.trim() ? it.alt : altText || it.alt,
                            }
                          : it,
                      ),
                    }
                  : b,
              );
            } else {
              updatePageBlock(pickerTarget.blockId, (b) => {
                if (b.type === 'image' || b.type === 'image_text') {
                  return {
                    ...b,
                    imageUrl: url,
                    alt: b.alt?.trim() ? b.alt : altText || b.alt,
                  };
                }
                return b;
              });
            }
          }}
        />
      </form>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-neutral-600">
          Create dedicated pages (such as Guides, Changelog, or Releases), control ads per page, and publish posts directly under them.
        </p>
        <button
          type="button"
          onClick={() =>
            openEditor({
              title: '',
              slug: '',
              subtitle: '',
              body: '',
              coverImage: '',
              coverSize: 'md',
              linkedAppId: null,
              showInNav: true,
              status: 'published',
              seoTitle: '',
              seoDescription: '',
              sortOrder: pages.length + 1,
            })
          }
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-neutral-950 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>New Page</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      <div className="rounded-2xl border border-neutral-200 bg-white divide-y divide-neutral-100">
        {loading ? (
          <div className="p-8 text-center text-xs text-neutral-500">Loading pages...</div>
        ) : pages.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-semibold text-neutral-900">No custom pages yet</p>
            <p className="text-xs text-neutral-500">
              Create your first page to organize tutorials, changelogs, or product updates under its own URL.
            </p>
          </div>
        ) : (
          pages.map((page) => {
            const linkedApp = page.linkedAppId
              ? apps.find((a) => a.id === page.linkedAppId)
              : null;
            const pageMeta = extractPostMeta(page.body || '');
            const parsedDoc = parsePostDocument(page.body || '');
            const adSlotCount = parsedDoc
              ? parsedDoc.blocks.filter((b) => b.type === 'ad').length
              : 0;
            return (
              <div
                key={page.id}
                className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="font-display text-sm font-bold text-neutral-950 flex flex-wrap items-center gap-2 break-words">
                    <span className="break-words">{page.title}</span>
                    {linkedApp && (
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-[#7c3aed]/10 text-[#7c3aed]">
                        App: {linkedApp.name || linkedApp.slug}
                      </span>
                    )}
                    {pageMeta.showAds === false ? (
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-200">
                        Ads Off
                      </span>
                    ) : adSlotCount > 0 ? (
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                        {adSlotCount} Ad Slot{adSlotCount === 1 ? '' : 's'}
                      </span>
                    ) : null}
                  </div>
                  <div className="text-xs text-neutral-500 flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[#7c3aed]">/{page.slug}</span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{page.status}</span>
                    <span aria-hidden="true">·</span>
                    <span>{page.showInNav ? 'In Navbar' : 'Hidden from Navbar'}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {onCreatePostForPage && (
                    <button
                      type="button"
                      onClick={() => onCreatePostForPage(page.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs font-semibold text-neutral-800 hover:bg-neutral-50 cursor-pointer whitespace-nowrap"
                    >
                      <FilePlus2 className="w-3.5 h-3.5 text-[#7c3aed]" />
                      <span>New post in this page</span>
                    </button>
                  )}
                  {page.status === 'published' && (
                    <a
                      href={`/${page.slug}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`View ${page.title}`}
                      className="p-2 rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => openEditor(page)}
                    aria-label={`Edit ${page.title}`}
                    className="p-2 rounded-lg text-neutral-600 hover:bg-neutral-100 cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  {confirmDeleteId === page.id ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleDelete(page.id)}
                        className="px-2 py-1.5 rounded-lg bg-red-600 text-white text-[11px] font-semibold hover:bg-red-700 cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1.5 rounded-lg border border-neutral-200 text-neutral-600 text-[11px] font-semibold hover:bg-neutral-50 cursor-pointer"
                      >
                        No
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(page.id)}
                      aria-label={`Delete ${page.title}`}
                      className="p-2 rounded-lg text-neutral-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
