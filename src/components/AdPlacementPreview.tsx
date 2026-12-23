import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  GripVertical,
  Layers,
  Megaphone,
  Monitor,
  Pencil,
  Plus,
  Smartphone,
  Tablet,
  Trash2,
} from 'lucide-react';
import { AdBlockView, AdUnitRenderer, usePublicAds } from './AdSlotView.tsx';
import {
  PreviewEditableBlock,
  PreviewEditableCover,
  PreviewEditableText,
  type PreviewImageTarget,
} from './PreviewInlineEditor.tsx';
import { renderPostBlock } from './RichContent.tsx';
import {
  createHeadingIdFactory,
  getCoverAspectClass,
  getCoverSizeClass,
  normalizePageStyle,
  type AdPostBlock,
  type PostBlock,
  type PostDocumentV2,
} from '../lib/postBlocks.ts';
import type { AdUnitSummaryItem } from '../types/ads.ts';

function getSafeCoverRoundedClass(rounded?: 'none' | 'md' | 'xl' | '2xl'): string {
  if (rounded === 'none') return 'rounded-none';
  if (rounded === 'md') return 'rounded-md';
  if (rounded === '2xl') return 'rounded-2xl';
  return 'rounded-xl';
}

export interface AdPlacementPreviewProps {
  kind: 'post' | 'page';
  title: string;
  subtitle?: string;
  categoryLabel?: string;
  coverImage?: string;
  coverAlt?: string;
  coverSize?: 'sm' | 'md' | 'lg' | 'full';
  doc: PostDocumentV2;
  adUnits: AdUnitSummaryItem[];
  onReorderBlocks: (fromIndex: number, toIndex: number) => void;
  onToggleBlockHidden: (blockId: string) => void;
  onToggleAllAds: () => void;
  onToggleAutoAds: () => void;
  onInsertAdBlockAt?: (insertIndex: number) => void;
  onChangeAdUnitKey?: (blockId: string, adUnitKey: string) => void;
  onRemoveBlock?: (blockId: string) => void;
  onPreviewDeviceChange?: (device: 'desktop' | 'tablet' | 'mobile') => void;
  previewDevice?: 'desktop' | 'tablet' | 'mobile';
  extraFooter?: React.ReactNode;
  onUpdateTitle?: (next: string) => void;
  onUpdateSubtitle?: (next: string) => void;
  onUpdateCategory?: (next: string) => void;
  onUpdateCoverImage?: (next: string) => void;
  onUpdateCoverAlt?: (next: string) => void;
  onUpdateBlock?: (blockId: string, updater: (b: PostBlock) => PostBlock) => void;
  onPickImage?: (target: PreviewImageTarget) => void;
}

/**
 * Interactive visual preview showing exactly where auto top/bottom ads
 * and draggable inline ad blocks will appear on a post or page before publishing.
 * Always runs in sandboxed, non-tracking preview mode.
 */
