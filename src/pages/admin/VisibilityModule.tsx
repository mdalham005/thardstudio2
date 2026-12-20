import { useEffect, useState } from 'react';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { useAuth } from '../../lib/authContext.tsx';
import { normalizeFooterConfig, normalizeHeaderConfig } from '../../lib/siteDefaults.ts';
import type { SiteSettings } from '../../types/cms.ts';

type VisibilityKey =
  | 'heroVisible'
  | 'offerBarVisible'
  | 'logoStripVisible'
  | 'appsVisible'
  | 'upcomingAppsVisible'
  | 'waitlistVisible'
  | 'appsWaitlistVisible'
  | 'howWeWorkVisible'
  | 'servicesVisible'
  | 'pricingVisible'
  | 'faqVisible'
  | 'blogVisible'
  | 'contactVisible';

interface FeatureToggleDef {
  key: VisibilityKey;
  title: string;
  description: string;
  sectionAnchor?: string;
}

const FEATURES: FeatureToggleDef[] = [
  {
    key: 'heroVisible',
    title: 'Hero Showcase',
    description: 'Top headline, action buttons, interactive phone card, and featured app tiles.',
  },
  {
    key: 'offerBarVisible',
    title: 'Announcement & Offer Bar',
    description: 'Countdown / release announcement strip directly beneath the hero.',
  },
  {
    key: 'logoStripVisible',
    title: 'App Logo Strip',
    description: 'Compact horizontal strip of your released app icons across the top.',
  },
  {
    key: 'appsVisible',
    title: 'Released Apps Showcase',
    description: 'Horizontal 2-column app cards with custom icons and download links.',
    sectionAnchor: '#apps',
  },
  {
    key: 'upcomingAppsVisible',
    title: 'Upcoming Apps (Closed Testing)',
    description: 'Preview apps currently in closed testing, TestFlight, or private beta.',
    sectionAnchor: '#upcoming',
  },
  {
    key: 'waitlistVisible',
    title: 'Beta Tester Waitlist Signup (Homepage)',
    description: 'Email signup card for early access and closed-track beta invites on the homepage.',
    sectionAnchor: '#upcoming',
  },
  {
    key: 'appsWaitlistVisible',
    title: 'Apps Page Waitlist Signup (/apps)',
    description: 'Show or hide the beta tester waitlist signup card on the Apps page.',
  },
  {
    key: 'howWeWorkVisible',
    title: 'How We Work',
    description: 'Three-step studio process cards explaining how your apps are built.',
    sectionAnchor: '#how-we-work',
  },
  {
    key: 'servicesVisible',
    title: 'Studio Services',
    description: 'Sticky overview paired with numbered design and engineering service cards.',
    sectionAnchor: '#services',
  },
  {
    key: 'pricingVisible',
    title: 'Pricing Packages',
    description: 'Tiered studio pricing cards and deliverables.',
    sectionAnchor: '#pricing',
  },
  {
    key: 'faqVisible',
    title: 'FAQ Accordion',
    description: 'Expandable questions and answers section.',
    sectionAnchor: '#faq',
  },
  {
    key: 'blogVisible',
    title: 'Latest Blog Posts',
    description: 'Three most recent published articles on the public homepage.',
    sectionAnchor: '#blog',
  },
  {
    key: 'contactVisible',
    title: 'Contact Form',
    description: 'Inquiry form section and header contact icon shortcut.',
    sectionAnchor: '#contact',
  },
];

