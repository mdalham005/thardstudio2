import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, Copy, Sparkles, Terminal } from 'lucide-react';
import { CODE_LANGUAGE_OPTIONS, type CodeLanguage } from '../lib/postBlocks.ts';

type TokenKind =
  | 'plain'
  | 'comment'
  | 'string'
  | 'keyword'
  | 'number'
  | 'tag'
  | 'attr'
  | 'type'
  | 'var'
  | 'fn'
  | 'punct';

interface CodeToken {
  kind: TokenKind;
  value: string;
}

const TOKEN_CLASSES: Record<TokenKind, string> = {
  plain: 'text-[#e6edf3]',
  comment: 'text-[#8b949e] italic',
  string: 'text-[#a5d6ff]',
  keyword: 'text-[#ff7b72] font-medium',
  number: 'text-[#79c0ff]',
  tag: 'text-[#7ee787]',
  attr: 'text-[#d2a8ff]',
  type: 'text-[#ffa657]',
  var: 'text-[#f2cc60]',
  fn: 'text-[#d2a8ff]',
  punct: 'text-[#c9d1d9]',
};

const KEYWORDS: Record<string, Set<string>> = {
  dart: new Set([
    'abstract', 'as', 'assert', 'async', 'await', 'break', 'case', 'catch', 'class', 'const',
    'continue', 'default', 'do', 'else', 'enum', 'extends', 'extension', 'factory', 'false',
    'final', 'finally', 'for', 'get', 'if', 'implements', 'import', 'in', 'is', 'late', 'library',
    'mixin', 'new', 'null', 'on', 'override', 'part', 'required', 'rethrow', 'return', 'sealed',
    'set', 'static', 'super', 'switch', 'this', 'throw', 'true', 'try', 'typedef', 'var', 'void',
    'while', 'with', 'yield',
  ]),
  javascript: new Set([
    'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue', 'default', 'delete',
    'do', 'else', 'export', 'extends', 'false', 'finally', 'for', 'from', 'function', 'if',
    'import', 'in', 'instanceof', 'let', 'new', 'null', 'of', 'return', 'static', 'super',
    'switch', 'this', 'throw', 'true', 'try', 'typeof', 'undefined', 'var', 'void', 'while',
    'yield',
  ]),
  typescript: new Set([
    'abstract', 'any', 'as', 'async', 'await', 'boolean', 'break', 'case', 'catch', 'class',
    'const', 'continue', 'declare', 'default', 'delete', 'do', 'else', 'enum', 'export',
    'extends', 'false', 'finally', 'for', 'from', 'function', 'if', 'implements', 'import', 'in',
    'instanceof', 'interface', 'keyof', 'let', 'never', 'new', 'null', 'number', 'of', 'private',
    'protected', 'public', 'readonly', 'return', 'static', 'string', 'super', 'switch', 'this',
    'throw', 'true', 'try', 'type', 'typeof', 'undefined', 'unknown', 'var', 'void', 'while',
    'yield',
  ]),
  python: new Set([
    'and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue', 'def', 'del', 'elif',
    'else', 'except', 'False', 'finally', 'for', 'from', 'global', 'if', 'import', 'in', 'is',
    'lambda', 'None', 'nonlocal', 'not', 'or', 'pass', 'raise', 'return', 'True', 'try', 'while',
    'with', 'yield',
  ]),
  php: new Set([
    'abstract', 'array', 'as', 'break', 'case', 'catch', 'class', 'const', 'continue', 'default',
    'echo', 'else', 'elseif', 'empty', 'enum', 'extends', 'false', 'final', 'finally', 'fn',
    'for', 'foreach', 'function', 'if', 'implements', 'include', 'interface', 'isset', 'match',
    'namespace', 'new', 'null', 'private', 'protected', 'public', 'readonly', 'require', 'return',
    'self', 'static', 'switch', 'throw', 'trait', 'true', 'try', 'use', 'var', 'while',
  ]),
  java: new Set([
    'abstract', 'boolean', 'break', 'byte', 'case', 'catch', 'char', 'class', 'continue',
    'default', 'do', 'double', 'else', 'enum', 'extends', 'false', 'final', 'finally', 'float',
    'for', 'if', 'implements', 'import', 'instanceof', 'int', 'interface', 'long', 'new', 'null',
    'package', 'private', 'protected', 'public', 'record', 'return', 'short', 'static', 'super',
    'switch', 'this', 'throw', 'throws', 'true', 'try', 'var', 'void', 'while',
  ]),
  kotlin: new Set([
    'abstract', 'as', 'break', 'by', 'catch', 'class', 'companion', 'const', 'continue', 'data',
    'do', 'else', 'enum', 'false', 'finally', 'for', 'fun', 'get', 'if', 'import', 'in',
    'interface', 'internal', 'is', 'lateinit', 'null', 'object', 'open', 'override', 'package',
    'private', 'protected', 'public', 'return', 'sealed', 'set', 'super', 'suspend', 'this',
    'throw', 'true', 'try', 'val', 'var', 'when', 'while',
  ]),
  sql: new Set([
    'SELECT', 'FROM', 'WHERE', 'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE', 'CREATE',
    'TABLE', 'ALTER', 'DROP', 'INDEX', 'JOIN', 'INNER', 'LEFT', 'RIGHT', 'OUTER', 'ON', 'AS',
    'AND', 'OR', 'NOT', 'NULL', 'IS', 'IN', 'LIKE', 'ORDER', 'BY', 'GROUP', 'HAVING', 'LIMIT',
    'OFFSET', 'DISTINCT', 'UNION', 'ALL', 'ASC', 'DESC', 'PRIMARY', 'KEY', 'FOREIGN',
    'REFERENCES', 'DEFAULT', 'TRUE', 'FALSE', 'COUNT', 'SUM', 'AVG', 'MIN', 'MAX', 'CASE', 'WHEN',
    'THEN', 'ELSE', 'END', 'EXISTS', 'WITH',
  ]),
  bash: new Set([
    'if', 'then', 'else', 'elif', 'fi', 'for', 'in', 'do', 'done', 'while', 'case', 'esac',
    'function', 'return', 'exit', 'export', 'local', 'readonly', 'source', 'echo', 'cd', 'ls',
    'mkdir', 'rm', 'cp', 'mv', 'grep', 'sed', 'awk', 'curl', 'npm', 'npx', 'git', 'docker',
    'sudo', 'true', 'false',
  ]),
  yaml: new Set(['true', 'false', 'null', 'yes', 'no']),
  json: new Set(['true', 'false', 'null']),
};

