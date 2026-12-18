import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bold,
  Eye,
  Heading2,
  Heading3,
  Image as ImageIcon,
  Italic,
  Link2,
  List,
  Loader2,
  Pencil,
  Plus,
  Quote,
  Trash2,
} from 'lucide-react';
import { ResilientImage } from '../../components/ResilientImage.tsx';
import { RichContent } from '../../components/RichContent.tsx';
import { useAuth } from '../../lib/authContext.tsx';
import type { BlogPost, CustomPage } from '../../types/cms.ts';
import { MediaPickerModal } from './MediaModule.tsx';

function toLocalDatetimeInput(iso?: string | null): string {
  const date = iso ? new Date(iso) : new Date();
  if (Number.isNaN(date.getTime())) {
    const now = new Date();
    const offset = now.getTimezoneOffset() * 60000;
    return new Date(now.getTime() - offset).toISOString().slice(0, 16);
  }
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

export function BlogModule({
  initialPageId,
  onClearInitialPage,
}: {
  initialPageId?: number | null;
  onClearInitialPage?: () => void;
}) {
  const { authFetch, user } = useAuth();
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [pages, setPages] = useState<CustomPage[]>([]);
  const [filterPage, setFilterPage] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Partial<BlogPost> | null>(null);
  const [preview, setPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pickerTarget, setPickerTarget] = useState<'cover' | 'inline' | null>(null);
  const contentRef = useRef<HTMLTextAreaElement | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const query = filterPage !== 'all' ? `?pageId=${encodeURIComponent(filterPage)}` : '';
      const [postsRes, pagesRes] = await Promise.all([
        authFetch(`/api/admin/blog${query}`),
        authFetch('/api/admin/pages'),
      ]);
      const [postsData, pagesData] = await Promise.all([postsRes.json(), pagesRes.json()]);
      setPosts(Array.isArray(postsData) ? postsData : []);
      setPages(Array.isArray(pagesData) ? pagesData : []);
    } catch {
      setError('Failed to load posts and pages');
    } finally {
      setLoading(false);
    }
  }, [authFetch, filterPage]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (initialPageId !== undefined && initialPageId !== null) {
      setFilterPage(String(initialPageId));
      setEditing({
        pageId: initialPageId,
        title: '',
        slug: '',
        category: 'Updates',
        excerpt: '',
        content: '## Overview\n\nWrite your post content here...',
        coverImage: '/src/assets/images/blog_habit_design_1797594592921.jpg',
        authorName: user?.name || 'Thard Studio',
        seoTitle: '',
        seoDescription: '',
        status: 'published',
        publishedAt: new Date().toISOString(),
      });
      onClearInitialPage?.();
    }
  }, [initialPageId, onClearInitialPage, user?.name]);

  const insertFormatting = (prefix: string, suffix = '') => {
    if (!editing) return;
    const el = contentRef.current;
    const current = editing.content || '';
    if (!el) {
      setEditing({ ...editing, content: `${current}${prefix}${suffix}` });
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = current.slice(start, end) || 'text';
    const next = `${current.slice(0, start)}${prefix}${selected}${suffix}${current.slice(end)}`;
    setEditing({ ...editing, content: next });
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + prefix.length, start + prefix.length + selected.length);
    }, 0);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setError(null);
    try {
      const cleanSlug = (editing.slug || '')
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-|-$/g, '');
      const url = editing.id ? `/api/admin/blog/${editing.id}` : '/api/admin/blog';
      const method = editing.id ? 'PUT' : 'POST';
      const res = await authFetch(url, {
        method,
        body: JSON.stringify({
          pageId: editing.pageId ?? null,
          title: editing.title || '',
          slug: cleanSlug,
          category: editing.category || 'Studio News',
          excerpt: editing.excerpt || '',
          content: editing.content || '',
          coverImage:
            editing.coverImage || '/src/assets/images/blog_habit_design_1797594592921.jpg',
          authorName: editing.authorName || user?.name || 'Thard Studio',
          authorAvatar:
            editing.authorAvatar || '/src/assets/images/studio_team_avatar_1797594593930.jpg',
          seoTitle: editing.seoTitle || editing.title || '',
          seoDescription: editing.seoDescription || editing.excerpt || '',
          status: editing.status || 'published',
          publishedAt: editing.publishedAt || new Date().toISOString(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to save article');
      setEditing(null);
      setPreview(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    setError(null);
    try {
      const res = await authFetch(`/api/admin/blog/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || 'Failed to delete post');
      }
      setPosts((prev) => prev.filter((p) => p.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete post');
    }
  };

  const pageLabel = (pageId: number | null) => {
    if (!pageId) return 'Main Blog (/blog)';
    const found = pages.find((p) => p.id === pageId);
    return found ? `${found.title} (/${found.slug})` : 'Main Blog (/blog)';
  };

  if (editing) {
    return (
      <form onSubmit={handleSave} className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold text-neutral-950">
            {editing.id ? 'Edit Post' : 'Write New Post'}
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPreview((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{preview ? 'Back to Editor' : 'Preview Article'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setPreview(false);
              }}
              className="px-3.5 py-2 rounded-xl border border-neutral-200 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700">
            {error}
          </div>
        )}

        <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-neutral-700 mb-1">Title</label>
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
                className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Publish Under
              </label>
              <select
                value={editing.pageId ?? ''}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    pageId: e.target.value ? Number(e.target.value) : null,
                  })
                }
                className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm bg-white"
              >
                <option value="">Main Blog (/blog)</option>
                {pages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} (/{p.slug})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">Slug</label>
              <input
                type="text"
                required
                value={editing.slug || ''}
                onChange={(e) => setEditing({ ...editing, slug: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">Category</label>
              <input
                type="text"
                required
                value={editing.category || ''}
                onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">Status</label>
              <select
                value={editing.status || 'published'}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    status: e.target.value as 'draft' | 'published' | 'scheduled',
                  })
                }
                className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm bg-white"
              >
                <option value="published">Published</option>
                <option value="draft">Draft</option>
                <option value="scheduled">Scheduled</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Publish Date / Schedule
              </label>
              <input
                type="datetime-local"
                value={toLocalDatetimeInput(editing.publishedAt)}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    publishedAt: e.target.value
                      ? new Date(e.target.value).toISOString()
                      : new Date().toISOString(),
                  })
                }
                className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Cover Image URL
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={editing.coverImage || ''}
                  onChange={(e) => setEditing({ ...editing, coverImage: e.target.value })}
                  className="flex-1 px-3.5 py-2 rounded-xl border border-neutral-200 text-sm font-mono"
                />
                <button
                  type="button"
                  onClick={() => setPickerTarget('cover')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-neutral-200 text-xs font-semibold hover:bg-neutral-50 cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Library</span>
                </button>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">Author Name</label>
              <input
                type="text"
                required
                value={editing.authorName || ''}
                onChange={(e) => setEditing({ ...editing, authorName: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">Excerpt</label>
            <textarea
              rows={2}
              required
              minLength={10}
              value={editing.excerpt || ''}
              onChange={(e) => setEditing({ ...editing, excerpt: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
            />
          </div>

          {/* Rich Text Editor + Preview */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label className="text-xs font-semibold text-neutral-700">Article Content</label>
              {!preview && (
                <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl border border-neutral-200 bg-neutral-50">
                  <button
                    type="button"
                    onClick={() => insertFormatting('**', '**')}
                    title="Bold"
                    className="p-1.5 rounded-lg hover:bg-white cursor-pointer"
                  >
                    <Bold className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertFormatting('*', '*')}
                    title="Italic"
                    className="p-1.5 rounded-lg hover:bg-white cursor-pointer"
                  >
                    <Italic className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertFormatting('\n## ', '')}
                    title="Heading 2"
                    className="p-1.5 rounded-lg hover:bg-white cursor-pointer"
                  >
                    <Heading2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertFormatting('\n### ', '')}
                    title="Heading 3"
                    className="p-1.5 rounded-lg hover:bg-white cursor-pointer"
                  >
                    <Heading3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertFormatting('\n- ', '')}
                    title="Bullet list"
                    className="p-1.5 rounded-lg hover:bg-white cursor-pointer"
                  >
                    <List className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertFormatting('\n> ', '')}
                    title="Quote"
                    className="p-1.5 rounded-lg hover:bg-white cursor-pointer"
                  >
                    <Quote className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertFormatting('[', '](https://thardstudio.com)')}
                    title="Link"
                    className="p-1.5 rounded-lg hover:bg-white cursor-pointer"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPickerTarget('inline')}
                    title="Insert image from library"
                    className="p-1.5 rounded-lg hover:bg-white cursor-pointer"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {preview ? (
              <div className="rounded-2xl border border-neutral-200 p-6 bg-white min-h-[260px]">
                <RichContent content={editing.content || ''} />
              </div>
            ) : (
              <textarea
                ref={contentRef}
                rows={12}
                required
                minLength={10}
                value={editing.content || ''}
                onChange={(e) => setEditing({ ...editing, content: e.target.value })}
                className="w-full px-4 py-3 rounded-xl border border-neutral-200 text-sm font-mono leading-relaxed"
              />
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-neutral-100">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">SEO Title</label>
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
          <span>{editing.id ? 'Update Post' : 'Publish Post'}</span>
        </button>

        <MediaPickerModal
          open={pickerTarget !== null}
          onClose={() => setPickerTarget(null)}
          onSelect={(url) => {
            if (pickerTarget === 'cover') {
              setEditing({ ...editing, coverImage: url });
            } else if (pickerTarget === 'inline') {
              setEditing({
                ...editing,
                content: `${editing.content || ''}\n\n![Studio visual](${url})\n`,
              });
            }
          }}
        />
      </form>
    );
  }

  const defaultPageId =
    filterPage !== 'all' && filterPage !== 'main' && /^\d+$/.test(filterPage)
      ? Number(filterPage)
      : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-neutral-600">
          Write, schedule, and publish posts to the Main Blog or any custom Page.
        </p>
        <button
          type="button"
          onClick={() =>
            setEditing({
              pageId: defaultPageId,
              title: '',
              slug: '',
              category: 'Product Design',
              excerpt: '',
              content: '## Introduction\n\nWrite your article here...',
              coverImage: '/src/assets/images/blog_habit_design_1797594592921.jpg',
              authorName: user?.name || 'Thard Studio',
              seoTitle: '',
              seoDescription: '',
              status: 'published',
              publishedAt: new Date().toISOString(),
            })
          }
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-neutral-950 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>New Post</span>
        </button>
      </div>

      {/* Filter Posts by Target Page */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setFilterPage('all')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            filterPage === 'all'
              ? 'bg-neutral-950 text-white'
              : 'bg-white border border-neutral-200 text-neutral-700 hover:bg-neutral-50'
          }`}
        >
          All Posts
        </button>
        <button
          type="button"
          onClick={() => setFilterPage('main')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            filterPage === 'main'
              ? 'bg-neutral-950 text-white'
              : 'bg-white border border-neutral-200 text-neutral-700 hover:bg-neutral-50'
          }`}
        >
          Main Blog (/blog)
        </button>
        {pages.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setFilterPage(String(p.id))}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              filterPage === String(p.id)
                ? 'bg-neutral-950 text-white'
                : 'bg-white border border-neutral-200 text-neutral-700 hover:bg-neutral-50'
            }`}
          >
            {p.title} (/{p.slug})
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      <div className="rounded-2xl border border-neutral-200 bg-white divide-y divide-neutral-100">
        {loading ? (
          <div className="p-8 text-center text-xs text-neutral-500">Loading posts...</div>
        ) : posts.length === 0 ? (
          <div className="p-8 text-center text-xs text-neutral-500">
            No posts found for this selection yet. Click "New Post" to add one.
          </div>
        ) : (
          posts.map((post) => (
            <div key={post.id} className="p-4 sm:p-5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-16 h-12 rounded-xl overflow-hidden bg-neutral-100 shrink-0">
                  <ResilientImage
                    src={post.coverImage}
                    alt={post.title}
                    className="w-full h-full object-cover"
                    fallbackClassName="w-full h-full"
                  />
                </div>
                <div className="min-w-0">
                  <div className="font-display text-sm font-bold text-neutral-950 truncate">
                    {post.title}
                  </div>
                  <div className="text-xs text-neutral-500">
                    <span className="font-medium text-[#7c3aed]">{pageLabel(post.pageId)}</span> ·{' '}
                    {post.category} · {post.status} ·{' '}
                    <span className="font-mono tabular-nums">
                      {new Date(post.publishedAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setEditing(post)}
                  aria-label={`Edit ${post.title}`}
                  className="p-2 rounded-lg text-neutral-600 hover:bg-neutral-100 cursor-pointer"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(post.id)}
                  aria-label={`Delete ${post.title}`}
                  className="p-2 rounded-lg text-neutral-400 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
