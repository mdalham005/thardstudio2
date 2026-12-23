import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowLeft, ArrowRight, Globe, Github, Instagram, Linkedin } from 'lucide-react';
import { resolveAppDetailHref } from '../components/AppsShowcaseSection.tsx';
import { DynamicIcon } from '../components/Icons.tsx';
import { ResilientImage } from '../components/ResilientImage.tsx';
import { RichContent } from '../components/RichContent.tsx';
import { ShareControl } from '../components/ShareControl.tsx';
import { PublicPageSkeleton } from '../components/LoadingSkeleton.tsx';
import { SiteShell } from '../components/SiteShell.tsx';
import { optimizeAppIconUrl } from '../lib/imageUrl.ts';
import { getPublicSiteData, peekPublicSiteData } from '../lib/publicSiteCache.ts';
import { applySeoHead } from '../lib/seoHead.ts';
import { normalizeAboutUs } from '../lib/siteDefaults.ts';
import { buildAboutPageJsonLdGraph } from '../lib/structuredData.ts';
import { trackPublicVisit } from '../lib/trackVisit.ts';
import type {
  AppItem,
  BlogPost,
  CustomPage,
  SectionItem,
  SiteSettings,
  UpcomingAppItem,
} from '../types/cms.ts';

function SocialBadgeIcon({ platform }: { platform: string }) {
  const key = platform.toLowerCase();
  if (key.includes('github')) return <Github className="w-4 h-4" />;
  if (key.includes('linkedin')) return <Linkedin className="w-4 h-4" />;
  if (key.includes('instagram')) return <Instagram className="w-4 h-4" />;
  if (key === 'x' || key.includes('twitter')) {
    return (
      <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
      </svg>
    );
  }
  return <Globe className="w-4 h-4" />;
}

