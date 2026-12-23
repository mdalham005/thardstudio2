import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Image as ImageIcon, Loader2, Search, Sparkles, Trash2, Upload, X } from 'lucide-react';
import { ShimmerBar } from '../../components/LoadingSkeleton.tsx';
import { ResilientImage } from '../../components/ResilientImage.tsx';
import { useAuth } from '../../lib/authContext.tsx';
import type { MediaItem } from '../../types/cms.ts';

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function MediaModule({
  onSelect,
}: {
  onSelect?: (url: string, altText?: string) => void;
}) {
  const { authFetch, user } = useAuth();
  const [items, setItems] = useState<MediaItem[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [altText, setAltText] = useState('');
  const [autoAltOnUpload, setAutoAltOnUpload] = useState(true);
  const [altBusyId, setAltBusyId] = useState<number | 'draft' | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (confirmDeleteId === null) return;
    const t = window.setTimeout(() => setConfirmDeleteId(null), 4000);
    return () => window.clearTimeout(t);
  }, [confirmDeleteId]);

  const loadMedia = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/admin/media');
      if (!res.ok) throw new Error('Failed to load media library');
      const data = await res.json();
      setItems(Array.isArray(data) ? data : []);
    } catch {
      setError('Failed to load media library');
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    loadMedia();
  }, [loadMedia]);

  const filteredItems = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return items;
    return items.filter(
      (item) =>
        item.filename.toLowerCase().includes(needle) ||
        (item.altText || '').toLowerCase().includes(needle),
    );
  }, [items, query]);

  const generateAiAltForFile = async (filename: string, url?: string, contextHint?: string): Promise<string | null> => {
    try {
      const res = await authFetch('/api/admin/ai/image-alt/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          postTitle: contextHint || filename.replace(/\.[^.]+$/, '') || 'Media asset',
          useAi: true,
          images: [
            {
              key: 'media',
              imageUrl: url || '',
              filename,
              contextHeading: contextHint || '',
            },
          ],
        }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      const generated = data?.results?.[0]?.altText;
      return typeof generated === 'string' && generated.trim() ? generated.trim() : null;
    } catch {
      return null;
    }
  };

  const handleGenerateDraftAlt = async () => {
    setAltBusyId('draft');
    setError(null);
    const hint = altText.trim() || 'editorial website visual';
    const generated = await generateAiAltForFile(hint, '', hint);
    if (generated) {
      setAltText(generated);
    } else {
      setError('Could not generate AI alt text right now.');
    }
    setAltBusyId(null);
  };

  const handleGenerateItemAlt = async (item: MediaItem) => {
    setAltBusyId(item.id);
    setError(null);
    try {
      const generated = await generateAiAltForFile(item.filename, item.url, item.altText || undefined);
      if (!generated) throw new Error('Could not generate AI alt text');
      const res = await authFetch(`/api/admin/media/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ altText: generated }),
      });
      if (!res.ok) throw new Error('Failed to save generated alt text');
      const updated = await res.json();
      setItems((prev) => prev.map((it) => (it.id === item.id ? { ...it, altText: updated.altText } : it)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate alt text');
    } finally {
      setAltBusyId(null);
    }
  };

  const uploadFile = async (file: File) => {
    const allowedTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
    if (!allowedTypes.includes(file.type)) {
      setError('Please upload a PNG, JPG, WEBP, or GIF image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Image is larger than 5MB. Please compress it before uploading.');
      return;
    }
    setError(null);
    setUploading(true);
    try {
      const reader = new FileReader();
      const base64: string = await new Promise((resolve, reject) => {
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsDataURL(file);
      });

      let resolvedAlt = altText.trim();
      if (!resolvedAlt && autoAltOnUpload) {
        resolvedAlt = (await generateAiAltForFile(file.name)) || '';
      }
      if (!resolvedAlt) {
        resolvedAlt = file.name.replace(/\.[^.]+$/, '');
      }

      const res = await authFetch('/api/admin/media', {
        method: 'POST',
        body: JSON.stringify({
          filename: file.name,
          mimeType: file.type,
          dataBase64: base64,
          altText: resolvedAlt,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Upload failed');
      setAltText('');
      await loadMedia();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await uploadFile(file);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (!file || uploading) return;
    await uploadFile(file);
  };

  const handleDelete = async (id: number) => {
    try {
      const res = await authFetch(`/api/admin/media/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed');
      setConfirmDeleteId(null);
      setItems((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete item');
    }
  };

  const copyUrl = async (id: number, url: string) => {
    if (!navigator.clipboard?.writeText) {
      setError('Clipboard access is unavailable in this browser.');
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedId((curr) => (curr === id ? null : curr));
        copyTimerRef.current = null;
      }, 1500);
    } catch {
      setError('Could not copy URL to clipboard.');
    }
  };

  return (
    <div className="space-y-6">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!dragActive) setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
        className={`rounded-2xl border p-5 flex flex-col sm:flex-row sm:items-end gap-4 justify-between transition-colors ${
          dragActive
            ? 'border-dashed border-[#7c3aed] bg-[#f5f3ff]'
            : 'border-neutral-200 bg-white'
        }`}
      >
        <div className="flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="media-alt" className="text-xs font-semibold text-neutral-800">
              Image alt description (optional — or drag &amp; drop a file here)
            </label>
            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-neutral-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoAltOnUpload}
                  onChange={(e) => setAutoAltOnUpload(e.target.checked)}
                  className="accent-[#7c3aed]"
                />
                <span>Auto AI Alt when blank</span>
              </label>
              <button
                type="button"
                disabled={altBusyId === 'draft'}
                onClick={() => void handleGenerateDraftAlt()}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#7c3aed] hover:underline disabled:opacity-50 cursor-pointer"
              >
                {altBusyId === 'draft' ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Sparkles className="w-3 h-3" />
                )}
                <span>AI Suggest</span>
              </button>
            </div>
          </div>
          <input
            id="media-alt"
            type="text"
            value={altText}
            onChange={(e) => setAltText(e.target.value)}
            placeholder="Leave blank for Auto AI Alt on upload, or describe manually"
            className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-sm focus:border-[#7c3aed] outline-none"
          />
          <p className="text-[11px] text-neutral-500">PNG, JPG, WEBP, or GIF · max 5 MB</p>
        </div>
        <label className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 transition-colors cursor-pointer shrink-0">
          {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
          <span>{uploading ? 'Uploading...' : 'Upload Image'}</span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={handleFileChange}
            disabled={uploading}
            className="sr-only"
          />
        </label>
      </div>

      {items.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:max-w-xs">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by filename or alt text..."
              aria-label="Filter media library"
              className="w-full pl-9 pr-8 py-2 rounded-xl border border-neutral-200 bg-white text-xs focus:border-[#7c3aed] outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear media filter"
                className="p-1 rounded-lg text-neutral-400 hover:text-neutral-800 absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <span className="font-mono text-xs text-neutral-500 tabular-nums">
            {filteredItems.length} {filteredItems.length === 1 ? 'asset' : 'assets'}
          </span>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4" aria-busy="true">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <div key={i} className="skeleton-card rounded-2xl overflow-hidden">
              <ShimmerBar className="aspect-[4/3] w-full rounded-none border-0 border-b border-slate-200" />
              <div className="p-3 space-y-2">
                <ShimmerBar className="h-3.5 w-3/4 rounded-md" />
                <ShimmerBar className="h-3 w-1/2 rounded-md" />
              </div>
            </div>
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-neutral-200 bg-white p-12 text-center space-y-2">
          <ImageIcon className="w-8 h-8 text-neutral-400 mx-auto" />
          <p className="text-sm font-semibold text-neutral-800">
            {items.length === 0 ? 'No uploaded media yet' : 'No matching images'}
          </p>
          <p className="text-xs text-neutral-500">
            {items.length === 0
              ? 'Upload an image above or drag and drop a file to start your library.'
              : 'Try a different filename or alt text keyword.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {filteredItems.map((item) => {
            const sizeLabel = formatBytes(item.sizeBytes);
            return (
              <div
                key={item.id}
                className="rounded-2xl border border-neutral-200 bg-white overflow-hidden flex flex-col"
              >
                <div className="aspect-[4/3] bg-neutral-100 overflow-hidden">
                  <ResilientImage
                    src={item.url}
                    alt={item.altText}
                    width={400}
                    height={300}
                    className="w-full h-full object-cover"
                    fallbackClassName="w-full h-full"
                  />
                </div>
                <div className="p-3.5 space-y-2.5 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="text-xs font-semibold text-neutral-900 truncate" title={item.filename}>
                      {item.filename}
                    </div>
                    <div className="text-[11px] text-neutral-500 truncate">
                      {item.altText || 'No alt text'}
                      {sizeLabel ? ` · ${sizeLabel}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-1.5 pt-1">
                    {onSelect ? (
                      <button
                        type="button"
                        onClick={() => onSelect(item.url, item.altText)}
                        className="px-3 py-1.5 rounded-lg bg-[#7c3aed] text-white text-xs font-semibold hover:bg-[#6d28d9] cursor-pointer"
                      >
                        Use image
                      </button>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => copyUrl(item.id, item.url)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                        >
                          {copiedId === item.id ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copy URL</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={altBusyId === item.id}
                          onClick={() => void handleGenerateItemAlt(item)}
                          title="Generate & save AI alt text"
                          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-neutral-200 text-xs font-medium text-[#7c3aed] hover:bg-violet-50 disabled:opacity-50 cursor-pointer"
                        >
                          {altBusyId === item.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="w-3.5 h-3.5" />
                          )}
                          <span>AI Alt</span>
                        </button>
                      </div>
                    )}

                    {user?.role === 'admin' && !onSelect && (
                      confirmDeleteId === item.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDelete(item.id)}
                            className="px-2 py-1 rounded-lg bg-red-600 text-white text-[11px] font-semibold hover:bg-red-700 cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 rounded-lg border border-neutral-200 text-[11px] font-medium text-neutral-600 hover:bg-neutral-50 cursor-pointer"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          aria-label={`Delete ${item.filename}`}
                          className="p-1.5 rounded-lg text-neutral-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function MediaPickerModal({
  open,
  onClose,
  onSelect,
}: {
  open: boolean;
  onClose: () => void;
  onSelect: (url: string, altText?: string) => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Select or Upload Media"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-3xl max-w-4xl w-full max-h-[85dvh] flex flex-col overflow-hidden shadow-2xl"
      >
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-neutral-200 flex items-center justify-between gap-3">
          <h3 className="font-display text-base font-bold text-neutral-950 truncate">
            Select or Upload Media
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close media picker"
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg hover:bg-neutral-100 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 sm:p-6 overflow-y-auto">
          <MediaModule
            onSelect={(url, altText) => {
              onSelect(url, altText);
              onClose();
            }}
          />
        </div>
      </div>
    </div>
  );
}
