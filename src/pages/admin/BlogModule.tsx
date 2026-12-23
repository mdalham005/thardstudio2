import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Bold,
  CalendarClock,
  CheckCircle2,
  Clock,
  Code,
  Code2,
  Columns2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  GripVertical,
  Heading2,
  Heading3,
  HelpCircle,
  Image as ImageIcon,
  Images,
  Italic,
  LayoutGrid,
  LayoutTemplate,
  Link2,
  List,
  ListOrdered,
  Loader2,
  Megaphone,
  Minus,
  Monitor,
  MousePointerClick,
  Pencil,
  Pilcrow,
  Plus,
  Quote,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Square,
  Table2,
  Tablet,
  Tag,
  Trash2,
  Type,
  Underline,
  Upload,
  X,
} from 'lucide-react';
import { AdPlacementPreview } from '../../components/AdPlacementPreview.tsx';
import { AdBlockView } from '../../components/AdSlotView.tsx';
import { CategorySelect, emitCategoriesUpdated } from '../../components/CategorySelect.tsx';
import { CodeBlockView, PromptBlockView } from '../../components/CopyableBlocks.tsx';
import {
  PreviewEditableBlock,
  PreviewEditableCover,
  PreviewEditableText,
} from '../../components/PreviewInlineEditor.tsx';
import { ResilientImage } from '../../components/ResilientImage.tsx';
import { renderPostBlock, RichMarkdown } from '../../components/RichContent.tsx';
import { useAuth } from '../../lib/authContext.tsx';
import {
  type BlockSpacingStyle,
  CODE_LANGUAGE_OPTIONS,
  type CodeLanguage,
  convertContentToDocument,
  createBlockId,
  createHeadingIdFactory,
  DEFAULT_BLOCK_STYLE,
  DEFAULT_PAGE_STYLE,
  DEFAULT_POST_META,
  extractContentHeadings,
  extractPlainSummary,
  extractPostMeta,
  getCoverAspectClass,
  getCoverSizeClass,
  type GridColumnItem,
  makeDefaultBlock,
  makeDefaultGridCell,
  normalizePostMeta,
  type PostBlock,
  type PostDocumentV2,
  type PostPageStyle,
  type PostSeoMeta,
  serializePostDocument,
} from '../../lib/postBlocks.ts';
import { AppDownloadButtons } from '../../components/AppsShowcaseSection.tsx';
import { DynamicIcon } from '../../components/Icons.tsx';
import { renderSafeHtmlToReact, stripHtmlTags } from '../../lib/safeHtml.ts';
import type { AdUnitSummaryItem } from '../../types/ads.ts';
import type { AppItem, AuthorOption, BlogPost, CustomPage } from '../../types/cms.ts';
import type { ImportedPostDraft } from '../../lib/postImport.ts';
import { InternalLinkAssistantPanel } from '../../components/InternalLinkAssistantPanel.tsx';
import { BlogImportModal } from './BlogImportModal.tsx';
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

function defaultTomorrowScheduleInput(): string {
  const tomorrow = new Date(Date.now() + 24 * 3_600_000);
  tomorrow.setHours(9, 0, 0, 0);
  return toLocalDatetimeInput(tomorrow.toISOString());
}

const BG_PRESETS = [
  { label: 'None', value: 'transparent' },
  { label: 'White', value: '#ffffff' },
  { label: 'Warm', value: '#fff9f6' },
  { label: 'Peach', value: '#fff0ea' },
  { label: 'Violet', value: '#f5f3ff' },
  { label: 'Dark', value: '#111827' },
];

const BLOCK_TYPE_META: Record<PostBlock['type'], { label: string; badge: string }> = {
  text: { label: 'Text Section', badge: 'Text' },
  image: { label: 'Image Block', badge: 'Image' },
  image_text: { label: 'Image + Text', badge: 'Split / Stack' },
  columns: { label: 'Columns & Rows Grid', badge: 'Cols & Rows' },
  faq: { label: 'FAQ Accordion', badge: 'FAQ' },
  table: { label: 'Comparison Table', badge: 'Table' },
  gallery: { label: 'Image Gallery', badge: 'Gallery' },
  code: { label: 'Code Block', badge: 'Code' },
  prompt: { label: 'Prompt Block', badge: 'Prompt' },
  html: { label: 'HTML / Blogger Post Block', badge: 'HTML' },
  quote: { label: 'Quote Callout', badge: 'Quote' },
  cta: { label: 'Button / CTA', badge: 'Action' },
  ad: { label: 'Ad Slot (Ads Manager)', badge: 'Ad Slot' },
  divider: { label: 'Divider / Spacer', badge: 'Space' },
};

const PRESET_LABELS = [
  'Guide',
  'Tutorial',
  'Case Study',
  'Release Notes',
  'Product Design',
  'Engineering',
  'Android',
  'iOS',
];