export function AboutPage() {
  const [initialData] = useState(() => peekPublicSiteData());
  const [siteSettings, setSiteSettings] = useState<SiteSettings | null>(() => initialData?.siteSettings ?? null);
  const [apps, setApps] = useState<AppItem[]>(() => initialData?.apps || []);
  const [upcomingApps, setUpcomingApps] = useState<UpcomingAppItem[]>(() => initialData?.upcomingApps || []);
  const [howWeWork, setHowWeWork] = useState<SectionItem[]>(() => initialData?.howWeWork || []);
  const [services, setServices] = useState<SectionItem[]>(() => initialData?.services || []);
  const [customPages, setCustomPages] = useState<CustomPage[]>(() => initialData?.customPages || []);
  const [latestPosts, setLatestPosts] = useState<BlogPost[]>(() => initialData?.latestPosts || []);
  const [loading, setLoading] = useState(!initialData);
  const [error, setError] = useState<string | null>(null);

  const applyPayload = useCallback((d: NonNullable<typeof initialData>) => {
    setSiteSettings(d.siteSettings);
    setApps(d.apps || []);
    setUpcomingApps(d.upcomingApps || []);
    setHowWeWork(d.howWeWork || []);
    setServices(d.services || []);
    setCustomPages(d.customPages || []);
    setLatestPosts(d.latestPosts || []);

    const about = normalizeAboutUs(d.siteSettings.aboutUsJson);
    const title = about.seoTitle?.trim() || `About Us — ${d.siteSettings.brandName}`;
    const description =
      about.seoDescription?.trim() ||
      about.subtitle?.trim() ||
      d.siteSettings.seoDescription ||
      d.siteSettings.description;
    const origin = window.location.origin;

    applySeoHead({
      title,
      description,
      image: about.heroImageUrl || d.siteSettings.logoUrl || undefined,
      imageAlt: about.heroImageAlt || title,
      url: '/about',
      type: 'website',
      siteName: d.siteSettings.brandName,
      noIndex: about.enabled === false,
      jsonLd:
        about.enabled === false
          ? null
          : buildAboutPageJsonLdGraph({
              origin,
              siteName: d.siteSettings.brandName,
              title,
              description,
              pageUrl: `${origin}/about`,
              logoUrl: d.siteSettings.logoUrl,
              imageUrl: about.heroImageUrl,
              socialLinks: d.siteSettings.socialLinksJson,
              teamMembers: about.teamMembers,
              appsCount: (d.apps || []).length,
            }),
    });
  }, []);

  const loadAboutData = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    setError(null);
    try {
      const d = await getPublicSiteData(forceRefresh);
      applyPayload(d);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setLoading(false);
    }
  }, [applyPayload]);

  useEffect(() => {
    if (initialData) {
      applyPayload(initialData);
    } else {
      void loadAboutData();
    }
    trackPublicVisit('/about');
  }, [initialData, applyPayload, loadAboutData]);

  const distinctCategories = useMemo(() => {
    const set = new Set<string>();
    for (const app of apps) {
      const cat = app.category?.trim();
      if (cat) set.add(cat);
    }
    return set.size;
  }, [apps]);

  const releasedUpdatesCount = useMemo(() => {
    let total = 0;
    for (const app of apps) {
      if (Array.isArray(app.changelogsJson)) {
        total += app.changelogsJson.filter((c) => c?.version?.trim()).length;
      }
    }
    return total;
  }, [apps]);

  if (loading && !siteSettings) {
    return <PublicPageSkeleton variant="about" />;
  }

  if (error || !siteSettings) {
    return (
      <div className="min-h-screen bg-white w-full flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-neutral-200 rounded-[24px] p-8 text-center shadow-sm space-y-4">
          <AlertCircle className="w-10 h-10 text-red-500 mx-auto" />
          <h1 className="font-display text-xl font-bold text-neutral-950">
            Unable to load About Us
          </h1>
          <p className="text-sm text-neutral-600">{error || 'Please refresh to try again.'}</p>
          <button
            type="button"
            onClick={() => loadAboutData()}
            className="px-5 py-2.5 rounded-xl bg-neutral-950 text-white text-sm font-medium cursor-pointer"
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  const about = normalizeAboutUs(siteSettings.aboutUsJson);
  const ctaHref = about.ctaButtonHref?.trim() || '/#contact';
  const isExternalCta = /^https?:\/\//i.test(ctaHref);
  const resolvedInternalCta = ctaHref.startsWith('#') ? `/${ctaHref}` : ctaHref;

  const metaParts = [
    about.kicker?.trim() || `About ${siteSettings.brandName}`,
    about.foundedLabel?.trim(),
    about.locationLabel?.trim(),
  ].filter(Boolean);

  return (
    <SiteShell siteSettings={siteSettings} customPages={customPages} apps={apps} heroBgHeader>
      {about.enabled === false ? (
        <section className="w-full py-24 px-6 sm:px-10 lg:px-14 text-center space-y-4">
          <h1 className="font-display text-3xl font-bold text-neutral-950">Page unavailable</h1>
          <p className="text-sm text-neutral-600">
            This About Us page is currently hidden by the site administrator.
          </p>
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-neutral-950 text-white text-sm font-semibold"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to home</span>
          </Link>
        </section>
      ) : (
        <>
          {/* 1. Studio Editorial Hero Split */}
          <section className="w-full bg-[#fff0ea]/70 border-b border-neutral-100 py-10 sm:py-14 lg:py-16">
            <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
                <div className="lg:col-span-6 flex flex-col justify-center">
                  <Link
                    to="/"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-600 hover:text-neutral-950 mb-5 w-fit"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to home</span>
                  </Link>

                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold text-[#7c3aed] mb-3">
                    {metaParts.map((part, idx) => (
                      <span key={`${part}-${idx}`} className="inline-flex items-center gap-2.5">
                        {idx > 0 && (
                          <span aria-hidden="true" className="text-neutral-400 font-normal">
                            ·
                          </span>
                        )}
                        <span className={idx > 0 ? 'text-neutral-600 font-medium' : ''}>{part}</span>
                      </span>
                    ))}
                  </div>

                  <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-neutral-950 leading-[1.1] [text-wrap:balance]">
                    {about.title}
                  </h1>

                  {about.subtitle?.trim() && (
                    <p className="mt-4 text-base sm:text-lg text-neutral-700 leading-relaxed max-w-2xl">
                      {about.subtitle}
                    </p>
                  )}

                  <div className="mt-7 flex flex-wrap items-center gap-3">
                    <Link
                      to="/apps"
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-neutral-950 text-white text-sm font-semibold hover:bg-neutral-800 transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>Explore our apps</span>
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                    {siteSettings.blogVisible !== false && (
                      <Link
                        to="/blog"
                        className="inline-flex items-center gap-1.5 px-4 py-3 text-sm font-semibold text-neutral-800 hover:text-[#7c3aed] transition-colors whitespace-nowrap shrink-0"
                      >
                        <span>Read studio stories</span>
                        <ArrowRight className="w-4 h-4" />
                      </Link>
                    )}
                    <ShareControl
                      title={about.seoTitle || `About Us — ${siteSettings.brandName}`}
                      url={typeof window !== 'undefined' ? window.location.href : '/about'}
                      label="Share"
                    />
                  </div>
                </div>

                <div className="lg:col-span-6">
                  <div className="h-full min-h-[260px] sm:min-h-[340px] rounded-[24px] overflow-hidden border border-black/[0.06] bg-white">
                    <ResilientImage
                      src={about.heroImageUrl}
                      alt={about.heroImageAlt || `${siteSettings.brandName} studio workspace`}
                      width={1200}
                      height={750}
                      loading="eager"
                      fetchPriority="high"
                      className="w-full h-full object-cover aspect-[16/10] lg:aspect-auto"
                      fallbackClassName="w-full h-full min-h-[260px]"
                    />
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 2. Live Studio Snapshot Strip */}
          {about.showAppStats && (
            <section
              aria-label="Studio snapshot"
              className="w-full bg-white border-b border-neutral-100"
            >
              <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
                <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-neutral-100">
                  <div className="py-6 sm:py-7 pr-4 sm:px-6 first:pl-0">
                    <div className="font-display text-2xl sm:text-3xl font-extrabold text-neutral-950 tabular-nums">
                      {apps.length}
                    </div>
                    <div className="text-xs sm:text-sm text-neutral-600 mt-1">
                      Published mobile apps
                    </div>
                  </div>
                  <div className="py-6 sm:py-7 pl-4 sm:px-6">
                    <div className="font-display text-2xl sm:text-3xl font-extrabold text-neutral-950 tabular-nums">
                      {distinctCategories || 1}
                    </div>
                    <div className="text-xs sm:text-sm text-neutral-600 mt-1">
                      Everyday software categories
                    </div>
                  </div>
                  <div className="py-6 sm:py-7 pr-4 sm:px-6">
                    <div className="font-display text-2xl sm:text-3xl font-extrabold text-neutral-950 tabular-nums">
                      {upcomingApps.length}
                    </div>
                    <div className="text-xs sm:text-sm text-neutral-600 mt-1">
                      Apps in closed testing
                    </div>
                  </div>
                  <div className="py-6 sm:py-7 pl-4 sm:px-6">
                    <div className="font-display text-2xl sm:text-3xl font-extrabold text-neutral-950 tabular-nums">
                      {latestPosts.length > 0 ? latestPosts.length : releasedUpdatesCount}
                    </div>
                    <div className="text-xs sm:text-sm text-neutral-600 mt-1">
                      {latestPosts.length > 0 ? 'Published studio notes' : 'Tracked app releases'}
                    </div>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* 3. Studio Story & Product Principles */}
          <section className="w-full bg-white py-12 sm:py-16">
            <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
                <div className="lg:col-span-7 space-y-5">
                  <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-neutral-950 [text-wrap:balance]">
                    {about.storyHeading}
                  </h2>
                  <RichContent content={about.storyContent} />
                </div>

                {about.principles.length > 0 && (
                  <div className="lg:col-span-5 space-y-4">
                    <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-neutral-950">
                      {about.principlesHeading || 'How we make product decisions'}
                    </h2>
                    <div className="space-y-4">
                      {about.principles.map((item, idx) => (
                        <div
                          key={`${item.title}-${idx}`}
                          className="rounded-2xl border border-neutral-200/90 bg-neutral-50/50 p-5 sm:p-6 space-y-2"
                        >
                          <div className="font-display text-base font-bold text-neutral-950">
                            <span className="font-mono text-xs text-[#7c3aed] mr-2 tabular-nums">
                              {String(idx + 1).padStart(2, '0')}.
                            </span>
                            {item.title}
                          </div>
                          <p className="text-sm text-neutral-600 leading-relaxed">
                            {item.description}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* 4. Team Behind the Studio */}
          {about.teamMembers.length > 0 && (
            <section className="w-full bg-[#fff9f6] border-y border-neutral-100 py-12 sm:py-16">
              <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
                <div className="max-w-2xl space-y-2">
                  <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-neutral-950 [text-wrap:balance]">
                    {about.teamHeading || 'People behind the studio'}
                  </h2>
                  {about.teamSubtitle?.trim() && (
                    <p className="text-sm sm:text-base text-neutral-600 leading-relaxed">
                      {about.teamSubtitle}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {about.teamMembers.map((member, idx) => (
                    <article
                      key={`${member.name}-${idx}`}
                      className="rounded-[22px] border border-neutral-200/90 bg-white overflow-hidden flex flex-col"
                    >
                      <div className="aspect-[16/10] w-full bg-neutral-100 overflow-hidden">
                        <ResilientImage
                          src={member.avatarUrl || null}
                          alt={`${member.name} — ${member.role}`}
                          width={640}
                          height={400}
                          className="w-full h-full object-cover object-top"
                          fallbackClassName="w-full h-full"
                        />
                      </div>
                      <div className="p-5 sm:p-6 space-y-2 flex-1">
                        <div>
                          <h3 className="font-display text-lg font-bold text-neutral-950">
                            {member.name}
                          </h3>
                          {member.role?.trim() && (
                            <p className="text-xs font-semibold text-[#7c3aed] mt-0.5">
                              {member.role}
                            </p>
                          )}
                        </div>
                        {member.bio?.trim() && (
                          <p className="text-sm text-neutral-600 leading-relaxed pt-1">
                            {member.bio}
                          </p>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* 5. How We Build & Live App Suite Highlights */}
          {((about.showWorkflowSection && howWeWork.length > 0 && siteSettings.howWeWorkVisible !== false) ||
            (about.showServicesSection && services.length > 0 && siteSettings.servicesVisible !== false) ||
            apps.length > 0) && (
            <section className="w-full bg-white py-12 sm:py-16">
              <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
                {about.showWorkflowSection &&
                  howWeWork.length > 0 &&
                  siteSettings.howWeWorkVisible !== false && (
                    <div className="space-y-6">
                      <div className="flex flex-wrap items-end justify-between gap-4">
                        <div>
                          <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-neutral-950">
                            Our product process
                          </h2>
                          <p className="text-sm text-neutral-600 mt-1">
                            From observing everyday friction to continuous monthly polish.
                          </p>
                        </div>
                        <Link
                          to="/changelog"
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7c3aed] hover:text-neutral-950 whitespace-nowrap"
                        >
                          <span>View release changelog</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                        {howWeWork.map((step, idx) => (
                          <div
                            key={step.id}
                            className="rounded-2xl border border-neutral-200/90 bg-white p-6 space-y-2.5"
                          >
                            <div className="font-mono text-xs font-semibold text-[#7c3aed] tabular-nums">
                              {step.stepLabel || String(idx + 1).padStart(2, '0')}
                            </div>
                            <h3 className="font-display text-lg font-bold text-neutral-950">
                              {step.title}
                            </h3>
                            <p className="text-sm text-neutral-600 leading-relaxed">
                              {step.description}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                {about.showServicesSection &&
                  services.length > 0 &&
                  siteSettings.servicesVisible !== false && (
                    <div className="pt-8 border-t border-neutral-100 space-y-6">
                      <div className="flex flex-wrap items-end justify-between gap-4">
                        <div>
                          <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-neutral-950">
                            Studio capabilities
                          </h2>
                          <p className="text-sm text-neutral-600 mt-1">
                            Product design, mobile engineering, and long-term maintenance for iOS and Android.
                          </p>
                        </div>
                        <Link
                          to="/#services"
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-800 hover:text-[#7c3aed] whitespace-nowrap"
                        >
                          <span>Explore partnership plans</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                        {services.map((service, idx) => (
                          <div
                            key={service.id}
                            className="rounded-2xl border border-neutral-200/90 bg-neutral-50/40 p-6 space-y-2.5"
                          >
                            <div className="font-mono text-xs font-semibold text-neutral-500 tabular-nums">
                              {service.stepLabel || String(idx + 1).padStart(2, '0')}
                            </div>
                            <h3 className="font-display text-lg font-bold text-neutral-950">
                              {service.title}
                            </h3>
                            <p className="text-sm text-neutral-600 leading-relaxed">
                              {service.description}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                {apps.length > 0 && siteSettings.appsVisible !== false && (
                  <div className="pt-8 border-t border-neutral-100 space-y-5">
                    <div className="flex flex-wrap items-end justify-between gap-4">
                      <div>
                        <h2 className="font-display text-2xl font-extrabold tracking-tight text-neutral-950">
                          Apps crafted by {siteSettings.brandName}
                        </h2>
                        <p className="text-sm text-neutral-600 mt-1">
                          Select any app to inspect screenshots, release notes, and download options.
                        </p>
                      </div>
                      <Link
                        to="/apps"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7c3aed] hover:text-neutral-950 whitespace-nowrap"
                      >
                        <span>All apps directory</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      {apps.slice(0, 8).map((app) => (
                        <Link
                          key={app.id}
                          to={resolveAppDetailHref(app, customPages)}
                          className="group rounded-2xl border border-neutral-200/90 bg-white p-4 flex items-start gap-3.5 hover:border-neutral-300 transition-colors"
                        >
                          {app.iconUrl ? (
                            <img
                              src={optimizeAppIconUrl(app.iconUrl, 44)}
                              alt={`${app.name || app.slug} icon`}
                              width={44}
                              height={44}
                              referrerPolicy="no-referrer"
                              loading="lazy"
                              decoding="async"
                              className="w-11 h-11 rounded-xl object-cover ring-1 ring-black/[0.06] shrink-0"
                            />
                          ) : (
                            <span
                              className="w-11 h-11 rounded-xl text-white inline-flex items-center justify-center shrink-0"
                              style={{ backgroundColor: app.accentColor || '#7c3aed' }}
                            >
                              <DynamicIcon name={app.iconKey} className="w-5 h-5" />
                            </span>
                          )}
                          <div className="min-w-0">
                            <div className="font-display text-sm font-bold text-neutral-950 group-hover:text-[#7c3aed] transition-colors truncate">
                              {app.name || app.slug}
                            </div>
                            <div className="text-xs text-neutral-500 mt-0.5 truncate">
                              {app.category || 'Mobile App'}
                            </div>
                          </div>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* 6. Studio Contact & Social Strip */}
          <section className="w-full bg-white pb-14 sm:pb-20">
            <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
              <div className="rounded-[26px] bg-neutral-950 text-white p-7 sm:p-10 lg:p-12 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
                <div className="max-w-xl space-y-3">
                  <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white [text-wrap:balance]">
                    {about.ctaHeading}
                  </h2>
                  <p className="text-sm sm:text-base text-neutral-300 leading-relaxed">
                    {about.ctaDescription}
                  </p>
                  {siteSettings.socialLinksJson.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2.5 pt-2">
                      {siteSettings.socialLinksJson.map((social, idx) => (
                        <a
                          key={`${social.platform}-${idx}`}
                          href={social.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={social.platform}
                          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/10 text-xs font-medium text-neutral-200 hover:bg-white/20 hover:text-white transition-colors"
                        >
                          <SocialBadgeIcon platform={social.platform} />
                          <span>{social.platform}</span>
                        </a>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  {isExternalCta ? (
                    <a
                      href={ctaHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-white text-neutral-950 text-sm font-semibold hover:bg-neutral-100 transition-colors whitespace-nowrap"
                    >
                      <span>{about.ctaButtonLabel || 'Contact our studio'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </a>
                  ) : (
                    <Link
                      to={resolvedInternalCta}
                      className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-white text-neutral-950 text-sm font-semibold hover:bg-neutral-100 transition-colors whitespace-nowrap"
                    >
                      <span>{about.ctaButtonLabel || 'Contact our studio'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  )}
                  <Link
                    to="/apps"
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-white/20 text-white text-sm font-semibold hover:bg-white/10 transition-colors whitespace-nowrap"
                  >
                    <span>Browse apps</span>
                  </Link>
                </div>
              </div>
            </div>
          </section>
        </>
      )}
    </SiteShell>
  );
}