function tokenizeLines(code: string, language: CodeLanguage): CodeToken[][] {
  const lines = String(code ?? '').replace(/\r\n/g, '\n').split('\n');
  if (language === 'plaintext') {
    return lines.map((line) => [{ kind: 'plain', value: line }]);
  }

  const isMarkup = language === 'html' || language === 'xml';
  const isHashComment = language === 'python' || language === 'bash' || language === 'yaml' || language === 'php';
  const isSlashComment =
    language === 'dart' ||
    language === 'javascript' ||
    language === 'typescript' ||
    language === 'php' ||
    language === 'java' ||
    language === 'kotlin' ||
    language === 'css';
  const isSql = language === 'sql';
  const isCss = language === 'css';
  const isJson = language === 'json';
  const isYaml = language === 'yaml';
  const kwSet = KEYWORDS[language] || null;

  let inBlockComment = false;
  let inHtmlComment = false;

  return lines.map((line) => {
    const tokens: CodeToken[] = [];
    let i = 0;

    while (i < line.length) {
      // Ongoing HTML comment
      if (inHtmlComment) {
        const end = line.indexOf('-->', i);
        if (end === -1) {
          tokens.push({ kind: 'comment', value: line.slice(i) });
          i = line.length;
        } else {
          tokens.push({ kind: 'comment', value: line.slice(i, end + 3) });
          i = end + 3;
          inHtmlComment = false;
        }
        continue;
      }

      // Ongoing /* ... */ block comment
      if (inBlockComment) {
        const end = line.indexOf('*/', i);
        if (end === -1) {
          tokens.push({ kind: 'comment', value: line.slice(i) });
          i = line.length;
        } else {
          tokens.push({ kind: 'comment', value: line.slice(i, end + 2) });
          i = end + 2;
          inBlockComment = false;
        }
        continue;
      }

      const ch = line[i];
      const next = line[i + 1] || '';

      // Markup comments & tags
      if (isMarkup) {
        if (line.startsWith('<!--', i)) {
          const end = line.indexOf('-->', i + 4);
          if (end === -1) {
            tokens.push({ kind: 'comment', value: line.slice(i) });
            inHtmlComment = true;
            i = line.length;
          } else {
            tokens.push({ kind: 'comment', value: line.slice(i, end + 3) });
            i = end + 3;
          }
          continue;
        }
        if (ch === '<') {
          const tagMatch = /^<\/?[A-Za-z][\w:-]*/.exec(line.slice(i));
          if (tagMatch) {
            tokens.push({ kind: 'tag', value: tagMatch[0] });
            i += tagMatch[0].length;
            continue;
          }
        }
        if (ch === '>' || (ch === '/' && next === '>')) {
          const close = ch === '/' ? '/>' : '>';
          tokens.push({ kind: 'tag', value: close });
          i += close.length;
          continue;
        }
      }

      // Single-line comments
      if (isSlashComment && ch === '/' && next === '/') {
        tokens.push({ kind: 'comment', value: line.slice(i) });
        break;
      }
      if (isSlashComment && ch === '/' && next === '*') {
        const end = line.indexOf('*/', i + 2);
        if (end === -1) {
          tokens.push({ kind: 'comment', value: line.slice(i) });
          inBlockComment = true;
          break;
        }
        tokens.push({ kind: 'comment', value: line.slice(i, end + 2) });
        i = end + 2;
        continue;
      }
      if (isHashComment && ch === '#') {
        tokens.push({ kind: 'comment', value: line.slice(i) });
        break;
      }
      if (isSql && ch === '-' && next === '-') {
        tokens.push({ kind: 'comment', value: line.slice(i) });
        break;
      }

      // Strings
      if (ch === '"' || ch === "'" || (!isSql && !isMarkup && !isJson && ch === '`')) {
        let j = i + 1;
        while (j < line.length) {
          if (line[j] === '\\' && j + 1 < line.length) {
            j += 2;
            continue;
          }
          if (line[j] === ch) {
            j++;
            break;
          }
          j++;
        }
        const rawStr = line.slice(i, j);
        // JSON object key highlighting
        if (isJson && /^\s*:/.test(line.slice(j))) {
          tokens.push({ kind: 'attr', value: rawStr });
        } else {
          tokens.push({ kind: 'string', value: rawStr });
        }
        i = j;
        continue;
      }

      // PHP/Bash variables ($name)
      if ((language === 'php' || language === 'bash') && ch === '$') {
        const varMatch = /^\$[A-Za-z_]\w*/.exec(line.slice(i));
        if (varMatch) {
          tokens.push({ kind: 'var', value: varMatch[0] });
          i += varMatch[0].length;
          continue;
        }
      }

      // Annotations / decorators (@override, @Composable)
      if ((language === 'dart' || language === 'java' || language === 'kotlin' || language === 'python') && ch === '@') {
        const annMatch = /^@[A-Za-z_][\w.]*/.exec(line.slice(i));
        if (annMatch) {
          tokens.push({ kind: 'attr', value: annMatch[0] });
          i += annMatch[0].length;
          continue;
        }
      }

      // CSS selectors/properties/colors
      if (isCss) {
        if (ch === '#' && /^#[0-9a-fA-F]{3,8}\b/.test(line.slice(i))) {
          const hex = /^#[0-9a-fA-F]{3,8}/.exec(line.slice(i))![0];
          tokens.push({ kind: 'number', value: hex });
          i += hex.length;
          continue;
        }
        const propMatch = /^[a-z-]+(?=\s*:)/.exec(line.slice(i));
        if (propMatch && (i === 0 || /[\s{;]/.test(line[i - 1]))) {
          tokens.push({ kind: 'attr', value: propMatch[0] });
          i += propMatch[0].length;
          continue;
        }
      }

      // YAML keys
      if (isYaml && i === line.search(/\S/)) {
        const yamlKey = /^[A-Za-z0-9_.-]+(?=\s*:)/.exec(line.slice(i));
        if (yamlKey) {
          tokens.push({ kind: 'attr', value: yamlKey[0] });
          i += yamlKey[0].length;
          continue;
        }
      }

      // Numbers
      if (/[0-9]/.test(ch) && (i === 0 || !/[A-Za-z0-9_]/.test(line[i - 1]))) {
        const numMatch = /^(?:0x[0-9a-fA-F]+|\d+(?:\.\d+)?(?:px|rem|em|%|ms|s)?)/.exec(
          line.slice(i),
        );
        if (numMatch) {
          tokens.push({ kind: 'number', value: numMatch[0] });
          i += numMatch[0].length;
          continue;
        }
      }

      // Identifiers / Keywords / Markup attrs / Function calls / Types
      if (/[A-Za-z_]/.test(ch)) {
        const idMatch = /^[A-Za-z_][\w-]*/.exec(line.slice(i));
        if (idMatch) {
          const word = idMatch[0];
          const afterIdx = i + word.length;
          if (isMarkup && /^\s*=/.test(line.slice(afterIdx))) {
            tokens.push({ kind: 'attr', value: word });
          } else if (kwSet && (isSql ? kwSet.has(word.toUpperCase()) : kwSet.has(word))) {
            tokens.push({ kind: 'keyword', value: word });
          } else if (/^[A-Z][A-Za-z0-9_]*$/.test(word) && !isSql) {
            tokens.push({ kind: 'type', value: word });
          } else if (!isMarkup && line[afterIdx] === '(') {
            tokens.push({ kind: 'fn', value: word });
          } else {
            tokens.push({ kind: 'plain', value: word });
          }
          i = afterIdx;
          continue;
        }
      }

      // Punctuation / Whitespace
      tokens.push({ kind: /\s/.test(ch) ? 'plain' : 'punct', value: ch });
      i++;
    }

    return tokens;
  });
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  const payload = String(text ?? '');
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(payload);
      return true;
    }
  } catch {
    // Fall through to legacy textarea copy (works in iframes / restricted contexts)
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = payload;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, payload.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function useCopyState(text: string) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'error'>('idle');
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(text);
    setStatus(ok ? 'copied' : 'error');
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setStatus('idle');
      timerRef.current = null;
    }, 2000);
  };

  return { status, handleCopy };
}

