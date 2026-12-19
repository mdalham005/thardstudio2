import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, ExternalLink, Users, X } from 'lucide-react';
import type { UpcomingAppItem } from '../types/cms.ts';
import { DynamicIcon, PlayStoreIcon } from './Icons.tsx';
import { Reveal } from './Reveal.tsx';

function isSafeLinkHref(raw: string): boolean {
  const val = raw.trim();
  if (!val) return false;
  if (
    (val.startsWith('/') && !val.startsWith('//')) ||
    val.startsWith('#') ||
    val.startsWith('mailto:')
  ) {
    return true;
  }
  try {
    const parsed = new URL(val);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function UpcomingAppsSection({
  upcomingApps,
  brandName,
}: {
  upcomingApps: UpcomingAppItem[];
  brandName: string;
}) {
  const navigate = useNavigate();
  const [selectedApp, setSelectedApp] = useState<UpcomingAppItem | null>(null);

  useEffect(() => {
    if (!selectedApp) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedApp(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedApp]);

  const handleFallbackAction = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    const target = href.trim();
    if (target.startsWith('#')) {
      e.preventDefault();
      setSelectedApp(null);
      if (target.length > 1) {
        try {
          document.querySelector(target)?.scrollIntoView({ behavior: 'smooth' });
        } catch {
          // Ignore invalid selector
        }
      }
    } else if (target.startsWith('/') && !target.startsWith('//')) {
      e.preventDefault();
      setSelectedApp(null);
      navigate(target);
    }
  };

  const handleCardCta = (app: UpcomingAppItem) => {
    const hasGroup = isSafeLinkHref(app.googleGroupUrl || '');
    const hasPlay = isSafeLinkHref(app.playStoreUrl || '');

    if (hasGroup || hasPlay) {
      setSelectedApp(app);
      return;
    }

    const fallback = isSafeLinkHref(app.ctaUrl || '') ? app.ctaUrl.trim() : '#contact';
    if (fallback.startsWith('#')) {
      try {
        document.querySelector(fallback)?.scrollIntoView({ behavior: 'smooth' });
      } catch {
        // Ignore invalid selector
      }
    } else if (fallback.startsWith('/') && !fallback.startsWith('//')) {
      navigate(fallback);
    } else {
      setSelectedApp(app);
    }
  };

  return (
    <section
      id="upcoming"
      className="w-full py-9 sm:py-11 bg-neutral-50/70 border-t border-neutral-100"
    >
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
        <Reveal>
        <div className="max-w-2xl mb-6">
        <p className="text-xs font-semibold tracking-wide text-[#7c3aed] mb-1.5">
          In Closed Testing · {brandName} Lab
        </p>
        <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-neutral-950 text-balance">
          Upcoming apps &amp; closed beta builds
        </h2>
        <p className="mt-2.5 text-base text-neutral-600 leading-relaxed">
          Preview what we are building next and request early access while these releases are in closed testing.
        </p>
      </div>
        </Reveal>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {upcomingApps.map((app, idx) => {
          const metaParts = [app.testingStage, app.platform, app.targetRelease]
            .map((p) => p?.trim())
            .filter(Boolean);

          return (
            <Reveal key={app.id} delay={idx * 70} className="flex">
            <article
              className="w-full rounded-[20px] border border-neutral-200/90 bg-white p-4 sm:p-5 hover:-translate-y-1 hover:border-neutral-300 hover:shadow-[0_14px_34px_-16px_rgba(17,24,39,0.14)] transition-all duration-200 flex flex-col justify-between gap-4"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    {app.iconUrl ? (
                      <img
                        src={app.iconUrl}
                        alt={`${app.name} icon`}
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-2xl object-cover shrink-0 ring-1 ring-black/[0.05] shadow-[0_6px_16px_-4px_rgba(17,24,39,0.22)]"
                      />
                    ) : (
                      <span
                        className="w-12 h-12 rounded-2xl text-white inline-flex items-center justify-center shrink-0 ring-1 ring-black/[0.05] shadow-[0_6px_16px_-4px_rgba(17,24,39,0.22)]"
                        style={{ backgroundColor: app.accentColor }}
                      >
                        <DynamicIcon name={app.iconKey} className="w-6 h-6" />
                      </span>
                    )}
                    <div className="min-w-0">
                      <h3 className="font-display text-xl font-bold tracking-tight text-neutral-950 truncate">
                        {app.name}
                      </h3>
                      {metaParts.length > 0 && (
                        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-neutral-500 mt-0.5">
                          {metaParts.map((part, idx) => (
                            <React.Fragment key={`${part}-${idx}`}>
                              {idx > 0 && <span aria-hidden="true">·</span>}
                              <span className={idx === 0 && app.testingStage?.trim() ? 'font-semibold text-[#7c3aed]' : ''}>
                                {part}
                              </span>
                            </React.Fragment>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {app.tagline?.trim() && (
                  <p className="text-sm sm:text-[15px] text-neutral-600 leading-relaxed">
                    {app.tagline}
                  </p>
                )}
              </div>

              {(app.spotsNote?.trim() || app.ctaLabel?.trim()) && (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-neutral-100">
                  {app.spotsNote?.trim() ? (
                    <span className="text-xs text-neutral-500">{app.spotsNote}</span>
                  ) : (
                    <span />
                  )}

                  {app.ctaLabel?.trim() && (
                    <button
                      type="button"
                      onClick={() => handleCardCta(app)}
                      className="group inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>{app.ctaLabel}</span>
                      <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform duration-200" />
                    </button>
                  )}
                </div>
              )}
            </article>
            </Reveal>
          );
        })}
        </div>
      </div>

      {/* Closed Testing Popup Modal with Google Group + Play Store Link Buttons */}
      {selectedApp && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="closed-test-modal-title"
          className="animate-modal-backdrop fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setSelectedApp(null)}
        >
          <div
            className="animate-modal-pop w-full max-w-md rounded-[24px] bg-white border border-neutral-200 shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                {selectedApp.iconUrl ? (
                  <img
                    src={selectedApp.iconUrl}
                    alt={`${selectedApp.name} icon`}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-2xl object-cover shrink-0 ring-1 ring-black/[0.05] shadow-[0_6px_16px_-4px_rgba(17,24,39,0.22)]"
                  />
                ) : (
                  <span
                    className="w-12 h-12 rounded-2xl text-white inline-flex items-center justify-center shrink-0 ring-1 ring-black/[0.05] shadow-[0_6px_16px_-4px_rgba(17,24,39,0.22)]"
                    style={{ backgroundColor: selectedApp.accentColor }}
                  >
                    <DynamicIcon name={selectedApp.iconKey} className="w-6 h-6" />
                  </span>
                )}
                <div className="min-w-0">
                  <h3
                    id="closed-test-modal-title"
                    className="font-display text-lg font-bold tracking-tight text-neutral-950 truncate"
                  >
                    {selectedApp.name}
                  </h3>
                  {(selectedApp.testingStage?.trim() || selectedApp.platform?.trim()) && (
                    <div className="text-xs text-neutral-500 mt-0.5">
                      {selectedApp.testingStage?.trim() && (
                        <span className="font-semibold text-[#7c3aed]">
                          {selectedApp.testingStage}
                        </span>
                      )}
                      {selectedApp.testingStage?.trim() && selectedApp.platform?.trim() && (
                        <span aria-hidden="true"> · </span>
                      )}
                      {selectedApp.platform?.trim() && <span>{selectedApp.platform}</span>}
                    </div>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedApp(null)}
                aria-label="Close popup"
                className="p-2 rounded-xl text-neutral-500 hover:text-neutral-950 hover:bg-neutral-100 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-neutral-600 leading-relaxed">
              {selectedApp.popupNote?.trim() ||
                'First join our Google Group with your Google Play account, then tap the Play Store link to opt in and download the app.'}
            </p>

            <div className="space-y-3">
              {isSafeLinkHref(selectedApp.googleGroupUrl || '') && (
                <a
                  href={selectedApp.googleGroupUrl.trim()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-between gap-3 px-4 py-3.5 rounded-xl bg-neutral-950 text-white text-sm font-semibold hover:bg-neutral-800 transition-colors"
                >
                  <span className="inline-flex items-center gap-2.5 min-w-0">
                    <Users className="w-4 h-4 shrink-0" />
                    <span className="truncate">
                      {selectedApp.googleGroupLabel?.trim() || '1. Join Google Group'}
                    </span>
                  </span>
                  <ExternalLink className="w-4 h-4 shrink-0 opacity-75" />
                </a>
              )}

              {isSafeLinkHref(selectedApp.playStoreUrl || '') && (
                <a
                  href={selectedApp.playStoreUrl.trim()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-between gap-3 px-4 py-3.5 rounded-xl bg-neutral-100 text-neutral-950 border border-neutral-200 text-sm font-semibold hover:bg-neutral-200/70 transition-colors"
                >
                  <span className="inline-flex items-center gap-2.5 min-w-0">
                    <PlayStoreIcon className="w-4 h-4 shrink-0" />
                    <span className="truncate">
                      {selectedApp.playStoreLabel?.trim() || '2. Open Play Store Link'}
                    </span>
                  </span>
                  <ExternalLink className="w-4 h-4 shrink-0 opacity-60" />
                </a>
              )}

              {!isSafeLinkHref(selectedApp.googleGroupUrl || '') &&
                !isSafeLinkHref(selectedApp.playStoreUrl || '') && (() => {
                  const fallbackHref = isSafeLinkHref(selectedApp.ctaUrl || '')
                    ? selectedApp.ctaUrl.trim()
                    : '#contact';
                  const isExternal = /^https?:\/\//i.test(fallbackHref);
                  return (
                    <a
                      href={fallbackHref}
                      target={isExternal ? '_blank' : undefined}
                      rel={isExternal ? 'noopener noreferrer' : undefined}
                      onClick={(e) => {
                        if (!isExternal) handleFallbackAction(e, fallbackHref);
                        else setSelectedApp(null);
                      }}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-neutral-950 text-white text-sm font-semibold"
                    >
                      <span>{selectedApp.ctaLabel?.trim() || 'Request Access'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </a>
                  );
                })()}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
