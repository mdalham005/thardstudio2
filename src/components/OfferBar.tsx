import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { optimizeAppIconUrl } from '../lib/imageUrl.ts';
import { resolveOfferDisplay } from '../lib/offerHelpers.ts';
import { isInternalSafePath, toSafeHref } from '../lib/safeUrl.ts';
import type { AppItem, CustomPage, OfferSettings } from '../types/cms.ts';
import { DynamicIcon } from './Icons.tsx';

function formatCountdown(targetIso: string | null): string | null {
  if (!targetIso) return null;
  const diff = new Date(targetIso).getTime() - Date.now();
  if (Number.isNaN(diff) || diff <= 0) return null;

  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const mins = Math.floor((diff / (1000 * 60)) % 60);
  const secs = Math.floor((diff / 1000) % 60);

  const pad = (n: number) => String(n).padStart(2, '0');
  return `${days}d ${pad(hours)}h ${pad(mins)}m ${pad(secs)}s`;
}

export function OfferBar({
  offer,
  apps = [],
  customPages = [],
}: {
  offer: OfferSettings;
  apps?: AppItem[];
  customPages?: CustomPage[];
}) {
  const [countdown, setCountdown] = useState<string | null>(() =>
    formatCountdown(offer.endsAt),
  );

  useEffect(() => {
    setCountdown(formatCountdown(offer.endsAt));
    if (!offer.endsAt) return;
    const id = setInterval(() => {
      setCountdown(formatCountdown(offer.endsAt));
    }, 1000);
    return () => clearInterval(id);
  }, [offer.endsAt]);

  if (!offer.enabled) return null;

  const resolved = resolveOfferDisplay(offer, apps, customPages);
  if (!resolved.text) return null;

  const safeLinkHref = toSafeHref(resolved.linkHref, '#');

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (safeLinkHref.startsWith('#')) {
      e.preventDefault();
      if (safeLinkHref.length > 1) {
        try {
          document.querySelector(safeLinkHref)?.scrollIntoView({ behavior: 'smooth' });
        } catch {
          // Ignore invalid selector
        }
      }
    }
  };

  const isInternalRoute = isInternalSafePath(safeLinkHref);
  const isExternalHttp = /^https?:\/\//i.test(safeLinkHref);

  const ctaClasses =
    'group inline-flex items-center gap-1 font-display text-xs sm:text-sm font-semibold text-[#7c3aed] hover:text-[#f58a4f] transition-colors whitespace-nowrap shrink-0';

  return (
    <div className="w-full bg-[#faf8ff] border-b border-[#ece7f7] px-4 sm:px-6 py-2.5 sm:py-3">
      <div className="max-w-[1400px] mx-auto flex flex-col sm:flex-row sm:flex-wrap items-center justify-center gap-1.5 sm:gap-x-3 sm:gap-y-1 text-center">
        <div className="inline-flex items-center justify-center gap-2 min-w-0">
          {resolved.selectedApp && (
            resolved.selectedApp.iconUrl ? (
              <img
                src={optimizeAppIconUrl(resolved.selectedApp.iconUrl, 48)}
                alt=""
                aria-hidden="true"
                width={20}
                height={20}
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-5 h-5 rounded-md object-cover shrink-0 ring-1 ring-black/[0.06]"
              />
            ) : (
              <span
                aria-hidden="true"
                className="w-5 h-5 rounded-md text-white inline-flex items-center justify-center shrink-0"
                style={{ backgroundColor: resolved.selectedApp.accentColor || '#7c3aed' }}
              >
                <DynamicIcon name={resolved.selectedApp.iconKey} className="w-3 h-3" />
              </span>
            )
          )}
          <p className="text-[13px] sm:text-sm font-medium text-neutral-800 leading-snug text-balance max-w-[42ch] sm:max-w-none">
            {resolved.text}
          </p>
        </div>

        {(countdown || resolved.linkLabel) && (
          <div className="flex items-center justify-center gap-2.5 sm:gap-3 shrink-0">
            {countdown && (
              <>
                <span aria-hidden="true" className="hidden sm:inline-block w-1 h-1 rounded-full bg-neutral-300" />
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] sm:text-xs font-medium text-neutral-600 tabular-nums whitespace-nowrap bg-white border border-[#e5def5] rounded-lg px-2 py-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#f58a4f] shrink-0" aria-hidden="true" />
                  <span>Ends in {countdown}</span>
                </span>
              </>
            )}

            {isInternalRoute ? (
              <Link to={safeLinkHref} className={ctaClasses}>
                <span>{resolved.linkLabel}</span>
                <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform duration-200" />
              </Link>
            ) : (
              <a
                href={safeLinkHref}
                onClick={handleClick}
                target={isExternalHttp ? '_blank' : undefined}
                rel={isExternalHttp ? 'noopener noreferrer' : undefined}
                className={ctaClasses}
              >
                <span>{resolved.linkLabel}</span>
                <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform duration-200" />
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
