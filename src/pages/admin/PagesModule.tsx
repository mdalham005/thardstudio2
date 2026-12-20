import React, { useCallback, useEffect, useState } from 'react';
import {
  ExternalLink,
  FilePlus2,
  Image as ImageIcon,
  Loader2,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../lib/authContext.tsx';
import type { AppItem, CustomPage } from '../../types/cms.ts';
import { MediaPickerModal } from './MediaModule.tsx';

const RESERVED_SLUGS = new Set([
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

export function PagesModule({
  onCreatePostForPage,
}: {
  onCreatePostForPage?: (pageId: number) => void;
}) {
  const { authFetch } = useAuth();
  const [pages, setPages] = useState<CustomPage[]>([]);
  const [apps, setApps] = useState<AppItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Partial<CustomPage> | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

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
    } catch {
      setError('Failed to load custom pages');
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    loadPages();
  }, [loadPages]);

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
      const url = editing.id ? `/api/admin/pages/${editing.id}` : '/api/admin/pages';
      const method = editing.id ? 'PUT' : 'POST';
      const res = await authFetch(url, {
        method,
        body: JSON.stringify({
          title: editing.title || '',
          slug: cleanSlug,
          subtitle: editing.subtitle || '',
          body: editing.body || '',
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
                  onClick={() => setPickerOpen(true)}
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

          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Page Overview Content (Optional Markdown)
            </label>
            <textarea
              rows={6}
              value={editing.body || ''}
              onChange={(e) => setEditing({ ...editing, body: e.target.value })}
              placeholder="Write optional introduction copy displayed above posts published under this page..."
              className="w-full px-4 py-3 rounded-xl border border-neutral-200 text-sm font-mono leading-relaxed"
            />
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

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-neutral-950 text-white text-sm font-semibold hover:bg-neutral-800 cursor-pointer"
        >
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}
          <span>{editing.id ? 'Update Page' : 'Create Page'}</span>
        </button>

        <MediaPickerModal
          open={pickerOpen}
          onClose={() => setPickerOpen(false)}
          onSelect={(url) => setEditing({ ...editing, coverImage: url })}
        />
      </form>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-neutral-600">
          Create dedicated pages (such as Guides, Changelog, or Releases) and publish posts directly under them.
        </p>
        <button
          type="button"
          onClick={() => {
            setError(null);
            setEditing({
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
            });
          }}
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
                  onClick={() => {
                    setError(null);
                    setEditing(page);
                  }}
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
