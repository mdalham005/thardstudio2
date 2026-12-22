import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import {
  type BlockSpacingStyle,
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
  const pattern = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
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
        tokens.push(
          <a
            key={key++}
            href={href}
            target={isExternal ? '_blank' : undefined}
            rel={isExternal ? 'noopener noreferrer' : undefined}
            className={`underline underline-offset-4 transition-colors ${
              onDark
                ? 'text-[#a78bfa] hover:text-[#f58a4f]'
                : 'text-[#7c3aed] hover:text-[#f58a4f]'
            }`}
          >
            {m[1]}
          </a>,
        );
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
      if (
        !current ||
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

function renderBlock(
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
      {visibleBlocks.map((block) => renderBlock(block, nextHeadingId, preview))}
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
