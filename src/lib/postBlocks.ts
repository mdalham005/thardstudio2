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
  hidden?: boolean;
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
  hidden?: boolean;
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
  hidden?: boolean;
}

export interface QuotePostBlock {
  id: string;
  type: 'quote';
  quote: string;
  author: string;
  accent: 'orange' | 'purple' | 'dark' | 'minimal';
  style: BlockSpacingStyle;
  hidden?: boolean;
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
  hidden?: boolean;
}

export interface DividerPostBlock {
  id: string;
  type: 'divider';
  variant: 'line' | 'dots' | 'space';
  height: number;
  style: BlockSpacingStyle;
  hidden?: boolean;
}

export interface HtmlPostBlock {
  id: string;
  type: 'html';
  html: string;
  style: BlockSpacingStyle;
  hidden?: boolean;
}

export interface GridColumnItem {
  id: string;
  title: string;
  body: string;
  fontSize: 'sm' | 'base' | 'lg';
  imageUrl: string;
  alt: string;
  imagePosition: 'top' | 'bottom' | 'none';
  imageRounded: number;
  colSpan: 1 | 2;
  rowSpan: 1 | 2;
  textAlign: TextAlignOption;
  paddingX: number;
  paddingY: number;
  bgColor: string;
  borderRadius: number;
  border: boolean;
  buttonLabel: string;
  buttonUrl: string;
}

export interface ColumnsPostBlock {
  id: string;
  type: 'columns';
  heading: string;
  columns: 1 | 2 | 3 | 4;
  rows: number;
  columnGap: number;
  rowGap: number;
  equalHeight: boolean;
  items: GridColumnItem[];
  style: BlockSpacingStyle;
  hidden?: boolean;
}

export type CodeLanguage =
  | 'dart'
  | 'javascript'
  | 'typescript'
  | 'python'
  | 'php'
  | 'html'
  | 'css'
  | 'java'
  | 'kotlin'
  | 'sql'
  | 'json'
  | 'xml'
  | 'bash'
  | 'yaml'
  | 'plaintext';

export const CODE_LANGUAGE_OPTIONS: ReadonlyArray<{ value: CodeLanguage; label: string }> = [
  { value: 'dart', label: 'Dart' },
  { value: 'javascript', label: 'JavaScript' },
  { value: 'typescript', label: 'TypeScript' },
  { value: 'python', label: 'Python' },
  { value: 'php', label: 'PHP' },
  { value: 'html', label: 'HTML' },
  { value: 'css', label: 'CSS' },
  { value: 'java', label: 'Java' },
  { value: 'kotlin', label: 'Kotlin' },
  { value: 'sql', label: 'SQL' },
  { value: 'json', label: 'JSON' },
  { value: 'xml', label: 'XML' },
  { value: 'bash', label: 'Bash / Shell' },
  { value: 'yaml', label: 'YAML' },
  { value: 'plaintext', label: 'Plain Text' },
];

export interface CodePostBlock {
  id: string;
  type: 'code';
  language: CodeLanguage;
  title?: string;
  code: string;
  showLineNumbers: boolean;
  style: BlockSpacingStyle;
  hidden?: boolean;
}

export interface PromptPostBlock {
  id: string;
  type: 'prompt';
  title: string;
  description: string;
  prompt: string;
  style: BlockSpacingStyle;
  hidden?: boolean;
}

export interface AdPostBlock {
  id: string;
  type: 'ad';
  adUnitKey: string;
  placementNote: string;
  align: ImageAlignOption;
  labelOverride: 'inherit' | 'show' | 'hide';
  style: BlockSpacingStyle;
  hidden?: boolean;
}

export interface FaqBlockItem {
  id: string;
  question: string;
  answer: string;
  defaultOpen?: boolean;
}

export interface FaqPostBlock {
  id: string;
  type: 'faq';
  heading: string;
  description: string;
  allowMultiple: boolean;
  items: FaqBlockItem[];
  style: BlockSpacingStyle;
  hidden?: boolean;
}

export interface TableColumnDef {
  id: string;
  label: string;
  highlight?: boolean;
}

export interface TableRowDef {
  id: string;
  cells: string[];
}

export interface TablePostBlock {
  id: string;
  type: 'table';
  heading: string;
  caption: string;
  columns: TableColumnDef[];
  rows: TableRowDef[];
  striped: boolean;
  compact: boolean;
  style: BlockSpacingStyle;
  hidden?: boolean;
}

