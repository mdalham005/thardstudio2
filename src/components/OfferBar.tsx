import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { OfferSettings } from '../types/cms.ts';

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

export function OfferBar({ offer }: { offer: OfferSettings }) {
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

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (offer.linkHref.startsWith('#')) {
      e.preventDefault();
      if (offer.linkHref.length > 1) {
        try {
          document.querySelector(offer.linkHref)?.scrollIntoView({ behavior: 'smooth' });
        } catch {
          // Ignore invalid selector
        }
      }
    }
  };

  const isInternalRoute = offer.linkHref.startsWith('/') && !offer.linkHref.startsWith('//');

  const ctaClasses =
    'group inline-flex items-center gap-1 font-display text-xs sm:text-sm font-semibold text-[#7c3aed] hover:text-[#f58a4f] transition-colors whitespace-nowrap shrink-0';

  return (
    <div className="w-full bg-[#faf8ff] border-b border-[#ece7f7] px-4 sm:px-6 py-2.5 sm:py-3">
      <div className="max-w-[1400px] mx-auto flex flex-col sm:flex-row sm:flex-wrap items-center justify-center gap-1.5 sm:gap-x-3 sm:gap-y-1 text-center">
        <p className="text-[13px] sm:text-sm font-medium text-neutral-800 leading-snug text-balance max-w-[42ch] sm:max-w-none">
          {offer.text}
        </p>

        {(countdown || offer.linkLabel) && (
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
              <Link to={offer.linkHref} className={ctaClasses}>
                <span>{offer.linkLabel}</span>
                <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform duration-200" />
              </Link>
            ) : (
              <a href={offer.linkHref} onClick={handleClick} className={ctaClasses}>
                <span>{offer.linkLabel}</span>
                <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform duration-200" />
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
