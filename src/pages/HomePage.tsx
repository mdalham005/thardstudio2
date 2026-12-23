import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { trackPublicVisit } from '../lib/trackVisit.ts';
import {
  ArrowRight,
  Check,
  Loader2,
  Send,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import {
  AppsShowcaseSection,
  resolveAppDetailHref,
} from '../components/AppsShowcaseSection.tsx';
import { BlogPostCard } from '../components/BlogPostCard.tsx';
import { HeroSection } from '../components/HeroSection.tsx';
import { HorizontalScrollStrip } from '../components/HorizontalScrollStrip.tsx';
import { DynamicIcon } from '../components/Icons.tsx';
import { OfferBar } from '../components/OfferBar.tsx';
import { PublicPageSkeleton } from '../components/LoadingSkeleton.tsx';
import { Reveal } from '../components/Reveal.tsx';
import { SiteShell } from '../components/SiteShell.tsx';
import { UpcomingAppsSection } from '../components/UpcomingAppsSection.tsx';
import { optimizeAppIconUrl } from '../lib/imageUrl.ts';
import { prefetchRoute } from '../lib/routePrefetch.ts';
import { getPublicSiteData, peekPublicSiteData } from '../lib/publicSiteCache.ts';
import { applySeoHead } from '../lib/seoHead.ts';
import { buildHomeJsonLdGraph } from '../lib/structuredData.ts';
import type { PublicSiteData } from '../types/cms.ts';

function applyHomeSeo(payload: PublicSiteData): void {
  if (!payload.siteSettings) return;
  const desc = payload.siteSettings.seoDescription || payload.siteSettings.description;
  const visibleApps = (payload.apps || []).filter((a) => a.visible !== false);
  applySeoHead({
    title: payload.siteSettings.seoTitle || payload.siteSettings.brandName,
    description: desc,
    image: payload.siteSettings.logoUrl || undefined,
    imageAlt: payload.siteSettings.brandName,
    url: '/',
    type: 'website',
    siteName: payload.siteSettings.brandName,
    jsonLd: buildHomeJsonLdGraph({
      origin: window.location.origin,
      siteName: payload.siteSettings.brandName,
      description: desc,
      logoUrl: payload.siteSettings.logoUrl,
      socialLinks: payload.siteSettings.socialLinksJson || [],
      apps: visibleApps,
      faqItems: payload.faq || [],
      services: payload.services || [],
    }),
  });
}

export function HomePage() {
  const location = useLocation();
  const [initialPayload] = useState<PublicSiteData | null>(() => peekPublicSiteData());
  const [data, setData] = useState<PublicSiteData | null>(initialPayload);
  const [loading, setLoading] = useState(!initialPayload);
  const [error, setError] = useState<string | null>(null);
  const [openFaqId, setOpenFaqId] = useState<number | null>(null);

  // Contact form state
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    if (initialPayload) {
      applyHomeSeo(initialPayload);
    } else {
      getPublicSiteData()
        .then((payload) => {
          if (!active) return;
          setData(payload);
          applyHomeSeo(payload);
        })
        .catch((err) => {
          if (!active) return;
          setError(err instanceof Error ? err.message : 'Something went wrong');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }

    trackPublicVisit('/');

    return () => {
      active = false;
    };
  }, [initialPayload]);

  useEffect(() => {
    if (loading || !data || !location.hash || location.hash.length <= 1) return;
    try {
      const target = document.querySelector(location.hash);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth' });
      }
    } catch {
      // Ignore invalid hash selector
    }
  }, [loading, data, location.hash]);

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitStatus(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/public/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, subject, message, website }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Failed to send message');
      }
      setSubmitStatus({
        type: 'success',
        text: json.message || 'Thank you! We will get back to you soon.',
      });
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
      setWebsite('');
    } catch (err) {
      setSubmitStatus({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not send message',
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <PublicPageSkeleton variant="home" />;
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-white w-full flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-neutral-200 rounded-[24px] p-8 text-center shadow-sm space-y-4">
          <AlertCircle className="w-10 h-10 text-red-500 mx-auto" />
          <h1 className="font-display text-xl font-bold text-neutral-950">
            Unable to load Thard Studio
          </h1>
          <p className="text-sm text-neutral-600">{error || 'Please refresh to try again.'}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-5 py-2.5 rounded-xl bg-neutral-950 text-white text-sm font-medium cursor-pointer"
          >
            Reload page
          </button>
        </div>
      </div>
    );
  }

  const {
    siteSettings,
    heroSettings,
    offerSettings,
    apps,
    upcomingApps = [],
    howWeWork,
    services,
    faq,
    pricingPlans,
    customPages,
    latestPosts,
  } = data;

  const featuredApps = apps.filter((a) => a.featuredInHero);

  return (
    <SiteShell
      siteSettings={siteSettings}
      customPages={customPages}
      apps={apps}
      heroBgHeader={siteSettings.heroVisible !== false}
    >
      {/* 1. Hero Section */}
      {siteSettings.heroVisible !== false && (
        <HeroSection
          hero={heroSettings}
          featuredApps={featuredApps.length ? featuredApps : apps}
          allApps={apps}
          customPages={customPages}
        />
      )}

      {/* 2. Offer Bar */}
      {siteSettings.offerBarVisible !== false && (
        <OfferBar offer={offerSettings} apps={apps} customPages={customPages} />
      )}

      {/* 3. App / Partner Logo Strip */}
      {siteSettings.logoStripVisible !== false && apps.length > 0 && (
        <section aria-label="Our application suite" className="w-full bg-white py-0.5 border-b border-neutral-100">
          <Reveal>
          <div className="max-w-[1400px] mx-auto">
            <HorizontalScrollStrip
              centerWhenFits
              fadeColor="#ffffff"
              innerClassName="gap-x-5 sm:gap-x-7 px-4 sm:px-6 lg:px-8 py-3"
              ariaLabel="Our application suite"
            >
            {apps.map((app) => (
              <Link
                key={app.id}
                to={resolveAppDetailHref(app, customPages)}
                title={app.name || app.slug}
                aria-label={app.name || app.slug}
                draggable={false}
                className="inline-flex items-center justify-center shrink-0 hover:-translate-y-0.5 transition-transform duration-200"
              >
                {app.iconUrl ? (
                  <img
                    src={optimizeAppIconUrl(app.iconUrl, 80)}
                    alt={app.name || app.slug}
                    width={40}
                    height={40}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    decoding="async"
                    draggable={false}
                    className="w-10 h-10 rounded-xl object-cover ring-1 ring-black/[0.06] shadow-[0_6px_14px_-3px_rgba(17,24,39,0.2)] shrink-0"
                  />
                ) : (
                  <span
                    className="w-10 h-10 rounded-xl text-white inline-flex items-center justify-center ring-1 ring-black/[0.06] shadow-[0_6px_14px_-3px_rgba(17,24,39,0.2)] shrink-0"
                    style={{ backgroundColor: app.accentColor }}
                  >
                    <DynamicIcon name={app.iconKey} className="w-5 h-5" />
                  </span>
                )}
              </Link>
            ))}
            </HorizontalScrollStrip>
          </div>
          </Reveal>
        </section>
      )}

      {/* 4. Our Apps (Horizontal scroll: 2 on desktop, 1 on mobile, 5s auto-scroll) */}
      {siteSettings.appsVisible !== false && apps.length > 0 && (
        <AppsShowcaseSection
          apps={apps}
          brandName={siteSettings.brandName}
          customPages={customPages}
        />
      )}

      {/* 5. Upcoming Apps / Closed Testing & Beta Waitlist */}
      {(() => {
        const showUpcoming = siteSettings.upcomingAppsVisible !== false && upcomingApps.length > 0;
        const showWaitlist = siteSettings.waitlistVisible !== false;
        if (!showUpcoming && !showWaitlist) return null;
        return (
          <UpcomingAppsSection
            upcomingApps={upcomingApps}
            brandName={siteSettings.brandName}
            showUpcoming={showUpcoming}
            showWaitlist={showWaitlist}
          />
        );
      })()}

      {/* 6. How We Work */}
      {siteSettings.howWeWorkVisible !== false && howWeWork.length > 0 && (
        <section id="how-we-work" className="w-full py-9 sm:py-11 bg-[#fff6f0] border-y border-orange-200/60">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
        <Reveal>
        <div className="max-w-2xl mb-6">
          <p className="text-xs font-semibold tracking-wide text-[#c2410c] mb-1.5">
            Our Process
          </p>
          <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-neutral-950 text-balance">
            How we turn ideas into daily favorites
          </h2>
        </div>
        </Reveal>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {howWeWork.map((step, idx) => (
            <Reveal key={step.id} delay={idx * 75} className="flex">
            <div
              className="w-full rounded-[20px] bg-white border border-neutral-200/80 p-4 sm:p-5 hover:-translate-y-1 hover:border-neutral-300 hover:shadow-[0_14px_34px_-16px_rgba(17,24,39,0.12)] transition-[transform,border-color] duration-200 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-4">
                  <span className="w-11 h-11 rounded-2xl bg-[#fff0ea] text-[#7c3aed] inline-flex items-center justify-center">
                    <DynamicIcon name={step.iconKey} className="w-5 h-5" />
                  </span>
                  <span className="font-mono text-xs font-semibold text-neutral-600 tabular-nums">
                    {step.stepLabel || `0${idx + 1}`}
                  </span>
                </div>
                <h3 className="font-display text-lg font-bold tracking-tight text-neutral-950 mb-2.5">
                  {step.title}
                </h3>
                <p className="text-sm text-neutral-600 leading-relaxed">
                  {step.description}
                </p>
              </div>
            </div>
            </Reveal>
          ))}
        </div>
        </div>
      </section>
      )}

      {/* 7. Services */}
      {siteSettings.servicesVisible !== false && services.length > 0 && (
      <section id="services" className="w-full py-9 sm:py-11 bg-white">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          <div className="lg:col-span-5 lg:sticky lg:top-8">
            <Reveal>
            <p className="text-xs font-semibold tracking-wide text-[#7c3aed] mb-1.5">
              Studio Services
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-neutral-950 text-balance">
              Partner with our mobile product team
            </h2>
            <p className="mt-3 text-base text-neutral-600 leading-relaxed">
              Need the same craft behind your own mobile product? We design, engineer, and care for iOS and Android apps for ambitious teams.
            </p>
            <a
              href="#contact"
              className="group mt-4 inline-flex items-center gap-2 text-sm font-display font-semibold text-[#7c3aed] hover:text-[#f58a4f] transition-colors"
            >
              <span>Discuss a project</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform duration-200" />
            </a>
            </Reveal>
          </div>

          <div className="lg:col-span-7 space-y-3">
            {services.map((srv, idx) => (
              <Reveal key={srv.id} delay={idx * 65}>
              <div
                className="rounded-[20px] border border-neutral-200/90 bg-white p-4 sm:p-5 flex items-start gap-4 hover:-translate-y-0.5 hover:border-neutral-300 hover:shadow-[0_12px_28px_-14px_rgba(17,24,39,0.12)] transition-[transform,border-color] duration-200"
              >
                <span className="w-11 h-11 rounded-2xl bg-neutral-950 text-white inline-flex items-center justify-center shrink-0">
                  <DynamicIcon name={srv.iconKey} className="w-5 h-5" />
                </span>
                <div>
                  <div className="flex items-center gap-2.5 mb-1">
                    <span className="font-mono text-xs text-neutral-600 tabular-nums">
                      {srv.stepLabel || `0${idx + 1}`}.
                    </span>
                    <h3 className="font-display text-lg font-bold tracking-tight text-neutral-950">
                      {srv.title}
                    </h3>
                  </div>
                  <p className="text-sm text-neutral-600 leading-relaxed">
                    {srv.description}
                  </p>
                </div>
              </div>
              </Reveal>
            ))}
          </div>
        </div>
        </div>
      </section>
      )}

      {/* 8. Pricing (toggleable from Admin) */}
      {siteSettings.pricingVisible && pricingPlans.length > 0 && (
        <section id="pricing" className="w-full py-9 sm:py-11 bg-[#f2f4f8] border-y border-slate-200">
          <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
          <Reveal>
          <div className="text-center max-w-2xl mx-auto mb-6">
            <p className="text-xs font-semibold tracking-wide text-[#7c3aed] mb-1.5">
              Transparent Packages
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-neutral-950 text-balance">
              Flexible studio plans for every stage
            </h2>
          </div>
          </Reveal>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
            {pricingPlans.map((plan, idx) => (
              <Reveal key={plan.id} delay={idx * 75} className="flex">
              <div
                className={`w-full rounded-[22px] p-5 flex flex-col justify-between hover:-translate-y-1 transition-[transform,border-color] duration-200 ${
                  plan.highlighted
                    ? 'bg-neutral-950 text-white shadow-[0_24px_60px_-15px_rgba(124,58,237,0.35)] border border-neutral-800'
                    : 'bg-white text-neutral-950 border border-neutral-200/90 hover:border-neutral-300 hover:shadow-[0_14px_34px_-16px_rgba(17,24,39,0.12)]'
                }`}
              >
                <div>
                  <p
                    className={`text-xs font-medium mb-1 ${
                      plan.highlighted ? 'text-neutral-300' : 'text-neutral-500'
                    }`}
                  >
                    {plan.audience}
                  </p>
                  <h3 className="font-display text-xl font-bold tracking-tight">
                    {plan.name}
                  </h3>

                  <div className="mt-3.5 mb-3 flex items-baseline gap-2">
                    <span className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight tabular-nums">
                      {plan.price}
                    </span>
                    <span
                      className={`text-xs ${
                        plan.highlighted ? 'text-neutral-400' : 'text-neutral-500'
                      }`}
                    >
                      {plan.period}
                    </span>
                  </div>

                  <p
                    className={`text-sm leading-relaxed mb-4 ${
                      plan.highlighted ? 'text-neutral-300' : 'text-neutral-600'
                    }`}
                  >
                    {plan.description}
                  </p>

                  <ul className="space-y-2 mb-5 text-sm">
                    {plan.featuresJson.map((feat, fIdx) => (
                      <li key={`${feat}-${fIdx}`} className="flex items-start gap-2.5">
                        <Check
                          className={`w-4 h-4 mt-0.5 shrink-0 ${
                            plan.highlighted ? 'text-[#f58a4f]' : 'text-[#7c3aed]'
                          }`}
                        />
                        <span className={plan.highlighted ? 'text-neutral-200' : 'text-neutral-700'}>
                          {feat}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <a
                  href={plan.ctaHref}
                  className={`group w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl font-display text-sm font-semibold transition-opacity ${
                    plan.highlighted
                      ? 'bg-gradient-to-r from-[#7c3aed] via-[#c026d3] to-[#f58a4f] text-white hover:opacity-95'
                      : 'bg-neutral-950 text-white hover:bg-neutral-800'
                  }`}
                >
                  <span>{plan.ctaLabel}</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform duration-200" />
                </a>
              </div>
              </Reveal>
            ))}
          </div>
          </div>
        </section>
      )}

      {/* 9. Latest Blog Posts */}
      {siteSettings.blogVisible !== false && latestPosts.length > 0 && (
      <section id="blog" className="w-full py-7 sm:py-9 bg-white">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
        <Reveal>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-4">
          <div>
            <p className="text-xs font-semibold tracking-wide text-[#c2410c] mb-1">
              Studio Journal
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-neutral-950">
              Latest blog posts
            </h2>
          </div>
          <Link
            to="/blog"
            onMouseEnter={() => prefetchRoute('/blog')}
            onFocus={() => prefetchRoute('/blog')}
            className="group inline-flex items-center gap-1.5 font-display text-sm font-semibold text-[#7c3aed] hover:text-[#f58a4f] transition-colors whitespace-nowrap shrink-0"
          >
            <span>View all posts</span>
            <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform duration-200" />
          </Link>
        </div>
        </Reveal>

        <div className="grid grid-cols-1 min-[380px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
          {latestPosts.slice(0, 4).map((post, idx) => {
            const visibilityClass =
              idx === 3 ? 'hidden lg:flex' : idx === 2 ? 'hidden md:flex' : 'flex';
            return (
              <Reveal
                key={post.id}
                delay={Math.min(idx * 45, 180)}
                className={visibilityClass}
              >
                <BlogPostCard post={post} to={`/blog/${post.slug}`} headingTag="h3" />
              </Reveal>
            );
          })}
        </div>
        </div>
      </section>
      )}

      {/* 10. FAQ Accordion */}
      {siteSettings.faqVisible !== false && faq.length > 0 && (
      <section id="faq" className="w-full py-9 sm:py-11 bg-white border-t border-neutral-100">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mx-auto">
          <Reveal>
          <div className="rounded-2xl border border-slate-200 bg-[#f2f4f8] p-5 sm:p-7 space-y-4">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-neutral-950">
              Frequently Asked Questions
            </h2>
            <div className="space-y-3">
              {faq.map((item) => {
                const isOpen = openFaqId === item.id;
                const triggerId = `home-faq-trigger-${item.id}`;
                const panelId = `home-faq-panel-${item.id}`;
                return (
                  <div
                    key={item.id}
                    className="rounded-xl border border-neutral-200 bg-white overflow-hidden"
                  >
                    <button
                      id={triggerId}
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => setOpenFaqId(isOpen ? null : item.id)}
                      className="w-full px-4 py-3 text-left flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="font-display text-sm font-semibold text-neutral-950">
                        {item.title}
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
                        <div className="px-4 pb-3 -mt-1 text-sm text-neutral-600 leading-relaxed">
                          {item.description}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          </Reveal>
        </div>
        </div>
      </section>
      )}

      {/* 11. Contact Form */}
      {siteSettings.contactVisible !== false && (
      <section id="contact" className="w-full py-9 sm:py-11 bg-white border-t border-neutral-100">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          <div className="lg:col-span-5 space-y-3">
            <Reveal>
            <p className="text-xs font-semibold tracking-wide text-[#7c3aed]">
              Get in touch
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-neutral-950 text-balance mt-3">
              Have an app idea or feedback?
            </h2>
            <p className="text-base text-neutral-600 leading-relaxed mt-3">
              Whether you want to collaborate on a new mobile product or share feedback on one of our apps, our team reads every note.
            </p>
            </Reveal>
          </div>

          <Reveal delay={80} className="lg:col-span-7">
          <form
            onSubmit={handleContactSubmit}
            className="rounded-[24px] border border-slate-200 bg-[#f2f4f8] p-5 sm:p-6 space-y-3.5"
          >
            <input
              type="text"
              name="website"
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              className="hidden"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="contact-name" className="block text-xs font-semibold text-neutral-800 mb-1.5">
                  Your name
                </label>
                <input
                  id="contact-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="w-full px-4 py-2.5 rounded-xl bg-white border border-neutral-200 text-sm text-neutral-950 focus:border-[#7c3aed] outline-none"
                />
              </div>
              <div>
                <label htmlFor="contact-email" className="block text-xs font-semibold text-neutral-800 mb-1.5">
                  Email address
                </label>
                <input
                  id="contact-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="alex@company.com"
                  className="w-full px-4 py-2.5 rounded-xl bg-white border border-neutral-200 text-sm text-neutral-950 focus:border-[#7c3aed] outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="contact-subject" className="block text-xs font-semibold text-neutral-800 mb-1.5">
                Subject
              </label>
              <input
                id="contact-subject"
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="New app project or studio inquiry"
                className="w-full px-4 py-2.5 rounded-xl bg-white border border-neutral-200 text-sm text-neutral-950 focus:border-[#7c3aed] outline-none"
              />
            </div>

            <div>
              <label htmlFor="contact-message" className="block text-xs font-semibold text-neutral-800 mb-1.5">
                Message
              </label>
              <textarea
                id="contact-message"
                rows={4}
                required
                minLength={10}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Tell us about your idea, timeline, or question..."
                className="w-full px-4 py-2.5 rounded-xl bg-white border border-neutral-200 text-sm text-neutral-950 focus:border-[#7c3aed] outline-none resize-y"
              />
            </div>

            {submitStatus && (
              <div
                role="status"
                className={`flex items-center gap-2.5 px-4 py-3 rounded-xl text-sm ${
                  submitStatus.type === 'success'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-red-50 text-red-800 border border-red-200'
                }`}
              >
                {submitStatus.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{submitStatus.text}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-display text-sm font-semibold text-white bg-gradient-to-r from-[#7c3aed] via-[#c026d3] to-[#f58a4f] hover:opacity-95 hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-60 transition-[transform,opacity] duration-200 cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              <span>{submitting ? 'Sending...' : 'Send message'}</span>
            </button>
          </form>
          </Reveal>
        </div>
        </div>
      </section>
      )}
    </SiteShell>
  );
}