export function AdPlacementPreview({
  kind,
  title,
  subtitle,
  categoryLabel,
  coverImage,
  coverAlt,
  coverSize,
  doc,
  adUnits,
  onReorderBlocks,
  onToggleBlockHidden,
  onToggleAllAds,
  onToggleAutoAds,
  onInsertAdBlockAt,
  onChangeAdUnitKey,
  onRemoveBlock,
  onPreviewDeviceChange,
  previewDevice: controlledDevice,
  extraFooter,
  onUpdateTitle,
  onUpdateSubtitle,
  onUpdateCategory,
  onUpdateCoverImage,
  onUpdateCoverAlt,
  onUpdateBlock,
  onPickImage,
}: AdPlacementPreviewProps) {
  const [internalDevice, setInternalDevice] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const device = controlledDevice ?? internalDevice;
  const setDevice = (next: 'desktop' | 'tablet' | 'mobile') => {
    setInternalDevice(next);
    onPreviewDeviceChange?.(next);
  };

  const canInlineEdit = Boolean(
    onUpdateTitle || onUpdateSubtitle || onUpdateCategory || onUpdateCoverImage || onUpdateBlock,
  );
  const [inlineEditEnabled, setInlineEditEnabled] = useState(true);
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
  const effectiveInlineEdit = canInlineEdit && inlineEditEnabled;

  const [showGuides, setShowGuides] = useState(true);
  const [showHiddenAds, setShowHiddenAds] = useState(true);
  const [dragFromIndex, setDragFromIndex] = useState<number | null>(null);
  const [dropSlotIndex, setDropSlotIndex] = useState<number | null>(null);

  const { ads: publicAds } = usePublicAds();

  const allAdsEnabled = doc.meta?.showAds !== false;
  const autoAdsEnabled = allAdsEnabled && doc.meta?.showAutoAds !== false;

  const ps = normalizePageStyle(doc.pageStyle);
  const nextHeadingId = createHeadingIdFactory();

  const autoTopUnits = useMemo(
    () => adUnits.filter((u) => u.placement === 'post_top' && u.enabled),
    [adUnits],
  );
  const autoBottomUnits = useMemo(
    () => adUnits.filter((u) => u.placement === 'post_bottom' && u.enabled),
    [adUnits],
  );

  const inlineAdStats = useMemo(() => {
    let active = 0;
    let hidden = 0;
    let unassigned = 0;
    for (const blk of doc.blocks) {
      if (blk.type !== 'ad') continue;
      if (blk.hidden) hidden++;
      else if (!blk.adUnitKey) unassigned++;
      else active++;
    }
    return { active, hidden, unassigned, total: active + hidden + unassigned };
  }, [doc.blocks]);

  const matchesPreviewDevice = (target?: string) => {
    if (!target || target === 'all') return true;
    if (device === 'mobile') return target === 'mobile';
    return target === 'desktop';
  };

  const previewBgClass =
    ps.pageBg === 'warm' ? 'bg-[#fff9f6]' : ps.pageBg === 'soft' ? 'bg-neutral-50' : 'bg-white';

  const previewContainerClass =
    ps.containerWidth === 'narrow'
      ? 'max-w-2xl'
      : ps.containerWidth === 'wide'
        ? 'max-w-5xl'
        : ps.containerWidth === 'full'
          ? 'max-w-full'
          : 'max-w-3xl';

  const deviceWrapClass =
    device === 'mobile'
      ? 'max-w-[390px] mx-auto border-x border-neutral-200 shadow-sm'
      : device === 'tablet'
        ? 'max-w-[768px] mx-auto border-x border-neutral-200 shadow-sm'
        : 'w-full';

  const effectiveCoverSize = coverSize || ps.coverSize || 'md';
  const coverRoundedClass = getSafeCoverRoundedClass(ps.coverRounded);

  // Build ordered list keeping original indices in doc.blocks so drag-and-drop stays exact.
  const entries = doc.blocks
    .map((block, originalIndex) => ({ block, originalIndex }))
    .filter(({ block }) => {
      if (block.type === 'ad') {
        if (block.hidden && !showHiddenAds) return false;
        return true;
      }
      return !block.hidden;
    });

  const handleDropAtPosition = (targetOriginalInsertPos: number) => {
    if (dragFromIndex === null) return;
    // Convert insertion slot (before targetOriginalInsertPos) into splice target index
    const dest =
      dragFromIndex < targetOriginalInsertPos
        ? Math.max(0, targetOriginalInsertPos - 1)
        : targetOriginalInsertPos;
    if (dest !== dragFromIndex) {
      onReorderBlocks(dragFromIndex, dest);
    }
    setDragFromIndex(null);
    setDropSlotIndex(null);
  };

  const renderDropRail = (slotOriginalIndex: number, label = 'Drop ad block here') => {
    const isDragging = dragFromIndex !== null;
    const isHovered = dropSlotIndex === slotOriginalIndex;

    if (!isDragging && (!showGuides || !onInsertAdBlockAt)) {
      return null;
    }

    return (
      <div
        key={`drop-${slotOriginalIndex}`}
        onDragOver={(e) => {
          if (dragFromIndex === null) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          if (dropSlotIndex !== slotOriginalIndex) setDropSlotIndex(slotOriginalIndex);
        }}
        onDragLeave={() => {
          if (dropSlotIndex === slotOriginalIndex) setDropSlotIndex(null);
        }}
        onDrop={(e) => {
          e.preventDefault();
          handleDropAtPosition(slotOriginalIndex);
        }}
        className={`relative flex items-center justify-center transition-all ${
          isDragging
            ? isHovered
              ? 'my-2 h-11 rounded-xl border-2 border-dashed border-[#7c3aed] bg-[#7c3aed]/10'
              : 'my-1.5 h-7 rounded-xl border border-dashed border-[#7c3aed]/40 bg-[#7c3aed]/[0.03]'
            : 'group my-0.5 h-5'
        }`}
      >
        {isDragging ? (
          <span className="text-[11px] font-semibold text-[#7c3aed] pointer-events-none">
            {isHovered ? `Release to place ad block here` : label}
          </span>
        ) : (
          onInsertAdBlockAt && (
            <button
              type="button"
              onClick={() => onInsertAdBlockAt(slotOriginalIndex)}
              className="opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-300 text-[10px] font-semibold text-amber-900 shadow-xs cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>Insert ad slot here</span>
            </button>
          )
        )}
      </div>
    );
  };

  const renderAutoZone = (placement: 'post_top' | 'post_bottom') => {
    const units = placement === 'post_top' ? autoTopUnits : autoBottomUnits;
    const zoneLabel = placement === 'post_top' ? 'Auto Top Ad Zone' : 'Auto Bottom Ad Zone';

    if (!showGuides && (!autoAdsEnabled || units.length === 0)) {
      return null;
    }

    if (!autoAdsEnabled) {
      return (
        <div className="rounded-xl border border-dashed border-neutral-300 bg-neutral-100/70 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-500">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <Megaphone className="w-3.5 h-3.5" />
            <span>{zoneLabel}</span>
          </span>
          <span>
            {!allAdsEnabled ? 'Blocked — All Ads are OFF for this ' + kind : 'Hidden on this ' + kind}
          </span>
        </div>
      );
    }

    if (units.length === 0) {
      return (
        <div className="rounded-xl border border-dashed border-neutral-200 bg-neutral-50/70 px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-600">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Megaphone className="w-3 h-3" />
            <span>{zoneLabel}</span>
          </span>
          <span>No enabled {placement === 'post_top' ? 'Top' : 'Bottom'} auto ad unit in Ads Manager</span>
        </div>
      );
    }

    return (
      <div className="rounded-2xl border-2 border-dashed border-sky-300 bg-sky-50/40 p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1.5 font-bold text-sky-900">
            <Megaphone className="w-3.5 h-3.5" />
            <span>{zoneLabel}</span>
            <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 text-[10px]">
              Automatic ({units.length})
            </span>
          </span>
          <span className="text-sky-700/80 text-[10px]">
            Managed in Ads Manager · Always renders {placement === 'post_top' ? 'above' : 'below'} content
          </span>
        </div>
        <div className="space-y-3">
          {units.map((u) => {
            const liveUnit = publicAds.find((p) => p.key === u.key);
            const deviceMatch = matchesPreviewDevice(u.deviceTarget);
            return (
              <div
                key={u.id}
                className={`rounded-xl border bg-white p-2.5 ${
                  deviceMatch ? 'border-sky-200' : 'border-amber-200 opacity-70'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5 mb-2 text-[10px]">
                  <span className="font-semibold text-neutral-800">
                    {u.name} <span className="font-mono text-neutral-500">({u.key})</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    {!deviceMatch && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                        Hidden on {device === 'mobile' ? 'Mobile' : 'Desktop/Tablet'} ({u.deviceTarget} only)
                      </span>
                    )}
                    {!u.hasCode && (
                      <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-700 font-semibold">
                        No ad code yet
                      </span>
                    )}
                  </div>
                </div>
                {liveUnit && liveUnit.code.trim() ? (
                  <AdUnitRenderer unit={liveUnit} forceSandbox ignoreDeviceTarget />
                ) : (
                  <div className="rounded-lg bg-neutral-50 border border-dashed border-neutral-200 px-3 py-4 text-center text-[11px] text-neutral-500">
                    Placeholder for <span className="font-mono font-semibold">{u.key}</span> (no live code loaded yet)
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderDraggableAdBlock = (block: AdPostBlock, originalIndex: number) => {
    const unitMeta = block.adUnitKey ? adUnits.find((u) => u.key === block.adUnitKey) || null : null;
    const isBlockedByAllAds = !allAdsEnabled;
    const isHidden = Boolean(block.hidden);
    const isPaused = Boolean(unitMeta && !unitMeta.enabled);
    const isMissingUnit = Boolean(block.adUnitKey && !unitMeta);
    const isEmptyCode = Boolean(unitMeta && !unitMeta.hasCode);
    const deviceMatch = unitMeta ? matchesPreviewDevice(unitMeta.deviceTarget) : true;
    const isDraggingThis = dragFromIndex === originalIndex;

    const statusBadge = isHidden
      ? { label: 'Hidden', cls: 'bg-neutral-200 text-neutral-700' }
      : isBlockedByAllAds
        ? { label: 'Blocked (All Ads OFF)', cls: 'bg-red-100 text-red-700' }
        : !block.adUnitKey
          ? { label: 'Unassigned', cls: 'bg-amber-100 text-amber-900' }
          : isMissingUnit
            ? { label: 'Deleted Unit', cls: 'bg-red-100 text-red-700' }
            : isPaused
              ? { label: 'Paused in Ads Manager', cls: 'bg-amber-100 text-amber-900' }
              : isEmptyCode
                ? { label: 'No Code Yet', cls: 'bg-amber-100 text-amber-900' }
                : !deviceMatch
                  ? { label: `${unitMeta?.deviceTarget} only`, cls: 'bg-amber-100 text-amber-900' }
                  : { label: 'Active', cls: 'bg-emerald-100 text-emerald-800' };

    const activeVisual =
      !isHidden && !isBlockedByAllAds && !isPaused && !isMissingUnit && !isEmptyCode && deviceMatch;

    return (
      <div
        key={block.id}
        draggable
        onDragStart={(e) => {
          setDragFromIndex(originalIndex);
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', String(originalIndex));
        }}
        onDragEnd={() => {
          setDragFromIndex(null);
          setDropSlotIndex(null);
        }}
        className={`rounded-2xl transition-all ${
          isDraggingThis
            ? 'opacity-40 ring-2 ring-[#7c3aed] scale-[0.99]'
            : showGuides
              ? activeVisual
                ? 'border-2 border-dashed border-amber-400 bg-amber-50/35 p-3'
                : 'border-2 border-dashed border-neutral-300 bg-neutral-100/70 p-3 opacity-85'
              : ''
        }`}
      >
        {showGuides && (
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <span
                title="Drag to reposition this ad block anywhere in the article"
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-white border border-amber-300 text-amber-900 font-semibold cursor-grab active:cursor-grabbing shrink-0"
              >
                <GripVertical className="w-3.5 h-3.5" />
                <span>Drag</span>
              </span>
              <span className="font-mono text-[10px] font-semibold text-neutral-500">
                #{originalIndex + 1}
              </span>
              <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${statusBadge.cls}`}>
                {statusBadge.label}
              </span>
              {onChangeAdUnitKey ? (
                <select
                  value={block.adUnitKey}
                  onChange={(e) => onChangeAdUnitKey(block.id, e.target.value)}
                  onMouseDown={(e) => e.stopPropagation()}
                  className="max-w-[200px] px-2 py-0.5 rounded-md border border-neutral-200 bg-white text-[11px] font-mono text-neutral-800 cursor-pointer"
                >
                  <option value="">— Select Ad Unit —</option>
                  {adUnits.map((u) => (
                    <option key={u.id} value={u.key}>
                      {u.name} ({u.key}){u.enabled ? '' : ' [Paused]'}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="font-mono text-[11px] text-neutral-700 truncate">
                  {block.adUnitKey || 'unassigned'}
                </span>
              )}
              {block.placementNote && (
                <span className="text-[10px] text-neutral-500 truncate">
                  · {block.placementNote}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                disabled={originalIndex === 0}
                onClick={() => onReorderBlocks(originalIndex, Math.max(0, originalIndex - 1))}
                title="Move ad block up"
                className="p-1 rounded-md bg-white border border-neutral-200 text-neutral-600 hover:bg-neutral-100 disabled:opacity-35 cursor-pointer"
              >
                <ArrowUp className="w-3 h-3" />
              </button>
              <button
                type="button"
                disabled={originalIndex >= doc.blocks.length - 1}
                onClick={() =>
                  onReorderBlocks(originalIndex, Math.min(doc.blocks.length - 1, originalIndex + 1))
                }
                title="Move ad block down"
                className="p-1 rounded-md bg-white border border-neutral-200 text-neutral-600 hover:bg-neutral-100 disabled:opacity-35 cursor-pointer"
              >
                <ArrowDown className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => onToggleBlockHidden(block.id)}
                title={isHidden ? 'Show this ad block' : 'Hide this ad block'}
                className={`p-1 rounded-md border cursor-pointer ${
                  isHidden
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                    : 'bg-white border-neutral-200 text-neutral-600 hover:bg-neutral-100'
                }`}
              >
                {isHidden ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
              </button>
              {onRemoveBlock && (
                <button
                  type="button"
                  onClick={() => onRemoveBlock(block.id)}
                  title="Remove ad block"
                  className="p-1 rounded-md bg-white border border-neutral-200 text-neutral-500 hover:text-red-600 hover:border-red-200 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        )}

        {isHidden || isBlockedByAllAds ? (
          showGuides ? (
            <div className="rounded-xl bg-white/80 border border-dashed border-neutral-300 px-3 py-4 text-center text-[11px] text-neutral-500">
              {isBlockedByAllAds
                ? `Will not display on public ${kind} because All Ads is turned OFF.`
                : `Hidden ad block — toggle the eye icon above to show it again.`}
            </div>
          ) : null
        ) : !deviceMatch ? (
          showGuides ? (
            <div className="rounded-xl bg-white/80 border border-dashed border-amber-300 px-3 py-4 text-center text-[11px] text-amber-800">
              Hidden on <strong>{device === 'mobile' ? 'Mobile' : 'Desktop/Tablet'}</strong> — targeted to{' '}
              <strong>{unitMeta?.deviceTarget}</strong> only in Ads Manager.
            </div>
          ) : null
        ) : (
          <AdBlockView block={block} preview={showGuides} forceSandbox />
        )}
      </div>
    );
  };

  return (
    <div className="rounded-2xl border border-neutral-200 overflow-hidden shadow-xs bg-neutral-100/60">
      {/* Control Toolbar */}
      <div className="bg-white border-b border-neutral-200 px-4 py-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-display font-bold text-neutral-950">
              <Layers className="w-4 h-4 text-[#7c3aed]" />
              <span>Visual Ad Placement Preview</span>
            </span>
            <span className="text-[11px] text-neutral-500">
              Auto Top: <strong>{autoAdsEnabled ? autoTopUnits.length : 0}</strong> · Inline Slots:{' '}
              <strong>{inlineAdStats.active}</strong> active
              {inlineAdStats.hidden > 0 ? `, ${inlineAdStats.hidden} hidden` : ''}
              {inlineAdStats.unassigned > 0 ? `, ${inlineAdStats.unassigned} unassigned` : ''} · Auto Bottom:{' '}
              <strong>{autoAdsEnabled ? autoBottomUnits.length : 0}</strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-neutral-200 bg-neutral-50 p-0.5">
              {([
                { id: 'desktop', label: 'Desktop', Icon: Monitor },
                { id: 'tablet', label: 'Tablet', Icon: Tablet },
                { id: 'mobile', label: 'Mobile', Icon: Smartphone },
              ] as const).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setDevice(id)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                    device === id
                      ? 'bg-neutral-950 text-white'
                      : 'text-neutral-600 hover:bg-neutral-200/70'
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  <span className="hidden sm:inline">{label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-100 text-[11px]">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onToggleAllAds}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-semibold cursor-pointer ${
                allAdsEnabled
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                  : 'bg-red-50 border-red-200 text-red-700 hover:bg-red-100'
              }`}
            >
              <Megaphone className="w-3 h-3" />
              <span>All Ads: {allAdsEnabled ? 'ON' : 'OFF'}</span>
            </button>
            <button
              type="button"
              disabled={!allAdsEnabled}
              onClick={onToggleAutoAds}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-semibold disabled:opacity-40 cursor-pointer ${
                autoAdsEnabled
                  ? 'bg-sky-50 border-sky-200 text-sky-900 hover:bg-sky-100'
                  : 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
              }`}
            >
              <span>Auto Top/Bottom: {autoAdsEnabled ? 'Shown' : 'Hidden'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowGuides((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-semibold cursor-pointer ${
                showGuides
                  ? 'bg-[#7c3aed]/10 border-[#7c3aed]/35 text-[#7c3aed]'
                  : 'bg-white border-neutral-200 text-neutral-600 hover:bg-neutral-50'
              }`}
            >
              <span>Placement Guides: {showGuides ? 'ON' : 'OFF'}</span>
            </button>
            {canInlineEdit && (
              <button
                type="button"
                onClick={() => {
                  setInlineEditEnabled((v) => !v);
                  setEditingBlockId(null);
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-semibold cursor-pointer ${
                  inlineEditEnabled
                    ? 'bg-neutral-950 border-neutral-950 text-white hover:bg-neutral-800'
                    : 'bg-white border-neutral-200 text-neutral-600 hover:bg-neutral-50'
                }`}
              >
                <Pencil className="w-3 h-3" />
                <span>Edit Text &amp; Images: {inlineEditEnabled ? 'ON' : 'OFF'}</span>
              </button>
            )}
            {inlineAdStats.hidden > 0 && (
              <button
                type="button"
                onClick={() => setShowHiddenAds((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-neutral-200 bg-white text-neutral-700 font-semibold hover:bg-neutral-50 cursor-pointer"
              >
                {showHiddenAds ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                <span>Hidden Ads: {showHiddenAds ? 'Shown' : 'Excluded'}</span>
              </button>
            )}
          </div>
          <span className="text-neutral-500">
            {effectiveInlineEdit
              ? 'Click any text or image to edit in place · Drag amber ad blocks to move them'
              : 'Drag any amber ad block to move it · Preview clicks & views are never tracked'}
          </span>
        </div>
      </div>

      {/* Rendered Preview Canvas */}
      <div className={deviceWrapClass}>
        <div
          style={{
            paddingTop: `${ps.topPadding}px`,
            paddingBottom: `${ps.bottomPadding}px`,
          }}
          className={`px-4 sm:px-8 ${previewBgClass}`}
        >
          <div className={`${previewContainerClass} mx-auto space-y-6`}>
            {/* Title / Header */}
            <header className="space-y-2 text-left">
              {(categoryLabel || (effectiveInlineEdit && onUpdateCategory)) && (
                <PreviewEditableText
                  as="div"
                  value={categoryLabel || ''}
                  placeholder="Add category..."
                  enabled={effectiveInlineEdit && Boolean(onUpdateCategory)}
                  ariaLabel="Category"
                  onChange={(next) => onUpdateCategory?.(next)}
                  className="text-xs font-bold uppercase tracking-wider text-[#7c3aed]"
                />
              )}
              <PreviewEditableText
                as="h1"
                value={title}
                placeholder={kind === 'post' ? 'Untitled Post' : 'Untitled Page'}
                enabled={effectiveInlineEdit && Boolean(onUpdateTitle)}
                ariaLabel={kind === 'post' ? 'Post title' : 'Page title'}
                onChange={(next) => onUpdateTitle?.(next)}
                className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-neutral-950"
              />
              {(subtitle || (effectiveInlineEdit && onUpdateSubtitle)) && (
                <PreviewEditableText
                  as="p"
                  multiline
                  value={subtitle || ''}
                  placeholder={kind === 'post' ? 'Add short excerpt...' : 'Add page subtitle...'}
                  enabled={effectiveInlineEdit && Boolean(onUpdateSubtitle)}
                  ariaLabel={kind === 'post' ? 'Post excerpt' : 'Page subtitle'}
                  onChange={(next) => onUpdateSubtitle?.(next)}
                  className="text-sm sm:text-base text-neutral-600 leading-relaxed"
                />
              )}
            </header>

            {ps.showCover && (
              <PreviewEditableCover
                coverImage={coverImage}
                coverAlt={coverAlt}
                title={title}
                sizeClass={getCoverSizeClass(effectiveCoverSize)}
                roundedClass={coverRoundedClass}
                aspectClass={getCoverAspectClass(ps.coverAspect)}
                enabled={effectiveInlineEdit}
                onPickCoverImage={onPickImage ? () => onPickImage({ kind: 'cover' }) : undefined}
                onUpdateCoverImage={onUpdateCoverImage}
                onUpdateCoverAlt={onUpdateCoverAlt}
              />
            )}

            {/* Auto Top Ad Placement */}
            {renderAutoZone('post_top')}

            {/* Ordered Blocks Stream with Drag-and-Drop Rails */}
            <div className="flex flex-col w-full min-w-0">
              {renderDropRail(0, 'Drop ad block at top of content')}

              {entries.length === 0 ? (
                <div className="rounded-xl border border-dashed border-neutral-300 bg-neutral-50 px-5 py-8 text-center text-xs text-neutral-500">
                  No visible content or ad blocks yet. Add a text section or ad slot to preview placements.
                </div>
              ) : (
                entries.map(({ block, originalIndex }) => (
                  <React.Fragment key={block.id}>
                    <div className={block.type === 'ad' ? 'my-2' : 'my-1.5'}>
                      {block.type === 'ad' ? (
                        renderDraggableAdBlock(block, originalIndex)
                      ) : (
                        <PreviewEditableBlock
                          block={block}
                          enabled={effectiveInlineEdit && Boolean(onUpdateBlock)}
                          isEditing={editingBlockId === block.id}
                          rendered={renderPostBlock(block, nextHeadingId, true)}
                          onStartEdit={() => setEditingBlockId(block.id)}
                          onStopEdit={() => setEditingBlockId(null)}
                          onUpdateBlock={(updater) => onUpdateBlock?.(block.id, updater)}
                          onPickImage={onPickImage}
                        />
                      )}
                    </div>
                    {renderDropRail(originalIndex + 1, 'Drop ad block here')}
                  </React.Fragment>
                ))
              )}
            </div>

            {/* Auto Bottom Ad Placement */}
            {renderAutoZone('post_bottom')}

            {extraFooter}
          </div>
        </div>
      </div>
    </div>
  );
}
