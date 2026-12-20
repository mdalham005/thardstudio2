import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Loader2,
  Pencil,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { CategorySelect, emitCategoriesUpdated } from '../../components/CategorySelect.tsx';
import { RichContent } from '../../components/RichContent.tsx';
import { useAuth } from '../../lib/authContext.tsx';
import {
  buildDocumentFromImportedBody,
  type ImportDefaults,
  type ImportedPostDraft,
  type ImportFormatMode,
  parsePostsFromSource,
  SAMPLE_IMPORT_CSV,
  SAMPLE_IMPORT_TXT,
  slugifyPostTitle,
} from '../../lib/postImport.ts';
import type { AppItem, AuthorOption, BlogPost, CustomPage } from '../../types/cms.ts';

interface LoadedFileSource {
  id: string;
  name: string;
  rawText: string;
}

const DEFAULT_COVER = '/src/assets/images/blog_habit_design_1797594592921.jpg';

function downloadSample(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function BlogImportModal({
  open,
  pages,
  apps,
  authors,
  defaultPageId,
  defaultAuthorName,
  onClose,
  onImported,
  onOpenInDesigner,
}: {
  open: boolean;
  pages: CustomPage[];
  apps: AppItem[];
  authors: AuthorOption[];
  defaultPageId: number | null;
  defaultAuthorName: string;
  onClose: () => void;
  onImported: (created: BlogPost[]) => void;
  onOpenInDesigner: (draft: ImportedPostDraft, pageId: number | null, linkedAppId: number | null) => void;
}) {
  const { authFetch } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [inputMode, setInputMode] = useState<'file' | 'paste'>('file');
  const [pastedName, setPastedName] = useState('imported-post.txt');
  const [pastedText, setPastedText] = useState('');
  const [sources, setSources] = useState<LoadedFileSource[]>([]);

  const [pageId, setPageId] = useState<number | null>(defaultPageId);
  const [linkedAppId, setLinkedAppId] = useState<number | null>(null);
  const [defaultCategory, setDefaultCategory] = useState('Updates');
  const [authorName, setAuthorName] = useState(defaultAuthorName || 'Thard Studio');
  const [showAuthorPublic, setShowAuthorPublic] = useState(false);
  const [defaultStatus, setDefaultStatus] = useState<'published' | 'draft' | 'scheduled'>('published');
  const [formatMode, setFormatMode] = useState<ImportFormatMode>('auto');

  const [drafts, setDrafts] = useState<ImportedPostDraft[]>([]);
  const [previewDraftId, setPreviewDraftId] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const defaults: ImportDefaults = useMemo(
    () => ({
      category: defaultCategory,
      authorName,
      coverImage: DEFAULT_COVER,
      status: defaultStatus,
      formatMode,
    }),
    [defaultCategory, authorName, defaultStatus, formatMode],
  );

  if (!open) return null;

  const parseAndLoadSources = (nextSources: LoadedFileSource[], nextDefaults: ImportDefaults) => {
    setError(null);
    const collected: ImportedPostDraft[] = [];
    const errors: string[] = [];

    for (const src of nextSources) {
      try {
        const parsed = parsePostsFromSource(src.rawText, src.name, nextDefaults);
        collected.push(...parsed);
      } catch (err) {
        errors.push(`${src.name}: ${err instanceof Error ? err.message : 'Unable to parse file'}`);
      }
    }

    setDrafts(collected);
    if (errors.length > 0) {
      setError(errors.join(' | '));
    }
    if (collected.length > 0 && !collected.some((d) => d.tempId === previewDraftId)) {
      setPreviewDraftId(null);
    }
  };

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setError(null);
    const loaded: LoadedFileSource[] = [];
    for (const file of Array.from(fileList)) {
      try {
        const text = await file.text();
        loaded.push({
          id: `${file.name}_${file.size}_${file.lastModified}`,
          name: file.name,
          rawText: text,
        });
      } catch {
        setError(`Failed to read "${file.name}".`);
      }
    }
    const merged = [...sources, ...loaded];
    setSources(merged);
    parseAndLoadSources(merged, defaults);
  };

  const handleParsePasted = () => {
    if (!pastedText.trim()) {
      setError('Paste your TXT, CSV, Markdown, HTML, JSON, or XML content first.');
      return;
    }
    const pasteSource: LoadedFileSource = {
      id: `paste_${Date.now()}`,
      name: pastedName.trim() || 'pasted-post.txt',
      rawText: pastedText,
    };
    const nextSources = [pasteSource];
    setSources(nextSources);
    parseAndLoadSources(nextSources, defaults);
  };

  const handleFormatChange = (nextMode: ImportFormatMode) => {
    setFormatMode(nextMode);
    setDrafts((prev) =>
      prev.map((d) => ({
        ...d,
        content: buildDocumentFromImportedBody(d.rawContent, {
          formatMode: nextMode,
          sourceFormat: d.sourceFormat,
          tags: d.tags,
          labels: d.labels,
          showAuthorPublic,
        }),
      })),
    );
  };

  const handleToggleShowAuthor = () => {
    const nextVal = !showAuthorPublic;
    setShowAuthorPublic(nextVal);
    setDrafts((prev) =>
      prev.map((d) => ({
        ...d,
        content: buildDocumentFromImportedBody(d.rawContent, {
          formatMode,
          sourceFormat: d.sourceFormat,
          tags: d.tags,
          labels: d.labels,
          showAuthorPublic: nextVal,
        }),
      })),
    );
  };

  const updateDraft = (tempId: string, patch: Partial<ImportedPostDraft>) => {
    setDrafts((prev) =>
      prev.map((d) => (d.tempId === tempId ? { ...d, ...patch } : d)),
    );
  };

  const removeDraft = (tempId: string) => {
    setDrafts((prev) => prev.filter((d) => d.tempId !== tempId));
    if (previewDraftId === tempId) setPreviewDraftId(null);
  };

  const clearAll = () => {
    setSources([]);
    setDrafts([]);
    setPastedText('');
    setPreviewDraftId(null);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const selectedDrafts = drafts.filter((d) => d.selected);
  const previewDraft = previewDraftId
    ? drafts.find((d) => d.tempId === previewDraftId) || null
    : null;

  const handleImportSubmit = async () => {
    if (selectedDrafts.length === 0) {
      setError('Select at least one post to import.');
      return;
    }
    setImporting(true);
    setError(null);

    try {
      const payload = {
        posts: selectedDrafts.map((d) => {
          const cleanTitle = d.title.trim().slice(0, 180) || 'Imported Post';
          const cleanSlug = slugifyPostTitle(d.slug || cleanTitle);
          const cleanExcerpt =
            d.excerpt.trim().length >= 10
              ? d.excerpt.trim().slice(0, 400)
              : `${cleanTitle} — imported article summary.`.slice(0, 400);
            const resolvedAuthorName = d.authorName.trim().slice(0, 80) || authorName || 'Thard Studio';
            const matchedAuthor = authors.find(
              (a) => a.name.trim().toLowerCase() === resolvedAuthorName.toLowerCase(),
            );
            const normalizedContent = buildDocumentFromImportedBody(d.rawContent, {
              formatMode,
              sourceFormat: d.sourceFormat,
              tags: d.tags,
              labels: d.labels,
              showAuthorPublic,
            });
            return {
              pageId: pageId ?? null,
              linkedAppId: linkedAppId ?? null,
              title: cleanTitle,
              slug: cleanSlug,
              category: d.category.trim().slice(0, 60) || defaultCategory || 'Updates',
              excerpt: cleanExcerpt,
              content: normalizedContent,
              coverImage: d.coverImage || DEFAULT_COVER,
              authorName: resolvedAuthorName,
              authorAvatar: matchedAuthor?.avatarUrl?.trim() || null,
              seoTitle: (d.seoTitle || cleanTitle).trim().slice(0, 120),
              seoDescription: (d.seoDescription || cleanExcerpt).trim().slice(0, 260),
              status: d.status,
              publishedAt: d.publishedAt || new Date().toISOString(),
            };
        }),
      };

      const res = await authFetch('/api/admin/blog/import', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Import failed');
      }
      const created: BlogPost[] = Array.isArray(json.created) ? json.created : [];
      emitCategoriesUpdated();
      clearAll();
      onImported(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import posts');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="blog-import-modal-title"
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[92dvh] flex flex-col rounded-2xl bg-white border border-neutral-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-neutral-200 flex items-center justify-between gap-3 shrink-0 bg-neutral-50/70">
          <div className="min-w-0">
            <h2
              id="blog-import-modal-title"
              className="font-display text-base sm:text-lg font-bold text-neutral-950 truncate"
            >
              Import Posts (TXT, CSV, Markdown, HTML, JSON, XML)
            </h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              Upload one or more files or paste text — every imported post formats automatically for your post page.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close import dialog"
            className="p-2 rounded-xl text-neutral-500 hover:text-neutral-950 hover:bg-neutral-100 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* Source Mode Switch + Sample Downloads */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-xl bg-neutral-100 p-1 border border-neutral-200/80">
              <button
                type="button"
                onClick={() => setInputMode('file')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  inputMode === 'file'
                    ? 'bg-white text-neutral-950 shadow-xs'
                    : 'text-neutral-600 hover:text-neutral-950'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Files</span>
              </button>
              <button
                type="button"
                onClick={() => setInputMode('paste')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  inputMode === 'paste'
                    ? 'bg-white text-neutral-950 shadow-xs'
                    : 'text-neutral-600 hover:text-neutral-950'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Paste Content</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => downloadSample('sample-posts.csv', SAMPLE_IMPORT_CSV, 'text/csv')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white text-[11px] font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
              >
                <Download className="w-3 h-3 text-[#7c3aed]" />
                <span>Sample CSV</span>
              </button>
              <button
                type="button"
                onClick={() => downloadSample('sample-post.txt', SAMPLE_IMPORT_TXT, 'text/plain')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white text-[11px] font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
              >
                <Download className="w-3 h-3 text-[#7c3aed]" />
                <span>Sample TXT</span>
              </button>
            </div>
          </div>

          {/* File Dropzone or Paste Area */}
          {inputMode === 'file' ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                handleFilesSelected(e.dataTransfer.files);
              }}
              className={`rounded-2xl border-2 border-dashed p-5 sm:p-7 text-center transition-colors ${
                dragActive
                  ? 'border-[#7c3aed] bg-[#f5f3ff]'
                  : 'border-neutral-300 bg-neutral-50/60 hover:border-neutral-400'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".txt,.csv,.tsv,.md,.markdown,.html,.htm,.json,.xml,.rss,.atom"
                onChange={(e) => handleFilesSelected(e.target.files)}
                className="hidden"
              />
              <FileSpreadsheet className="w-8 h-8 text-[#7c3aed] mx-auto mb-2.5" />
              <p className="font-display text-sm font-bold text-neutral-950">
                Drop `.txt`, `.csv`, `.md`, `.html`, `.json`, or `.xml` files here
              </p>
              <p className="text-xs text-neutral-500 mt-1 max-w-lg mx-auto">
                Supports single articles, multi-row CSV spreadsheets, structured TXT files (or multi-post TXT separated by <code className="px-1 bg-neutral-200/70 rounded">===</code>), Markdown with frontmatter, HTML, JSON, and RSS/Blogger XML.
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Choose Files</span>
                </button>
                {drafts.length > 0 && (
                  <button
                    type="button"
                    onClick={clearAll}
                    className="px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                  >
                    Clear All
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-neutral-200 bg-neutral-50/50 p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Virtual Filename / Format Hint
                  </label>
                  <input
                    type="text"
                    value={pastedName}
                    onChange={(e) => setPastedName(e.target.value)}
                    placeholder="post.txt, posts.csv, article.md, page.html..."
                    className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-mono"
                  />
                </div>
                <div className="flex items-end gap-2">
                  <button
                    type="button"
                    onClick={handleParsePasted}
                    className="w-full px-4 py-2 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 cursor-pointer"
                  >
                    Parse Content
                  </button>
                </div>
              </div>
              <textarea
                rows={7}
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
                placeholder="Paste your .txt, .csv, Markdown, HTML, JSON, or XML post content here..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 bg-white text-xs font-mono leading-relaxed"
              />
            </div>
          )}

          {/* Default Destination & Format Settings */}
          <div className="rounded-2xl border border-neutral-200 bg-white p-4 space-y-3">
            <div className="text-xs font-bold text-neutral-900 uppercase tracking-wider">
              Import Destination &amp; Format Rules
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                  Publish Under
                </label>
                <select
                  value={pageId ?? ''}
                  onChange={(e) => setPageId(e.target.value ? Number(e.target.value) : null)}
                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-xs"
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
                <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                  Content Format Mode
                </label>
                <select
                  value={formatMode}
                  onChange={(e) => handleFormatChange(e.target.value as ImportFormatMode)}
                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-xs"
                >
                  <option value="auto">Auto-detect (TXT / MD / HTML / JSON)</option>
                  <option value="plain_text">Preserve Exact Line Breaks (TXT)</option>
                  <option value="blocks">Structured Text &amp; Markdown Blocks</option>
                  <option value="html">HTML Block (Safe Rich HTML)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                  Default Status
                </label>
                <select
                  value={defaultStatus}
                  onChange={(e) =>
                    setDefaultStatus(e.target.value as 'published' | 'draft' | 'scheduled')
                  }
                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-xs"
                >
                  <option value="published">Published (Live on post page)</option>
                  <option value="draft">Draft</option>
                  <option value="scheduled">Scheduled</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                  Default Category
                </label>
                <CategorySelect
                  value={defaultCategory}
                  onChange={setDefaultCategory}
                  compact
                  ariaLabel="Default import category"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="text-[11px] font-semibold text-neutral-600">
                    Default Author
                  </label>
                  <button
                    type="button"
                    onClick={handleToggleShowAuthor}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold cursor-pointer ${
                      showAuthorPublic
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-neutral-100 border-neutral-200 text-neutral-600'
                    }`}
                  >
                    {showAuthorPublic ? (
                      <>
                        <Eye className="w-3 h-3" />
                        <span>Show Author</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3 h-3" />
                        <span>Hide Author (default)</span>
                      </>
                    )}
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  {authors.length > 0 && (
                    <select
                      aria-label="Pick default author from Users & Roles"
                      value={
                        authors.find(
                          (a) => a.name.trim().toLowerCase() === authorName.trim().toLowerCase(),
                        )?.name ?? '__custom__'
                      }
                      onChange={(e) => {
                        if (e.target.value !== '__custom__') {
                          setAuthorName(e.target.value);
                        }
                      }}
                      className="px-2.5 py-2 rounded-xl border border-neutral-200 bg-white text-xs max-w-[130px] shrink-0"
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
                    value={authorName}
                    onChange={(e) => setAuthorName(e.target.value)}
                    className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-neutral-200 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                  Link App (optional)
                </label>
                <select
                  value={linkedAppId ?? ''}
                  onChange={(e) =>
                    setLinkedAppId(e.target.value ? Number(e.target.value) : null)
                  }
                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-xs"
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
          </div>

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Parsed Posts Queue */}
          {drafts.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-neutral-900">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>
                    Ready to Import ({selectedDrafts.length} of {drafts.length} selected)
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setDrafts((prev) => prev.map((d) => ({ ...d, selected: true })))
                    }
                    className="text-[11px] font-semibold text-[#7c3aed] hover:underline cursor-pointer"
                  >
                    Select all
                  </button>
                  <span aria-hidden="true" className="text-neutral-300">
                    ·
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setDrafts((prev) => prev.map((d) => ({ ...d, selected: false })))
                    }
                    className="text-[11px] font-semibold text-neutral-500 hover:underline cursor-pointer"
                  >
                    Select none
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-neutral-200 divide-y divide-neutral-100 bg-white">
                {drafts.map((d) => {
                  const isPreviewing = previewDraftId === d.tempId;
                  return (
                    <div key={d.tempId} className="p-3.5 sm:p-4 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                        <div className="flex items-start gap-2.5 flex-1 min-w-0">
                          <button
                            type="button"
                            onClick={() => updateDraft(d.tempId, { selected: !d.selected })}
                            aria-label={`Toggle ${d.title}`}
                            className={`mt-1 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 cursor-pointer ${
                              d.selected
                                ? 'bg-[#7c3aed] border-[#7c3aed] text-white'
                                : 'bg-white border-neutral-300 text-transparent'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>

                          <div className="min-w-0 flex-1 space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="px-1.5 py-0.5 rounded bg-violet-50 border border-violet-200/70 font-mono text-[10px] font-bold uppercase text-[#7c3aed]">
                                {d.sourceFormat}
                              </span>
                              <span className="text-[11px] text-neutral-400 font-mono truncate max-w-[200px]">
                                {d.sourceFileName}
                              </span>
                              {d.tags.length > 0 && (
                                <span className="text-[11px] text-neutral-500">
                                  · {d.tags.length} SEO {d.tags.length === 1 ? 'tag' : 'tags'}
                                </span>
                              )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                              <input
                                type="text"
                                value={d.title}
                                onChange={(e) => updateDraft(d.tempId, { title: e.target.value })}
                                aria-label="Post title"
                                className="sm:col-span-6 px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs font-semibold text-neutral-950"
                              />
                              <input
                                type="text"
                                value={d.category}
                                onChange={(e) =>
                                  updateDraft(d.tempId, { category: e.target.value })
                                }
                                aria-label="Post category"
                                className="sm:col-span-3 px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs"
                              />
                              <select
                                value={d.status}
                                onChange={(e) =>
                                  updateDraft(d.tempId, {
                                    status: e.target.value as 'draft' | 'published' | 'scheduled',
                                  })
                                }
                                aria-label="Post status"
                                className="sm:col-span-3 px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs bg-white"
                              >
                                <option value="published">Published</option>
                                <option value="draft">Draft</option>
                                <option value="scheduled">Scheduled</option>
                              </select>
                            </div>

                            <p className="text-xs text-neutral-500 line-clamp-2">{d.excerpt}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewDraftId(isPreviewing ? null : d.tempId)
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                              isPreviewing
                                ? 'border-[#7c3aed] bg-[#f5f3ff] text-[#7c3aed]'
                                : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
                            }`}
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>{isPreviewing ? 'Hide Preview' : 'Preview'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenInDesigner(d, pageId, linkedAppId)}
                            title="Open this imported post in the full Block Designer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white text-[11px] font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => removeDraft(d.tempId)}
                            aria-label={`Remove ${d.title}`}
                            className="p-1.5 rounded-lg text-neutral-400 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {isPreviewing && previewDraft && (
                        <div className="rounded-xl border border-neutral-200 bg-[#fff9f6]/60 p-4 sm:p-5 space-y-3">
                          <div className="text-[11px] font-mono text-neutral-500 border-b border-neutral-200/80 pb-2">
                            Post Page Render Preview · /blog/{slugifyPostTitle(previewDraft.slug || previewDraft.title)}
                          </div>
                          <h3 className="font-display text-xl font-bold text-neutral-950">
                            {previewDraft.title}
                          </h3>
                          <RichContent content={previewDraft.content} />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-4 sm:px-6 py-3.5 border-t border-neutral-200 bg-neutral-50/70 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-neutral-500">
            {drafts.length === 0
              ? 'Upload a file or paste content to preview imported posts.'
              : `${selectedDrafts.length} post${selectedDrafts.length === 1 ? '' : 's'} ready to publish`}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={importing || selectedDrafts.length === 0}
              onClick={handleImportSubmit}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
            >
              {importing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              <span>
                Import {selectedDrafts.length || ''} {selectedDrafts.length === 1 ? 'Post' : 'Posts'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
