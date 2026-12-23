import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  ImagePlus,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { DynamicIcon } from '../../components/Icons.tsx';
import { useAuth } from '../../lib/authContext.tsx';
import type { AppItem, UpcomingAppItem } from '../../types/cms.ts';
import { MediaPickerModal } from './MediaModule.tsx';

const EMPTY_UPCOMING: Omit<UpcomingAppItem, 'id'> = {
  linkedAppId: null,
  name: '',
  slug: '',
  tagline: '',
  testingStage: 'Closed Testing',
  platform: 'Android · Google Play',
  iconKey: 'zap',
  iconUrl: null,
  accentColor: '#7c3aed',
  targetRelease: 'Coming Soon',
  spotsNote: 'Limited closed tester seats',
  ctaLabel: 'Join Closed Test',
  ctaUrl: '#contact',
  googleGroupLabel: '1. Join Google Group',
  googleGroupUrl: 'https://groups.google.com',
  playStoreLabel: '2. Open Play Store Link',
  playStoreUrl: 'https://play.google.com/apps/testing',
  popupNote:
    'First join our Google Group with your Google Play email, then tap the Play Store link to opt in and download the app.',
  visible: true,
  sortOrder: 0,
};

const ICON_OPTIONS = [
  'zap',
  'sparkles',
  'flame',
  'calendar',
  'notebook',
  'moon',
  'smartphone',
  'activity',
  'bell',
  'compass',
  'wallet',
];

const STAGE_OPTIONS = [
  { value: 'Closed Testing', label: 'Closed Testing' },
  { value: 'Private Beta', label: 'Private Beta' },
  { value: 'TestFlight Beta', label: 'TestFlight Beta' },
  { value: 'Internal Alpha', label: 'Internal Alpha' },
  { value: 'Pre-Registration', label: 'Pre-Registration' },
  { value: '', label: 'None (Hide)' },
];