export interface GalleryImageItem {
  id: string;
  imageUrl: string;
  alt: string;
  caption: string;
}

export interface GalleryPostBlock {
  id: string;
  type: 'gallery';
  heading: string;
  columns: 2 | 3 | 4;
  aspect: 'auto' | 'square' | 'landscape' | 'portrait';
  rounded: number;
  gap: number;
  enableLightbox: boolean;
  items: GalleryImageItem[];
  style: BlockSpacingStyle;
  hidden?: boolean;
}

export type PostBlock =
  | TextPostBlock
  | ImagePostBlock
  | ImageTextPostBlock
  | QuotePostBlock
  | CtaPostBlock
  | DividerPostBlock
  | HtmlPostBlock
  | ColumnsPostBlock
  | CodePostBlock
  | PromptPostBlock
  | AdPostBlock
  | FaqPostBlock
  | TablePostBlock
  | GalleryPostBlock;

export interface PostPageStyle {
  containerWidth: 'narrow' | 'medium' | 'wide' | 'full';
  headerAlign: 'left' | 'center' | 'right';
  pageBg: 'white' | 'warm' | 'soft';
  topPadding: number;
  bottomPadding: number;
  blockGap: number;
  showCover: boolean;
  coverAspect: '16/9' | '16/10' | '21/9' | '4/3' | 'auto';
  coverSize?: 'sm' | 'md' | 'lg' | 'full';
  coverRounded: 'none' | 'md' | 'xl' | '2xl';
}

export interface PostFaqItem {
  question: string;
  answer: string;
}

export interface PostSeoMeta {
  coverAlt: string;
  labels: string[];
  seoTags: string[];
  canonicalUrl: string;
  noIndex: boolean;
  showLabelsPublic?: boolean;
  showExcerptPublic?: boolean;
  showAuthorPublic?: boolean;
  metaTitle?: string;
  focusKeyword?: string;
  secondaryKeywords?: string[];
  ogTitle?: string;
  ogDescription?: string;
  faqs?: PostFaqItem[];
  showFaqsPublic?: boolean;
  showAds?: boolean;
  showAutoAds?: boolean;
  originalPrompt?: string;
  optimizedPrompt?: string;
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
  headerAlign: 'center',
  pageBg: 'white',
  topPadding: 36,
  bottomPadding: 56,
  blockGap: 20,
  showCover: true,
  coverAspect: 'auto',
  coverSize: 'md',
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
  showAuthorPublic: false,
  showAds: true,
  showAutoAds: true,
};

