import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  Mail,
  Plus,
  Save,
  Send,
  Trash2,
} from 'lucide-react';
import { AdminModuleSkeleton } from '../../components/LoadingSkeleton.tsx';
import { useAuth } from '../../lib/authContext.tsx';
import { buildRecommendedRobotsTxt } from '../../lib/robotsTxt.ts';
import { applySiteFavicon } from '../../lib/seoHead.ts';
import type { NotificationSettings, SiteSettings } from '../../types/cms.ts';
import { MediaPickerModal } from './MediaModule.tsx';

const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  enabled: false,
  notifyEmail: '',
  notifyOnContact: true,
  notifyOnWaitlist: true,
  sendTesterConfirmation: false,
  fromName: 'Thard Studio',
  fromEmail: '',
};

export function SiteSettingsModule() {
  const { authFetch } = useAuth();
  const [form, setForm] = useState<SiteSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [notifStatus, setNotifStatus] = useState<{
    providerConfigured: boolean;
    enabled: boolean;
    notifyEmail: string;
  } | null>(null);
  const [testingEmail, setTestingEmail] = useState(false);
  const [testEmailFeedback, setTestEmailFeedback] = useState<{
    text: string;
    tone: 'ok' | 'err';
  } | null>(null);

  useEffect(() => {
    setError(null);
    authFetch('/api/admin/site')
      .then(async (r) => {
        if (!r.ok) {
          const json = await r.json().catch(() => ({}));
          throw new Error(json.error || 'Failed to load site settings');
        }
        return r.json();
      })
      .then((d: SiteSettings) => {
        setForm({
          ...d,
          notificationSettingsJson: {
            ...DEFAULT_NOTIFICATION_SETTINGS,
            ...(d.notificationSettingsJson || {}),
          },
        });
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load site settings'))
      .finally(() => setLoading(false));

    authFetch('/api/admin/notifications/status')
      .then(async (r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setNotifStatus(d);
      })
      .catch(() => {});
  }, [authFetch]);

  const updateNotif = (patch: Partial<NotificationSettings>) => {
    setForm((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        notificationSettingsJson: {
          ...DEFAULT_NOTIFICATION_SETTINGS,
          ...(prev.notificationSettingsJson || {}),
          ...patch,
        },
      };
    });
  };

  const handleSendTestEmail = async () => {
    if (!form) return;
    setTestingEmail(true);
    setTestEmailFeedback(null);
    try {
      const targetEmail = (form.notificationSettingsJson?.notifyEmail || '').trim();
      const res = await authFetch('/api/admin/notifications/test', {
        method: 'POST',
        body: JSON.stringify(targetEmail ? { to: targetEmail } : {}),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || 'Failed to send test email');
      }
      setTestEmailFeedback({
        text: json.message || `Test email sent to ${targetEmail || 'configured recipient'}.`,
        tone: 'ok',
      });
    } catch (err) {
      setTestEmailFeedback({
        text: err instanceof Error ? err.message : 'Failed to send test email',
        tone: 'err',
      });
    } finally {
      setTestingEmail(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setStatus(null);
    setError(null);
    try {
      const res = await authFetch('/api/admin/site', {
        method: 'PUT',
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Save failed');
      setForm(json);
      applySiteFavicon(json.logoUrl);
      window.dispatchEvent(
        new CustomEvent('thard-branding-updated', {
          detail: { brandName: json.brandName, logoUrl: json.logoUrl },
        }),
      );
      setStatus('Site settings saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <AdminModuleSkeleton variant="form" />;
  }

  if (!form) {
    return (
      <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700">
        {error || 'Failed to load site settings.'}
      </div>
    );
  }

  const moveNav = (idx: number, dir: -1 | 1) => {
    const next = [...form.navLinksJson];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    setForm({ ...form, navLinksJson: next });
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {/* Brand & Logo */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4">
        <h2 className="font-display text-base font-bold text-neutral-950">
          Brand Identity & SEO
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
              Brand Name
            </label>
            <input
              type="text"
              required
              value={form.brandName}
              onChange={(e) => setForm({ ...form, brandName: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm outline-none focus:border-[#7c3aed]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
              Tagline
            </label>
            <input
              type="text"
              required
              value={form.tagline}
              onChange={(e) => setForm({ ...form, tagline: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm outline-none focus:border-[#7c3aed]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
            Brand & Footer Description
          </label>
          <textarea
            rows={2}
            required
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm outline-none focus:border-[#7c3aed]"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
              Brand Logo &amp; Favicon URL (leave blank for default mark)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={form.logoUrl || ''}
                onChange={(e) => setForm({ ...form, logoUrl: e.target.value || null })}
                placeholder="/uploads/logo.png"
                className="flex-1 px-3.5 py-2 rounded-xl border border-neutral-200 text-sm outline-none focus:border-[#7c3aed]"
              />
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-neutral-200 text-xs font-semibold hover:bg-neutral-50 cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>Choose</span>
              </button>
            </div>
          </div>

          <div className="flex items-end pb-1">
            <label className="inline-flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={form.pricingVisible}
                onChange={(e) => setForm({ ...form, pricingVisible: e.target.checked })}
                className="w-4 h-4 accent-[#7c3aed]"
              />
              <span className="text-sm font-medium text-neutral-800">
                Show Pricing section on public homepage
              </span>
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-neutral-100">
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
              SEO Meta Title
            </label>
            <input
              type="text"
              required
              value={form.seoTitle}
              onChange={(e) => setForm({ ...form, seoTitle: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm outline-none focus:border-[#7c3aed]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
              SEO Meta Description
            </label>
            <input
              type="text"
              required
              value={form.seoDescription}
              onChange={(e) => setForm({ ...form, seoDescription: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm outline-none focus:border-[#7c3aed]"
            />
          </div>
        </div>
      </div>

      {/* Navigation Links */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-neutral-950">
            Navigation Links
          </h2>
          <button
            type="button"
            onClick={() =>
              setForm({
                ...form,
                navLinksJson: [
                  ...form.navLinksJson,
                  { label: 'New Link', href: '#apps', openInNewTab: false },
                ],
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 text-xs font-semibold hover:bg-neutral-50 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add link</span>
          </button>
        </div>

        <div className="space-y-2.5">
          {form.navLinksJson.map((link, idx) => (
            <div key={idx} className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
              <input
                type="text"
                value={link.label}
                onChange={(e) => {
                  const next = [...form.navLinksJson];
                  next[idx] = { ...next[idx], label: e.target.value };
                  setForm({ ...form, navLinksJson: next });
                }}
                placeholder="Label"
                className="flex-1 px-3 py-2 rounded-xl border border-neutral-200 text-sm"
              />
              <input
                type="text"
                value={link.href}
                onChange={(e) => {
                  const next = [...form.navLinksJson];
                  next[idx] = { ...next[idx], href: e.target.value };
                  setForm({ ...form, navLinksJson: next });
                }}
                placeholder="#section or /blog"
                className="flex-1 px-3 py-2 rounded-xl border border-neutral-200 text-sm font-mono"
              />
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(link.openInNewTab)}
                title={
                  link.openInNewTab
                    ? 'Opens in a new browser tab or window (click to open in same tab)'
                    : 'Opens in the same tab (click to open in a new tab or window)'
                }
                onClick={() => {
                  const next = [...form.navLinksJson];
                  next[idx] = { ...next[idx], openInNewTab: !link.openInNewTab };
                  setForm({ ...form, navLinksJson: next });
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  link.openInNewTab
                    ? 'bg-[#7c3aed]/10 border-[#7c3aed]/40 text-[#7c3aed]'
                    : 'bg-white border-neutral-200 text-neutral-500 hover:bg-neutral-50'
                }`}
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>New tab</span>
              </button>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => moveNav(idx, -1)}
                  aria-label="Move up"
                  className="p-2 rounded-lg border border-neutral-200 hover:bg-neutral-50 cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => moveNav(idx, 1)}
                  aria-label="Move down"
                  className="p-2 rounded-lg border border-neutral-200 hover:bg-neutral-50 cursor-pointer"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setForm({
                      ...form,
                      navLinksJson: form.navLinksJson.filter((_, i) => i !== idx),
                    })
                  }
                  aria-label="Remove nav link"
                  className="p-2 rounded-lg text-neutral-400 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Social Links & Footer Groups */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-neutral-950">Social Links</h2>
            <button
              type="button"
              onClick={() =>
                setForm({
                  ...form,
                  socialLinksJson: [
                    ...form.socialLinksJson,
                    { platform: 'X', url: 'https://x.com' },
                  ],
                })
              }
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-neutral-200 text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>
          <div className="space-y-2.5">
            {form.socialLinksJson.map((s, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  value={s.platform}
                  onChange={(e) => {
                    const next = [...form.socialLinksJson];
                    next[idx] = { ...next[idx], platform: e.target.value };
                    setForm({ ...form, socialLinksJson: next });
                  }}
                  className="w-28 px-3 py-2 rounded-xl border border-neutral-200 text-sm"
                />
                <input
                  type="text"
                  value={s.url}
                  onChange={(e) => {
                    const next = [...form.socialLinksJson];
                    next[idx] = { ...next[idx], url: e.target.value };
                    setForm({ ...form, socialLinksJson: next });
                  }}
                  className="flex-1 px-3 py-2 rounded-xl border border-neutral-200 text-sm font-mono"
                />
                <button
                  type="button"
                  onClick={() =>
                    setForm({
                      ...form,
                      socialLinksJson: form.socialLinksJson.filter((_, i) => i !== idx),
                    })
                  }
                  className="p-2 text-neutral-400 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-neutral-950">Footer Columns</h2>
            <button
              type="button"
              onClick={() =>
                setForm({
                  ...form,
                  footerLinksJson: [
                    ...form.footerLinksJson,
                    { title: 'Column', links: [{ label: 'Link', href: '/' }] },
                  ],
                })
              }
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-neutral-200 text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add column</span>
            </button>
          </div>
          <div className="space-y-4">
            {form.footerLinksJson.map((col, cIdx) => (
              <div key={cIdx} className="rounded-xl border border-neutral-200 p-3.5 space-y-2">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={col.title}
                    onChange={(e) => {
                      const next = [...form.footerLinksJson];
                      next[cIdx] = { ...next[cIdx], title: e.target.value };
                      setForm({ ...form, footerLinksJson: next });
                    }}
                    className="flex-1 px-3 py-1.5 rounded-lg border border-neutral-200 text-xs font-bold"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const next = [...form.footerLinksJson];
                      next[cIdx] = {
                        ...next[cIdx],
                        links: [...next[cIdx].links, { label: 'New', href: '#' }],
                      };
                      setForm({ ...form, footerLinksJson: next });
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-neutral-200 text-[11px] font-semibold cursor-pointer"
                  >
                    + Link
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setForm({
                        ...form,
                        footerLinksJson: form.footerLinksJson.filter((_, i) => i !== cIdx),
                      })
                    }
                    className="p-1 text-neutral-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                {col.links.map((lk, lIdx) => (
                  <div key={lIdx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={lk.label}
                      onChange={(e) => {
                        const next = [...form.footerLinksJson];
                        const links = [...next[cIdx].links];
                        links[lIdx] = { ...links[lIdx], label: e.target.value };
                        next[cIdx] = { ...next[cIdx], links };
                        setForm({ ...form, footerLinksJson: next });
                      }}
                      className="flex-1 px-2.5 py-1 rounded-lg border border-neutral-200 text-xs"
                    />
                    <input
                      type="text"
                      value={lk.href}
                      onChange={(e) => {
                        const next = [...form.footerLinksJson];
                        const links = [...next[cIdx].links];
                        links[lIdx] = { ...links[lIdx], href: e.target.value };
                        next[cIdx] = { ...next[cIdx], links };
                        setForm({ ...form, footerLinksJson: next });
                      }}
                      className="flex-1 px-2.5 py-1 rounded-lg border border-neutral-200 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const next = [...form.footerLinksJson];
                        next[cIdx] = {
                          ...next[cIdx],
                          links: next[cIdx].links.filter((_, i) => i !== lIdx),
                        };
                        setForm({ ...form, footerLinksJson: next });
                      }}
                      className="p-1 text-neutral-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Public Ads & SEO Files (/app-ads.txt, /ads.txt, /robots.txt) */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-5">
        <div>
          <h2 className="font-display text-base font-bold text-neutral-950">
            Public Ads Verification &amp; SEO Crawler Files
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Served publicly as plain text so ad networks, search engines, and anyone with the link can verify them.
          </p>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="site-app-ads-txt" className="text-xs font-semibold text-neutral-800">
              Mobile App Ads (/app-ads.txt)
            </label>
            <a
              href="/app-ads.txt"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
            >
              <span>Open /app-ads.txt</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          <textarea
            id="site-app-ads-txt"
            rows={3}
            value={form.appAdsTxt || ''}
            onChange={(e) => setForm({ ...form, appAdsTxt: e.target.value })}
            placeholder="google.com, pub-0000000000000000, DIRECT, f08c47fec0942fa0"
            className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 text-xs font-mono leading-relaxed outline-none focus:border-[#7c3aed]"
          />
        </div>

        <div className="space-y-2 pt-3 border-t border-neutral-100">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="site-ads-txt" className="text-xs font-semibold text-neutral-800">
              Web Ads (/ads.txt)
            </label>
            <a
              href="/ads.txt"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
            >
              <span>Open /ads.txt</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          <textarea
            id="site-ads-txt"
            rows={3}
            value={form.adsTxt || ''}
            onChange={(e) => setForm({ ...form, adsTxt: e.target.value })}
            placeholder="google.com, pub-0000000000000000, DIRECT, f08c47fec0942fa0"
            className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 text-xs font-mono leading-relaxed outline-none focus:border-[#7c3aed]"
          />
        </div>

        <div className="space-y-2 pt-3 border-t border-neutral-100">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="site-robots-txt" className="text-xs font-semibold text-neutral-800">
              Robots Crawler Rules (/robots.txt — blank uses automatic SEO default)
            </label>
            <a
              href="/robots.txt"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
            >
              <span>Open /robots.txt</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          <textarea
            id="site-robots-txt"
            rows={6}
            value={form.robotsTxt || ''}
            onChange={(e) => setForm({ ...form, robotsTxt: e.target.value })}
            placeholder={buildRecommendedRobotsTxt(window.location.origin).trim()}
            className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 text-xs font-mono leading-relaxed outline-none focus:border-[#7c3aed]"
          />
        </div>
      </div>

      {/* Email Notifications */}
      {(() => {
        const notif: NotificationSettings = {
          ...DEFAULT_NOTIFICATION_SETTINGS,
          ...(form.notificationSettingsJson || {}),
        };
        return (
          <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="w-9 h-9 rounded-xl bg-violet-50 text-[#7c3aed] flex items-center justify-center shrink-0">
                  <Mail className="w-4 h-4" />
                </span>
                <div>
                  <h2 className="font-display text-base font-bold text-neutral-950">
                    Email Notifications
                  </h2>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    Get automatic email alerts when visitors submit a contact message or join a beta waitlist.
                  </p>
                </div>
              </div>

              {notifStatus && (
                <div
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[11px] font-semibold ${
                    notifStatus.providerConfigured
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-amber-200 bg-amber-50 text-amber-800'
                  }`}
                >
                  {notifStatus.providerConfigured ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Email service connected</span>
                    </>
                  ) : (
                    <>
                      <AlertCircle className="w-3.5 h-3.5" />
                      <span>Server key not configured</span>
                    </>
                  )}
                </div>
              )}
            </div>

            {notifStatus && !notifStatus.providerConfigured && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900 leading-relaxed">
                To send live emails, set <span className="font-mono font-semibold">RESEND_API_KEY</span>{' '}
                in your server environment (and optionally{' '}
                <span className="font-mono font-semibold">NOTIFICATION_FROM_EMAIL</span> and{' '}
                <span className="font-mono font-semibold">NOTIFICATION_TO_EMAIL</span>). You can save
                your preferences now and send a test email once connected.
              </div>
            )}

            <label className="inline-flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={notif.enabled}
                onChange={(e) => updateNotif({ enabled: e.target.checked })}
                className="w-4 h-4 accent-[#7c3aed]"
              />
              <span className="text-sm font-semibold text-neutral-900">
                Enable email notifications
              </span>
            </label>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                  Recipient Email (receives admin alerts)
                </label>
                <input
                  type="email"
                  value={notif.notifyEmail}
                  onChange={(e) => updateNotif({ notifyEmail: e.target.value })}
                  placeholder="you@yourdomain.com"
                  className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm outline-none focus:border-[#7c3aed]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                  Sender Name
                </label>
                <input
                  type="text"
                  value={notif.fromName}
                  onChange={(e) => updateNotif({ fromName: e.target.value })}
                  placeholder="Thard Studio"
                  className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm outline-none focus:border-[#7c3aed]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                Sender Email (optional — must be verified with your email provider)
              </label>
              <input
                type="email"
                value={notif.fromEmail}
                onChange={(e) => updateNotif({ fromEmail: e.target.value })}
                placeholder="notifications@yourdomain.com"
                className="w-full md:max-w-md px-3.5 py-2 rounded-xl border border-neutral-200 text-sm outline-none focus:border-[#7c3aed]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-neutral-100">
              <label className="flex items-start gap-2.5 p-3 rounded-xl border border-neutral-200 hover:bg-neutral-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={notif.notifyOnContact}
                  onChange={(e) => updateNotif({ notifyOnContact: e.target.checked })}
                  className="w-4 h-4 mt-0.5 accent-[#7c3aed]"
                />
                <span className="text-xs leading-snug">
                  <span className="font-semibold text-neutral-900 block">Contact messages</span>
                  <span className="text-neutral-500">Alert on every new inquiry</span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-xl border border-neutral-200 hover:bg-neutral-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={notif.notifyOnWaitlist}
                  onChange={(e) => updateNotif({ notifyOnWaitlist: e.target.checked })}
                  className="w-4 h-4 mt-0.5 accent-[#7c3aed]"
                />
                <span className="text-xs leading-snug">
                  <span className="font-semibold text-neutral-900 block">Waitlist signups</span>
                  <span className="text-neutral-500">Alert when a tester joins</span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-xl border border-neutral-200 hover:bg-neutral-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={notif.sendTesterConfirmation}
                  onChange={(e) => updateNotif({ sendTesterConfirmation: e.target.checked })}
                  className="w-4 h-4 mt-0.5 accent-[#7c3aed]"
                />
                <span className="text-xs leading-snug">
                  <span className="font-semibold text-neutral-900 block">Tester confirmation</span>
                  <span className="text-neutral-500">Auto-reply to waitlist email</span>
                </span>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                disabled={testingEmail || !notifStatus?.providerConfigured}
                onClick={handleSendTestEmail}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-800 hover:bg-neutral-50 disabled:opacity-50 cursor-pointer"
              >
                {testingEmail ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>Send test email</span>
              </button>
              <span className="text-[11px] text-neutral-500">
                Save your settings first so new preferences apply to incoming form submissions.
              </span>
            </div>

            {testEmailFeedback && (
              <div
                className={`rounded-xl border px-4 py-2.5 text-xs ${
                  testEmailFeedback.tone === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                {testEmailFeedback.text}
              </div>
            )}
          </div>
        );
      })()}

      {status && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs text-emerald-700">
          {status}
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-xs text-red-700">
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={saving}
        className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-neutral-950 text-white text-sm font-semibold hover:bg-neutral-800 cursor-pointer"
      >
        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
        <span>Save Site Settings</span>
      </button>

      <MediaPickerModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSelect={(url) => setForm({ ...form, logoUrl: url })}
      />
    </form>
  );
}