export function BlogModule({
  initialPageId,
  onClearInitialPage,
  initialEditingPostId,
  onClearInitialEditingPost,
}: {
  initialPageId?: number | null;
  onClearInitialPage?: () => void;
  initialEditingPostId?: number | null;
  onClearInitialEditingPost?: () => void;
}) {
  const { authFetch, user } = useAuth();
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [pages, setPages] = useState<CustomPage[]>([]);
  const [apps, setApps] = useState<AppItem[]>([]);
  const [authors, setAuthors] = useState<AuthorOption[]>([]);
  const [adUnits, setAdUnits] = useState<AdUnitSummaryItem[]>([]);
  const [filterPage, setFilterPage] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'published' | 'draft' | 'scheduled' | 'archived'>('all');
  const [adminSearch, setAdminSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [confirmDeleteBlockId, setConfirmDeleteBlockId] = useState<string | null>(null);
  const [dragBlockIndex, setDragBlockIndex] = useState<number | null>(null);
  const [dragOverBlockIndex, setDragOverBlockIndex] = useState<number | null>(null);
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [previewAdMode, setPreviewAdMode] = useState(true);
  const [readerInlineEdit, setReaderInlineEdit] = useState(true);
  const [readerEditingBlockId, setReaderEditingBlockId] = useState<string | null>(null);
  const [seoAssisting, setSeoAssisting] = useState(false);
  const [seoAssistNote, setSeoAssistNote] = useState<string | null>(null);
  const [altGeneratingKey, setAltGeneratingKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Partial<BlogPost> | null>(null);
  const [doc, setDoc] = useState<PostDocumentV2>({
    version: 2,
    pageStyle: { ...DEFAULT_PAGE_STYLE },
    meta: { ...DEFAULT_POST_META },
    blocks: [makeDefaultBlock('text'), makeDefaultBlock('image_text')],
  });
  const [editorTab, setEditorTab] = useState<'blocks' | 'seo_labels' | 'page_style' | 'preview'>(
    'blocks',
  );
  const [activeBlockId, setActiveBlockId] = useState<string | null>(null);
  const [labelInput, setLabelInput] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [htmlViewModes, setHtmlViewModes] = useState<Record<string, 'code' | 'split' | 'preview'>>({});
  const [textPreviewMap, setTextPreviewMap] = useState<Record<string, boolean>>({});
  const htmlTextareaRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const bodyTextareaRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const [saving, setSaving] = useState(false);
  const [togglingStatusId, setTogglingStatusId] = useState<number | null>(null);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const savedSnapshotRef = useRef<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importBanner, setImportBanner] = useState<BlogPost[] | null>(null);
  const [selectedPostIds, setSelectedPostIds] = useState<number[]>([]);
  const [bulkScheduleOpen, setBulkScheduleOpen] = useState(false);
  const [bulkStartAt, setBulkStartAt] = useState(defaultTomorrowScheduleInput);
  const [bulkIntervalHours, setBulkIntervalHours] = useState(24);
  const [bulkTargetStatus, setBulkTargetStatus] = useState<'scheduled' | 'draft' | 'published'>('scheduled');
  const [bulkPublishConfirmed, setBulkPublishConfirmed] = useState(false);
  const [bulkAutoLinks, setBulkAutoLinks] = useState(true);
  const [bulkScheduling, setBulkScheduling] = useState(false);
  const [bulkBanner, setBulkBanner] = useState<string | null>(null);
  const [pickerTarget, setPickerTarget] = useState<
    | { kind: 'cover' }
    | { kind: 'block'; blockId: string }
    | { kind: 'html-block'; blockId: string }
    | { kind: 'grid-cell'; blockId: string; cellId: string }
    | { kind: 'gallery-item'; blockId: string; itemId: string }
    | null
  >(null);

  const buildEditorSnapshot = useCallback(
    (postState: Partial<BlogPost>, docState: PostDocumentV2) =>
      JSON.stringify({
        pageId: postState.pageId ?? null,
        linkedAppId: postState.linkedAppId ?? null,
        title: postState.title || '',
        slug: postState.slug || '',
        category: postState.category || '',
        excerpt: postState.excerpt || '',
        coverImage: postState.coverImage || '',
        authorName: postState.authorName || '',
        seoTitle: postState.seoTitle || '',
        seoDescription: postState.seoDescription || '',
        status: postState.status || 'published',
        publishedAt: postState.publishedAt || '',
        doc: docState,
      }),
    [],
  );

  const isDirty = editing
    ? savedSnapshotRef.current !== null &&
      buildEditorSnapshot(editing, doc) !== savedSnapshotRef.current
    : false;

  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  const resolveAuthorAvatar = useCallback(
    (name: string): string | null => {
      const key = name.trim().toLowerCase();
      if (!key) return null;
      const match = authors.find((a) => a.name.trim().toLowerCase() === key);
      return match?.avatarUrl?.trim() || null;
    },
    [authors],
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const query = filterPage !== 'all' ? `?pageId=${encodeURIComponent(filterPage)}` : '';
      const [postsRes, pagesRes, appsRes, authorsRes, adsRes] = await Promise.all([
        authFetch(`/api/admin/blog${query}`),
        authFetch('/api/admin/pages'),
        authFetch('/api/admin/apps'),
        authFetch('/api/admin/authors'),
        authFetch('/api/admin/ads'),
      ]);
      if (!postsRes.ok || !pagesRes.ok) {
        throw new Error('Failed to load posts and pages');
      }
      const [postsData, pagesData, appsData, authorsData, adsData] = await Promise.all([
        postsRes.json(),
        pagesRes.json(),
        appsRes.ok ? appsRes.json() : Promise.resolve([]),
        authorsRes.ok ? authorsRes.json() : Promise.resolve([]),
        adsRes.ok ? adsRes.json() : Promise.resolve({ ads: [] }),
      ]);
      setPosts(Array.isArray(postsData) ? postsData : []);
      setPages(Array.isArray(pagesData) ? pagesData : []);
      setApps(Array.isArray(appsData) ? appsData : []);
      setAuthors(Array.isArray(authorsData) ? authorsData : []);
      setAdUnits(Array.isArray(adsData?.ads) ? adsData.ads : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load posts and pages');
    } finally {
      setLoading(false);
    }
  }, [authFetch, filterPage]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const refreshAds = () => {
      authFetch('/api/admin/ads')
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (Array.isArray(d?.ads)) setAdUnits(d.ads);
        })
        .catch(() => {});
    };
    window.addEventListener('thard-ads-updated', refreshAds);
    return () => window.removeEventListener('thard-ads-updated', refreshAds);
  }, [authFetch]);

  const startNewPost = useCallback(
    (pageId: number | null = null) => {
      const initialBlocks: PostBlock[] = [
        makeDefaultBlock('text'),
        makeDefaultBlock('image_text'),
      ];
      const freshDoc: PostDocumentV2 = {
        version: 2,
        pageStyle: { ...DEFAULT_PAGE_STYLE },
        meta: { ...DEFAULT_POST_META },
        blocks: initialBlocks,
      };
      const defaultAuthor = user?.name || 'Thard Studio';
      const initialEditing: Partial<BlogPost> = {
        pageId,
        linkedAppId: null,
        title: '',
        slug: '',
        category: 'Updates',
        excerpt: '',
        content: serializePostDocument(freshDoc),
        coverImage: '/src/assets/images/blog_habit_design_1797594592921.jpg',
        authorName: defaultAuthor,
        authorAvatar: resolveAuthorAvatar(defaultAuthor) ?? user?.avatarUrl ?? null,
        seoTitle: '',
        seoDescription: '',
        status: 'published',
        publishedAt: new Date().toISOString(),
      };
      setDoc(freshDoc);
      setActiveBlockId(initialBlocks[1].id);
      setEditorTab('blocks');
      setLabelInput('');
      setTagInput('');
      setError(null);
      setConfirmDiscardOpen(false);
      savedSnapshotRef.current = buildEditorSnapshot(initialEditing, freshDoc);
      setEditing(initialEditing);
    },
    [user?.name, user?.avatarUrl, resolveAuthorAvatar, buildEditorSnapshot],
  );

  const openExistingPost = (post: BlogPost) => {
    const parsedDoc = convertContentToDocument(post.content);
    const normalizedDoc: PostDocumentV2 = {
      ...parsedDoc,
      meta: normalizePostMeta(parsedDoc.meta),
    };
    setDoc(normalizedDoc);
    setActiveBlockId(normalizedDoc.blocks[0]?.id ?? null);
    setEditorTab('blocks');
    setLabelInput('');
    setTagInput('');
    setError(null);
    setConfirmDiscardOpen(false);
    savedSnapshotRef.current = buildEditorSnapshot(post, normalizedDoc);
    setEditing(post);
  };

  const openImportedDraftInDesigner = (
    draft: ImportedPostDraft,
    targetPageId: number | null,
    targetAppId: number | null,
  ) => {
    const parsedDoc = convertContentToDocument(draft.content);
    const normalizedDoc: PostDocumentV2 = {
      ...parsedDoc,
      meta: normalizePostMeta(parsedDoc.meta),
    };
    const nextEditing: Partial<BlogPost> = {
      pageId: targetPageId,
      linkedAppId: targetAppId,
      title: draft.title,
      slug: draft.slug,
      category: draft.category,
      excerpt: draft.excerpt,
      content: draft.content,
      coverImage: draft.coverImage,
      authorName: draft.authorName,
      authorAvatar: resolveAuthorAvatar(draft.authorName),
      seoTitle: draft.seoTitle,
      seoDescription: draft.seoDescription,
      status: draft.status,
      publishedAt: draft.publishedAt,
    };
    setDoc(normalizedDoc);
    setActiveBlockId(normalizedDoc.blocks[0]?.id ?? null);
    setEditorTab('blocks');
    setLabelInput('');
    setTagInput('');
    setError(null);
    setConfirmDiscardOpen(false);
    setImportModalOpen(false);
    savedSnapshotRef.current = buildEditorSnapshot(nextEditing, normalizedDoc);
    setEditing(nextEditing);
  };

  useEffect(() => {
    if (initialPageId !== undefined && initialPageId !== null) {
      setFilterPage(String(initialPageId));
      startNewPost(initialPageId);
      onClearInitialPage?.();
    }
  }, [initialPageId, onClearInitialPage, startNewPost]);

  useEffect(() => {
    if (initialEditingPostId && posts.length > 0) {
      const target = posts.find((p) => p.id === initialEditingPostId);
      if (target) {
        openExistingPost(target);
        onClearInitialEditingPost?.();
      }
    }
  }, [initialEditingPostId, posts, onClearInitialEditingPost]);

  const updatePageStyle = (patch: Partial<PostPageStyle>) => {
    setDoc((prev) => ({
      ...prev,
      pageStyle: { ...prev.pageStyle, ...patch },
    }));
  };

  const updatePostMeta = (patch: Partial<PostSeoMeta>) => {
    setDoc((prev) => ({
      ...prev,
      meta: { ...normalizePostMeta(prev.meta), ...patch },
    }));
  };

  const addLabels = (rawText: string) => {
    const parts = rawText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!parts.length) return;
    const current = normalizePostMeta(doc.meta).labels;
    const merged = Array.from(new Set([...current, ...parts])).slice(0, 14);
    updatePostMeta({ labels: merged });
    setLabelInput('');
  };

  const removeLabel = (label: string) => {
    const current = normalizePostMeta(doc.meta).labels;
    updatePostMeta({ labels: current.filter((l) => l !== label) });
  };

  const addSeoTags = (rawText: string) => {
    const parts = rawText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!parts.length) return;
    const current = normalizePostMeta(doc.meta).seoTags;
    const merged = Array.from(new Set([...current, ...parts])).slice(0, 25);
    updatePostMeta({ seoTags: merged });
    setTagInput('');
  };

  const removeSeoTag = (tag: string) => {
    const current = normalizePostMeta(doc.meta).seoTags;
    updatePostMeta({ seoTags: current.filter((t) => t !== tag) });
  };

  const generateAiAltForTargets = async (
    targetKey: string,
    targets: Array<{
      key: string;
      imageUrl?: string;
      filename?: string;
      contextHeading?: string;
      contextBody?: string;
      currentAlt?: string;
    }>,
    onResolved: (altByKey: Map<string, string>) => void,
  ) => {
    if (!editing || targets.length === 0) return;
    setAltGeneratingKey(targetKey);
    try {
      const meta = normalizePostMeta(doc.meta);
      const res = await authFetch('/api/admin/ai/image-alt/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          postTitle: editing.title || editing.seoTitle || 'Blog Post',
          focusKeyword: meta.focusKeyword || '',
          category: editing.category || '',
          useAi: true,
          images: targets.slice(0, 20),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI alt generation failed');
      const map = new Map<string, string>();
      for (const item of data.results || []) {
        if (item?.key && item?.altText) {
          map.set(String(item.key), String(item.altText));
        }
      }
      if (map.size > 0) {
        onResolved(map);
        setSeoAssistNote(
          `Generated SEO alt text for ${map.size} image${map.size === 1 ? '' : 's'}.`,
        );
      }
    } catch (err) {
      setSeoAssistNote(err instanceof Error ? err.message : 'AI alt generation failed');
    } finally {
      setAltGeneratingKey(null);
    }
  };

  const handleAutoFillAllMissingAlts = async (includeExisting = false) => {
    if (!editing) return;
    const meta = normalizePostMeta(doc.meta);
    const items: Array<{
      key: string;
      imageUrl?: string;
      contextHeading?: string;
      contextBody?: string;
      currentAlt?: string;
    }> = [];

    if (includeExisting || !meta.coverAlt?.trim()) {
      items.push({
        key: 'cover',
        imageUrl: editing.coverImage || '',
        contextHeading: editing.title || editing.seoTitle || '',
        contextBody: editing.excerpt || editing.seoDescription || '',
        currentAlt: meta.coverAlt || '',
      });
    }

    for (const block of doc.blocks) {
      if (block.type === 'image' && block.imageUrl.trim() && (includeExisting || !block.alt.trim())) {
        items.push({
          key: `block:${block.id}`,
          imageUrl: block.imageUrl,
          contextHeading: editing.title || '',
          contextBody: block.caption || '',
          currentAlt: block.alt,
        });
      } else if (
        block.type === 'image_text' &&
        block.imageUrl.trim() &&
        (includeExisting || !block.alt.trim())
      ) {
        items.push({
          key: `block:${block.id}`,
          imageUrl: block.imageUrl,
          contextHeading: block.heading || editing.title || '',
          contextBody: block.body.slice(0, 260),
          currentAlt: block.alt,
        });
      } else if (block.type === 'columns') {
        for (const cell of block.items) {
          if (
            cell.imageUrl.trim() &&
            cell.imagePosition !== 'none' &&
            (includeExisting || !cell.alt.trim())
          ) {
            items.push({
              key: `cell:${block.id}:${cell.id}`,
              imageUrl: cell.imageUrl,
              contextHeading: cell.title || block.heading || editing.title || '',
              contextBody: cell.body.slice(0, 220),
              currentAlt: cell.alt,
            });
          }
        }
      } else if (block.type === 'gallery') {
        for (const gItem of block.items) {
          if (gItem.imageUrl.trim() && (includeExisting || !gItem.alt.trim())) {
            items.push({
              key: `gallery:${block.id}:${gItem.id}`,
              imageUrl: gItem.imageUrl,
              contextHeading: block.heading || editing.title || '',
              contextBody: gItem.caption || '',
              currentAlt: gItem.alt,
            });
          }
        }
      }
    }

    if (items.length === 0) {
      await handleAutoFillAllMissingAlts(true);
      return;
    }

    await generateAiAltForTargets('all', items, (altMap) => {
      const coverAltVal = altMap.get('cover');
      setDoc((prev) => ({
        ...prev,
        meta: {
          ...normalizePostMeta(prev.meta),
          ...(coverAltVal ? { coverAlt: coverAltVal } : {}),
        },
        blocks: prev.blocks.map((block) => {
          if (block.type === 'image' || block.type === 'image_text') {
            const nextAlt = altMap.get(`block:${block.id}`);
            return nextAlt ? { ...block, alt: nextAlt } : block;
          }
          if (block.type === 'columns') {
            return {
              ...block,
              items: block.items.map((cell) => {
                const nextAlt = altMap.get(`cell:${block.id}:${cell.id}`);
                return nextAlt ? { ...cell, alt: nextAlt } : cell;
              }),
            };
          }
          if (block.type === 'gallery') {
            return {
              ...block,
              items: block.items.map((it) => {
                const nextAlt = altMap.get(`gallery:${block.id}:${it.id}`);
                return nextAlt ? { ...it, alt: nextAlt } : it;
              }),
            };
          }
          return block;
        }),
      }));
    });
  };

  const handleAiGenerateSeoTags = async () => {
    if (!editing) return;
    setSeoAssisting(true);
    setSeoAssistNote(null);
    try {
      const meta = normalizePostMeta(doc.meta);
      const plainContent = extractPlainSummary(serializePostDocument(doc)).slice(0, 6000);
      const res = await authFetch('/api/admin/ai/writer/seo-assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: editing.title || editing.seoTitle || 'Untitled Post',
          excerpt: editing.excerpt || '',
          contentText: plainContent,
          focusKeyword: meta.focusKeyword || '',
          secondaryKeywords: meta.secondaryKeywords || [],
          useAi: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate tags');
      const generatedTags: string[] = Array.isArray(data?.seo?.tags) ? data.seo.tags : [];
      const seen = new Set(meta.seoTags.map((t) => t.toLowerCase()));
      const merged = [...meta.seoTags];
      for (const tag of generatedTags) {
        const clean = String(tag).trim();
        if (!clean || seen.has(clean.toLowerCase())) continue;
        seen.add(clean.toLowerCase());
        merged.push(clean);
        if (merged.length >= 25) break;
      }
      updatePostMeta({ seoTags: merged });
      setSeoAssistNote(`Updated SEO tags to ${merged.length} tags.`);
    } catch (err) {
      setSeoAssistNote(err instanceof Error ? err.message : 'Failed to generate SEO tags');
    } finally {
      setSeoAssisting(false);
    }
  };

  const formatBlockBody = (
    blockId: string,
    mode: 'wrap' | 'line',
    prefix: string,
    suffix = '',
    placeholder = 'text',
  ) => {
    const block = doc.blocks.find((b) => b.id === blockId);
    if (!block || (block.type !== 'text' && block.type !== 'image_text')) return;
    const current = block.body || '';
    const textarea = bodyTextareaRefs.current[blockId];
    const start = textarea?.selectionStart ?? current.length;
    const end = textarea?.selectionEnd ?? current.length;

    let next = current;
    let nextCursor = start;

    if (mode === 'wrap') {
      const selected = current.slice(start, end) || placeholder;
      const inserted = `${prefix}${selected}${suffix}`;
      next = `${current.slice(0, start)}${inserted}${current.slice(end)}`;
      nextCursor = start + inserted.length;
    } else {
      const lineStart = current.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
      const lineEndIdx = current.indexOf('\n', end);
      const blockEnd = lineEndIdx === -1 ? current.length : lineEndIdx;
      const segment = current.slice(lineStart, blockEnd) || placeholder;
      const lines = segment.split('\n').map((ln, idx) => {
        if (prefix === '1. ') {
          return `${idx + 1}. ${ln.replace(/^\d+\.\s+|^[-*]\s+/, '')}`;
        }
        return `${prefix}${ln.replace(/^[-*]\s+|^#{1,3}\s+|^>\s+/, '')}`;
      });
      const replaced = lines.join('\n');
      next = `${current.slice(0, lineStart)}${replaced}${current.slice(blockEnd)}`;
      nextCursor = lineStart + replaced.length;
    }

    setDoc((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) =>
        b.id === blockId && (b.type === 'text' || b.type === 'image_text')
          ? { ...b, body: next }
          : b,
      ),
    }));

    if (textarea) {
      requestAnimationFrame(() => {
        textarea.focus();
        textarea.setSelectionRange(nextCursor, nextCursor);
      });
    }
  };

  const formatGridCellBody = (
    blockId: string,
    cellId: string,
    mode: 'wrap' | 'line',
    prefix: string,
    suffix = '',
    placeholder = 'text',
  ) => {
    const block = doc.blocks.find((b) => b.id === blockId);
    if (!block || block.type !== 'columns') return;
    const cell = block.items.find((it) => it.id === cellId);
    if (!cell) return;
    const current = cell.body || '';
    const refKey = `${blockId}_${cellId}`;
    const textarea = bodyTextareaRefs.current[refKey];
    const start = textarea?.selectionStart ?? current.length;
    const end = textarea?.selectionEnd ?? current.length;

    let next = current;
    let nextCursor = start;

    if (mode === 'wrap') {
      const selected = current.slice(start, end) || placeholder;
      const inserted = `${prefix}${selected}${suffix}`;
      next = `${current.slice(0, start)}${inserted}${current.slice(end)}`;
      nextCursor = start + inserted.length;
    } else {
      const lineStart = current.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
      const lineEndIdx = current.indexOf('\n', end);
      const blockEnd = lineEndIdx === -1 ? current.length : lineEndIdx;
      const segment = current.slice(lineStart, blockEnd) || placeholder;
      const lines = segment.split('\n').map((ln, idx) => {
        if (prefix === '1. ') {
          return `${idx + 1}. ${ln.replace(/^\d+\.\s+|^[-*]\s+/, '')}`;
        }
        return `${prefix}${ln.replace(/^[-*]\s+|^#{1,3}\s+|^>\s+/, '')}`;
      });
      const replaced = lines.join('\n');
      next = `${current.slice(0, lineStart)}${replaced}${current.slice(blockEnd)}`;
      nextCursor = lineStart + replaced.length;
    }

    setDoc((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) =>
        b.id === blockId && b.type === 'columns'
          ? {
              ...b,
              items: b.items.map((it) => (it.id === cellId ? { ...it, body: next } : it)),
            }
          : b,
      ),
    }));

    if (textarea) {
      requestAnimationFrame(() => {
        textarea.focus();
        textarea.setSelectionRange(nextCursor, nextCursor);
      });
    }
  };

  const addBlock = (type: PostBlock['type']) => {
    const newBlock = makeDefaultBlock(type);
    setDoc((prev) => ({
      ...prev,
      blocks: [...prev.blocks, newBlock],
    }));
    setActiveBlockId(newBlock.id);
  };

  const updateBlock = (blockId: string, updater: (blk: PostBlock) => PostBlock) => {
    setDoc((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) => (b.id === blockId ? updater(b) : b)),
    }));
  };

  const updateBlockStyle = (blockId: string, patch: Partial<BlockSpacingStyle>) => {
    updateBlock(blockId, (blk) => ({
      ...blk,
      style: { ...blk.style, ...patch },
    }));
  };

  const moveBlock = (index: number, direction: -1 | 1) => {
    setDoc((prev) => {
      const next = [...prev.blocks];
      const target = index + direction;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return { ...prev, blocks: next };
    });
  };

  const reorderBlock = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return;
    setDoc((prev) => {
      if (fromIndex >= prev.blocks.length || toIndex >= prev.blocks.length) return prev;
      const next = [...prev.blocks];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return { ...prev, blocks: next };
    });
  };

  const duplicateBlock = (index: number) => {
    setDoc((prev) => {
      const source = prev.blocks[index];
      if (!source) return prev;
      const cloned = JSON.parse(JSON.stringify(source)) as PostBlock;
      const copy: PostBlock =
        cloned.type === 'columns'
          ? {
              ...cloned,
              id: createBlockId(),
              items: cloned.items.map((item) => ({
                ...item,
                id: createBlockId(),
              })),
            }
          : cloned.type === 'faq'
            ? {
                ...cloned,
                id: createBlockId(),
                items: cloned.items.map((item) => ({
                  ...item,
                  id: createBlockId(),
                })),
              }
            : cloned.type === 'table'
              ? {
                  ...cloned,
                  id: createBlockId(),
                  columns: cloned.columns.map((col) => ({ ...col, id: createBlockId() })),
                  rows: cloned.rows.map((row) => ({ ...row, id: createBlockId() })),
                }
              : cloned.type === 'gallery'
                ? {
                    ...cloned,
                    id: createBlockId(),
                    items: cloned.items.map((item) => ({ ...item, id: createBlockId() })),
                  }
                : {
                    ...cloned,
                    id: createBlockId(),
                  };
      const next = [...prev.blocks];
      next.splice(index + 1, 0, copy);
      setActiveBlockId(copy.id);
      return { ...prev, blocks: next };
    });
  };

  const removeBlock = (blockId: string) => {
    setDoc((prev) => {
      const next = prev.blocks.filter((b) => b.id !== blockId);
      if (next.length === 0) {
        const fallback = makeDefaultBlock('text');
        setActiveBlockId(fallback.id);
        return { ...prev, blocks: [fallback] };
      }
      if (activeBlockId === blockId) {
        setActiveBlockId(next[0].id);
      }
      return { ...prev, blocks: next };
    });
  };

  const saveCurrentPost = useCallback(async () => {
    if (!editing || saving) return;
    setSaving(true);
    setError(null);
    try {
      const cleanSlug = (editing.slug || '')
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-|-$/g, '');
      const cleanDoc: PostDocumentV2 = {
        ...doc,
        meta: normalizePostMeta(doc.meta, { dropEmptyFaqs: true }),
      };
      const serialized = serializePostDocument(cleanDoc);
      const url = editing.id ? `/api/admin/blog/${editing.id}` : '/api/admin/blog';
      const method = editing.id ? 'PUT' : 'POST';
      const authorNameVal = editing.authorName || user?.name || 'Thard Studio';
      const syncedAvatar = resolveAuthorAvatar(authorNameVal) ?? editing.authorAvatar?.trim() ?? null;
      const res = await authFetch(url, {
        method,
        body: JSON.stringify({
          pageId: editing.pageId ?? null,
          linkedAppId: editing.linkedAppId ?? null,
          title: editing.title || '',
          slug: cleanSlug,
          category: editing.category || 'Studio News',
          excerpt: editing.excerpt || '',
          content: serialized,
          coverImage:
            editing.coverImage || '/src/assets/images/blog_habit_design_1797594592921.jpg',
          authorName: authorNameVal,
          authorAvatar: syncedAvatar,
          seoTitle: editing.seoTitle || editing.title || '',
          seoDescription: editing.seoDescription || editing.excerpt || '',
          status: editing.status || 'published',
          publishedAt: editing.publishedAt || new Date().toISOString(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to save article');
      emitCategoriesUpdated();
      savedSnapshotRef.current = null;
      setConfirmDiscardOpen(false);
      setEditing(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }, [editing, saving, doc, user?.name, resolveAuthorAvatar, authFetch, loadData]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveCurrentPost();
  };

  useEffect(() => {
    if (!editing) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void saveCurrentPost();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editing, saveCurrentPost]);

  const handleQuickToggleStatus = async (post: BlogPost) => {
    if (togglingStatusId === post.id) return;
    const nextStatus: 'published' | 'draft' =
      post.status === 'published' ? 'draft' : 'published';
    setTogglingStatusId(post.id);
    setError(null);
    try {
      const res = await authFetch(`/api/admin/blog/${post.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to update status');
      setPosts((prev) => prev.map((p) => (p.id === post.id ? { ...p, ...json } : p)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed');
    } finally {
      setTogglingStatusId(null);
    }
  };

  useEffect(() => {
    if (confirmDeleteId === null) return;
    const t = window.setTimeout(() => setConfirmDeleteId(null), 4000);
    return () => window.clearTimeout(t);
  }, [confirmDeleteId]);

  const duplicatePost = (post: BlogPost) => {
    const parsedDoc = convertContentToDocument(post.content);
    const normalizedDoc: PostDocumentV2 = {
      ...parsedDoc,
      meta: normalizePostMeta(parsedDoc.meta),
    };
    const nextEditing: Partial<BlogPost> = {
      pageId: post.pageId,
      linkedAppId: post.linkedAppId ?? null,
      title: `${post.title} (Copy)`,
      slug: `${post.slug}-copy-${Date.now().toString(36).slice(-4)}`,
      category: post.category,
      excerpt: post.excerpt,
      content: post.content,
      coverImage: post.coverImage,
      authorName: post.authorName,
      authorAvatar: resolveAuthorAvatar(post.authorName) ?? post.authorAvatar ?? null,
      seoTitle: post.seoTitle,
      seoDescription: post.seoDescription,
      status: 'draft',
      publishedAt: new Date().toISOString(),
    };
    setDoc(normalizedDoc);
    setActiveBlockId(normalizedDoc.blocks[0]?.id ?? null);
    setEditorTab('blocks');
    setLabelInput('');
    setTagInput('');
    setError(null);
    setConfirmDiscardOpen(false);
    savedSnapshotRef.current = null;
    setEditing(nextEditing);
  };

  const handleDelete = async (id: number) => {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      return;
    }
    setConfirmDeleteId(null);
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

  const getPublicPostUrl = (post: Partial<BlogPost>) => {
    if (!post.slug) return '/blog';
    if (post.pageId) {
      const pg = pages.find((p) => p.id === post.pageId);
      if (pg) return `/${pg.slug}/${post.slug}`;
    }
    return `/blog/${post.slug}`;
  };

  if (editing) {
    const ps = doc.pageStyle;
    const previewContainerClass =
      ps.containerWidth === 'narrow'
        ? 'max-w-2xl'
        : ps.containerWidth === 'wide'
          ? 'max-w-5xl'
          : ps.containerWidth === 'full'
            ? 'max-w-6xl'
            : 'max-w-3xl';
    const previewBgClass =
      ps.pageBg === 'warm'
        ? 'bg-[#fff9f6]'
        : ps.pageBg === 'soft'
          ? 'bg-neutral-50'
          : 'bg-white';
    const previewCoverSize = getCoverSizeClass(ps.coverSize);
    const previewCoverAspect = getCoverAspectClass(ps.coverAspect);
    const previewCoverRounded =
      ps.coverRounded === 'none'
        ? 'rounded-none'
        : ps.coverRounded === 'md'
          ? 'rounded-xl'
          : ps.coverRounded === '2xl'
            ? 'rounded-3xl'
            : 'rounded-[22px]';

    const liveSerialized = serializePostDocument(doc);
    const livePlainText = extractPlainSummary(liveSerialized);
    const liveWordCount = livePlainText ? livePlainText.split(/\s+/).filter(Boolean).length : 0;
    const liveReadMins = Math.max(1, Math.round(liveWordCount / 200));
    const liveTocCount = extractContentHeadings(liveSerialized).length;
    const liveVisibleBlocks = doc.blocks.filter((b) => !b.hidden).length;
    const normalizedEditingSlug = (editing.slug || '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-|-$/g, '');
    const slugConflictPost = normalizedEditingSlug
      ? posts.find((p) => p.id !== editing.id && p.slug === normalizedEditingSlug) || null
      : null;
    const activeMeta = normalizePostMeta(doc.meta);
    const missingSeoHints: string[] = [];
    if (!activeMeta.coverAlt.trim()) missingSeoHints.push('cover alt text');
    if (!(editing.seoDescription || editing.excerpt || '').trim()) {
      missingSeoHints.push('meta summary');
    }

    return (
      <form onSubmit={handleSave} className="space-y-5">
        {/* Top Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-neutral-950">
              {editing.id ? 'Post Designer — Edit Post' : 'Post Designer — New Custom Post'}
            </h2>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-neutral-500">
              <span className="inline-flex items-center gap-1 font-mono tabular-nums text-neutral-700">
                <Clock className="w-3 h-3 text-[#7c3aed]" />
                {liveWordCount} words · {liveReadMins} min read
              </span>
              <span>·</span>
              <span className="tabular-nums">
                {liveVisibleBlocks}/{doc.blocks.length} blocks
              </span>
              {liveTocCount > 0 && (
                <>
                  <span>·</span>
                  <span className="tabular-nums">{liveTocCount} TOC headings</span>
                </>
              )}
              {isDirty && (
                <>
                  <span>·</span>
                  <span className="font-semibold text-amber-700">Unsaved changes (Ctrl/Cmd+S)</span>
                </>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {editing.id && editing.slug && (
              <a
                href={getPublicPostUrl(editing)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>View Post Page</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => {
                if (isDirty) {
                  setConfirmDiscardOpen(true);
                } else {
                  setEditing(null);
                }
              }}
              className="px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold hover:bg-neutral-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 cursor-pointer"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{editing.id ? 'Update Post' : 'Publish Post'}</span>
            </button>
          </div>
        </div>

        {confirmDiscardOpen && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-3">
            <span className="font-medium">
              You have unsaved edits to this post. Discard them and return to the post list?
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmDiscardOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-amber-300 bg-white text-xs font-semibold text-amber-950 hover:bg-amber-100/60 cursor-pointer"
              >
                Keep editing
              </button>
              <button
                type="button"
                onClick={() => {
                  savedSnapshotRef.current = null;
                  setConfirmDiscardOpen(false);
                  setEditing(null);
                }}
                className="px-3 py-1.5 rounded-lg bg-amber-900 text-white text-xs font-semibold hover:bg-amber-950 cursor-pointer"
              >
                Discard changes
              </button>
            </div>
          </div>
        )}

        {(slugConflictPost || (missingSeoHints.length > 0 && editorTab !== 'seo_labels')) && (
          <div className="rounded-xl border border-neutral-200 bg-neutral-50/80 px-3.5 py-2.5 text-xs text-neutral-700 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              {slugConflictPost ? (
                <span className="text-red-700 font-medium">
                  Slug conflict: <span className="font-mono">{normalizedEditingSlug}</span> is already used by “{slugConflictPost.title}”.
                </span>
              ) : (
                <span>
                  SEO checklist: consider adding {missingSeoHints.join(' and ')} before publishing.
                </span>
              )}
            </div>
            {!slugConflictPost && (
              <button
                type="button"
                onClick={() => setEditorTab('seo_labels')}
                className="text-xs font-semibold text-[#7c3aed] hover:underline cursor-pointer"
              >
                Open SEO tab
              </button>
            )}
          </div>
        )}

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700">
            {error}
          </div>
        )}

        {/* Mode Tabs */}
        <div className="inline-flex flex-wrap items-center gap-1.5 p-1.5 rounded-xl bg-neutral-100 border border-neutral-200/80">
          <button
            type="button"
            onClick={() => setEditorTab('blocks')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              editorTab === 'blocks'
                ? 'bg-white text-neutral-950 shadow-xs'
                : 'text-neutral-600 hover:text-neutral-950'
            }`}
          >
            <LayoutTemplate className="w-3.5 h-3.5" />
            <span>Post Details &amp; Blocks ({doc.blocks.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setEditorTab('seo_labels')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              editorTab === 'seo_labels'
                ? 'bg-white text-neutral-950 shadow-xs'
                : 'text-neutral-600 hover:text-neutral-950'
            }`}
          >
            <Tag className="w-3.5 h-3.5" />
            <span>
              SEO Tags, Labels &amp; Alt (
              {normalizePostMeta(doc.meta).seoTags.length +
                normalizePostMeta(doc.meta).labels.length}
              )
            </span>
          </button>
          <button
            type="button"
            onClick={() => setEditorTab('page_style')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              editorTab === 'page_style'
                ? 'bg-white text-neutral-950 shadow-xs'
                : 'text-neutral-600 hover:text-neutral-950'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Post Page Layout</span>
          </button>
          <button
            type="button"
            onClick={() => setEditorTab('preview')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              editorTab === 'preview'
                ? 'bg-white text-[#7c3aed] shadow-xs'
                : 'text-neutral-600 hover:text-neutral-950'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Preview &amp; Ad Placements</span>
          </button>
        </div>

        {/* TAB 1: POST DETAILS + VISUAL BLOCK DESIGNER */}
        {editorTab === 'blocks' && (
          <div className="space-y-5">
            {/* Post Info Card */}
            <div className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Post Title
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
                    placeholder="Enter post title"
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
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Link App (optional)
                  </label>
                  <select
                    value={editing.linkedAppId ?? ''}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        linkedAppId: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                    className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm bg-white"
                  >
                    <option value="">No linked app</option>
                    {apps.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name || a.slug}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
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
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Category
                  </label>
                  <CategorySelect
                    value={editing.category || ''}
                    onChange={(nextCategory) => setEditing({ ...editing, category: nextCategory })}
                    required
                    canDelete={user?.role === 'admin'}
                    ariaLabel="Post category"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Status
                  </label>
                  <select
                    value={editing.status || 'published'}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        status: e.target.value as 'draft' | 'published' | 'scheduled' | 'archived',
                      })
                    }
                    className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm bg-white"
                  >
                    <option value="published">Published</option>
                    <option value="draft">Draft</option>
                    <option value="scheduled">Scheduled</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Publish Date
                  </label>
                  <input
                    type="datetime-local"
                    value={toLocalDatetimeInput(editing.publishedAt)}
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (!raw) {
                        setEditing({ ...editing, publishedAt: new Date().toISOString() });
                        return;
                      }
                      const parsed = new Date(raw);
                      if (!Number.isNaN(parsed.getTime())) {
                        setEditing({ ...editing, publishedAt: parsed.toISOString() });
                      }
                    }}
                    className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Cover / Feature Image URL
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      value={editing.coverImage || ''}
                      onChange={(e) => setEditing({ ...editing, coverImage: e.target.value })}
                      className="flex-1 px-3.5 py-2 rounded-xl border border-neutral-200 text-sm font-mono min-w-0"
                    />
                    <button
                      type="button"
                      onClick={() => setPickerTarget({ kind: 'cover' })}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 text-xs font-semibold hover:bg-neutral-50 cursor-pointer shrink-0"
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
                    value={ps.coverSize || 'md'}
                    onChange={(e) =>
                      updatePageStyle({
                        coverSize: e.target.value as PostPageStyle['coverSize'],
                      })
                    }
                    className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                  >
                    <option value="sm">Small (576 × 281 px)</option>
                    <option value="md">Medium (768 × 375 px)</option>
                    <option value="lg">Large (1024 × 500 px)</option>
                    <option value="full">Full Container</option>
                  </select>
                </div>
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="text-xs font-semibold text-neutral-700">
                      Cover Image Alt Text (SEO)
                    </label>
                    <button
                      type="button"
                      disabled={altGeneratingKey !== null}
                      onClick={() =>
                        void generateAiAltForTargets(
                          'cover',
                          [
                            {
                              key: 'cover',
                              imageUrl: editing.coverImage || '',
                              contextHeading: editing.title || editing.seoTitle || '',
                              contextBody: editing.excerpt || editing.seoDescription || '',
                              currentAlt: normalizePostMeta(doc.meta).coverAlt,
                            },
                          ],
                          (map) => {
                            const val = map.get('cover');
                            if (val) updatePostMeta({ coverAlt: val });
                          },
                        )
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#7c3aed] hover:underline disabled:opacity-50 cursor-pointer"
                    >
                      {altGeneratingKey === 'cover' ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Sparkles className="w-3 h-3" />
                      )}
                      <span>{altGeneratingKey === 'cover' ? 'Generating...' : 'Auto AI Alt'}</span>
                    </button>
                  </div>
                  <input
                    type="text"
                    value={normalizePostMeta(doc.meta).coverAlt}
                    onChange={(e) => updatePostMeta({ coverAlt: e.target.value })}
                    placeholder="Describe the cover image for Google & screen readers"
                    className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
                  />
                </div>
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <label className="text-xs font-semibold text-neutral-700">
                      Author
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const shown = normalizePostMeta(doc.meta).showAuthorPublic === true;
                        updatePostMeta({ showAuthorPublic: !shown });
                      }}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                        normalizePostMeta(doc.meta).showAuthorPublic === true
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                          : 'bg-neutral-100 border-neutral-200 text-neutral-600 hover:bg-neutral-200'
                      }`}
                    >
                      {normalizePostMeta(doc.meta).showAuthorPublic === true ? (
                        <>
                          <Eye className="w-3 h-3" />
                          <span>Shown</span>
                        </>
                      ) : (
                        <>
                          <EyeOff className="w-3 h-3" />
                          <span>Hidden (default)</span>
                        </>
                      )}
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    {(() => {
                      const activeAvatar =
                        resolveAuthorAvatar(editing.authorName || '') ?? editing.authorAvatar?.trim();
                      return activeAvatar ? (
                        <img
                          src={activeAvatar}
                          alt={editing.authorName || 'Author'}
                          width={32}
                          height={32}
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="w-8 h-8 rounded-full object-cover border border-neutral-200 shrink-0"
                        />
                      ) : null;
                    })()}
                    {authors.length > 0 && (
                      <select
                        aria-label="Choose author from Users & Roles"
                        value={
                          authors.find(
                            (a) =>
                              a.name.trim().toLowerCase() ===
                              (editing.authorName || '').trim().toLowerCase(),
                          )?.name ?? '__custom__'
                        }
                        onChange={(e) => {
                          if (e.target.value === '__custom__') return;
                          const chosen = authors.find((a) => a.name === e.target.value);
                          setEditing({
                            ...editing,
                            authorName: e.target.value,
                            authorAvatar: chosen?.avatarUrl?.trim() || null,
                          });
                        }}
                        className="px-2.5 py-2 rounded-xl border border-neutral-200 bg-white text-xs max-w-[140px] shrink-0"
                      >
                        {authors.map((a) => (
                          <option key={a.id} value={a.name}>
                            {a.name}
                          </option>
                        ))}
                        <option value="__custom__">Custom...</option>
                      </select>
                    )}
                    <input
                      type="text"
                      required
                      value={editing.authorName || ''}
                      onChange={(e) => {
                        const nextName = e.target.value;
                        const matched = authors.find(
                          (a) => a.name.trim().toLowerCase() === nextName.trim().toLowerCase(),
                        );
                        setEditing({
                          ...editing,
                          authorName: nextName,
                          authorAvatar: matched ? (matched.avatarUrl?.trim() || null) : null,
                        });
                      }}
                      placeholder="Author name"
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-neutral-200 text-sm"
                    />
                  </div>
                  <p className="text-[11px] text-neutral-400 mt-1">
                    Author icon is set per user in Users &amp; Roles. Show Author defaults to hidden.
                  </p>
                </div>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label className="text-xs font-semibold text-neutral-700">
                    Short Excerpt
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const shown = normalizePostMeta(doc.meta).showExcerptPublic !== false;
                      updatePostMeta({ showExcerptPublic: !shown });
                    }}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                      normalizePostMeta(doc.meta).showExcerptPublic !== false
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                        : 'bg-neutral-100 border-neutral-200 text-neutral-600 hover:bg-neutral-200'
                    }`}
                    title="Toggle whether the excerpt shows on blog grid cards (always preserved for SEO)"
                  >
                    {normalizePostMeta(doc.meta).showExcerptPublic !== false ? (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        <span>Shown on cards</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>SEO only</span>
                      </>
                    )}
                  </button>
                </div>
                <textarea
                  rows={2}
                  required
                  minLength={10}
                  value={editing.excerpt || ''}
                  onChange={(e) => setEditing({ ...editing, excerpt: e.target.value })}
                  placeholder="Write a 1–2 sentence summary (hidden under post title, used for SEO & grid cards)..."
                  className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-neutral-100">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Post Labels (click to toggle)
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {PRESET_LABELS.map((lbl) => {
                      const active = normalizePostMeta(doc.meta).labels.includes(lbl);
                      return (
                        <button
                          key={lbl}
                          type="button"
                          onClick={() => (active ? removeLabel(lbl) : addLabels(lbl))}
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#7c3aed] text-white border-[#7c3aed]'
                              : 'bg-white text-neutral-700 border-neutral-200 hover:bg-neutral-50'
                          }`}
                        >
                          {active ? `✓ ${lbl}` : `+ ${lbl}`}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => setEditorTab('seo_labels')}
                      className="px-2.5 py-1 rounded-lg text-xs font-semibold text-[#7c3aed] hover:underline cursor-pointer"
                    >
                      + Custom / SEO Tags
                    </button>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="text-xs font-semibold text-neutral-700">
                      Quick Add SEO Tags ({normalizePostMeta(doc.meta).seoTags.length}/25 · min 10–14)
                    </label>
                    <button
                      type="button"
                      disabled={seoAssisting}
                      onClick={() => void handleAiGenerateSeoTags()}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#7c3aed] hover:underline disabled:opacity-50 cursor-pointer"
                    >
                      {seoAssisting ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Sparkles className="w-3 h-3" />
                      )}
                      <span>{seoAssisting ? 'Generating...' : 'AI Tags (10–14+)'}</span>
                    </button>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={tagInput}
                      onChange={(e) => setTagInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addSeoTags(tagInput);
                        }
                      }}
                      placeholder="e.g. mobile design, android utility, habit tracker"
                      className="flex-1 px-3 py-1.5 rounded-xl border border-neutral-200 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => addSeoTags(tagInput)}
                      className="px-3 py-1.5 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 cursor-pointer shrink-0"
                    >
                      Add
                    </button>
                  </div>
                  {normalizePostMeta(doc.meta).seoTags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {normalizePostMeta(doc.meta).seoTags.map((tag) => (
                        <span
                          key={tag}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-neutral-100 border border-neutral-200 text-[11px] font-medium text-neutral-800"
                        >
                          <span>#{tag}</span>
                          <button
                            type="button"
                            onClick={() => removeSeoTag(tag)}
                            aria-label={`Remove tag ${tag}`}
                            className="text-neutral-400 hover:text-red-600 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Add Block Palette */}
            <div className="rounded-2xl border border-neutral-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-sm font-bold text-neutral-950">
                    Content Blocks Builder
                  </h3>
                  <p className="text-xs text-neutral-500">
                    Click a block type to add it to your post, then customize layout, alignment, padding, and margin.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => addBlock('image_text')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#7c3aed] text-white text-xs font-semibold hover:opacity-95 cursor-pointer"
                  >
                    <Columns2 className="w-3.5 h-3.5" />
                    <span>+ Image &amp; Text</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => addBlock('columns')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 bg-white text-neutral-800 text-xs font-semibold hover:bg-neutral-50 cursor-pointer"
                  >
                    <LayoutGrid className="w-3.5 h-3.5 text-[#7c3aed]" />
                    <span>+ Columns &amp; Rows</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => addBlock('text')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 bg-white text-neutral-800 text-xs font-semibold hover:bg-neutral-50 cursor-pointer"
                  >
                    <Type className="w-3.5 h-3.5" />
                    <span>+ Text</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => addBlock('image')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 bg-white text-neutral-800 text-xs font-semibold hover:bg-neutral-50 cursor-pointer"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>+ Image</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => addBlock('quote')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 bg-white text-neutral-800 text-xs font-semibold hover:bg-neutral-50 cursor-pointer"
                  >
                    <Quote className="w-3.5 h-3.5" />
                    <span>+ Quote</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => addBlock('cta')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 bg-white text-neutral-800 text-xs font-semibold hover:bg-neutral-50 cursor-pointer"
                  >
                    <MousePointerClick className="w-3.5 h-3.5" />
                    <span>+ CTA Button</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => addBlock('code')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-800 bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 cursor-pointer"
                  >
                    <Code className="w-3.5 h-3.5" />
                    <span>+ Code Block</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => addBlock('prompt')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#7c3aed]/40 bg-[#f5f3ff] text-[#6d28d9] text-xs font-semibold hover:bg-[#ede9fe] cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>+ Prompt Block</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => addBlock('html')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#7c3aed]/40 bg-[#f5f3ff] text-[#6d28d9] text-xs font-semibold hover:bg-[#ede9fe] cursor-pointer"
                  >
                    <Code2 className="w-3.5 h-3.5" />
                    <span>+ HTML (Blogger)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => addBlock('faq')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 bg-white text-neutral-800 text-xs font-semibold hover:bg-neutral-50 cursor-pointer"
                  >
                    <HelpCircle className="w-3.5 h-3.5 text-[#7c3aed]" />
                    <span>+ FAQ Accordion</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => addBlock('table')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 bg-white text-neutral-800 text-xs font-semibold hover:bg-neutral-50 cursor-pointer"
                  >
                    <Table2 className="w-3.5 h-3.5 text-[#7c3aed]" />
                    <span>+ Comparison Table</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => addBlock('gallery')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 bg-white text-neutral-800 text-xs font-semibold hover:bg-neutral-50 cursor-pointer"
                  >
                    <Images className="w-3.5 h-3.5 text-[#7c3aed]" />
                    <span>+ Image Gallery</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => addBlock('ad')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 text-xs font-semibold hover:bg-amber-100 cursor-pointer"
                  >
                    <Megaphone className="w-3.5 h-3.5" />
                    <span>+ Ad Slot</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => addBlock('divider')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 bg-white text-neutral-800 text-xs font-semibold hover:bg-neutral-50 cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                    <span>+ Divider</span>
                  </button>
                </div>
              </div>

              {(doc.blocks.some((b) => b.hidden) || doc.blocks.some((b) => b.type === 'ad')) && (
                <div className="mt-3 pt-3 border-t border-neutral-100 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="text-neutral-500">
                    {doc.blocks.filter((b) => !b.hidden).length} visible ·{' '}
                    {doc.blocks.filter((b) => b.hidden).length} hidden
                    {doc.blocks.some((b) => b.type === 'ad')
                      ? ` · ${doc.blocks.filter((b) => b.type === 'ad').length} ad slot${
                          doc.blocks.filter((b) => b.type === 'ad').length === 1 ? '' : 's'
                        }`
                      : ''}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {doc.blocks.some((b) => b.type === 'ad' && !b.hidden) && (
                      <button
                        type="button"
                        onClick={() =>
                          setDoc((prev) => ({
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
                    {doc.blocks.some((b) => b.type === 'ad' && b.hidden) && (
                      <button
                        type="button"
                        onClick={() =>
                          setDoc((prev) => ({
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
                    {doc.blocks.some((b) => b.hidden) && (
                      <button
                        type="button"
                        onClick={() =>
                          setDoc((prev) => ({
                            ...prev,
                            blocks: prev.blocks.map((b) => ({ ...b, hidden: false })),
                          }))
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-neutral-200 bg-white text-neutral-700 font-semibold hover:bg-neutral-50 cursor-pointer"
                      >
                        <Eye className="w-3 h-3" />
                        <span>Show All Hidden Blocks</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
              {/* Per-Post Ads Controller */}
              <div className="mt-3 pt-3 border-t border-neutral-100 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-neutral-800">
                    <Megaphone className="w-3.5 h-3.5 text-[#7c3aed]" />
                    <span>Post Ads Controller:</span>
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setDoc((prev) => ({
                        ...prev,
                        meta: {
                          ...(prev.meta || DEFAULT_POST_META),
                          showAds: prev.meta?.showAds === false ? true : false,
                        },
                      }))
                    }
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                      doc.meta?.showAds !== false
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                        : 'bg-red-50 border-red-200 text-red-700 hover:bg-red-100'
                    }`}
                  >
                    {doc.meta?.showAds !== false ? (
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
                    disabled={doc.meta?.showAds === false}
                    onClick={() =>
                      setDoc((prev) => ({
                        ...prev,
                        meta: {
                          ...(prev.meta || DEFAULT_POST_META),
                          showAutoAds: prev.meta?.showAutoAds === false ? true : false,
                        },
                      }))
                    }
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold disabled:opacity-40 cursor-pointer ${
                      doc.meta?.showAutoAds !== false
                        ? 'bg-neutral-50 border-neutral-200 text-neutral-800 hover:bg-neutral-100'
                        : 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
                    }`}
                  >
                    <span>
                      Auto Top/Bottom:{' '}
                      {doc.meta?.showAutoAds !== false ? 'Shown' : 'Hidden'}
                    </span>
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewAdMode(true);
                      setEditorTab('preview');
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#7c3aed]/35 bg-[#7c3aed]/10 text-[#7c3aed] text-[11px] font-semibold hover:bg-[#7c3aed]/15 cursor-pointer"
                  >
                    <Eye className="w-3 h-3" />
                    <span>Visual Ad Preview</span>
                  </button>
                  <span className="text-[11px] text-neutral-500">
                    Drag <GripVertical className="w-3 h-3 inline -mt-0.5" /> to reorder
                  </span>
                </div>
              </div>
            </div>

            {/* Block Cards List */}
            <div className="space-y-3">
              {doc.blocks.map((block, idx) => {
                const isOpen = activeBlockId === block.id;
                const meta = BLOCK_TYPE_META[block.type];
                const summaryTitle =
                  block.type === 'text'
                    ? block.heading || block.body.slice(0, 50) || 'Text section'
                    : block.type === 'image_text'
                      ? block.heading || 'Image + Text split'
                      : block.type === 'columns'
                        ? block.heading ||
                          `${block.columns} Col × ${block.rows} Row Grid (${block.items.length} cells)`
                        : block.type === 'image'
                          ? block.caption || block.alt || 'Image block'
                          : block.type === 'code'
                            ? `${block.language.toUpperCase()}${block.title ? ` · ${block.title}` : ''}`
                            : block.type === 'prompt'
                              ? block.title || block.prompt.slice(0, 50) || 'Copyable Prompt'
                              : block.type === 'html'
                                ? stripHtmlTags(block.html).slice(0, 55) || 'Custom HTML snippet'
                                : block.type === 'quote'
                                  ? block.quote.slice(0, 50) || 'Quote'
                                  : block.type === 'cta'
                                    ? block.title || block.buttonLabel || 'Button CTA'
                                    : block.type === 'faq'
                                      ? `${block.heading || 'FAQ Accordion'} (${block.items.length} Q&As)`
                                      : block.type === 'table'
                                        ? `${block.heading || 'Comparison Table'} (${block.columns.length} cols × ${block.rows.length} rows)`
                                        : block.type === 'gallery'
                                          ? `${block.heading || 'Image Gallery'} (${block.items.length} images)`
                                          : block.type === 'ad'
                                            ? block.adUnitKey
                                              ? `${block.adUnitKey}${block.placementNote ? ` · ${block.placementNote}` : ''}`
                                              : 'Unassigned Ad Slot (Ads Manager)'
                                            : `${block.variant} (${block.height}px)`;

                const isDragging = dragBlockIndex === idx;
                const isDragOver = dragOverBlockIndex === idx && dragBlockIndex !== null && dragBlockIndex !== idx;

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
                        reorderBlock(dragBlockIndex, idx);
                      }
                      setDragBlockIndex(null);
                      setDragOverBlockIndex(null);
                    }}
                    className={`rounded-2xl border bg-white transition-all ${
                      isDragOver
                        ? 'ring-2 ring-[#7c3aed] border-[#7c3aed] bg-violet-50/30'
                        : isDragging
                          ? 'opacity-45 border-[#7c3aed]/60'
                          : block.hidden
                            ? 'opacity-65 border-dashed border-amber-300 bg-amber-50/20'
                            : isOpen
                              ? 'border-[#7c3aed]/50 shadow-sm'
                              : 'border-neutral-200'
                    }`}
                  >
                    {/* Block Header */}
                    <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2">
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
                          className="flex items-center gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <span className="font-mono text-[11px] font-semibold text-neutral-400 tabular-nums shrink-0">
                            #{idx + 1}
                          </span>
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-neutral-100 text-neutral-700 shrink-0">
                            {meta.badge}
                          </span>
                          {block.hidden && (
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 shrink-0">
                              Hidden
                            </span>
                          )}
                          <span className="font-display text-sm font-semibold text-neutral-950 truncate">
                            {summaryTitle}
                          </span>
                        </button>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            updateBlock(block.id, (b) => ({ ...b, hidden: !b.hidden }))
                          }
                          title={block.hidden ? 'Show block in this post' : 'Hide block in this post'}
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
                          onClick={() => moveBlock(idx, -1)}
                          disabled={idx === 0}
                          title="Move up"
                          className="p-1.5 rounded-lg text-neutral-500 hover:bg-neutral-100 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveBlock(idx, 1)}
                          disabled={idx === doc.blocks.length - 1}
                          title="Move down"
                          className="p-1.5 rounded-lg text-neutral-500 hover:bg-neutral-100 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => duplicateBlock(idx)}
                          title="Duplicate block"
                          className="p-1.5 rounded-lg text-neutral-500 hover:bg-neutral-100 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        {confirmDeleteBlockId === block.id ? (
                          <div className="inline-flex items-center gap-1 bg-red-50 border border-red-200 rounded-lg px-1.5 py-0.5">
                            <button
                              type="button"
                              onClick={() => {
                                removeBlock(block.id);
                                setConfirmDeleteBlockId(null);
                              }}
                              className="text-[11px] font-bold text-red-700 hover:underline cursor-pointer"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteBlockId(null)}
                              className="text-[11px] text-neutral-500 hover:text-neutral-800 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteBlockId(block.id)}
                            title="Delete block"
                            className="p-1.5 rounded-lg text-neutral-400 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Expanded Block Editor */}
                    {isOpen && (
                      <div className="border-t border-neutral-100 p-4 sm:p-5 space-y-5 bg-neutral-50/40">
                        {/* Block-specific content fields */}
                        {block.type === 'text' && (() => {
                          const isPreview = Boolean(textPreviewMap[block.id]);
                          return (
                            <div className="space-y-3">
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div className="sm:col-span-2">
                                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                    Heading (optional)
                                  </label>
                                  <input
                                    type="text"
                                    value={block.heading}
                                    onChange={(e) =>
                                      updateBlock(block.id, (b) =>
                                        b.type === 'text' ? { ...b, heading: e.target.value } : b,
                                      )
                                    }
                                    placeholder="Optional section title"
                                    className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                                  />
                                </div>
                                <div>
                                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                    Heading Size
                                  </label>
                                  <select
                                    value={block.headingSize}
                                    onChange={(e) =>
                                      updateBlock(block.id, (b) =>
                                        b.type === 'text'
                                          ? {
                                              ...b,
                                              headingSize: e.target.value as 'sm' | 'md' | 'lg',
                                            }
                                          : b,
                                      )
                                    }
                                    className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                                  >
                                    <option value="sm">Small</option>
                                    <option value="md">Medium</option>
                                    <option value="lg">Large</option>
                                  </select>
                                </div>
                              </div>

                              <div>
                                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                                  <span className="text-xs font-semibold text-neutral-700">
                                    Content
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setTextPreviewMap((prev) => ({
                                        ...prev,
                                        [block.id]: !prev[block.id],
                                      }))
                                    }
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                                      isPreview
                                        ? 'bg-neutral-950 text-white border-neutral-950'
                                        : 'bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50'
                                    }`}
                                  >
                                    <Eye className="w-3 h-3" />
                                    <span>{isPreview ? 'Edit' : 'Preview'}</span>
                                  </button>
                                </div>

                                {/* Icon Formatting Toolbar */}
                                <div className="flex flex-wrap items-center justify-between gap-2 p-1.5 mb-2 rounded-xl bg-white border border-neutral-200">
                                  <div className="flex flex-wrap items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        formatBlockBody(block.id, 'wrap', '**', '**', 'bold text')
                                      }
                                      className="p-1.5 rounded-lg text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                                      title="Bold"
                                      aria-label="Bold"
                                    >
                                      <Bold className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        formatBlockBody(block.id, 'wrap', '*', '*', 'italic text')
                                      }
                                      className="p-1.5 rounded-lg text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                                      title="Italic"
                                      aria-label="Italic"
                                    >
                                      <Italic className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        formatBlockBody(
                                          block.id,
                                          'wrap',
                                          '[',
                                          '](https://)',
                                          'link text',
                                        )
                                      }
                                      className="p-1.5 rounded-lg text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                                      title="Insert Link"
                                      aria-label="Insert Link"
                                    >
                                      <Link2 className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        formatBlockBody(block.id, 'wrap', '`', '`', 'code')
                                      }
                                      className="p-1.5 rounded-lg text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                                      title="Inline Code"
                                      aria-label="Inline Code"
                                    >
                                      <Code className="w-3.5 h-3.5" />
                                    </button>
                                    <span className="w-px h-4 bg-neutral-200 mx-0.5" aria-hidden="true" />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        formatBlockBody(block.id, 'line', '### ', '', 'Subheading')
                                      }
                                      className="p-1.5 rounded-lg text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                                      title="Subheading"
                                      aria-label="Subheading"
                                    >
                                      <Heading3 className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        formatBlockBody(block.id, 'line', '- ', '', 'List item')
                                      }
                                      className="p-1.5 rounded-lg text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                                      title="Bullet List"
                                      aria-label="Bullet List"
                                    >
                                      <List className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        formatBlockBody(block.id, 'line', '1. ', '', 'Step item')
                                      }
                                      className="p-1.5 rounded-lg text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                                      title="Numbered List"
                                      aria-label="Numbered List"
                                    >
                                      <ListOrdered className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        formatBlockBody(block.id, 'line', '> ', '', 'Quote')
                                      }
                                      className="p-1.5 rounded-lg text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                                      title="Quote"
                                      aria-label="Quote"
                                    >
                                      <Quote className="w-3.5 h-3.5" />
                                    </button>
                                  </div>

                                  {/* Font Size Selector with Icon */}
                                  <div
                                    className="inline-flex items-center gap-1 pl-2 border-l border-neutral-200"
                                    title="Body Font Size"
                                  >
                                    <Type className="w-3.5 h-3.5 text-neutral-400 mr-0.5" />
                                    {(
                                      [
                                        ['sm', 'S'],
                                        ['base', 'M'],
                                        ['lg', 'L'],
                                      ] as const
                                    ).map(([szVal, szLabel]) => (
                                      <button
                                        key={szVal}
                                        type="button"
                                        onClick={() =>
                                          updateBlock(block.id, (b) =>
                                            b.type === 'text' ? { ...b, fontSize: szVal } : b,
                                          )
                                        }
                                        className={`px-2 py-0.5 rounded-md text-[11px] font-semibold cursor-pointer ${
                                          block.fontSize === szVal
                                            ? 'bg-neutral-950 text-white'
                                            : 'text-neutral-600 hover:bg-neutral-100'
                                        }`}
                                      >
                                        {szLabel}
                                      </button>
                                    ))}
                                  </div>
                                </div>

                                {isPreview ? (
                                  <div className="rounded-xl border border-neutral-200 bg-white p-4 min-h-[120px]">
                                    <RichMarkdown
                                      content={block.body}
                                      fontSize={block.fontSize}
                                      compact
                                    />
                                  </div>
                                ) : (
                                  <textarea
                                    ref={(el) => {
                                      bodyTextareaRefs.current[block.id] = el;
                                    }}
                                    rows={5}
                                    value={block.body}
                                    onChange={(e) =>
                                      updateBlock(block.id, (b) =>
                                        b.type === 'text' ? { ...b, body: e.target.value } : b,
                                      )
                                    }
                                    placeholder="Write or paste your content..."
                                    className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 bg-white text-sm leading-relaxed"
                                  />
                                )}
                              </div>
                            </div>
                          );
                        })()}

                        {block.type === 'image' && (
                          <div className="space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                              <div>
                                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                  Image URL
                                </label>
                                <div className="flex gap-2">
                                  <input
                                    type="text"
                                    value={block.imageUrl}
                                    onChange={(e) =>
                                      updateBlock(block.id, (b) =>
                                        b.type === 'image' ? { ...b, imageUrl: e.target.value } : b,
                                      )
                                    }
                                    className="flex-1 px-3 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-mono min-w-0"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPickerTarget({ kind: 'block', blockId: block.id })
                                    }
                                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold hover:bg-neutral-50 cursor-pointer shrink-0"
                                  >
                                    <ImageIcon className="w-3.5 h-3.5" />
                                    <span>Library</span>
                                  </button>
                                </div>
                              </div>
                              <div>
                                <div className="flex items-center justify-between gap-2 mb-1">
                                  <label className="text-xs font-semibold text-neutral-700">
                                    Alt Text (SEO)
                                  </label>
                                  <button
                                    type="button"
                                    disabled={altGeneratingKey !== null}
                                    onClick={() =>
                                      void generateAiAltForTargets(
                                        `block:${block.id}`,
                                        [
                                          {
                                            key: `block:${block.id}`,
                                            imageUrl: block.imageUrl,
                                            contextHeading: editing.title || '',
                                            contextBody: block.caption || '',
                                            currentAlt: block.alt,
                                          },
                                        ],
                                        (map) => {
                                          const val = map.get(`block:${block.id}`);
                                          if (val) {
                                            updateBlock(block.id, (b) =>
                                              b.type === 'image' ? { ...b, alt: val } : b,
                                            );
                                          }
                                        },
                                      )
                                    }
                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#7c3aed] hover:underline disabled:opacity-50 cursor-pointer"
                                  >
                                    {altGeneratingKey === `block:${block.id}` ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <Sparkles className="w-3 h-3" />
                                    )}
                                    <span>AI Alt</span>
                                  </button>
                                </div>
                                <input
                                  type="text"
                                  value={block.alt}
                                  onChange={(e) =>
                                    updateBlock(block.id, (b) =>
                                      b.type === 'image' ? { ...b, alt: e.target.value } : b,
                                    )
                                  }
                                  placeholder="Describe image for search engines"
                                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                  Caption (optional)
                                </label>
                                <input
                                  type="text"
                                  value={block.caption}
                                  onChange={(e) =>
                                    updateBlock(block.id, (b) =>
                                      b.type === 'image' ? { ...b, caption: e.target.value } : b,
                                    )
                                  }
                                  placeholder="Optional caption below image"
                                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                                />
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                              <div>
                                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                  Image Alignment
                                </label>
                                <select
                                  value={block.align}
                                  onChange={(e) =>
                                    updateBlock(block.id, (b) =>
                                      b.type === 'image'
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
                                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-xs"
                                >
                                  <option value="left">Align Left</option>
                                  <option value="center">Align Center</option>
                                  <option value="right">Align Right</option>
                                  <option value="full">Full Width (100%)</option>
                                </select>
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                  Image Width ({block.widthPercent}%)
                                </label>
                                <input
                                  type="range"
                                  min={25}
                                  max={100}
                                  step={5}
                                  disabled={block.align === 'full'}
                                  value={block.align === 'full' ? 100 : block.widthPercent}
                                  onChange={(e) =>
                                    updateBlock(block.id, (b) =>
                                      b.type === 'image'
                                        ? { ...b, widthPercent: Number(e.target.value) }
                                        : b,
                                    )
                                  }
                                  className="w-full accent-[#7c3aed] mt-2"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                  Corners ({block.imageRounded}px)
                                </label>
                                <input
                                  type="range"
                                  min={0}
                                  max={36}
                                  step={2}
                                  value={block.imageRounded}
                                  onChange={(e) =>
                                    updateBlock(block.id, (b) =>
                                      b.type === 'image'
                                        ? { ...b, imageRounded: Number(e.target.value) }
                                        : b,
                                    )
                                  }
                                  className="w-full accent-[#7c3aed] mt-2"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                  Shadow
                                </label>
                                <select
                                  value={block.shadow}
                                  onChange={(e) =>
                                    updateBlock(block.id, (b) =>
                                      b.type === 'image'
                                        ? {
                                            ...b,
                                            shadow: e.target.value as 'none' | 'sm' | 'md' | 'lg',
                                          }
                                        : b,
                                    )
                                  }
                                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-xs"
                                >
                                  <option value="none">None</option>
                                  <option value="sm">Soft</option>
                                  <option value="md">Medium</option>
                                  <option value="lg">Deep</option>
                                </select>
                              </div>
                            </div>
                          </div>
                        )}

                        {block.type === 'image_text' && (
                          <div className="space-y-4">
                            {/* Visual Placement Bar */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                              <div>
                                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                  Image Position
                                </label>
                                <select
                                  value={block.layout}
                                  onChange={(e) =>
                                    updateBlock(block.id, (b) =>
                                      b.type === 'image_text'
                                        ? {
                                            ...b,
                                            layout: e.target.value as
                                              | 'image-left'
                                              | 'image-right'
                                              | 'image-top'
                                              | 'image-bottom',
                                          }
                                        : b,
                                    )
                                  }
                                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold"
                                >
                                  <option value="image-left">Image Left · Text Right</option>
                                  <option value="image-right">Image Right · Text Left</option>
                                  <option value="image-top">Image Top · Text Below</option>
                                  <option value="image-bottom">Text Top · Image Below</option>
                                </select>
                              </div>

                              <div>
                                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                  Image Width Split
                                </label>
                                <select
                                  value={block.imageRatio}
                                  disabled={
                                    block.layout === 'image-top' ||
                                    block.layout === 'image-bottom'
                                  }
                                  onChange={(e) =>
                                    updateBlock(block.id, (b) =>
                                      b.type === 'image_text'
                                        ? {
                                            ...b,
                                            imageRatio: Number(e.target.value) as
                                              | 33
                                              | 40
                                              | 50
                                              | 60,
                                          }
                                        : b,
                                    )
                                  }
                                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-xs disabled:opacity-50"
                                >
                                  <option value={33}>33% Image / 67% Text</option>
                                  <option value={40}>40% Image / 60% Text</option>
                                  <option value={50}>50% Image / 50% Text</option>
                                  <option value={60}>60% Image / 40% Text</option>
                                </select>
                              </div>

                              <div>
                                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                  Vertical Align
                                </label>
                                <select
                                  value={block.verticalAlign}
                                  onChange={(e) =>
                                    updateBlock(block.id, (b) =>
                                      b.type === 'image_text'
                                        ? {
                                            ...b,
                                            verticalAlign: e.target.value as
                                              | 'start'
                                              | 'center'
                                              | 'end',
                                          }
                                        : b,
                                    )
                                  }
                                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-xs"
                                >
                                  <option value="start">Align Top</option>
                                  <option value="center">Align Middle</option>
                                  <option value="end">Align Bottom</option>
                                </select>
                              </div>

                              <div>
                                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                  Gap ({block.gap}px) · Radius ({block.imageRounded}px)
                                </label>
                                <div className="flex items-center gap-2 pt-1.5">
                                  <input
                                    type="range"
                                    min={8}
                                    max={56}
                                    step={4}
                                    value={block.gap}
                                    title="Gap between image and text"
                                    onChange={(e) =>
                                      updateBlock(block.id, (b) =>
                                        b.type === 'image_text'
                                          ? { ...b, gap: Number(e.target.value) }
                                          : b,
                                      )
                                    }
                                    className="w-1/2 accent-[#7c3aed]"
                                  />
                                  <input
                                    type="range"
                                    min={0}
                                    max={32}
                                    step={2}
                                    value={block.imageRounded}
                                    title="Image corner radius"
                                    onChange={(e) =>
                                      updateBlock(block.id, (b) =>
                                        b.type === 'image_text'
                                          ? { ...b, imageRounded: Number(e.target.value) }
                                          : b,
                                      )
                                    }
                                    className="w-1/2 accent-[#f58a4f]"
                                  />
                                </div>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                              <div>
                                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                  Image URL
                                </label>
                                <div className="flex gap-2">
                                  <input
                                    type="text"
                                    value={block.imageUrl}
                                    onChange={(e) =>
                                      updateBlock(block.id, (b) =>
                                        b.type === 'image_text'
                                          ? { ...b, imageUrl: e.target.value }
                                          : b,
                                      )
                                    }
                                    className="flex-1 px-3 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-mono min-w-0"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPickerTarget({ kind: 'block', blockId: block.id })
                                    }
                                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold hover:bg-neutral-50 cursor-pointer shrink-0"
                                  >
                                    <ImageIcon className="w-3.5 h-3.5" />
                                    <span>Library</span>
                                  </button>
                                </div>
                              </div>
                              <div>
                                <div className="flex items-center justify-between gap-2 mb-1">
                                  <label className="text-xs font-semibold text-neutral-700">
                                    Image Alt Text (SEO)
                                  </label>
                                  <button
                                    type="button"
                                    disabled={altGeneratingKey !== null}
                                    onClick={() =>
                                      void generateAiAltForTargets(
                                        `block:${block.id}`,
                                        [
                                          {
                                            key: `block:${block.id}`,
                                            imageUrl: block.imageUrl,
                                            contextHeading: block.heading || editing.title || '',
                                            contextBody: block.body.slice(0, 260),
                                            currentAlt: block.alt,
                                          },
                                        ],
                                        (map) => {
                                          const val = map.get(`block:${block.id}`);
                                          if (val) {
                                            updateBlock(block.id, (b) =>
                                              b.type === 'image_text' ? { ...b, alt: val } : b,
                                            );
                                          }
                                        },
                                      )
                                    }
                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#7c3aed] hover:underline disabled:opacity-50 cursor-pointer"
                                  >
                                    {altGeneratingKey === `block:${block.id}` ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <Sparkles className="w-3 h-3" />
                                    )}
                                    <span>AI Alt</span>
                                  </button>
                                </div>
                                <input
                                  type="text"
                                  value={block.alt}
                                  onChange={(e) =>
                                    updateBlock(block.id, (b) =>
                                      b.type === 'image_text' ? { ...b, alt: e.target.value } : b,
                                    )
                                  }
                                  placeholder="Describe visual for search engines"
                                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                  Image Caption (optional)
                                </label>
                                <input
                                  type="text"
                                  value={block.caption}
                                  onChange={(e) =>
                                    updateBlock(block.id, (b) =>
                                      b.type === 'image_text'
                                        ? { ...b, caption: e.target.value }
                                        : b,
                                    )
                                  }
                                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                                />
                              </div>
                            </div>

                            <div className="space-y-2.5">
                              <div>
                                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                  Section Heading (optional)
                                </label>
                                <input
                                  type="text"
                                  value={block.heading}
                                  onChange={(e) =>
                                    updateBlock(block.id, (b) =>
                                      b.type === 'image_text'
                                        ? { ...b, heading: e.target.value }
                                        : b,
                                    )
                                  }
                                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                                />
                              </div>
                              <div>
                                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                                  <span className="text-xs font-semibold text-neutral-700">
                                    Companion Text
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setTextPreviewMap((prev) => ({
                                        ...prev,
                                        [block.id]: !prev[block.id],
                                      }))
                                    }
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                                      textPreviewMap[block.id]
                                        ? 'bg-neutral-950 text-white border-neutral-950'
                                        : 'bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50'
                                    }`}
                                  >
                                    <Eye className="w-3 h-3" />
                                    <span>{textPreviewMap[block.id] ? 'Edit' : 'Preview'}</span>
                                  </button>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2 p-1.5 mb-2 rounded-xl bg-white border border-neutral-200">
                                  <div className="flex flex-wrap items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        formatBlockBody(block.id, 'wrap', '**', '**', 'bold text')
                                      }
                                      className="p-1.5 rounded-lg text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                                      title="Bold"
                                      aria-label="Bold"
                                    >
                                      <Bold className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        formatBlockBody(block.id, 'wrap', '*', '*', 'italic text')
                                      }
                                      className="p-1.5 rounded-lg text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                                      title="Italic"
                                      aria-label="Italic"
                                    >
                                      <Italic className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        formatBlockBody(
                                          block.id,
                                          'wrap',
                                          '[',
                                          '](https://)',
                                          'link text',
                                        )
                                      }
                                      className="p-1.5 rounded-lg text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                                      title="Insert Link"
                                      aria-label="Insert Link"
                                    >
                                      <Link2 className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        formatBlockBody(block.id, 'wrap', '`', '`', 'code')
                                      }
                                      className="p-1.5 rounded-lg text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                                      title="Inline Code"
                                      aria-label="Inline Code"
                                    >
                                      <Code className="w-3.5 h-3.5" />
                                    </button>
                                    <span className="w-px h-4 bg-neutral-200 mx-0.5" aria-hidden="true" />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        formatBlockBody(block.id, 'line', '- ', '', 'List item')
                                      }
                                      className="p-1.5 rounded-lg text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                                      title="Bullet List"
                                      aria-label="Bullet List"
                                    >
                                      <List className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        formatBlockBody(block.id, 'line', '1. ', '', 'Step item')
                                      }
                                      className="p-1.5 rounded-lg text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                                      title="Numbered List"
                                      aria-label="Numbered List"
                                    >
                                      <ListOrdered className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        formatBlockBody(block.id, 'line', '> ', '', 'Quote')
                                      }
                                      className="p-1.5 rounded-lg text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                                      title="Quote"
                                      aria-label="Quote"
                                    >
                                      <Quote className="w-3.5 h-3.5" />
                                    </button>
                                  </div>

                                  <div
                                    className="inline-flex items-center gap-1 pl-2 border-l border-neutral-200"
                                    title="Text Font Size"
                                  >
                                    <Type className="w-3.5 h-3.5 text-neutral-400 mr-0.5" />
                                    {(
                                      [
                                        ['sm', 'S'],
                                        ['base', 'M'],
                                        ['lg', 'L'],
                                      ] as const
                                    ).map(([szVal, szLabel]) => (
                                      <button
                                        key={szVal}
                                        type="button"
                                        onClick={() =>
                                          updateBlock(block.id, (b) =>
                                            b.type === 'image_text' ? { ...b, fontSize: szVal } : b,
                                          )
                                        }
                                        className={`px-2 py-0.5 rounded-md text-[11px] font-semibold cursor-pointer ${
                                          (block.fontSize || 'base') === szVal
                                            ? 'bg-neutral-950 text-white'
                                            : 'text-neutral-600 hover:bg-neutral-100'
                                        }`}
                                      >
                                        {szLabel}
                                      </button>
                                    ))}
                                  </div>
                                </div>

                                {textPreviewMap[block.id] ? (
                                  <div className="rounded-xl border border-neutral-200 bg-white p-4 min-h-[100px]">
                                    <RichMarkdown
                                      content={block.body}
                                      fontSize={block.fontSize || 'base'}
                                      compact
                                    />
                                  </div>
                                ) : (
                                  <textarea
                                    ref={(el) => {
                                      bodyTextareaRefs.current[block.id] = el;
                                    }}
                                    rows={4}
                                    value={block.body}
                                    onChange={(e) =>
                                      updateBlock(block.id, (b) =>
                                        b.type === 'image_text'
                                          ? { ...b, body: e.target.value }
                                          : b,
                                      )
                                    }
                                    placeholder="Write companion text..."
                                    className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 bg-white text-sm leading-relaxed"
                                  />
                                )}
                              </div>
                            </div>
                          </div>
                        )}

                        {block.type === 'quote' && (
                          <div className="space-y-3">
                            <div>
                              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                Quote Text
                              </label>
                              <textarea
                                rows={3}
                                value={block.quote}
                                onChange={(e) =>
                                  updateBlock(block.id, (b) =>
                                    b.type === 'quote' ? { ...b, quote: e.target.value } : b,
                                  )
                                }
                                className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                              />
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                  Author / Source (optional)
                                </label>
                                <input
                                  type="text"
                                  value={block.author}
                                  onChange={(e) =>
                                    updateBlock(block.id, (b) =>
                                      b.type === 'quote' ? { ...b, author: e.target.value } : b,
                                    )
                                  }
                                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                  Quote Style
                                </label>
                                <select
                                  value={block.accent}
                                  onChange={(e) =>
                                    updateBlock(block.id, (b) =>
                                      b.type === 'quote'
                                        ? {
                                            ...b,
                                            accent: e.target.value as
                                              | 'orange'
                                              | 'purple'
                                              | 'dark'
                                              | 'minimal',
                                          }
                                        : b,
                                    )
                                  }
                                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                                >
                                  <option value="orange">Warm Peach Card</option>
                                  <option value="purple">Soft Violet Card</option>
                                  <option value="dark">Dark Slate Card</option>
                                  <option value="minimal">Minimal Left Accent Line</option>
                                </select>
                              </div>
                            </div>
                          </div>
                        )}

                        {block.type === 'cta' && (
                          <div className="space-y-3">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                  Title
                                </label>
                                <input
                                  type="text"
                                  value={block.title}
                                  onChange={(e) =>
                                    updateBlock(block.id, (b) =>
                                      b.type === 'cta' ? { ...b, title: e.target.value } : b,
                                    )
                                  }
                                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                  Button Alignment
                                </label>
                                <select
                                  value={block.buttonAlign}
                                  onChange={(e) =>
                                    updateBlock(block.id, (b) =>
                                      b.type === 'cta'
                                        ? {
                                            ...b,
                                            buttonAlign: e.target.value as
                                              | 'left'
                                              | 'center'
                                              | 'right',
                                          }
                                        : b,
                                    )
                                  }
                                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                                >
                                  <option value="left">Left</option>
                                  <option value="center">Center</option>
                                  <option value="right">Right</option>
                                </select>
                              </div>
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                Description
                              </label>
                              <textarea
                                rows={2}
                                value={block.description}
                                onChange={(e) =>
                                  updateBlock(block.id, (b) =>
                                    b.type === 'cta' ? { ...b, description: e.target.value } : b,
                                  )
                                }
                                className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                              />
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                  Button Label
                                </label>
                                <input
                                  type="text"
                                  value={block.buttonLabel}
                                  onChange={(e) =>
                                    updateBlock(block.id, (b) =>
                                      b.type === 'cta' ? { ...b, buttonLabel: e.target.value } : b,
                                    )
                                  }
                                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                  Button URL
                                </label>
                                <input
                                  type="text"
                                  value={block.buttonUrl}
                                  onChange={(e) =>
                                    updateBlock(block.id, (b) =>
                                      b.type === 'cta' ? { ...b, buttonUrl: e.target.value } : b,
                                    )
                                  }
                                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm font-mono"
                                />
                              </div>
                            </div>
                          </div>
                        )}

                        {block.type === 'html' && (() => {
                          const mode = htmlViewModes[block.id] || 'split';
                          const insertSnippet = (prefix: string, suffix = '', fallback = '') => {
                            const textarea = htmlTextareaRefs.current[block.id];
                            const current = block.html || '';
                            if (!textarea) {
                              const next = `${current}${current && !current.endsWith('\n') ? '\n' : ''}${prefix}${fallback}${suffix}`;
                              updateBlock(block.id, (b) =>
                                b.type === 'html' ? { ...b, html: next } : b,
                              );
                              return;
                            }
                            const start = textarea.selectionStart ?? current.length;
                            const end = textarea.selectionEnd ?? current.length;
                            const selected = current.slice(start, end) || fallback;
                            const replacement = `${prefix}${selected}${suffix}`;
                            const next = `${current.slice(0, start)}${replacement}${current.slice(end)}`;
                            updateBlock(block.id, (b) =>
                              b.type === 'html' ? { ...b, html: next } : b,
                            );
                            requestAnimationFrame(() => {
                              textarea.focus();
                              const caret = start + replacement.length;
                              textarea.setSelectionRange(caret, caret);
                            });
                          };

                          return (
                            <div className="space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <span className="text-xs font-bold text-neutral-900">
                                    HTML Post Editor (Blogger-style)
                                  </span>
                                  <p className="text-[11px] text-neutral-500">
                                    Paste or write HTML tags like &lt;h2&gt;, &lt;p&gt;, &lt;b&gt;, &lt;a&gt;, &lt;img&gt;, &lt;ul&gt;, &lt;table&gt;, &lt;blockquote&gt;, or styled &lt;div&gt;. Scripts are automatically stripped.
                                  </p>
                                </div>
                                <div className="inline-flex items-center gap-1 bg-white p-1 rounded-xl border border-neutral-200">
                                  {(
                                    [
                                      ['code', 'HTML Code'],
                                      ['split', 'Split'],
                                      ['preview', 'Preview'],
                                    ] as const
                                  ).map(([mVal, mLabel]) => (
                                    <button
                                      key={mVal}
                                      type="button"
                                      onClick={() =>
                                        setHtmlViewModes((prev) => ({ ...prev, [block.id]: mVal }))
                                      }
                                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                                        mode === mVal
                                          ? 'bg-neutral-950 text-white'
                                          : 'text-neutral-600 hover:text-neutral-950'
                                      }`}
                                    >
                                      {mLabel}
                                    </button>
                                  ))}
                                </div>
                              </div>

                              {/* Blogger HTML Icon Formatting Toolbar */}
                              <div className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-xl bg-white border border-neutral-200">
                                <div className="flex flex-wrap items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => insertSnippet('<h2>', '</h2>\n', 'Section Heading')}
                                    className="p-1.5 rounded-lg text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                                    title="Heading H2"
                                    aria-label="Heading H2"
                                  >
                                    <Heading2 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => insertSnippet('<h3>', '</h3>\n', 'Subheading')}
                                    className="p-1.5 rounded-lg text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                                    title="Heading H3"
                                    aria-label="Heading H3"
                                  >
                                    <Heading3 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => insertSnippet('<p>', '</p>\n', 'Paragraph text here.')}
                                    className="p-1.5 rounded-lg text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                                    title="Paragraph"
                                    aria-label="Paragraph"
                                  >
                                    <Pilcrow className="w-3.5 h-3.5" />
                                  </button>
                                  <span className="w-px h-4 bg-neutral-200 mx-0.5" aria-hidden="true" />
                                  <button
                                    type="button"
                                    onClick={() => insertSnippet('<b>', '</b>', 'bold text')}
                                    className="p-1.5 rounded-lg text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                                    title="Bold"
                                    aria-label="Bold"
                                  >
                                    <Bold className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => insertSnippet('<i>', '</i>', 'italic text')}
                                    className="p-1.5 rounded-lg text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                                    title="Italic"
                                    aria-label="Italic"
                                  >
                                    <Italic className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => insertSnippet('<u>', '</u>', 'underlined text')}
                                    className="p-1.5 rounded-lg text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                                    title="Underline"
                                    aria-label="Underline"
                                  >
                                    <Underline className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      insertSnippet('<a href="https://example.com" target="_blank">', '</a>', 'Link text')
                                    }
                                    className="p-1.5 rounded-lg text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                                    title="Insert Link"
                                    aria-label="Insert Link"
                                  >
                                    <Link2 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPickerTarget({ kind: 'html-block', blockId: block.id })
                                    }
                                    className="p-1.5 rounded-lg bg-[#f5f3ff] text-[#6d28d9] hover:bg-[#ede9fe] cursor-pointer"
                                    title="Insert Image from Media Library"
                                    aria-label="Insert Image from Media Library"
                                  >
                                    <ImageIcon className="w-3.5 h-3.5" />
                                  </button>
                                  <span className="w-px h-4 bg-neutral-200 mx-0.5" aria-hidden="true" />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      insertSnippet(
                                        '<ul>\n  <li>',
                                        '</li>\n  <li>Second item</li>\n</ul>\n',
                                        'First item',
                                      )
                                    }
                                    className="p-1.5 rounded-lg text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                                    title="Bullet List"
                                    aria-label="Bullet List"
                                  >
                                    <List className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      insertSnippet(
                                        '<ol>\n  <li>',
                                        '</li>\n  <li>Second step</li>\n</ol>\n',
                                        'First step',
                                      )
                                    }
                                    className="p-1.5 rounded-lg text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                                    title="Numbered List"
                                    aria-label="Numbered List"
                                  >
                                    <ListOrdered className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      insertSnippet('<blockquote>', '</blockquote>\n', 'Highlighted quote...')
                                    }
                                    className="p-1.5 rounded-lg text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                                    title="Quote"
                                    aria-label="Quote"
                                  >
                                    <Quote className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      insertSnippet(
                                        '<div style="background:#fff9f6; border:1px solid #f58a4f; border-radius:16px; padding:16px; margin:12px 0;">\n  <b>Note:</b> ',
                                        '\n</div>\n',
                                        'Important takeaway here.',
                                      )
                                    }
                                    className="p-1.5 rounded-lg text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                                    title="Styled Callout Box"
                                    aria-label="Styled Callout Box"
                                  >
                                    <Square className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      insertSnippet(
                                        '<table>\n  <thead><tr><th>Feature</th><th>Status</th></tr></thead>\n  <tbody>\n    <tr><td>Android</td><td>Live</td></tr>\n  </tbody>\n</table>\n',
                                        '',
                                        '',
                                      )
                                    }
                                    className="p-1.5 rounded-lg text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                                    title="Table"
                                    aria-label="Table"
                                  >
                                    <Table2 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => insertSnippet('<hr />\n', '', '')}
                                    className="p-1.5 rounded-lg text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                                    title="Divider"
                                    aria-label="Divider"
                                  >
                                    <Minus className="w-3.5 h-3.5" />
                                  </button>
                                </div>

                                <div
                                  className="inline-flex items-center gap-1 pl-2 border-l border-neutral-200"
                                  title="Wrap selection with Font Size"
                                >
                                  <Type className="w-3.5 h-3.5 text-neutral-400 mr-0.5" />
                                  {(
                                    [
                                      ['14px', 'S'],
                                      ['16px', 'M'],
                                      ['20px', 'L'],
                                    ] as const
                                  ).map(([pxVal, lbl]) => (
                                    <button
                                      key={pxVal}
                                      type="button"
                                      onClick={() =>
                                        insertSnippet(
                                          `<span style="font-size:${pxVal};">`,
                                          '</span>',
                                          'sized text',
                                        )
                                      }
                                      className="px-2 py-0.5 rounded-md text-[11px] font-semibold text-neutral-600 hover:bg-neutral-100 cursor-pointer"
                                    >
                                      {lbl}
                                    </button>
                                  ))}
                                </div>
                              </div>

                              <div
                                className={`grid gap-3 ${
                                  mode === 'split' ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'
                                }`}
                              >
                                {mode !== 'preview' && (
                                  <div>
                                    <textarea
                                      ref={(el) => {
                                        htmlTextareaRefs.current[block.id] = el;
                                      }}
                                      rows={11}
                                      value={block.html}
                                      onChange={(e) =>
                                        updateBlock(block.id, (b) =>
                                          b.type === 'html' ? { ...b, html: e.target.value } : b,
                                        )
                                      }
                                      placeholder="<h2>Your Blogger HTML title</h2>&#10;<p>Write or paste HTML markup directly here...</p>"
                                      spellCheck={false}
                                      className="w-full px-3.5 py-3 rounded-xl border border-neutral-200 bg-neutral-950 text-neutral-100 font-mono text-xs leading-relaxed"
                                    />
                                  </div>
                                )}

                                {mode !== 'code' && (
                                  <div className="rounded-xl border border-neutral-200 bg-white p-4 overflow-x-auto min-h-[220px]">
                                    <div className="text-[10px] font-semibold uppercase tracking-wider text-neutral-400 mb-2">
                                      Live HTML Output Preview
                                    </div>
                                    <div className="max-w-none">
                                      {block.html.trim() ? (
                                        renderSafeHtmlToReact(block.html)
                                      ) : (
                                        <p className="text-xs text-neutral-400 italic">
                                          HTML preview will appear here as you type...
                                        </p>
                                      )}
                                    </div>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })()}

                        {block.type === 'columns' && (() => {
                          const targetCount = block.columns * block.rows;
                          const updateGridCell = (
                            cellId: string,
                            patch: Partial<GridColumnItem>,
                          ) => {
                            updateBlock(block.id, (b) =>
                              b.type === 'columns'
                                ? {
                                    ...b,
                                    items: b.items.map((it) =>
                                      it.id === cellId ? { ...it, ...patch } : it,
                                    ),
                                  }
                                : b,
                            );
                          };
                          const applyGridDims = (nextCols: 1 | 2 | 3 | 4, nextRows: number) => {
                            const needed = nextCols * nextRows;
                            updateBlock(block.id, (b) => {
                              if (b.type !== 'columns') return b;
                              const nextItems = [...b.items];
                              while (nextItems.length < needed) {
                                nextItems.push(makeDefaultGridCell(nextItems.length + 1));
                              }
                              return {
                                ...b,
                                columns: nextCols,
                                rows: nextRows,
                                items: nextItems,
                              };
                            });
                          };

                          return (
                            <div className="space-y-4">
                              {/* Grid Dimensions & Spacing Controls */}
                              <div className="rounded-xl border border-neutral-200 bg-white p-3.5 space-y-3">
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                  <div className="md:col-span-2">
                                    <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                      Grid Section Heading (optional)
                                    </label>
                                    <input
                                      type="text"
                                      value={block.heading}
                                      onChange={(e) =>
                                        updateBlock(block.id, (b) =>
                                          b.type === 'columns'
                                            ? { ...b, heading: e.target.value }
                                            : b,
                                        )
                                      }
                                      placeholder="e.g. Feature Highlights or Comparison"
                                      className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-sm"
                                    />
                                  </div>
                                  <div className="flex items-end pb-1.5">
                                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-700 cursor-pointer">
                                      <input
                                        type="checkbox"
                                        checked={block.equalHeight}
                                        onChange={(e) =>
                                          updateBlock(block.id, (b) =>
                                            b.type === 'columns'
                                              ? { ...b, equalHeight: e.target.checked }
                                              : b,
                                          )
                                        }
                                        className="w-4 h-4 accent-[#7c3aed]"
                                      />
                                      <span>Equal height row cells</span>
                                    </label>
                                  </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1 border-t border-neutral-100">
                                  <div>
                                    <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                                      Columns (Desktop)
                                    </label>
                                    <div className="grid grid-cols-4 gap-1 bg-neutral-50 p-1 rounded-xl border border-neutral-200">
                                      {([1, 2, 3, 4] as const).map((colCount) => (
                                        <button
                                          key={colCount}
                                          type="button"
                                          onClick={() => applyGridDims(colCount, block.rows)}
                                          className={`py-1 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                                            block.columns === colCount
                                              ? 'bg-neutral-950 text-white'
                                              : 'text-neutral-600 hover:bg-white'
                                          }`}
                                        >
                                          {colCount}
                                        </button>
                                      ))}
                                    </div>
                                  </div>

                                  <div>
                                    <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                                      Rows ({block.rows})
                                    </label>
                                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-1 bg-neutral-50 p-1 rounded-xl border border-neutral-200">
                                      {[1, 2, 3, 4, 5, 6].map((rowCount) => (
                                        <button
                                          key={rowCount}
                                          type="button"
                                          onClick={() => applyGridDims(block.columns, rowCount)}
                                          className={`py-1 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                                            block.rows === rowCount
                                              ? 'bg-[#7c3aed] text-white'
                                              : 'text-neutral-600 hover:bg-white'
                                          }`}
                                        >
                                          {rowCount}
                                        </button>
                                      ))}
                                    </div>
                                  </div>

                                  <div>
                                    <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                                      Column Gap ({block.columnGap}px)
                                    </label>
                                    <input
                                      type="range"
                                      min={0}
                                      max={48}
                                      step={2}
                                      value={block.columnGap}
                                      onChange={(e) =>
                                        updateBlock(block.id, (b) =>
                                          b.type === 'columns'
                                            ? { ...b, columnGap: Number(e.target.value) }
                                            : b,
                                        )
                                      }
                                      className="w-full accent-[#7c3aed] mt-2"
                                    />
                                  </div>

                                  <div>
                                    <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                                      Row Gap ({block.rowGap}px)
                                    </label>
                                    <input
                                      type="range"
                                      min={0}
                                      max={48}
                                      step={2}
                                      value={block.rowGap}
                                      onChange={(e) =>
                                        updateBlock(block.id, (b) =>
                                          b.type === 'columns'
                                            ? { ...b, rowGap: Number(e.target.value) }
                                            : b,
                                        )
                                      }
                                      className="w-full accent-[#f58a4f] mt-2"
                                    />
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-100">
                                  <span className="text-[11px] font-medium text-neutral-500">
                                    Grid target: {block.columns} cols × {block.rows} rows ({block.items.length} cells active)
                                  </span>
                                  <div className="flex flex-wrap items-center gap-2">
                                    {block.items.length > targetCount && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          updateBlock(block.id, (b) =>
                                            b.type === 'columns'
                                              ? {
                                                  ...b,
                                                  items: b.items.slice(0, Math.max(1, targetCount)),
                                                }
                                              : b,
                                          )
                                        }
                                        className="px-2.5 py-1 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 text-[11px] font-semibold hover:bg-amber-100 cursor-pointer"
                                      >
                                        Trim to {targetCount} cells
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateBlock(block.id, (b) =>
                                          b.type === 'columns'
                                            ? {
                                                ...b,
                                                items: [
                                                  ...b.items,
                                                  makeDefaultGridCell(b.items.length + 1),
                                                ],
                                              }
                                            : b,
                                        )
                                      }
                                      className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-neutral-950 text-white text-[11px] font-semibold hover:bg-neutral-800 cursor-pointer"
                                    >
                                      <Plus className="w-3 h-3" />
                                      <span>Add Cell</span>
                                    </button>
                                  </div>
                                </div>
                              </div>

                              {/* Editable Cells */}
                              <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                                {block.items.map((cell, cIdx) => {
                                  const refKey = `${block.id}_${cell.id}`;
                                  const isCellPreview = Boolean(textPreviewMap[refKey]);
                                  return (
                                    <div
                                      key={cell.id}
                                      className="rounded-xl border border-neutral-200 bg-white p-3.5 space-y-3"
                                    >
                                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-neutral-100">
                                        <span className="font-mono text-xs font-bold text-neutral-800">
                                          Cell #{cIdx + 1}
                                        </span>
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          {block.columns >= 2 && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                updateGridCell(cell.id, {
                                                  colSpan: cell.colSpan === 2 ? 1 : 2,
                                                })
                                              }
                                              className={`px-2 py-0.5 rounded-md border text-[10px] font-bold cursor-pointer ${
                                                cell.colSpan === 2
                                                  ? 'bg-[#7c3aed] text-white border-[#7c3aed]'
                                                  : 'bg-neutral-50 text-neutral-600 border-neutral-200'
                                              }`}
                                              title="Span across 2 columns on desktop"
                                            >
                                              {cell.colSpan} Col Span
                                            </button>
                                          )}
                                          {block.rows >= 2 && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                updateGridCell(cell.id, {
                                                  rowSpan: cell.rowSpan === 2 ? 1 : 2,
                                                })
                                              }
                                              className={`px-2 py-0.5 rounded-md border text-[10px] font-bold cursor-pointer ${
                                                cell.rowSpan === 2
                                                  ? 'bg-[#f58a4f] text-white border-[#f58a4f]'
                                                  : 'bg-neutral-50 text-neutral-600 border-neutral-200'
                                              }`}
                                              title="Span across 2 rows on desktop"
                                            >
                                              {cell.rowSpan} Row Span
                                            </button>
                                          )}
                                          <button
                                            type="button"
                                            disabled={cIdx === 0}
                                            onClick={() =>
                                              updateBlock(block.id, (b) => {
                                                if (b.type !== 'columns' || cIdx === 0) return b;
                                                const next = [...b.items];
                                                [next[cIdx - 1], next[cIdx]] = [
                                                  next[cIdx],
                                                  next[cIdx - 1],
                                                ];
                                                return { ...b, items: next };
                                              })
                                            }
                                            className="p-1 rounded text-neutral-500 hover:bg-neutral-100 disabled:opacity-30 cursor-pointer"
                                            title="Move cell up"
                                          >
                                            <ArrowUp className="w-3.5 h-3.5" />
                                          </button>
                                          <button
                                            type="button"
                                            disabled={cIdx === block.items.length - 1}
                                            onClick={() =>
                                              updateBlock(block.id, (b) => {
                                                if (
                                                  b.type !== 'columns' ||
                                                  cIdx >= b.items.length - 1
                                                ) {
                                                  return b;
                                                }
                                                const next = [...b.items];
                                                [next[cIdx], next[cIdx + 1]] = [
                                                  next[cIdx + 1],
                                                  next[cIdx],
                                                ];
                                                return { ...b, items: next };
                                              })
                                            }
                                            className="p-1 rounded text-neutral-500 hover:bg-neutral-100 disabled:opacity-30 cursor-pointer"
                                            title="Move cell down"
                                          >
                                            <ArrowDown className="w-3.5 h-3.5" />
                                          </button>
                                          <button
                                            type="button"
                                            disabled={block.items.length <= 1}
                                            onClick={() =>
                                              updateBlock(block.id, (b) =>
                                                b.type === 'columns' && b.items.length > 1
                                                  ? {
                                                      ...b,
                                                      items: b.items.filter(
                                                        (it) => it.id !== cell.id,
                                                      ),
                                                    }
                                                  : b,
                                              )
                                            }
                                            className="p-1 rounded text-neutral-400 hover:text-red-600 disabled:opacity-30 cursor-pointer"
                                            title="Remove cell"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        </div>
                                      </div>

                                      <div>
                                        <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                                          Cell Title (optional)
                                        </label>
                                        <input
                                          type="text"
                                          value={cell.title}
                                          onChange={(e) =>
                                            updateGridCell(cell.id, { title: e.target.value })
                                          }
                                          className="w-full px-3 py-1.5 rounded-xl border border-neutral-200 text-xs font-medium"
                                        />
                                      </div>

                                      {/* Cell Body with Icon Formatting Toolbar */}
                                      <div>
                                        <div className="flex items-center justify-between gap-2 mb-1">
                                          <span className="text-[11px] font-semibold text-neutral-600">
                                            Cell Content
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setTextPreviewMap((prev) => ({
                                                ...prev,
                                                [refKey]: !prev[refKey],
                                              }))
                                            }
                                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold cursor-pointer ${
                                              isCellPreview
                                                ? 'bg-neutral-950 text-white border-neutral-950'
                                                : 'bg-neutral-50 text-neutral-600 border-neutral-200'
                                            }`}
                                          >
                                            <Eye className="w-3 h-3" />
                                            <span>{isCellPreview ? 'Edit' : 'Preview'}</span>
                                          </button>
                                        </div>

                                        <div className="flex flex-wrap items-center justify-between gap-1.5 p-1 mb-1.5 rounded-xl bg-neutral-50 border border-neutral-200">
                                          <div className="flex flex-wrap items-center gap-0.5">
                                            <button
                                              type="button"
                                              onClick={() =>
                                                formatGridCellBody(
                                                  block.id,
                                                  cell.id,
                                                  'wrap',
                                                  '**',
                                                  '**',
                                                  'bold',
                                                )
                                              }
                                              className="p-1 rounded text-neutral-700 hover:bg-white cursor-pointer"
                                              title="Bold"
                                              aria-label="Bold"
                                            >
                                              <Bold className="w-3.5 h-3.5" />
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                formatGridCellBody(
                                                  block.id,
                                                  cell.id,
                                                  'wrap',
                                                  '*',
                                                  '*',
                                                  'italic',
                                                )
                                              }
                                              className="p-1 rounded text-neutral-700 hover:bg-white cursor-pointer"
                                              title="Italic"
                                              aria-label="Italic"
                                            >
                                              <Italic className="w-3.5 h-3.5" />
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                formatGridCellBody(
                                                  block.id,
                                                  cell.id,
                                                  'wrap',
                                                  '[',
                                                  '](https://)',
                                                  'link',
                                                )
                                              }
                                              className="p-1 rounded text-neutral-700 hover:bg-white cursor-pointer"
                                              title="Insert Link"
                                              aria-label="Insert Link"
                                            >
                                              <Link2 className="w-3.5 h-3.5" />
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                formatGridCellBody(
                                                  block.id,
                                                  cell.id,
                                                  'wrap',
                                                  '`',
                                                  '`',
                                                  'code',
                                                )
                                              }
                                              className="p-1 rounded text-neutral-700 hover:bg-white cursor-pointer"
                                              title="Inline Code"
                                              aria-label="Inline Code"
                                            >
                                              <Code className="w-3.5 h-3.5" />
                                            </button>
                                            <span
                                              className="w-px h-3.5 bg-neutral-200 mx-0.5"
                                              aria-hidden="true"
                                            />
                                            <button
                                              type="button"
                                              onClick={() =>
                                                formatGridCellBody(
                                                  block.id,
                                                  cell.id,
                                                  'line',
                                                  '- ',
                                                  '',
                                                  'Item',
                                                )
                                              }
                                              className="p-1 rounded text-neutral-700 hover:bg-white cursor-pointer"
                                              title="Bullet List"
                                              aria-label="Bullet List"
                                            >
                                              <List className="w-3.5 h-3.5" />
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                formatGridCellBody(
                                                  block.id,
                                                  cell.id,
                                                  'line',
                                                  '1. ',
                                                  '',
                                                  'Item',
                                                )
                                              }
                                              className="p-1 rounded text-neutral-700 hover:bg-white cursor-pointer"
                                              title="Numbered List"
                                              aria-label="Numbered List"
                                            >
                                              <ListOrdered className="w-3.5 h-3.5" />
                                            </button>
                                          </div>
                                          <div className="flex items-center gap-0.5 pl-1 border-l border-neutral-200">
                                            <Type className="w-3 h-3 text-neutral-400 mr-0.5" />
                                            {(['sm', 'base', 'lg'] as const).map((fs) => (
                                              <button
                                                key={fs}
                                                type="button"
                                                onClick={() =>
                                                  updateGridCell(cell.id, { fontSize: fs })
                                                }
                                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                                                  cell.fontSize === fs
                                                    ? 'bg-neutral-950 text-white'
                                                    : 'text-neutral-600 hover:bg-white'
                                                }`}
                                              >
                                                {fs === 'sm' ? 'S' : fs === 'lg' ? 'L' : 'M'}
                                              </button>
                                            ))}
                                          </div>
                                        </div>

                                        {isCellPreview ? (
                                          <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3 min-h-[84px]">
                                            <RichMarkdown
                                              content={cell.body}
                                              fontSize={cell.fontSize}
                                              compact
                                            />
                                          </div>
                                        ) : (
                                          <textarea
                                            ref={(el) => {
                                              bodyTextareaRefs.current[refKey] = el;
                                            }}
                                            rows={3}
                                            value={cell.body}
                                            onChange={(e) =>
                                              updateGridCell(cell.id, { body: e.target.value })
                                            }
                                            className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-xs leading-relaxed"
                                          />
                                        )}
                                      </div>

                                      {/* Optional Cell Image */}
                                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-neutral-100">
                                        <div>
                                          <label className="block text-[10px] font-semibold text-neutral-600 mb-1">
                                            Image Placement
                                          </label>
                                          <select
                                            value={cell.imagePosition}
                                            onChange={(e) =>
                                              updateGridCell(cell.id, {
                                                imagePosition: e.target.value as
                                                  | 'top'
                                                  | 'bottom'
                                                  | 'none',
                                              })
                                            }
                                            className="w-full px-2 py-1.5 rounded-lg border border-neutral-200 bg-white text-[11px]"
                                          >
                                            <option value="top">Top</option>
                                            <option value="bottom">Bottom</option>
                                            <option value="none">Hide Image</option>
                                          </select>
                                        </div>
                                        <div className="sm:col-span-2">
                                          <label className="block text-[10px] font-semibold text-neutral-600 mb-1">
                                            Image URL (optional)
                                          </label>
                                          <div className="flex gap-1.5">
                                            <input
                                              type="text"
                                              value={cell.imageUrl}
                                              onChange={(e) =>
                                                updateGridCell(cell.id, {
                                                  imageUrl: e.target.value,
                                                })
                                              }
                                              placeholder="/uploads/..."
                                              className="flex-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 text-[11px] font-mono min-w-0"
                                            />
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setPickerTarget({
                                                  kind: 'grid-cell',
                                                  blockId: block.id,
                                                  cellId: cell.id,
                                                })
                                              }
                                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-neutral-50 text-[11px] font-semibold hover:bg-neutral-100 cursor-pointer shrink-0"
                                            >
                                              <ImageIcon className="w-3 h-3" />
                                              <span>Pick</span>
                                            </button>
                                          </div>
                                        </div>
                                      </div>

                                      {cell.imageUrl.trim() && cell.imagePosition !== 'none' && (
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                          <div className="flex gap-1.5">
                                            <input
                                              type="text"
                                              value={cell.alt}
                                              onChange={(e) =>
                                                updateGridCell(cell.id, { alt: e.target.value })
                                              }
                                              placeholder="Image Alt Text (SEO)"
                                              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-neutral-200 text-[11px]"
                                            />
                                            <button
                                              type="button"
                                              disabled={altGeneratingKey !== null}
                                              onClick={() =>
                                                void generateAiAltForTargets(
                                                  `cell:${cell.id}`,
                                                  [
                                                    {
                                                      key: `cell:${cell.id}`,
                                                      imageUrl: cell.imageUrl,
                                                      contextHeading:
                                                        cell.title || block.heading || editing.title || '',
                                                      contextBody: cell.body.slice(0, 220),
                                                      currentAlt: cell.alt,
                                                    },
                                                  ],
                                                  (map) => {
                                                    const val = map.get(`cell:${cell.id}`);
                                                    if (val) updateGridCell(cell.id, { alt: val });
                                                  },
                                                )
                                              }
                                              title="Generate AI alt text"
                                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-neutral-200 text-[10px] font-semibold text-[#7c3aed] hover:bg-violet-50 disabled:opacity-50 cursor-pointer shrink-0"
                                            >
                                              {altGeneratingKey === `cell:${cell.id}` ? (
                                                <Loader2 className="w-3 h-3 animate-spin" />
                                              ) : (
                                                <Sparkles className="w-3 h-3" />
                                              )}
                                              <span>AI</span>
                                            </button>
                                          </div>
                                          <div className="flex items-center gap-2">
                                            <span className="text-[10px] font-semibold text-neutral-500 shrink-0">
                                              Img Radius ({cell.imageRounded}px)
                                            </span>
                                            <input
                                              type="range"
                                              min={0}
                                              max={28}
                                              step={2}
                                              value={cell.imageRounded}
                                              onChange={(e) =>
                                                updateGridCell(cell.id, {
                                                  imageRounded: Number(e.target.value),
                                                })
                                              }
                                              className="flex-1 accent-[#7c3aed]"
                                            />
                                          </div>
                                        </div>
                                      )}

                                      {/* Cell Align, Padding, Bg, Border & Button */}
                                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-neutral-100">
                                        <div>
                                          <label className="block text-[10px] font-semibold text-neutral-500 mb-1">
                                            Align
                                          </label>
                                          <div className="grid grid-cols-4 gap-0.5 bg-neutral-50 p-0.5 rounded-lg border border-neutral-200">
                                            {(
                                              [
                                                ['left', AlignLeft],
                                                ['center', AlignCenter],
                                                ['right', AlignRight],
                                                ['justify', AlignJustify],
                                              ] as const
                                            ).map(([val, Icon]) => (
                                              <button
                                                key={val}
                                                type="button"
                                                onClick={() =>
                                                  updateGridCell(cell.id, { textAlign: val })
                                                }
                                                className={`py-1 rounded flex items-center justify-center cursor-pointer ${
                                                  cell.textAlign === val
                                                    ? 'bg-neutral-950 text-white'
                                                    : 'text-neutral-500'
                                                }`}
                                                title={`Align ${val}`}
                                              >
                                                <Icon className="w-3 h-3" />
                                              </button>
                                            ))}
                                          </div>
                                        </div>

                                        <div>
                                          <label className="block text-[10px] font-semibold text-neutral-500 mb-1">
                                            Padding X / Y
                                          </label>
                                          <div className="grid grid-cols-2 gap-1">
                                            <input
                                              type="number"
                                              min={0}
                                              max={48}
                                              value={cell.paddingX}
                                              onChange={(e) =>
                                                updateGridCell(cell.id, {
                                                  paddingX: Number(e.target.value) || 0,
                                                })
                                              }
                                              className="w-full px-1.5 py-1 rounded-lg border border-neutral-200 text-[11px] font-mono"
                                            />
                                            <input
                                              type="number"
                                              min={0}
                                              max={48}
                                              value={cell.paddingY}
                                              onChange={(e) =>
                                                updateGridCell(cell.id, {
                                                  paddingY: Number(e.target.value) || 0,
                                                })
                                              }
                                              className="w-full px-1.5 py-1 rounded-lg border border-neutral-200 text-[11px] font-mono"
                                            />
                                          </div>
                                        </div>

                                        <div>
                                          <label className="block text-[10px] font-semibold text-neutral-500 mb-1">
                                            Background
                                          </label>
                                          <div className="flex flex-wrap items-center gap-1">
                                            {BG_PRESETS.slice(0, 5).map((p) => (
                                              <button
                                                key={p.label}
                                                type="button"
                                                onClick={() =>
                                                  updateGridCell(cell.id, { bgColor: p.value })
                                                }
                                                style={{
                                                  backgroundColor:
                                                    p.value === 'transparent'
                                                      ? '#ffffff'
                                                      : p.value,
                                                }}
                                                className={`w-5 h-5 rounded border text-[9px] font-bold flex items-center justify-center cursor-pointer ${
                                                  cell.bgColor === p.value
                                                    ? 'ring-2 ring-[#7c3aed] border-[#7c3aed]'
                                                    : 'border-neutral-300'
                                                }`}
                                                title={p.label}
                                              >
                                                {p.value === 'transparent' ? '×' : ''}
                                              </button>
                                            ))}
                                            <input
                                              type="color"
                                              value={
                                                cell.bgColor.startsWith('#')
                                                  ? cell.bgColor
                                                  : '#ffffff'
                                              }
                                              onChange={(e) =>
                                                updateGridCell(cell.id, {
                                                  bgColor: e.target.value,
                                                })
                                              }
                                              className="w-5 h-5 rounded border border-neutral-300 p-0 cursor-pointer"
                                            />
                                          </div>
                                        </div>

                                        <div>
                                          <label className="block text-[10px] font-semibold text-neutral-500 mb-1">
                                            Radius / Border
                                          </label>
                                          <div className="flex items-center gap-1.5">
                                            <input
                                              type="number"
                                              min={0}
                                              max={32}
                                              value={cell.borderRadius}
                                              onChange={(e) =>
                                                updateGridCell(cell.id, {
                                                  borderRadius: Number(e.target.value) || 0,
                                                })
                                              }
                                              className="w-12 px-1.5 py-1 rounded-lg border border-neutral-200 text-[11px] font-mono"
                                            />
                                            <label className="inline-flex items-center gap-1 text-[11px] text-neutral-700 cursor-pointer">
                                              <input
                                                type="checkbox"
                                                checked={cell.border}
                                                onChange={(e) =>
                                                  updateGridCell(cell.id, {
                                                    border: e.target.checked,
                                                  })
                                                }
                                                className="accent-[#7c3aed]"
                                              />
                                              <span>Bdr</span>
                                            </label>
                                          </div>
                                        </div>
                                      </div>

                                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                        <input
                                          type="text"
                                          value={cell.buttonLabel}
                                          onChange={(e) =>
                                            updateGridCell(cell.id, {
                                              buttonLabel: e.target.value,
                                            })
                                          }
                                          placeholder="Link label (optional)"
                                          className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200 text-[11px]"
                                        />
                                        <input
                                          type="text"
                                          value={cell.buttonUrl}
                                          onChange={(e) =>
                                            updateGridCell(cell.id, { buttonUrl: e.target.value })
                                          }
                                          placeholder="Link URL (/apps or https://...)"
                                          className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200 text-[11px] font-mono"
                                        />
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })()}

                        {block.type === 'code' && (
                          <div className="space-y-3">
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                              <div>
                                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                  Language
                                </label>
                                <select
                                  value={block.language}
                                  onChange={(e) =>
                                    updateBlock(block.id, (b) =>
                                      b.type === 'code'
                                        ? { ...b, language: e.target.value as CodeLanguage }
                                        : b,
                                    )
                                  }
                                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                                >
                                  {CODE_LANGUAGE_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                  Filename / Label (optional)
                                </label>
                                <input
                                  type="text"
                                  value={block.title || ''}
                                  onChange={(e) =>
                                    updateBlock(block.id, (b) =>
                                      b.type === 'code' ? { ...b, title: e.target.value } : b,
                                    )
                                  }
                                  placeholder="e.g. main.dart or api.js"
                                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm font-mono"
                                />
                              </div>
                              <label className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-700 h-10 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={block.showLineNumbers}
                                  onChange={(e) =>
                                    updateBlock(block.id, (b) =>
                                      b.type === 'code'
                                        ? { ...b, showLineNumbers: e.target.checked }
                                        : b,
                                    )
                                  }
                                  className="rounded border-neutral-300 accent-[#7c3aed]"
                                />
                                <span>Show line numbers</span>
                              </label>
                            </div>

                            <div>
                              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                Code Content (indentation &amp; spacing preserved · Tab inserts 2 spaces)
                              </label>
                              <textarea
                                rows={10}
                                spellCheck={false}
                                value={block.code}
                                onKeyDown={(e) => {
                                  if (e.key === 'Tab') {
                                    e.preventDefault();
                                    const target = e.currentTarget;
                                    const start = target.selectionStart;
                                    const end = target.selectionEnd;
                                    const nextCode =
                                      block.code.slice(0, start) + '  ' + block.code.slice(end);
                                    updateBlock(block.id, (b) =>
                                      b.type === 'code' ? { ...b, code: nextCode } : b,
                                    );
                                    window.requestAnimationFrame(() => {
                                      target.selectionStart = start + 2;
                                      target.selectionEnd = start + 2;
                                    });
                                  }
                                }}
                                onChange={(e) =>
                                  updateBlock(block.id, (b) =>
                                    b.type === 'code' ? { ...b, code: e.target.value } : b,
                                  )
                                }
                                placeholder="Paste or type your code here..."
                                className="w-full px-3.5 py-3 rounded-xl border border-neutral-800 bg-[#0d1117] text-[#e6edf3] text-[13px] leading-6 font-mono resize-y outline-none focus:border-[#7c3aed]"
                              />
                            </div>

                            <div className="space-y-1.5">
                              <span className="text-[11px] font-semibold text-neutral-500">
                                Live Reader Preview
                              </span>
                              <CodeBlockView
                                language={block.language}
                                title={block.title}
                                code={block.code}
                                showLineNumbers={block.showLineNumbers}
                              />
                            </div>
                          </div>
                        )}

                        {block.type === 'prompt' && (
                          <div className="space-y-3">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                  Prompt Title (optional)
                                </label>
                                <input
                                  type="text"
                                  value={block.title}
                                  onChange={(e) =>
                                    updateBlock(block.id, (b) =>
                                      b.type === 'prompt' ? { ...b, title: e.target.value } : b,
                                    )
                                  }
                                  placeholder="e.g. SEO Blog Outline Prompt"
                                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                  Description / Usage Instructions (optional)
                                </label>
                                <input
                                  type="text"
                                  value={block.description}
                                  onChange={(e) =>
                                    updateBlock(block.id, (b) =>
                                      b.type === 'prompt'
                                        ? { ...b, description: e.target.value }
                                        : b,
                                    )
                                  }
                                  placeholder="How readers should customize or run this prompt"
                                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                                />
                              </div>
                            </div>

                            <div>
                              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                Prompt Text (exact formatting preserved — only this text is copied)
                              </label>
                              <textarea
                                rows={7}
                                value={block.prompt}
                                onChange={(e) =>
                                  updateBlock(block.id, (b) =>
                                    b.type === 'prompt' ? { ...b, prompt: e.target.value } : b,
                                  )
                                }
                                placeholder="Write the reusable AI prompt here..."
                                className="w-full px-3.5 py-2.5 rounded-xl border border-[#7c3aed]/30 bg-[#faf8ff] text-neutral-900 text-sm leading-relaxed resize-y outline-none focus:border-[#7c3aed]"
                              />
                            </div>

                            <div className="space-y-1.5">
                              <span className="text-[11px] font-semibold text-neutral-500">
                                Live Reader Preview
                              </span>
                              <PromptBlockView
                                title={block.title}
                                description={block.description}
                                prompt={block.prompt}
                              />
                            </div>
                          </div>
                        )}

                        {block.type === 'ad' && (
                          <div className="space-y-4">
                            <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
                              <div className="flex items-center gap-2">
                                <Megaphone className="w-4 h-4 shrink-0 text-amber-700" />
                                <span>
                                  No ad code is stored inside posts — select an ad unit created in <strong>Ads Manager</strong>.
                                </span>
                              </div>
                              {user?.role === 'admin' && (
                                <Link
                                  to="/admin?tab=ads"
                                  className="inline-flex items-center gap-1 font-semibold text-amber-900 underline hover:text-neutral-950"
                                >
                                  <span>Open Ads Manager</span>
                                  <ExternalLink className="w-3 h-3" />
                                </Link>
                              )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                              <div className="sm:col-span-2">
                                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                  Select Ad Unit (from Ads Manager)
                                </label>
                                <select
                                  value={block.adUnitKey}
                                  onChange={(e) =>
                                    updateBlock(block.id, (b) =>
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
                                {adUnits.length === 0 && (
                                  <p className="text-[11px] text-neutral-500 mt-1">
                                    No ad units configured yet. Create one in Admin → Ads Manager.
                                  </p>
                                )}
                              </div>

                              <div>
                                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                  Alignment
                                </label>
                                <select
                                  value={block.align}
                                  onChange={(e) =>
                                    updateBlock(block.id, (b) =>
                                      b.type === 'ad'
                                        ? {
                                            ...b,
                                            align: e.target.value as 'left' | 'center' | 'right' | 'full',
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
                                  &ldquo;Advertisement&rdquo; Label
                                </label>
                                <select
                                  value={block.labelOverride}
                                  onChange={(e) =>
                                    updateBlock(block.id, (b) =>
                                      b.type === 'ad'
                                        ? {
                                            ...b,
                                            labelOverride: e.target.value as 'inherit' | 'show' | 'hide',
                                          }
                                        : b,
                                    )
                                  }
                                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                                >
                                  <option value="inherit">Use Ads Manager setting</option>
                                  <option value="show">Always Show</option>
                                  <option value="hide">Always Hide</option>
                                </select>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                              <div>
                                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                  Internal Slot Note (optional — not shown to readers)
                                </label>
                                <input
                                  type="text"
                                  value={block.placementNote}
                                  onChange={(e) =>
                                    updateBlock(block.id, (b) =>
                                      b.type === 'ad'
                                        ? { ...b, placementNote: e.target.value }
                                        : b,
                                    )
                                  }
                                  placeholder="e.g. After introduction paragraph"
                                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                                />
                              </div>

                              <div className="flex items-center justify-start sm:justify-end">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateBlock(block.id, (b) => ({ ...b, hidden: !b.hidden }))
                                  }
                                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                                    block.hidden
                                      ? 'bg-amber-100 border-amber-300 text-amber-900 hover:bg-amber-200'
                                      : 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                                  }`}
                                >
                                  {block.hidden ? (
                                    <>
                                      <EyeOff className="w-3.5 h-3.5" />
                                      <span>Hidden in this post (click to show)</span>
                                    </>
                                  ) : (
                                    <>
                                      <Eye className="w-3.5 h-3.5" />
                                      <span>Shown in this post (click to hide)</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>

                            <div className="space-y-1.5 pt-2 border-t border-neutral-200/70">
                              <span className="text-[11px] font-semibold text-neutral-500">
                                Live Slot Preview (code loaded from Ads Manager)
                              </span>
                              <div className="rounded-xl border border-dashed border-neutral-300 bg-neutral-50/70 p-3">
                                <AdBlockView block={block} preview forceSandbox />
                              </div>
                            </div>
                          </div>
                        )}

                        {block.type === 'faq' && (
                          <div className="space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              <div>
                                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                  Section Heading (shown in TOC)
                                </label>
                                <input
                                  value={block.heading}
                                  onChange={(e) =>
                                    updateBlock(block.id, (b) =>
                                      b.type === 'faq' ? { ...b, heading: e.target.value } : b,
                                    )
                                  }
                                  placeholder="Frequently Asked Questions"
                                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                  Subtitle (optional)
                                </label>
                                <input
                                  value={block.description}
                                  onChange={(e) =>
                                    updateBlock(block.id, (b) =>
                                      b.type === 'faq' ? { ...b, description: e.target.value } : b,
                                    )
                                  }
                                  placeholder="Quick answers for readers"
                                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                                />
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <label className="inline-flex items-center gap-2 text-xs font-medium text-neutral-700 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={block.allowMultiple}
                                  onChange={(e) =>
                                    updateBlock(block.id, (b) =>
                                      b.type === 'faq' ? { ...b, allowMultiple: e.target.checked } : b,
                                    )
                                  }
                                  className="rounded border-neutral-300 accent-[#7c3aed]"
                                />
                                <span>Allow multiple questions open at once</span>
                              </label>
                              <button
                                type="button"
                                onClick={() =>
                                  updateBlock(block.id, (b) =>
                                    b.type === 'faq'
                                      ? {
                                          ...b,
                                          items: [
                                            ...b.items,
                                            {
                                              id: createBlockId(),
                                              question: 'New question?',
                                              answer: 'Write a concise answer here.',
                                              defaultOpen: false,
                                            },
                                          ],
                                        }
                                      : b,
                                  )
                                }
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Add Question</span>
                              </button>
                            </div>

                            <div className="space-y-3">
                              {block.items.map((item, qIdx) => (
                                <div
                                  key={item.id}
                                  className="rounded-xl border border-neutral-200 bg-white p-3.5 space-y-2.5"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-mono text-[11px] font-bold text-neutral-500">
                                      Q{qIdx + 1}
                                    </span>
                                    <div className="flex items-center gap-2">
                                      <label className="inline-flex items-center gap-1.5 text-[11px] text-neutral-600 cursor-pointer">
                                        <input
                                          type="checkbox"
                                          checked={Boolean(item.defaultOpen)}
                                          onChange={(e) =>
                                            updateBlock(block.id, (b) =>
                                              b.type === 'faq'
                                                ? {
                                                    ...b,
                                                    items: b.items.map((it) =>
                                                      it.id === item.id
                                                        ? { ...it, defaultOpen: e.target.checked }
                                                        : it,
                                                    ),
                                                  }
                                                : b,
                                            )
                                          }
                                          className="rounded border-neutral-300 accent-[#7c3aed]"
                                        />
                                        <span>Open by default</span>
                                      </label>
                                      <button
                                        type="button"
                                        disabled={block.items.length <= 1}
                                        onClick={() =>
                                          updateBlock(block.id, (b) =>
                                            b.type === 'faq' && b.items.length > 1
                                              ? {
                                                  ...b,
                                                  items: b.items.filter((it) => it.id !== item.id),
                                                }
                                              : b,
                                          )
                                        }
                                        className="p-1 rounded text-neutral-400 hover:text-red-600 disabled:opacity-30 cursor-pointer"
                                        title="Remove question"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                  <input
                                    value={item.question}
                                    onChange={(e) =>
                                      updateBlock(block.id, (b) =>
                                        b.type === 'faq'
                                          ? {
                                              ...b,
                                              items: b.items.map((it) =>
                                                it.id === item.id
                                                  ? { ...it, question: e.target.value }
                                                  : it,
                                              ),
                                            }
                                          : b,
                                      )
                                    }
                                    placeholder="Question..."
                                    className="w-full px-3 py-1.5 rounded-xl border border-neutral-200 text-xs font-semibold"
                                  />
                                  <textarea
                                    rows={2}
                                    value={item.answer}
                                    onChange={(e) =>
                                      updateBlock(block.id, (b) =>
                                        b.type === 'faq'
                                          ? {
                                              ...b,
                                              items: b.items.map((it) =>
                                                it.id === item.id
                                                  ? { ...it, answer: e.target.value }
                                                  : it,
                                              ),
                                            }
                                          : b,
                                      )
                                    }
                                    placeholder="Answer (supports bold, links, and lists)..."
                                    className="w-full px-3 py-1.5 rounded-xl border border-neutral-200 text-xs leading-relaxed"
                                  />
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {block.type === 'table' && (
                          <div className="space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              <div>
                                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                  Table Heading (shown in TOC)
                                </label>
                                <input
                                  value={block.heading}
                                  onChange={(e) =>
                                    updateBlock(block.id, (b) =>
                                      b.type === 'table' ? { ...b, heading: e.target.value } : b,
                                    )
                                  }
                                  placeholder="Feature Comparison"
                                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                  Caption (optional)
                                </label>
                                <input
                                  value={block.caption}
                                  onChange={(e) =>
                                    updateBlock(block.id, (b) =>
                                      b.type === 'table' ? { ...b, caption: e.target.value } : b,
                                    )
                                  }
                                  placeholder="Tip: Use yes / no inside cells for check/cross icons"
                                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                                />
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div className="flex flex-wrap items-center gap-3 text-xs">
                                <label className="inline-flex items-center gap-1.5 text-neutral-700 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={block.striped}
                                    onChange={(e) =>
                                      updateBlock(block.id, (b) =>
                                        b.type === 'table' ? { ...b, striped: e.target.checked } : b,
                                      )
                                    }
                                    className="rounded border-neutral-300 accent-[#7c3aed]"
                                  />
                                  <span>Zebra rows</span>
                                </label>
                                <label className="inline-flex items-center gap-1.5 text-neutral-700 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={block.compact}
                                    onChange={(e) =>
                                      updateBlock(block.id, (b) =>
                                        b.type === 'table' ? { ...b, compact: e.target.checked } : b,
                                      )
                                    }
                                    className="rounded border-neutral-300 accent-[#7c3aed]"
                                  />
                                  <span>Compact cells</span>
                                </label>
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  disabled={block.columns.length >= 6}
                                  onClick={() =>
                                    updateBlock(block.id, (b) => {
                                      if (b.type !== 'table' || b.columns.length >= 6) return b;
                                      return {
                                        ...b,
                                        columns: [
                                          ...b.columns,
                                          {
                                            id: createBlockId(),
                                            label: `Column ${b.columns.length + 1}`,
                                            highlight: false,
                                          },
                                        ],
                                        rows: b.rows.map((r) => ({ ...r, cells: [...r.cells, ''] })),
                                      };
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-neutral-200 bg-white text-xs font-semibold hover:bg-neutral-50 disabled:opacity-40 cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" />
                                  <span>Add Column</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateBlock(block.id, (b) =>
                                      b.type === 'table'
                                        ? {
                                            ...b,
                                            rows: [
                                              ...b.rows,
                                              {
                                                id: createBlockId(),
                                                cells: b.columns.map(() => ''),
                                              },
                                            ],
                                          }
                                        : b,
                                    )
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" />
                                  <span>Add Row</span>
                                </button>
                              </div>
                            </div>

                            <div className="overflow-x-auto rounded-xl border border-neutral-200 bg-white">
                              <table className="w-full text-left text-xs border-collapse min-w-[540px]">
                                <thead className="bg-neutral-50 border-b border-neutral-200">
                                  <tr>
                                    {block.columns.map((col, cIdx) => (
                                      <th key={col.id} className="p-2 min-w-[130px] align-top">
                                        <div className="flex items-center gap-1 mb-1">
                                          <input
                                            value={col.label}
                                            onChange={(e) =>
                                              updateBlock(block.id, (b) =>
                                                b.type === 'table'
                                                  ? {
                                                      ...b,
                                                      columns: b.columns.map((c) =>
                                                        c.id === col.id
                                                          ? { ...c, label: e.target.value }
                                                          : c,
                                                      ),
                                                    }
                                                  : b,
                                              )
                                            }
                                            className="w-full px-2 py-1 rounded-lg border border-neutral-200 bg-white font-semibold text-xs"
                                          />
                                          {block.columns.length > 2 && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                updateBlock(block.id, (b) =>
                                                  b.type === 'table' && b.columns.length > 2
                                                    ? {
                                                        ...b,
                                                        columns: b.columns.filter((_, i) => i !== cIdx),
                                                        rows: b.rows.map((r) => ({
                                                          ...r,
                                                          cells: r.cells.filter((_, i) => i !== cIdx),
                                                        })),
                                                      }
                                                    : b,
                                                )
                                              }
                                              className="p-1 text-neutral-400 hover:text-red-600 cursor-pointer"
                                              title="Delete column"
                                            >
                                              <X className="w-3 h-3" />
                                            </button>
                                          )}
                                        </div>
                                        <label className="inline-flex items-center gap-1 text-[10px] font-medium text-neutral-600 cursor-pointer">
                                          <input
                                            type="checkbox"
                                            checked={Boolean(col.highlight)}
                                            onChange={(e) =>
                                              updateBlock(block.id, (b) =>
                                                b.type === 'table'
                                                  ? {
                                                      ...b,
                                                      columns: b.columns.map((c) =>
                                                        c.id === col.id
                                                          ? { ...c, highlight: e.target.checked }
                                                          : c,
                                                      ),
                                                    }
                                                  : b,
                                              )
                                            }
                                            className="rounded border-neutral-300 accent-[#7c3aed]"
                                          />
                                          <span>Highlight</span>
                                        </label>
                                      </th>
                                    ))}
                                    <th className="w-9 p-2" />
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-neutral-100">
                                  {block.rows.map((row) => (
                                    <tr key={row.id}>
                                      {block.columns.map((col, cIdx) => (
                                        <td key={col.id} className="p-2">
                                          <input
                                            value={row.cells[cIdx] ?? ''}
                                            onChange={(e) =>
                                              updateBlock(block.id, (b) =>
                                                b.type === 'table'
                                                  ? {
                                                      ...b,
                                                      rows: b.rows.map((r) =>
                                                        r.id === row.id
                                                          ? {
                                                              ...r,
                                                              cells: b.columns.map((_, idx2) =>
                                                                idx2 === cIdx
                                                                  ? e.target.value
                                                                  : (r.cells[idx2] ?? ''),
                                                              ),
                                                            }
                                                          : r,
                                                      ),
                                                    }
                                                  : b,
                                              )
                                            }
                                            placeholder={cIdx === 0 ? 'Row label' : 'Value or yes/no'}
                                            className="w-full px-2 py-1.5 rounded-lg border border-neutral-200 text-xs"
                                          />
                                        </td>
                                      ))}
                                      <td className="p-2 text-center">
                                        <button
                                          type="button"
                                          disabled={block.rows.length <= 1}
                                          onClick={() =>
                                            updateBlock(block.id, (b) =>
                                              b.type === 'table' && b.rows.length > 1
                                                ? {
                                                    ...b,
                                                    rows: b.rows.filter((r) => r.id !== row.id),
                                                  }
                                                : b,
                                            )
                                          }
                                          className="p-1 text-neutral-400 hover:text-red-600 disabled:opacity-30 cursor-pointer"
                                          title="Delete row"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        )}

                        {block.type === 'gallery' && (
                          <div className="space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                              <div className="md:col-span-2">
                                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                  Gallery Heading (optional, shown in TOC)
                                </label>
                                <input
                                  value={block.heading}
                                  onChange={(e) =>
                                    updateBlock(block.id, (b) =>
                                      b.type === 'gallery' ? { ...b, heading: e.target.value } : b,
                                    )
                                  }
                                  placeholder="Image Gallery"
                                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                  Columns
                                </label>
                                <select
                                  value={block.columns}
                                  onChange={(e) =>
                                    updateBlock(block.id, (b) =>
                                      b.type === 'gallery'
                                        ? {
                                            ...b,
                                            columns: Number(e.target.value) as 2 | 3 | 4,
                                          }
                                        : b,
                                    )
                                  }
                                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                                >
                                  <option value={2}>2 Columns</option>
                                  <option value={3}>3 Columns</option>
                                  <option value={4}>4 Columns</option>
                                </select>
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                  Aspect Ratio
                                </label>
                                <select
                                  value={block.aspect}
                                  onChange={(e) =>
                                    updateBlock(block.id, (b) =>
                                      b.type === 'gallery'
                                        ? {
                                            ...b,
                                            aspect: e.target.value as
                                              | 'auto'
                                              | 'square'
                                              | 'landscape'
                                              | 'portrait',
                                          }
                                        : b,
                                    )
                                  }
                                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                                >
                                  <option value="landscape">Landscape (16:10)</option>
                                  <option value="square">Square (1:1)</option>
                                  <option value="portrait">Portrait (3:4)</option>
                                  <option value="auto">Natural Fit</option>
                                </select>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div className="flex flex-wrap items-center gap-4 text-xs">
                                <label className="inline-flex items-center gap-1.5 text-neutral-700 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={block.enableLightbox}
                                    onChange={(e) =>
                                      updateBlock(block.id, (b) =>
                                        b.type === 'gallery'
                                          ? { ...b, enableLightbox: e.target.checked }
                                          : b,
                                      )
                                    }
                                    className="rounded border-neutral-300 accent-[#7c3aed]"
                                  />
                                  <span>Click to open Lightbox</span>
                                </label>
                                <label className="inline-flex items-center gap-2 text-neutral-600">
                                  <span>Gap: {block.gap}px</span>
                                  <input
                                    type="range"
                                    min={4}
                                    max={32}
                                    step={2}
                                    value={block.gap}
                                    onChange={(e) =>
                                      updateBlock(block.id, (b) =>
                                        b.type === 'gallery'
                                          ? { ...b, gap: Number(e.target.value) }
                                          : b,
                                      )
                                    }
                                    className="w-24 accent-[#7c3aed]"
                                  />
                                </label>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  updateBlock(block.id, (b) =>
                                    b.type === 'gallery'
                                      ? {
                                          ...b,
                                          items: [
                                            ...b.items,
                                            {
                                              id: createBlockId(),
                                              imageUrl: '',
                                              alt: '',
                                              caption: '',
                                            },
                                          ],
                                        }
                                      : b,
                                  )
                                }
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Add Image</span>
                              </button>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              {block.items.map((item, gIdx) => (
                                <div
                                  key={item.id}
                                  className="rounded-xl border border-neutral-200 bg-white p-3 space-y-2"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-mono text-[11px] font-bold text-neutral-500">
                                      Image #{gIdx + 1}
                                    </span>
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setPickerTarget({
                                            kind: 'gallery-item',
                                            blockId: block.id,
                                            itemId: item.id,
                                          })
                                        }
                                        className="px-2 py-1 rounded-lg bg-[#7c3aed]/10 text-[#7c3aed] text-[11px] font-semibold hover:bg-[#7c3aed]/20 cursor-pointer"
                                      >
                                        Choose Media
                                      </button>
                                      <button
                                        type="button"
                                        disabled={block.items.length <= 1}
                                        onClick={() =>
                                          updateBlock(block.id, (b) =>
                                            b.type === 'gallery' && b.items.length > 1
                                              ? {
                                                  ...b,
                                                  items: b.items.filter((it) => it.id !== item.id),
                                                }
                                              : b,
                                          )
                                        }
                                        className="p-1 text-neutral-400 hover:text-red-600 disabled:opacity-30 cursor-pointer"
                                        title="Remove image"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                  {item.imageUrl.trim() && (
                                    <div className="h-24 rounded-lg overflow-hidden border border-neutral-200 bg-neutral-100">
                                      <ResilientImage
                                        src={item.imageUrl}
                                        alt={item.alt || 'Gallery item preview'}
                                        width={240}
                                        height={96}
                                        className="w-full h-full object-cover"
                                        fallbackClassName="w-full h-full"
                                      />
                                    </div>
                                  )}
                                  <input
                                    value={item.imageUrl}
                                    onChange={(e) =>
                                      updateBlock(block.id, (b) =>
                                        b.type === 'gallery'
                                          ? {
                                              ...b,
                                              items: b.items.map((it) =>
                                                it.id === item.id
                                                  ? { ...it, imageUrl: e.target.value }
                                                  : it,
                                              ),
                                            }
                                          : b,
                                      )
                                    }
                                    placeholder="Image URL..."
                                    className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs font-mono"
                                  />
                                  <div className="grid grid-cols-2 gap-2">
                                    <div className="flex gap-1">
                                      <input
                                        value={item.alt}
                                        onChange={(e) =>
                                          updateBlock(block.id, (b) =>
                                            b.type === 'gallery'
                                              ? {
                                                  ...b,
                                                  items: b.items.map((it) =>
                                                    it.id === item.id
                                                      ? { ...it, alt: e.target.value }
                                                      : it,
                                                  ),
                                                }
                                              : b,
                                          )
                                        }
                                        placeholder="Alt text"
                                        className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs"
                                      />
                                      <button
                                        type="button"
                                        disabled={altGeneratingKey !== null}
                                        onClick={() =>
                                          void generateAiAltForTargets(
                                            `gallery:${item.id}`,
                                            [
                                              {
                                                key: `gallery:${item.id}`,
                                                imageUrl: item.imageUrl,
                                                contextHeading: block.heading || editing.title || '',
                                                contextBody: item.caption || '',
                                                currentAlt: item.alt,
                                              },
                                            ],
                                            (map) => {
                                              const val = map.get(`gallery:${item.id}`);
                                              if (val) {
                                                updateBlock(block.id, (b) =>
                                                  b.type === 'gallery'
                                                    ? {
                                                        ...b,
                                                        items: b.items.map((it) =>
                                                          it.id === item.id ? { ...it, alt: val } : it,
                                                        ),
                                                      }
                                                    : b,
                                                );
                                              }
                                            },
                                          )
                                        }
                                        title="Generate AI alt text"
                                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-neutral-200 text-[10px] font-semibold text-[#7c3aed] hover:bg-violet-50 disabled:opacity-50 cursor-pointer shrink-0"
                                      >
                                        {altGeneratingKey === `gallery:${item.id}` ? (
                                          <Loader2 className="w-3 h-3 animate-spin" />
                                        ) : (
                                          <Sparkles className="w-3 h-3" />
                                        )}
                                        <span>AI</span>
                                      </button>
                                    </div>
                                    <input
                                      value={item.caption}
                                      onChange={(e) =>
                                        updateBlock(block.id, (b) =>
                                          b.type === 'gallery'
                                            ? {
                                                ...b,
                                                items: b.items.map((it) =>
                                                  it.id === item.id
                                                    ? { ...it, caption: e.target.value }
                                                    : it,
                                                ),
                                              }
                                            : b,
                                        )
                                      }
                                      placeholder="Caption (optional)"
                                      className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs"
                                    />
                                  </div>
                                </div>
                              ))}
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
                                  updateBlock(block.id, (b) =>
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
                                <option value="line">Subtle Horizontal Line</option>
                                <option value="dots">Three Minimal Dots</option>
                                <option value="space">Pure Blank Spacer</option>
                              </select>
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                                Height ({block.height}px)
                              </label>
                              <input
                                type="range"
                                min={8}
                                max={120}
                                step={4}
                                value={block.height}
                                onChange={(e) =>
                                  updateBlock(block.id, (b) =>
                                    b.type === 'divider'
                                      ? { ...b, height: Number(e.target.value) }
                                      : b,
                                  )
                                }
                                className="w-full accent-[#7c3aed] mt-2"
                              />
                            </div>
                          </div>
                        )}

                        {/* UNIVERSAL BLOCK SPACING, ALIGNMENT & SURFACE CONTROLS */}
                        <div className="pt-4 border-t border-neutral-200/80 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-bold text-neutral-800">
                              Alignment, Margin, Padding &amp; Box Style
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                updateBlockStyle(block.id, { ...DEFAULT_BLOCK_STYLE })
                              }
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-neutral-500 hover:text-neutral-900 cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Reset spacing</span>
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                            {/* Text Alignment */}
                            <div>
                              <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                                Text Align
                              </label>
                              <div className="grid grid-cols-4 gap-1 bg-white p-1 rounded-xl border border-neutral-200">
                                {(
                                  [
                                    ['left', AlignLeft],
                                    ['center', AlignCenter],
                                    ['right', AlignRight],
                                    ['justify', AlignJustify],
                                  ] as const
                                ).map(([val, Icon]) => (
                                  <button
                                    key={val}
                                    type="button"
                                    onClick={() => updateBlockStyle(block.id, { textAlign: val })}
                                    title={`Align ${val}`}
                                    className={`py-1.5 rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
                                      block.style.textAlign === val
                                        ? 'bg-neutral-950 text-white'
                                        : 'text-neutral-500 hover:text-neutral-900'
                                    }`}
                                  >
                                    <Icon className="w-3.5 h-3.5" />
                                  </button>
                                ))}
                              </div>
                            </div>

                            {/* Margin Top / Bottom */}
                            <div>
                              <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                                Margin Top / Bottom (px)
                              </label>
                              <div className="grid grid-cols-2 gap-1.5">
                                <input
                                  type="number"
                                  min={0}
                                  max={120}
                                  value={block.style.marginTop}
                                  onChange={(e) =>
                                    updateBlockStyle(block.id, {
                                      marginTop: Number(e.target.value) || 0,
                                    })
                                  }
                                  title="Margin Top (px)"
                                  className="w-full px-2.5 py-1.5 rounded-xl border border-neutral-200 bg-white text-xs font-mono"
                                />
                                <input
                                  type="number"
                                  min={0}
                                  max={120}
                                  value={block.style.marginBottom}
                                  onChange={(e) =>
                                    updateBlockStyle(block.id, {
                                      marginBottom: Number(e.target.value) || 0,
                                    })
                                  }
                                  title="Margin Bottom (px)"
                                  className="w-full px-2.5 py-1.5 rounded-xl border border-neutral-200 bg-white text-xs font-mono"
                                />
                              </div>
                            </div>

                            {/* Padding X / Y */}
                            <div>
                              <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                                Padding X / Y (px)
                              </label>
                              <div className="grid grid-cols-2 gap-1.5">
                                <input
                                  type="number"
                                  min={0}
                                  max={80}
                                  value={block.style.paddingX}
                                  onChange={(e) =>
                                    updateBlockStyle(block.id, {
                                      paddingX: Number(e.target.value) || 0,
                                    })
                                  }
                                  title="Padding Left & Right (px)"
                                  className="w-full px-2.5 py-1.5 rounded-xl border border-neutral-200 bg-white text-xs font-mono"
                                />
                                <input
                                  type="number"
                                  min={0}
                                  max={80}
                                  value={block.style.paddingY}
                                  onChange={(e) =>
                                    updateBlockStyle(block.id, {
                                      paddingY: Number(e.target.value) || 0,
                                    })
                                  }
                                  title="Padding Top & Bottom (px)"
                                  className="w-full px-2.5 py-1.5 rounded-xl border border-neutral-200 bg-white text-xs font-mono"
                                />
                              </div>
                            </div>

                            {/* Background Presets */}
                            <div>
                              <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                                Box Background
                              </label>
                              <div className="flex flex-wrap items-center gap-1">
                                {BG_PRESETS.map((preset) => (
                                  <button
                                    key={preset.label}
                                    type="button"
                                    onClick={() =>
                                      updateBlockStyle(block.id, { bgColor: preset.value })
                                    }
                                    title={preset.label}
                                    style={{
                                      backgroundColor:
                                        preset.value === 'transparent' ? '#ffffff' : preset.value,
                                    }}
                                    className={`w-6 h-6 rounded-lg border text-[9px] font-bold flex items-center justify-center cursor-pointer ${
                                      block.style.bgColor === preset.value
                                        ? 'ring-2 ring-[#7c3aed] border-[#7c3aed]'
                                        : 'border-neutral-300'
                                    }`}
                                  >
                                    {preset.value === 'transparent' ? '×' : ''}
                                  </button>
                                ))}
                                <input
                                  type="color"
                                  value={
                                    block.style.bgColor.startsWith('#')
                                      ? block.style.bgColor
                                      : '#ffffff'
                                  }
                                  onChange={(e) =>
                                    updateBlockStyle(block.id, { bgColor: e.target.value })
                                  }
                                  title="Custom background color"
                                  className="w-6 h-6 rounded-lg border border-neutral-300 cursor-pointer p-0 bg-white"
                                />
                              </div>
                            </div>

                            {/* Border & Radius */}
                            <div>
                              <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                                Radius ({block.style.borderRadius}px) &amp; Border
                              </label>
                              <div className="flex items-center gap-2">
                                <input
                                  type="number"
                                  min={0}
                                  max={40}
                                  value={block.style.borderRadius}
                                  onChange={(e) =>
                                    updateBlockStyle(block.id, {
                                      borderRadius: Number(e.target.value) || 0,
                                    })
                                  }
                                  className="w-16 px-2 py-1.5 rounded-xl border border-neutral-200 bg-white text-xs font-mono"
                                />
                                <label className="inline-flex items-center gap-1.5 text-xs text-neutral-700 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={block.style.border}
                                    onChange={(e) =>
                                      updateBlockStyle(block.id, { border: e.target.checked })
                                    }
                                    className="rounded accent-[#7c3aed]"
                                  />
                                  <span>Border</span>
                                </label>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2: SEO TAGS, POST LABELS & IMAGE ALT SUITE */}
        {editorTab === 'seo_labels' && (() => {
          const meta = normalizePostMeta(doc.meta);
          const effectiveTitle = (editing.seoTitle || editing.title || 'Untitled Post').trim();
          const effectiveDesc = (
            editing.seoDescription ||
            editing.excerpt ||
            'Read this article on Thard Studio.'
          ).trim();
          const titleLen = effectiveTitle.length;
          const descLen = effectiveDesc.length;
          const plainContent = extractPlainSummary(serializePostDocument(doc));
          const wordCount = plainContent.split(/\s+/).filter(Boolean).length;
          const charCount = plainContent.length;
          const hiddenCount = doc.blocks.filter((b) => b.hidden).length;
          const checks = [
            { label: 'SEO Title (30–65 chars)', ok: titleLen >= 30 && titleLen <= 65 },
            { label: 'Meta Description (110–165 chars)', ok: descLen >= 110 && descLen <= 165 },
            { label: 'Focus Keyword set', ok: Boolean(meta.focusKeyword?.trim()) },
            { label: 'Cover Alt Text set', ok: Boolean(meta.coverAlt?.trim()) },
            { label: 'Depth (300+ visible words)', ok: wordCount >= 300 },
            { label: 'URL Slug defined', ok: Boolean(editing.slug?.trim()) },
            { label: 'SEO Tags (10–14+)', ok: meta.seoTags.length >= 10 },
            { label: 'FAQ Schema entries (1+)', ok: (meta.faqs?.length || 0) >= 1 },
          ];
          const seoScore = Math.round((checks.filter((c) => c.ok).length / checks.length) * 100);
          const faqs = Array.isArray(meta.faqs) ? meta.faqs : [];

          const handleAiSeoAssist = async () => {
            setSeoAssisting(true);
            setSeoAssistNote(null);
            try {
              const res = await authFetch('/api/admin/ai/writer/seo-assist', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  title: editing.title || effectiveTitle,
                  excerpt: editing.excerpt || '',
                  contentText: plainContent.slice(0, 6000),
                  focusKeyword: meta.focusKeyword || '',
                  secondaryKeywords: meta.secondaryKeywords || [],
                  useAi: true,
                }),
              });
              const data = await res.json();
              if (!res.ok) throw new Error(data.error || 'SEO assist failed');
              const s = data.seo;
              setEditing({
                ...editing,
                seoTitle: s.seoTitle || editing.seoTitle,
                seoDescription: s.metaDescription || editing.seoDescription,
                slug: editing.slug || s.slug,
              });
              updatePostMeta({
                metaTitle: s.metaTitle || meta.metaTitle,
                focusKeyword: s.focusKeyword || meta.focusKeyword,
                secondaryKeywords: s.secondaryKeywords?.length ? s.secondaryKeywords : meta.secondaryKeywords,
                coverAlt: meta.coverAlt || s.coverAlt,
                seoTags: s.tags?.length ? s.tags : meta.seoTags,
                ogTitle: s.seoTitle || meta.ogTitle,
                ogDescription: s.metaDescription || meta.ogDescription,
                faqs: faqs.length ? faqs : s.faqs || [],
              });
              setSeoAssistNote('Suggested SEO fields applied to editor. Review and click Save Post.');
            } catch (err) {
              setSeoAssistNote(err instanceof Error ? err.message : 'SEO assist error');
            } finally {
              setSeoAssisting(false);
            }
          };

          return (
            <div className="space-y-5">
              {/* Live Built-in SEO Score Card (works manually without AI) */}
              <div className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-bold text-neutral-950">
                      Built-in On-Page SEO Score
                    </h3>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      Works manually without AI · {wordCount.toLocaleString()} visible words · {charCount.toLocaleString()} chars
                      {hiddenCount > 0 ? ` · ${hiddenCount} hidden block${hiddenCount === 1 ? '' : 's'} excluded` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span
                      className={`font-display text-2xl font-extrabold tabular-nums ${
                        seoScore >= 80
                          ? 'text-emerald-600'
                          : seoScore >= 55
                            ? 'text-amber-600'
                            : 'text-red-600'
                      }`}
                    >
                      {seoScore}/100
                    </span>
                    <button
                      type="button"
                      disabled={altGeneratingKey !== null}
                      onClick={() => void handleAutoFillAllMissingAlts(false)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-800 hover:bg-neutral-50 disabled:opacity-50 cursor-pointer"
                    >
                      {altGeneratingKey === 'all' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5 text-[#7c3aed]" />
                      )}
                      <span>{altGeneratingKey === 'all' ? 'Generating Alts...' : 'Auto AI Image Alts'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={seoAssisting}
                      onClick={() => void handleAiSeoAssist()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
                    >
                      {seoAssisting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                      <span>{seoAssisting ? 'Assisting...' : 'AI SEO Assist'}</span>
                    </button>
                  </div>
                </div>
                <div className="h-2 rounded-full bg-neutral-100 overflow-hidden">
                  <div
                    className={`h-full transition-[width] duration-300 ${
                      seoScore >= 80 ? 'bg-emerald-500' : seoScore >= 55 ? 'bg-amber-500' : 'bg-red-500'
                    }`}
                    style={{ width: `${seoScore}%` }}
                  />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                  {checks.map((chk) => (
                    <div
                      key={chk.label}
                      className={`rounded-lg px-2.5 py-1.5 border ${
                        chk.ok
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-neutral-50 border-neutral-200 text-neutral-600'
                      }`}
                    >
                      {chk.ok ? '✓ ' : '○ '}
                      {chk.label}
                    </div>
                  ))}
                </div>
                {seoAssistNote && (
                  <div className="rounded-xl bg-[#f5f3ff] border border-[#7c3aed]/20 px-3.5 py-2 text-xs text-[#5b21b6]">
                    {seoAssistNote}
                  </div>
                )}
              </div>

              {/* Smart Internal Link Suggestions Assistant */}
              <InternalLinkAssistantPanel
                postId={editing.id ?? null}
                title={editing.title || ''}
                slug={editing.slug || ''}
                category={editing.category || ''}
                focusKeyword={meta.focusKeyword || ''}
                serializedContent={serializePostDocument(doc)}
                onContentUpdated={(updatedSerialized) => {
                  const parsedNext = convertContentToDocument(updatedSerialized);
                  setDoc({
                    ...parsedNext,
                    meta: normalizePostMeta(parsedNext.meta),
                  });
                }}
              />

              {/* Extended Keywords, OpenGraph & FAQ Schema */}
              <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4">
                <h3 className="font-display text-base font-bold text-neutral-950">
                  Focus Keywords, Meta Title, Social Preview &amp; FAQ Schema
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1">
                      Meta Title (optional override)
                    </label>
                    <input
                      type="text"
                      value={meta.metaTitle || ''}
                      onChange={(e) => updatePostMeta({ metaTitle: e.target.value })}
                      placeholder="Optional alternate browser / SERP title"
                      className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1">
                      Focus Keyword
                    </label>
                    <input
                      type="text"
                      value={meta.focusKeyword || ''}
                      onChange={(e) => updatePostMeta({ focusKeyword: e.target.value })}
                      placeholder="e.g. daily habit tracker app"
                      className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1">
                      Secondary Keywords (comma separated)
                    </label>
                    <input
                      type="text"
                      value={(meta.secondaryKeywords || []).join(', ')}
                      onChange={(e) =>
                        updatePostMeta({
                          secondaryKeywords: e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                      placeholder="routine tips, focus apps, android widgets"
                      className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1">
                      Open Graph / Social Title
                    </label>
                    <input
                      type="text"
                      value={meta.ogTitle || ''}
                      onChange={(e) => updatePostMeta({ ogTitle: e.target.value })}
                      placeholder="Defaults to SEO title"
                      className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Open Graph / Social Description
                  </label>
                  <textarea
                    rows={2}
                    value={meta.ogDescription || ''}
                    onChange={(e) => updatePostMeta({ ogDescription: e.target.value })}
                    placeholder="Defaults to SEO meta description"
                    className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
                  />
                </div>
                <div className="pt-3 border-t border-neutral-100 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <label className="block text-xs font-bold text-neutral-900">
                        Frequently Asked Questions (Post FAQ Accordion &amp; Schema)
                      </label>
                      <p className="text-[11px] text-neutral-500 mt-0.5">
                        Renders in the clean expandable FAQ card below your article and outputs FAQPage JSON-LD.
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <label className="inline-flex items-center gap-1.5 text-xs text-neutral-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={meta.showFaqsPublic !== false}
                          onChange={(e) => updatePostMeta({ showFaqsPublic: e.target.checked })}
                          className="accent-[#7c3aed]"
                        />
                        <span>Show FAQs publicly</span>
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          updatePostMeta({
                            faqs: [...faqs, { question: '', answer: '' }],
                          })
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add FAQ</span>
                      </button>
                    </div>
                  </div>
                  {faqs.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-neutral-200 bg-neutral-50/70 px-4 py-4 text-xs text-neutral-500 text-center">
                      No FAQ items yet. Click &ldquo;+ Add FAQ&rdquo; to add expandable Q&amp;A rows below this post.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {faqs.map((faq, fIdx) => (
                        <div key={fIdx} className="rounded-xl border border-neutral-200 bg-neutral-50/70 p-3 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] font-bold text-neutral-500">
                              FAQ #{fIdx + 1}
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={fIdx === 0}
                                onClick={() => {
                                  if (fIdx === 0) return;
                                  const next = [...faqs];
                                  [next[fIdx - 1], next[fIdx]] = [next[fIdx], next[fIdx - 1]];
                                  updatePostMeta({ faqs: next });
                                }}
                                title="Move FAQ up"
                                className="p-1 text-neutral-400 hover:text-neutral-800 disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={fIdx === faqs.length - 1}
                                onClick={() => {
                                  if (fIdx >= faqs.length - 1) return;
                                  const next = [...faqs];
                                  [next[fIdx], next[fIdx + 1]] = [next[fIdx + 1], next[fIdx]];
                                  updatePostMeta({ faqs: next });
                                }}
                                title="Move FAQ down"
                                className="p-1 text-neutral-400 hover:text-neutral-800 disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updatePostMeta({ faqs: faqs.filter((_, i) => i !== fIdx) })
                                }
                                title="Delete FAQ"
                                className="p-1 text-neutral-400 hover:text-red-600 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                          <input
                            type="text"
                            value={faq.question}
                            onChange={(e) => {
                              const next = [...faqs];
                              next[fIdx] = { ...next[fIdx], question: e.target.value };
                              updatePostMeta({ faqs: next });
                            }}
                            placeholder="Question (e.g. How does this feature work?)"
                            className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs font-semibold"
                          />
                          <textarea
                            rows={2}
                            value={faq.answer}
                            onChange={(e) => {
                              const next = [...faqs];
                              next[fIdx] = { ...next[fIdx], answer: e.target.value };
                              updatePostMeta({ faqs: next });
                            }}
                            placeholder="Clear, helpful answer..."
                            className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs leading-relaxed"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              {/* Post Labels */}
              <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-bold text-neutral-950">
                      Post Labels (Private / SEO)
                    </h3>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      Organize posts and boost search metadata without cluttering public views.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-700 bg-neutral-50 border border-neutral-200 px-3 py-1.5 rounded-xl cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(meta.showLabelsPublic)}
                      onChange={(e) => updatePostMeta({ showLabelsPublic: e.target.checked })}
                      className="w-3.5 h-3.5 rounded accent-[#7c3aed]"
                    />
                    <span>Show labels publicly (off = private)</span>
                  </label>
                </div>

                <div className="flex flex-wrap gap-2">
                  {PRESET_LABELS.map((lbl) => {
                    const active = meta.labels.includes(lbl);
                    return (
                      <button
                        key={lbl}
                        type="button"
                        onClick={() => (active ? removeLabel(lbl) : addLabels(lbl))}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#7c3aed] text-white border-[#7c3aed]'
                            : 'bg-white text-neutral-700 border-neutral-200 hover:bg-neutral-50'
                        }`}
                      >
                        {active ? `✓ ${lbl}` : `+ ${lbl}`}
                      </button>
                    );
                  })}
                </div>

                <div className="flex gap-2 max-w-md">
                  <input
                    type="text"
                    value={labelInput}
                    onChange={(e) => setLabelInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addLabels(labelInput);
                      }
                    }}
                    placeholder="Add custom label (comma separated)..."
                    className="flex-1 px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => addLabels(labelInput)}
                    className="px-4 py-2 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 cursor-pointer shrink-0"
                  >
                    Add Label
                  </button>
                </div>

                {meta.labels.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {meta.labels.map((lbl) => (
                      <span
                        key={lbl}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#fff0ea] border border-[#f58a4f]/30 text-xs font-semibold text-neutral-900"
                      >
                        <span>{lbl}</span>
                        <button
                          type="button"
                          onClick={() => removeLabel(lbl)}
                          aria-label={`Remove label ${lbl}`}
                          className="text-neutral-500 hover:text-red-600 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* SEO Tags & Search Meta */}
              <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-5">
                <div>
                  <h3 className="font-display text-base font-bold text-neutral-950">
                    SEO Tags, Search Snippet &amp; Alt Text
                  </h3>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    Optimize meta tags, OpenGraph / Twitter cards, Schema.org keywords, and image alt attributes.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-semibold text-neutral-700">SEO Title</label>
                      <span
                        className={`font-mono text-[11px] tabular-nums ${
                          titleLen >= 30 && titleLen <= 65
                            ? 'text-emerald-600'
                            : 'text-neutral-500'
                        }`}
                      >
                        {titleLen}/60 chars
                      </span>
                    </div>
                    <input
                      type="text"
                      value={editing.seoTitle || ''}
                      onChange={(e) => setEditing({ ...editing, seoTitle: e.target.value })}
                      placeholder="30–60 chars recommended (defaults to title)"
                      className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="text-xs font-semibold text-neutral-700">
                        Cover Image Alt Text (SEO)
                      </label>
                      <button
                        type="button"
                        disabled={altGeneratingKey !== null}
                        onClick={() =>
                          void generateAiAltForTargets(
                            'cover_seo',
                            [
                              {
                                key: 'cover',
                                imageUrl: editing.coverImage || '',
                                contextHeading: editing.title || editing.seoTitle || '',
                                contextBody: editing.excerpt || editing.seoDescription || '',
                                currentAlt: meta.coverAlt,
                              },
                            ],
                            (map) => {
                              const val = map.get('cover');
                              if (val) updatePostMeta({ coverAlt: val });
                            },
                          )
                        }
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#7c3aed] hover:underline disabled:opacity-50 cursor-pointer"
                      >
                        {altGeneratingKey === 'cover_seo' ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Sparkles className="w-3 h-3" />
                        )}
                        <span>{altGeneratingKey === 'cover_seo' ? 'Generating...' : 'Auto AI Alt'}</span>
                      </button>
                    </div>
                    <input
                      type="text"
                      value={meta.coverAlt}
                      onChange={(e) => updatePostMeta({ coverAlt: e.target.value })}
                      placeholder="Describe cover photo clearly for search engines"
                      className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-neutral-700">
                      SEO Meta Description
                    </label>
                    <span
                      className={`font-mono text-[11px] tabular-nums ${
                        descLen >= 110 && descLen <= 165
                          ? 'text-emerald-600'
                          : 'text-neutral-500'
                      }`}
                    >
                      {descLen}/160 chars
                    </span>
                  </div>
                  <textarea
                    rows={2}
                    value={editing.seoDescription || ''}
                    onChange={(e) => setEditing({ ...editing, seoDescription: e.target.value })}
                    placeholder="120–160 chars recommended (defaults to excerpt)"
                    className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
                  />
                </div>

                {/* SEO Keywords / Tags */}
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <label className="text-xs font-semibold text-neutral-700">
                      SEO Tags / Keywords ({meta.seoTags.length}/25 · recommended 10–14+ for ranking)
                    </label>
                    <button
                      type="button"
                      disabled={seoAssisting}
                      onClick={() => void handleAiGenerateSeoTags()}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#7c3aed] hover:underline disabled:opacity-50 cursor-pointer"
                    >
                      {seoAssisting ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      <span>{seoAssisting ? 'Generating...' : 'Auto Generate 10–14+ Tags (AI)'}</span>
                    </button>
                  </div>
                  <div className="flex gap-2 max-w-lg">
                    <input
                      type="text"
                      value={tagInput}
                      onChange={(e) => setTagInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addSeoTags(tagInput);
                        }
                      }}
                      placeholder="Add SEO keyword tags (comma separated)..."
                      className="flex-1 px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => addSeoTags(tagInput)}
                      className="px-4 py-2 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 cursor-pointer shrink-0"
                    >
                      Add Tag
                    </button>
                  </div>
                  {meta.seoTags.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-2.5">
                      {meta.seoTags.map((tag) => (
                        <span
                          key={tag}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-neutral-100 border border-neutral-200 text-xs font-medium text-neutral-800"
                        >
                          <span>#{tag}</span>
                          <button
                            type="button"
                            onClick={() => removeSeoTag(tag)}
                            aria-label={`Remove tag ${tag}`}
                            className="text-neutral-400 hover:text-red-600 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Canonical & Indexing */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center pt-2 border-t border-neutral-100">
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1">
                      Custom Canonical URL (optional)
                    </label>
                    <input
                      type="text"
                      value={meta.canonicalUrl}
                      onChange={(e) => updatePostMeta({ canonicalUrl: e.target.value })}
                      placeholder="Leave empty to auto-use current post URL"
                      className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-xs font-mono"
                    />
                  </div>
                  <label className="inline-flex items-center gap-2.5 text-sm font-medium text-neutral-800 cursor-pointer pt-4">
                    <input
                      type="checkbox"
                      checked={meta.noIndex}
                      onChange={(e) => updatePostMeta({ noIndex: e.target.checked })}
                      className="w-4 h-4 rounded accent-[#7c3aed]"
                    />
                    <span>Hide post from search engine indexing (noindex)</span>
                  </label>
                </div>

                {/* Google Search Snippet Preview */}
                <div className="rounded-xl border border-neutral-200 bg-neutral-50/70 p-4 space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-neutral-500 mb-1.5">
                    <Search className="w-3.5 h-3.5" />
                    <span>Google Search Snippet Preview</span>
                  </div>
                  <div className="text-xs text-emerald-700 font-mono truncate">
                    https://thardstudio.com{getPublicPostUrl(editing)}
                  </div>
                  <div className="text-base font-semibold text-[#1a0dab] leading-snug line-clamp-1">
                    {effectiveTitle}
                  </div>
                  <p className="text-xs text-neutral-600 leading-relaxed line-clamp-2">
                    {effectiveDesc}
                  </p>
                </div>
              </div>
            </div>
          );
        })()}

        {/* TAB 3: POST PAGE LAYOUT SETTINGS */}
        {editorTab === 'page_style' && (
          <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-6">
            <div>
              <h3 className="font-display text-base font-bold text-neutral-950">
                Public Post Page Appearance
              </h3>
              <p className="text-xs text-neutral-500 mt-0.5">
                Customize how the public article page looks—width, header alignment, cover styling, and vertical spacing.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Page Container Width
                </label>
                <select
                  value={ps.containerWidth}
                  onChange={(e) =>
                    updatePageStyle({
                      containerWidth: e.target.value as PostPageStyle['containerWidth'],
                    })
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                >
                  <option value="narrow">Narrow (Reading Focus · 672px)</option>
                  <option value="medium">Standard (Editorial · 768px)</option>
                  <option value="wide">Wide (Showcase · 1024px)</option>
                  <option value="full">Extra Wide (Magazine · 1152px)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Post Header Alignment
                </label>
                <select
                  value={ps.headerAlign}
                  onChange={(e) =>
                    updatePageStyle({
                      headerAlign: e.target.value as PostPageStyle['headerAlign'],
                    })
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                >
                  <option value="left">Align Left</option>
                  <option value="center">Centered Header</option>
                  <option value="right">Align Right</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Page Canvas Background
                </label>
                <select
                  value={ps.pageBg}
                  onChange={(e) =>
                    updatePageStyle({
                      pageBg: e.target.value as PostPageStyle['pageBg'],
                    })
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                >
                  <option value="white">Clean White</option>
                  <option value="warm">Warm Studio Tint (#fff9f6)</option>
                  <option value="soft">Soft Neutral Gray</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Top Page Padding ({ps.topPadding}px)
                </label>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={4}
                  value={ps.topPadding}
                  onChange={(e) => updatePageStyle({ topPadding: Number(e.target.value) })}
                  className="w-full accent-[#7c3aed] mt-2"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Bottom Page Padding ({ps.bottomPadding}px)
                </label>
                <input
                  type="range"
                  min={0}
                  max={120}
                  step={4}
                  value={ps.bottomPadding}
                  onChange={(e) => updatePageStyle({ bottomPadding: Number(e.target.value) })}
                  className="w-full accent-[#7c3aed] mt-2"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Gap Between Blocks ({ps.blockGap}px)
                </label>
                <input
                  type="range"
                  min={0}
                  max={56}
                  step={4}
                  value={ps.blockGap}
                  onChange={(e) => updatePageStyle({ blockGap: Number(e.target.value) })}
                  className="w-full accent-[#7c3aed] mt-2"
                />
              </div>
            </div>

            <div className="pt-4 border-t border-neutral-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-center">
              <label className="inline-flex items-center gap-2.5 text-sm font-semibold text-neutral-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={ps.showCover}
                  onChange={(e) => updatePageStyle({ showCover: e.target.checked })}
                  className="w-4 h-4 rounded accent-[#7c3aed]"
                />
                <span>Show Cover Image on Post Page</span>
              </label>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Feature Image Size
                </label>
                <select
                  value={ps.coverSize || 'md'}
                  disabled={!ps.showCover}
                  onChange={(e) =>
                    updatePageStyle({
                      coverSize: e.target.value as PostPageStyle['coverSize'],
                    })
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-sm disabled:opacity-45"
                >
                  <option value="sm">Small (576 × 281 px)</option>
                  <option value="md">Medium (768 × 375 px)</option>
                  <option value="lg">Large (1024 × 500 px)</option>
                  <option value="full">Full Container</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Cover Aspect Ratio
                </label>
                <select
                  value={ps.coverAspect}
                  disabled={!ps.showCover}
                  onChange={(e) =>
                    updatePageStyle({
                      coverAspect: e.target.value as PostPageStyle['coverAspect'],
                    })
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-sm disabled:opacity-45"
                >
                  <option value="auto">1024×500 Feature Banner (Default)</option>
                  <option value="16/10">16:10 Editorial</option>
                  <option value="16/9">16:9 Widescreen</option>
                  <option value="21/9">21:9 Cinema Banner</option>
                  <option value="4/3">4:3 Classic</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Cover Corner Style
                </label>
                <select
                  value={ps.coverRounded}
                  disabled={!ps.showCover}
                  onChange={(e) =>
                    updatePageStyle({
                      coverRounded: e.target.value as PostPageStyle['coverRounded'],
                    })
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-sm disabled:opacity-45"
                >
                  <option value="none">Square Corners</option>
                  <option value="md">Medium Rounded</option>
                  <option value="xl">Large Rounded</option>
                  <option value="2xl">Extra Rounded</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: LIVE PAGE PREVIEW & VISUAL AD PLACEMENT MODE */}
        {editorTab === 'preview' && (() => {
          const hiddenPreviewCount = doc.blocks.filter((b) => b.hidden).length;
          const deviceWrapClass =
            previewDevice === 'mobile'
              ? 'max-w-[390px] mx-auto border-x border-neutral-200 shadow-sm'
              : previewDevice === 'tablet'
                ? 'max-w-[768px] mx-auto border-x border-neutral-200 shadow-sm'
                : 'w-full';

          const previewModeBar = (
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="inline-flex rounded-xl border border-neutral-200 bg-white p-1 gap-1">
                <button
                  type="button"
                  onClick={() => setPreviewAdMode(true)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    previewAdMode
                      ? 'bg-[#7c3aed] text-white'
                      : 'text-neutral-600 hover:bg-neutral-100'
                  }`}
                >
                  <Megaphone className="w-3.5 h-3.5" />
                  <span>Visual Ad Preview (Drag &amp; Drop)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewAdMode(false)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    !previewAdMode
                      ? 'bg-neutral-950 text-white'
                      : 'text-neutral-600 hover:bg-neutral-100'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Clean Reader View</span>
                </button>
              </div>
              <span className="font-mono text-[11px] text-neutral-500 hidden md:inline">
                {getPublicPostUrl(editing)}
              </span>
            </div>
          );

          if (previewAdMode) {
            return (
              <div>
                {previewModeBar}
                <AdPlacementPreview
                  kind="post"
                  title={editing.title || ''}
                  subtitle={editing.excerpt || ''}
                  categoryLabel={editing.category || ''}
                  coverImage={editing.coverImage || undefined}
                  coverAlt={normalizePostMeta(doc.meta).coverAlt || editing.title || 'Post cover'}
                  doc={doc}
                  adUnits={adUnits}
                  previewDevice={previewDevice}
                  onPreviewDeviceChange={setPreviewDevice}
                  onReorderBlocks={reorderBlock}
                  onToggleBlockHidden={(blockId) =>
                    updateBlock(blockId, (b) => ({ ...b, hidden: !b.hidden }))
                  }
                  onToggleAllAds={() =>
                    setDoc((prev) => ({
                      ...prev,
                      meta: {
                        ...(prev.meta || DEFAULT_POST_META),
                        showAds: prev.meta?.showAds === false ? true : false,
                      },
                    }))
                  }
                  onToggleAutoAds={() =>
                    setDoc((prev) => ({
                      ...prev,
                      meta: {
                        ...(prev.meta || DEFAULT_POST_META),
                        showAutoAds: prev.meta?.showAutoAds === false ? true : false,
                      },
                    }))
                  }
                  onInsertAdBlockAt={(insertIdx) => {
                    const newAd = makeDefaultBlock('ad');
                    setDoc((prev) => {
                      const next = [...prev.blocks];
                      next.splice(Math.max(0, Math.min(next.length, insertIdx)), 0, newAd);
                      return { ...prev, blocks: next };
                    });
                  }}
                  onChangeAdUnitKey={(blockId, adUnitKey) =>
                    updateBlock(blockId, (b) => (b.type === 'ad' ? { ...b, adUnitKey } : b))
                  }
                  onRemoveBlock={(blockId) =>
                    setDoc((prev) => ({
                      ...prev,
                      blocks: prev.blocks.filter((b) => b.id !== blockId),
                    }))
                  }
                  onUpdateTitle={(title) =>
                    setEditing((prev) => (prev ? { ...prev, title } : prev))
                  }
                  onUpdateSubtitle={(excerpt) =>
                    setEditing((prev) => (prev ? { ...prev, excerpt } : prev))
                  }
                  onUpdateCategory={(category) =>
                    setEditing((prev) => (prev ? { ...prev, category } : prev))
                  }
                  onUpdateCoverImage={(coverImage) =>
                    setEditing((prev) => (prev ? { ...prev, coverImage } : prev))
                  }
                  onUpdateCoverAlt={(coverAlt) => updatePostMeta({ coverAlt })}
                  onUpdateBlock={updateBlock}
                  onPickImage={(target) => setPickerTarget(target)}
                />
              </div>
            );
          }

          return (
          <div>
          {previewModeBar}
          <div className="rounded-2xl border border-neutral-200 overflow-hidden shadow-xs bg-neutral-100/60">
            <div className="bg-neutral-100 border-b border-neutral-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-600">
              <span>
                Live Preview · Width: {ps.containerWidth} · Cover: {ps.coverSize || 'md'}
                {hiddenPreviewCount > 0 ? ` · ${hiddenPreviewCount} hidden section${hiddenPreviewCount === 1 ? '' : 's'} excluded` : ''}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setReaderInlineEdit((v) => !v);
                    setReaderEditingBlockId(null);
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                    readerInlineEdit
                      ? 'bg-neutral-950 border-neutral-950 text-white hover:bg-neutral-800'
                      : 'bg-white border-neutral-200 text-neutral-700 hover:bg-neutral-50'
                  }`}
                >
                  <Pencil className="w-3 h-3" />
                  <span>Edit Text &amp; Images: {readerInlineEdit ? 'ON' : 'OFF'}</span>
                </button>
                <div className="inline-flex rounded-lg border border-neutral-200 bg-white p-0.5">
                  {([
                    { id: 'desktop', label: 'Desktop', Icon: Monitor },
                    { id: 'tablet', label: 'Tablet', Icon: Tablet },
                    { id: 'mobile', label: 'Mobile', Icon: Smartphone },
                  ] as const).map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setPreviewDevice(id)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                        previewDevice === id ? 'bg-neutral-950 text-white' : 'text-neutral-600 hover:bg-neutral-100'
                      }`}
                    >
                      <Icon className="w-3 h-3" />
                      <span className="hidden sm:inline">{label}</span>
                    </button>
                  ))}
                </div>
                <span className="font-mono text-[11px] hidden md:inline">{getPublicPostUrl(editing)}</span>
              </div>
            </div>
            <div className={deviceWrapClass}>
            <div
              style={{
                paddingTop: `${ps.topPadding}px`,
                paddingBottom: `${ps.bottomPadding}px`,
              }}
              className={`px-4 sm:px-8 ${previewBgClass}`}
            >
              <div className={`${previewContainerClass} mx-auto`}>
                <div className="flex flex-col text-left items-start mb-8">
                  <PreviewEditableText
                    as="h1"
                    value={editing.title || ''}
                    placeholder="Untitled Custom Post"
                    enabled={readerInlineEdit}
                    ariaLabel="Post title"
                    onChange={(title) =>
                      setEditing((prev) => (prev ? { ...prev, title } : prev))
                    }
                    className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-neutral-950 text-left mb-3 w-full"
                  />
                  <div className="flex flex-wrap items-center justify-start gap-2.5 text-xs text-neutral-500">
                    <div className="min-w-[80px]">
                      <PreviewEditableText
                        as="span"
                        value={editing.category || ''}
                        placeholder="Category"
                        enabled={readerInlineEdit}
                        ariaLabel="Category"
                        onChange={(category) =>
                          setEditing((prev) => (prev ? { ...prev, category } : prev))
                        }
                        className="font-semibold text-[#7c3aed]"
                      />
                    </div>
                    {normalizePostMeta(doc.meta).showAuthorPublic === true && (() => {
                      const previewAvatar =
                        resolveAuthorAvatar(editing.authorName || '') ??
                        editing.authorAvatar?.trim();
                      return (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1.5">
                            {previewAvatar ? (
                              <img
                                src={previewAvatar}
                                alt={editing.authorName || 'Author'}
                                width={20}
                                height={20}
                                decoding="async"
                                referrerPolicy="no-referrer"
                                className="w-5 h-5 rounded-full object-cover border border-neutral-200"
                              />
                            ) : null}
                            <span>By {editing.authorName || 'Thard Studio'}</span>
                          </span>
                        </>
                      );
                    })()}
                    {normalizePostMeta(doc.meta).showLabelsPublic &&
                      normalizePostMeta(doc.meta).labels.map((lbl) => (
                        <span
                          key={lbl}
                          className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#7c3aed]/10 text-[#7c3aed] text-[11px] font-semibold"
                        >
                          {lbl}
                        </span>
                      ))}
                  </div>
                </div>

                {ps.showCover && (
                  <div className="mb-8">
                    <PreviewEditableCover
                      coverImage={editing.coverImage || undefined}
                      coverAlt={normalizePostMeta(doc.meta).coverAlt || editing.title || 'Post cover'}
                      title={editing.title || 'Post cover'}
                      sizeClass={previewCoverSize}
                      roundedClass={previewCoverRounded}
                      aspectClass={previewCoverAspect}
                      enabled={readerInlineEdit}
                      onPickCoverImage={() => setPickerTarget({ kind: 'cover' })}
                      onUpdateCoverImage={(coverImage) =>
                        setEditing((prev) => (prev ? { ...prev, coverImage } : prev))
                      }
                      onUpdateCoverAlt={(coverAlt) => updatePostMeta({ coverAlt })}
                    />
                  </div>
                )}

                {(() => {
                  const nextHeadingId = createHeadingIdFactory();
                  const visibleBlocks = doc.blocks.filter((b) => !b.hidden);
                  return (
                    <div className="flex flex-col w-full min-w-0">
                      {visibleBlocks.map((block) => (
                        <PreviewEditableBlock
                          key={block.id}
                          block={block}
                          enabled={readerInlineEdit}
                          isEditing={readerEditingBlockId === block.id}
                          rendered={renderPostBlock(block, nextHeadingId, true)}
                          onStartEdit={() => setReaderEditingBlockId(block.id)}
                          onStopEdit={() => setReaderEditingBlockId(null)}
                          onUpdateBlock={(updater) => updateBlock(block.id, updater)}
                          onPickImage={(target) => setPickerTarget(target)}
                        />
                      ))}
                    </div>
                  );
                })()}

                {(() => {
                  const previewMeta = normalizePostMeta(doc.meta, { dropEmptyFaqs: true });
                  if (previewMeta.showFaqsPublic === false || !previewMeta.faqs?.length) return null;
                  return (
                    <section
                      aria-label="Frequently Asked Questions"
                      className="mt-10 rounded-2xl border border-neutral-200 bg-neutral-50/60 p-5 sm:p-7 space-y-4"
                    >
                      <h2 className="font-display text-xl sm:text-2xl font-bold text-neutral-950">
                        Frequently Asked Questions
                      </h2>
                      <div className="space-y-3">
                        {previewMeta.faqs.map((faq, idx) => (
                          <details
                            key={idx}
                            className="group rounded-xl border border-neutral-200 bg-white px-4 py-3"
                          >
                            <summary className="font-display text-sm font-semibold text-neutral-950 cursor-pointer list-none flex items-center justify-between gap-2">
                              <span>{faq.question}</span>
                              <span className="text-[#7c3aed] text-base leading-none group-open:rotate-45 transition-transform">
                                +
                              </span>
                            </summary>
                            <p className="mt-2 text-sm text-neutral-600 leading-relaxed">
                              {faq.answer}
                            </p>
                          </details>
                        ))}
                      </div>
                    </section>
                  );
                })()}

                {editing.linkedAppId && (() => {
                  const previewApp = apps.find((a) => a.id === editing.linkedAppId);
                  if (!previewApp) return null;
                  const appTitle = previewApp.name?.trim() || previewApp.slug;
                  return (
                    <div className="mt-10 rounded-[24px] border border-neutral-200/90 bg-[#fff9f6] p-5 sm:p-7 shadow-xs">
                      <div className="flex items-start gap-4 sm:gap-5 min-w-0">
                        {previewApp.iconUrl ? (
                          <img
                            src={previewApp.iconUrl}
                            alt={`${appTitle} icon`}
                            width={96}
                            height={96}
                            decoding="async"
                            className="w-20 h-20 sm:w-24 sm:h-24 rounded-[22px] object-cover shrink-0 ring-1 ring-black/[0.06] shadow-[0_14px_30px_-8px_rgba(17,24,39,0.28)]"
                          />
                        ) : (
                          <span
                            className="w-20 h-20 sm:w-24 sm:h-24 rounded-[22px] text-white inline-flex items-center justify-center shrink-0 ring-1 ring-black/[0.06] shadow-[0_14px_30px_-8px_rgba(17,24,39,0.28)]"
                            style={{ backgroundColor: previewApp.accentColor }}
                          >
                            <DynamicIcon name={previewApp.iconKey} className="w-10 h-10" />
                          </span>
                        )}
                        <div className="min-w-0 min-h-20 sm:min-h-24 flex flex-col justify-center gap-1 sm:gap-1.5">
                          {previewApp.category?.trim() && (
                            <span className="inline-block text-[11px] sm:text-xs font-semibold uppercase tracking-wide text-[#7c3aed] leading-none">
                              {previewApp.category}
                            </span>
                          )}
                          <div className="font-display text-xl sm:text-[28px] md:text-[32px] font-extrabold tracking-tight text-neutral-950 leading-[1.12] break-words">
                            {appTitle}
                          </div>
                          {previewApp.shortDescription?.trim() && (
                            <p className="text-xs sm:text-[15px] text-neutral-600 max-w-2xl leading-snug">
                              {previewApp.shortDescription}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="mt-6 pt-5 border-t border-black/[0.06]">
                        <AppDownloadButtons app={previewApp} align="left" />
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
            </div>
          </div>
          </div>
          );
        })()}

        <MediaPickerModal
          open={pickerTarget !== null}
          onClose={() => setPickerTarget(null)}
          onSelect={(url, altText) => {
            if (!pickerTarget) return;
            const cleanPickedAlt = (altText || '').trim();
            if (pickerTarget.kind === 'cover') {
              setEditing({ ...editing, coverImage: url });
              const currentCoverAlt = normalizePostMeta(doc.meta).coverAlt.trim();
              if (cleanPickedAlt && !currentCoverAlt) {
                updatePostMeta({ coverAlt: cleanPickedAlt });
              } else if (!cleanPickedAlt && !currentCoverAlt) {
                void generateAiAltForTargets(
                  'cover',
                  [
                    {
                      key: 'cover',
                      imageUrl: url,
                      contextHeading: editing.title || editing.seoTitle || '',
                      contextBody: editing.excerpt || '',
                    },
                  ],
                  (map) => {
                    const val = map.get('cover');
                    if (val) updatePostMeta({ coverAlt: val });
                  },
                );
              }
            } else if (pickerTarget.kind === 'html-block') {
              const safeAlt = (cleanPickedAlt || editing.title || 'Post image').replace(/"/g, '&quot;');
              const imgTag = `<img src="${url}" alt="${safeAlt}" width="1200" height="675" loading="lazy" decoding="async" style="max-width:100%; height:auto; border-radius:16px;" />\n`;
              updateBlock(pickerTarget.blockId, (b) =>
                b.type === 'html'
                  ? {
                      ...b,
                      html: `${b.html}${b.html && !b.html.endsWith('\n') ? '\n' : ''}${imgTag}`,
                    }
                  : b,
              );
            } else if (pickerTarget.kind === 'grid-cell') {
              const targetBlockId = pickerTarget.blockId;
              const targetCellId = pickerTarget.cellId;
              const existingBlock = doc.blocks.find((b) => b.id === targetBlockId);
              const existingCell =
                existingBlock?.type === 'columns'
                  ? existingBlock.items.find((it) => it.id === targetCellId)
                  : undefined;
              updateBlock(targetBlockId, (b) =>
                b.type === 'columns'
                  ? {
                      ...b,
                      items: b.items.map((it) =>
                        it.id === targetCellId
                          ? {
                              ...it,
                              imageUrl: url,
                              imagePosition: it.imagePosition === 'none' ? 'top' : it.imagePosition,
                              alt: it.alt?.trim() ? it.alt : cleanPickedAlt || it.alt,
                            }
                          : it,
                      ),
                    }
                  : b,
              );
              if (!cleanPickedAlt && !existingCell?.alt?.trim()) {
                void generateAiAltForTargets(
                  `cell:${targetCellId}`,
                  [
                    {
                      key: `cell:${targetCellId}`,
                      imageUrl: url,
                      contextHeading: existingCell?.title || editing.title || '',
                      contextBody: existingCell?.body?.slice(0, 200) || '',
                    },
                  ],
                  (map) => {
                    const val = map.get(`cell:${targetCellId}`);
                    if (val) {
                      updateBlock(targetBlockId, (b) =>
                        b.type === 'columns'
                          ? {
                              ...b,
                              items: b.items.map((it) =>
                                it.id === targetCellId && !it.alt?.trim() ? { ...it, alt: val } : it,
                              ),
                            }
                          : b,
                      );
                    }
                  },
                );
              }
            } else if (pickerTarget.kind === 'gallery-item') {
              const targetBlockId = pickerTarget.blockId;
              const targetItemId = pickerTarget.itemId;
              const existingBlock = doc.blocks.find((b) => b.id === targetBlockId);
              const existingItem =
                existingBlock?.type === 'gallery'
                  ? existingBlock.items.find((it) => it.id === targetItemId)
                  : undefined;
              updateBlock(targetBlockId, (b) =>
                b.type === 'gallery'
                  ? {
                      ...b,
                      items: b.items.map((it) =>
                        it.id === targetItemId
                          ? {
                              ...it,
                              imageUrl: url,
                              alt: it.alt?.trim() ? it.alt : cleanPickedAlt || it.alt,
                            }
                          : it,
                      ),
                    }
                  : b,
              );
              if (!cleanPickedAlt && !existingItem?.alt?.trim()) {
                void generateAiAltForTargets(
                  `gallery:${targetItemId}`,
                  [
                    {
                      key: `gallery:${targetItemId}`,
                      imageUrl: url,
                      contextHeading:
                        (existingBlock?.type === 'gallery' ? existingBlock.heading : '') ||
                        editing.title ||
                        '',
                      contextBody: existingItem?.caption || '',
                    },
                  ],
                  (map) => {
                    const val = map.get(`gallery:${targetItemId}`);
                    if (val) {
                      updateBlock(targetBlockId, (b) =>
                        b.type === 'gallery'
                          ? {
                              ...b,
                              items: b.items.map((it) =>
                                it.id === targetItemId && !it.alt?.trim() ? { ...it, alt: val } : it,
                              ),
                            }
                          : b,
                      );
                    }
                  },
                );
              }
            } else {
              const targetBlockId = pickerTarget.blockId;
              const existingBlock = doc.blocks.find((b) => b.id === targetBlockId);
              const existingAlt =
                existingBlock && (existingBlock.type === 'image' || existingBlock.type === 'image_text')
                  ? existingBlock.alt
                  : '';
              updateBlock(targetBlockId, (b) => {
                if (b.type === 'image' || b.type === 'image_text') {
                  return {
                    ...b,
                    imageUrl: url,
                    alt: b.alt?.trim() ? b.alt : cleanPickedAlt || b.alt,
                  };
                }
                return b;
              });
              if (!cleanPickedAlt && !existingAlt.trim()) {
                void generateAiAltForTargets(
                  `block:${targetBlockId}`,
                  [
                    {
                      key: `block:${targetBlockId}`,
                      imageUrl: url,
                      contextHeading:
                        (existingBlock?.type === 'image_text' ? existingBlock.heading : '') ||
                        editing.title ||
                        '',
                      contextBody:
                        existingBlock?.type === 'image_text'
                          ? existingBlock.body.slice(0, 220)
                          : existingBlock?.type === 'image'
                            ? existingBlock.caption
                            : '',
                    },
                  ],
                  (map) => {
                    const val = map.get(`block:${targetBlockId}`);
                    if (val) {
                      updateBlock(targetBlockId, (b) =>
                        (b.type === 'image' || b.type === 'image_text') && !b.alt?.trim()
                          ? { ...b, alt: val }
                          : b,
                      );
                    }
                  },
                );
              }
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
          Design custom posts with flexible image + text blocks, or import articles from TXT, CSV, Markdown, HTML, JSON, or XML.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setImportModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-neutral-200 bg-white text-neutral-900 text-xs font-semibold hover:bg-neutral-50 cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-4 h-4 text-[#7c3aed]" />
            <span>Import Posts (TXT / CSV)</span>
          </button>
          <button
            type="button"
            onClick={() => startNewPost(defaultPageId)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-neutral-950 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>New Custom Post</span>
          </button>
        </div>
      </div>

      {/* Filter Posts by Target Page, Search & Status */}
      <div className="space-y-3">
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

        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={adminSearch}
              onChange={(e) => setAdminSearch(e.target.value)}
              placeholder="Filter posts by title, slug, category, tag, or author..."
              aria-label="Filter admin posts"
              className="w-full pl-9 pr-8 py-2 rounded-xl border border-neutral-200 bg-white text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-[#7c3aed] outline-none"
            />
            {adminSearch && (
              <button
                type="button"
                onClick={() => setAdminSearch('')}
                aria-label="Clear post filter"
                className="p-1 rounded-md text-neutral-400 hover:text-neutral-800 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <select
            aria-label="Filter posts by status"
            value={filterStatus}
            onChange={(e) =>
              setFilterStatus(
                e.target.value as 'all' | 'published' | 'draft' | 'scheduled' | 'archived',
              )
            }
            className="px-3 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-700 shrink-0"
          >
            <option value="all">All statuses</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
            <option value="scheduled">Scheduled</option>
            <option value="archived">Archived</option>
          </select>
        </div>
      </div>

      {importBanner && importBanner.length > 0 && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs text-emerald-900 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-semibold">
              Imported {importBanner.length} {importBanner.length === 1 ? 'post' : 'posts'}!
            </span>
            {importBanner.slice(0, 3).map((createdPost) =>
              createdPost.status === 'published' ? (
                <a
                  key={createdPost.id}
                  href={getPublicPostUrl(createdPost)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-emerald-200 text-emerald-800 font-semibold hover:bg-emerald-100/60"
                >
                  <span className="truncate max-w-[160px]">{createdPost.title}</span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
              ) : null,
            )}
          </div>
          <button
            type="button"
            onClick={() => setImportBanner(null)}
            aria-label="Dismiss import notice"
            className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {bulkBanner && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs text-emerald-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{bulkBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setBulkBanner(null)}
            aria-label="Dismiss bulk schedule message"
            className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {(() => {
        const qLower = adminSearch.trim().toLowerCase();
        const visiblePosts = posts.filter((post) => {
          if (filterStatus !== 'all' && post.status !== filterStatus) return false;
          if (!qLower) return true;
          const meta = extractPostMeta(post.content);
          return (
            post.title.toLowerCase().includes(qLower) ||
            post.slug.toLowerCase().includes(qLower) ||
            post.category.toLowerCase().includes(qLower) ||
            post.authorName.toLowerCase().includes(qLower) ||
            post.excerpt.toLowerCase().includes(qLower) ||
            meta.labels.some((l) => l.toLowerCase().includes(qLower)) ||
            meta.seoTags.some((t) => t.toLowerCase().includes(qLower))
          );
        });

        const handleBulkSchedulePosts = async (e: React.FormEvent) => {
          e.preventDefault();
          if (selectedPostIds.length === 0 || bulkScheduling) return;
          const dt = new Date(bulkStartAt);
          if (Number.isNaN(dt.getTime())) {
            setError('Choose a valid bulk schedule start date and time.');
            return;
          }
          if (bulkTargetStatus === 'published' && !bulkPublishConfirmed) {
            setError('Confirm live publishing before running a bulk publish.');
            return;
          }
          setBulkScheduling(true);
          setError(null);
          setBulkBanner(null);
          try {
            const res = await authFetch('/api/admin/ai/blog-posts/bulk-schedule', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                postIds: selectedPostIds,
                startAt: dt.toISOString(),
                intervalHours: bulkIntervalHours,
                targetStatus: bulkTargetStatus,
                confirmed: bulkTargetStatus === 'published' ? bulkPublishConfirmed : undefined,
                autoInternalLinks: bulkAutoLinks,
              }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Bulk schedule failed');
            setSelectedPostIds([]);
            setBulkScheduleOpen(false);
            setBulkPublishConfirmed(false);
            setBulkBanner(
              `Updated ${data.updatedCount} post(s) to "${bulkTargetStatus}" (${bulkIntervalHours}h stagger)${data.totalLinksAdded ? ` and inserted ${data.totalLinksAdded} internal link(s)` : ''}.`,
            );
            await loadData();
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Bulk schedule error');
          } finally {
            setBulkScheduling(false);
          }
        };

        return (
          <div className="space-y-3">
            {visiblePosts.length > 0 && (
              <div className="rounded-2xl border border-neutral-200 bg-white px-4 py-3 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        const visibleIds = visiblePosts.slice(0, 30).map((p) => p.id);
                        const allChecked =
                          visibleIds.length > 0 &&
                          visibleIds.every((id) => selectedPostIds.includes(id));
                        setSelectedPostIds(allChecked ? [] : visibleIds);
                      }}
                      className="px-2.5 py-1 rounded-lg border border-neutral-200 bg-neutral-50 text-[11px] font-semibold text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                    >
                      {visiblePosts.slice(0, 30).every((p) => selectedPostIds.includes(p.id))
                        ? 'Unselect Visible'
                        : `Select Visible (${Math.min(30, visiblePosts.length)})`}
                    </button>
                    {selectedPostIds.length > 0 && (
                      <>
                        <span className="font-semibold text-neutral-800">
                          {selectedPostIds.length} selected
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedPostIds([]);
                            setBulkScheduleOpen(false);
                          }}
                          className="text-[11px] font-semibold text-neutral-500 hover:text-neutral-900 cursor-pointer"
                        >
                          Clear
                        </button>
                      </>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={selectedPostIds.length === 0}
                    onClick={() => setBulkScheduleOpen((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#7c3aed] text-white text-xs font-semibold hover:bg-[#6d28d9] disabled:opacity-40 cursor-pointer"
                  >
                    <CalendarClock className="w-3.5 h-3.5" />
                    <span>Bulk Schedule &amp; Link ({selectedPostIds.length})</span>
                  </button>
                </div>

                {bulkScheduleOpen && selectedPostIds.length > 0 && (
                  <form
                    onSubmit={handleBulkSchedulePosts}
                    className="pt-3 border-t border-neutral-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end text-xs"
                  >
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                        Start Date &amp; Time
                      </label>
                      <input
                        type="datetime-local"
                        required
                        value={bulkStartAt}
                        onChange={(e) => setBulkStartAt(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                        Interval
                      </label>
                      <select
                        value={bulkIntervalHours}
                        onChange={(e) => setBulkIntervalHours(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-xs"
                      >
                        <option value={12}>Every 12 hours</option>
                        <option value={24}>Daily (24 hours)</option>
                        <option value={48}>Every 2 days (48h)</option>
                        <option value={72}>Every 3 days (72h)</option>
                        <option value={168}>Weekly (168h)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                        Target Status
                      </label>
                      <select
                        value={bulkTargetStatus}
                        onChange={(e) => {
                          setBulkTargetStatus(e.target.value as 'scheduled' | 'draft' | 'published');
                          setBulkPublishConfirmed(false);
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-xs"
                      >
                        <option value="scheduled">Scheduled (staggered)</option>
                        <option value="draft">Draft</option>
                        <option value="published">Published (backdate/live)</option>
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <label className="inline-flex items-center gap-2 text-[11px] font-medium text-neutral-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={bulkAutoLinks}
                          onChange={(e) => setBulkAutoLinks(e.target.checked)}
                          className="accent-[#7c3aed]"
                        />
                        <span>Auto-insert missing internal links</span>
                      </label>
                      {bulkTargetStatus === 'published' && (
                        <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-amber-800 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={bulkPublishConfirmed}
                            onChange={(e) => setBulkPublishConfirmed(e.target.checked)}
                            className="accent-amber-700"
                          />
                          <span>Confirm live publish</span>
                        </label>
                      )}
                    </div>
                    <button
                      type="submit"
                      disabled={bulkScheduling}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
                    >
                      {bulkScheduling ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CalendarClock className="w-3.5 h-3.5" />}
                      <span>{bulkScheduling ? 'Applying...' : 'Apply Bulk Schedule'}</span>
                    </button>
                  </form>
                )}
              </div>
            )}

            <div className="rounded-2xl border border-neutral-200 bg-white divide-y divide-neutral-100">
            {loading ? (
              <div className="p-8 text-center text-xs text-neutral-500">Loading posts...</div>
            ) : visiblePosts.length === 0 ? (
              <div className="p-8 text-center text-xs text-neutral-500 space-y-2">
                <div>
                  {posts.length === 0
                    ? 'No posts found for this selection yet. Click "New Custom Post" to design one.'
                    : 'No posts match the current search or status filter.'}
                </div>
                {(adminSearch || filterStatus !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setAdminSearch('');
                      setFilterStatus('all');
                    }}
                    className="px-3 py-1.5 rounded-lg border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                  >
                    Reset search &amp; status filter
                  </button>
                )}
              </div>
            ) : (
              visiblePosts.map((post) => (
                <div key={post.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
                  <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                    <input
                      type="checkbox"
                      checked={selectedPostIds.includes(post.id)}
                      aria-label={`Select post ${post.title}`}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedPostIds((prev) =>
                            prev.includes(post.id) || prev.length >= 30
                              ? prev
                              : [...prev, post.id],
                          );
                        } else {
                          setSelectedPostIds((prev) => prev.filter((id) => id !== post.id));
                        }
                      }}
                      className="w-4 h-4 rounded accent-[#7c3aed] shrink-0 cursor-pointer"
                    />
                    <div className="w-16 h-12 rounded-xl overflow-hidden bg-neutral-100 shrink-0">
                      <ResilientImage
                        src={post.coverImage}
                        alt={post.title}
                        width={64}
                        height={48}
                        className="w-full h-full object-cover"
                        fallbackClassName="w-full h-full"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="font-display text-sm font-bold text-neutral-950 truncate">
                        {post.title}
                      </div>
                      <div className="text-xs text-neutral-500 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                        <span className="font-medium text-[#7c3aed]">{pageLabel(post.pageId)}</span>
                        {post.linkedAppId && (() => {
                          const linked = apps.find((a) => a.id === post.linkedAppId);
                          return linked ? (
                            <>
                              <span>·</span>
                              <span className="font-medium text-[#7c3aed]">
                                App: {linked.name || linked.slug}
                              </span>
                            </>
                          ) : null;
                        })()}
                        <span>·</span>
                        <span>{post.category}</span>
                        <span>·</span>
                        <span
                          className={`font-semibold ${
                            post.status === 'published'
                              ? 'text-emerald-700'
                              : post.status === 'scheduled'
                                ? 'text-amber-700'
                                : 'text-neutral-500'
                          }`}
                        >
                          {post.status}
                        </span>
                        <span>·</span>
                        <span className="font-mono tabular-nums">
                          {new Date(post.publishedAt).toLocaleDateString()}
                        </span>
                        {extractPostMeta(post.content).labels.length > 0 && (
                          <>
                            <span>·</span>
                            <span className="text-neutral-600">
                              {extractPostMeta(post.content).labels.slice(0, 3).join(', ')}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0 self-end sm:self-center">
                    {(post.status === 'draft' || post.status === 'published') && (
                      <button
                        type="button"
                        disabled={togglingStatusId === post.id}
                        onClick={() => void handleQuickToggleStatus(post)}
                        title={
                          post.status === 'published'
                            ? 'Switch back to Draft'
                            : 'Publish post immediately'
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white text-[11px] font-semibold text-neutral-700 hover:bg-neutral-50 disabled:opacity-50 cursor-pointer mr-1"
                      >
                        {togglingStatusId === post.id ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : post.status === 'published' ? (
                          <EyeOff className="w-3 h-3 text-neutral-500" />
                        ) : (
                          <Eye className="w-3 h-3 text-emerald-600" />
                        )}
                        <span>{post.status === 'published' ? 'Unpublish' : 'Publish'}</span>
                      </button>
                    )}
                    {post.status === 'published' && (
                      <a
                        href={getPublicPostUrl(post)}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`View ${post.title}`}
                        title="Open post page"
                        className="p-2 rounded-lg text-neutral-500 hover:text-[#7c3aed] hover:bg-neutral-100"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => duplicatePost(post)}
                      aria-label={`Duplicate ${post.title}`}
                      title="Duplicate as draft"
                      className="p-2 rounded-lg text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 cursor-pointer"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openExistingPost(post)}
                      aria-label={`Edit ${post.title}`}
                      title="Edit post"
                      className="p-2 rounded-lg text-neutral-600 hover:bg-neutral-100 cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    {confirmDeleteId === post.id ? (
                      <div className="inline-flex items-center gap-1 ml-1">
                        <button
                          type="button"
                          onClick={() => handleDelete(post.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-red-600 text-white text-[11px] font-semibold hover:bg-red-700 cursor-pointer"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1.5 rounded-lg border border-neutral-200 bg-white text-neutral-600 text-[11px] font-semibold hover:bg-neutral-50 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleDelete(post.id)}
                        aria-label={`Delete ${post.title}`}
                        title="Delete post"
                        className="p-2 rounded-lg text-neutral-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
            </div>
          </div>
        );
      })()}

      <BlogImportModal
        open={importModalOpen}
        pages={pages}
        apps={apps}
        authors={authors}
        defaultPageId={defaultPageId}
        defaultAuthorName={user?.name || 'Thard Studio'}
        onClose={() => setImportModalOpen(false)}
        onImported={async (created) => {
          setImportModalOpen(false);
          setImportBanner(created);
          await loadData();
        }}
        onOpenInDesigner={openImportedDraftInDesigner}
      />
    </div>
  );
}
