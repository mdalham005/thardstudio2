import { useEffect, useId, useRef, useState } from 'react';
import { Check, Copy, Mail, Share2 } from 'lucide-react';
import { isSafeHref } from '../lib/safeUrl.ts';

interface ShareControlProps {
  title: string;
  text?: string;
  url?: string;
  align?: 'left' | 'right';
  label?: string;
  variant?: 'button' | 'text';
}

function getShareUrl(explicitUrl?: string): string {
  if (typeof window === 'undefined') return explicitUrl && isSafeHref(explicitUrl) ? explicitUrl : '';
  if (!explicitUrl) return window.location.href;
  const trimmed = explicitUrl.trim();
  if (!isSafeHref(trimmed) || trimmed.startsWith('#') || trimmed.toLowerCase().startsWith('mailto:')) {
    return window.location.href;
  }
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  try {
    return new URL(trimmed.startsWith('/') ? trimmed : `/${trimmed}`, window.location.origin).toString();
  } catch {
    return window.location.href;
  }
}

export function ShareControl({
  title,
  text,
  url,
  align = 'right',
  label = 'Share',
  variant = 'button',
}: ShareControlProps) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [manualCopyUrl, setManualCopyUrl] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const copyTimerRef = useRef<number | null>(null);
  const menuId = useId();

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!open) return;

    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const shareUrl = getShareUrl(url);
  const cleanText = (text || title).trim();
  const canUseNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleCopyLink = async () => {
    setManualCopyUrl(null);
    if (!navigator.clipboard?.writeText) {
      setManualCopyUrl(shareUrl);
      return;
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopied(false);
        copyTimerRef.current = null;
      }, 2000);
    } catch {
      setManualCopyUrl(shareUrl);
    }
  };

  const handleNativeShare = async () => {
    if (!canUseNativeShare) return;
    try {
      await navigator.share({
        title,
        text: cleanText,
        url: shareUrl,
      });
      setOpen(false);
    } catch {
      // User dismissed or browser blocked system share sheet; keep menu open as fallback
    }
  };

  const encodedUrl = encodeURIComponent(shareUrl);
  const encodedTitle = encodeURIComponent(title);
  const encodedBody = encodeURIComponent(`${title}\n\n${shareUrl}`);

  const shareLinks = [
    {
      name: 'X (Twitter)',
      href: `https://twitter.com/intent/tweet?url=${encodedUrl}&text=${encodedTitle}`,
      icon: (
        <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-current" aria-hidden="true">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      ),
    },
    {
      name: 'LinkedIn',
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
      icon: (
        <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-current" aria-hidden="true">
          <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
        </svg>
      ),
    },
    {
      name: 'WhatsApp',
      href: `https://wa.me/?text=${encodeURIComponent(`${title} ${shareUrl}`)}`,
      icon: (
        <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-current" aria-hidden="true">
          <path d="M12.04 2c-5.46 0-9.91 4.45-9.91 9.91 0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.816 9.816 0 0 0 12.04 2m5.81 13.97c-.24.68-1.41 1.31-1.95 1.39-.5.07-1.13.1-1.82-.11-.42-.13-.96-.31-1.65-.61-2.9-1.25-4.79-4.17-4.94-4.36-.14-.19-1.18-1.57-1.18-3s.75-2.12 1.01-2.41c.26-.29.58-.36.77-.36.19 0 .39 0 .56.01.18.01.42-.07.66.5.24.58.82 2 .89 2.15.07.14.12.31.02.5-.1.19-.14.31-.29.48-.14.17-.31.38-.44.5-.14.14-.29.3-.13.59.17.29.75 1.24 1.61 2 1.11.99 2.04 1.3 2.33 1.44.29.14.46.12.63-.07.17-.19.72-.84.91-1.13.19-.29.39-.24.65-.14.26.1 1.69.8 1.98.94.29.14.48.22.55.34.07.12.07.7-.17 1.38z" />
        </svg>
      ),
    },
  ];

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((prev) => !prev)}
        className={
          variant === 'text'
            ? 'inline-flex items-center gap-1 text-xs font-semibold text-neutral-600 hover:text-[#7c3aed] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7c3aed]/40 rounded-md px-1 py-0.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer'
            : 'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-800 hover:border-neutral-300 hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7c3aed]/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer'
        }
      >
        <Share2 className="w-3.5 h-3.5 text-[#7c3aed]" />
        <span>{label}</span>
      </button>

      {open && (
        <div
          id={menuId}
          role="dialog"
          aria-label="Share options"
          className={`absolute z-50 mt-2 w-60 max-w-[calc(100vw-2rem)] rounded-2xl border border-neutral-200 bg-white p-2 shadow-xl shadow-neutral-950/10 ${
            align === 'left' ? 'left-0' : 'right-0'
          }`}
        >
          <button
            type="button"
            onClick={handleCopyLink}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-neutral-800 hover:bg-neutral-100 transition-colors text-left cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="text-emerald-700">Copied link</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 text-neutral-500 shrink-0" />
                <span>Copy link</span>
              </>
            )}
          </button>

          {manualCopyUrl && (
            <div className="px-2 pb-2 pt-1">
              <input
                type="text"
                readOnly
                value={manualCopyUrl}
                onFocus={(e) => e.currentTarget.select()}
                aria-label="Shareable URL"
                className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-neutral-50 font-mono text-[11px] text-neutral-700 outline-none"
              />
            </div>
          )}

          {canUseNativeShare && (
            <button
              type="button"
              onClick={handleNativeShare}
              className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-neutral-800 hover:bg-neutral-100 transition-colors text-left cursor-pointer"
            >
              <Share2 className="w-4 h-4 text-[#7c3aed] shrink-0" />
              <span>Share via device…</span>
            </button>
          )}

          <div className="my-1.5 border-t border-neutral-100" />

          {shareLinks.map((item) => (
            <a
              key={item.name}
              href={item.href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
              className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium text-neutral-700 hover:bg-neutral-100 hover:text-neutral-950 transition-colors"
            >
              <span className="text-neutral-500 shrink-0">{item.icon}</span>
              <span>{item.name}</span>
            </a>
          ))}

          <a
            href={`mailto:?subject=${encodedTitle}&body=${encodedBody}`}
            onClick={() => setOpen(false)}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium text-neutral-700 hover:bg-neutral-100 hover:text-neutral-950 transition-colors"
          >
            <Mail className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
            <span>Email</span>
          </a>
        </div>
      )}
    </div>
  );
}
