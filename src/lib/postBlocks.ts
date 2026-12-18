import { stripHtmlTags } from './safeHtml.ts';

export type TextAlignOption = 'left' | 'center' | 'right' | 'justify';
export type ImageAlignOption = 'left' | 'center' | 'right' | 'full';
export type ImageTextLayout = 'image-left' | 'image-right' | 'image-top' | 'image-bottom';
export type VerticalAlignOption = 'start' | 'center' | 'end';

export interface BlockSpacingStyle {
  textAlign: TextAlignOption;
  marginTop: number;
  marginBottom: number;
  paddingX: number;
  paddingY: number;
  bgColor: string;
  textColor: string;
  borderRadius: number;
  border: boolean;
}

export interface TextPostBlock {
  id: string;
  type: 'text';
  heading: string;
  headingSize: 'sm' | 'md' | 'lg';
  body: string;
  fontSize: 'sm' | 'base' | 'lg';
  style: BlockSpacingStyle;
}

export interface ImagePostBlock {
  id: string;
  type: 'image';
  imageUrl: string;
  alt: string;
  caption: string;
  align: ImageAlignOption;
  widthPercent: number;
  imageRounded: number;
  shadow: 'none' | 'sm' | 'md' | 'lg';
  style: BlockSpacingStyle;
}

export interface ImageTextPostBlock {
  id: string;
  type: 'image_text';
  heading: string;
  body: string;
  fontSize?: 'sm' | 'base' | 'lg';
  imageUrl: string;
  alt: string;
  caption: string;
  layout: ImageTextLayout;
  imageRatio: 33 | 40 | 50 | 60;
  verticalAlign: VerticalAlignOption;
  gap: number;
  imageRounded: number;
  style: BlockSpacingStyle;
}

export interface QuotePostBlock {
  id: string;
  type: 'quote';
  quote: string;
  author: string;
  accent: 'orange' | 'purple' | 'dark' | 'minimal';
  style: BlockSpacingStyle;
}

export interface CtaPostBlock {
  id: string;
  type: 'cta';
  title: string;
  description: string;
  buttonLabel: string;
  buttonUrl: string;
  buttonAlign: 'left' | 'center' | 'right';
  style: BlockSpacingStyle;
}

export interface DividerPostBlock {
  id: string;
  type: 'divider';
  variant: 'line' | 'dots' | 'space';
  height: number;
  style: BlockSpacingStyle;
}

export interface HtmlPostBlock {
  id: string;
  type: 'html';
  html: string;
  style: BlockSpacingStyle;
}

export type PostBlock =
  | TextPostBlock
  | ImagePostBlock
  | ImageTextPostBlock
  | QuotePostBlock
  | CtaPostBlock
  | DividerPostBlock
  | HtmlPostBlock;

export interface PostPageStyle {
  containerWidth: 'narrow' | 'medium' | 'wide' | 'full';
  headerAlign: 'left' | 'center' | 'right';
  pageBg: 'white' | 'warm' | 'soft';
  topPadding: number;
  bottomPadding: number;
  blockGap: number;
  showCover: boolean;
  coverAspect: '16/9' | '16/10' | '21/9' | '4/3' | 'auto';
  coverRounded: 'none' | 'md' | 'xl' | '2xl';
}

export interface PostSeoMeta {
  coverAlt: string;
  labels: string[];
  seoTags: string[];
  canonicalUrl: string;
  noIndex: boolean;
  showLabelsPublic?: boolean;
  showExcerptPublic?: boolean;
}

export interface PostDocumentV2 {
  version: 2;
  pageStyle: PostPageStyle;
  meta?: PostSeoMeta;
  blocks: PostBlock[];
}

export const DEFAULT_BLOCK_STYLE: BlockSpacingStyle = {
  textAlign: 'left',
  marginTop: 0,
  marginBottom: 0,
  paddingX: 0,
  paddingY: 0,
  bgColor: 'transparent',
  textColor: '',
  borderRadius: 16,
  border: false,
};

export const DEFAULT_PAGE_STYLE: PostPageStyle = {
  containerWidth: 'medium',
  headerAlign: 'left',
  pageBg: 'white',
  topPadding: 36,
  bottomPadding: 56,
  blockGap: 20,
  showCover: true,
  coverAspect: '16/10',
  coverRounded: 'xl',
};

export const DEFAULT_POST_META: PostSeoMeta = {
  coverAlt: '',
  labels: [],
  seoTags: [],
  canonicalUrl: '',
  noIndex: false,
  showLabelsPublic: false,
  showExcerptPublic: true,
};

