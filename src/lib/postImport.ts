import {
  convertContentToDocument,
  createBlockId,
  DEFAULT_BLOCK_STYLE,
  DEFAULT_PAGE_STYLE,
  DEFAULT_POST_META,
  extractPlainSummary,
  normalizePostMeta,
  parsePostDocument,
  type PostBlock,
  type PostDocumentV2,
  serializePostDocument,
} from './postBlocks.ts';
import { stripHtmlTags } from './safeHtml.ts';

export type ImportFormatMode = 'auto' | 'blocks' | 'plain_text' | 'html';
export type DetectedImportSource = 'txt' | 'csv' | 'md' | 'html' | 'json' | 'xml';

export interface ImportedPostDraft {
  tempId: string;
  selected: boolean;
  sourceFormat: DetectedImportSource;
  sourceFileName: string;
  title: string;
  slug: string;
  category: string;
  excerpt: string;
  content: string;
  rawContent: string;
  coverImage: string;
  authorName: string;
  seoTitle: string;
  seoDescription: string;
  status: 'draft' | 'published' | 'scheduled';
  publishedAt: string;
  tags: string[];
  labels: string[];
}

export interface ImportDefaults {
  category: string;
  authorName: string;
  coverImage: string;
  status: 'draft' | 'published' | 'scheduled';
  formatMode: ImportFormatMode;
}

const DEFAULT_COVER = '/src/assets/images/blog_habit_design_1797594592921.jpg';

export function slugifyPostTitle(raw: string): string {
  const clean = (raw || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 160);
  return clean.length >= 2 ? clean : `post-${Date.now().toString(36)}`;
}

