import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Image as ImageIcon,
  Link2,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import type { PostBlock } from '../lib/postBlocks.ts';
import { ResilientImage } from './ResilientImage.tsx';

export type PreviewImageTarget =
  | { kind: 'cover' }
  | { kind: 'block'; blockId: string }
  | { kind: 'html-block'; blockId: string }
  | { kind: 'grid-cell'; blockId: string; cellId: string }
  | { kind: 'gallery-item'; blockId: string; itemId: string };

export function PreviewEditableText({
  value,
  placeholder,
  enabled,
  multiline = false,
  className = '',
  inputClassName = '',
  as = 'div',
  ariaLabel,
  onChange,
}: {
  value: string;
  placeholder: string;
  enabled: boolean;
  multiline?: boolean;
  className?: string;
  inputClassName?: string;
  as?: 'h1' | 'h2' | 'p' | 'div' | 'span';
  ariaLabel: string;
  onChange: (next: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!enabled && editing) setEditing(false);
  }, [enabled, editing]);

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      const len = inputRef.current.value.length;
      try {
        inputRef.current.setSelectionRange(len, len);
      } catch {
        // Ignore if input type does not support selection range
      }
    }
  }, [editing]);

  if (!enabled) {
    const Tag = as;
    return <Tag className={className}>{value || placeholder}</Tag>;
  }

  if (editing) {
    if (multiline) {
      return (
        <div className="w-full space-y-1.5">
          <textarea
            ref={(el) => {
              inputRef.current = el;
            }}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onBlur={() => setEditing(false)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                setEditing(false);
              }
            }}
            rows={Math.max(2, Math.min(6, Math.ceil((value.length || 40) / 70)))}
            placeholder={placeholder}
            aria-label={ariaLabel}
            className={`w-full rounded-xl border-2 border-[#7c3aed] bg-white px-3 py-2 text-inherit outline-none shadow-sm resize-y ${inputClassName}`}
          />
          <div className="flex justify-end">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setEditing(false)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#7c3aed] text-white text-[11px] font-semibold cursor-pointer"
            >
              <Check className="w-3 h-3" />
              <span>Done</span>
            </button>
          </div>
        </div>
      );
    }

    return (
      <input
        ref={(el) => {
          inputRef.current = el;
        }}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => setEditing(false)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === 'Escape') {
            e.preventDefault();
            setEditing(false);
          }
        }}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className={`w-full rounded-xl border-2 border-[#7c3aed] bg-white px-3 py-1.5 text-inherit outline-none shadow-sm ${inputClassName}`}
      />
    );
  }

  const Tag = as;
  return (
    <div className="group/txt relative inline-block w-full">
      <Tag
        onClick={() => setEditing(true)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setEditing(true);
          }
        }}
        role="button"
        tabIndex={0}
        title={`Click to edit ${ariaLabel.toLowerCase()}`}
        className={`${className} cursor-text rounded-lg -mx-1.5 px-1.5 transition-colors hover:bg-[#7c3aed]/[0.06] hover:ring-1 hover:ring-[#7c3aed]/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7c3aed] ${
          !value ? 'text-neutral-400 italic' : ''
        }`}
      >
        {value || placeholder}
      </Tag>
      <span
        aria-hidden="true"
        className="pointer-events-none opacity-0 group-hover/txt:opacity-100 transition-opacity absolute -top-2.5 right-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#7c3aed] text-white text-[10px] font-semibold shadow-sm"
      >
        <Pencil className="w-2.5 h-2.5" />
        <span>Edit</span>
      </span>
    </div>
  );
}