export function createBlockId(): string {
  return `blk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function makeDefaultBlock(type: PostBlock['type']): PostBlock {
  const id = createBlockId();
  switch (type) {
    case 'text':
      return {
        id,
        type: 'text',
        heading: 'Section heading',
        headingSize: 'md',
        body: 'Write your paragraph here. You can align text left, center, right, or justify and adjust padding & margin freely.',
        fontSize: 'base',
        style: { ...DEFAULT_BLOCK_STYLE },
      };
    case 'image':
      return {
        id,
        type: 'image',
        imageUrl: '/src/assets/images/blog_habit_design_1797594592921.jpg',
        alt: 'Post illustration',
        caption: '',
        align: 'center',
        widthPercent: 100,
        imageRounded: 16,
        shadow: 'sm',
        style: { ...DEFAULT_BLOCK_STYLE },
      };
    case 'image_text':
      return {
        id,
        type: 'image_text',
        heading: 'Image paired with text',
        body: 'Pair any visual with crisp story text. Switch image left, right, top, or bottom, adjust the split width, and fine-tune padding & margin.',
        fontSize: 'base',
        imageUrl: '/src/assets/images/blog_mobile_craft_1797594592096.jpg',
        alt: 'Feature visual',
        caption: '',
        layout: 'image-left',
        imageRatio: 50,
        verticalAlign: 'center',
        gap: 24,
        imageRounded: 16,
        style: {
          ...DEFAULT_BLOCK_STYLE,
          paddingX: 20,
          paddingY: 20,
          bgColor: '#fff9f6',
          borderRadius: 20,
          border: true,
        },
      };
    case 'quote':
      return {
        id,
        type: 'quote',
        quote: 'Great software feels calm from the first tap and thoughtful in every detail.',
        author: 'Thard Studio',
        accent: 'orange',
        style: { ...DEFAULT_BLOCK_STYLE },
      };
    case 'cta':
      return {
        id,
        type: 'cta',
        title: 'Try this experience yourself',
        description: 'Explore our latest mobile releases built with this workflow.',
        buttonLabel: 'Explore our apps',
        buttonUrl: '/apps',
        buttonAlign: 'left',
        style: {
          ...DEFAULT_BLOCK_STYLE,
          paddingX: 24,
          paddingY: 24,
          bgColor: '#f5f3ff',
          borderRadius: 20,
          border: true,
        },
      };
    case 'divider':
      return {
        id,
        type: 'divider',
        variant: 'line',
        height: 32,
        style: { ...DEFAULT_BLOCK_STYLE },
      };
    case 'html':
      return {
        id,
        type: 'html',
        html: `<h2>Custom HTML Post Section</h2>\n<p>Write or paste <b>Blogger-style HTML</b> here — headings, paragraphs, <a href="/apps">links</a>, lists, images, tables, or styled callouts.</p>\n<ul>\n  <li>Supports standard HTML tags like &lt;h2&gt;, &lt;p&gt;, &lt;b&gt;, &lt;a&gt;, &lt;img&gt;, and &lt;ul&gt;</li>\n  <li>Automatically sanitized and responsive across desktop &amp; mobile</li>\n</ul>`,
        style: { ...DEFAULT_BLOCK_STYLE },
      };
  }
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function normalizeStyle(raw: Partial<BlockSpacingStyle> | undefined): BlockSpacingStyle {
  return {
    textAlign:
      raw?.textAlign === 'center' || raw?.textAlign === 'right' || raw?.textAlign === 'justify'
        ? raw.textAlign
        : 'left',
    marginTop: clampNum(raw?.marginTop, 0, 120, 0),
    marginBottom: clampNum(raw?.marginBottom, 0, 120, 0),
    paddingX: clampNum(raw?.paddingX, 0, 80, 0),
    paddingY: clampNum(raw?.paddingY, 0, 80, 0),
    bgColor: typeof raw?.bgColor === 'string' && raw.bgColor.trim() ? raw.bgColor : 'transparent',
    textColor: typeof raw?.textColor === 'string' ? raw.textColor : '',
    borderRadius: clampNum(raw?.borderRadius, 0, 40, 16),
    border: Boolean(raw?.border),
  };
}

export function normalizePageStyle(raw: Partial<PostPageStyle> | undefined): PostPageStyle {
  return {
    containerWidth:
      raw?.containerWidth === 'narrow' ||
      raw?.containerWidth === 'wide' ||
      raw?.containerWidth === 'full'
        ? raw.containerWidth
        : 'medium',
    headerAlign:
      raw?.headerAlign === 'center' || raw?.headerAlign === 'right' ? raw.headerAlign : 'left',
    pageBg: raw?.pageBg === 'warm' || raw?.pageBg === 'soft' ? raw.pageBg : 'white',
    topPadding: clampNum(raw?.topPadding, 0, 120, 36),
    bottomPadding: clampNum(raw?.bottomPadding, 0, 120, 56),
    blockGap: clampNum(raw?.blockGap, 0, 64, 20),
    showCover: raw?.showCover !== false,
    coverAspect:
      raw?.coverAspect === '16/9' ||
      raw?.coverAspect === '21/9' ||
      raw?.coverAspect === '4/3' ||
      raw?.coverAspect === 'auto'
        ? raw.coverAspect
        : '16/10',
    coverRounded:
      raw?.coverRounded === 'none' || raw?.coverRounded === 'md' || raw?.coverRounded === '2xl'
        ? raw.coverRounded
        : 'xl',
  };
}

function normalizeStringList(raw: unknown, maxItems = 20): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const val = typeof item === 'string' ? item.trim() : '';
    if (!val) continue;
    const key = val.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(val.slice(0, 48));
    if (out.length >= maxItems) break;
  }
  return out;
}

export function normalizePostMeta(raw: Partial<PostSeoMeta> | undefined): PostSeoMeta {
  return {
    coverAlt: typeof raw?.coverAlt === 'string' ? raw.coverAlt.trim().slice(0, 220) : '',
    labels: normalizeStringList(raw?.labels, 10),
    seoTags: normalizeStringList(raw?.seoTags, 20),
    canonicalUrl: typeof raw?.canonicalUrl === 'string' ? raw.canonicalUrl.trim().slice(0, 300) : '',
    noIndex: Boolean(raw?.noIndex),
    showLabelsPublic: Boolean(raw?.showLabelsPublic),
    showExcerptPublic: raw?.showExcerptPublic !== false,
  };
}

export function parsePostDocument(rawContent: string): PostDocumentV2 | null {
  const trimmed = (rawContent || '').trim();
  if (!trimmed.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(trimmed) as Partial<PostDocumentV2>;
    if (parsed && parsed.version === 2 && Array.isArray(parsed.blocks)) {
      const blocks: PostBlock[] = parsed.blocks
        .map((blk): PostBlock | null => {
          if (!blk || typeof blk !== 'object') return null;
          const id = typeof blk.id === 'string' && blk.id ? blk.id : createBlockId();
          const style = normalizeStyle((blk as PostBlock).style);

          if (blk.type === 'text') {
            return {
              id,
              type: 'text',
              heading: String(blk.heading || ''),
              headingSize:
                blk.headingSize === 'sm' || blk.headingSize === 'lg' ? blk.headingSize : 'md',
              body: String(blk.body || ''),
              fontSize: blk.fontSize === 'sm' || blk.fontSize === 'lg' ? blk.fontSize : 'base',
              style,
            };
          }
          if (blk.type === 'image') {
            return {
              id,
              type: 'image',
              imageUrl: String(blk.imageUrl || ''),
              alt: String(blk.alt || ''),
              caption: String(blk.caption || ''),
              align:
                blk.align === 'left' || blk.align === 'right' || blk.align === 'full'
                  ? blk.align
                  : 'center',
              widthPercent: clampNum(blk.widthPercent, 25, 100, 100),
              imageRounded: clampNum(blk.imageRounded, 0, 40, 16),
              shadow:
                blk.shadow === 'none' || blk.shadow === 'md' || blk.shadow === 'lg'
                  ? blk.shadow
                  : 'sm',
              style,
            };
          }
          if (blk.type === 'image_text') {
            const ratio =
              blk.imageRatio === 33 ||
              blk.imageRatio === 40 ||
              blk.imageRatio === 60
                ? blk.imageRatio
                : 50;
            return {
              id,
              type: 'image_text',
              heading: String(blk.heading || ''),
              body: String(blk.body || ''),
              fontSize: blk.fontSize === 'sm' || blk.fontSize === 'lg' ? blk.fontSize : 'base',
              imageUrl: String(blk.imageUrl || ''),
              alt: String(blk.alt || ''),
              caption: String(blk.caption || ''),
              layout:
                blk.layout === 'image-right' ||
                blk.layout === 'image-top' ||
                blk.layout === 'image-bottom'
                  ? blk.layout
                  : 'image-left',
              imageRatio: ratio,
              verticalAlign:
                blk.verticalAlign === 'start' || blk.verticalAlign === 'end'
                  ? blk.verticalAlign
                  : 'center',
              gap: clampNum(blk.gap, 8, 64, 24),
              imageRounded: clampNum(blk.imageRounded, 0, 40, 16),
              style,
            };
          }
          if (blk.type === 'quote') {
            return {
              id,
              type: 'quote',
              quote: String(blk.quote || ''),
              author: String(blk.author || ''),
              accent:
                blk.accent === 'purple' || blk.accent === 'dark' || blk.accent === 'minimal'
                  ? blk.accent
                  : 'orange',
              style,
            };
          }
          if (blk.type === 'cta') {
            return {
              id,
              type: 'cta',
              title: String(blk.title || ''),
              description: String(blk.description || ''),
              buttonLabel: String(blk.buttonLabel || ''),
              buttonUrl: String(blk.buttonUrl || ''),
              buttonAlign:
                blk.buttonAlign === 'center' || blk.buttonAlign === 'right'
                  ? blk.buttonAlign
                  : 'left',
              style,
            };
          }
          if (blk.type === 'divider') {
            return {
              id,
              type: 'divider',
              variant: blk.variant === 'dots' || blk.variant === 'space' ? blk.variant : 'line',
              height: clampNum(blk.height, 8, 120, 32),
              style,
            };
          }
          if (blk.type === 'html') {
            return {
              id,
              type: 'html',
              html: String(blk.html || ''),
              style,
            };
          }
          return null;
        })
        .filter((b): b is PostBlock => Boolean(b));

      return {
        version: 2,
        pageStyle: normalizePageStyle(parsed.pageStyle),
        meta: normalizePostMeta(parsed.meta),
        blocks,
      };
    }
  } catch {
    return null;
  }
  return null;
}

export function serializePostDocument(doc: PostDocumentV2): string {
  return JSON.stringify(doc);
}

/**
 * Converts legacy Markdown post strings into editable PostDocumentV2 blocks
 * so every post (old or new) can be customized with the visual block builder.
 */
export function convertContentToDocument(rawContent: string): PostDocumentV2 {
  const existing = parsePostDocument(rawContent);
  if (existing) return existing;

  const lines = (rawContent || '').split(/\r?\n/);
  const blocks: PostBlock[] = [];
  let currentHeading = '';
  let currentHeadingSize: 'sm' | 'md' | 'lg' = 'md';
  let buffer: string[] = [];

  const flushText = () => {
    const body = buffer.join('\n').trim();
    if (currentHeading || body) {
      blocks.push({
        id: createBlockId(),
        type: 'text',
        heading: currentHeading,
        headingSize: currentHeadingSize,
        body,
        fontSize: 'base',
        style: { ...DEFAULT_BLOCK_STYLE },
      });
    }
    currentHeading = '';
    currentHeadingSize = 'md';
    buffer = [];
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    const imgMatch = /^!\[([^\]]*)\]\(([^)]+)\)$/.exec(trimmed);
    if (imgMatch) {
      flushText();
      blocks.push({
        id: createBlockId(),
        type: 'image',
        imageUrl: imgMatch[2],
        alt: imgMatch[1] || 'Post image',
        caption: imgMatch[1] || '',
        align: 'center',
        widthPercent: 100,
        imageRounded: 16,
        shadow: 'sm',
        style: { ...DEFAULT_BLOCK_STYLE },
      });
      continue;
    }

    if (trimmed.startsWith('> ')) {
      flushText();
      blocks.push({
        id: createBlockId(),
        type: 'quote',
        quote: trimmed.slice(2).replace(/^"|"$/g, ''),
        author: '',
        accent: 'orange',
        style: { ...DEFAULT_BLOCK_STYLE },
      });
      continue;
    }

    if (trimmed.startsWith('## ') || trimmed.startsWith('### ') || trimmed.startsWith('# ')) {
      flushText();
      if (trimmed.startsWith('### ')) {
        currentHeading = trimmed.slice(4);
        currentHeadingSize = 'sm';
      } else if (trimmed.startsWith('## ')) {
        currentHeading = trimmed.slice(3);
        currentHeadingSize = 'md';
      } else {
        currentHeading = trimmed.slice(2);
        currentHeadingSize = 'lg';
      }
      continue;
    }

    buffer.push(rawLine);
  }
  flushText();

  if (blocks.length === 0) {
    blocks.push(makeDefaultBlock('text'));
  }

  return {
    version: 2,
    pageStyle: { ...DEFAULT_PAGE_STYLE },
    meta: { ...DEFAULT_POST_META },
    blocks,
  };
}

export function extractPostMeta(rawContent: string): PostSeoMeta {
  const doc = parsePostDocument(rawContent);
  return doc?.meta ? normalizePostMeta(doc.meta) : { ...DEFAULT_POST_META };
}

export function extractPlainSummary(rawContent: string): string {
  const doc = parsePostDocument(rawContent);
  if (!doc) return rawContent || '';
  return doc.blocks
    .map((b) => {
      if (b.type === 'text') return `${b.heading} ${b.body}`;
      if (b.type === 'image_text') return `${b.heading} ${b.body}`;
      if (b.type === 'quote') return `${b.quote} ${b.author}`;
      if (b.type === 'cta') return `${b.title} ${b.description}`;
      if (b.type === 'html') return stripHtmlTags(b.html);
      return '';
    })
    .join(' ')
    .trim();
}