function splitTagsList(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return Array.from(
      new Set(raw.map((v) => String(v ?? '').trim()).filter(Boolean)),
    ).slice(0, 20);
  }
  if (typeof raw !== 'string') return [];
  return Array.from(
    new Set(
      raw
        .split(/[,;|]/)
        .map((s) => s.trim().replace(/^#/, ''))
        .filter(Boolean),
    ),
  ).slice(0, 20);
}

function normalizeStatus(raw: unknown, fallback: 'draft' | 'published' | 'scheduled'): 'draft' | 'published' | 'scheduled' {
  const val = String(raw ?? '').trim().toLowerCase();
  if (val === 'draft' || val === 'unpublished' || val === 'private') return 'draft';
  if (val === 'scheduled' || val === 'future') return 'scheduled';
  if (val === 'published' || val === 'publish' || val === 'live' || val === 'public') {
    return 'published';
  }
  return fallback;
}

function normalizeIsoDate(raw: unknown): string {
  const val = String(raw ?? '').trim();
  if (!val) return new Date().toISOString();
  const parsed = new Date(val);
  return Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
}

function isSafeImageUrl(raw: unknown): string {
  const val = String(raw ?? '').trim();
  if (!val) return '';
  if (val.startsWith('/') && !val.startsWith('//')) return val;
  try {
    const parsed = new URL(val);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return val;
  } catch {
    return '';
  }
  return '';
}

function looksLikeHtmlBody(raw: string): boolean {
  const trimmed = (raw || '').trim();
  if (!trimmed) return false;
  if (/^<!doctype\s+html/i.test(trimmed) || /^<[a-zA-Z][\w:-]*(\s|>|\/)/.test(trimmed)) {
    return true;
  }
  return /<\/(?:div|p|h[1-6]|ul|ol|li|table|section|article|blockquote|pre|strong|em|a|br)\s*>/i.test(
    trimmed,
  );
}

function escapeHtmlText(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function plainTextToHtmlPreservingLines(raw: string): string {
  const paragraphs = (raw || '')
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (paragraphs.length === 0) {
    return '<p></p>';
  }
  return paragraphs
    .map((p) => `<p>${escapeHtmlText(p).replace(/\n/g, '<br />')}</p>`)
    .join('\n');
}

export function buildDocumentFromImportedBody(
  rawBody: string,
  options: {
    formatMode: ImportFormatMode;
    sourceFormat: DetectedImportSource;
    tags?: string[];
    labels?: string[];
    coverAlt?: string;
    canonicalUrl?: string;
    noIndex?: boolean;
    showAuthorPublic?: boolean;
  },
): string {
  const trimmed = (rawBody || '').trim();
  const existingDoc = parsePostDocument(trimmed);
  const seoTags = normalizePostMeta({ seoTags: options.tags || [] }).seoTags;
  const labels = normalizePostMeta({ labels: options.labels || [] }).labels;

  if (existingDoc) {
    const mergedMeta = normalizePostMeta({
      ...existingDoc.meta,
      seoTags: Array.from(new Set([...(existingDoc.meta?.seoTags || []), ...seoTags])),
      labels: Array.from(new Set([...(existingDoc.meta?.labels || []), ...labels])),
      coverAlt: options.coverAlt || existingDoc.meta?.coverAlt || '',
      canonicalUrl: options.canonicalUrl || existingDoc.meta?.canonicalUrl || '',
      noIndex: options.noIndex ?? existingDoc.meta?.noIndex ?? false,
      showAuthorPublic: options.showAuthorPublic ?? existingDoc.meta?.showAuthorPublic ?? false,
    });
    return serializePostDocument({ ...existingDoc, meta: mergedMeta });
  }

  const useHtmlBlock =
    options.formatMode === 'html' ||
    (options.formatMode === 'auto' &&
      (options.sourceFormat === 'html' || looksLikeHtmlBody(trimmed)));

  if (useHtmlBlock) {
    const htmlContent = looksLikeHtmlBody(trimmed)
      ? trimmed
      : plainTextToHtmlPreservingLines(trimmed);
    const doc: PostDocumentV2 = {
      version: 2,
      pageStyle: { ...DEFAULT_PAGE_STYLE },
      meta: normalizePostMeta({
        ...DEFAULT_POST_META,
        seoTags,
        labels,
        coverAlt: options.coverAlt || '',
        canonicalUrl: options.canonicalUrl || '',
        noIndex: Boolean(options.noIndex),
        showAuthorPublic: Boolean(options.showAuthorPublic),
      }),
      blocks: [
        {
          id: createBlockId(),
          type: 'html',
          html: htmlContent,
          style: { ...DEFAULT_BLOCK_STYLE },
        },
      ],
    };
    return serializePostDocument(doc);
  }

  if (options.formatMode === 'plain_text') {
    const paragraphs = trimmed
      .replace(/\r\n/g, '\n')
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
    const blocks: PostBlock[] =
      paragraphs.length > 0 && trimmed.includes('\n') && !/^#{1,3}\s/m.test(trimmed)
        ? [
            {
              id: createBlockId(),
              type: 'html',
              html: plainTextToHtmlPreservingLines(trimmed),
              style: { ...DEFAULT_BLOCK_STYLE },
            },
          ]
        : convertContentToDocument(trimmed).blocks;

    const doc: PostDocumentV2 = {
      version: 2,
      pageStyle: { ...DEFAULT_PAGE_STYLE },
      meta: normalizePostMeta({
        ...DEFAULT_POST_META,
        seoTags,
        labels,
        coverAlt: options.coverAlt || '',
        canonicalUrl: options.canonicalUrl || '',
        noIndex: Boolean(options.noIndex),
        showAuthorPublic: Boolean(options.showAuthorPublic),
      }),
      blocks,
    };
    return serializePostDocument(doc);
  }

  // Default: 'blocks' or 'auto' for txt/md/csv/json non-HTML bodies
  const normalizedBody =
    options.sourceFormat === 'txt' &&
    options.formatMode === 'auto' &&
    trimmed.includes('\n') &&
    !/^(?:#{1,3}\s|[-*]\s|\d+\.\s|>\s|!\[)/m.test(trimmed)
      ? trimmed.replace(/\r\n/g, '\n').replace(/([^\n])\n([^\n])/g, '$1\n\n$2')
      : trimmed;

  const baseDoc = convertContentToDocument(normalizedBody || 'Imported article content.');
  const doc: PostDocumentV2 = {
    ...baseDoc,
    meta: normalizePostMeta({
      ...baseDoc.meta,
      seoTags,
      labels,
      coverAlt: options.coverAlt || baseDoc.meta?.coverAlt || '',
      canonicalUrl: options.canonicalUrl || baseDoc.meta?.canonicalUrl || '',
      noIndex: options.noIndex ?? baseDoc.meta?.noIndex ?? false,
      showAuthorPublic: options.showAuthorPublic ?? baseDoc.meta?.showAuthorPublic ?? false,
    }),
  };
  return serializePostDocument(doc);
}

function buildValidExcerpt(rawExcerpt: string, bodyText: string, title: string): string {
  const cleanExcerpt = stripHtmlTags(rawExcerpt || '').trim();
  if (cleanExcerpt.length >= 10) return cleanExcerpt.slice(0, 380);

  const plainBody = stripHtmlTags(extractPlainSummary(bodyText) || bodyText)
    .replace(/[#*_`>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (plainBody.length >= 10) {
    return plainBody.length > 220 ? `${plainBody.slice(0, 217).trim()}...` : plainBody;
  }

  const fallback = `${title.trim() || 'Article'} — imported post summary.`;
  return fallback.length >= 10 ? fallback.slice(0, 380) : `${fallback} Read more.`;
}

function finalizeDraft(
  raw: {
    sourceFormat: DetectedImportSource;
    sourceFileName: string;
    title?: string;
    slug?: string;
    category?: string;
    excerpt?: string;
    rawContent?: string;
    coverImage?: string;
    coverAlt?: string;
    authorName?: string;
    seoTitle?: string;
    seoDescription?: string;
    status?: unknown;
    publishedAt?: unknown;
    tags?: string[];
    labels?: string[];
    canonicalUrl?: string;
    noIndex?: boolean;
  },
  defaults: ImportDefaults,
  idx: number,
): ImportedPostDraft {
  const fallbackBaseTitle =
    raw.sourceFileName.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim() ||
    `Imported Post ${idx + 1}`;
  const title = (raw.title || fallbackBaseTitle).trim().slice(0, 180) || `Imported Post ${idx + 1}`;
  const slug = slugifyPostTitle(raw.slug || title);
  const category = (raw.category || defaults.category || 'Updates').trim().slice(0, 60) || 'Updates';
  const rawBody = (raw.rawContent || title).trim();
  const tags = raw.tags || [];
  const labels = raw.labels || [];
  const content = buildDocumentFromImportedBody(rawBody, {
    formatMode: defaults.formatMode,
    sourceFormat: raw.sourceFormat,
    tags,
    labels,
    coverAlt: raw.coverAlt,
    canonicalUrl: raw.canonicalUrl,
    noIndex: raw.noIndex,
  });
  const excerpt = buildValidExcerpt(raw.excerpt || '', rawBody, title);
  const coverImage =
    isSafeImageUrl(raw.coverImage) || defaults.coverImage || DEFAULT_COVER;
  const authorName = (raw.authorName || defaults.authorName || 'Thard Studio').trim().slice(0, 80) || 'Thard Studio';
  const seoTitle = (raw.seoTitle || title).trim().slice(0, 120) || title.slice(0, 120);
  const seoDescription =
    (raw.seoDescription || excerpt).trim().slice(0, 260) || excerpt.slice(0, 260);
  const status = normalizeStatus(raw.status, defaults.status);
  const publishedAt = normalizeIsoDate(raw.publishedAt);

  return {
    tempId: `imp_${Date.now().toString(36)}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
    selected: true,
    sourceFormat: raw.sourceFormat,
    sourceFileName: raw.sourceFileName,
    title,
    slug,
    category,
    excerpt,
    content,
    rawContent: rawBody,
    coverImage,
    authorName,
    seoTitle,
    seoDescription,
    status,
    publishedAt,
    tags,
    labels,
  };
}

// ---------- CSV / TSV PARSER (RFC-4180) ----------
function detectCsvDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/)[0] || '';
  const commas = (firstLine.match(/,/g) || []).length;
  const tabs = (firstLine.match(/\t/g) || []).length;
  const semis = (firstLine.match(/;/g) || []).length;
  if (tabs > commas && tabs >= semis) return '\t';
  if (semis > commas && semis > tabs) return ';';
  return ',';
}

export function parseCsvMatrix(rawText: string, explicitDelimiter?: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, '');
  const delimiter = explicitDelimiter || detectCsvDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  return rows.filter((r) => r.some((c) => c.trim().length > 0));
}

function normalizeColKey(name: string): string {
  return name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '');
}

function pickField(record: Record<string, string>, aliases: string[]): string {
  for (const key of aliases) {
    const val = record[key];
    if (typeof val === 'string' && val.trim()) return val.trim();
  }
  return '';
}

function parseCsvPosts(
  text: string,
  fileName: string,
  defaults: ImportDefaults,
): ImportedPostDraft[] {
  const delimiter = fileName.toLowerCase().endsWith('.tsv') ? '\t' : undefined;
  const matrix = parseCsvMatrix(text, delimiter);
  if (matrix.length < 2) {
    throw new Error('CSV must contain a header row and at least one post row.');
  }

  const headers = matrix[0].map(normalizeColKey);
  const drafts: ImportedPostDraft[] = [];

  for (let r = 1; r < matrix.length; r++) {
    const values = matrix[r];
    const rec: Record<string, string> = {};
    headers.forEach((h, i) => {
      if (h) rec[h] = values[i] ?? '';
    });

    const title = pickField(rec, ['title', 'posttitle', 'headline', 'name', 'subject']);
    const rawContent = pickField(rec, [
      'content',
      'body',
      'article',
      'post',
      'markdown',
      'html',
      'text',
      'postcontent',
    ]);
    const excerpt = pickField(rec, ['excerpt', 'summary', 'description', 'intro']);

    if (!title && !rawContent && !excerpt) continue;

    const tags = splitTagsList(pickField(rec, ['tags', 'seotags', 'keywords', 'tag']));
    const labels = splitTagsList(pickField(rec, ['labels', 'label', 'badges']));
    const rowFormat = pickField(rec, ['format', 'type']).toLowerCase();
    const rowDefaults: ImportDefaults =
      rowFormat === 'html'
        ? { ...defaults, formatMode: 'html' }
        : rowFormat === 'txt' || rowFormat === 'text' || rowFormat === 'plain'
          ? { ...defaults, formatMode: 'plain_text' }
          : defaults;

    drafts.push(
      finalizeDraft(
        {
          sourceFormat: 'csv',
          sourceFileName: fileName,
          title: title || excerpt.slice(0, 80) || `Row ${r}`,
          slug: pickField(rec, ['slug', 'urlslug', 'permalink']),
          category: pickField(rec, ['category', 'section', 'topic']),
          excerpt,
          rawContent: rawContent || excerpt || title,
          coverImage: pickField(rec, [
            'coverimage',
            'cover',
            'image',
            'thumbnail',
            'featuredimage',
            'imageurl',
          ]),
          coverAlt: pickField(rec, ['coveralt', 'imagealt', 'alt']),
          authorName: pickField(rec, ['authorname', 'author', 'writer', 'by']),
          seoTitle: pickField(rec, ['seotitle', 'metatitle']),
          seoDescription: pickField(rec, ['seodescription', 'metadescription']),
          status: pickField(rec, ['status', 'state', 'published']),
          publishedAt: pickField(rec, ['publishedat', 'date', 'publishdate', 'createdat']),
          tags,
          labels,
          canonicalUrl: pickField(rec, ['canonicalurl', 'canonical']),
        },
        rowDefaults,
        r - 1,
      ),
    );
  }

  if (drafts.length === 0) {
    throw new Error('No valid post rows found in CSV.');
  }
  return drafts;
}

// ---------- YAML FRONTMATTER + MARKDOWN / TXT PARSER ----------
function parseFrontmatter(raw: string): {
  attrs: Record<string, string | string[]>;
  body: string;
} {
  const normalized = raw.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  if (!normalized.startsWith('---\n')) {
    return { attrs: {}, body: normalized };
  }
  const endIdx = normalized.indexOf('\n---\n', 4);
  if (endIdx === -1) {
    return { attrs: {}, body: normalized };
  }
  const yamlBlock = normalized.slice(4, endIdx);
  const body = normalized.slice(endIdx + 5);
  const attrs: Record<string, string | string[]> = {};
  let activeArrayKey = '';

  for (const line of yamlBlock.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    if (trimmed.startsWith('- ') && activeArrayKey) {
      const prev = Array.isArray(attrs[activeArrayKey]) ? (attrs[activeArrayKey] as string[]) : [];
      prev.push(trimmed.slice(2).trim().replace(/^["']|["']$/g, ''));
      attrs[activeArrayKey] = prev;
      continue;
    }
    const colon = line.indexOf(':');
    if (colon <= 0) continue;
    const key = line.slice(0, colon).trim().toLowerCase().replace(/[^a-z0-9]+/g, '');
    let val = line.slice(colon + 1).trim();
    if (!val) {
      activeArrayKey = key;
      attrs[key] = [];
      continue;
    }
    activeArrayKey = '';
    if (val.startsWith('[') && val.endsWith(']')) {
      attrs[key] = val
        .slice(1, -1)
        .split(',')
        .map((v) => v.trim().replace(/^["']|["']$/g, ''))
        .filter(Boolean);
    } else {
      val = val.replace(/^["']|["']$/g, '');
      attrs[key] = val;
    }
  }

  return { attrs, body };
}

function parseSingleTxtOrMd(
  rawSection: string,
  fileName: string,
  sourceFormat: 'txt' | 'md',
  defaults: ImportDefaults,
  idx: number,
): ImportedPostDraft | null {
  const { attrs, body } = parseFrontmatter(rawSection);
  const trimmedBody = body.trim();
  if (!trimmedBody && Object.keys(attrs).length === 0) return null;

  const kvAttrs: Record<string, string> = {};
  let workingBody = trimmedBody;

  // Support structured TXT header blocks:
  // Title: ...
  // Category: ...
  // Tags: ...
  // ---
  // Body content...
  if (Object.keys(attrs).length === 0) {
    const lines = workingBody.split('\n');
    let consumed = 0;
    let foundHeaderLine = false;
    const headerKeys = new Set([
      'title',
      'slug',
      'category',
      'excerpt',
      'summary',
      'description',
      'tags',
      'seotags',
      'keywords',
      'labels',
      'cover',
      'coverimage',
      'image',
      'author',
      'authorname',
      'status',
      'date',
      'publishedat',
      'seotitle',
      'seodescription',
    ]);

    for (let i = 0; i < Math.min(lines.length, 20); i++) {
      const ln = lines[i].trim();
      if (ln === '---' || ln === '') {
        if (foundHeaderLine) {
          consumed = i + 1;
          break;
        }
        if (ln === '') continue;
        break;
      }
      const match = /^([A-Za-z][A-Za-z0-9 _-]{1,24}):\s*(.+)$/.exec(ln);
      if (!match) break;
      const key = match[1].toLowerCase().replace(/[^a-z0-9]+/g, '');
      if (!headerKeys.has(key)) break;
      kvAttrs[key] = match[2].trim();
      foundHeaderLine = true;
      consumed = i + 1;
    }

    if (foundHeaderLine && consumed > 0) {
      workingBody = lines.slice(consumed).join('\n').trim();
    }
  }

  const getAttr = (keys: string[]): string => {
    for (const k of keys) {
      const v = attrs[k];
      if (typeof v === 'string' && v.trim()) return v.trim();
      if (Array.isArray(v) && v.length > 0) return v.join(', ');
      if (kvAttrs[k]?.trim()) return kvAttrs[k].trim();
    }
    return '';
  };

  let extractedTitle = getAttr(['title', 'headline']);
  let contentBody = workingBody;

  if (!extractedTitle && contentBody) {
    const firstLines = contentBody.split('\n');
    const firstNonEmptyIdx = firstLines.findIndex((l) => l.trim().length > 0);
    if (firstNonEmptyIdx !== -1) {
      const firstLine = firstLines[firstNonEmptyIdx].trim();
      if (firstLine.startsWith('# ')) {
        extractedTitle = firstLine.slice(2).trim();
        contentBody = [
          ...firstLines.slice(0, firstNonEmptyIdx),
          ...firstLines.slice(firstNonEmptyIdx + 1),
        ]
          .join('\n')
          .trim();
      } else if (
        sourceFormat === 'txt' &&
        firstLine.length <= 120 &&
        firstLines.length > 1 &&
        !looksLikeHtmlBody(firstLine)
      ) {
        extractedTitle = firstLine;
        contentBody = firstLines.slice(firstNonEmptyIdx + 1).join('\n').trim();
      }
    }
  }

  const rawTagVal = attrs['tags'] || attrs['seotags'] || attrs['keywords'] || kvAttrs['tags'] || kvAttrs['seotags'] || kvAttrs['keywords'];
  const rawLabelVal = attrs['labels'] || kvAttrs['labels'];

  return finalizeDraft(
    {
      sourceFormat,
      sourceFileName: fileName,
      title: extractedTitle,
      slug: getAttr(['slug', 'permalink']),
      category: getAttr(['category', 'section']),
      excerpt: getAttr(['excerpt', 'summary', 'description']),
      rawContent: contentBody || extractedTitle || workingBody,
      coverImage: getAttr(['coverimage', 'cover', 'image', 'thumbnail']),
      coverAlt: getAttr(['coveralt', 'imagealt', 'alt']),
      authorName: getAttr(['authorname', 'author']),
      seoTitle: getAttr(['seotitle']),
      seoDescription: getAttr(['seodescription', 'metadescription']),
      status: getAttr(['status']),
      publishedAt: getAttr(['publishedat', 'date']),
      tags: splitTagsList(rawTagVal),
      labels: splitTagsList(rawLabelVal),
      canonicalUrl: getAttr(['canonicalurl', 'canonical']),
    },
    defaults,
    idx,
  );
}

function parseTxtOrMdPosts(
  rawText: string,
  fileName: string,
  sourceFormat: 'txt' | 'md',
  defaults: ImportDefaults,
): ImportedPostDraft[] {
  const clean = rawText.replace(/^\uFEFF/, '');
  // Allow multi-post TXT/MD separated by explicit post delimiter lines:
  // === or ---POST---
  const chunks = clean
    .split(/\r?\n\s*(?:={3,}|-{3}POST-{3})\s*\r?\n/)
    .map((c) => c.trim())
    .filter(Boolean);

  const drafts: ImportedPostDraft[] = [];
  chunks.forEach((chunk, idx) => {
    const parsed = parseSingleTxtOrMd(chunk, fileName, sourceFormat, defaults, idx);
    if (parsed) drafts.push(parsed);
  });

  if (drafts.length === 0) {
    throw new Error('Could not find any post text in the uploaded file.');
  }
  return drafts;
}

function stripDangerousHtmlContainers(html: string): string {
  return html
    .replace(/<(script|style|iframe|object|embed|noscript|svg|math|form|base)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(iframe|object|embed|base|meta|link)\b[^>]*\/?>/gi, '');
}

// ---------- HTML PARSER ----------
function parseHtmlPosts(
  rawHtml: string,
  fileName: string,
  defaults: ImportDefaults,
): ImportedPostDraft[] {
  if (typeof DOMParser === 'undefined') {
    const h1Match = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(rawHtml);
    const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(rawHtml);
    const descMatch = /<meta[^>]*name=["']description["'][^>]*content=["']([^"']*)["']/i.exec(rawHtml);
    const bodyMatch = /<body[^>]*>([\s\S]*?)<\/body>/i.exec(rawHtml);
    const extractedTitle = stripHtmlTags(h1Match?.[1] || titleMatch?.[1] || '');
    const bodyHtml = stripDangerousHtmlContainers(
      (bodyMatch?.[1] || rawHtml).replace(/<h1[^>]*>[\s\S]*?<\/h1>/i, ''),
    ).trim();
    return [
      finalizeDraft(
        {
          sourceFormat: 'html',
          sourceFileName: fileName,
          title: extractedTitle,
          excerpt: descMatch?.[1] || '',
          rawContent: bodyHtml || stripDangerousHtmlContainers(rawHtml),
        },
        defaults,
        0,
      ),
    ];
  }

  const doc = new DOMParser().parseFromString(rawHtml, 'text/html');
  const h1Text = doc.querySelector('h1')?.textContent?.trim() || '';
  const titleTag = doc.querySelector('title')?.textContent?.trim() || '';
  const metaDesc =
    doc.querySelector('meta[name="description"]')?.getAttribute('content')?.trim() || '';
  const metaKeywords =
    doc.querySelector('meta[name="keywords"]')?.getAttribute('content')?.trim() || '';
  const metaAuthor =
    doc.querySelector('meta[name="author"]')?.getAttribute('content')?.trim() || '';
  const rawImgSrc = doc.querySelector('body img')?.getAttribute('src')?.trim() || '';
  const firstImgSrc =
    /^(\/(?![/\\])|https?:\/\/)/i.test(rawImgSrc) ||
    /^data:image\/(png|jpeg|jpg|gif|webp);base64,/i.test(rawImgSrc)
      ? rawImgSrc
      : '';

  // Remove dangerous/non-content tags, inline event handlers, unsafe URLs, and duplicate leading H1 from body
  const bodyClone = doc.body.cloneNode(true) as HTMLElement;
  bodyClone
    .querySelectorAll('script, style, iframe, object, embed, noscript, svg, math, form, base, meta, link')
    .forEach((node) => node.remove());
  bodyClone.querySelectorAll('*').forEach((node) => {
    for (const attr of Array.from(node.attributes)) {
      const name = attr.name.toLowerCase();
      const val = attr.value.trim();
      if (name.startsWith('on') || name === 'srcdoc') {
        node.removeAttribute(attr.name);
        continue;
      }
      if (
        (name === 'href' || name === 'src' || name === 'action' || name === 'formaction' || name === 'xlink:href') &&
        val &&
        !/^(\/(?![/\\])|#|mailto:|https?:\/\/|data:image\/(png|jpeg|jpg|gif|webp);base64,)/i.test(val)
      ) {
        node.removeAttribute(attr.name);
      }
    }
  });
  const firstH1 = bodyClone.querySelector('h1');
  if (firstH1 && h1Text && firstH1.textContent?.trim() === h1Text) {
    firstH1.remove();
  }
  const bodyHtml = bodyClone.innerHTML.trim() || stripDangerousHtmlContainers(rawHtml).trim();

  return [
    finalizeDraft(
      {
        sourceFormat: 'html',
        sourceFileName: fileName,
        title: h1Text || titleTag,
        excerpt: metaDesc,
        rawContent: bodyHtml,
        coverImage: firstImgSrc,
        authorName: metaAuthor,
        tags: splitTagsList(metaKeywords),
      },
      defaults,
      0,
    ),
  ];
}

// ---------- JSON PARSER ----------
function parseJsonPosts(
  rawJson: string,
  fileName: string,
  defaults: ImportDefaults,
): ImportedPostDraft[] {
  const parsed = JSON.parse(rawJson.replace(/^\uFEFF/, ''));

  // Raw PostDocumentV2 JSON
  if (
    parsed &&
    typeof parsed === 'object' &&
    !Array.isArray(parsed) &&
    parsed.version === 2 &&
    Array.isArray(parsed.blocks)
  ) {
    return [
      finalizeDraft(
        {
          sourceFormat: 'json',
          sourceFileName: fileName,
          rawContent: rawJson,
          tags: Array.isArray(parsed.meta?.seoTags) ? parsed.meta.seoTags : [],
          labels: Array.isArray(parsed.meta?.labels) ? parsed.meta.labels : [],
        },
        defaults,
        0,
      ),
    ];
  }

  const items: Record<string, unknown>[] = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray(parsed.blogPosts)
      ? parsed.blogPosts
      : parsed && typeof parsed === 'object' && Array.isArray(parsed.posts)
        ? parsed.posts
        : parsed && typeof parsed === 'object'
          ? [parsed]
          : [];

  if (items.length === 0) {
    throw new Error('JSON file did not contain any post objects.');
  }

  return items.map((item, idx) => {
    const rawContent =
      typeof item.content === 'string'
        ? item.content
        : typeof item.body === 'string'
          ? item.body
          : typeof item.html === 'string'
            ? item.html
            : typeof item.text === 'string'
              ? item.text
              : typeof item.content === 'object' && item.content !== null
                ? JSON.stringify(item.content)
                : '';

    return finalizeDraft(
      {
        sourceFormat: 'json',
        sourceFileName: fileName,
        title: typeof item.title === 'string' ? item.title : undefined,
        slug: typeof item.slug === 'string' ? item.slug : undefined,
        category: typeof item.category === 'string' ? item.category : undefined,
        excerpt:
          typeof item.excerpt === 'string'
            ? item.excerpt
            : typeof item.description === 'string'
              ? item.description
              : undefined,
        rawContent,
        coverImage:
          typeof item.coverImage === 'string'
            ? item.coverImage
            : typeof item.cover === 'string'
              ? item.cover
              : typeof item.image === 'string'
                ? item.image
                : undefined,
        authorName:
          typeof item.authorName === 'string'
            ? item.authorName
            : typeof item.author === 'string'
              ? item.author
              : undefined,
        seoTitle: typeof item.seoTitle === 'string' ? item.seoTitle : undefined,
        seoDescription:
          typeof item.seoDescription === 'string' ? item.seoDescription : undefined,
        status: item.status,
        publishedAt: item.publishedAt || item.date,
        tags: splitTagsList(item.tags ?? item.seoTags ?? item.keywords),
        labels: splitTagsList(item.labels),
      },
      defaults,
      idx,
    );
  });
}

// ---------- XML (RSS / ATOM / BLOGGER / WORDPRESS) PARSER ----------
function parseXmlPosts(
  rawXml: string,
  fileName: string,
  defaults: ImportDefaults,
): ImportedPostDraft[] {
  if (typeof DOMParser === 'undefined') {
    throw new Error('XML import requires a browser environment.');
  }
  const doc = new DOMParser().parseFromString(rawXml.replace(/^\uFEFF/, ''), 'text/xml');
  if (doc.querySelector('parsererror')) {
    throw new Error('Invalid XML file.');
  }

  const items = Array.from(doc.querySelectorAll('item, entry'));
  const drafts: ImportedPostDraft[] = [];

  items.forEach((el, idx) => {
    // Blogger Atom exports include comments/settings as <entry>; prefer actual posts when category kind exists
    const categories = Array.from(el.querySelectorAll('category'));
    const hasNonPostKind = categories.some((c) => {
      const term = (c.getAttribute('term') || '').toLowerCase();
      return term.includes('#comment') || term.includes('#settings') || term.includes('#template');
    });
    if (hasNonPostKind) return;

    const title = el.querySelector('title')?.textContent?.trim() || '';
    const contentEl =
      el.getElementsByTagName('content:encoded')[0] ||
      el.querySelector('content') ||
      el.querySelector('description') ||
      el.querySelector('summary');
    const rawContent = contentEl?.textContent?.trim() || '';
    if (!title && !rawContent) return;

    const catTags = categories
      .map((c) => c.getAttribute('term') || c.textContent || '')
      .map((t) => t.trim())
      .filter((t) => t && !t.startsWith('http'));

    const published =
      el.querySelector('published')?.textContent?.trim() ||
      el.querySelector('pubDate')?.textContent?.trim() ||
      '';
    const author =
      el.querySelector('author > name')?.textContent?.trim() ||
      el.querySelector('author')?.textContent?.trim() ||
      '';

    drafts.push(
      finalizeDraft(
        {
          sourceFormat: 'xml',
          sourceFileName: fileName,
          title,
          category: catTags[0] || undefined,
          rawContent,
          authorName: author,
          publishedAt: published,
          tags: catTags,
        },
        { ...defaults, formatMode: defaults.formatMode === 'auto' ? 'html' : defaults.formatMode },
        idx,
      ),
    );
  });

  if (drafts.length === 0) {
    throw new Error('No <item> or <entry> posts found in XML file.');
  }
  return drafts;
}

// ---------- UNIFIED ENTRYPOINT ----------
export function detectImportFormat(fileName: string, rawText: string): DetectedImportSource {
  const lower = (fileName || '').toLowerCase();
  if (lower.endsWith('.csv') || lower.endsWith('.tsv')) return 'csv';
  if (lower.endsWith('.md') || lower.endsWith('.markdown')) return 'md';
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.xml') || lower.endsWith('.rss') || lower.endsWith('.atom')) return 'xml';
  if (lower.endsWith('.txt')) return 'txt';

  const trimmed = (rawText || '').replace(/^\uFEFF/, '').trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) return 'json';
  if (trimmed.startsWith('<?xml') || /<(rss|feed)\b/i.test(trimmed.slice(0, 300))) return 'xml';
  if (/^<!doctype\s+html/i.test(trimmed) || /<(html|body|div|article|h1|h2|p)\b/i.test(trimmed)) {
    return 'html';
  }
  const firstLine = trimmed.split(/\r?\n/)[0] || '';
  if (
    /title/i.test(firstLine) &&
    (firstLine.includes(',') || firstLine.includes('\t')) &&
    trimmed.includes('\n')
  ) {
    return 'csv';
  }
  if (/^---\s*\n/.test(trimmed) || /^#{1,3}\s+/m.test(trimmed)) return 'md';
  return 'txt';
}

export function parsePostsFromSource(
  rawText: string,
  fileName: string,
  defaults: ImportDefaults,
): ImportedPostDraft[] {
  const text = (rawText || '').trim();
  if (!text) {
    throw new Error(`"${fileName}" is empty.`);
  }
  const format = detectImportFormat(fileName, text);

  switch (format) {
    case 'csv':
      return parseCsvPosts(text, fileName, defaults);
    case 'json':
      return parseJsonPosts(text, fileName, defaults);
    case 'html':
      return parseHtmlPosts(text, fileName, defaults);
    case 'xml':
      return parseXmlPosts(text, fileName, defaults);
    case 'md':
      return parseTxtOrMdPosts(text, fileName, 'md', defaults);
    case 'txt':
    default:
      return parseTxtOrMdPosts(text, fileName, 'txt', defaults);
  }
}

export const SAMPLE_IMPORT_CSV = `title,category,excerpt,content,tags,status
"Designing Calm Notification Flows","Product Design","How thoughtful timing and quiet defaults reduce notification fatigue in mobile apps.","## Why quiet notifications convert better\n\nUsers mute noisy apps within 48 hours. Respecting focus hours builds long-term retention.\n\n- Group non-urgent updates into a single daily digest\n- Let users preview notification frequency before opting in","notifications,mobile ux,product design","published"
"Inside Our Offline-First Sync Engine","Engineering","Keeping user notes instant on flaky networks with local storage queues and conflict resolution.","<p>Instant responsiveness starts locally. By writing every change to local storage first, the UI never waits on the network.</p><ul><li>Zero-spinner saves</li><li>Automatic retry backoff</li></ul>","offline sync,engineering,performance","published"
`;

export const SAMPLE_IMPORT_TXT = `Title: Fast Android Launch Checklist
Category: Engineering
Tags: android, launch checklist, performance
Excerpt: A practical pre-release checklist covering app size, cold start time, and Play Store assets.
---
Cold start time sets the first impression. Keep initial bundle work light and defer non-critical SDKs until after the first frame renders.

Key checks before uploading your release AAB:
- Verify ProGuard / R8 rules on release builds
- Test screenshots and feature graphics on both 320px and tablet viewports
- Double-check privacy policy and account deletion links
`;
