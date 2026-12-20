import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Copy, Loader2, Trash2, Upload, X } from 'lucide-react';
import { ResilientImage } from '../../components/ResilientImage.tsx';
import { useAuth } from '../../lib/authContext.tsx';
import type { MediaItem } from '../../types/cms.ts';

export function MediaModule({
  onSelect,
}: {
  onSelect?: (url: string, altText?: string) => void;
}) {
  const { authFetch, user } = useAuth();
  const [items, setItems] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [altText, setAltText] = useState('');
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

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

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const reader = new FileReader();
      const base64: string = await new Promise((resolve, reject) => {
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsDataURL(file);
      });

      const res = await authFetch('/api/admin/media', {
        method: 'POST',
        body: JSON.stringify({
          filename: file.name,
          mimeType: file.type,
          dataBase64: base64,
          altText: altText.trim() || file.name.replace(/\.[^.]+$/, ''),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Upload failed');
      setAltText('');
      e.target.value = '';
      await loadMedia();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      const res = await authFetch(`/api/admin/media/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed');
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
      <div className="rounded-2xl border border-neutral-200 bg-white p-5 flex flex-col sm:flex-row sm:items-end gap-4 justify-between">
        <div className="flex-1 space-y-1.5">
          <label htmlFor="media-alt" className="block text-xs font-semibold text-neutral-800">
            Image alt description (optional before selecting file)
          </label>
          <input
            id="media-alt"
            type="text"
            value={altText}
            onChange={(e) => setAltText(e.target.value)}
            placeholder="Describe image for accessibility & SEO"
            className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm focus:border-[#7c3aed] outline-none"
          />
        </div>
        <label className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 transition-colors cursor-pointer shrink-0">
          {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
          <span>{uploading ? 'Uploading...' : 'Upload Image'}</span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={handleFileChange}
            className="sr-only"
          />
        </label>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 animate-pulse">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="aspect-[4/3] rounded-2xl bg-neutral-100" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {items.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl border border-neutral-200 bg-white overflow-hidden flex flex-col"
            >
              <div className="aspect-[4/3] bg-neutral-100 overflow-hidden">
                <ResilientImage
                  src={item.url}
                  alt={item.altText}
                  className="w-full h-full object-cover"
                  fallbackClassName="w-full h-full"
                />
              </div>
              <div className="p-3.5 space-y-2.5 flex-1 flex flex-col justify-between">
                <div>
                  <div className="text-xs font-semibold text-neutral-900 truncate">
                    {item.filename}
                  </div>
                  <div className="text-[11px] text-neutral-500 truncate">{item.altText}</div>
                </div>
                <div className="flex items-center justify-between gap-2 pt-1">
                  {onSelect ? (
                    <button
                      type="button"
                      onClick={() => onSelect(item.url, item.altText)}
                      className="px-3 py-1.5 rounded-lg bg-[#7c3aed] text-white text-xs font-semibold cursor-pointer"
                    >
                      Use image
                    </button>
                  ) : (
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
                  )}

                  {user?.role === 'admin' && !onSelect && (
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      aria-label={`Delete ${item.filename}`}
                      className="p-1.5 rounded-lg text-neutral-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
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
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[85dvh] flex flex-col overflow-hidden shadow-2xl">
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