export function createBlockId(): string {
  return `blk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function makeDefaultGridCell(index = 1): GridColumnItem {
  return {
    id: `cell_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    title: `Column ${index}`,
    body: 'Add concise highlights, feature details, or takeaways for this cell.',
    fontSize: 'sm',
    imageUrl: '',
    alt: '',
    imagePosition: 'top',
    imageRounded: 12,
    colSpan: 1,
    rowSpan: 1,
    textAlign: 'left',
    paddingX: 18,
    paddingY: 18,
    bgColor: '#ffffff',
    borderRadius: 16,
    border: true,
    buttonLabel: '',
    buttonUrl: '',
  };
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
    case 'columns':
      return {
        id,
        type: 'columns',
        heading: '',
        columns: 2,
        rows: 1,
        columnGap: 16,
        rowGap: 16,
        equalHeight: true,
        items: [makeDefaultGridCell(1), makeDefaultGridCell(2)],
        style: { ...DEFAULT_BLOCK_STYLE },
      };
    case 'code':
      return {
        id,
        type: 'code',
        language: 'javascript',
        title: '',
        code: `function greetUser(name) {\n  const message = \`Hello, \${name}!\`;\n  console.log(message);\n  return message;\n}\n\ngreetUser('Thard Studio');`,
        showLineNumbers: true,
        style: { ...DEFAULT_BLOCK_STYLE },
      };
    case 'prompt':
      return {
        id,
        type: 'prompt',
        title: 'Blog Outline Prompt',
        description: 'Paste this into your AI assistant and replace the bracketed topic.',
        prompt: `Act as a senior technical writer.\nCreate a clear, structured outline for a practical guide about [YOUR TOPIC].\n\nInclude:\n- A compelling introduction\n- 4 actionable H2 sections\n- 3 frequently asked questions\n- A concise takeaway conclusion`,
        style: { ...DEFAULT_BLOCK_STYLE },
      };
    case 'ad':
      return {
        id,
        type: 'ad',
        adUnitKey: '',
        placementNote: '',
        align: 'center',
        labelOverride: 'inherit',
        style: { ...DEFAULT_BLOCK_STYLE },
      };
    case 'faq':
      return {
        id,
        type: 'faq',
        heading: 'Frequently Asked Questions',
        description: '',
        allowMultiple: false,
        items: [
          {
            id: `faq_${Date.now().toString(36)}_1`,
            question: 'How does this compare to standard workflows?',
            answer: 'It streamlines setup with reusable presets while keeping full manual control when needed.',
            defaultOpen: false,
          },
          {
            id: `faq_${Date.now().toString(36)}_2`,
            question: 'Can I customize the layout on mobile and desktop?',
            answer: 'Yes — every block adapts cleanly across phone, tablet, and widescreen screens.',
            defaultOpen: false,
          },
        ],
        style: { ...DEFAULT_BLOCK_STYLE },
      };
    case 'table':
      return {
        id,
        type: 'table',
        heading: 'Feature Comparison',
        caption: 'Side-by-side breakdown of key capabilities and plans.',
        columns: [
          { id: `col_${Date.now().toString(36)}_1`, label: 'Feature', highlight: false },
          { id: `col_${Date.now().toString(36)}_2`, label: 'Starter', highlight: false },
          { id: `col_${Date.now().toString(36)}_3`, label: 'Pro', highlight: true },
        ],
        rows: [
          { id: `row_${Date.now().toString(36)}_1`, cells: ['Cloud sync', 'yes', 'yes'] },
          { id: `row_${Date.now().toString(36)}_2`, cells: ['Custom themes', 'no', 'yes'] },
          { id: `row_${Date.now().toString(36)}_3`, cells: ['Export formats', 'CSV', 'CSV, JSON, PDF'] },
        ],
        striped: true,
        compact: false,
        style: { ...DEFAULT_BLOCK_STYLE },
      };
    case 'gallery':
      return {
        id,
        type: 'gallery',
        heading: 'Image Gallery',
        columns: 3,
        aspect: 'landscape',
        rounded: 16,
        gap: 14,
        enableLightbox: true,
        items: [
          {
            id: `gal_${Date.now().toString(36)}_1`,
            imageUrl: '/src/assets/images/blog_habit_design_1797594592921.jpg',
            alt: 'Clean mobile interface showcase',
            caption: 'Calm daily habit workspace',
          },
          {
            id: `gal_${Date.now().toString(36)}_2`,
            imageUrl: '/src/assets/images/blog_mobile_craft_1797594592096.jpg',
            alt: 'Responsive product detail screen',
            caption: 'Thoughtful interaction details',
          },
        ],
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

export function getCoverSizeClass(size?: 'sm' | 'md' | 'lg' | 'full'): string {
  switch (size) {
    case 'sm':
      return 'max-w-xl';
    case 'lg':
      return 'max-w-[1024px]';
    case 'full':
      return 'max-w-full';
    case 'md':
    default:
      return 'max-w-3xl';
  }
}

export function getCoverMaxHeightClass(size?: 'sm' | 'md' | 'lg' | 'full'): string {
  switch (size) {
    case 'sm':
      return 'max-h-[420px]';
    case 'lg':
      return 'max-h-[680px]';
    case 'full':
      return 'max-h-[820px]';
    case 'md':
    default:
      return 'max-h-[540px]';
  }
}

export function getCoverAspectClass(
  aspect?: '16/9' | '16/10' | '21/9' | '4/3' | 'auto',
): string {
  switch (aspect) {
    case '16/9':
      return 'aspect-[16/9]';
    case '16/10':
      return 'aspect-[16/10]';
    case '21/9':
      return 'aspect-[21/9]';
    case '4/3':
      return 'aspect-[4/3]';
    case 'auto':
    default:
      return 'aspect-[1024/500]';
  }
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
      raw?.headerAlign === 'left' || raw?.headerAlign === 'right' ? raw.headerAlign : 'center',
    pageBg: raw?.pageBg === 'warm' || raw?.pageBg === 'soft' ? raw.pageBg : 'white',
    topPadding: clampNum(raw?.topPadding, 0, 120, 36),
    bottomPadding: clampNum(raw?.bottomPadding, 0, 120, 56),
    blockGap: clampNum(raw?.blockGap, 0, 64, 20),
    showCover: raw?.showCover !== false,
    coverAspect:
      raw?.coverAspect === '16/9' ||
      raw?.coverAspect === '16/10' ||
      raw?.coverAspect === '21/9' ||
      raw?.coverAspect === '4/3' ||
      raw?.coverAspect === 'auto'
        ? raw.coverAspect
        : 'auto',
    coverSize:
      raw?.coverSize === 'sm' ||
      raw?.coverSize === 'md' ||
      raw?.coverSize === 'lg' ||
      raw?.coverSize === 'full'
        ? raw.coverSize
        : 'md',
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

export function normalizePostMeta(
  raw: Partial<PostSeoMeta> | undefined,
  options?: { dropEmptyFaqs?: boolean },
): PostSeoMeta {
  const dropEmpty = Boolean(options?.dropEmptyFaqs);
  const rawFaqs = Array.isArray(raw?.faqs) ? raw.faqs : [];
  const faqs: PostFaqItem[] = rawFaqs
    .filter((f): f is PostFaqItem => Boolean(f && typeof f === 'object'))
    .map((f) => ({
      question: String(f.question || '').slice(0, 240),
      answer: String(f.answer || '').slice(0, 800),
    }))
    .map((f) => (dropEmpty ? { question: f.question.trim(), answer: f.answer.trim() } : f))
    .filter((f) => !dropEmpty || (Boolean(f.question) && Boolean(f.answer)))
    .slice(0, 12);

  return {
    coverAlt: typeof raw?.coverAlt === 'string' ? raw.coverAlt.trim().slice(0, 220) : '',
    labels: normalizeStringList(raw?.labels, 14),
    seoTags: normalizeStringList(raw?.seoTags, 25),
    canonicalUrl: typeof raw?.canonicalUrl === 'string' ? raw.canonicalUrl.trim().slice(0, 300) : '',
    noIndex: Boolean(raw?.noIndex),
    showLabelsPublic: Boolean(raw?.showLabelsPublic),
    showExcerptPublic: raw?.showExcerptPublic !== false,
    showAuthorPublic: raw?.showAuthorPublic === true,
    metaTitle: typeof raw?.metaTitle === 'string' ? raw.metaTitle.trim().slice(0, 140) : '',
    focusKeyword: typeof raw?.focusKeyword === 'string' ? raw.focusKeyword.trim().slice(0, 100) : '',
    secondaryKeywords: normalizeStringList(raw?.secondaryKeywords, 15),
    ogTitle: typeof raw?.ogTitle === 'string' ? raw.ogTitle.trim().slice(0, 140) : '',
    ogDescription: typeof raw?.ogDescription === 'string' ? raw.ogDescription.trim().slice(0, 300) : '',
    faqs,
    showFaqsPublic: raw?.showFaqsPublic !== false,
    showAds: raw?.showAds !== false,
    showAutoAds: raw?.showAutoAds !== false,
    originalPrompt: typeof raw?.originalPrompt === 'string' ? raw.originalPrompt.slice(0, 4000) : '',
    optimizedPrompt: typeof raw?.optimizedPrompt === 'string' ? raw.optimizedPrompt.slice(0, 6000) : '',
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
              hidden: Boolean((blk as PostBlock).hidden),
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
              hidden: Boolean((blk as PostBlock).hidden),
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
              hidden: Boolean((blk as PostBlock).hidden),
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
              hidden: Boolean((blk as PostBlock).hidden),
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
              hidden: Boolean((blk as PostBlock).hidden),
            };
          }
          if (blk.type === 'divider') {
            return {
              id,
              type: 'divider',
              variant: blk.variant === 'dots' || blk.variant === 'space' ? blk.variant : 'line',
              height: clampNum(blk.height, 8, 120, 32),
              style,
              hidden: Boolean((blk as PostBlock).hidden),
            };
          }
          if (blk.type === 'html') {
            return {
              id,
              type: 'html',
              html: String(blk.html || ''),
              style,
              hidden: Boolean((blk as PostBlock).hidden),
            };
          }
          if (blk.type === 'columns') {
            const cols =
              blk.columns === 1 || blk.columns === 3 || blk.columns === 4 ? blk.columns : 2;
            const rows = clampNum(blk.rows, 1, 6, 1);
            const rawItems: unknown[] = Array.isArray(blk.items) ? blk.items : [];
            const items: GridColumnItem[] = rawItems
              .filter((it): it is Partial<GridColumnItem> => Boolean(it && typeof it === 'object'))
              .slice(0, 24)
              .map((it, idx) => ({
                id: typeof it.id === 'string' && it.id ? it.id : `cell_${id}_${idx}`,
                title: String(it.title || ''),
                body: String(it.body || ''),
                fontSize: it.fontSize === 'base' || it.fontSize === 'lg' ? it.fontSize : 'sm',
                imageUrl: String(it.imageUrl || ''),
                alt: String(it.alt || ''),
                imagePosition:
                  it.imagePosition === 'bottom' || it.imagePosition === 'none'
                    ? it.imagePosition
                    : 'top',
                imageRounded: clampNum(it.imageRounded, 0, 32, 12),
                colSpan: it.colSpan === 2 ? 2 : 1,
                rowSpan: it.rowSpan === 2 ? 2 : 1,
                textAlign:
                  it.textAlign === 'center' ||
                  it.textAlign === 'right' ||
                  it.textAlign === 'justify'
                    ? it.textAlign
                    : 'left',
                paddingX: clampNum(it.paddingX, 0, 48, 18),
                paddingY: clampNum(it.paddingY, 0, 48, 18),
                bgColor:
                  typeof it.bgColor === 'string' && it.bgColor.trim() ? it.bgColor : '#ffffff',
                borderRadius: clampNum(it.borderRadius, 0, 32, 16),
                border: it.border !== false,
                buttonLabel: String(it.buttonLabel || ''),
                buttonUrl: String(it.buttonUrl || ''),
              }));
            return {
              id,
              type: 'columns',
              heading: String(blk.heading || ''),
              columns: cols,
              rows,
              columnGap: clampNum(blk.columnGap, 0, 48, 16),
              rowGap: clampNum(blk.rowGap, 0, 48, 16),
              equalHeight: blk.equalHeight !== false,
              items: items.length > 0 ? items : [makeDefaultGridCell(1), makeDefaultGridCell(2)],
              style,
              hidden: Boolean((blk as PostBlock).hidden),
            };
          }
          if (blk.type === 'code') {
            const validLangs = new Set<string>(CODE_LANGUAGE_OPTIONS.map((o) => o.value));
            const rawLang = typeof blk.language === 'string' ? blk.language.toLowerCase() : 'plaintext';
            const language = (validLangs.has(rawLang) ? rawLang : 'plaintext') as CodeLanguage;
            return {
              id,
              type: 'code',
              language,
              title: typeof blk.title === 'string' ? blk.title.slice(0, 120) : '',
              code: typeof blk.code === 'string' ? blk.code : '',
              showLineNumbers: blk.showLineNumbers !== false,
              style,
              hidden: Boolean((blk as PostBlock).hidden),
            };
          }
          if (blk.type === 'prompt') {
            return {
              id,
              type: 'prompt',
              title: typeof blk.title === 'string' ? blk.title.slice(0, 160) : '',
              description: typeof blk.description === 'string' ? blk.description.slice(0, 400) : '',
              prompt: typeof blk.prompt === 'string' ? blk.prompt : '',
              style,
              hidden: Boolean((blk as PostBlock).hidden),
            };
          }
          if (blk.type === 'ad') {
            // Ad blocks strictly reference an Ad Unit key managed in Ads Manager.
            // Any raw HTML/script/code field manually injected into post JSON is stripped.
            return {
              id,
              type: 'ad',
              adUnitKey:
                typeof blk.adUnitKey === 'string'
                  ? blk.adUnitKey.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 64)
                  : '',
              placementNote:
                typeof blk.placementNote === 'string' ? blk.placementNote.trim().slice(0, 120) : '',
              align:
                blk.align === 'left' || blk.align === 'right' || blk.align === 'full'
                  ? blk.align
                  : 'center',
              labelOverride:
                blk.labelOverride === 'show' || blk.labelOverride === 'hide'
                  ? blk.labelOverride
                  : 'inherit',
              style,
              hidden: Boolean((blk as PostBlock).hidden),
            };
          }
          if (blk.type === 'faq') {
            const rawItems: unknown[] = Array.isArray(blk.items) ? blk.items : [];
            const items: FaqBlockItem[] = rawItems
              .filter((it): it is Partial<FaqBlockItem> => Boolean(it && typeof it === 'object'))
              .slice(0, 30)
              .map((it, idx) => ({
                id: typeof it.id === 'string' && it.id ? it.id : `faq_${id}_${idx}`,
                question: String(it.question || '').slice(0, 280),
                answer: String(it.answer || '').slice(0, 2000),
                defaultOpen: Boolean(it.defaultOpen),
              }));
            return {
              id,
              type: 'faq',
              heading: String(blk.heading || '').slice(0, 160),
              description: String(blk.description || '').slice(0, 400),
              allowMultiple: Boolean(blk.allowMultiple),
              items:
                items.length > 0
                  ? items
                  : [
                      {
                        id: `faq_${id}_0`,
                        question: 'Sample question',
                        answer: 'Provide a clear answer here.',
                        defaultOpen: true,
                      },
                    ],
              style,
              hidden: Boolean((blk as PostBlock).hidden),
            };
          }
          if (blk.type === 'table') {
            const rawCols: unknown[] = Array.isArray(blk.columns) ? blk.columns : [];
            const parsedCols: TableColumnDef[] = rawCols
              .filter((c): c is Partial<TableColumnDef> => Boolean(c && typeof c === 'object'))
              .slice(0, 8)
              .map((c, idx) => ({
                id: typeof c.id === 'string' && c.id ? c.id : `col_${id}_${idx}`,
                label: String(c.label || `Column ${idx + 1}`).slice(0, 80),
                highlight: Boolean(c.highlight),
              }));
            const columns: TableColumnDef[] =
              parsedCols.length >= 2
                ? parsedCols
                : [
                    { id: `col_${id}_0`, label: 'Feature', highlight: false },
                    { id: `col_${id}_1`, label: 'Details', highlight: false },
                  ];
            const rawRows: unknown[] = Array.isArray(blk.rows) ? blk.rows : [];
            const rows: TableRowDef[] = rawRows
              .filter((r): r is Partial<TableRowDef> => Boolean(r && typeof r === 'object'))
              .slice(0, 40)
              .map((r, idx) => {
                const rawCells = Array.isArray(r.cells) ? r.cells : [];
                const cells = columns.map((_, cIdx) =>
                  typeof rawCells[cIdx] === 'string' ? rawCells[cIdx].slice(0, 300) : String(rawCells[cIdx] ?? '').slice(0, 300),
                );
                return {
                  id: typeof r.id === 'string' && r.id ? r.id : `row_${id}_${idx}`,
                  cells,
                };
              });
            return {
              id,
              type: 'table',
              heading: String(blk.heading || '').slice(0, 160),
              caption: String(blk.caption || '').slice(0, 300),
              columns,
              rows:
                rows.length > 0
                  ? rows
                  : [{ id: `row_${id}_0`, cells: columns.map(() => '') }],
              striped: blk.striped !== false,
              compact: Boolean(blk.compact),
              style,
              hidden: Boolean((blk as PostBlock).hidden),
            };
          }
          if (blk.type === 'gallery') {
            const cols = blk.columns === 2 || blk.columns === 4 ? blk.columns : 3;
            const aspect =
              blk.aspect === 'square' || blk.aspect === 'landscape' || blk.aspect === 'portrait'
                ? blk.aspect
                : 'auto';
            const rawItems: unknown[] = Array.isArray(blk.items) ? blk.items : [];
            const items: GalleryImageItem[] = rawItems
              .filter((it): it is Partial<GalleryImageItem> => Boolean(it && typeof it === 'object'))
              .slice(0, 24)
              .map((it, idx) => ({
                id: typeof it.id === 'string' && it.id ? it.id : `gal_${id}_${idx}`,
                imageUrl: String(it.imageUrl || ''),
                alt: String(it.alt || '').slice(0, 200),
                caption: String(it.caption || '').slice(0, 220),
              }));
            return {
              id,
              type: 'gallery',
              heading: String(blk.heading || '').slice(0, 160),
              columns: cols,
              aspect,
              rounded: clampNum(blk.rounded, 0, 32, 16),
              gap: clampNum(blk.gap, 4, 36, 14),
              enableLightbox: blk.enableLightbox !== false,
              items,
              style,
              hidden: Boolean((blk as PostBlock).hidden),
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

export function stripMarkdownSyntax(raw: string): string {
  return (raw || '')
    .replace(/```[\w-]*\r?\n?([\s\S]*?)```/g, ' $1 ')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, ' $1 ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/^\s*\|?(?:\s*:?-{3,}:?\s*\|)+\s*:?-{0,3}:?\s*$/gm, ' ')
    .replace(/^\s*[-*_]{3,}\s*$/gm, ' ')
    .replace(/\|/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/[*_~]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractPlainSummary(rawContent: string): string {
  const doc = parsePostDocument(rawContent);
  if (!doc) return stripMarkdownSyntax(rawContent || '');
  return doc.blocks
    .filter((b) => !b.hidden)
    .map((b) => {
      if (b.type === 'text') return `${b.heading} ${stripMarkdownSyntax(b.body)}`;
      if (b.type === 'image_text') return `${b.heading} ${stripMarkdownSyntax(b.body)}`;
      if (b.type === 'quote') return `${stripMarkdownSyntax(b.quote)} ${b.author}`;
      if (b.type === 'cta') return `${b.title} ${b.description}`;
      if (b.type === 'html') return stripHtmlTags(b.html);
      if (b.type === 'columns') {
        return `${b.heading} ${b.items.map((it) => `${it.title} ${stripMarkdownSyntax(it.body)}`).join(' ')}`;
      }
      if (b.type === 'code') {
        return `${b.title || ''} ${b.language}`;
      }
      if (b.type === 'prompt') {
        return `${b.title} ${b.description} ${b.prompt}`;
      }
      if (b.type === 'faq') {
        return `${b.heading} ${b.description} ${b.items.map((it) => `${it.question} ${stripMarkdownSyntax(it.answer)}`).join(' ')}`;
      }
      if (b.type === 'table') {
        return `${b.heading} ${b.caption} ${b.columns.map((c) => c.label).join(' ')} ${b.rows.map((r) => r.cells.join(' ')).join(' ')}`;
      }
      if (b.type === 'gallery') {
        return `${b.heading} ${b.items.map((it) => `${it.alt} ${it.caption}`).join(' ')}`;
      }
      return '';
    })
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractVisibleFaqs(rawContent: string): PostFaqItem[] {
  const doc = parsePostDocument(rawContent);
  if (!doc || !doc.meta || doc.meta.showFaqsPublic === false) return [];
  const hasHiddenFaqBlock = doc.blocks.some(
    (b) => b.hidden && b.type === 'text' && /\bfaq\b|\bfrequently asked\b/i.test(b.heading),
  );
  if (hasHiddenFaqBlock && (!doc.meta.faqs || doc.meta.faqs.length === 0)) return [];
  return Array.isArray(doc.meta.faqs) ? doc.meta.faqs.filter((f) => f.question && f.answer) : [];
}

export function extractSchemaFaqs(rawContent: string): PostFaqItem[] {
  const seen = new Set<string>();
  const out: PostFaqItem[] = [];
  for (const item of extractVisibleFaqs(rawContent)) {
    const key = item.question.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  const doc = parsePostDocument(rawContent);
  if (doc) {
    for (const blk of doc.blocks) {
      if (blk.hidden || blk.type !== 'faq') continue;
      for (const it of blk.items) {
        const q = it.question.trim();
        const a = it.answer.trim();
        const key = q.toLowerCase();
        if (!q || !a || seen.has(key)) continue;
        seen.add(key);
        out.push({ question: q, answer: a });
      }
    }
  }
  return out;
}

export interface HeadingOutlineItem {
  id: string;
  text: string;
  level: 2 | 3;
}

export function createHeadingIdFactory() {
  const counts = new Map<string, number>();
  return (rawText: string): string => {
    const clean = rawText
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[*_`~]/g, '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const base = clean || 'section';
    const next = (counts.get(base) || 0) + 1;
    counts.set(base, next);
    return next === 1 ? base : `${base}-${next}`;
  };
}

function collectMarkdownHeadings(
  markdown: string,
  nextId: (text: string) => string,
  out: HeadingOutlineItem[],
) {
  const lines = (markdown || '').split(/\r?\n/);
  let inCodeFence = false;
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line.startsWith('```')) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (inCodeFence) continue;
    if (line.startsWith('### ')) {
      const text = line
        .slice(4)
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .replace(/[*_`]/g, '')
        .trim();
      if (text) out.push({ id: nextId(text), text, level: 3 });
    } else if (line.startsWith('## ') || line.startsWith('# ')) {
      const text = (line.startsWith('## ') ? line.slice(3) : line.slice(2))
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .replace(/[*_`]/g, '')
        .trim();
      if (text) out.push({ id: nextId(text), text, level: 2 });
    }
  }
}

export function extractContentHeadings(rawContent: string): HeadingOutlineItem[] {
  const out: HeadingOutlineItem[] = [];
  const nextId = createHeadingIdFactory();
  const doc = parsePostDocument(rawContent);

  if (!doc) {
    collectMarkdownHeadings(rawContent, nextId, out);
    return out;
  }

  for (const block of doc.blocks) {
    if (block.hidden) continue;
    if (block.type === 'text') {
      if (block.heading.trim()) {
        const text = block.heading.trim();
        out.push({ id: nextId(text), text, level: 2 });
      }
      if (block.body.trim()) {
        collectMarkdownHeadings(block.body, nextId, out);
      }
    } else if (block.type === 'image_text') {
      if (block.heading.trim()) {
        const text = block.heading.trim();
        out.push({ id: nextId(text), text, level: 3 });
      }
      if (block.body.trim()) {
        collectMarkdownHeadings(block.body, nextId, out);
      }
    } else if (block.type === 'columns' || block.type === 'faq' || block.type === 'table' || block.type === 'gallery') {
      if (block.heading.trim()) {
        const text = block.heading.trim();
        out.push({ id: nextId(text), text, level: 2 });
      }
    }
  }

  return out;
}

export function sanitizeAdUnitKey(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 64);
}

/**
 * Inserts 0..3 managed Ad Slot blocks evenly across visible content blocks.
 * Strictly references an Ads Manager key — never embeds raw HTML/script ad code.
 */
export function insertManagedAdBlocks(
  blocks: PostBlock[],
  options: { adUnitKey?: string; adSlotCount?: number },
): { blocks: PostBlock[]; insertedCount: number; adUnitKey: string } {
  const count = Math.max(0, Math.min(3, Math.floor(Number(options.adSlotCount) || 0)));
  const cleanKey = sanitizeAdUnitKey(options.adUnitKey);
  if (count === 0) {
    return { blocks: [...blocks], insertedCount: 0, adUnitKey: cleanKey };
  }

  const next = [...blocks];
  const contentIndices: number[] = [];
  next.forEach((b, idx) => {
    if (!b.hidden && b.type !== 'ad') contentIndices.push(idx);
  });

  if (contentIndices.length === 0) {
    return { blocks: next, insertedCount: 0, adUnitKey: cleanKey };
  }

  // Pick evenly distributed positions after content blocks (from back to front when splicing)
  const insertAfterPositions: number[] = [];
  if (contentIndices.length === 1) {
    insertAfterPositions.push(contentIndices[0]);
  } else {
    const used = new Set<number>();
    for (let i = 1; i <= count; i++) {
      const ratio = i / (count + 1);
      const rawIdx = Math.min(
        contentIndices.length - 1,
        Math.max(0, Math.round(ratio * contentIndices.length) - 1),
      );
      let pos = contentIndices[rawIdx];
      if (used.has(pos)) {
        // Nudge forward to next unused content index if possible
        const alt = contentIndices.find((c) => !used.has(c) && c > pos);
        if (alt === undefined) continue;
        pos = alt;
      }
      used.add(pos);
      insertAfterPositions.push(pos);
    }
  }

  insertAfterPositions.sort((a, b) => b - a);
  let insertedCount = 0;
  for (let i = 0; i < insertAfterPositions.length; i++) {
    const targetIdx = insertAfterPositions[i];
    const slotNum = insertAfterPositions.length - i;
    const baseAd = makeDefaultBlock('ad') as AdPostBlock;
    const adBlock: AdPostBlock = {
      ...baseAd,
      adUnitKey: cleanKey,
      placementNote: `AI-placed inline slot ${slotNum}`,
      align: 'center',
      labelOverride: 'inherit',
    };
    next.splice(targetIdx + 1, 0, adBlock);
    insertedCount++;
  }

  return { blocks: next, insertedCount, adUnitKey: cleanKey };
}