export function getLanguageLabel(lang: CodeLanguage): string {
  return CODE_LANGUAGE_OPTIONS.find((opt) => opt.value === lang)?.label || lang;
}

export function CodeBlockView({
  language,
  code,
  title,
  showLineNumbers = true,
}: {
  language: CodeLanguage;
  code: string;
  title?: string;
  showLineNumbers?: boolean;
}) {
  const { status, handleCopy } = useCopyState(code);
  const tokenizedLines = useMemo(() => tokenizeLines(code, language), [code, language]);
  const langLabel = getLanguageLabel(language);

  return (
    <div className="rounded-2xl overflow-hidden border border-neutral-800 bg-[#0d1117] text-[#e6edf3] shadow-sm min-w-0">
      <div className="px-4 py-2.5 bg-[#161b22] border-b border-neutral-800 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Terminal className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
          <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-neutral-300 shrink-0">
            {langLabel}
          </span>
          {title && title.trim() && (
            <>
              <span className="text-neutral-600 shrink-0" aria-hidden="true">
                ·
              </span>
              <span className="text-xs text-neutral-400 truncate font-mono">{title.trim()}</span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => void handleCopy()}
          aria-label={status === 'copied' ? 'Code copied' : 'Copy code'}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer shrink-0 ${
            status === 'copied'
              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
              : status === 'error'
                ? 'bg-red-500/20 text-red-300 border border-red-500/40'
                : 'bg-white/10 text-neutral-200 border border-white/10 hover:bg-white/15'
          }`}
        >
          {status === 'copied' ? (
            <>
              <Check className="w-3.5 h-3.5" />
              <span>Copied!</span>
            </>
          ) : status === 'error' ? (
            <>
              <AlertCircle className="w-3.5 h-3.5" />
              <span>Failed</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span>Copy Code</span>
            </>
          )}
        </button>
      </div>

      <div className="overflow-x-auto">
        <pre className="p-4 text-[13px] leading-6 font-mono whitespace-pre min-w-max">
          <code>
            {tokenizedLines.map((lineTokens, lineIdx) => (
              <div key={lineIdx} className="table-row">
                {showLineNumbers && (
                  <span
                    aria-hidden="true"
                    className="table-cell pr-4 text-right text-[#6e7681] select-none w-8 tabular-nums align-top"
                  >
                    {lineIdx + 1}
                  </span>
                )}
                <span className="table-cell">
                  {lineTokens.length === 0 ? (
                    '\n'
                  ) : (
                    lineTokens.map((tok, tokIdx) => (
                      <span key={tokIdx} className={TOKEN_CLASSES[tok.kind]}>
                        {tok.value}
                      </span>
                    ))
                  )}
                </span>
              </div>
            ))}
          </code>
        </pre>
      </div>
    </div>
  );
}

export function PromptBlockView({
  title,
  description,
  prompt,
}: {
  title?: string;
  description?: string;
  prompt: string;
}) {
  const { status, handleCopy } = useCopyState(prompt);

  return (
    <div className="rounded-2xl border border-[#7c3aed]/25 bg-gradient-to-br from-[#f8f6ff] via-white to-[#fff8f4] overflow-hidden shadow-xs min-w-0">
      <div className="px-4 sm:px-5 pt-4 pb-3 flex items-start justify-between gap-3 border-b border-[#7c3aed]/10">
        <div className="min-w-0 space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-widest text-[#6d28d9]">
            <Sparkles className="w-3 h-3" />
            <span>Prompt</span>
          </div>
          {title && title.trim() && (
            <h3 className="font-display text-base font-bold text-neutral-950 leading-snug">
              {title.trim()}
            </h3>
          )}
          {description && description.trim() && (
            <p className="text-xs text-neutral-600 leading-relaxed">{description.trim()}</p>
          )}
        </div>

        <button
          type="button"
          onClick={() => void handleCopy()}
          aria-label={status === 'copied' ? 'Prompt copied' : 'Copy prompt'}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
            status === 'copied'
              ? 'bg-emerald-600 text-white'
              : status === 'error'
                ? 'bg-red-600 text-white'
                : 'bg-neutral-950 text-white hover:bg-neutral-800'
          }`}
        >
          {status === 'copied' ? (
            <>
              <Check className="w-3.5 h-3.5" />
              <span>Copied!</span>
            </>
          ) : status === 'error' ? (
            <>
              <AlertCircle className="w-3.5 h-3.5" />
              <span>Failed</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span>Copy Prompt</span>
            </>
          )}
        </button>
      </div>

      <div className="px-4 sm:px-5 py-4 text-sm sm:text-[15px] leading-relaxed text-neutral-900 whitespace-pre-wrap break-words font-sans">
        {prompt}
      </div>
    </div>
  );
}
