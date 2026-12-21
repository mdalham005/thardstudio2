import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowLeft, ArrowRight, ShieldCheck } from 'lucide-react';
import { RichContent } from '../components/RichContent.tsx';
import { SiteShell } from '../components/SiteShell.tsx';
import { applySeoHead } from '../lib/seoHead.ts';
import { buildWebPageBreadcrumbJsonLdGraph } from '../lib/structuredData.ts';
import { normalizePrivacyPolicy } from '../lib/siteDefaults.ts';
import { trackPublicVisit } from '../lib/trackVisit.ts';
import type { AppItem, CustomPage, PublicSiteData, SiteSettings } from '../types/cms.ts';

export function PrivacyPolicyPage() {
  const [siteSettings, setSiteSettings] = useState<SiteSettings | null>(null);
  const [customPages, setCustomPages] = useState<CustomPage[]>([]);
  const [apps, setApps] = useState<AppItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/public/site')
      .then(async (res) => {
        if (!res.ok) throw new Error('Unable to load privacy policy');
        return (await res.json()) as PublicSiteData;
      })
      .then((d) => {
        if (!active) return;
        setSiteSettings(d.siteSettings);
        setCustomPages(d.customPages || []);
        setApps(d.apps || []);

        const policy = normalizePrivacyPolicy(d.siteSettings.privacyPolicyJson);
        const title = policy.seoTitle || `${policy.title} — ${d.siteSettings.brandName}`;
        const description =
          policy.seoDescription ||
          policy.subtitle ||
          d.siteSettings.seoDescription ||
          d.siteSettings.description;
        const origin = window.location.origin;
        applySeoHead({
          title,
          description,
          image: d.siteSettings.logoUrl || undefined,
          imageAlt: title,
          url: '/privacy-policy',
          type: 'website',
          siteName: d.siteSettings.brandName,
          noIndex: policy.enabled === false,
          jsonLd:
            policy.enabled === false
              ? null
              : buildWebPageBreadcrumbJsonLdGraph({
                  origin,
                  siteName: d.siteSettings.brandName,
                  title,
                  description,
                  pageUrl: `${origin}/privacy-policy`,
                  crumbs: [
                    { name: d.siteSettings.brandName, url: `${origin}/` },
                    { name: policy.title || 'Privacy Policy', url: `${origin}/privacy-policy` },
                  ],
                }),
        });
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Something went wrong');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    trackPublicVisit('/privacy-policy');

    return () => {
      active = false;
    };
  }, []);

  if (loading && !siteSettings) {
    return (
      <div className="min-h-screen bg-white w-full py-10 px-6 sm:px-10 lg:px-14">
        <div className="max-w-[1400px] mx-auto space-y-6 animate-pulse">
          <div className="h-10 bg-neutral-100 rounded-xl w-48" />
          <div className="h-44 bg-[#fff0ea] rounded-2xl" />
          <div className="h-72 bg-neutral-100 rounded-2xl max-w-3xl" />
        </div>
      </div>
    );
  }

  if (error || !siteSettings) {
    return (
      <div className="min-h-screen bg-white w-full flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-neutral-200 rounded-[24px] p-8 text-center shadow-sm space-y-4">
          <AlertCircle className="w-10 h-10 text-red-500 mx-auto" />
          <h1 className="font-display text-xl font-bold text-neutral-950">
            Unable to load Privacy Policy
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

  const policy = normalizePrivacyPolicy(siteSettings.privacyPolicyJson);

  return (
    <SiteShell siteSettings={siteSettings} customPages={customPages} apps={apps}>
      {policy.enabled === false ? (
        <section className="w-full py-24 px-6 sm:px-10 lg:px-14 text-center space-y-4">
          <h1 className="font-display text-3xl font-bold text-neutral-950">Page unavailable</h1>
          <p className="text-sm text-neutral-600">
            This privacy policy page is currently hidden by the site administrator.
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
          <section className="w-full bg-[#fff0ea]/70 border-b border-neutral-100 py-8 sm:py-10">
            <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
              <Link
                to="/"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-600 hover:text-neutral-950 mb-4"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to home</span>
              </Link>

              <div className="flex flex-wrap items-center gap-2.5 text-xs font-semibold text-[#7c3aed] mb-3">
                <ShieldCheck className="w-4 h-4" />
                <span>Legal &amp; Data Privacy</span>
                {policy.lastUpdated?.trim() && (
                  <>
                    <span aria-hidden="true" className="text-neutral-400">
                      ·
                    </span>
                    <span className="text-neutral-600 font-normal">
                      Last updated {policy.lastUpdated}
                    </span>
                  </>
                )}
              </div>

              <h1 className="font-display text-2xl sm:text-5xl font-extrabold tracking-tight text-neutral-950 break-words">
                {policy.title}
              </h1>
              {policy.subtitle?.trim() && (
                <p className="mt-3 text-base text-neutral-600 max-w-2xl leading-relaxed">
                  {policy.subtitle}
                </p>
              )}
            </div>
          </section>

          <section className="w-full bg-white py-8 sm:py-10">
            <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
              <div className="max-w-3xl">
                <RichContent content={policy.content} />

                {siteSettings.contactVisible !== false && (
                  <div className="mt-12 rounded-2xl border border-neutral-200 bg-neutral-50/80 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h2 className="font-display text-base font-bold text-neutral-950">
                        Questions about your privacy?
                      </h2>
                      <p className="text-sm text-neutral-600 mt-1">
                        Reach out to our team for data access requests or app-specific details.
                      </p>
                    </div>
                    <Link
                      to="/#contact"
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>Contact us</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                )}
              </div>
            </div>
          </section>
        </>
      )}
    </SiteShell>
  );
}
