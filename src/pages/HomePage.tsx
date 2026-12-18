import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  ChevronDown,
  Loader2,
  Send,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { AppsShowcaseSection } from '../components/AppsShowcaseSection.tsx';
import { HeroSection } from '../components/HeroSection.tsx';
import { DynamicIcon } from '../components/Icons.tsx';
import { OfferBar } from '../components/OfferBar.tsx';
import { ResilientImage } from '../components/ResilientImage.tsx';
import { Reveal } from '../components/Reveal.tsx';
import { SiteShell } from '../components/SiteShell.tsx';
import { UpcomingAppsSection } from '../components/UpcomingAppsSection.tsx';
import { extractPostMeta } from '../lib/postBlocks.ts';
import { applySeoHead } from '../lib/seoHead.ts';
import type { PublicSiteData } from '../types/cms.ts';

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function HomePage() {
  const location = useLocation();
  const [data, setData] = useState<PublicSiteData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openFaqId, setOpenFaqId] = useState<number | null>(null);

  // Contact form state
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/public/site')
      .then(async (res) => {
        if (!res.ok) throw new Error('Unable to load studio content');
        return (await res.json()) as PublicSiteData;
      })
      .then((payload) => {
        if (!active) return;
        setData(payload);
        if (payload.faq.length > 0) setOpenFaqId(payload.faq[0].id);
        if (payload.siteSettings) {
          applySeoHead({
            title: payload.siteSettings.seoTitle || payload.siteSettings.brandName,
            description: payload.siteSettings.seoDescription || payload.siteSettings.description,
            url: '/',
            type: 'website',
            siteName: payload.siteSettings.brandName,
          });
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Something went wrong');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    fetch('/api/public/visit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: '/', referrer: document.referrer || null }),
    }).catch(() => {});

    return () => {
      active = false;
    };
  }, []);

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
        body: JSON.stringify({ name, email, subject, message }),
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
    return (
      <div className="min-h-screen bg-white w-full py-8 px-6 sm:px-10 lg:px-14">
        <div className="max-w-[1400px] mx-auto animate-pulse space-y-8">
          <div className="h-10 bg-neutral-100 rounded-xl w-48" />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
            <div className="space-y-4">
              <div className="h-12 bg-neutral-100 rounded-xl w-3/4" />
              <div className="h-12 bg-neutral-100 rounded-xl w-2/3" />
              <div className="h-24 bg-neutral-100 rounded-xl w-full" />
            </div>
            <div className="h-80 bg-[#fff0ea] rounded-3xl" />
          </div>
        </div>
      </div>
    );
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
        <HeroSection hero={heroSettings} featuredApps={featuredApps.length ? featuredApps : apps} />
      )}

      {/* 2. Offer Bar */}
      {siteSettings.offerBarVisible !== false && <OfferBar offer={offerSettings} />}

      {/* 3. App / Partner Logo Strip */}
      {siteSettings.logoStripVisible !== false && apps.length > 0 && (
        <section aria-label="Our application suite" className="w-full bg-white py-5 border-b border-neutral-100">
          <Reveal>
          <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap items-center justify-center gap-x-8 gap-y-4">
            {apps.map((app) => (
              <a
                key={app.id}
                href={siteSettings.appsVisible !== false ? '#apps' : '#upcoming'}
                className="inline-flex items-center gap-2.5 grayscale opacity-65 hover:grayscale-0 hover:opacity-100 hover:-translate-y-0.5 transition-all duration-200"
              >
                {app.iconUrl ? (
                  <img
                    src={app.iconUrl}
                    alt={app.name || app.slug}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-lg object-cover shrink-0"
                  />
                ) : (
                  <span className="w-8 h-8 rounded-lg bg-neutral-900 text-white inline-flex items-center justify-center">
                    <DynamicIcon name={app.iconKey} className="w-4 h-4" />
                  </span>
                )}
                {app.name && !app.iconOnly && (
                  <span className="font-display text-sm font-bold tracking-tight text-neutral-900">
                    {app.name}
                  </span>
                )}
              </a>
            ))}
          </div>
          </Reveal>
        </section>
      )}

      {/* 4. Our Apps (Horizontal scroll: 2 on desktop, 1 on mobile, 5s auto-scroll) */}
      {siteSettings.appsVisible !== false && apps.length > 0 && (
        <AppsShowcaseSection apps={apps} brandName={siteSettings.brandName} />
      )}

      {/* 5. Upcoming Apps / Closed Testing */}
      {siteSettings.upcomingAppsVisible !== false && upcomingApps.length > 0 && (
        <UpcomingAppsSection upcomingApps={upcomingApps} brandName={siteSettings.brandName} />
      )}

      {/* 6. How We Work */}
      {siteSettings.howWeWorkVisible !== false && howWeWork.length > 0 && (
        <section id="how-we-work" className="w-full py-9 sm:py-11 bg-[#fff9f6] border-y border-neutral-100">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
        <Reveal>
        <div className="max-w-2xl mb-6">
          <p className="text-xs font-semibold tracking-wide text-[#f58a4f] mb-1.5">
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
              className="w-full rounded-[20px] bg-white border border-neutral-200/80 p-4 sm:p-5 hover:-translate-y-1 hover:border-neutral-300 hover:shadow-[0_14px_34px_-16px_rgba(17,24,39,0.12)] transition-all duration-200 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-4">
                  <span className="w-11 h-11 rounded-2xl bg-[#fff0ea] text-[#7c3aed] inline-flex items-center justify-center">
                    <DynamicIcon name={step.iconKey} className="w-5 h-5" />
                  </span>
                  <span className="font-mono text-xs font-semibold text-neutral-400 tabular-nums">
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
                className="rounded-[20px] border border-neutral-200/90 bg-white p-4 sm:p-5 flex items-start gap-4 hover:-translate-y-0.5 hover:border-neutral-300 hover:shadow-[0_12px_28px_-14px_rgba(17,24,39,0.12)] transition-all duration-200"
              >
                <span className="w-11 h-11 rounded-2xl bg-neutral-950 text-white inline-flex items-center justify-center shrink-0">
                  <DynamicIcon name={srv.iconKey} className="w-5 h-5" />
                </span>
                <div>
                  <div className="flex items-center gap-2.5 mb-1">
                    <span className="font-mono text-xs text-neutral-400 tabular-nums">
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
        <section id="pricing" className="w-full py-9 sm:py-11 bg-neutral-50/70 border-y border-neutral-100">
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
                className={`w-full rounded-[22px] p-5 flex flex-col justify-between hover:-translate-y-1 transition-all duration-200 ${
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
                    {plan.featuresJson.map((feat) => (
                      <li key={feat} className="flex items-start gap-2.5">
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
                  className={`group w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl font-display text-sm font-semibold transition-all ${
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
            <p className="text-xs font-semibold tracking-wide text-[#f58a4f] mb-1">
              Studio Journal
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-neutral-950">
              Latest blog posts
            </h2>
          </div>
          <Link
            to="/blog"
            className="group inline-flex items-center gap-1.5 font-display text-sm font-semibold text-[#7c3aed] hover:text-[#f58a4f] transition-colors whitespace-nowrap shrink-0"
          >
            <span>View all posts</span>
            <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform duration-200" />
          </Link>
        </div>
        </Reveal>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 sm:gap-3">
          {latestPosts.slice(0, 5).map((post, idx) => {
            const postMeta = extractPostMeta(post.content);
            return (
              <Reveal key={post.id} delay={idx * 65} className="flex">
              <Link
                to={`/blog/${post.slug}`}
                className="group w-full rounded-[14px] bg-white border border-neutral-200/90 overflow-hidden hover:-translate-y-1 hover:border-neutral-300 hover:shadow-[0_14px_34px_-16px_rgba(17,24,39,0.16)] transition-all duration-200 flex flex-col"
              >
                <div className="aspect-square w-full overflow-hidden bg-neutral-100 shrink-0">
                  <ResilientImage
                    src={post.coverImage}
                    alt={postMeta.coverAlt || post.title}
                    className="w-full h-full object-cover object-center group-hover:scale-[1.04] transition-transform duration-300"
                    fallbackClassName="w-full h-full"
                  />
                </div>
                <div className="p-2 sm:p-2.5 flex flex-col flex-1 bg-white">
                  <h3 className="font-display text-xs sm:text-[13px] font-bold tracking-tight text-neutral-950 group-hover:text-[#7c3aed] transition-colors mb-1 line-clamp-2 leading-snug">
                    {post.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-1 text-[10px] sm:text-[11px] text-neutral-500">
                    <span className="font-medium text-neutral-700 truncate max-w-[82px]">
                      {post.category}
                    </span>
                    <span aria-hidden="true">·</span>
                    <time dateTime={post.publishedAt}>{formatDate(post.publishedAt)}</time>
                    {postMeta.showLabelsPublic &&
                      postMeta.labels.slice(0, 1).map((label) => (
                        <span
                          key={label}
                          className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#7c3aed]/10 text-[#7c3aed] text-[10px] font-semibold"
                        >
                          {label}
                        </span>
                      ))}
                  </div>
                  {postMeta.showExcerptPublic !== false && post.excerpt?.trim() && (
                    <p className="mt-1 text-[11px] text-neutral-600 leading-snug line-clamp-1">
                      {post.excerpt}
                    </p>
                  )}
                </div>
              </Link>
              </Reveal>
            );
          })}
        </div>
        </div>
      </section>
      )}

      {/* 10. FAQ Accordion */}
      {siteSettings.faqVisible !== false && faq.length > 0 && (
      <section id="faq" className="w-full py-9 sm:py-11 bg-[#fff9f6] border-t border-neutral-100">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mx-auto">
          <Reveal>
          <div className="text-center mb-6">
            <p className="text-xs font-semibold tracking-wide text-[#7c3aed] mb-1.5">
              Questions & Answers
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-neutral-950">
              Frequently asked questions
            </h2>
          </div>
          </Reveal>

          <Reveal delay={70}>
          <div className="space-y-2.5">
            {faq.map((item) => {
              const isOpen = openFaqId === item.id;
              return (
                <div
                  key={item.id}
                  className="rounded-2xl border border-neutral-200/90 bg-white overflow-hidden transition-colors hover:border-neutral-300"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqId(isOpen ? null : item.id)}
                    className="w-full px-5 py-3.5 text-left flex items-center justify-between gap-4 hover:bg-neutral-50/70 transition-colors cursor-pointer"
                  >
                    <span className="font-display text-base font-semibold text-neutral-950">
                      {item.title}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-neutral-500 shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  <div
                    aria-hidden={!isOpen}
                    className={`grid transition-[grid-template-rows,opacity] duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
                      isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                    }`}
                  >
                    <div className="overflow-hidden">
                      <div className="px-5 pb-4 pt-1 text-sm text-neutral-600 leading-relaxed border-t border-neutral-100">
                        {item.description}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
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
            className="rounded-[24px] border border-neutral-200 bg-neutral-50/50 p-5 sm:p-6 space-y-3.5"
          >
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
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-display text-sm font-semibold text-white bg-gradient-to-r from-[#7c3aed] via-[#c026d3] to-[#f58a4f] hover:opacity-95 hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-60 transition-all duration-200 cursor-pointer"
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
