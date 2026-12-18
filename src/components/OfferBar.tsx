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

  return (
    <div className="bg-white border-b border-neutral-100 px-4 sm:px-6 py-2.5">
      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-center text-sm">
        <span className="text-neutral-700">{offer.text}</span>
        {countdown && (
          <span className="font-mono text-xs font-medium text-neutral-500 tabular-nums">
            · Ends in {countdown}
          </span>
        )}
        {isInternalRoute ? (
          <Link
            to={offer.linkHref}
            className="group inline-flex items-center gap-1 font-display font-semibold text-[#7c3aed] hover:text-[#f58a4f] transition-colors whitespace-nowrap shrink-0"
          >
            <span>{offer.linkLabel}</span>
            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform duration-200" />
          </Link>
        ) : (
          <a
            href={offer.linkHref}
            onClick={handleClick}
            className="group inline-flex items-center gap-1 font-display font-semibold text-[#7c3aed] hover:text-[#f58a4f] transition-colors whitespace-nowrap shrink-0"
          >
            <span>{offer.linkLabel}</span>
            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform duration-200" />
          </a>
        )}
      </div>
    </div>
  );
}
