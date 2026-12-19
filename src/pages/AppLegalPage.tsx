import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Mail, ShieldCheck, Trash2 } from 'lucide-react';
import { RichContent } from '../components/RichContent.tsx';
import { SiteShell } from '../components/SiteShell.tsx';
import { applySeoHead } from '../lib/seoHead.ts';
import type { AppItem, CustomPage, PublicSiteData, SiteSettings } from '../types/cms.ts';
import { NotFoundContent } from './NotFoundPage.tsx';

export function AppLegalPage({ mode }: { mode: 'privacy' | 'delete-account' }) {
  const { slug } = useParams<{ slug: string }>();
  const [siteSettings, setSiteSettings] = useState<SiteSettings | null>(null);
  const [customPages, setCustomPages] = useState<CustomPage[]>([]);
  const [apps, setApps] = useState<AppItem[]>([]);
  const [app, setApp] = useState<AppItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/public/site')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: PublicSiteData | null) => {
        if (!active || !d) return;
        setSiteSettings(d.siteSettings);
        setCustomPages(d.customPages || []);
        setApps(d.apps || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!slug) return;
    let active = true;
    setLoading(true);
    setNotFound(false);

    fetch(`/api/public/apps/${encodeURIComponent(slug)}`)
      .then(async (res) => {
        if (res.status === 404) {
          if (active) setNotFound(true);
          return null;
        }
        if (!res.ok) throw new Error('Failed to load app');
        return (await res.json()) as { app: AppItem };
      })
      .then((d) => {
        if (!active || !d) return;
        setApp(d.app);
      })
      .catch(() => {
        if (active) setNotFound(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    fetch('/api/public/visit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        path: `/apps/${slug}/${mode}`,
        referrer: document.referrer || null,
      }),
    }).catch(() => {});

    return () => {
      active = false;
    };
  }, [slug, mode]);

  useEffect(() => {
    if (!app) return;
    const brandName = siteSettings?.brandName || 'Thard Studio';
    const appName = app.name?.trim() || app.slug;
    const title =
      mode === 'privacy'
        ? `${appName} Privacy Policy — ${brandName}`
        : `${appName} Account & Data Deletion — ${brandName}`;
    const description =
      mode === 'privacy'
        ? `Privacy policy and data handling practices for ${appName} by ${brandName}.`
        : `Step-by-step instructions to delete your ${appName} account or app data.`;

    applySeoHead({
      title,
      description,
      url: `/apps/${app.slug}/${mode}`,
      type: 'website',
      siteName: brandName,
    });
  }, [app, mode, siteSettings]);

  if (!siteSettings) {
    return (
      <div className="min-h-screen bg-white w-full py-10 px-6 sm:px-10 lg:px-14">
        <div className="max-w-3xl mx-auto animate-pulse space-y-6">
          <div className="h-8 bg-neutral-100 rounded-xl w-48" />
          <div className="h-44 bg-[#fff0ea] rounded-2xl" />
        </div>
      </div>
    );
  }

  const isMissing = !loading && (notFound || !app);
  const appName = app?.name?.trim() || app?.slug || 'App';
  const brandName = siteSettings.brandName;
  const supportEmail = app?.supportEmail?.trim();

  const defaultPrivacyContent = `## Privacy Policy for ${appName}

This Privacy Policy describes how **${brandName}** collects, stores, and protects information when you use **${appName}**.

### 1. Local-First Data Storage
${appName} stores your core entries directly on your device unless you explicitly choose an optional cloud sync or backup feature.

### 2. Data We Do Not Sell
We **never sell, rent, or trade** your personal data to advertisers or third-party data brokers.

### 3. Permissions & Diagnostics
Any device permissions requested by ${appName} are used strictly to power core in-app features. Aggregated crash diagnostics may be collected by your mobile OS provider according to your device privacy settings.

### 4. Contact & Inquiries
If you have questions about how ${appName} handles privacy, email **${supportEmail || 'our support team via our contact page'}** or review our studio-wide [Privacy Policy](/privacy-policy).`;

  const defaultDeletionContent = `## Requesting Account or Data Deletion for ${appName}

You are always in control of your data in **${appName}**.

### Deleting On-Device Data
1. Open **${appName}** on your device and go to **Settings → Data & Privacy** (if available), or uninstall the application to erase local sandboxed data stored on your device.
2. Clear any optional device backups (iCloud / Google Drive) from your OS backup settings if you previously enabled them.

### Deleting Server or Support Records
If you shared an email address, feedback note, or optional account data with **${brandName}**, you can request permanent deletion at any time:

- Email **${supportEmail || 'us via the contact form'}** with the subject line **Data Deletion Request — ${appName}**${supportEmail ? ` at [${supportEmail}](mailto:${supportEmail}?subject=${encodeURIComponent(`Data Deletion Request — ${appName}`)})` : ' at our [Contact section](/#contact)'}.
- Please include the email address used when reaching out so we can locate and remove matching records.
- Verified deletion requests are processed within **7 business days**.`;

  const content =
    mode === 'privacy'
      ? app?.privacyPolicy?.trim() || defaultPrivacyContent
      : app?.dataDeletionInfo?.trim() || defaultDeletionContent;

  return (
    <SiteShell siteSettings={siteSettings} customPages={customPages} apps={apps} heroBgHeader={isMissing}>
      {loading ? (
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-6 animate-pulse">
          <div className="h-8 bg-neutral-100 rounded-xl w-48" />
          <div className="h-56 bg-neutral-100 rounded-2xl" />
        </div>
      ) : isMissing || !app ? (
        <NotFoundContent
          brandName={brandName}
          title="App record"
          accentTitle="not found"
          description="We could not find an app matching this legal page."
          backTo="/apps"
          backLabel="View all apps"
          appsVisible={siteSettings.appsVisible !== false}
          blogVisible={siteSettings.blogVisible !== false}
        />
      ) : (
        <>
          <section className="w-full bg-[#fff0ea]/70 border-b border-neutral-100 py-8 sm:py-10">
            <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
              <Link
                to={`/apps/${app.slug}`}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-600 hover:text-neutral-950 mb-4"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to {appName}</span>
              </Link>

              <div className="flex items-center gap-2 text-xs font-semibold text-[#7c3aed] mb-2">
                {mode === 'privacy' ? <ShieldCheck className="w-4 h-4" /> : <Trash2 className="w-4 h-4" />}
                <span>{mode === 'privacy' ? 'App Privacy Policy' : 'Data Safety & Deletion'}</span>
              </div>

              <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-neutral-950">
                {appName} — {mode === 'privacy' ? 'Privacy Policy' : 'Account & Data Deletion'}
              </h1>

              <div className="mt-5 flex flex-wrap items-center gap-2">
                <Link
                  to={`/apps/${app.slug}/privacy`}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    mode === 'privacy'
                      ? 'bg-neutral-950 text-white'
                      : 'bg-white border border-neutral-200 text-neutral-700 hover:text-neutral-950'
                  }`}
                >
                  Privacy Policy
                </Link>
                <Link
                  to={`/apps/${app.slug}/delete-account`}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    mode === 'delete-account'
                      ? 'bg-neutral-950 text-white'
                      : 'bg-white border border-neutral-200 text-neutral-700 hover:text-neutral-950'
                  }`}
                >
                  Account &amp; Data Deletion
                </Link>
              </div>
            </div>
          </section>

          <section className="w-full bg-white py-8 sm:py-10">
            <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
              <RichContent content={content} />

              <div className="rounded-2xl border border-neutral-200 bg-neutral-50/70 p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="text-xs text-neutral-600">
                  Need direct assistance for <strong className="text-neutral-900">{appName}</strong>?
                </div>
                {supportEmail ? (
                  <a
                    href={`mailto:${supportEmail}?subject=${encodeURIComponent(`${appName} ${mode === 'privacy' ? 'Privacy' : 'Data Deletion'} Request`)}`}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 transition-colors"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Email {supportEmail}</span>
                  </a>
                ) : (
                  <Link
                    to="/#contact"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 transition-colors"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Contact {brandName}</span>
                  </Link>
                )}
              </div>
            </div>
          </section>
        </>
      )}
    </SiteShell>
  );
}
