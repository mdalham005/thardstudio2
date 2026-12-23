import React from 'react';

const ALLOWED_TAGS = new Set([
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'p',
  'br',
  'hr',
  'div',
  'span',
  'section',
  'article',
  'aside',
  'blockquote',
  'pre',
  'code',
  'kbd',
  'b',
  'strong',
  'i',
  'em',
  'u',
  's',
  'del',
  'ins',
  'mark',
  'small',
  'sub',
  'sup',
  'ul',
  'ol',
  'li',
  'dl',
  'dt',
  'dd',
  'a',
  'img',
  'figure',
  'figcaption',
  'picture',
  'source',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'th',
  'td',
  'caption',
  'details',
  'summary',
]);

const STRIP_WITH_CHILDREN = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'svg',
  'math',
  'form',
  'input',
  'textarea',
  'select',
  'button',
  'option',
  'link',
  'meta',
  'base',
  'noscript',
]);

const VOID_TAGS = new Set(['br', 'hr', 'img', 'source']);

const ALLOWED_CSS_PROPS = new Set([
  'color',
  'background',
  'backgroundColor',
  'textAlign',
  'fontSize',
  'fontWeight',
  'fontStyle',
  'textDecoration',
  'lineHeight',
  'letterSpacing',
  'margin',
  'marginTop',
  'marginRight',
  'marginBottom',
  'marginLeft',
  'padding',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
  'border',
  'borderTop',
  'borderRight',
  'borderBottom',
  'borderLeft',
  'borderColor',
  'borderWidth',
  'borderStyle',
  'borderRadius',
  'width',
  'maxWidth',
  'minWidth',
  'height',
  'maxHeight',
  'display',
  'flexDirection',
  'flexWrap',
  'alignItems',
  'justifyContent',
  'gap',
  'gridTemplateColumns',
  'overflow',
  'boxShadow',
  'listStyleType',
  'verticalAlign',
]);

const DEFAULT_TAG_CLASSES: Record<string, string> = {
  h1: 'font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-neutral-950 mt-6 mb-3 first:mt-0',
  h2: 'font-display text-2xl sm:text-3xl font-bold tracking-tight text-neutral-950 mt-6 mb-3 first:mt-0',
  h3: 'font-display text-xl sm:text-2xl font-bold tracking-tight text-neutral-950 mt-5 mb-2.5 first:mt-0',
  h4: 'font-display text-lg font-bold tracking-tight text-neutral-950 mt-4 mb-2 first:mt-0',
  h5: 'font-display text-base font-bold text-neutral-950 mt-3 mb-1.5',
  h6: 'font-display text-sm font-bold uppercase tracking-wide text-neutral-700 mt-3 mb-1.5',
  p: 'text-base leading-7 text-neutral-700 mb-4 last:mb-0',
  a: 'text-[#7c3aed] hover:text-[#f58a4f] underline underline-offset-4 transition-colors font-medium',
  ul: 'list-disc pl-6 space-y-1.5 text-base leading-7 text-neutral-700 mb-4 last:mb-0',
  ol: 'list-decimal pl-6 space-y-1.5 text-base leading-7 text-neutral-700 mb-4 last:mb-0',
  li: 'leading-7',
  blockquote:
    'my-5 pl-5 pr-4 py-3 border-l-4 border-[#f58a4f] bg-[#fff9f6] rounded-r-2xl text-neutral-800 italic',
  pre: 'my-4 p-4 rounded-2xl bg-neutral-950 text-neutral-100 font-mono text-xs sm:text-sm overflow-x-auto leading-relaxed',
  code: 'px-1.5 py-0.5 rounded bg-neutral-100 text-neutral-900 font-mono text-[0.875em]',
  hr: 'my-6 border-0 border-t border-neutral-200',
  img: 'max-w-full h-auto rounded-2xl border border-neutral-200/80 my-3 block',
  figure: 'my-5',
  figcaption: 'mt-2 text-xs text-neutral-500 text-center',
  table: 'w-full border-collapse my-5 text-sm text-left overflow-hidden rounded-xl border border-neutral-200',
  thead: 'bg-neutral-50 border-b border-neutral-200',
  tr: 'border-b border-neutral-100 last:border-b-0',
  th: 'px-3.5 py-2.5 font-display font-semibold text-neutral-950',
  td: 'px-3.5 py-2.5 text-neutral-700 align-top',
  details: 'my-4 rounded-xl border border-neutral-200 bg-neutral-50/50 p-3.5',
  summary: 'font-display font-semibold text-neutral-950 cursor-pointer',
  strong: 'font-semibold text-neutral-950',
  b: 'font-semibold text-neutral-950',
  mark: 'bg-[#fff0ea] text-neutral-950 px-1 rounded',
};

