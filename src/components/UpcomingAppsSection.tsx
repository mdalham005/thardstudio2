import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, CheckCircle2, ExternalLink, Loader2, Sparkles, Users, X } from 'lucide-react';
import { optimizeAppIconUrl } from '../lib/imageUrl.ts';
import { isSafeHref } from '../lib/safeUrl.ts';
import type { UpcomingAppItem } from '../types/cms.ts';
import { DynamicIcon, PlayStoreIcon } from './Icons.tsx';
import { Reveal } from './Reveal.tsx';

const isSafeLinkHref = isSafeHref;

export function UpcomingAppsSection({
  upcomingApps,
  brandName,
  showUpcoming = true,
  showWaitlist = true,
}: {
  upcomingApps: UpcomingAppItem[];
  brandName: string;
  showUpcoming?: boolean;
  showWaitlist?: boolean;
}) {
  const navigate = useNavigate();
  const [selectedApp, setSelectedApp] = useState<UpcomingAppItem | null>(null);
  const [waitlistEmail, setWaitlistEmail] = useState('');
  const [waitlistName, setWaitlistName] = useState('');
  const [waitlistAppId, setWaitlistAppId] = useState<string>('');
  const [waitlistPlatform, setWaitlistPlatform] = useState<'Android' | 'iOS' | 'Both'>('Android');
  const [waitlistWebsite, setWaitlistWebsite] = useState('');
  const [waitlistSubmitting, setWaitlistSubmitting] = useState(false);
  const [waitlistStatus, setWaitlistStatus] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const handleWaitlistSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setWaitlistStatus(null);
    setWaitlistSubmitting(true);
    try {
      const targetId = waitlistAppId ? Number(waitlistAppId) : null;
      const targetApp = targetId ? upcomingApps.find((u) => u.id === targetId) : null;
      const res = await fetch('/api/public/waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: waitlistEmail,
          name: waitlistName,
          upcomingAppId: targetId,
          appName: targetApp?.name || 'All Upcoming Releases',
          platform: waitlistPlatform,
          website: waitlistWebsite,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not join waitlist');
      setWaitlistStatus({
        type: 'success',
        text: json.message || "You're on the beta waitlist!",
      });
      setWaitlistEmail('');
      setWaitlistName('');
      setWaitlistWebsite('');
    } catch (err) {
      setWaitlistStatus({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to join waitlist',
      });
    } finally {
      setWaitlistSubmitting(false);
    }
  };

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const lastFocusedRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!selectedApp) return;
    lastFocusedRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const getFocusable = () =>
      Array.from(
        dialogRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) || [],
      ).filter((el) => el.offsetParent !== null);

    const focusTimer = window.setTimeout(() => {
      const first = getFocusable()[0];
      if (first) first.focus();
      else dialogRef.current?.focus();
    }, 10);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedApp(null);
        return;
      }
      if (e.key === 'Tab') {
        const items = getFocusable();
        if (items.length === 0) {
          e.preventDefault();
          return;
        }
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
      if (lastFocusedRef.current && document.body.contains(lastFocusedRef.current)) {
        lastFocusedRef.current.focus();
      }
    };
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
      className="w-full py-9 sm:py-11 bg-[#f2f4f8] border-t border-slate-200"
    >
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
        {showUpcoming && upcomingApps.length > 0 && (
        <>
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
              className="w-full rounded-[20px] border border-neutral-200/90 bg-white p-4 sm:p-5 hover:-translate-y-1 hover:border-neutral-300 hover:shadow-[0_14px_34px_-16px_rgba(17,24,39,0.14)] transition-[transform,border-color] duration-200 flex flex-col justify-between gap-4"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    {app.iconUrl ? (
                      <img
                        src={optimizeAppIconUrl(app.iconUrl, 96)}
                        alt=""
                        aria-hidden="true"
                        width={48}
                        height={48}
                        loading="lazy"
                        decoding="async"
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
        </>
        )}

        {/* Beta Tester & Release Waitlist Signup */}
        {showWaitlist && (
        <Reveal delay={showUpcoming && upcomingApps.length > 0 ? 140 : 0}>
          <form
            onSubmit={handleWaitlistSubmit}
            className={`${showUpcoming && upcomingApps.length > 0 ? 'mt-6' : ''} rounded-[22px] border border-neutral-200/90 bg-white p-5 sm:p-6 shadow-xs space-y-4`}
          >
            <input
              type="text"
              name="website"
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              className="hidden"
              value={waitlistWebsite}
              onChange={(e) => setWaitlistWebsite(e.target.value)}
            />
            <div className="space-y-1 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7c3aed]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Early Access &amp; Closed Testing Waitlist</span>
              </div>
              <h3 className="font-display text-lg sm:text-xl font-bold tracking-tight text-neutral-950">
                Get notified when new beta slots open
              </h3>
              <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed">
                Join our tester list to receive closed-track TestFlight or Google Play opt-in invites first.
              </p>
            </div>

            <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
              <input
                type="text"
                value={waitlistName}
                onChange={(e) => setWaitlistName(e.target.value)}
                placeholder="Your name (optional)"
                aria-label="Tester name"
                className="w-full lg:flex-[1.1] min-w-0 px-3.5 py-2.5 rounded-xl border border-neutral-200 bg-neutral-50/70 text-sm text-neutral-950 focus:bg-white focus:border-[#7c3aed] outline-none"
              />
              <input
                type="email"
                required
                value={waitlistEmail}
                onChange={(e) => setWaitlistEmail(e.target.value)}
                placeholder="Tester email (Google Play / Apple ID)"
                aria-label="Tester email"
                className="w-full lg:flex-[1.6] min-w-0 px-3.5 py-2.5 rounded-xl border border-neutral-200 bg-neutral-50/70 text-sm text-neutral-950 focus:bg-white focus:border-[#7c3aed] outline-none"
              />
              <div className="grid grid-cols-1 min-[360px]:grid-cols-2 sm:flex sm:items-center gap-2.5 lg:shrink-0">
                <select
                  value={waitlistAppId}
                  onChange={(e) => setWaitlistAppId(e.target.value)}
                  aria-label="Select upcoming app"
                  className="w-full sm:w-48 px-3 py-2.5 rounded-xl border border-neutral-200 bg-neutral-50/70 text-sm font-medium text-neutral-800 focus:bg-white focus:border-[#7c3aed] outline-none"
                >
                  <option value="">All Upcoming</option>
                  {upcomingApps.map((u) => (
                    <option key={u.id} value={String(u.id)}>
                      {u.name}
                    </option>
                  ))}
                </select>
                <select
                  value={waitlistPlatform}
                  onChange={(e) =>
                    setWaitlistPlatform(e.target.value as 'Android' | 'iOS' | 'Both')
                  }
                  aria-label="Preferred platform"
                  className="w-full sm:w-32 px-3 py-2.5 rounded-xl border border-neutral-200 bg-neutral-50/70 text-sm font-medium text-neutral-800 focus:bg-white focus:border-[#7c3aed] outline-none"
                >
                  <option value="Android">Android</option>
                  <option value="iOS">iOS</option>
                  <option value="Both">Both</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={waitlistSubmitting}
                className="w-full lg:w-auto inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#7c3aed] via-[#c026d3] to-[#f58a4f] text-white text-sm font-display font-semibold hover:opacity-95 disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
              >
                {waitlistSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <span>Join Waitlist</span>
                )}
              </button>
            </div>

            {waitlistStatus && (
              <div
                role="status"
                className={`mt-3.5 flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs ${
                  waitlistStatus.type === 'success'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-red-50 text-red-800 border border-red-200'
                }`}
              >
                {waitlistStatus.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{waitlistStatus.text}</span>
              </div>
            )}
          </form>
        </Reveal>
        )}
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
            ref={dialogRef}
            tabIndex={-1}
            className="animate-modal-pop w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-[24px] bg-white border border-neutral-200 shadow-2xl p-5 space-y-4 focus:outline-none"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                {selectedApp.iconUrl ? (
                  <img
                    src={optimizeAppIconUrl(selectedApp.iconUrl, 96)}
                    alt=""
                    aria-hidden="true"
                    width={48}
                    height={48}
                    decoding="async"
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
