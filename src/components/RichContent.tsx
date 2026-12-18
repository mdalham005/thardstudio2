import React from 'react';

function isAllowedHref(href: string): boolean {
  const trimmed = href.trim();
  if ((trimmed.startsWith('/') && !trimmed.startsWith('//')) || trimmed.startsWith('#')) {
    return true;
  }
  try {
    const u = new URL(trimmed);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function renderInline(text: string): React.ReactNode[] {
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
        <strong key={key++} className="font-semibold text-neutral-950">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      tokens.push(
        <em key={key++} className="italic text-neutral-800">
          {token.slice(1, -1)}
        </em>,
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      tokens.push(
        <code
          key={key++}
          className="px-1.5 py-0.5 rounded bg-neutral-100 text-neutral-900 font-mono text-[0.875em]"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('[')) {
      const m = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (m && isAllowedHref(m[2])) {
        const isExternal = m[2].startsWith('http');
        tokens.push(
          <a
            key={key++}
            href={m[2]}
            target={isExternal ? '_blank' : undefined}
            rel={isExternal ? 'noopener noreferrer' : undefined}
            className="text-[#7c3aed] underline underline-offset-4 hover:text-[#f58a4f] transition-colors"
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

export function RichContent({ content }: { content: string }) {
  const lines = content.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let blockKey = 0;

  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i++;
      continue;
    }

    // Image ![alt](url)
    const imgMatch = /^!\[([^\]]*)\]\(([^)]+)\)$/.exec(line);
    if (imgMatch && isAllowedHref(imgMatch[2])) {
      blocks.push(
        <figure key={blockKey++} className="my-6 overflow-hidden rounded-2xl border border-neutral-200 bg-neutral-50">
          <img
            src={imgMatch[2]}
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
      blocks.push(
        <h3
          key={blockKey++}
          className="font-display text-xl font-bold tracking-tight text-neutral-950 mt-8 mb-3"
        >
          {renderInline(line.slice(4))}
        </h3>,
      );
      i++;
      continue;
    }

    if (line.startsWith('## ') || line.startsWith('# ')) {
      const text = line.startsWith('## ') ? line.slice(3) : line.slice(2);
      blocks.push(
        <h2
          key={blockKey++}
          className="font-display text-2xl font-bold tracking-tight text-neutral-950 mt-10 mb-4"
        >
          {renderInline(text)}
        </h2>,
      );
      i++;
      continue;
    }

    if (line.startsWith('> ')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('> ')) {
        quoteLines.push(lines[i].trim().slice(2));
        i++;
      }
      blocks.push(
        <blockquote
          key={blockKey++}
          className="my-6 rounded-2xl bg-[#fff0ea] border border-[#f58a4f]/25 px-6 py-4 text-neutral-800 italic leading-relaxed"
        >
          {renderInline(quoteLines.join(' '))}
        </blockquote>,
      );
      continue;
    }

    if (line.startsWith('- ') || line.startsWith('* ')) {
      const items: string[] = [];
      while (
        i < lines.length &&
        (lines[i].trim().startsWith('- ') || lines[i].trim().startsWith('* '))
      ) {
        items.push(lines[i].trim().slice(2));
        i++;
      }
      blocks.push(
        <ul key={blockKey++} className="my-4 space-y-2.5 pl-5 list-disc text-neutral-700 leading-relaxed">
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item)}</li>
          ))}
        </ul>,
      );
      continue;
    }

    if (/^\d+\.\s/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s/, ''));
        i++;
      }
      blocks.push(
        <ol key={blockKey++} className="my-4 space-y-2.5 pl-5 list-decimal text-neutral-700 leading-relaxed">
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    const paraLines: string[] = [];
    while (i < lines.length) {
      const current = lines[i].trim();
      if (
        !current ||
        current.startsWith('# ') ||
        current.startsWith('## ') ||
        current.startsWith('### ') ||
        current.startsWith('> ') ||
        current.startsWith('- ') ||
        current.startsWith('* ') ||
        /^\d+\.\s/.test(current) ||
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
      <p key={blockKey++} className="my-4 text-base text-neutral-700 leading-7">
        {renderInline(paraLines.join(' '))}
      </p>,
    );
  }

  return <div className="max-w-none">{blocks}</div>;
}
