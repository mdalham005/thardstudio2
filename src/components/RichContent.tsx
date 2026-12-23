import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, ChevronLeft, ChevronRight, Minus, X } from 'lucide-react';
import {
  type BlockSpacingStyle,
  CODE_LANGUAGE_OPTIONS,
  type CodeLanguage,
  type FaqPostBlock,
  type GalleryPostBlock,
  type PostBlock,
  type PostDocumentV2,
  createHeadingIdFactory,
  parsePostDocument,
} from '../lib/postBlocks.ts';
import { renderSafeHtmlToReact } from '../lib/safeHtml.ts';
import { AdBlockView } from './AdSlotView.tsx';
import { CodeBlockView, PromptBlockView } from './CopyableBlocks.tsx';
import { ResilientImage } from './ResilientImage.tsx';

function isAllowedHref(href: string): boolean {
  const trimmed = href.trim();
  if (!trimmed || /[\u0000-\u001f\u007f]/.test(trimmed)) return false;
  if (
    (trimmed.startsWith('/') && !trimmed.startsWith('//') && !trimmed.startsWith('/\\')) ||
    trimmed.startsWith('#')
  ) {
    return true;
  }
  try {
    const u = new URL(trimmed);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function isSpaInternalRoute(href: string): boolean {
  const trimmed = href.trim();
  return (
    trimmed.startsWith('/') &&
    !trimmed.startsWith('//') &&
    !trimmed.startsWith('/\\') &&
    !trimmed.startsWith('/uploads/') &&
    !trimmed.startsWith('/api/')
  );
}

const VALID_CODE_LANGUAGES = new Set<string>(CODE_LANGUAGE_OPTIONS.map((o) => o.value));

function resolveFenceLanguage(rawLang: string): CodeLanguage {
  const normalized = (rawLang || '').trim().toLowerCase();
  if (VALID_CODE_LANGUAGES.has(normalized)) return normalized as CodeLanguage;
  const aliases: Record<string, CodeLanguage> = {
    js: 'javascript',
    jsx: 'javascript',
    ts: 'typescript',
    tsx: 'typescript',
    py: 'python',
    sh: 'bash',
    shell: 'bash',
    zsh: 'bash',
    yml: 'yaml',
    markup: 'html',
    txt: 'plaintext',
    text: 'plaintext',
    md: 'plaintext',
    markdown: 'plaintext',
  };
  return aliases[normalized] || 'plaintext';
}

function splitMarkdownTableRow(rowLine: string): string[] {
  let trimmed = rowLine.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
  return trimmed.split('|').map((cell) => cell.trim());
}

function parseTableSeparator(sepLine: string): Array<'left' | 'center' | 'right'> | null {
  const trimmed = sepLine.trim();
  if (!trimmed.includes('|') && !trimmed.includes('-')) return null;
  const rawCells = splitMarkdownTableRow(trimmed);
  if (rawCells.length === 0) return null;
  const alignments: Array<'left' | 'center' | 'right'> = [];
  for (const cell of rawCells) {
    if (!/^:?-{3,}:?$/.test(cell)) return null;
    if (cell.startsWith(':') && cell.endsWith(':')) alignments.push('center');
    else if (cell.endsWith(':')) alignments.push('right');
    else alignments.push('left');
  }
  return alignments;
}

function isDarkHex(hex: string): boolean {
  const clean = hex.trim().replace('#', '');
  if (clean.length !== 3 && clean.length !== 6) return false;
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  if ([r, g, b].some(Number.isNaN)) return false;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.5;
}

function renderInline(text: string, onDark = false): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|~~[^~]+~~|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      tokens.push(
        <strong
          key={key++}
          className={onDark ? 'font-semibold text-white' : 'font-semibold text-neutral-950'}
        >
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('~~') && token.endsWith('~~')) {
      tokens.push(
        <del key={key++} className={onDark ? 'line-through text-neutral-400' : 'line-through text-neutral-500'}>
          {token.slice(2, -2)}
        </del>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      tokens.push(
        <em key={key++} className={onDark ? 'italic text-neutral-200' : 'italic text-neutral-800'}>
          {token.slice(1, -1)}
        </em>,
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      tokens.push(
        <code
          key={key++}
          className={`px-1.5 py-0.5 rounded font-mono text-[0.875em] ${
            onDark ? 'bg-white/15 text-white' : 'bg-neutral-100 text-neutral-900'
          }`}
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('[')) {
      const m = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (m && isAllowedHref(m[2])) {
        const href = m[2].trim();
        const isExternal = /^https?:\/\//i.test(href);
        const linkClass = `underline underline-offset-4 transition-colors ${
          onDark
            ? 'text-[#a78bfa] hover:text-[#f58a4f]'
            : 'text-[#7c3aed] hover:text-[#f58a4f]'
        }`;
        if (isSpaInternalRoute(href)) {
          tokens.push(
            <Link key={key++} to={href} className={linkClass}>
              {m[1]}
            </Link>,
          );
        } else {
          tokens.push(
            <a
              key={key++}
              href={href}
              target={isExternal ? '_blank' : undefined}
              rel={isExternal ? 'noopener noreferrer' : undefined}
              className={linkClass}
            >
              {m[1]}
            </a>,
          );
        }
      } else {
        tokens.push(token);
      }
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }
  return tokens;
}

const BULLET_LINE_RE = /^(?:[-*][\s\u00A0]+|[•●▪·][\s\u00A0]*)(.+)$/;
const ORDERED_LINE_RE = /^(\d+)[.)][\s\u00A0]+(.+)$/;
const BOLD_ONLY_LINE_RE = /^\*\*([^*]+)\*\*$/;
const HR_LINE_RE = /^(?:[-*_]\s*){3,}$/;

function trimMarkdownLine(raw: string): string {
  return raw.replace(/^[\s\u00A0]+|[\s\u00A0]+$/g, '');
}

export function RichMarkdown({
  content,
  fontSize = 'base',
  onDark = false,
  compact = false,
  nextHeadingId,
}: {
  content: string;
  fontSize?: 'sm' | 'base' | 'lg';
  onDark?: boolean;
  compact?: boolean;
  nextHeadingId?: (text: string) => string;
}) {
  const resolveHeadingId = nextHeadingId || createHeadingIdFactory();
  const lines = (content || '').split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let blockKey = 0;

  const textSizeClass =
    fontSize === 'sm'
      ? 'text-sm leading-6'
      : fontSize === 'lg'
        ? 'text-lg leading-8'
        : 'text-base leading-7';

  const bodyTextColor = onDark ? 'text-neutral-200' : 'text-neutral-700';
  const headingColor = onDark ? 'text-white' : 'text-neutral-950';

  while (i < lines.length) {
    const line = trimMarkdownLine(lines[i]);
    if (!line) {
      i++;
      continue;
    }

    // Fenced code blocks (```lang ... ```)
    if (line.startsWith('```')) {
      const fenceLangRaw = line.slice(3).trim().split(/\s+/)[0] || '';
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !trimMarkdownLine(lines[i]).startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length && trimMarkdownLine(lines[i]).startsWith('```')) {
        i++;
      }
      blocks.push(
        <div key={blockKey++} className="my-5">
          <CodeBlockView
            language={resolveFenceLanguage(fenceLangRaw)}
            code={codeLines.join('\n')}
            showLineNumbers={codeLines.length > 2}
          />
        </div>,
      );
      continue;
    }

    // Horizontal rules (---, ***, ___)
    if (HR_LINE_RE.test(line)) {
      blocks.push(
        <hr
          key={blockKey++}
          className={`my-6 border-0 border-t ${onDark ? 'border-white/15' : 'border-neutral-200'}`}
        />,
      );
      i++;
      continue;
    }

    // GitHub-Flavored Markdown tables
    if (line.includes('|') && i + 1 < lines.length) {
      const nextTrimmed = trimMarkdownLine(lines[i + 1]);
      const alignments = parseTableSeparator(nextTrimmed);
      if (alignments) {
        const headers = splitMarkdownTableRow(line);
        i += 2;
        const bodyRows: string[][] = [];
        while (i < lines.length) {
          const rowLine = trimMarkdownLine(lines[i]);
          if (!rowLine || !rowLine.includes('|')) break;
          bodyRows.push(splitMarkdownTableRow(rowLine));
          i++;
        }
        const colCount = Math.max(headers.length, alignments.length);
        blocks.push(
          <div
            key={blockKey++}
            className={`my-5 overflow-x-auto rounded-2xl border ${
              onDark ? 'border-white/15 bg-white/[0.03]' : 'border-neutral-200 bg-white'
            }`}
          >
            <table className="w-full text-left border-collapse min-w-[440px]">
              <thead>
                <tr
                  className={
                    onDark
                      ? 'border-b border-white/15 bg-white/[0.06]'
                      : 'border-b border-neutral-200 bg-neutral-50/90'
                  }
                >
                  {Array.from({ length: colCount }).map((_, cIdx) => {
                    const align = alignments[cIdx] || 'left';
                    const alignCls =
                      align === 'center'
                        ? 'text-center'
                        : align === 'right'
                          ? 'text-right'
                          : 'text-left';
                    return (
                      <th
                        key={cIdx}
                        scope="col"
                        className={`px-4 py-3 text-xs sm:text-sm font-display font-bold tracking-tight ${alignCls} ${headingColor}`}
                      >
                        {renderInline(headers[cIdx] || '', onDark)}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className={onDark ? 'divide-y divide-white/10' : 'divide-y divide-neutral-200/80'}>
                {bodyRows.map((row, rIdx) => (
                  <tr
                    key={rIdx}
                    className={
                      rIdx % 2 === 1
                        ? onDark
                          ? 'bg-white/[0.02]'
                          : 'bg-neutral-50/50'
                        : undefined
                    }
                  >
                    {Array.from({ length: colCount }).map((_, cIdx) => {
                      const align = alignments[cIdx] || 'left';
                      const alignCls =
                        align === 'center'
                          ? 'text-center'
                          : align === 'right'
                            ? 'text-right'
                            : 'text-left';
                      return (
                        <td
                          key={cIdx}
                          className={`px-4 py-2.5 text-sm align-top ${alignCls} ${
                            cIdx === 0 ? `font-semibold ${headingColor}` : bodyTextColor
                          }`}
                        >
                          {renderInline(row[cIdx] || '', onDark)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>,
        );
        continue;
      }
    }

    const imgMatch = /^!\[([^\]]*)\]\(([^)]+)\)$/.exec(line);
    if (imgMatch && isAllowedHref(imgMatch[2])) {
      const imgSrc = imgMatch[2].trim();
      blocks.push(
        <figure
          key={blockKey++}
          className="my-5 overflow-hidden rounded-2xl border border-neutral-200 bg-neutral-50"
        >
          <img
            src={imgSrc}
            alt={imgMatch[1] || 'Article illustration'}
            width={1200}
            height={675}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="w-full h-auto object-cover"
          />
          {imgMatch[1] && (
            <figcaption className="px-4 py-2.5 text-xs text-neutral-500">
              {imgMatch[1]}
            </figcaption>
          )}
        </figure>,
      );
      i++;
      continue;
    }

    if (line.startsWith('### ')) {
      const headingRaw = line.slice(4);
      const headingId = resolveHeadingId(headingRaw);
      blocks.push(
        <h3
          id={headingId}
          key={blockKey++}
          className={`scroll-mt-24 font-display text-xl font-bold tracking-tight ${headingColor} ${
            compact ? 'mt-4 mb-2 first:mt-0' : 'mt-8 mb-3'
          }`}
        >
          {renderInline(headingRaw, onDark)}
        </h3>,
      );
      i++;
      continue;
    }

    if (line.startsWith('## ') || line.startsWith('# ')) {
      const text = line.startsWith('## ') ? line.slice(3) : line.slice(2);
      const headingId = resolveHeadingId(text);
      blocks.push(
        <h2
          id={headingId}
          key={blockKey++}
          className={`scroll-mt-24 font-display text-2xl font-bold tracking-tight ${headingColor} ${
            compact ? 'mt-5 mb-2.5 first:mt-0' : 'mt-10 mb-4'
          }`}
        >
          {renderInline(text, onDark)}
        </h2>,
      );
      i++;
      continue;
    }

    if (line.startsWith('> ')) {
      const quoteLines: string[] = [];
      while (i < lines.length && trimMarkdownLine(lines[i]).startsWith('> ')) {
        quoteLines.push(trimMarkdownLine(lines[i]).slice(2));
        i++;
      }
      blocks.push(
        <blockquote
          key={blockKey++}
          className="my-5 rounded-2xl bg-[#fff0ea] border border-[#f58a4f]/25 px-6 py-4 text-neutral-800 italic leading-relaxed"
        >
          {renderInline(quoteLines.join(' '))}
        </blockquote>,
      );
      continue;
    }

    const boldOnlyMatch = BOLD_ONLY_LINE_RE.exec(line);
    if (boldOnlyMatch) {
      blocks.push(
        <p
          key={blockKey++}
          className={`font-display font-bold tracking-tight ${headingColor} ${textSizeClass} ${
            compact ? 'mt-4 mb-1.5 first:mt-0' : 'mt-6 mb-2 first:mt-0'
          }`}
        >
          {boldOnlyMatch[1]}
        </p>,
      );
      i++;
      continue;
    }

    if (BULLET_LINE_RE.test(line)) {
      const items: string[] = [];
      while (i < lines.length) {
        const m = BULLET_LINE_RE.exec(trimMarkdownLine(lines[i]));
        if (!m) break;
        const text = m[1].trim();
        if (text) items.push(text);
        i++;
      }
      if (items.length > 0) {
        blocks.push(
          <ul
            key={blockKey++}
            className={`my-3 space-y-2 pl-5 list-disc text-left ${bodyTextColor} ${textSizeClass}`}
          >
            {items.map((item, idx) => (
              <li key={idx}>{renderInline(item, onDark)}</li>
            ))}
          </ul>,
        );
      }
      continue;
    }

    const firstOrderedMatch = ORDERED_LINE_RE.exec(line);
    if (firstOrderedMatch) {
      const startNum = parseInt(firstOrderedMatch[1], 10);
      const items: string[] = [];
      while (i < lines.length) {
        const m = ORDERED_LINE_RE.exec(trimMarkdownLine(lines[i]));
        if (!m) break;
        items.push(m[2].trim());
        i++;
      }
      blocks.push(
        <ol
          key={blockKey++}
          start={Number.isFinite(startNum) && startNum > 0 ? startNum : 1}
          className={`my-3 space-y-2 pl-5 list-decimal text-left ${bodyTextColor} ${textSizeClass}`}
        >
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item, onDark)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    const paraLines: string[] = [];
    while (i < lines.length) {
      const current = trimMarkdownLine(lines[i]);
      const nextTrimmed = i + 1 < lines.length ? trimMarkdownLine(lines[i + 1]) : '';
      const startsTable = current.includes('|') && Boolean(parseTableSeparator(nextTrimmed));
      if (
        !current ||
        current.startsWith('```') ||
        HR_LINE_RE.test(current) ||
        startsTable ||
        current.startsWith('# ') ||
        current.startsWith('## ') ||
        current.startsWith('### ') ||
        current.startsWith('> ') ||
        BOLD_ONLY_LINE_RE.test(current) ||
        BULLET_LINE_RE.test(current) ||
        ORDERED_LINE_RE.test(current) ||
        /^!\[([^\]]*)\]\(([^)]+)\)$/.test(current)
      ) {
        break;
      }
      paraLines.push(current);
      i++;
    }
    if (paraLines.length === 0) {
      i++;
      continue;
    }
    blocks.push(
      <p
        key={blockKey++}
        className={`${compact ? 'my-2.5 first:mt-0 last:mb-0' : 'my-4'} ${textSizeClass} ${bodyTextColor}`}
      >
        {paraLines.map((pl, idx) => (
          <React.Fragment key={idx}>
            {idx > 0 && <br />}
            {renderInline(pl, onDark)}
          </React.Fragment>
        ))}
      </p>,
    );
  }

  return <div className="max-w-none min-w-0 break-words">{blocks}</div>;
}

function getAlignClass(align: BlockSpacingStyle['textAlign']): string {
  if (align === 'center') return 'text-center';
  if (align === 'right') return 'text-right';
  if (align === 'justify') return 'text-justify';
  return 'text-left';
}

export function renderPostBlock(
  block: PostBlock,
  nextHeadingId: (text: string) => string,
  preview = false,
): React.ReactNode {
  const s = block.style;
  const hasBg = s.bgColor && s.bgColor !== 'transparent';
  const darkBg = hasBg ? isDarkHex(s.bgColor) : false;
  const customText = s.textColor?.trim() || '';

  const wrapperStyle: React.CSSProperties = {
    marginTop: s.marginTop ? `${s.marginTop}px` : undefined,
    marginBottom: s.marginBottom ? `${s.marginBottom}px` : undefined,
    paddingLeft: s.paddingX ? `${s.paddingX}px` : undefined,
    paddingRight: s.paddingX ? `${s.paddingX}px` : undefined,
    paddingTop: s.paddingY ? `${s.paddingY}px` : undefined,
    paddingBottom: s.paddingY ? `${s.paddingY}px` : undefined,
    backgroundColor: hasBg ? s.bgColor : undefined,
    color: customText || undefined,
    borderRadius: hasBg || s.border ? `${s.borderRadius}px` : undefined,
  };

  const borderClass = s.border
    ? darkBg
      ? 'border border-white/15'
      : 'border border-neutral-200/90'
    : '';
  const alignClass = getAlignClass(s.textAlign);

  if (block.type === 'text') {
    const headingClass =
      block.headingSize === 'lg'
        ? 'text-2xl sm:text-3xl'
        : block.headingSize === 'sm'
          ? 'text-lg sm:text-xl'
          : 'text-xl sm:text-2xl';
    const headingColor = customText ? '' : darkBg ? 'text-white' : 'text-neutral-950';
    const headingId = block.heading.trim() ? nextHeadingId(block.heading.trim()) : undefined;

    return (
      <div key={block.id} style={wrapperStyle} className={`${borderClass} ${alignClass}`}>
        {block.heading.trim() && (
          <h2
            id={headingId}
            className={`scroll-mt-24 font-display font-bold tracking-tight mb-3 ${headingClass} ${headingColor}`}
          >
            {block.heading}
          </h2>
        )}
        {block.body.trim() && (
          <RichMarkdown
            content={block.body}
            fontSize={block.fontSize}
            onDark={darkBg}
            compact
            nextHeadingId={nextHeadingId}
          />
        )}
      </div>
    );
  }

  if (block.type === 'image') {
    const shadowClass =
      block.shadow === 'none'
        ? ''
        : block.shadow === 'lg'
          ? 'shadow-xl'
          : block.shadow === 'md'
            ? 'shadow-md'
            : 'shadow-sm';

    const positionClass =
      block.align === 'left'
        ? 'mr-auto'
        : block.align === 'right'
          ? 'ml-auto'
          : 'mx-auto';

    return (
      <div key={block.id} style={wrapperStyle} className={`${borderClass} ${alignClass}`}>
        <figure
          style={{
            width: block.align === 'full' ? '100%' : `${block.widthPercent}%`,
            maxWidth: '100%',
          }}
          className={positionClass}
        >
          <div
            style={{ borderRadius: `${block.imageRounded}px` }}
            className={`overflow-hidden border ${
              darkBg ? 'border-white/15' : 'border-neutral-200/80'
            } bg-neutral-100 ${shadowClass}`}
          >
            <ResilientImage
              src={block.imageUrl}
              alt={block.alt || block.caption || 'Post image'}
              width={1200}
              height={675}
              className="w-full h-auto object-contain block"
              fallbackClassName="w-full aspect-[16/9]"
            />
          </div>
          {block.caption.trim() && (
            <figcaption
              className={`mt-2.5 text-xs leading-relaxed ${
                darkBg ? 'text-neutral-300' : 'text-neutral-500'
              } ${alignClass}`}
            >
              {block.caption}
            </figcaption>
          )}
        </figure>
      </div>
    );
  }

  if (block.type === 'image_text') {
    const vertical = block.layout === 'image-top' || block.layout === 'image-bottom';
    const vAlignClass =
      block.verticalAlign === 'start'
        ? 'items-start'
        : block.verticalAlign === 'end'
          ? 'items-end'
          : 'items-center';

    const imageEl = (
      <div className={block.layout === 'image-right' ? 'md:order-2' : 'md:order-1'}>
        <div
          style={{ borderRadius: `${block.imageRounded}px` }}
          className={`overflow-hidden border ${
            darkBg ? 'border-white/15' : 'border-neutral-200/80'
          } bg-neutral-100 shadow-xs`}
        >
          <ResilientImage
            src={block.imageUrl}
            alt={block.alt || block.heading || 'Post visual'}
            width={800}
            height={600}
            className="w-full h-auto object-contain block"
            fallbackClassName="w-full aspect-[4/3]"
          />
        </div>
        {block.caption.trim() && (
          <p
            className={`mt-2 text-xs ${
              darkBg ? 'text-neutral-300' : 'text-neutral-500'
            } ${alignClass}`}
          >
            {block.caption}
          </p>
        )}
      </div>
    );

    const verticalHeadingId =
      vertical && block.heading.trim() ? nextHeadingId(block.heading.trim()) : undefined;

    const textEl = (
      <div
        className={`${block.layout === 'image-right' ? 'md:order-1' : 'md:order-2'} ${alignClass} min-w-0`}
      >
        {block.heading.trim() && (
          <h3
            id={verticalHeadingId}
            className={`scroll-mt-24 font-display text-xl sm:text-2xl font-bold tracking-tight mb-2.5 ${
              customText ? '' : darkBg ? 'text-white' : 'text-neutral-950'
            }`}
          >
            {block.heading}
          </h3>
        )}
        {vertical && block.body.trim() && (
          <RichMarkdown
            content={block.body}
            fontSize={block.fontSize || 'base'}
            onDark={darkBg}
            compact
            nextHeadingId={nextHeadingId}
          />
        )}
      </div>
    );

    if (vertical) {
      return (
        <div key={block.id} style={wrapperStyle} className={borderClass}>
          <div style={{ gap: `${block.gap}px` }} className="flex flex-col">
            {block.layout === 'image-bottom' ? (
              <>
                {textEl}
                {imageEl}
              </>
            ) : (
              <>
                {imageEl}
                {textEl}
              </>
            )}
          </div>
        </div>
      );
    }

    const imgSpan =
      block.imageRatio === 33
        ? 'md:col-span-4'
        : block.imageRatio === 40
          ? 'md:col-span-5'
          : block.imageRatio === 60
            ? 'md:col-span-7'
            : 'md:col-span-6';
    const textSpan =
      block.imageRatio === 33
        ? 'md:col-span-8'
        : block.imageRatio === 40
          ? 'md:col-span-7'
          : block.imageRatio === 60
            ? 'md:col-span-5'
            : 'md:col-span-6';

    const horizontalHeadingId = block.heading.trim()
      ? nextHeadingId(block.heading.trim())
      : undefined;

    return (
      <div key={block.id} style={wrapperStyle} className={borderClass}>
        <div
          style={{ gap: `${block.gap}px` }}
          className={`grid grid-cols-1 md:grid-cols-12 ${vAlignClass}`}
        >
          <div className={`${imgSpan} ${block.layout === 'image-right' ? 'md:order-2' : 'md:order-1'}`}>
            <div
              style={{ borderRadius: `${block.imageRounded}px` }}
              className={`overflow-hidden border ${
                darkBg ? 'border-white/15' : 'border-neutral-200/80'
              } bg-neutral-100 shadow-xs`}
            >
              <ResilientImage
                src={block.imageUrl}
                alt={block.alt || block.heading || 'Post visual'}
                width={800}
                height={600}
                className="w-full h-auto object-cover block"
                fallbackClassName="w-full aspect-[4/3]"
              />
            </div>
            {block.caption.trim() && (
              <p
                className={`mt-2 text-xs ${
                  darkBg ? 'text-neutral-300' : 'text-neutral-500'
                } ${alignClass}`}
              >
                {block.caption}
              </p>
            )}
          </div>
          <div
            className={`${textSpan} ${block.layout === 'image-right' ? 'md:order-1' : 'md:order-2'} ${alignClass} min-w-0`}
          >
            {block.heading.trim() && (
              <h3
                id={horizontalHeadingId}
                className={`scroll-mt-24 font-display text-xl sm:text-2xl font-bold tracking-tight mb-2.5 ${
                  customText ? '' : darkBg ? 'text-white' : 'text-neutral-950'
                }`}
              >
                {block.heading}
              </h3>
            )}
            {block.body.trim() && (
              <RichMarkdown
                content={block.body}
                fontSize={block.fontSize || 'base'}
                onDark={darkBg}
                compact
                nextHeadingId={nextHeadingId}
              />
            )}
          </div>
        </div>
      </div>
    );
  }

  if (block.type === 'quote') {
    const presetClass =
      block.accent === 'purple'
        ? 'bg-[#f5f3ff] border border-[#7c3aed]/25 text-neutral-900'
        : block.accent === 'dark'
          ? 'bg-neutral-950 border border-neutral-800 text-white'
          : block.accent === 'minimal'
            ? 'border-l-4 border-[#7c3aed] pl-5 py-1 bg-transparent text-neutral-800'
            : 'bg-[#fff0ea] border border-[#f58a4f]/25 text-neutral-900';

    const quoteColorClass = block.accent === 'dark' ? 'text-white' : 'text-neutral-900';
    const authorColorClass = block.accent === 'dark' ? 'text-neutral-400' : 'text-neutral-500';

    return (
      <div key={block.id} style={wrapperStyle}>
        <blockquote
          className={`rounded-2xl ${
            block.accent === 'minimal' ? '' : 'px-6 py-5'
          } ${presetClass} ${alignClass}`}
        >
          <p className={`text-base sm:text-lg italic leading-relaxed ${quoteColorClass}`}>
            “{block.quote}”
          </p>
          {block.author.trim() && (
            <footer className={`mt-2.5 text-xs font-semibold not-italic ${authorColorClass}`}>
              — {block.author}
            </footer>
          )}
        </blockquote>
      </div>
    );
  }

  if (block.type === 'cta') {
    const safeUrl = isAllowedHref(block.buttonUrl) ? block.buttonUrl.trim() : '#';
    const isInternal = safeUrl.startsWith('/') && !safeUrl.startsWith('//');
    const isExternal = /^https?:\/\//i.test(safeUrl);
    const btnAlignClass =
      block.buttonAlign === 'center'
        ? 'justify-center'
        : block.buttonAlign === 'right'
          ? 'justify-end'
          : 'justify-start';

    return (
      <div key={block.id} style={wrapperStyle} className={`${borderClass} ${alignClass}`}>
        {block.title.trim() && (
          <h3
            className={`font-display text-xl font-bold tracking-tight mb-2 ${
              customText ? '' : darkBg ? 'text-white' : 'text-neutral-950'
            }`}
          >
            {block.title}
          </h3>
        )}
        {block.description.trim() && (
          <p
            className={`text-sm sm:text-base leading-relaxed mb-4 ${
              customText ? '' : darkBg ? 'text-neutral-300' : 'text-neutral-600'
            }`}
          >
            {block.description}
          </p>
        )}
        {block.buttonLabel.trim() && (
          <div className={`flex ${btnAlignClass}`}>
            {isInternal ? (
              <Link
                to={safeUrl}
                className="group inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-display text-sm font-semibold text-white bg-gradient-to-r from-[#7c3aed] via-[#c026d3] to-[#f58a4f] hover:opacity-95 hover:-translate-y-0.5 transition-all duration-200"
              >
                <span>{block.buttonLabel}</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform duration-200" />
              </Link>
            ) : (
              <a
                href={safeUrl}
                target={isExternal ? '_blank' : undefined}
                rel={isExternal ? 'noopener noreferrer' : undefined}
                className="group inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-display text-sm font-semibold text-white bg-gradient-to-r from-[#7c3aed] via-[#c026d3] to-[#f58a4f] hover:opacity-95 hover:-translate-y-0.5 transition-all duration-200"
              >
                <span>{block.buttonLabel}</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform duration-200" />
              </a>
            )}
          </div>
        )}
      </div>
    );
  }

  if (block.type === 'html') {
    return (
      <div
        key={block.id}
        style={wrapperStyle}
        className={`${borderClass} ${alignClass} max-w-none overflow-x-auto`}
      >
        {renderSafeHtmlToReact(block.html)}
      </div>
    );
  }

  if (block.type === 'code') {
    return (
      <div key={block.id} style={wrapperStyle} className={borderClass}>
        <CodeBlockView
          language={block.language}
          title={block.title}
          code={block.code}
          showLineNumbers={block.showLineNumbers}
        />
      </div>
    );
  }

  if (block.type === 'prompt') {
    return (
      <div key={block.id} style={wrapperStyle} className={borderClass}>
        <PromptBlockView
          title={block.title}
          description={block.description}
          prompt={block.prompt}
        />
      </div>
    );
  }

  if (block.type === 'columns') {
    const gridColsClass =
      block.columns === 1
        ? 'grid-cols-1'
        : block.columns === 3
          ? 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3'
          : block.columns === 4
            ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
            : 'grid-cols-1 sm:grid-cols-2';

    const alignItemsClass = block.equalHeight ? 'items-stretch' : 'items-start';
    const outerHeadingColor = customText ? '' : darkBg ? 'text-white' : 'text-neutral-950';
    const outerHeadingId = block.heading.trim() ? nextHeadingId(block.heading.trim()) : undefined;

    return (
      <div key={block.id} style={wrapperStyle} className={`${borderClass}`}>
        {block.heading.trim() && (
          <h2
            id={outerHeadingId}
            className={`scroll-mt-24 font-display text-xl sm:text-2xl font-bold tracking-tight mb-4 ${outerHeadingColor} ${alignClass}`}
          >
            {block.heading}
          </h2>
        )}
        <div
          style={{
            columnGap: `${block.columnGap}px`,
            rowGap: `${block.rowGap}px`,
          }}
          className={`grid ${gridColsClass} ${alignItemsClass} grid-flow-row-dense`}
        >
          {block.items.map((item) => {
            const cellHasBg =
              Boolean(item.bgColor) && item.bgColor !== 'transparent';
            const cellDark = cellHasBg ? isDarkHex(item.bgColor) : darkBg;
            const cellAlignClass = getAlignClass(item.textAlign);
            const colSpanClass =
              item.colSpan === 2 && block.columns >= 2 ? 'sm:col-span-2' : '';
            const rowSpanClass =
              item.rowSpan === 2 && block.rows >= 2 ? 'sm:row-span-2' : '';
            const cellBorderClass = item.border
              ? cellDark
                ? 'border border-white/15'
                : 'border border-neutral-200/90'
              : '';
            const safeBtnUrl = isAllowedHref(item.buttonUrl) ? item.buttonUrl.trim() : '#';
            const isInternal = safeBtnUrl.startsWith('/') && !safeBtnUrl.startsWith('//');
            const isExternal = /^https?:\/\//i.test(safeBtnUrl);

            const imageEl =
              item.imageUrl.trim() && item.imagePosition !== 'none' ? (
                <div
                  style={{ borderRadius: `${item.imageRounded}px` }}
                  className={`overflow-hidden border ${
                    cellDark ? 'border-white/15' : 'border-neutral-200/70'
                  } bg-neutral-100 shrink-0`}
                >
                  <ResilientImage
                    src={item.imageUrl}
                    alt={item.alt || item.title || 'Grid item image'}
                    width={600}
                    height={400}
                    className="w-full h-44 sm:h-48 object-contain block"
                    fallbackClassName="w-full h-44"
                  />
                </div>
              ) : null;

            return (
              <div
                key={item.id}
                style={{
                  paddingLeft: `${item.paddingX}px`,
                  paddingRight: `${item.paddingX}px`,
                  paddingTop: `${item.paddingY}px`,
                  paddingBottom: `${item.paddingY}px`,
                  backgroundColor: cellHasBg ? item.bgColor : undefined,
                  borderRadius: `${item.borderRadius}px`,
                }}
                className={`flex flex-col justify-between gap-3 min-w-0 ${colSpanClass} ${rowSpanClass} ${cellBorderClass} ${cellAlignClass}`}
              >
                <div className="space-y-2.5 flex-1 flex flex-col">
                  {item.imagePosition === 'top' && imageEl}
                  {item.title.trim() && (
                    <h3
                      className={`font-display text-base sm:text-lg font-bold tracking-tight ${
                        cellDark ? 'text-white' : 'text-neutral-950'
                      }`}
                    >
                      {item.title}
                    </h3>
                  )}
                  {item.body.trim() && (
                    <RichMarkdown
                      content={item.body}
                      fontSize={item.fontSize}
                      onDark={cellDark}
                      compact
                    />
                  )}
                  {item.imagePosition === 'bottom' && imageEl && (
                    <div className="pt-1">{imageEl}</div>
                  )}
                </div>

                {item.buttonLabel.trim() && (
                  <div
                    className={`pt-1 flex ${
                      item.textAlign === 'center'
                        ? 'justify-center'
                        : item.textAlign === 'right'
                          ? 'justify-end'
                          : 'justify-start'
                    }`}
                  >
                    {isInternal ? (
                      <Link
                        to={safeBtnUrl}
                        className={`inline-flex items-center gap-1.5 text-xs font-display font-semibold transition-colors ${
                          cellDark
                            ? 'text-[#a78bfa] hover:text-[#f58a4f]'
                            : 'text-[#7c3aed] hover:text-[#f58a4f]'
                        }`}
                      >
                        <span>{item.buttonLabel}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    ) : (
                      <a
                        href={safeBtnUrl}
                        target={isExternal ? '_blank' : undefined}
                        rel={isExternal ? 'noopener noreferrer' : undefined}
                        className={`inline-flex items-center gap-1.5 text-xs font-display font-semibold transition-colors ${
                          cellDark
                            ? 'text-[#a78bfa] hover:text-[#f58a4f]'
                            : 'text-[#7c3aed] hover:text-[#f58a4f]'
                        }`}
                      >
                        <span>{item.buttonLabel}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (block.type === 'faq') {
    const headingId = block.heading.trim() ? nextHeadingId(block.heading.trim()) : undefined;
    return (
      <div key={block.id} style={wrapperStyle} className={borderClass}>
        <FaqAccordionBlockView
          block={block}
          headingId={headingId}
          darkBg={darkBg}
          customText={Boolean(customText)}
          alignClass={alignClass}
        />
      </div>
    );
  }

  if (block.type === 'table') {
    const headingId = block.heading.trim() ? nextHeadingId(block.heading.trim()) : undefined;
    const outerHeadingColor = customText ? '' : darkBg ? 'text-white' : 'text-neutral-950';
    const subColor = customText ? 'opacity-80' : darkBg ? 'text-neutral-300' : 'text-neutral-600';

    const renderTableCellContent = (rawCell: string, isHighlighted: boolean) => {
      const val = (rawCell || '').trim();
      const lower = val.toLowerCase();
      if (lower === 'yes' || lower === 'true' || lower === 'check' || val === '✓' || val === '✔') {
        return (
          <span
            className={`inline-flex items-center justify-center w-6 h-6 rounded-full ${
              isHighlighted
                ? 'bg-[#7c3aed] text-white'
                : darkBg
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-emerald-100 text-emerald-700'
            }`}
            aria-label="Yes"
          >
            <Check className="w-3.5 h-3.5" />
          </span>
        );
      }
      if (lower === 'no' || lower === 'false' || val === '×' || val === '✕') {
        return (
          <span
            className={`inline-flex items-center justify-center w-6 h-6 rounded-full ${
              darkBg ? 'bg-white/10 text-neutral-400' : 'bg-neutral-100 text-neutral-400'
            }`}
            aria-label="No"
          >
            <Minus className="w-3.5 h-3.5" />
          </span>
        );
      }
      return <span>{renderInline(val, darkBg)}</span>;
    };

    return (
      <div key={block.id} style={wrapperStyle} className={borderClass}>
        {block.heading.trim() && (
          <h2
            id={headingId}
            className={`scroll-mt-24 font-display text-xl sm:text-2xl font-bold tracking-tight mb-2 ${outerHeadingColor} ${alignClass}`}
          >
            {block.heading}
          </h2>
        )}
        {block.caption.trim() && (
          <p className={`text-sm mb-4 ${subColor} ${alignClass}`}>{block.caption}</p>
        )}
        <div
          className={`overflow-x-auto rounded-2xl border ${
            darkBg ? 'border-white/15 bg-white/[0.03]' : 'border-neutral-200 bg-white'
          }`}
        >
          <table className="w-full text-left border-collapse min-w-[480px]">
            <thead>
              <tr
                className={
                  darkBg
                    ? 'border-b border-white/15 bg-white/[0.06]'
                    : 'border-b border-neutral-200 bg-neutral-50/90'
                }
              >
                {block.columns.map((col, cIdx) => (
                  <th
                    key={col.id}
                    scope="col"
                    className={`${block.compact ? 'px-3.5 py-2.5 text-xs' : 'px-4 py-3.5 text-xs sm:text-sm'} font-display font-bold tracking-tight ${
                      col.highlight
                        ? darkBg
                          ? 'bg-[#7c3aed]/25 text-white'
                          : 'bg-[#f5f3ff] text-[#6d28d9]'
                        : darkBg
                          ? 'text-white'
                          : 'text-neutral-950'
                    } ${cIdx === 0 ? 'w-[34%]' : ''}`}
                  >
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className={darkBg ? 'divide-y divide-white/10' : 'divide-y divide-neutral-200/80'}>
              {block.rows.map((row, rIdx) => (
                <tr
                  key={row.id}
                  className={
                    block.striped && rIdx % 2 === 1
                      ? darkBg
                        ? 'bg-white/[0.02]'
                        : 'bg-neutral-50/50'
                      : undefined
                  }
                >
                  {block.columns.map((col, cIdx) => (
                    <td
                      key={col.id}
                      className={`${block.compact ? 'px-3.5 py-2 text-xs' : 'px-4 py-3 text-sm'} align-middle ${
                        cIdx === 0
                          ? `font-semibold ${darkBg ? 'text-white' : 'text-neutral-900'}`
                          : darkBg
                            ? 'text-neutral-200'
                            : 'text-neutral-700'
                      } ${
                        col.highlight
                          ? darkBg
                            ? 'bg-[#7c3aed]/10'
                            : 'bg-[#f5f3ff]/55'
                          : ''
                      }`}
                    >
                      {renderTableCellContent(row.cells[cIdx] ?? '', Boolean(col.highlight))}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (block.type === 'gallery') {
    const headingId = block.heading.trim() ? nextHeadingId(block.heading.trim()) : undefined;
    return (
      <div key={block.id} style={wrapperStyle} className={borderClass}>
        <GalleryBlockView
          block={block}
          headingId={headingId}
          darkBg={darkBg}
          customText={Boolean(customText)}
          alignClass={alignClass}
          preview={preview}
        />
      </div>
    );
  }

  if (block.type === 'ad') {
    return (
      <div key={block.id} style={wrapperStyle} className={borderClass}>
        <AdBlockView block={block} preview={preview} forceSandbox={preview} />
      </div>
    );
  }

  // Divider / Spacer
  return (
    <div
      key={block.id}
      style={{
        ...wrapperStyle,
        height: `${block.height}px`,
      }}
      className="flex items-center justify-center"
    >
      {block.variant === 'line' && (
        <div className={`w-full h-px ${darkBg ? 'bg-white/15' : 'bg-neutral-200'}`} />
      )}
      {block.variant === 'dots' && (
        <div className="flex items-center gap-2 text-neutral-400 text-sm tracking-widest" aria-hidden="true">
          <span>•</span>
          <span>•</span>
          <span>•</span>
        </div>
      )}
    </div>
  );
}

function FaqAccordionBlockView({
  block,
  headingId,
  darkBg,
  customText,
  alignClass,
}: {
  block: FaqPostBlock;
  headingId?: string;
  darkBg: boolean;
  customText: boolean;
  alignClass: string;
}) {
  const [openIds, setOpenIds] = useState<string[]>(() =>
    block.items.filter((it) => it.defaultOpen).map((it) => it.id),
  );

  const toggleItem = (itemId: string) => {
    setOpenIds((prev) => {
      const isOpen = prev.includes(itemId);
      if (block.allowMultiple) {
        return isOpen ? prev.filter((id) => id !== itemId) : [...prev, itemId];
      }
      return isOpen ? [] : [itemId];
    });
  };

  const hasCustomWrapperBg = Boolean(block.style.bgColor) && block.style.bgColor !== 'transparent';
  const headingColor = customText ? '' : darkBg ? 'text-white' : 'text-neutral-950';
  const subColor = customText ? 'opacity-80' : darkBg ? 'text-neutral-300' : 'text-neutral-600';

  return (
    <section
      aria-label={block.heading.trim() || 'Frequently Asked Questions'}
      className={
        hasCustomWrapperBg
          ? 'space-y-4'
          : 'rounded-2xl border border-neutral-200 bg-neutral-50/60 p-5 sm:p-7 space-y-4'
      }
    >
      {block.heading.trim() && (
        <h2
          id={headingId}
          className={`scroll-mt-24 font-display text-xl sm:text-2xl font-bold ${headingColor} ${alignClass}`}
        >
          {block.heading}
        </h2>
      )}
      {block.description.trim() && (
        <p className={`text-sm -mt-2 ${subColor} ${alignClass}`}>{block.description}</p>
      )}
      <div className="space-y-3 text-left">
        {block.items.map((item) => {
          const isOpen = openIds.includes(item.id);
          const triggerId = `faq-trigger-${block.id}-${item.id}`;
          const panelId = `faq-panel-${block.id}-${item.id}`;
          return (
            <div
              key={item.id}
              className={`rounded-xl border overflow-hidden transition-colors motion-reduce:transition-none ${
                darkBg
                  ? isOpen
                    ? 'border-[#a78bfa]/50 bg-white/[0.08]'
                    : 'border-white/15 bg-white/[0.04]'
                  : 'border-neutral-200 bg-white'
              }`}
            >
              <button
                id={triggerId}
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => toggleItem(item.id)}
                className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left cursor-pointer"
              >
                <span
                  className={`font-display text-sm font-semibold ${
                    darkBg ? 'text-white' : 'text-neutral-950'
                  }`}
                >
                  {item.question || 'Untitled question'}
                </span>
                <span
                  aria-hidden="true"
                  className={`text-[#7c3aed] text-base leading-none shrink-0 transition-transform duration-200 motion-reduce:transition-none ${
                    isOpen ? 'rotate-45' : ''
                  }`}
                >
                  +
                </span>
              </button>
              <div
                id={panelId}
                role="region"
                aria-labelledby={triggerId}
                aria-hidden={!isOpen}
                className={`grid transition-[grid-template-rows,opacity] duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
                  isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                }`}
              >
                <div className="overflow-hidden">
                  {item.answer.trim() && (
                    <div className={`px-4 pb-3 -mt-1 text-sm leading-relaxed ${darkBg ? 'text-neutral-200' : 'text-neutral-600'}`}>
                      <RichMarkdown content={item.answer} fontSize="sm" onDark={darkBg} compact />
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function GalleryBlockView({
  block,
  headingId,
  darkBg,
  customText,
  alignClass,
  preview,
}: {
  block: GalleryPostBlock;
  headingId?: string;
  darkBg: boolean;
  customText: boolean;
  alignClass: string;
  preview: boolean;
}) {
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const validItems = block.items.filter((it) => Boolean(it.imageUrl?.trim()));

  useEffect(() => {
    if (lightboxIdx === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIdx(null);
      if (e.key === 'ArrowRight' && validItems.length > 1) {
        setLightboxIdx((prev) => (prev === null ? null : (prev + 1) % validItems.length));
      }
      if (e.key === 'ArrowLeft' && validItems.length > 1) {
        setLightboxIdx((prev) =>
          prev === null ? null : (prev - 1 + validItems.length) % validItems.length,
        );
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIdx, validItems.length]);

  const colsClass =
    block.columns === 2
      ? 'grid-cols-1 sm:grid-cols-2'
      : block.columns === 4
        ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4'
        : 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3';

  const aspectClass =
    block.aspect === 'square'
      ? 'aspect-square'
      : block.aspect === 'landscape'
        ? 'aspect-[16/10]'
        : block.aspect === 'portrait'
          ? 'aspect-[3/4]'
          : '';

  const headingColor = customText ? '' : darkBg ? 'text-white' : 'text-neutral-950';
  const activeItem = lightboxIdx !== null ? validItems[lightboxIdx] || null : null;

  return (
    <div>
      {block.heading.trim() && (
        <h2
          id={headingId}
          className={`scroll-mt-24 font-display text-xl sm:text-2xl font-bold tracking-tight mb-4 ${headingColor} ${alignClass}`}
        >
          {block.heading}
        </h2>
      )}
      {validItems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-neutral-300 py-8 text-center text-xs text-neutral-500">
          Add images to populate this gallery.
        </div>
      ) : (
        <div style={{ gap: `${block.gap}px` }} className={`grid ${colsClass}`}>
          {validItems.map((item, idx) => {
            const canZoom = block.enableLightbox && !preview;
            return (
              <figure key={item.id} className="m-0 flex flex-col">
                <button
                  type="button"
                  disabled={!canZoom}
                  onClick={() => {
                    if (canZoom) setLightboxIdx(idx);
                  }}
                  style={{ borderRadius: `${block.rounded}px` }}
                  className={`group relative overflow-hidden border ${
                    darkBg ? 'border-white/15 bg-white/5' : 'border-neutral-200/80 bg-neutral-100'
                  } ${canZoom ? 'cursor-zoom-in' : 'cursor-default'} text-left block w-full`}
                >
                  <ResilientImage
                    src={item.imageUrl}
                    alt={item.alt || item.caption || 'Gallery image'}
                    width={800}
                    height={600}
                    className={`w-full ${aspectClass} ${
                      aspectClass ? 'object-cover' : 'h-auto object-contain'
                    } block transition-transform duration-300 ${
                      canZoom ? 'group-hover:scale-[1.03]' : ''
                    }`}
                    fallbackClassName={`w-full ${aspectClass || 'aspect-[16/10]'}`}
                  />
                </button>
                {item.caption.trim() && (
                  <figcaption
                    className={`mt-1.5 text-xs leading-snug ${
                      darkBg ? 'text-neutral-300' : 'text-neutral-500'
                    }`}
                  >
                    {item.caption}
                  </figcaption>
                )}
              </figure>
            );
          })}
        </div>
      )}

      {activeItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeItem.alt || 'Gallery image preview'}
          onClick={() => setLightboxIdx(null)}
          className="fixed inset-0 z-50 bg-neutral-950/88 backdrop-blur-xs flex items-center justify-center p-4 sm:p-8"
        >
          <button
            type="button"
            onClick={() => setLightboxIdx(null)}
            aria-label="Close lightbox"
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          {validItems.length > 1 && (
            <>
              <button
                type="button"
                aria-label="Previous image"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIdx((prev) =>
                    prev === null ? null : (prev - 1 + validItems.length) % validItems.length,
                  );
                }}
                className="absolute left-3 sm:left-6 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                aria-label="Next image"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIdx((prev) =>
                    prev === null ? null : (prev + 1) % validItems.length,
                  );
                }}
                className="absolute right-3 sm:right-6 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}

          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-5xl w-full flex flex-col items-center gap-3"
          >
            <ResilientImage
              src={activeItem.imageUrl}
              alt={activeItem.alt || activeItem.caption || 'Expanded gallery image'}
              width={1200}
              height={800}
              loading="eager"
              className="max-h-[78vh] w-auto max-w-full rounded-2xl object-contain shadow-2xl"
              fallbackClassName="w-96 h-64 rounded-2xl"
            />
            {(activeItem.caption.trim() || validItems.length > 1) && (
              <div className="text-center text-xs sm:text-sm text-neutral-200 max-w-xl">
                {activeItem.caption.trim()}
                {validItems.length > 1 && (
                  <span className="ml-2 font-mono text-xs text-neutral-400">
                    ({(lightboxIdx || 0) + 1}/{validItems.length})
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function PostBlocksView({ doc, preview = false }: { doc: PostDocumentV2; preview?: boolean }) {
  const nextHeadingId = createHeadingIdFactory();
  const adsEnabled = doc.meta?.showAds !== false;
  const visibleBlocks = doc.blocks.filter(
    (block) => !block.hidden && (adsEnabled || block.type !== 'ad'),
  );
  return (
    <div
      style={{ gap: `${doc.pageStyle.blockGap}px` }}
      className="flex flex-col w-full min-w-0 break-words"
    >
      {visibleBlocks.map((block) => renderPostBlock(block, nextHeadingId, preview))}
    </div>
  );
}

function looksLikeHtml(content: string): boolean {
  const trimmed = content.trim();
  if (!trimmed) return false;
  if (/^<[a-zA-Z][\w:-]*(\s|>|\/)/.test(trimmed)) return true;
  return /<\/(?:div|p|h[1-6]|ul|ol|li|table|section|article|header|footer|blockquote|pre)\s*>/i.test(
    trimmed,
  );
}

export function RichContent({ content }: { content: string }) {
  const doc = parsePostDocument(content);
  if (doc) {
    return <PostBlocksView doc={doc} />;
  }
  if (looksLikeHtml(content)) {
    return (
      <div className="rich-html min-w-0 break-words">
        {renderSafeHtmlToReact(content)}
      </div>
    );
  }
  return <RichMarkdown content={content} />;
}