export function VisibilityModule() {
  const { authFetch } = useAuth();
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    authFetch('/api/admin/site')
      .then(async (r) => {
        if (!r.ok) {
          const json = await r.json().catch(() => ({}));
          throw new Error(json.error || 'Failed to load feature visibility settings');
        }
        return r.json();
      })
      .then((data) => setSettings(data))
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load feature visibility settings'),
      )
      .finally(() => setLoading(false));
  }, [authFetch]);

  const toggleFeature = async (key: VisibilityKey) => {
    if (!settings) return;
    const nextValue = !settings[key];
    setSavingKey(key);
    setError(null);

    // Optimistic update
    setSettings({ ...settings, [key]: nextValue });

    try {
      const res = await authFetch('/api/admin/site/visibility', {
        method: 'PATCH',
        body: JSON.stringify({ [key]: nextValue }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to update toggle');
      setSettings(json);
    } catch (err) {
      setSettings({ ...settings, [key]: !nextValue });
      setError(err instanceof Error ? err.message : 'Failed to update toggle');
    } finally {
      setSavingKey(null);
    }
  };

  const toggleMoreMenu = async () => {
    if (!settings) return;
    const currentHeader = normalizeHeaderConfig(settings.headerConfigJson);
    const currentFooter = normalizeFooterConfig(settings.footerConfigJson);
    const nextValue = !currentHeader.showMoreMenu;
    const nextHeader = { ...currentHeader, showMoreMenu: nextValue };
    setSavingKey('moreMenu');
    setError(null);
    setSettings({ ...settings, headerConfigJson: nextHeader });
    try {
      const res = await authFetch('/api/admin/site/header-footer', {
        method: 'PATCH',
        body: JSON.stringify({
          navLinksJson: settings.navLinksJson,
          footerLinksJson: settings.footerLinksJson,
          socialLinksJson: settings.socialLinksJson,
          headerConfigJson: nextHeader,
          footerConfigJson: currentFooter,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to update More dropdown visibility');
      setSettings(json);
    } catch (err) {
      setSettings({ ...settings, headerConfigJson: currentHeader });
      setError(err instanceof Error ? err.message : 'Failed to update toggle');
    } finally {
      setSavingKey(null);
    }
  };

  const setAll = async (visible: boolean) => {
    if (!settings) return;
    setSavingKey('all');
    setError(null);
    const payload = FEATURES.reduce(
      (acc, feat) => ({ ...acc, [feat.key]: visible }),
      {} as Record<VisibilityKey, boolean>,
    );
    try {
      const res = await authFetch('/api/admin/site/visibility', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to update all toggles');
      setSettings(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update all toggles');
    } finally {
      setSavingKey(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-3 animate-pulse">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="h-20 rounded-2xl bg-neutral-100" />
        ))}
      </div>
    );
  }

  if (!settings) {
    return (
      <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700">
        {error || 'Failed to load feature visibility settings.'}
      </div>
    );
  }

  const activeCount = FEATURES.filter((f) => settings[f.key] !== false).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm text-neutral-600">
            Turn any feature or section on or off on your public homepage. Hidden sections also hide their matching header and footer shortcuts automatically.
          </p>
          <p className="mt-1 font-mono text-xs text-neutral-500 tabular-nums">
            {activeCount} of {FEATURES.length} features visible
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={savingKey === 'all'}
            onClick={() => setAll(true)}
            className="px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-800 hover:bg-neutral-50 cursor-pointer whitespace-nowrap"
          >
            Show all
          </button>
          <button
            type="button"
            disabled={savingKey === 'all'}
            onClick={() => setAll(false)}
            className="px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-600 hover:bg-neutral-50 cursor-pointer whitespace-nowrap"
          >
            Hide all
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      <div className="rounded-2xl border border-neutral-200 bg-white divide-y divide-neutral-100">
        {(() => {
          const moreOn = normalizeHeaderConfig(settings.headerConfigJson).showMoreMenu;
          const busyMore = savingKey === 'moreMenu' || savingKey === 'all';
          return (
            <div className="p-4 sm:p-5 flex items-center justify-between gap-4 bg-[#fff0ea]/40 hover:bg-[#fff0ea]/60 transition-colors">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-sm font-bold text-neutral-950">
                    Header “More” Dropdown Menu
                  </span>
                  <span aria-hidden="true" className="text-neutral-300">
                    ·
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-medium ${
                      moreOn ? 'text-emerald-700' : 'text-neutral-500'
                    }`}
                  >
                    {moreOn ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    <span>{moreOn ? 'Visible on public header' : 'Hidden from public header'}</span>
                  </span>
                </div>
                <p className="text-xs text-neutral-500 mt-1">
                  Dropdown menu in the top navigation bar for showing extra pages and links.
                </p>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={moreOn}
                aria-label="Toggle Header More Dropdown Menu"
                disabled={busyMore}
                onClick={toggleMoreMenu}
                className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7c3aed] disabled:opacity-60 ${
                  moreOn ? 'bg-neutral-950' : 'bg-neutral-200'
                }`}
              >
                <span
                  className={`pointer-events-none inline-flex h-5 w-5 transform items-center justify-center rounded-full bg-white shadow-sm transition-transform ${
                    moreOn ? 'translate-x-5' : 'translate-x-0.5'
                  }`}
                >
                  {busyMore && <Loader2 className="w-3 h-3 animate-spin text-neutral-500" />}
                </span>
              </button>
            </div>
          );
        })()}

        {FEATURES.map((feat) => {
          const isOn = settings[feat.key] !== false;
          const busy = savingKey === feat.key || savingKey === 'all';
          return (
            <div
              key={feat.key}
              className="p-4 sm:p-5 flex items-center justify-between gap-4 hover:bg-neutral-50/50 transition-colors"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-sm font-bold text-neutral-950">
                    {feat.title}
                  </span>
                  <span aria-hidden="true" className="text-neutral-300">
                    ·
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-medium ${
                      isOn ? 'text-emerald-700' : 'text-neutral-500'
                    }`}
                  >
                    {isOn ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    <span>{isOn ? 'Visible on public page' : 'Hidden from public page'}</span>
                  </span>
                </div>
                <p className="text-xs text-neutral-500 mt-1">{feat.description}</p>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={isOn}
                aria-label={`Toggle ${feat.title}`}
                disabled={busy}
                onClick={() => toggleFeature(feat.key)}
                className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7c3aed] disabled:opacity-60 ${
                  isOn ? 'bg-neutral-950' : 'bg-neutral-200'
                }`}
              >
                <span
                  className={`pointer-events-none inline-flex h-5 w-5 transform items-center justify-center rounded-full bg-white shadow-sm transition-transform ${
                    isOn ? 'translate-x-5' : 'translate-x-0.5'
                  }`}
                >
                  {busy && <Loader2 className="w-3 h-3 animate-spin text-neutral-500" />}
                </span>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