export function PreviewEditableCover({
  coverImage,
  coverAlt,
  title,
  sizeClass,
  roundedClass,
  aspectClass,
  enabled,
  onPickCoverImage,
  onUpdateCoverImage,
  onUpdateCoverAlt,
}: {
  coverImage?: string;
  coverAlt?: string;
  title?: string;
  sizeClass: string;
  roundedClass: string;
  aspectClass: string;
  enabled: boolean;
  onPickCoverImage?: () => void;
  onUpdateCoverImage?: (url: string) => void;
  onUpdateCoverAlt?: (alt: string) => void;
}) {
  const [urlOpen, setUrlOpen] = useState(false);

  if (!coverImage) {
    if (!enabled || (!onPickCoverImage && !onUpdateCoverImage)) return null;
    return (
      <div className={`w-full ${sizeClass} mx-auto`}>
        <div className="rounded-xl border-2 border-dashed border-neutral-300 bg-neutral-50/80 px-4 py-5 flex flex-wrap items-center justify-center gap-2.5 text-xs text-neutral-600">
          <ImageIcon className="w-4 h-4 text-[#7c3aed]" />
          <span className="font-medium">No cover image</span>
          {onPickCoverImage && (
            <button
              type="button"
              onClick={onPickCoverImage}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#7c3aed] text-white text-[11px] font-semibold hover:bg-[#6d28d9] cursor-pointer"
            >
              <ImageIcon className="w-3 h-3" />
              <span>Choose Image</span>
            </button>
          )}
          {onUpdateCoverImage && (
            <button
              type="button"
              onClick={() => setUrlOpen((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white text-neutral-700 text-[11px] font-semibold hover:bg-neutral-50 cursor-pointer"
            >
              <Link2 className="w-3 h-3" />
              <span>Paste URL</span>
            </button>
          )}
        </div>
        {urlOpen && onUpdateCoverImage && (
          <div className="mt-2 rounded-xl border border-[#7c3aed]/30 bg-white p-3 space-y-2 shadow-xs">
            <input
              type="url"
              value=""
              onChange={(e) => onUpdateCoverImage(e.target.value)}
              placeholder="https://... or /uploads/..."
              aria-label="Cover image URL"
              className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 text-xs outline-none focus:border-[#7c3aed]"
            />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={`w-full ${sizeClass} mx-auto space-y-2`}>
      <div
        className={`group/cov relative w-full ${roundedClass} overflow-hidden border border-neutral-200/80 bg-neutral-100 shadow-sm`}
      >
        <ResilientImage
          src={coverImage}
          alt={coverAlt || title || 'Cover'}
          width={1200}
          height={675}
          className={`block w-full ${aspectClass} object-cover object-center`}
          fallbackClassName={`w-full ${aspectClass}`}
        />

        {enabled && (onPickCoverImage || onUpdateCoverImage) && (
          <div className="opacity-0 group-hover/cov:opacity-100 focus-within:opacity-100 transition-opacity absolute inset-x-0 bottom-0 p-2.5 bg-gradient-to-t from-black/75 via-black/45 to-transparent flex flex-wrap items-center justify-end gap-1.5">
            {onPickCoverImage && (
              <button
                type="button"
                onClick={onPickCoverImage}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-neutral-950 text-[11px] font-semibold shadow-sm hover:bg-neutral-100 cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5 text-[#7c3aed]" />
                <span>Change Image</span>
              </button>
            )}
            {(onUpdateCoverImage || onUpdateCoverAlt) && (
              <button
                type="button"
                onClick={() => setUrlOpen((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/95 text-neutral-900 text-[11px] font-semibold shadow-sm hover:bg-white cursor-pointer"
              >
                <Link2 className="w-3 h-3" />
                <span>{urlOpen ? 'Close' : 'URL / Alt'}</span>
              </button>
            )}
            {onUpdateCoverImage && (
              <button
                type="button"
                onClick={() => onUpdateCoverImage('')}
                title="Remove cover image"
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-red-600/95 text-white text-[11px] font-semibold shadow-sm hover:bg-red-700 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            )}
          </div>
        )}
      </div>

      {enabled && urlOpen && (onUpdateCoverImage || onUpdateCoverAlt) && (
        <div className="rounded-xl border border-[#7c3aed]/35 bg-white p-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5 shadow-xs">
          {onUpdateCoverImage && (
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-neutral-600">Cover Image URL</span>
              <input
                type="text"
                value={coverImage}
                onChange={(e) => onUpdateCoverImage(e.target.value)}
                placeholder="https://... or /uploads/..."
                className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs outline-none focus:border-[#7c3aed]"
              />
            </label>
          )}
          {onUpdateCoverAlt && (
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-neutral-600">Image Alt Text</span>
              <input
                type="text"
                value={coverAlt || ''}
                onChange={(e) => onUpdateCoverAlt(e.target.value)}
                placeholder="Describe this image..."
                className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs outline-none focus:border-[#7c3aed]"
              />
            </label>
          )}
        </div>
      )}
    </div>
  );
}

function blockHasImage(block: PostBlock): boolean {
  return (
    block.type === 'image' ||
    block.type === 'image_text' ||
    block.type === 'columns' ||
    block.type === 'gallery'
  );
}

function blockCanEditInline(block: PostBlock): boolean {
  return block.type !== 'ad' && block.type !== 'divider';
}

export function PreviewEditableBlock({
  block,
  enabled,
  isEditing,
  rendered,
  onStartEdit,
  onStopEdit,
  onUpdateBlock,
  onPickImage,
}: {
  block: PostBlock;
  enabled: boolean;
  isEditing: boolean;
  rendered: React.ReactNode;
  onStartEdit: () => void;
  onStopEdit: () => void;
  onUpdateBlock: (updater: (b: PostBlock) => PostBlock) => void;
  onPickImage?: (target: PreviewImageTarget) => void;
}) {
  if (!enabled || !blockCanEditInline(block)) {
    return <div className="pointer-events-auto">{rendered}</div>;
  }

  if (isEditing) {
    return (
      <div
        className="rounded-2xl border-2 border-[#7c3aed] bg-white p-4 shadow-md space-y-3 my-1"
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            onStopEdit();
          }
        }}
      >
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-neutral-100">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[#7c3aed]">
            <Pencil className="w-3 h-3" />
            <span>Editing {block.type.replace('_', ' + ')} block</span>
          </span>
          <button
            type="button"
            onClick={onStopEdit}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#7c3aed] text-white text-[11px] font-semibold hover:bg-[#6d28d9] cursor-pointer"
          >
            <Check className="w-3 h-3" />
            <span>Done</span>
          </button>
        </div>

        {block.type === 'text' && (
          <div className="space-y-2.5">
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-neutral-600">Heading</span>
              <input
                type="text"
                value={block.heading}
                onChange={(e) =>
                  onUpdateBlock((b) => (b.type === 'text' ? { ...b, heading: e.target.value } : b))
                }
                placeholder="Section heading (optional)"
                className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-sm font-semibold outline-none focus:border-[#7c3aed]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-neutral-600">Body Text</span>
              <textarea
                rows={Math.max(4, Math.min(14, Math.ceil((block.body.length || 80) / 70)))}
                value={block.body}
                onChange={(e) =>
                  onUpdateBlock((b) => (b.type === 'text' ? { ...b, body: e.target.value } : b))
                }
                placeholder="Write text (supports Markdown)..."
                className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-sm leading-relaxed outline-none focus:border-[#7c3aed] resize-y"
              />
            </label>
          </div>
        )}

        {block.type === 'image' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              {block.imageUrl ? (
                <img
                  src={block.imageUrl}
                  alt={block.alt || 'Preview'}
                  width={112}
                  height={80}
                  decoding="async"
                  className="w-28 h-20 rounded-xl object-cover border border-neutral-200 bg-neutral-50 shrink-0"
                />
              ) : (
                <div className="w-28 h-20 rounded-xl border border-dashed border-neutral-300 bg-neutral-50 flex items-center justify-center text-neutral-400 shrink-0">
                  <ImageIcon className="w-5 h-5" />
                </div>
              )}
              <div className="flex-1 min-w-[180px] space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  {onPickImage && (
                    <button
                      type="button"
                      onClick={() => onPickImage({ kind: 'block', blockId: block.id })}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#7c3aed] text-white text-xs font-semibold hover:bg-[#6d28d9] cursor-pointer"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>{block.imageUrl ? 'Change Image' : 'Choose Image'}</span>
                    </button>
                  )}
                  {block.imageUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateBlock((b) => (b.type === 'image' ? { ...b, imageUrl: '' } : b))
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={block.imageUrl}
                  onChange={(e) =>
                    onUpdateBlock((b) =>
                      b.type === 'image' ? { ...b, imageUrl: e.target.value } : b,
                    )
                  }
                  placeholder="Or paste image URL..."
                  className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 text-xs outline-none focus:border-[#7c3aed]"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-neutral-600">Alt Text</span>
                <input
                  type="text"
                  value={block.alt}
                  onChange={(e) =>
                    onUpdateBlock((b) => (b.type === 'image' ? { ...b, alt: e.target.value } : b))
                  }
                  placeholder="Describe the image"
                  className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 text-xs outline-none focus:border-[#7c3aed]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-neutral-600">Caption</span>
                <input
                  type="text"
                  value={block.caption}
                  onChange={(e) =>
                    onUpdateBlock((b) =>
                      b.type === 'image' ? { ...b, caption: e.target.value } : b,
                    )
                  }
                  placeholder="Optional caption"
                  className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 text-xs outline-none focus:border-[#7c3aed]"
                />
              </label>
            </div>
          </div>
        )}

        {block.type === 'image_text' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              {block.imageUrl ? (
                <img
                  src={block.imageUrl}
                  alt={block.alt || 'Preview'}
                  width={96}
                  height={80}
                  decoding="async"
                  className="w-24 h-20 rounded-xl object-cover border border-neutral-200 bg-neutral-50 shrink-0"
                />
              ) : (
                <div className="w-24 h-20 rounded-xl border border-dashed border-neutral-300 bg-neutral-50 flex items-center justify-center text-neutral-400 shrink-0">
                  <ImageIcon className="w-5 h-5" />
                </div>
              )}
              <div className="flex-1 min-w-[180px] space-y-2">
                {onPickImage && (
                  <button
                    type="button"
                    onClick={() => onPickImage({ kind: 'block', blockId: block.id })}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#7c3aed] text-white text-xs font-semibold hover:bg-[#6d28d9] cursor-pointer"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>{block.imageUrl ? 'Change Image' : 'Choose Image'}</span>
                  </button>
                )}
                <input
                  type="text"
                  value={block.imageUrl}
                  onChange={(e) =>
                    onUpdateBlock((b) =>
                      b.type === 'image_text' ? { ...b, imageUrl: e.target.value } : b,
                    )
                  }
                  placeholder="Or paste image URL..."
                  className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 text-xs outline-none focus:border-[#7c3aed]"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-neutral-600">Alt Text</span>
                <input
                  type="text"
                  value={block.alt}
                  onChange={(e) =>
                    onUpdateBlock((b) =>
                      b.type === 'image_text' ? { ...b, alt: e.target.value } : b,
                    )
                  }
                  placeholder="Describe the image"
                  className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 text-xs outline-none focus:border-[#7c3aed]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-neutral-600">Caption</span>
                <input
                  type="text"
                  value={block.caption}
                  onChange={(e) =>
                    onUpdateBlock((b) =>
                      b.type === 'image_text' ? { ...b, caption: e.target.value } : b,
                    )
                  }
                  placeholder="Optional caption"
                  className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 text-xs outline-none focus:border-[#7c3aed]"
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-neutral-600">Heading</span>
              <input
                type="text"
                value={block.heading}
                onChange={(e) =>
                  onUpdateBlock((b) =>
                    b.type === 'image_text' ? { ...b, heading: e.target.value } : b,
                  )
                }
                placeholder="Section heading"
                className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-sm font-semibold outline-none focus:border-[#7c3aed]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-neutral-600">Body Text</span>
              <textarea
                rows={4}
                value={block.body}
                onChange={(e) =>
                  onUpdateBlock((b) =>
                    b.type === 'image_text' ? { ...b, body: e.target.value } : b,
                  )
                }
                placeholder="Write text..."
                className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-sm leading-relaxed outline-none focus:border-[#7c3aed] resize-y"
              />
            </label>
          </div>
        )}

        {block.type === 'quote' && (
          <div className="space-y-2.5">
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-neutral-600">Quote Text</span>
              <textarea
                rows={3}
                value={block.quote}
                onChange={(e) =>
                  onUpdateBlock((b) => (b.type === 'quote' ? { ...b, quote: e.target.value } : b))
                }
                placeholder="Enter quote..."
                className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-sm outline-none focus:border-[#7c3aed] resize-y"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-neutral-600">Author / Source</span>
              <input
                type="text"
                value={block.author}
                onChange={(e) =>
                  onUpdateBlock((b) => (b.type === 'quote' ? { ...b, author: e.target.value } : b))
                }
                placeholder="Author name (optional)"
                className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 text-xs outline-none focus:border-[#7c3aed]"
              />
            </label>
          </div>
        )}

        {block.type === 'cta' && (
          <div className="space-y-2.5">
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-neutral-600">Title</span>
              <input
                type="text"
                value={block.title}
                onChange={(e) =>
                  onUpdateBlock((b) => (b.type === 'cta' ? { ...b, title: e.target.value } : b))
                }
                className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 text-sm font-semibold outline-none focus:border-[#7c3aed]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-neutral-600">Description</span>
              <textarea
                rows={2}
                value={block.description}
                onChange={(e) =>
                  onUpdateBlock((b) =>
                    b.type === 'cta' ? { ...b, description: e.target.value } : b,
                  )
                }
                className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 text-xs outline-none focus:border-[#7c3aed] resize-y"
              />
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-neutral-600">Button Label</span>
                <input
                  type="text"
                  value={block.buttonLabel}
                  onChange={(e) =>
                    onUpdateBlock((b) =>
                      b.type === 'cta' ? { ...b, buttonLabel: e.target.value } : b,
                    )
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 text-xs outline-none focus:border-[#7c3aed]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-neutral-600">Button URL</span>
                <input
                  type="text"
                  value={block.buttonUrl}
                  onChange={(e) =>
                    onUpdateBlock((b) =>
                      b.type === 'cta' ? { ...b, buttonUrl: e.target.value } : b,
                    )
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 text-xs outline-none focus:border-[#7c3aed]"
                />
              </label>
            </div>
          </div>
        )}

        {block.type === 'html' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-neutral-600">HTML Content</span>
              {onPickImage && (
                <button
                  type="button"
                  onClick={() => onPickImage({ kind: 'html-block', blockId: block.id })}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#7c3aed]/10 text-[#7c3aed] text-[11px] font-semibold hover:bg-[#7c3aed]/20 cursor-pointer"
                >
                  <ImageIcon className="w-3 h-3" />
                  <span>Insert Image</span>
                </button>
              )}
            </div>
            <textarea
              rows={6}
              value={block.html}
              onChange={(e) =>
                onUpdateBlock((b) => (b.type === 'html' ? { ...b, html: e.target.value } : b))
              }
              className="w-full px-3 py-2 rounded-xl border border-neutral-200 font-mono text-xs outline-none focus:border-[#7c3aed] resize-y"
            />
          </div>
        )}

        {block.type === 'columns' && (
          <div className="space-y-3">
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-neutral-600">Grid Heading</span>
              <input
                type="text"
                value={block.heading}
                onChange={(e) =>
                  onUpdateBlock((b) =>
                    b.type === 'columns' ? { ...b, heading: e.target.value } : b,
                  )
                }
                placeholder="Optional grid heading"
                className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 text-sm font-semibold outline-none focus:border-[#7c3aed]"
              />
            </label>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {block.items.map((item, idx) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-neutral-200 bg-neutral-50/60 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-neutral-700">Card {idx + 1}</span>
                    {onPickImage && (
                      <button
                        type="button"
                        onClick={() =>
                          onPickImage({ kind: 'grid-cell', blockId: block.id, cellId: item.id })
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white border border-neutral-200 text-[10px] font-semibold text-[#7c3aed] hover:bg-neutral-50 cursor-pointer"
                      >
                        <ImageIcon className="w-3 h-3" />
                        <span>{item.imageUrl ? 'Change Image' : 'Add Image'}</span>
                      </button>
                    )}
                  </div>
                  {item.imageUrl && (
                    <div className="flex items-center gap-2">
                      <img
                        src={item.imageUrl}
                        alt={item.alt || `Card ${idx + 1}`}
                        width={48}
                        height={48}
                        decoding="async"
                        className="w-12 h-12 rounded-lg object-cover border border-neutral-200 shrink-0"
                      />
                      <input
                        type="text"
                        value={item.imageUrl}
                        onChange={(e) =>
                          onUpdateBlock((b) =>
                            b.type === 'columns'
                              ? {
                                  ...b,
                                  items: b.items.map((it) =>
                                    it.id === item.id ? { ...it, imageUrl: e.target.value } : it,
                                  ),
                                }
                              : b,
                          )
                        }
                        placeholder="Image URL"
                        className="flex-1 min-w-0 px-2 py-1 rounded-md border border-neutral-200 bg-white text-[11px] outline-none focus:border-[#7c3aed]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateBlock((b) =>
                            b.type === 'columns'
                              ? {
                                  ...b,
                                  items: b.items.map((it) =>
                                    it.id === item.id ? { ...it, imageUrl: '' } : it,
                                  ),
                                }
                              : b,
                          )
                        }
                        title="Remove image"
                        className="p-1 rounded-md text-neutral-400 hover:text-red-600 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                  <input
                    type="text"
                    value={item.title}
                    onChange={(e) =>
                      onUpdateBlock((b) =>
                        b.type === 'columns'
                          ? {
                              ...b,
                              items: b.items.map((it) =>
                                it.id === item.id ? { ...it, title: e.target.value } : it,
                              ),
                            }
                          : b,
                      )
                    }
                    placeholder="Title"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs font-semibold outline-none focus:border-[#7c3aed]"
                  />
                  <textarea
                    rows={2}
                    value={item.body}
                    onChange={(e) =>
                      onUpdateBlock((b) =>
                        b.type === 'columns'
                          ? {
                              ...b,
                              items: b.items.map((it) =>
                                it.id === item.id ? { ...it, body: e.target.value } : it,
                              ),
                            }
                          : b,
                      )
                    }
                    placeholder="Body text..."
                    className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs outline-none focus:border-[#7c3aed] resize-y"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {block.type === 'gallery' && (
          <div className="space-y-3">
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-neutral-600">Gallery Heading</span>
              <input
                type="text"
                value={block.heading}
                onChange={(e) =>
                  onUpdateBlock((b) =>
                    b.type === 'gallery' ? { ...b, heading: e.target.value } : b,
                  )
                }
                placeholder="Optional gallery heading"
                className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 text-sm font-semibold outline-none focus:border-[#7c3aed]"
              />
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {block.items.map((item, idx) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-neutral-200 bg-neutral-50/60 p-3 space-y-2"
                >
                  <div className="flex items-center gap-2.5">
                    {item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt={item.alt || `Gallery image ${idx + 1}`}
                        width={64}
                        height={48}
                        decoding="async"
                        className="w-16 h-12 rounded-lg object-cover border border-neutral-200 shrink-0"
                      />
                    ) : (
                      <div className="w-16 h-12 rounded-lg border border-dashed border-neutral-300 bg-white flex items-center justify-center text-neutral-400 shrink-0">
                        <ImageIcon className="w-4 h-4" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0 space-y-1">
                      {onPickImage && (
                        <button
                          type="button"
                          onClick={() =>
                            onPickImage({ kind: 'gallery-item', blockId: block.id, itemId: item.id })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#7c3aed] text-white text-[10px] font-semibold hover:bg-[#6d28d9] cursor-pointer"
                        >
                          <ImageIcon className="w-3 h-3" />
                          <span>{item.imageUrl ? 'Change' : 'Choose'}</span>
                        </button>
                      )}
                      <input
                        type="text"
                        value={item.imageUrl}
                        onChange={(e) =>
                          onUpdateBlock((b) =>
                            b.type === 'gallery'
                              ? {
                                  ...b,
                                  items: b.items.map((it) =>
                                    it.id === item.id ? { ...it, imageUrl: e.target.value } : it,
                                  ),
                                }
                              : b,
                          )
                        }
                        placeholder="Image URL"
                        className="w-full px-2 py-1 rounded-md border border-neutral-200 bg-white text-[11px] outline-none focus:border-[#7c3aed]"
                      />
                    </div>
                  </div>
                  <input
                    type="text"
                    value={item.caption}
                    onChange={(e) =>
                      onUpdateBlock((b) =>
                        b.type === 'gallery'
                          ? {
                              ...b,
                              items: b.items.map((it) =>
                                it.id === item.id ? { ...it, caption: e.target.value } : it,
                              ),
                            }
                          : b,
                      )
                    }
                    placeholder="Caption (optional)"
                    className="w-full px-2.5 py-1 rounded-md border border-neutral-200 bg-white text-[11px] outline-none focus:border-[#7c3aed]"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {block.type === 'code' && (
          <div className="space-y-2.5">
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-neutral-600">Title</span>
              <input
                type="text"
                value={block.title || ''}
                onChange={(e) =>
                  onUpdateBlock((b) => (b.type === 'code' ? { ...b, title: e.target.value } : b))
                }
                placeholder="Snippet title (optional)"
                className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 text-xs outline-none focus:border-[#7c3aed]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-neutral-600">Code</span>
              <textarea
                rows={6}
                value={block.code}
                onChange={(e) =>
                  onUpdateBlock((b) => (b.type === 'code' ? { ...b, code: e.target.value } : b))
                }
                className="w-full px-3 py-2 rounded-xl border border-neutral-200 font-mono text-xs outline-none focus:border-[#7c3aed] resize-y"
              />
            </label>
          </div>
        )}

        {block.type === 'prompt' && (
          <div className="space-y-2.5">
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-neutral-600">Title</span>
              <input
                type="text"
                value={block.title}
                onChange={(e) =>
                  onUpdateBlock((b) => (b.type === 'prompt' ? { ...b, title: e.target.value } : b))
                }
                className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 text-sm font-semibold outline-none focus:border-[#7c3aed]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-neutral-600">Description</span>
              <input
                type="text"
                value={block.description}
                onChange={(e) =>
                  onUpdateBlock((b) =>
                    b.type === 'prompt' ? { ...b, description: e.target.value } : b,
                  )
                }
                className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 text-xs outline-none focus:border-[#7c3aed]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-neutral-600">Prompt Text</span>
              <textarea
                rows={4}
                value={block.prompt}
                onChange={(e) =>
                  onUpdateBlock((b) => (b.type === 'prompt' ? { ...b, prompt: e.target.value } : b))
                }
                className="w-full px-3 py-2 rounded-xl border border-neutral-200 font-mono text-xs outline-none focus:border-[#7c3aed] resize-y"
              />
            </label>
          </div>
        )}

        {block.type === 'faq' && (
          <div className="space-y-2.5">
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-neutral-600">FAQ Heading</span>
              <input
                type="text"
                value={block.heading}
                onChange={(e) =>
                  onUpdateBlock((b) => (b.type === 'faq' ? { ...b, heading: e.target.value } : b))
                }
                className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 text-sm font-semibold outline-none focus:border-[#7c3aed]"
              />
            </label>
            <div className="space-y-2">
              {block.items.map((item, idx) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-neutral-200 bg-neutral-50/60 p-3 space-y-1.5"
                >
                  <input
                    type="text"
                    value={item.question}
                    onChange={(e) =>
                      onUpdateBlock((b) =>
                        b.type === 'faq'
                          ? {
                              ...b,
                              items: b.items.map((it) =>
                                it.id === item.id ? { ...it, question: e.target.value } : it,
                              ),
                            }
                          : b,
                      )
                    }
                    placeholder={`Question ${idx + 1}`}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs font-semibold outline-none focus:border-[#7c3aed]"
                  />
                  <textarea
                    rows={2}
                    value={item.answer}
                    onChange={(e) =>
                      onUpdateBlock((b) =>
                        b.type === 'faq'
                          ? {
                              ...b,
                              items: b.items.map((it) =>
                                it.id === item.id ? { ...it, answer: e.target.value } : it,
                              ),
                            }
                          : b,
                      )
                    }
                    placeholder="Answer..."
                    className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs outline-none focus:border-[#7c3aed] resize-y"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {block.type === 'table' && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-neutral-600">Table Heading</span>
                <input
                  type="text"
                  value={block.heading}
                  onChange={(e) =>
                    onUpdateBlock((b) =>
                      b.type === 'table' ? { ...b, heading: e.target.value } : b,
                    )
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 text-sm font-semibold outline-none focus:border-[#7c3aed]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-neutral-600">Caption</span>
                <input
                  type="text"
                  value={block.caption}
                  onChange={(e) =>
                    onUpdateBlock((b) =>
                      b.type === 'table' ? { ...b, caption: e.target.value } : b,
                    )
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 text-xs outline-none focus:border-[#7c3aed]"
                />
              </label>
            </div>
            <div className="overflow-x-auto rounded-xl border border-neutral-200">
              <table className="w-full text-xs">
                <thead className="bg-neutral-50 border-b border-neutral-200">
                  <tr>
                    {block.columns.map((col) => (
                      <th key={col.id} className="p-1.5">
                        <input
                          type="text"
                          value={col.label}
                          onChange={(e) =>
                            onUpdateBlock((b) =>
                              b.type === 'table'
                                ? {
                                    ...b,
                                    columns: b.columns.map((c) =>
                                      c.id === col.id ? { ...c, label: e.target.value } : c,
                                    ),
                                  }
                                : b,
                            )
                          }
                          className="w-full min-w-[90px] px-2 py-1 rounded border border-neutral-200 bg-white font-semibold outline-none focus:border-[#7c3aed]"
                        />
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {block.rows.map((row) => (
                    <tr key={row.id}>
                      {block.columns.map((col, ci) => (
                        <td key={col.id} className="p-1.5">
                          <input
                            type="text"
                            value={row.cells[ci] || ''}
                            onChange={(e) =>
                              onUpdateBlock((b) =>
                                b.type === 'table'
                                  ? {
                                      ...b,
                                      rows: b.rows.map((r) =>
                                        r.id === row.id
                                          ? {
                                              ...r,
                                              cells: block.columns.map((_, idx) =>
                                                idx === ci ? e.target.value : r.cells[idx] || '',
                                              ),
                                            }
                                          : r,
                                      ),
                                    }
                                  : b,
                              )
                            }
                            className="w-full min-w-[90px] px-2 py-1 rounded border border-neutral-200 bg-white outline-none focus:border-[#7c3aed]"
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    );
  }

  const hasImg = blockHasImage(block);

  return (
    <div
      className="group/blk relative rounded-xl -mx-2 px-2 py-1 transition-all hover:bg-[#7c3aed]/[0.03] hover:ring-1 hover:ring-[#7c3aed]/35 cursor-pointer"
      onClick={(e) => {
        // Don't hijack clicks on interactive links/buttons inside rendered blocks
        const target = e.target as HTMLElement | null;
        if (target?.closest('a, button, input, textarea, select, summary')) return;
        onStartEdit();
      }}
    >
      <div className="opacity-0 group-hover/blk:opacity-100 focus-within:opacity-100 transition-opacity absolute top-1.5 right-2 z-20 flex items-center gap-1">
        {(block.type === 'image' || block.type === 'image_text') && onPickImage && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPickImage({ kind: 'block', blockId: block.id });
            }}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-neutral-200 text-neutral-900 text-[10px] font-semibold shadow-sm hover:border-[#7c3aed]/50 cursor-pointer"
          >
            <ImageIcon className="w-3 h-3 text-[#7c3aed]" />
            <span>Change Image</span>
          </button>
        )}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onStartEdit();
          }}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#7c3aed] text-white text-[10px] font-semibold shadow-sm hover:bg-[#6d28d9] cursor-pointer"
        >
          <Pencil className="w-3 h-3" />
          <span>{hasImg ? 'Edit / Image' : 'Edit Text'}</span>
        </button>
      </div>
      <div className="pointer-events-auto">{rendered}</div>
    </div>
  );
}