function isSafeHtmlUrl(raw: string, allowDataImage = false): boolean {
  const val = raw.trim();
  if (!val || /[\u0000-\u001f\u007f]/.test(val)) return false;
  if (
    (val.startsWith('/') && !val.startsWith('//') && !val.startsWith('/\\')) ||
    val.startsWith('#') ||
    val.startsWith('mailto:')
  ) {
    return true;
  }
  if (allowDataImage && /^data:image\/(png|jpe?g|gif|webp);base64,[a-z0-9+/=]+$/i.test(val)) {
    return true;
  }
  try {
    const parsed = new URL(val);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function kebabToCamel(prop: string): string {
  return prop.trim().toLowerCase().replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase());
}

function parseSafeStyle(styleAttr: string | null): React.CSSProperties | undefined {
  if (!styleAttr || !styleAttr.trim()) return undefined;
  const out: Record<string, string> = {};
  const declarations = styleAttr.split(';');
  for (const decl of declarations) {
    const colonIdx = decl.indexOf(':');
    if (colonIdx <= 0) continue;
    const rawProp = decl.slice(0, colonIdx).trim();
    const rawVal = decl.slice(colonIdx + 1).trim();
    if (!rawProp || !rawVal) continue;

    // Block CSS injection vectors (including comments, whitespace, and escape obfuscation)
    const strippedComments = rawVal.replace(/\/\*[\s\S]*?\*\//g, '');
    if (
      rawVal.includes('/*') ||
      rawVal.includes('*/') ||
      /url\s*\(|expression\s*\(|javascript\s*:|@import|-moz-binding|behavior\s*:/i.test(strippedComments) ||
      rawVal.includes('\\')
    ) {
      continue;
    }

    const camel = kebabToCamel(rawProp);
    if (ALLOWED_CSS_PROPS.has(camel) && rawVal.length <= 160) {
      out[camel] = rawVal;
    }
  }
  return Object.keys(out).length > 0 ? (out as React.CSSProperties) : undefined;
}

function convertDomNodeToReact(node: ChildNode, key: string | number, parentTag = ''): React.ReactNode {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent;
  }

  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }

  const el = node as Element;
  const tag = el.tagName.toLowerCase();

  if (STRIP_WITH_CHILDREN.has(tag)) {
    return null;
  }

  const children = VOID_TAGS.has(tag)
    ? []
    : Array.from(el.childNodes)
        .map((child, idx) => convertDomNodeToReact(child, `${key}_${idx}`, tag))
        .filter((c) => c !== null && c !== undefined);

  if (!ALLOWED_TAGS.has(tag)) {
    // Unwrap disallowed non-dangerous container tags safely
    return React.createElement(React.Fragment, { key }, ...children);
  }

  const props: Record<string, unknown> = { key };

  const customClass = el.getAttribute('class')?.trim();
  const baseClass =
    tag === 'code' && parentTag === 'pre'
      ? 'bg-transparent text-inherit p-0 font-mono text-xs sm:text-sm'
      : DEFAULT_TAG_CLASSES[tag] || '';

  const mergedClass = [baseClass, customClass].filter(Boolean).join(' ');
  if (mergedClass) {
    props.className = mergedClass;
  }

  const safeStyle = parseSafeStyle(el.getAttribute('style'));
  if (safeStyle) {
    props.style = safeStyle;
  }

  const title = el.getAttribute('title');
  if (title) props.title = title;

  const idAttr = el.getAttribute('id');
  if (idAttr && /^[a-zA-Z][\w-]{0,63}$/.test(idAttr)) {
    props.id = idAttr;
  }

  if (tag === 'a') {
    const href = el.getAttribute('href') || '';
    if (isSafeHtmlUrl(href, false)) {
      props.href = href.trim();
      const target = el.getAttribute('target');
      if (target === '_blank' || /^https?:\/\//i.test(href.trim())) {
        props.target = '_blank';
        props.rel = 'noopener noreferrer';
      }
    } else {
      props.href = '#';
    }
  } else if (tag === 'img') {
    const src = el.getAttribute('src') || '';
    if (!isSafeHtmlUrl(src, true)) {
      return null;
    }
    props.src = src.trim();
    props.alt = el.getAttribute('alt') || 'Post image';
    props.loading = 'lazy';
    props.decoding = 'async';
    props.referrerPolicy = 'no-referrer';
    const width = el.getAttribute('width');
    const height = el.getAttribute('height');
    props.width = width && /^\d{1,4}$/.test(width) ? Number(width) : 1200;
    props.height = height && /^\d{1,4}$/.test(height) ? Number(height) : 675;
  } else if (tag === 'source') {
    const srcset = el.getAttribute('srcset') || '';
    const media = el.getAttribute('media');
    const type = el.getAttribute('type');
    const candidates = srcset
      .split(',')
      .map((item) => item.trim().split(/\s+/)[0] || '')
      .filter(Boolean);
    if (candidates.length > 0 && candidates.every((u) => isSafeHtmlUrl(u, false))) {
      props.srcSet = srcset;
      if (media) props.media = media;
      if (type) props.type = type;
    } else {
      return null;
    }
  } else if (tag === 'th' || tag === 'td') {
    const colSpan = el.getAttribute('colspan');
    const rowSpan = el.getAttribute('rowspan');
    if (colSpan && /^\d{1,2}$/.test(colSpan)) props.colSpan = Number(colSpan);
    if (rowSpan && /^\d{1,2}$/.test(rowSpan)) props.rowSpan = Number(rowSpan);
  } else if (tag === 'details') {
    if (el.hasAttribute('open')) props.open = true;
  }

  return React.createElement(tag, props, ...children);
}

export function renderSafeHtmlToReact(rawHtml: string): React.ReactNode {
  const trimmed = (rawHtml || '').trim();
  if (!trimmed) return null;

  if (typeof DOMParser === 'undefined') {
    return stripHtmlTags(trimmed);
  }

  const doc = new DOMParser().parseFromString(trimmed, 'text/html');
  const nodes = Array.from(doc.body.childNodes)
    .map((node, idx) => convertDomNodeToReact(node, `html_${idx}`))
    .filter((n) => n !== null && n !== undefined);

  return nodes;
}

export function stripHtmlTags(rawHtml: string): string {
  return (rawHtml || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