export function UpcomingAppsModule() {
  const { authFetch } = useAuth();
  const [items, setItems] = useState<UpcomingAppItem[]>([]);
  const [managerApps, setManagerApps] = useState<AppItem[]>([]);
  const [editing, setEditing] = useState<Omit<UpcomingAppItem, 'id'> & { id?: number }>(EMPTY_UPCOMING);
  const [showForm, setShowForm] = useState(false);
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [homeWaitlistVisible, setHomeWaitlistVisible] = useState(true);
  const [appsWaitlistVisible, setAppsWaitlistVisible] = useState(true);
  const [savingWaitlistToggle, setSavingWaitlistToggle] = useState<'home' | 'apps' | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  useEffect(() => {
    if (confirmDeleteId === null) return;
    const t = window.setTimeout(() => setConfirmDeleteId(null), 4000);
    return () => window.clearTimeout(t);
  }, [confirmDeleteId]);

  const loadItems = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [appsRes, siteRes, managerRes] = await Promise.all([
        authFetch('/api/admin/upcoming-apps'),
        authFetch('/api/admin/site'),
        authFetch('/api/admin/apps'),
      ]);
      if (!appsRes.ok) throw new Error('Failed to load upcoming apps');
      const data = await appsRes.json();
      setItems(Array.isArray(data) ? data : []);
      if (siteRes.ok) {
        const site = await siteRes.json();
        setHomeWaitlistVisible(site.waitlistVisible !== false);
        setAppsWaitlistVisible(site.appsWaitlistVisible !== false);
      }
      if (managerRes.ok) {
        const allApps = await managerRes.json();
        setManagerApps(Array.isArray(allApps) ? allApps : []);
      }
    } catch {
      setError('Failed to load upcoming apps');
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  const applyManagerApp = (app: AppItem, forceSync = false) => {
    setEditing((prev) => {
      const linkUrls = [
        app.playStoreUrl,
        app.appStoreUrl,
        ...(app.downloadLinksJson || []).map((l) => l.url),
      ]
        .filter((u): u is string => Boolean(u && u.trim()))
        .join(' ');
      const hasAndroid =
        Boolean(app.playStoreUrl?.trim()) ||
        (app.downloadLinksJson || []).some((l) =>
          /playstore|apkpure|uptodown|aptoide|softonic/i.test(l.iconKey || ''),
        ) ||
        /play\.google\.com/i.test(linkUrls);
      const hasIos =
        Boolean(app.appStoreUrl?.trim()) ||
        (app.downloadLinksJson || []).some((l) => l.iconKey === 'apple') ||
        /apps\.apple\.com/i.test(linkUrls);
      const inferredPlatform =
        hasAndroid && hasIos
          ? 'Android & iOS'
          : hasAndroid
            ? 'Android · Google Play'
            : hasIos
              ? 'iOS · App Store'
              : prev.platform;

      const playLink =
        app.playStoreUrl?.trim() ||
        (app.downloadLinksJson || []).find((l) => l.iconKey === 'playstore')?.url?.trim() ||
        '';
      let nextPlayTestingUrl = prev.playStoreUrl;
      if (
        playLink &&
        (forceSync ||
          !prev.playStoreUrl?.trim() ||
          prev.playStoreUrl.trim() === 'https://play.google.com/apps/testing')
      ) {
        if (/play\.google\.com\/apps\/testing/i.test(playLink)) {
          nextPlayTestingUrl = playLink;
        } else {
          const pkgMatch = playLink.match(/[?&]id=([a-zA-Z0-9._]+)/);
          if (pkgMatch?.[1]) {
            nextPlayTestingUrl = `https://play.google.com/apps/testing/${pkgMatch[1]}`;
          }
        }
      }

      const rawBaseSlug = (app.slug || app.name || 'app')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      let uniqueSlug = prev.slug;
      if (!prev.id || !prev.slug?.trim()) {
        uniqueSlug = rawBaseSlug;
        if (items.some((item) => item.id !== prev.id && item.slug === uniqueSlug)) {
          uniqueSlug = `${rawBaseSlug}-testing`;
        }
        if (items.some((item) => item.id !== prev.id && item.slug === uniqueSlug)) {
          uniqueSlug = `${rawBaseSlug}-${app.id}`;
        }
      }

      return {
        ...prev,
        linkedAppId: app.id,
        name: app.name?.trim() || app.slug,
        slug: uniqueSlug,
        tagline: app.shortDescription?.trim() || (forceSync ? prev.tagline : ''),
        iconKey: app.iconKey || prev.iconKey,
        iconUrl: app.iconUrl || null,
        accentColor: app.accentColor || prev.accentColor,
        platform: inferredPlatform,
        playStoreUrl: nextPlayTestingUrl,
      };
    });
  };

  const toggleWaitlistVisibility = async (target: 'home' | 'apps') => {
    const nextValue = target === 'home' ? !homeWaitlistVisible : !appsWaitlistVisible;
    const payload =
      target === 'home'
        ? { waitlistVisible: nextValue }
        : { appsWaitlistVisible: nextValue };

    if (target === 'home') setHomeWaitlistVisible(nextValue);
    else setAppsWaitlistVisible(nextValue);
    setSavingWaitlistToggle(target);
    setError(null);

    try {
      const res = await authFetch('/api/admin/site/visibility', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to update waitlist visibility');
      setHomeWaitlistVisible(json.waitlistVisible !== false);
      setAppsWaitlistVisible(json.appsWaitlistVisible !== false);
    } catch (err) {
      if (target === 'home') setHomeWaitlistVisible(!nextValue);
      else setAppsWaitlistVisible(!nextValue);
      setError(err instanceof Error ? err.message : 'Failed to update waitlist visibility');
    } finally {
      setSavingWaitlistToggle(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const url = editing.id
        ? `/api/admin/upcoming-apps/${editing.id}`
        : '/api/admin/upcoming-apps';
      const method = editing.id ? 'PUT' : 'POST';
      const res = await authFetch(url, {
        method,
        body: JSON.stringify({
          ...editing,
          linkedAppId: editing.linkedAppId ?? null,
          iconUrl: editing.iconUrl?.trim() || null,
          googleGroupUrl: editing.googleGroupUrl?.trim() || '',
          playStoreUrl: editing.playStoreUrl?.trim() || '',
          sortOrder: editing.id ? editing.sortOrder : items.length + 1,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Save failed');
      setShowForm(false);
      setEditing(EMPTY_UPCOMING);
      await loadItems();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const toggleVisibility = async (item: UpcomingAppItem) => {
    const nextVisible = !item.visible;
    setItems((prev) =>
      prev.map((row) => (row.id === item.id ? { ...row, visible: nextVisible } : row)),
    );
    try {
      const res = await authFetch(`/api/admin/upcoming-apps/${item.id}/visibility`, {
        method: 'PATCH',
        body: JSON.stringify({ visible: nextVisible }),
      });
      if (!res.ok) throw new Error('Visibility update failed');
    } catch {
      setItems((prev) =>
        prev.map((row) => (row.id === item.id ? { ...row, visible: !nextVisible } : row)),
      );
      setError('Failed to toggle visibility');
    }
  };

  const moveItem = async (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= items.length) return;
    const prev = [...items];
    const next = [...items];
    [next[idx], next[target]] = [next[target], next[idx]];
    setItems(next);
    setError(null);
    try {
      const res = await authFetch('/api/admin/upcoming-apps/reorder', {
        method: 'POST',
        body: JSON.stringify({ ids: next.map((a) => a.id) }),
      });
      if (!res.ok) throw new Error('Failed to reorder upcoming apps');
    } catch (err) {
      setItems(prev);
      setError(err instanceof Error ? err.message : 'Failed to reorder upcoming apps');
    }
  };

  const handleDelete = async (id: number) => {
    setError(null);
    try {
      const res = await authFetch(`/api/admin/upcoming-apps/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || 'Failed to delete item');
      }
      setConfirmDeleteId(null);
      setItems((prev) => prev.filter((a) => a.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete item');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-neutral-600">
          Manage upcoming apps in closed testing and configure the Google Group &amp; Play Store links shown in the popup.
        </p>
        <button
          type="button"
          onClick={() => {
            setEditing(EMPTY_UPCOMING);
            setShowForm(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-neutral-950 text-white text-xs font-semibold shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add Upcoming App</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      <div className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="font-display text-sm font-bold text-neutral-950">
            Waitlist Box Visibility
          </div>
          <p className="text-xs text-neutral-500 mt-0.5">
            Show or hide the &ldquo;Early Access &amp; Closed Testing Waitlist&rdquo; form independently on Homepage and the /apps page.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            disabled={savingWaitlistToggle !== null}
            onClick={() => toggleWaitlistVisibility('home')}
            className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
              homeWaitlistVisible
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100/70'
                : 'border-neutral-200 bg-neutral-100 text-neutral-500 hover:text-neutral-800'
            }`}
          >
            {savingWaitlistToggle === 'home' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : homeWaitlistVisible ? (
              <Eye className="w-3.5 h-3.5" />
            ) : (
              <EyeOff className="w-3.5 h-3.5" />
            )}
            <span>Homepage: {homeWaitlistVisible ? 'Visible' : 'Hidden'}</span>
          </button>

          <button
            type="button"
            disabled={savingWaitlistToggle !== null}
            onClick={() => toggleWaitlistVisibility('apps')}
            className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
              appsWaitlistVisible
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100/70'
                : 'border-neutral-200 bg-neutral-100 text-neutral-500 hover:text-neutral-800'
            }`}
          >
            {savingWaitlistToggle === 'apps' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : appsWaitlistVisible ? (
              <Eye className="w-3.5 h-3.5" />
            ) : (
              <EyeOff className="w-3.5 h-3.5" />
            )}
            <span>/apps Page: {appsWaitlistVisible ? 'Visible' : 'Hidden'}</span>
          </button>
        </div>
      </div>

      {showForm && (
        <form onSubmit={handleSave} className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-display text-base font-bold text-neutral-950">
              {editing.id ? `Edit ${editing.name}` : 'Create Upcoming / Closed Testing App'}
            </h3>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-800 cursor-pointer">
              <input
                type="checkbox"
                checked={editing.visible}
                onChange={(e) => setEditing({ ...editing, visible: e.target.checked })}
                className="w-4 h-4 accent-[#7c3aed]"
              />
              <span>Show on public page</span>
            </label>
          </div>

          <div className="rounded-xl border border-neutral-200 bg-neutral-50/70 p-4 space-y-2">
            <label
              htmlFor="upcoming-manager-app-select"
              className="block text-xs font-semibold text-neutral-800"
            >
              App from Apps Manager (optional)
            </label>
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                id="upcoming-manager-app-select"
                value={editing.linkedAppId ?? ''}
                onChange={(e) => {
                  const val = e.target.value;
                  if (!val) {
                    setEditing((prev) => ({ ...prev, linkedAppId: null }));
                    return;
                  }
                  const chosen = managerApps.find((a) => a.id === Number(val));
                  if (chosen) {
                    applyManagerApp(chosen, false);
                  }
                }}
                className="w-full sm:max-w-md px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
              >
                <option value="">Custom / Manual entry</option>
                {managerApps.map((app) => (
                  <option key={app.id} value={app.id}>
                    {(app.name?.trim() || app.slug) + (app.visible === false ? ' (hidden)' : '')}
                  </option>
                ))}
              </select>

              {editing.linkedAppId && (() => {
                const selectedApp = managerApps.find((a) => a.id === editing.linkedAppId);
                if (!selectedApp) return null;
                return (
                  <button
                    type="button"
                    onClick={() => applyManagerApp(selectedApp, true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-800 hover:bg-neutral-100 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-[#7c3aed]" />
                    <span>Re-sync from app</span>
                  </button>
                );
              })()}
            </div>
            <p className="text-[11px] text-neutral-500">
              {editing.linkedAppId
                ? 'Prefilled from Apps Manager. You can still customize any field below for closed testing.'
                : 'Pick an existing app (even a hidden one) from Apps Manager to autofill icon, name, platform, and summary.'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">App Name</label>
              <input
                type="text"
                required
                placeholder="e.g. FocusLoop"
                value={editing.name}
                onChange={(e) => {
                  const name = e.target.value;
                  setEditing({
                    ...editing,
                    name,
                    slug: editing.id
                      ? editing.slug
                      : name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
                  });
                }}
                className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">Slug</label>
              <input
                type="text"
                required
                placeholder="focusloop"
                value={editing.slug}
                onChange={(e) => setEditing({ ...editing, slug: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Testing Stage
              </label>
              <select
                value={editing.testingStage}
                onChange={(e) => setEditing({ ...editing, testingStage: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-sm bg-white"
              >
                {STAGE_OPTIONS.map((stage) => (
                  <option key={stage.label} value={stage.value}>
                    {stage.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Platform (optional — blank to hide)
              </label>
              <input
                type="text"
                placeholder="e.g. Android · Google Play"
                value={editing.platform}
                onChange={(e) => setEditing({ ...editing, platform: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Target Release (optional — blank to hide)
              </label>
              <input
                type="text"
                placeholder="e.g. Coming Q2"
                value={editing.targetRelease}
                onChange={(e) => setEditing({ ...editing, targetRelease: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Tester Spots Note (optional — blank to hide)
              </label>
              <input
                type="text"
                placeholder="e.g. 35 of 100 tester seats open"
                value={editing.spotsNote}
                onChange={(e) => setEditing({ ...editing, spotsNote: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Tagline / Summary
            </label>
            <textarea
              rows={2}
              placeholder="What makes this upcoming release exciting?"
              value={editing.tagline}
              onChange={(e) => setEditing({ ...editing, tagline: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
            />
          </div>

          {/* Icon picker */}
          <div className="rounded-xl border border-neutral-200 bg-neutral-50/70 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {editing.iconUrl ? (
                  <img
                    src={editing.iconUrl}
                    alt="Upcoming app icon"
                    width={44}
                    height={44}
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 rounded-xl object-cover ring-1 ring-black/[0.06] shadow-[0_6px_14px_-3px_rgba(17,24,39,0.2)] shrink-0"
                  />
                ) : (
                  <span
                    className="w-11 h-11 rounded-xl text-white inline-flex items-center justify-center ring-1 ring-black/[0.06] shadow-[0_6px_14px_-3px_rgba(17,24,39,0.2)] shrink-0"
                    style={{ backgroundColor: editing.accentColor }}
                  >
                    <DynamicIcon name={editing.iconKey} className="w-5 h-5" />
                  </span>
                )}
                <div>
                  <div className="text-xs font-semibold text-neutral-900">App Icon</div>
                  <div className="text-[11px] text-neutral-500">
                    Upload an icon image or choose a vector icon and color.
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMediaPickerOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-800 hover:bg-neutral-50 cursor-pointer"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>Choose / Upload Icon</span>
                </button>
                {editing.iconUrl && (
                  <button
                    type="button"
                    onClick={() => setEditing({ ...editing, iconUrl: null })}
                    className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-neutral-200 bg-white text-xs text-neutral-600 hover:text-red-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Clear</span>
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Custom Icon URL (optional)
                </label>
                <input
                  type="text"
                  placeholder="https://... or /uploads/..."
                  value={editing.iconUrl || ''}
                  onChange={(e) => setEditing({ ...editing, iconUrl: e.target.value || null })}
                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Fallback Vector Icon
                </label>
                <select
                  value={editing.iconKey}
                  onChange={(e) => setEditing({ ...editing, iconKey: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-sm bg-white"
                >
                  {ICON_OPTIONS.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Accent Color
                </label>
                <input
                  type="color"
                  value={editing.accentColor}
                  onChange={(e) => setEditing({ ...editing, accentColor: e.target.value })}
                  className="w-full h-10 rounded-xl border border-neutral-200 bg-white px-1 cursor-pointer"
                />
              </div>
            </div>
          </div>

          {/* Closed Testing Popup Two-Link Configuration */}
          <div className="rounded-xl border border-neutral-200 bg-neutral-50/70 p-4 space-y-4">
            <div>
              <div className="text-xs font-semibold text-neutral-900">
                Closed Testing Popup (2 Link Buttons)
              </div>
              <div className="text-[11px] text-neutral-500">
                When visitors tap &ldquo;{editing.ctaLabel || 'Join Closed Test'}&rdquo;, a popup opens with these two buttons.
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Card Button Text
                </label>
                <input
                  type="text"
                  placeholder="Join Closed Test"
                  value={editing.ctaLabel}
                  onChange={(e) => setEditing({ ...editing, ctaLabel: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Fallback URL (only used if both popup links below are empty)
                </label>
                <input
                  type="text"
                  placeholder="#contact"
                  value={editing.ctaUrl}
                  onChange={(e) => setEditing({ ...editing, ctaUrl: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Button 1 Label (Google Group)
                </label>
                <input
                  type="text"
                  placeholder="1. Join Google Group"
                  value={editing.googleGroupLabel}
                  onChange={(e) => setEditing({ ...editing, googleGroupLabel: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Google Group URL
                </label>
                <input
                  type="text"
                  placeholder="https://groups.google.com/g/your-testers-group"
                  value={editing.googleGroupUrl}
                  onChange={(e) => setEditing({ ...editing, googleGroupUrl: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Button 2 Label (Play Store App Link)
                </label>
                <input
                  type="text"
                  placeholder="2. Open Play Store Link"
                  value={editing.playStoreLabel}
                  onChange={(e) => setEditing({ ...editing, playStoreLabel: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  App Play Store Testing URL
                </label>
                <input
                  type="text"
                  placeholder="https://play.google.com/apps/testing/com.example.app"
                  value={editing.playStoreUrl}
                  onChange={(e) => setEditing({ ...editing, playStoreUrl: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Popup Instructions Note (optional)
              </label>
              <textarea
                rows={2}
                placeholder="First join our Google Group with your Google Play email, then tap the Play Store link to opt in and download."
                value={editing.popupNote}
                onChange={(e) => setEditing({ ...editing, popupNote: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-xs"
              />
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-neutral-950 text-white text-xs font-semibold cursor-pointer"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{editing.id ? 'Update Upcoming App' : 'Create Upcoming App'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2.5 rounded-xl border border-neutral-200 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="rounded-2xl border border-neutral-200 bg-white divide-y divide-neutral-100">
        {loading ? (
          <div className="p-8 text-center text-xs text-neutral-500">Loading upcoming apps...</div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center text-xs text-neutral-500">
            No upcoming apps added yet. Click &ldquo;Add Upcoming App&rdquo; to showcase a closed beta.
          </div>
        ) : (
          items.map((item, idx) => {
            const linkCount = [item.googleGroupUrl, item.playStoreUrl].filter((u) =>
              Boolean(u?.trim()),
            ).length;
            return (
              <div key={item.id} className="p-4 sm:p-5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  {item.iconUrl ? (
                    <img
                      src={item.iconUrl}
                      alt={item.name}
                      width={40}
                      height={40}
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className={`w-10 h-10 rounded-xl object-cover ring-1 ring-black/[0.06] shadow-[0_6px_14px_-3px_rgba(17,24,39,0.2)] shrink-0 ${
                        !item.visible ? 'opacity-45 grayscale' : ''
                      }`}
                    />
                  ) : (
                    <span
                      className={`w-10 h-10 rounded-xl text-white inline-flex items-center justify-center ring-1 ring-black/[0.06] shadow-[0_6px_14px_-3px_rgba(17,24,39,0.2)] shrink-0 ${
                        !item.visible ? 'opacity-45 grayscale' : ''
                      }`}
                      style={{ backgroundColor: item.accentColor }}
                    >
                      <DynamicIcon name={item.iconKey} className="w-5 h-5" />
                    </span>
                  )}
                  <div className="min-w-0">
                    <div className="font-display text-sm font-bold text-neutral-950 flex items-center gap-2 flex-wrap">
                      <span className={!item.visible ? 'text-neutral-400' : ''}>{item.name}</span>
                      {item.testingStage && (
                        <span className="font-normal text-xs text-[#7c3aed]">
                          · {item.testingStage}
                        </span>
                      )}
                      {item.platform && (
                        <span className="font-normal text-xs text-neutral-500">
                          · {item.platform}
                        </span>
                      )}
                      <span className="font-normal text-xs text-neutral-400">
                        · {linkCount} popup {linkCount === 1 ? 'link' : 'links'}
                      </span>
                      {item.linkedAppId && (() => {
                        const linked = managerApps.find((a) => a.id === item.linkedAppId);
                        return linked ? (
                          <span className="font-normal text-xs text-neutral-500">
                            · Apps Manager: {linked.name}
                          </span>
                        ) : null;
                      })()}
                      {!item.visible && (
                        <span className="text-xs font-normal text-neutral-400">· Hidden</span>
                      )}
                    </div>
                    <div className="text-xs text-neutral-500 truncate">
                      {item.tagline || item.spotsNote || 'No tagline'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => toggleVisibility(item)}
                    aria-label={item.visible ? `Hide ${item.name}` : `Show ${item.name}`}
                    title={item.visible ? 'Visible on public page' : 'Hidden from public page'}
                    className={`p-2 rounded-lg border cursor-pointer ${
                      item.visible
                        ? 'border-neutral-200 text-neutral-700 hover:bg-neutral-50'
                        : 'border-neutral-200 bg-neutral-100 text-neutral-400 hover:text-neutral-700'
                    }`}
                  >
                    {item.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => moveItem(idx, -1)}
                    disabled={idx === 0}
                    aria-label="Move up"
                    className="p-2 rounded-lg border border-neutral-200 hover:bg-neutral-50 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveItem(idx, 1)}
                    disabled={idx === items.length - 1}
                    aria-label="Move down"
                    className="p-2 rounded-lg border border-neutral-200 hover:bg-neutral-50 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditing({
                        ...item,
                        linkedAppId: item.linkedAppId ?? null,
                        googleGroupLabel: item.googleGroupLabel || '1. Join Google Group',
                        googleGroupUrl: item.googleGroupUrl || '',
                        playStoreLabel: item.playStoreLabel || '2. Open Play Store Link',
                        playStoreUrl: item.playStoreUrl || '',
                        popupNote: item.popupNote || '',
                      });
                      setShowForm(true);
                    }}
                    aria-label={`Edit ${item.name}`}
                    className="p-2 rounded-lg text-neutral-600 hover:bg-neutral-100 cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  {confirmDeleteId === item.id ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        className="px-2 py-1.5 rounded-lg bg-red-600 text-white text-[11px] font-semibold hover:bg-red-700 cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1.5 rounded-lg border border-neutral-200 text-neutral-600 text-[11px] font-semibold hover:bg-neutral-50 cursor-pointer"
                      >
                        No
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(item.id)}
                      aria-label={`Delete ${item.name}`}
                      className="p-2 rounded-lg text-neutral-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      <MediaPickerModal
        open={mediaPickerOpen}
        onClose={() => setMediaPickerOpen(false)}
        onSelect={(url) => setEditing((prev) => ({ ...prev, iconUrl: url }))}
      />
    </div>
  );
}
