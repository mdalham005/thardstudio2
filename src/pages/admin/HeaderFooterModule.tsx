import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  PanelBottom,
  PanelTop,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../lib/authContext.tsx';
import {
  DEFAULT_FOOTER_CONFIG,
  DEFAULT_HEADER_CONFIG,
  normalizeFooterConfig,
  normalizeHeaderConfig,
} from '../../lib/siteDefaults.ts';
import type { CustomPage, FooterConfig, HeaderConfig, SiteSettings } from '../../types/cms.ts';

function ToggleRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-4 rounded-xl border border-neutral-200/80 px-4 py-3 cursor-pointer hover:bg-neutral-50/70 transition-colors">
      <div className="min-w-0">
        <div className="text-xs font-semibold text-neutral-900">{label}</div>
        {hint && <div className="text-[11px] text-neutral-500 mt-0.5">{hint}</div>}
      </div>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="w-4 h-4 accent-[#7c3aed] shrink-0 cursor-pointer"
      />
    </label>
  );
}

export function HeaderFooterModule() {
  const { authFetch } = useAuth();
  const [site, setSite] = useState<SiteSettings | null>(null);
  const [customPages, setCustomPages] = useState<CustomPage[]>([]);
  const [headerCfg, setHeaderCfg] = useState<HeaderConfig>(DEFAULT_HEADER_CONFIG);
  const [footerCfg, setFooterCfg] = useState<FooterConfig>(DEFAULT_FOOTER_CONFIG);
  const [activeTab, setActiveTab] = useState<'header' | 'footer'>('header');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [togglingMore, setTogglingMore] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    Promise.all([
      authFetch('/api/admin/site').then(async (r) => {
        if (!r.ok) {
          const json = await r.json().catch(() => ({}));
          throw new Error(json.error || 'Failed to load header & footer settings');
        }
        return r.json();
      }),
      authFetch('/api/admin/pages')
        .then((r) => (r.ok ? r.json() : []))
        .catch(() => []),
    ])
      .then(([data, pagesData]: [SiteSettings, CustomPage[]]) => {
        setSite(data);
        setHeaderCfg(normalizeHeaderConfig(data.headerConfigJson));
        setFooterCfg(normalizeFooterConfig(data.footerConfigJson));
        setCustomPages(Array.isArray(pagesData) ? pagesData : []);
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load header & footer settings'),
      )
      .finally(() => setLoading(false));
  }, [authFetch]);

  const toggleMorePublic = async () => {
    if (!site) return;
    const nextVal = !headerCfg.showMoreMenu;
    const nextHeaderCfg = { ...headerCfg, showMoreMenu: nextVal };
    setHeaderCfg(nextHeaderCfg);
    setTogglingMore(true);
    setError(null);
    setStatus(null);
    try {
      const res = await authFetch('/api/admin/site/header-footer', {
        method: 'PATCH',
        body: JSON.stringify({
          navLinksJson: site.navLinksJson,
          footerLinksJson: site.footerLinksJson,
          socialLinksJson: site.socialLinksJson,
          headerConfigJson: nextHeaderCfg,
          footerConfigJson: footerCfg,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to toggle More menu visibility');
      setSite(json);
      setHeaderCfg(normalizeHeaderConfig(json.headerConfigJson));
      setStatus(
        nextVal
          ? 'Header "More" dropdown turned ON for public visitors.'
          : 'Header "More" dropdown turned OFF for public visitors.',
      );
    } catch (err) {
      setHeaderCfg(headerCfg);
      setError(err instanceof Error ? err.message : 'Toggle failed');
    } finally {
      setTogglingMore(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!site) return;
    setSaving(true);
    setStatus(null);
    setError(null);

    try {
      const res = await authFetch('/api/admin/site/header-footer', {
        method: 'PATCH',
        body: JSON.stringify({
          navLinksJson: site.navLinksJson,
          footerLinksJson: site.footerLinksJson,
          socialLinksJson: site.socialLinksJson,
          headerConfigJson: headerCfg,
          footerConfigJson: footerCfg,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to save changes');
      setSite(json);
      setHeaderCfg(normalizeHeaderConfig(json.headerConfigJson));
      setFooterCfg(normalizeFooterConfig(json.footerConfigJson));
      setStatus('Header & footer controls saved and published.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-12 rounded-2xl bg-neutral-100 w-72" />
        <div className="h-80 rounded-2xl bg-neutral-100" />
      </div>
    );
  }

  if (!site) {
    return (
      <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700">
        {error || 'Failed to load header & footer settings.'}
      </div>
    );
  }

  const moveNav = (idx: number, dir: -1 | 1) => {
    const next = [...site.navLinksJson];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    setSite({ ...site, navLinksJson: next });
  };

  const quickAddNav = (label: string, href: string) => {
    if (site.navLinksJson.some((l) => l.href === href)) return;
    setSite({
      ...site,
      navLinksJson: [...site.navLinksJson, { label, href, openInNewTab: false }],
    });
  };

  const moveMoreLink = (idx: number, dir: -1 | 1) => {
    const next = [...headerCfg.moreMenuLinks];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    setHeaderCfg({ ...headerCfg, moreMenuLinks: next });
  };

  const quickAddMoreLink = (label: string, href: string) => {
    if (headerCfg.moreMenuLinks.some((l) => l.href === href)) return;
    setHeaderCfg({
      ...headerCfg,
      moreMenuLinks: [...headerCfg.moreMenuLinks, { label, href, openInNewTab: false }],
    });
  };

  const moveFooterColumn = (idx: number, dir: -1 | 1) => {
    const next = [...site.footerLinksJson];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    setSite({ ...site, footerLinksJson: next });
  };

  const moveFooterLink = (colIdx: number, linkIdx: number, dir: -1 | 1) => {
    const next = [...site.footerLinksJson];
    const links = [...next[colIdx].links];
    const target = linkIdx + dir;
    if (target < 0 || target >= links.length) return;
    [links[linkIdx], links[target]] = [links[target], links[linkIdx]];
    next[colIdx] = { ...next[colIdx], links };
    setSite({ ...site, footerLinksJson: next });
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1.5 p-1.5 rounded-xl bg-white border border-neutral-200">
          <button
            type="button"
            onClick={() => setActiveTab('header')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'header'
                ? 'bg-neutral-950 text-white'
                : 'text-neutral-600 hover:text-neutral-950'
            }`}
          >
            <PanelTop className="w-4 h-4" />
            <span>Header Controls</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('footer')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'footer'
                ? 'bg-neutral-950 text-white'
                : 'text-neutral-600 hover:text-neutral-950'
            }`}
          >
            <PanelBottom className="w-4 h-4" />
            <span>Footer Controls</span>
          </button>
        </div>

        <a
          href="/"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-50 whitespace-nowrap"
        >
          <span>Preview live site</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      {activeTab === 'header' ? (
        <div className="space-y-6">
          {/* Header Spacing, Layout & Colors */}
          <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-neutral-950">
                  Header Layout, Spacing &amp; Appearance
                </h2>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Control top margin before the header, navigation alignment, sticky behavior, colors, and action buttons.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHeaderCfg(DEFAULT_HEADER_CONFIG)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset defaults</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                  Margin Before Header
                </label>
                <select
                  value={headerCfg.topMargin}
                  onChange={(e) =>
                    setHeaderCfg({
                      ...headerCfg,
                      topMargin: e.target.value as HeaderConfig['topMargin'],
                    })
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm bg-white"
                >
                  <option value="none">None (0px)</option>
                  <option value="sm">Small (12px)</option>
                  <option value="md">Medium (24px)</option>
                  <option value="lg">Large (40px)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                  Header Height / Padding
                </label>
                <select
                  value={headerCfg.paddingY}
                  onChange={(e) =>
                    setHeaderCfg({
                      ...headerCfg,
                      paddingY: e.target.value as HeaderConfig['paddingY'],
                    })
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm bg-white"
                >
                  <option value="compact">Compact</option>
                  <option value="normal">Normal</option>
                  <option value="spacious">Spacious</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                  Navigation Alignment
                </label>
                <select
                  value={headerCfg.alignment}
                  onChange={(e) =>
                    setHeaderCfg({
                      ...headerCfg,
                      alignment: e.target.value as HeaderConfig['alignment'],
                    })
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm bg-white"
                >
                  <option value="between">Space Between</option>
                  <option value="center">Centered Links</option>
                  <option value="left">Left Grouped</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-neutral-100">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                  Header Background Color (leave empty for Auto)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="color"
                    value={headerCfg.backgroundColor || '#ffffff'}
                    onChange={(e) =>
                      setHeaderCfg({ ...headerCfg, backgroundColor: e.target.value })
                    }
                    className="w-10 h-9 rounded-lg border border-neutral-200 cursor-pointer p-0.5 bg-white"
                  />
                  <input
                    type="text"
                    value={headerCfg.backgroundColor}
                    onChange={(e) =>
                      setHeaderCfg({ ...headerCfg, backgroundColor: e.target.value })
                    }
                    placeholder="Auto (#fff0ea on hero, #ffffff elsewhere)"
                    className="w-full sm:w-auto sm:flex-1 min-w-0 px-3 py-2 rounded-xl border border-neutral-200 text-xs font-mono"
                  />
                  {headerCfg.backgroundColor && (
                    <button
                      type="button"
                      onClick={() => setHeaderCfg({ ...headerCfg, backgroundColor: '' })}
                      className="px-2.5 py-2 rounded-lg border border-neutral-200 text-xs font-semibold text-neutral-600 hover:bg-neutral-50 cursor-pointer"
                    >
                      Auto
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 mt-2">
                  {[
                    { label: 'White', val: '#ffffff' },
                    { label: 'Warm', val: '#fff0ea' },
                    { label: 'Dark', val: '#0a0a0a' },
                  ].map((preset) => (
                    <button
                      key={preset.val}
                      type="button"
                      onClick={() =>
                        setHeaderCfg({
                          ...headerCfg,
                          backgroundColor: preset.val,
                          textColor: preset.val === '#0a0a0a' ? '#ffffff' : '',
                        })
                      }
                      className="px-2.5 py-1 rounded-lg border border-neutral-200 text-[11px] font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                  Header Text Color (leave empty for Auto)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={headerCfg.textColor || '#111827'}
                    onChange={(e) => setHeaderCfg({ ...headerCfg, textColor: e.target.value })}
                    className="w-10 h-9 rounded-lg border border-neutral-200 cursor-pointer p-0.5 bg-white"
                  />
                  <input
                    type="text"
                    value={headerCfg.textColor}
                    onChange={(e) => setHeaderCfg({ ...headerCfg, textColor: e.target.value })}
                    placeholder="Auto contrast"
                    className="flex-1 px-3 py-2 rounded-xl border border-neutral-200 text-xs font-mono"
                  />
                  {headerCfg.textColor && (
                    <button
                      type="button"
                      onClick={() => setHeaderCfg({ ...headerCfg, textColor: '' })}
                      className="px-2.5 py-2 rounded-lg border border-neutral-200 text-xs font-semibold text-neutral-600 hover:bg-neutral-50 cursor-pointer"
                    >
                      Auto
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2 border-t border-neutral-100">
              <ToggleRow
                label="Show Logo Mark"
                checked={headerCfg.showLogo}
                onChange={(v) => setHeaderCfg({ ...headerCfg, showLogo: v })}
              />
              <ToggleRow
                label="Show Brand Name"
                checked={headerCfg.showBrandName}
                onChange={(v) => setHeaderCfg({ ...headerCfg, showBrandName: v })}
              />
              <ToggleRow
                label="Sticky Top Bar"
                hint="Stays pinned while scrolling"
                checked={headerCfg.sticky}
                onChange={(v) => setHeaderCfg({ ...headerCfg, sticky: v })}
              />
              <ToggleRow
                label="Match Hero Tint"
                hint="Uses warm blush on homepage"
                checked={headerCfg.transparentOnHero}
                onChange={(v) => setHeaderCfg({ ...headerCfg, transparentOnHero: v })}
              />
              <ToggleRow
                label="Bottom Border"
                checked={headerCfg.borderBottom}
                onChange={(v) => setHeaderCfg({ ...headerCfg, borderBottom: v })}
              />
              <ToggleRow
                label="Contact Mail Button"
                checked={headerCfg.showContactButton}
                onChange={(v) => setHeaderCfg({ ...headerCfg, showContactButton: v })}
              />
            </div>

            {/* Optional Header CTA Button */}
            <div className="rounded-xl border border-neutral-200/80 bg-neutral-50/50 p-4 space-y-3">
              <ToggleRow
                label="Show Header CTA Action Button"
                hint="Display a prominent call-to-action button on the right side of the header"
                checked={headerCfg.showCtaButton}
                onChange={(v) => setHeaderCfg({ ...headerCfg, showCtaButton: v })}
              />
              {headerCfg.showCtaButton && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1">
                      CTA Button Label
                    </label>
                    <input
                      type="text"
                      value={headerCfg.ctaLabel}
                      onChange={(e) => setHeaderCfg({ ...headerCfg, ctaLabel: e.target.value })}
                      placeholder="Get Started"
                      className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1">
                      CTA Button Link
                    </label>
                    <input
                      type="text"
                      value={headerCfg.ctaHref}
                      onChange={(e) => setHeaderCfg({ ...headerCfg, ctaHref: e.target.value })}
                      placeholder="#contact or /apps"
                      className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm font-mono"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Header Navigation Links */}
          <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-neutral-950">
                  Header Navigation Links
                </h2>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Add, reorder, or customize top menu destinations.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setSite({
                    ...site,
                    navLinksJson: [
                      ...site.navLinksJson,
                      { label: 'New Link', href: '/apps', openInNewTab: false },
                    ],
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 text-xs font-semibold hover:bg-neutral-50 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add link</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-neutral-500 mr-1">Quick add:</span>
              {[
                { label: 'About Us', href: '/about' },
                { label: 'Apps', href: '/apps' },
                { label: 'Upcoming', href: '#upcoming' },
                { label: 'Blog', href: '/blog' },
                { label: 'Privacy Policy', href: '/privacy-policy' },
                { label: 'Contact', href: '#contact' },
              ].map((q) => (
                <button
                  key={q.href}
                  type="button"
                  onClick={() => quickAddNav(q.label, q.href)}
                  className="px-2.5 py-1 rounded-lg border border-neutral-200 bg-neutral-50 text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                >
                  + {q.label}
                </button>
              ))}
            </div>

            <div className="space-y-2.5">
              {site.navLinksJson.map((link, idx) => (
                <div key={idx} className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
                  <input
                    type="text"
                    required
                    value={link.label}
                    onChange={(e) => {
                      const next = [...site.navLinksJson];
                      next[idx] = { ...next[idx], label: e.target.value };
                      setSite({ ...site, navLinksJson: next });
                    }}
                    placeholder="Label"
                    className="flex-1 px-3 py-2 rounded-xl border border-neutral-200 text-sm"
                  />
                  <input
                    type="text"
                    required
                    value={link.href}
                    onChange={(e) => {
                      const next = [...site.navLinksJson];
                      next[idx] = { ...next[idx], href: e.target.value };
                      setSite({ ...site, navLinksJson: next });
                    }}
                    placeholder="#section or /apps"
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
                      const next = [...site.navLinksJson];
                      next[idx] = { ...next[idx], openInNewTab: !link.openInNewTab };
                      setSite({ ...site, navLinksJson: next });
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
                        setSite({
                          ...site,
                          navLinksJson: site.navLinksJson.filter((_, i) => i !== idx),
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

          {/* "More" Dropdown Menu (More Pages) Controls */}
          <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="font-display text-base font-bold text-neutral-950">
                    “More” Dropdown Menu (More Pages)
                  </h2>
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-semibold ${
                      headerCfg.showMoreMenu ? 'text-emerald-700' : 'text-neutral-500'
                    }`}
                  >
                    {headerCfg.showMoreMenu ? (
                      <Eye className="w-3.5 h-3.5" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {headerCfg.showMoreMenu ? 'Public: ON' : 'Public: OFF'}
                    </span>
                  </span>
                </div>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Group extra pages and links inside a “More” dropdown in the header, with an instant toggle to turn it on or off for the public.
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <span className="text-xs font-semibold text-neutral-700">
                  {headerCfg.showMoreMenu ? 'Visible to public' : 'Hidden from public'}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={headerCfg.showMoreMenu}
                  aria-label="Toggle More dropdown menu for public"
                  disabled={togglingMore}
                  onClick={toggleMorePublic}
                  className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7c3aed] disabled:opacity-60 ${
                    headerCfg.showMoreMenu ? 'bg-neutral-950' : 'bg-neutral-200'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-flex h-5 w-5 transform items-center justify-center rounded-full bg-white shadow-sm transition-transform ${
                      headerCfg.showMoreMenu ? 'translate-x-5' : 'translate-x-0.5'
                    }`}
                  >
                    {togglingMore && (
                      <Loader2 className="w-3 h-3 animate-spin text-neutral-500" />
                    )}
                  </span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-neutral-100">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                  Dropdown Trigger Label
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={headerCfg.moreMenuLabel}
                    onChange={(e) =>
                      setHeaderCfg({ ...headerCfg, moreMenuLabel: e.target.value })
                    }
                    placeholder="More"
                    className="w-full px-3.5 py-2 pr-9 rounded-xl border border-neutral-200 text-sm"
                  />
                  <ChevronDown className="w-4 h-4 text-neutral-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              <div className="flex items-end">
                <div className="w-full">
                  <ToggleRow
                    label="Auto-include Published Custom Pages"
                    hint="Automatically show published Custom Pages (Show in Nav) inside the More dropdown"
                    checked={headerCfg.moreMenuIncludeCustomPages}
                    onChange={(v) =>
                      setHeaderCfg({ ...headerCfg, moreMenuIncludeCustomPages: v })
                    }
                  />
                </div>
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-neutral-100">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold text-neutral-900">
                    Dropdown Pages &amp; Links
                  </h3>
                  <p className="text-[11px] text-neutral-500">
                    Add, reorder, rename, or remove pages inside the “{headerCfg.moreMenuLabel || 'More'}” dropdown.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setHeaderCfg({
                      ...headerCfg,
                      moreMenuLinks: [
                        ...headerCfg.moreMenuLinks,
                        { label: 'New Page', href: '/apps', openInNewTab: false },
                      ],
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 text-xs font-semibold hover:bg-neutral-50 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add dropdown link</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="text-neutral-500 mr-1">Quick add:</span>
                {[
                  { label: 'About Us', href: '/about' },
                  { label: 'Apps', href: '/apps' },
                  { label: 'Blog', href: '/blog' },
                  { label: 'Privacy Policy', href: '/privacy-policy' },
                  { label: 'Upcoming', href: '#upcoming' },
                  { label: 'Contact', href: '#contact' },
                  ...customPages
                    .filter((pg) => pg.status === 'published')
                    .map((pg) => ({ label: pg.title, href: `/${pg.slug}` })),
                ].map((q) => (
                  <button
                    key={`${q.label}-${q.href}`}
                    type="button"
                    onClick={() => quickAddMoreLink(q.label, q.href)}
                    className="px-2.5 py-1 rounded-lg border border-neutral-200 bg-neutral-50 text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                  >
                    + {q.label}
                  </button>
                ))}
              </div>

              {headerCfg.moreMenuLinks.length === 0 ? (
                <div className="rounded-xl border border-dashed border-neutral-200 px-4 py-6 text-center text-xs text-neutral-500">
                  No manual links in the More dropdown yet. Click “Add dropdown link” or turn on “Auto-include Published Custom Pages”.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {headerCfg.moreMenuLinks.map((link, idx) => (
                    <div key={idx} className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
                      <input
                        type="text"
                        required
                        value={link.label}
                        onChange={(e) => {
                          const next = [...headerCfg.moreMenuLinks];
                          next[idx] = { ...next[idx], label: e.target.value };
                          setHeaderCfg({ ...headerCfg, moreMenuLinks: next });
                        }}
                        placeholder="Label"
                        className="flex-1 px-3 py-2 rounded-xl border border-neutral-200 text-sm"
                      />
                      <input
                        type="text"
                        required
                        value={link.href}
                        onChange={(e) => {
                          const next = [...headerCfg.moreMenuLinks];
                          next[idx] = { ...next[idx], href: e.target.value };
                          setHeaderCfg({ ...headerCfg, moreMenuLinks: next });
                        }}
                        placeholder="/privacy-policy or /page-slug"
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
                          const next = [...headerCfg.moreMenuLinks];
                          next[idx] = { ...next[idx], openInNewTab: !link.openInNewTab };
                          setHeaderCfg({ ...headerCfg, moreMenuLinks: next });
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
                          onClick={() => moveMoreLink(idx, -1)}
                          aria-label="Move up"
                          className="p-2 rounded-lg border border-neutral-200 hover:bg-neutral-50 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveMoreLink(idx, 1)}
                          aria-label="Move down"
                          className="p-2 rounded-lg border border-neutral-200 hover:bg-neutral-50 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setHeaderCfg({
                              ...headerCfg,
                              moreMenuLinks: headerCfg.moreMenuLinks.filter(
                                (_, i) => i !== idx,
                              ),
                            })
                          }
                          aria-label="Remove dropdown link"
                          className="p-2 rounded-lg text-neutral-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Footer Layout, Theme & Visibility */}
          <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-neutral-950">
                  Footer Theme, Columns &amp; Elements
                </h2>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Customize footer colors, column layout, brand block, copyright line, and Privacy Policy link.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFooterCfg(DEFAULT_FOOTER_CONFIG)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset defaults</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                  Footer Theme
                </label>
                <select
                  value={footerCfg.theme}
                  onChange={(e) =>
                    setFooterCfg({
                      ...footerCfg,
                      theme: e.target.value as FooterConfig['theme'],
                    })
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm bg-white"
                >
                  <option value="light">Clean Light</option>
                  <option value="warm">Warm Studio Tint</option>
                  <option value="dark">Dark Charcoal</option>
                  <option value="custom">Custom Colors</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                  Link Columns Grid
                </label>
                <select
                  value={footerCfg.columnsCount}
                  onChange={(e) =>
                    setFooterCfg({
                      ...footerCfg,
                      columnsCount: Number(e.target.value) as 2 | 3 | 4,
                    })
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm bg-white"
                >
                  <option value={2}>2 Columns</option>
                  <option value={3}>3 Columns</option>
                  <option value={4}>4 Columns</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                  Footer Padding
                </label>
                <select
                  value={footerCfg.paddingY}
                  onChange={(e) =>
                    setFooterCfg({
                      ...footerCfg,
                      paddingY: e.target.value as FooterConfig['paddingY'],
                    })
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm bg-white"
                >
                  <option value="compact">Compact</option>
                  <option value="normal">Normal</option>
                  <option value="spacious">Spacious</option>
                </select>
              </div>
            </div>

            {footerCfg.theme === 'custom' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-neutral-100">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                    Custom Background Color
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={footerCfg.backgroundColor || '#fafafa'}
                      onChange={(e) =>
                        setFooterCfg({ ...footerCfg, backgroundColor: e.target.value })
                      }
                      className="w-10 h-9 rounded-lg border border-neutral-200 cursor-pointer p-0.5 bg-white"
                    />
                    <input
                      type="text"
                      value={footerCfg.backgroundColor}
                      onChange={(e) =>
                        setFooterCfg({ ...footerCfg, backgroundColor: e.target.value })
                      }
                      placeholder="#fafafa"
                      className="flex-1 px-3 py-2 rounded-xl border border-neutral-200 text-xs font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                    Custom Text Color
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={footerCfg.textColor || '#111827'}
                      onChange={(e) => setFooterCfg({ ...footerCfg, textColor: e.target.value })}
                      className="w-10 h-9 rounded-lg border border-neutral-200 cursor-pointer p-0.5 bg-white"
                    />
                    <input
                      type="text"
                      value={footerCfg.textColor}
                      onChange={(e) => setFooterCfg({ ...footerCfg, textColor: e.target.value })}
                      placeholder="#111827"
                      className="flex-1 px-3 py-2 rounded-xl border border-neutral-200 text-xs font-mono"
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2 border-t border-neutral-100">
              <ToggleRow
                label="Show Brand Column"
                checked={footerCfg.showBrandColumn}
                onChange={(v) => setFooterCfg({ ...footerCfg, showBrandColumn: v })}
              />
              <ToggleRow
                label="Show Footer Logo"
                checked={footerCfg.showLogo}
                onChange={(v) => setFooterCfg({ ...footerCfg, showLogo: v })}
              />
              <ToggleRow
                label="Show Brand Name"
                checked={footerCfg.showBrandName}
                onChange={(v) => setFooterCfg({ ...footerCfg, showBrandName: v })}
              />
              <ToggleRow
                label="Show Description"
                checked={footerCfg.showDescription}
                onChange={(v) => setFooterCfg({ ...footerCfg, showDescription: v })}
              />
              <ToggleRow
                label="Show Social Links"
                checked={footerCfg.showSocialLinks}
                onChange={(v) => setFooterCfg({ ...footerCfg, showSocialLinks: v })}
              />
              <ToggleRow
                label="Show Copyright"
                checked={footerCfg.showCopyright}
                onChange={(v) => setFooterCfg({ ...footerCfg, showCopyright: v })}
              />
              <ToggleRow
                label="Show Tagline"
                checked={footerCfg.showTagline}
                onChange={(v) => setFooterCfg({ ...footerCfg, showTagline: v })}
              />
              <ToggleRow
                label="Bottom Privacy Policy Link"
                checked={footerCfg.showPrivacyLink}
                onChange={(v) => setFooterCfg({ ...footerCfg, showPrivacyLink: v })}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-neutral-100">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                  Custom Copyright Text (optional)
                </label>
                <input
                  type="text"
                  value={footerCfg.copyrightText}
                  onChange={(e) => setFooterCfg({ ...footerCfg, copyrightText: e.target.value })}
                  placeholder={`© ${new Date().getFullYear()} ${site.brandName}. All rights reserved.`}
                  className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                  Privacy Link Label
                </label>
                <input
                  type="text"
                  value={footerCfg.privacyLinkLabel}
                  onChange={(e) =>
                    setFooterCfg({ ...footerCfg, privacyLinkLabel: e.target.value })
                  }
                  placeholder="Privacy Policy"
                  className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                  Extra Bottom Note (optional)
                </label>
                <input
                  type="text"
                  value={footerCfg.bottomNote}
                  onChange={(e) => setFooterCfg({ ...footerCfg, bottomNote: e.target.value })}
                  placeholder="Crafted with care."
                  className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-xs"
                />
              </div>
            </div>
          </div>

          {/* Footer Columns & Social Links */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 rounded-2xl border border-neutral-200 bg-white p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-bold text-neutral-950">
                    Footer Link Columns
                  </h2>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    The Apps column automatically lists up to 4 live apps and shows More apps when &gt; 4 exist.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setSite({
                      ...site,
                      footerLinksJson: [
                        ...site.footerLinksJson,
                        { title: 'Legal', links: [{ label: 'Privacy Policy', href: '/privacy-policy' }] },
                      ],
                    })
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-neutral-200 text-xs font-semibold hover:bg-neutral-50 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add column</span>
                </button>
              </div>

              <div className="space-y-4">
                {site.footerLinksJson.map((col, cIdx) => (
                  <div key={cIdx} className="rounded-xl border border-neutral-200 p-4 space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        required
                        value={col.title}
                        onChange={(e) => {
                          const next = [...site.footerLinksJson];
                          next[cIdx] = { ...next[cIdx], title: e.target.value };
                          setSite({ ...site, footerLinksJson: next });
                        }}
                        className="w-full sm:w-auto sm:flex-1 min-w-0 px-3 py-1.5 rounded-lg border border-neutral-200 text-xs font-bold"
                      />
                      <button
                        type="button"
                        onClick={() => moveFooterColumn(cIdx, -1)}
                        aria-label="Move column up"
                        className="p-1.5 rounded-lg border border-neutral-200 hover:bg-neutral-50 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveFooterColumn(cIdx, 1)}
                        aria-label="Move column down"
                        className="p-1.5 rounded-lg border border-neutral-200 hover:bg-neutral-50 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const next = [...site.footerLinksJson];
                          next[cIdx] = {
                            ...next[cIdx],
                            links: [...next[cIdx].links, { label: 'New Link', href: '/' }],
                          };
                          setSite({ ...site, footerLinksJson: next });
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-neutral-200 text-[11px] font-semibold hover:bg-neutral-50 cursor-pointer"
                      >
                        + Link
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSite({
                            ...site,
                            footerLinksJson: site.footerLinksJson.filter((_, i) => i !== cIdx),
                          })
                        }
                        aria-label="Delete column"
                        className="p-1.5 text-neutral-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="space-y-2">
                      {col.links.map((lk, lIdx) => (
                        <div key={lIdx} className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                          <input
                            type="text"
                            required
                            value={lk.label}
                            onChange={(e) => {
                              const next = [...site.footerLinksJson];
                              const links = [...next[cIdx].links];
                              links[lIdx] = { ...links[lIdx], label: e.target.value };
                              next[cIdx] = { ...next[cIdx], links };
                              setSite({ ...site, footerLinksJson: next });
                            }}
                            className="flex-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs"
                          />
                          <input
                            type="text"
                            required
                            value={lk.href}
                            onChange={(e) => {
                              const next = [...site.footerLinksJson];
                              const links = [...next[cIdx].links];
                              links[lIdx] = { ...links[lIdx], href: e.target.value };
                              next[cIdx] = { ...next[cIdx], links };
                              setSite({ ...site, footerLinksJson: next });
                            }}
                            className="flex-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs font-mono"
                          />
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => moveFooterLink(cIdx, lIdx, -1)}
                              aria-label="Move link up"
                              className="p-1.5 rounded-lg border border-neutral-200 hover:bg-neutral-50 cursor-pointer"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveFooterLink(cIdx, lIdx, 1)}
                              aria-label="Move link down"
                              className="p-1.5 rounded-lg border border-neutral-200 hover:bg-neutral-50 cursor-pointer"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const next = [...site.footerLinksJson];
                                next[cIdx] = {
                                  ...next[cIdx],
                                  links: next[cIdx].links.filter((_, i) => i !== lIdx),
                                };
                                setSite({ ...site, footerLinksJson: next });
                              }}
                              aria-label="Delete link"
                              className="p-1.5 text-neutral-400 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 rounded-2xl border border-neutral-200 bg-white p-6 space-y-4 h-fit">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-neutral-950">Social Links</h2>
                <button
                  type="button"
                  onClick={() =>
                    setSite({
                      ...site,
                      socialLinksJson: [
                        ...site.socialLinksJson,
                        { platform: 'X', url: 'https://x.com' },
                      ],
                    })
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-neutral-200 text-xs font-semibold hover:bg-neutral-50 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>
              <div className="space-y-2.5">
                {site.socialLinksJson.map((s, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      required
                      value={s.platform}
                      onChange={(e) => {
                        const next = [...site.socialLinksJson];
                        next[idx] = { ...next[idx], platform: e.target.value };
                        setSite({ ...site, socialLinksJson: next });
                      }}
                      placeholder="Platform"
                      className="w-28 px-3 py-2 rounded-xl border border-neutral-200 text-sm"
                    />
                    <input
                      type="text"
                      required
                      value={s.url}
                      onChange={(e) => {
                        const next = [...site.socialLinksJson];
                        next[idx] = { ...next[idx], url: e.target.value };
                        setSite({ ...site, socialLinksJson: next });
                      }}
                      placeholder="https://..."
                      className="flex-1 px-3 py-2 rounded-xl border border-neutral-200 text-sm font-mono"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setSite({
                          ...site,
                          socialLinksJson: site.socialLinksJson.filter((_, i) => i !== idx),
                        })
                      }
                      aria-label="Remove social link"
                      className="p-2 text-neutral-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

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
        <span>Save Header &amp; Footer</span>
      </button>
    </form>
  );
}
