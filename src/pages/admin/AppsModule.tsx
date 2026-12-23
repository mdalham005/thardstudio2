import React, { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, ExternalLink, Eye, EyeOff, GripVertical, ImagePlus, Loader2, Megaphone, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { CategorySelect, emitCategoriesUpdated } from '../../components/CategorySelect.tsx';
import { DownloadButtonIcon, DynamicIcon } from '../../components/Icons.tsx';
import { useAuth } from '../../lib/authContext.tsx';
import { buildAppOfferHeadline } from '../../lib/offerHelpers.ts';
import { parseVideoEmbed } from '../../lib/videoEmbed.ts';
import type { AppChangelogItem, AppDownloadLink, AppItem, CustomPage, OfferSettings } from '../../types/cms.ts';
import { MediaPickerModal } from './MediaModule.tsx';

const DEFAULT_DOWNLOAD_LINKS: AppDownloadLink[] = [
  { label: 'App Store', url: 'https://apps.apple.com', iconKey: 'apple', iconOnly: false },
  { label: 'Google Play', url: 'https://play.google.com', iconKey: 'playstore', iconOnly: false },
];

const EMPTY_APP: Omit<AppItem, 'id'> = {
  name: '',
  heroTitle: '',
  slug: '',
  category: 'Productivity',
  shortDescription: '',
  fullDescription: '',
  iconKey: 'sparkles',
  iconUrl: null,
  iconOnly: false,
  accentColor: '#7c3aed',
  videoUrl: '',
  featureImageUrl: '',
  screenshotsJson: [],
  changelogsJson: [],
  appStoreUrl: '',
  playStoreUrl: '',
  downloadLinksJson: DEFAULT_DOWNLOAD_LINKS.map((btn) => ({ ...btn })),
  privacyEnabled: false,
  privacySlug: 'privacy',
  privacyPolicy: '',
  dataDeletionEnabled: false,
  dataDeletionSlug: 'delete-account',
  dataDeletionInfo: '',
  supportEmail: '',
  linkedPageSlug: '',
  featuredInHero: true,
  visible: true,
  sortOrder: 0,
};

const ICON_OPTIONS = [
  'flame',
  'wallet',
  'notebook',
  'moon',
  'smartphone',
  'activity',
  'bell',
  'calendar',
  'compass',
  'zap',
  'sparkles',
];

const BUTTON_ICON_OPTIONS = [
  { value: 'apple', label: 'Apple / App Store' },
  { value: 'playstore', label: 'Google Play' },
  { value: 'softonic', label: 'Softonic' },
  { value: 'apkpure', label: 'APKPure' },
  { value: 'aptoide', label: 'Aptoide' },
  { value: 'uptodown', label: 'Uptodown' },
  { value: 'download', label: 'Download Arrow' },
  { value: 'globe', label: 'Website / Globe' },
  { value: 'laptop', label: 'Desktop / Laptop' },
  { value: 'smartphone', label: 'Mobile / APK' },
  { value: 'github', label: 'GitHub' },
  { value: 'external', label: 'External Link' },
];

const DEFAULT_STORE_LABELS: Record<string, string> = {
  apple: 'App Store',
  playstore: 'Google Play',
  softonic: 'Softonic',
  apkpure: 'APKPure',
  aptoide: 'Aptoide',
  uptodown: 'Uptodown',
  download: 'Download',
};

function deriveEditableLinks(app: AppItem): AppDownloadLink[] {
  if (Array.isArray(app.downloadLinksJson) && app.downloadLinksJson.length > 0) {
    return app.downloadLinksJson.map((btn) => ({
      label: btn.label ?? '',
      url: btn.url ?? '',
      iconKey: btn.iconKey || 'download',
      iconOnly: Boolean(btn.iconOnly),
    }));
  }
  const legacy: AppDownloadLink[] = [];
  if (app.appStoreUrl?.trim()) {
    legacy.push({
      label: 'App Store',
      url: app.appStoreUrl.trim(),
      iconKey: 'apple',
      iconOnly: false,
    });
  }
  if (app.playStoreUrl?.trim()) {
    legacy.push({
      label: 'Google Play',
      url: app.playStoreUrl.trim(),
      iconKey: 'playstore',
      iconOnly: false,
    });
  }
  return legacy;
}

export function AppsModule() {
  const { authFetch } = useAuth();
  const [apps, setApps] = useState<AppItem[]>([]);
  const [pages, setPages] = useState<CustomPage[]>([]);
  const [offer, setOffer] = useState<OfferSettings | null>(null);
  const [featureInOfferBar, setFeatureInOfferBar] = useState(false);
  const [offerBusyId, setOfferBusyId] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState<Omit<AppItem, 'id'> & { id?: number }>(EMPTY_APP);
  const [showForm, setShowForm] = useState(false);
  const [mediaTarget, setMediaTarget] = useState<'icon' | 'featureImage' | 'screenshot' | null>(null);
  const [screenshotUrlInput, setScreenshotUrlInput] = useState('');
  const [dragShotIdx, setDragShotIdx] = useState<number | null>(null);
  const [dragOverShotIdx, setDragOverShotIdx] = useState<number | null>(null);
  const [appSearch, setAppSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (confirmDeleteId === null) return;
    const t = window.setTimeout(() => setConfirmDeleteId(null), 4000);
    return () => window.clearTimeout(t);
  }, [confirmDeleteId]);

  const loadApps = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [appsRes, pagesRes, offerRes] = await Promise.all([
        authFetch('/api/admin/apps'),
        authFetch('/api/admin/pages'),
        authFetch('/api/admin/offer'),
      ]);
      if (!appsRes.ok) throw new Error('Failed to load apps');
      const data = await appsRes.json();
      setApps(Array.isArray(data) ? data : []);
      if (pagesRes.ok) {
        const pData = await pagesRes.json();
        setPages(Array.isArray(pData) ? pData : []);
      }
      if (offerRes.ok) {
        const oData = await offerRes.json();
        setOffer({ ...oData, appId: oData?.appId ?? null });
      }
    } catch {
      setError('Failed to load apps');
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    loadApps();
  }, [loadApps]);

  const screenshots = editing.screenshotsJson || [];
  const changelogs = editing.changelogsJson || [];

  const addScreenshotUrl = (rawUrl: string) => {
    const clean = rawUrl.trim();
    if (!clean) return;
    setEditing((prev) => ({
      ...prev,
      screenshotsJson: [...(prev.screenshotsJson || []), clean],
    }));
  };

  const moveScreenshot = (fromIdx: number, toIdx: number) => {
    setEditing((prev) => {
      const list = [...(prev.screenshotsJson || [])];
      if (
        fromIdx < 0 ||
        toIdx < 0 ||
        fromIdx >= list.length ||
        toIdx >= list.length ||
        fromIdx === toIdx
      ) {
        return prev;
      }
      const [moved] = list.splice(fromIdx, 1);
      list.splice(toIdx, 0, moved);
      return { ...prev, screenshotsJson: list };
    });
  };

  const addChangelog = () => {
    const today = new Date().toISOString().slice(0, 10);
    setEditing((prev) => ({
      ...prev,
      changelogsJson: [
        { version: 'v1.0.0', releaseDate: today, notes: '' },
        ...(prev.changelogsJson || []),
      ],
    }));
  };

  const updateChangelog = (idx: number, patch: Partial<AppChangelogItem>) => {
    setEditing((prev) => ({
      ...prev,
      changelogsJson: (prev.changelogsJson || []).map((item, i) =>
        i === idx ? { ...item, ...patch } : item,
      ),
    }));
  };

  const removeChangelog = (idx: number) => {
    setEditing((prev) => ({
      ...prev,
      changelogsJson: (prev.changelogsJson || []).filter((_, i) => i !== idx),
    }));
  };

  const links = editing.downloadLinksJson || [];

  const updateLink = (idx: number, patch: Partial<AppDownloadLink>) => {
    const next = links.map((item, i) => (i === idx ? { ...item, ...patch } : item));
    setEditing({ ...editing, downloadLinksJson: next });
  };

  const addLink = () => {
    setEditing({
      ...editing,
      downloadLinksJson: [
        ...links,
        { label: 'Download', url: 'https://', iconKey: 'download', iconOnly: false },
      ],
    });
  };

  const moveLink = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= links.length) return;
    const next = [...links];
    [next[idx], next[target]] = [next[target], next[idx]];
    setEditing({ ...editing, downloadLinksJson: next });
  };

  const removeLink = (idx: number) => {
    setEditing({
      ...editing,
      downloadLinksJson: links.filter((_, i) => i !== idx),
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const normalizedLinks = (editing.downloadLinksJson || []).map((btn) => ({
        label: btn.label.trim(),
        url: btn.url.trim(),
        iconKey: btn.iconKey || 'download',
        iconOnly: Boolean(btn.iconOnly),
      }));

      const firstApple = normalizedLinks.find((b) => b.iconKey === 'apple')?.url || '';
      const firstPlay = normalizedLinks.find((b) => b.iconKey === 'playstore')?.url || '';

      const url = editing.id ? `/api/admin/apps/${editing.id}` : '/api/admin/apps';
      const method = editing.id ? 'PUT' : 'POST';
      const res = await authFetch(url, {
        method,
        body: JSON.stringify({
          ...editing,
          heroTitle: editing.heroTitle?.trim() || '',
          fullDescription: editing.fullDescription || '',
          privacyEnabled: Boolean(editing.privacyEnabled),
          privacySlug: (editing.privacySlug || 'privacy')
            .toLowerCase()
            .replace(/[^a-z0-9-]+/g, '-')
            .replace(/^-+|-+$/g, '') || 'privacy',
          privacyPolicy: editing.privacyPolicy || '',
          dataDeletionEnabled: Boolean(editing.dataDeletionEnabled),
          dataDeletionSlug: (editing.dataDeletionSlug || 'delete-account')
            .toLowerCase()
            .replace(/[^a-z0-9-]+/g, '-')
            .replace(/^-+|-+$/g, '') || 'delete-account',
          dataDeletionInfo: editing.dataDeletionInfo || '',
          supportEmail: editing.supportEmail?.trim() || '',
          linkedPageSlug: editing.linkedPageSlug?.trim() || '',
          videoUrl: editing.videoUrl?.trim() || '',
          featureImageUrl: editing.featureImageUrl?.trim() || '',
          screenshotsJson: (editing.screenshotsJson || []).map((s) => s.trim()).filter(Boolean),
          changelogsJson: (editing.changelogsJson || []).filter(
            (c) => c.version.trim() && c.notes.trim(),
          ),
          iconUrl: editing.iconUrl?.trim() || null,
          iconOnly: Boolean(editing.iconOnly),
          visible: editing.visible !== false,
          appStoreUrl: firstApple,
          playStoreUrl: firstPlay,
          downloadLinksJson: normalizedLinks,
          sortOrder: editing.id ? editing.sortOrder : apps.length + 1,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Save failed');

      if (offer) {
        const isCurrentlySelected = offer.appId === json.id;
        if (featureInOfferBar) {
          const prevAppSlug = apps.find((a) => a.id === json.id)?.slug;
          const hasCustomHref =
            isCurrentlySelected &&
            Boolean(offer.linkHref?.trim()) &&
            offer.linkHref !== `/apps/${prevAppSlug || json.slug}`;
          const offerRes = await authFetch('/api/admin/offer', {
            method: 'PUT',
            body: JSON.stringify({
              enabled: true,
              appId: json.id,
              text: isCurrentlySelected ? offer.text : '',
              linkLabel: offer.linkLabel || 'Get the app',
              linkHref: hasCustomHref ? offer.linkHref : `/apps/${json.slug}`,
              endsAt: offer.endsAt || null,
            }),
          });
          if (offerRes.ok) {
            const updatedOffer = await offerRes.json();
            setOffer({ ...updatedOffer, appId: updatedOffer?.appId ?? null });
          }
        } else if (offer.enabled && isCurrentlySelected) {
          const fallbackText = offer.text?.trim() || buildAppOfferHeadline(json);
          const offerRes = await authFetch('/api/admin/offer', {
            method: 'PUT',
            body: JSON.stringify({
              enabled: offer.enabled,
              appId: null,
              text: fallbackText,
              linkLabel: offer.linkLabel || 'Get the app',
              linkHref: '#apps',
              endsAt: offer.endsAt || null,
            }),
          });
          if (offerRes.ok) {
            const updatedOffer = await offerRes.json();
            setOffer({ ...updatedOffer, appId: updatedOffer?.appId ?? null });
          }
        }
      }

      emitCategoriesUpdated();
      setShowForm(false);
      setEditing(EMPTY_APP);
      setFeatureInOfferBar(false);
      await loadApps();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const toggleOfferBarApp = async (app: AppItem) => {
    setOfferBusyId(app.id);
    setError(null);
    setNotice(null);
    try {
      const currentOffer = offer;
      const isSelected = Boolean(currentOffer && currentOffer.enabled && currentOffer.appId === app.id);
      const nextPayload = isSelected
        ? {
            enabled: currentOffer?.enabled ?? true,
            appId: null,
            text: currentOffer?.text?.trim() || buildAppOfferHeadline(app),
            linkLabel: currentOffer?.linkLabel || 'Get the app',
            linkHref: '#apps',
            endsAt: currentOffer?.endsAt || null,
          }
        : {
            enabled: true,
            appId: app.id,
            text: '',
            linkLabel: currentOffer?.linkLabel || 'Get the app',
            linkHref: `/apps/${app.slug}`,
            endsAt: currentOffer?.endsAt || null,
          };
      const res = await authFetch('/api/admin/offer', {
        method: 'PUT',
        body: JSON.stringify(nextPayload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to update Offer Bar');
      setOffer({ ...json, appId: json?.appId ?? null });
      if (editing.id === app.id) {
        setFeatureInOfferBar(!isSelected);
      }
      setNotice(
        isSelected
          ? `Removed ${app.name || app.slug} from Offer Bar selection.`
          : `${app.name || app.slug} is now selected for the Offer Bar.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update Offer Bar');
    } finally {
      setOfferBusyId(null);
    }
  };

  const toggleAppVisibility = async (app: AppItem) => {
    const nextVisible = app.visible === false;
    setApps((prev) =>
      prev.map((row) => (row.id === app.id ? { ...row, visible: nextVisible } : row)),
    );
    try {
      const res = await authFetch(`/api/admin/apps/${app.id}/visibility`, {
        method: 'PATCH',
        body: JSON.stringify({ visible: nextVisible }),
      });
      if (!res.ok) throw new Error('Visibility toggle failed');
    } catch {
      setApps((prev) =>
        prev.map((row) => (row.id === app.id ? { ...row, visible: !nextVisible } : row)),
      );
      setError('Failed to toggle app visibility');
    }
  };

  const moveApp = async (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= apps.length) return;
    const prev = [...apps];
    const next = [...apps];
    [next[idx], next[target]] = [next[target], next[idx]];
    setApps(next);
    setError(null);
    try {
      const res = await authFetch('/api/admin/apps/reorder', {
        method: 'POST',
        body: JSON.stringify({ ids: next.map((a) => a.id) }),
      });
      if (!res.ok) throw new Error('Failed to reorder apps');
    } catch (err) {
      setApps(prev);
      setError(err instanceof Error ? err.message : 'Failed to reorder apps');
    }
  };

  const handleDelete = async (id: number) => {
    setError(null);
    try {
      const res = await authFetch(`/api/admin/apps/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || 'Failed to delete app');
      }
      setConfirmDeleteId(null);
      setApps((prev) => prev.filter((a) => a.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete app');
    }
  };

  const needle = appSearch.trim().toLowerCase();
  const visibleApps = needle
    ? apps.filter(
        (a) =>
          (a.name || '').toLowerCase().includes(needle) ||
          (a.slug || '').toLowerCase().includes(needle) ||
          (a.category || '').toLowerCase().includes(needle),
      )
    : apps;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-neutral-600 min-w-0">
          Manage your studio apps, custom icons, icon-only cards, and customizable download buttons.
        </p>
        <button
          type="button"
          onClick={() => {
            setEditing({
              ...EMPTY_APP,
              downloadLinksJson: DEFAULT_DOWNLOAD_LINKS.map((b) => ({ ...b })),
            });
            setFeatureInOfferBar(false);
            setShowForm(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-neutral-950 text-white text-xs font-semibold shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add App</span>
        </button>
      </div>

      {notice && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs text-emerald-700">
          {notice}
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {showForm && (
        <form onSubmit={handleSave} className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-display text-base font-bold text-neutral-950">
              {editing.id ? `Edit ${editing.name || editing.slug}` : 'Create App'}
            </h3>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-800 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(editing.iconOnly)}
                onChange={(e) => setEditing({ ...editing, iconOnly: e.target.checked })}
                className="w-4 h-4 accent-[#7c3aed]"
              />
              <span>Icon-only card (hide title, category & description)</span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                App Name {editing.iconOnly ? '(optional)' : ''}
              </label>
              <input
                type="text"
                required={!editing.iconOnly}
                placeholder="App name"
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
                placeholder="Slug (e.g. pulsedaily)"
                value={editing.slug}
                onChange={(e) => setEditing({ ...editing, slug: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Category (optional)
              </label>
              <CategorySelect
                value={editing.category}
                onChange={(nextCategory) => setEditing({ ...editing, category: nextCategory })}
                allowEmpty
                canDelete
                ariaLabel="App category"
              />
            </div>
          </div>

          {!editing.iconOnly && (
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Short Description (optional — leave blank for no description text)
              </label>
              <textarea
                rows={2}
                placeholder="Short description"
                value={editing.shortDescription}
                onChange={(e) => setEditing({ ...editing, shortDescription: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
              />
            </div>
          )}

          {/* Icon customization */}
          <div className="rounded-xl border border-neutral-200 bg-neutral-50/70 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {editing.iconUrl ? (
                  <img
                    src={editing.iconUrl}
                    alt="App icon preview"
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
                    Upload/select a custom icon image or pick a vector icon & color.
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMediaTarget('icon')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-800 hover:bg-neutral-50 cursor-pointer"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>Choose / Upload Icon</span>
                </button>
                {editing.iconUrl && (
                  <button
                    type="button"
                    onClick={() => setEditing({ ...editing, iconUrl: null })}
                    aria-label="Clear custom icon"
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
                <label className="block text-xs font-semibold text-neutral-700 mb-1">Fallback Vector Icon</label>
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
                <label className="block text-xs font-semibold text-neutral-700 mb-1">Accent Color</label>
                <input
                  type="color"
                  value={editing.accentColor}
                  onChange={(e) => setEditing({ ...editing, accentColor: e.target.value })}
                  className="w-full h-10 rounded-xl border border-neutral-200 bg-white px-1 cursor-pointer"
                />
              </div>
            </div>
          </div>

          {/* Customizable Download Link Buttons */}
          <div className="rounded-xl border border-neutral-200 bg-neutral-50/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-neutral-900">
                  Download Link Buttons ({links.length})
                </div>
                <div className="text-[11px] text-neutral-500">
                  Add as many store, web, APK, desktop, or icon-only download buttons as needed.
                </div>
              </div>
              <button
                type="button"
                onClick={addLink}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Download Button</span>
              </button>
            </div>

            {links.length === 0 ? (
              <div className="rounded-xl border border-dashed border-neutral-300 bg-white p-4 text-center text-xs text-neutral-500">
                No download buttons added yet. Click &ldquo;Add Download Button&rdquo; to attach links.
              </div>
            ) : (
              <div className="space-y-2.5">
                {links.map((btn, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-neutral-200 bg-white p-3 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center"
                  >
                    <div className="md:col-span-3 flex items-center gap-2">
                      <span className="w-8 h-8 rounded-lg bg-neutral-100 border border-neutral-200 inline-flex items-center justify-center shrink-0 text-neutral-800">
                        <DownloadButtonIcon name={btn.iconKey} className="w-4 h-4" />
                      </span>
                      <select
                        value={btn.iconKey}
                        onChange={(e) => {
                          const nextIcon = e.target.value;
                          const trimmedLabel = (btn.label || '').trim();
                          const isAutoReplaceable =
                            !trimmedLabel || Object.values(DEFAULT_STORE_LABELS).includes(trimmedLabel);
                          updateLink(idx, {
                            iconKey: nextIcon,
                            ...(isAutoReplaceable && DEFAULT_STORE_LABELS[nextIcon]
                              ? { label: DEFAULT_STORE_LABELS[nextIcon] }
                              : {}),
                          });
                        }}
                        aria-label="Button icon"
                        className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 text-xs bg-white"
                      >
                        {BUTTON_ICON_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="md:col-span-3">
                      <input
                        type="text"
                        placeholder={btn.iconOnly ? 'Label (hidden)' : 'Button text (e.g. App Store)'}
                        value={btn.label}
                        onChange={(e) => updateLink(idx, { label: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs"
                      />
                    </div>

                    <div className="md:col-span-3">
                      <input
                        type="text"
                        required
                        placeholder="https://..."
                        value={btn.url}
                        onChange={(e) => updateLink(idx, { url: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs font-mono"
                      />
                    </div>

                    <div className="md:col-span-3 flex items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-1.5 text-xs text-neutral-700 cursor-pointer whitespace-nowrap">
                        <input
                          type="checkbox"
                          checked={Boolean(btn.iconOnly)}
                          onChange={(e) => updateLink(idx, { iconOnly: e.target.checked })}
                          className="w-3.5 h-3.5 accent-[#7c3aed]"
                        />
                        <span>Icon only</span>
                      </label>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => moveLink(idx, -1)}
                          aria-label="Move button up"
                          className="p-1.5 rounded-lg border border-neutral-200 hover:bg-neutral-50 cursor-pointer"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveLink(idx, 1)}
                          aria-label="Move button down"
                          className="p-1.5 rounded-lg border border-neutral-200 hover:bg-neutral-50 cursor-pointer"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeLink(idx)}
                          aria-label="Remove download button"
                          className="p-1.5 rounded-lg text-neutral-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* App Detail Page, Custom Page Linking & Screenshots */}
          <div className="rounded-xl border border-neutral-200 bg-neutral-50/70 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-neutral-900">
                  App Store &amp; Detail Page Settings
                </div>
                <div className="text-[11px] text-neutral-500">
                  Configure the dedicated app page (/apps/{editing.slug || 'slug'}), screenshots, release notes, and store legal URLs.
                </div>
              </div>
              {editing.slug && (
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                  <a
                    href={`/apps/${editing.slug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[#7c3aed] hover:underline"
                  >
                    <span>/apps/{editing.slug}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  {editing.privacyEnabled && editing.privacyPolicy?.trim() && (
                    <a
                      href={`/apps/${editing.slug}/${(editing.privacySlug || 'privacy').trim().toLowerCase()}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-neutral-600 hover:underline"
                    >
                      <span>Privacy URL</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  {editing.dataDeletionEnabled && editing.dataDeletionInfo?.trim() && (
                    <a
                      href={`/apps/${editing.slug}/${(editing.dataDeletionSlug || 'delete-account').trim().toLowerCase()}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-neutral-600 hover:underline"
                    >
                      <span>Data Deletion URL</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Card Tap Destination Page
                </label>
                <select
                  value={editing.linkedPageSlug || ''}
                  onChange={(e) => setEditing({ ...editing, linkedPageSlug: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                >
                  <option value="">Dedicated App Page (/apps/{editing.slug || 'slug'})</option>
                  {pages.map((pg) => (
                    <option key={pg.id} value={pg.slug}>
                      Custom Page: {pg.title} (/{pg.slug})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Support Email (optional)
                </label>
                <input
                  type="email"
                  placeholder="support@thardstudio.com"
                  value={editing.supportEmail || ''}
                  onChange={(e) => setEditing({ ...editing, supportEmail: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Full App Description (Markdown — shown on /apps/{editing.slug || 'slug'})
              </label>
              <textarea
                rows={4}
                placeholder="Write detailed features, offline privacy notes, and workflows..."
                value={editing.fullDescription || ''}
                onChange={(e) => setEditing({ ...editing, fullDescription: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-sm font-mono"
              />
            </div>

            {/* Optional Promo Video & 1024x500 Feature Graphic */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-neutral-200/70">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-neutral-800">
                    1. Promo Video Link (optional)
                  </label>
                  {editing.videoUrl?.trim() && (() => {
                    const parsedVid = parseVideoEmbed(editing.videoUrl);
                    return parsedVid ? (
                      <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                        {parsedVid.label} ready
                      </span>
                    ) : (
                      <span className="text-[11px] font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded">
                        Use YouTube, Vimeo, or MP4 URL
                      </span>
                    );
                  })()}
                </div>
                <input
                  type="text"
                  value={editing.videoUrl || ''}
                  onChange={(e) => setEditing({ ...editing, videoUrl: e.target.value })}
                  placeholder="https://youtube.com/watch?v=... or .mp4"
                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-mono"
                />
                <p className="text-[11px] text-neutral-500">
                  Shown first in the Play Store-style preview strip. Supports YouTube, Vimeo, or direct MP4/WebM links.
                </p>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-neutral-800">
                    2. Feature Graphic — 1024 × 500 px (optional)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setMediaTarget('featureImage')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-neutral-200 bg-white text-[11px] font-semibold hover:bg-neutral-50 cursor-pointer"
                    >
                      <ImagePlus className="w-3 h-3" />
                      <span>Library</span>
                    </button>
                    {editing.featureImageUrl && (
                      <button
                        type="button"
                        onClick={() => setEditing({ ...editing, featureImageUrl: '' })}
                        className="px-2 py-1 rounded-lg border border-neutral-200 bg-white text-[11px] text-neutral-500 hover:text-red-600 cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
                <input
                  type="text"
                  value={editing.featureImageUrl || ''}
                  onChange={(e) => setEditing({ ...editing, featureImageUrl: e.target.value })}
                  placeholder="Paste 1024×500 feature graphic URL"
                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-mono"
                />
                {editing.featureImageUrl?.trim() ? (
                  <div className="w-full max-w-[260px] aspect-[1024/500] rounded-lg overflow-hidden border border-neutral-200 bg-neutral-100">
                    <img
                      src={editing.featureImageUrl}
                      alt="Feature graphic preview"
                      width={512}
                      height={250}
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-center"
                    />
                  </div>
                ) : (
                  <p className="text-[11px] text-neutral-500">
                    Displayed as a compact 1024×500 card beside the video &amp; screenshots, and used for link share previews.
                  </p>
                )}
              </div>
            </div>

            {/* Screenshots Gallery */}
            <div className="space-y-2.5 pt-2 border-t border-neutral-200/70">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold text-neutral-800">
                  3. Screenshots Gallery ({screenshots.length})
                </label>
                <button
                  type="button"
                  onClick={() => setMediaTarget('screenshot')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs font-semibold hover:bg-neutral-50 cursor-pointer"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>Add from Media Library</span>
                </button>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={screenshotUrlInput}
                  onChange={(e) => setScreenshotUrlInput(e.target.value)}
                  placeholder="Paste screenshot URL (/uploads/... or https://...)"
                  className="flex-1 px-3 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={() => {
                    addScreenshotUrl(screenshotUrlInput);
                    setScreenshotUrlInput('');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-neutral-900 text-white text-xs font-semibold cursor-pointer"
                >
                  Add URL
                </button>
              </div>

              {screenshots.length > 0 && (
                <div className="space-y-2">
                  {screenshots.length > 1 && (
                    <p className="text-[11px] text-neutral-500">
                      Drag screenshots to reorder their position (or focus a card and press ← / →).
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2.5">
                    {screenshots.map((src, sIdx) => {
                      const isDragging = dragShotIdx === sIdx;
                      const isDropTarget =
                        dragOverShotIdx === sIdx && dragShotIdx !== null && dragShotIdx !== sIdx;
                      return (
                        <div
                          key={`${src}-${sIdx}`}
                          draggable={screenshots.length > 1}
                          tabIndex={screenshots.length > 1 ? 0 : undefined}
                          aria-label={`Screenshot ${sIdx + 1} of ${screenshots.length}. Drag to reorder.`}
                          onDragStart={(e) => {
                            setDragShotIdx(sIdx);
                            setDragOverShotIdx(sIdx);
                            e.dataTransfer.effectAllowed = 'move';
                            e.dataTransfer.setData('text/plain', String(sIdx));
                          }}
                          onDragOver={(e) => {
                            if (dragShotIdx === null) return;
                            e.preventDefault();
                            e.dataTransfer.dropEffect = 'move';
                            if (dragOverShotIdx !== sIdx) setDragOverShotIdx(sIdx);
                          }}
                          onDragLeave={(e) => {
                            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                              setDragOverShotIdx((curr) => (curr === sIdx ? null : curr));
                            }
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            const rawFrom = e.dataTransfer.getData('text/plain');
                            const fromIdx =
                              dragShotIdx !== null
                                ? dragShotIdx
                                : /^\d+$/.test(rawFrom)
                                  ? Number(rawFrom)
                                  : null;
                            if (fromIdx !== null && fromIdx !== sIdx) {
                              moveScreenshot(fromIdx, sIdx);
                            }
                            setDragShotIdx(null);
                            setDragOverShotIdx(null);
                          }}
                          onDragEnd={() => {
                            setDragShotIdx(null);
                            setDragOverShotIdx(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'ArrowLeft' && sIdx > 0) {
                              e.preventDefault();
                              moveScreenshot(sIdx, sIdx - 1);
                            } else if (e.key === 'ArrowRight' && sIdx < screenshots.length - 1) {
                              e.preventDefault();
                              moveScreenshot(sIdx, sIdx + 1);
                            }
                          }}
                          className={`group relative rounded-xl border bg-white p-1.5 flex items-center gap-1.5 select-none transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7c3aed]/50 ${
                            screenshots.length > 1 ? 'cursor-grab active:cursor-grabbing' : ''
                          } ${
                            isDragging
                              ? 'opacity-40 border-neutral-300 scale-[0.98]'
                              : isDropTarget
                                ? 'border-[#7c3aed] ring-2 ring-[#7c3aed]/35 bg-violet-50/50 scale-[1.02]'
                                : 'border-neutral-200 hover:border-neutral-300'
                          }`}
                        >
                          {screenshots.length > 1 && (
                            <span
                              title="Drag to reorder"
                              className="text-neutral-300 group-hover:text-neutral-500 transition-colors shrink-0"
                            >
                              <GripVertical className="w-3.5 h-3.5" />
                            </span>
                          )}
                          <div className="relative shrink-0">
                            <img
                              src={src}
                              alt={`Screenshot ${sIdx + 1}`}
                              width={48}
                              height={64}
                              decoding="async"
                              draggable={false}
                              referrerPolicy="no-referrer"
                              className="w-12 h-16 rounded-lg object-cover bg-neutral-100 pointer-events-none"
                            />
                            <span className="absolute top-1 left-1 min-w-[16px] h-4 px-1 rounded bg-neutral-950/75 text-white text-[10px] font-bold leading-4 text-center tabular-nums">
                              {sIdx + 1}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setDragShotIdx(null);
                              setDragOverShotIdx(null);
                              setEditing((prev) => ({
                                ...prev,
                                screenshotsJson: (prev.screenshotsJson || []).filter(
                                  (_, i) => i !== sIdx,
                                ),
                              }));
                            }}
                            aria-label={`Remove screenshot ${sIdx + 1}`}
                            className="p-1 rounded text-neutral-400 hover:text-red-600 cursor-pointer shrink-0"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Release Changelogs */}
            <div className="space-y-2.5 pt-2 border-t border-neutral-200/70">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold text-neutral-800">
                  Release Changelogs ({changelogs.length})
                </label>
                <button
                  type="button"
                  onClick={addChangelog}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs font-semibold hover:bg-neutral-50 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Release Note</span>
                </button>
              </div>

              {changelogs.map((entry, cIdx) => (
                <div
                  key={cIdx}
                  className="rounded-xl border border-neutral-200 bg-white p-3 space-y-2"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={entry.version}
                      onChange={(e) => updateChangelog(cIdx, { version: e.target.value })}
                      placeholder="v1.2.0"
                      className="w-28 px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs font-mono font-bold"
                    />
                    <input
                      type="text"
                      value={entry.releaseDate}
                      onChange={(e) => updateChangelog(cIdx, { releaseDate: e.target.value })}
                      placeholder="YYYY-MM-DD"
                      className="w-32 px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => removeChangelog(cIdx)}
                      aria-label="Remove release note"
                      className="ml-auto p-1 text-neutral-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={entry.notes}
                    onChange={(e) => updateChangelog(cIdx, { notes: e.target.value })}
                    placeholder="- What's new in this release..."
                    className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 text-xs font-mono"
                  />
                </div>
              ))}
            </div>

            {/* Per-App Custom Privacy Policy & Account Deletion Pages (No Templates) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-3 border-t border-neutral-200/70">
              {/* Privacy Policy */}
              <div className="rounded-xl border border-neutral-200 bg-white p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-neutral-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(editing.privacyEnabled)}
                      onChange={(e) => setEditing({ ...editing, privacyEnabled: e.target.checked })}
                      className="w-4 h-4 accent-[#7c3aed]"
                    />
                    <span>Publish Privacy Policy Page</span>
                  </label>
                  {editing.slug && editing.privacyEnabled && editing.privacyPolicy?.trim() && (
                    <a
                      href={`/apps/${editing.slug}/${(editing.privacySlug || 'privacy').trim().toLowerCase()}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#7c3aed] hover:underline"
                    >
                      <span>View live</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                    Page Slug (URL: /apps/{editing.slug || 'app-slug'}/{(editing.privacySlug || 'privacy').toLowerCase()})
                  </label>
                  <input
                    type="text"
                    value={editing.privacySlug ?? 'privacy'}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        privacySlug: e.target.value
                          .toLowerCase()
                          .replace(/[^a-z0-9-]+/g, '-'),
                      })
                    }
                    placeholder="privacy"
                    className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                    Privacy Policy Content (HTML or Markdown — rendered safely)
                  </label>
                  <textarea
                    rows={5}
                    placeholder="Write your full app privacy policy here..."
                    value={editing.privacyPolicy || ''}
                    onChange={(e) => setEditing({ ...editing, privacyPolicy: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs font-mono"
                  />
                </div>
                <p className="text-[11px] text-neutral-500">
                  Leave unpublished to hide it from the app page and return 404 on the link.
                </p>
              </div>

              {/* Account & Data Deletion */}
              <div className="rounded-xl border border-neutral-200 bg-white p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-neutral-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(editing.dataDeletionEnabled)}
                      onChange={(e) =>
                        setEditing({ ...editing, dataDeletionEnabled: e.target.checked })
                      }
                      className="w-4 h-4 accent-[#7c3aed]"
                    />
                    <span>Publish Account &amp; Data Deletion Page</span>
                  </label>
                  {editing.slug && editing.dataDeletionEnabled && editing.dataDeletionInfo?.trim() && (
                    <a
                      href={`/apps/${editing.slug}/${(editing.dataDeletionSlug || 'delete-account').trim().toLowerCase()}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#7c3aed] hover:underline"
                    >
                      <span>View live</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                    Page Slug (URL: /apps/{editing.slug || 'app-slug'}/{(editing.dataDeletionSlug || 'delete-account').toLowerCase()})
                  </label>
                  <input
                    type="text"
                    value={editing.dataDeletionSlug ?? 'delete-account'}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        dataDeletionSlug: e.target.value
                          .toLowerCase()
                          .replace(/[^a-z0-9-]+/g, '-'),
                      })
                    }
                    placeholder="delete-account"
                    className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                    Deletion Instructions Content (HTML or Markdown — rendered safely)
                  </label>
                  <textarea
                    rows={5}
                    placeholder="Write your account/data deletion steps here..."
                    value={editing.dataDeletionInfo || ''}
                    onChange={(e) => setEditing({ ...editing, dataDeletionInfo: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs font-mono"
                  />
                </div>
                <p className="text-[11px] text-neutral-500">
                  Leave unchecked if your app does not require accounts — it won&apos;t show on the app page.
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-4 pt-1">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-5">
                <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editing.visible !== false}
                    onChange={(e) => setEditing({ ...editing, visible: e.target.checked })}
                    className="w-4 h-4 accent-[#7c3aed]"
                  />
                  <span>Show on public page</span>
                </label>

                <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editing.featuredInHero}
                    onChange={(e) => setEditing({ ...editing, featuredInHero: e.target.checked })}
                    className="w-4 h-4 accent-[#7c3aed]"
                  />
                  <span>Feature in Hero tiles</span>
                </label>

                <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={featureInOfferBar}
                    onChange={(e) => setFeatureInOfferBar(e.target.checked)}
                    className="w-4 h-4 accent-[#7c3aed]"
                  />
                  <span>Show in Offer Bar</span>
                </label>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-neutral-950 text-white text-xs font-semibold cursor-pointer"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editing.id ? 'Update App' : 'Create App'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="px-4 py-2.5 rounded-xl border border-neutral-200 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>

            {editing.featuredInHero && (
              <div className="rounded-xl border border-neutral-200 bg-neutral-50/70 p-3.5">
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Hero Tile Title (optional)
                </label>
                <input
                  type="text"
                  maxLength={80}
                  placeholder={editing.name || 'Short title for Hero floating tile (uses App Name if blank)'}
                  value={editing.heroTitle || ''}
                  onChange={(e) => setEditing({ ...editing, heroTitle: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                />
                <p className="text-[11px] text-neutral-500 mt-1">
                  Leave blank to display the full App Name in the Hero floating card, or enter a shorter label.
                </p>
              </div>
            )}
          </div>
        </form>
      )}

      {apps.length > 2 && (
        <div className="relative max-w-sm">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={appSearch}
            onChange={(e) => setAppSearch(e.target.value)}
            placeholder="Filter apps by name, slug, or category..."
            aria-label="Filter apps"
            className="w-full pl-9 pr-8 py-2 rounded-xl border border-neutral-200 bg-white text-xs focus:border-[#7c3aed] outline-none"
          />
          {appSearch && (
            <button
              type="button"
              onClick={() => setAppSearch('')}
              aria-label="Clear app filter"
              className="p-1 rounded-lg text-neutral-400 hover:text-neutral-800 absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      <div className="rounded-2xl border border-neutral-200 bg-white divide-y divide-neutral-100">
        {loading ? (
          <div className="p-8 text-center text-xs text-neutral-500">Loading apps...</div>
        ) : visibleApps.length === 0 ? (
          <div className="p-8 text-center text-xs text-neutral-500">
            {apps.length === 0 ? 'No apps created yet.' : 'No apps match your filter.'}
          </div>
        ) : (
          visibleApps.map((app, idx) => {
            const btnCount = deriveEditableLinks(app).length;
            const isFiltered = Boolean(needle);
            return (
              <div key={app.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  {app.iconUrl ? (
                    <img
                      src={app.iconUrl}
                      alt={app.name || app.slug}
                      width={40}
                      height={40}
                      decoding="async"
                      referrerPolicy="no-referrer"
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
                  <div className="min-w-0">
                    <div className="font-display text-sm font-bold text-neutral-950 flex items-center gap-2 flex-wrap">
                      <span className={app.visible === false ? 'text-neutral-400' : ''}>
                        {app.name || app.slug}
                      </span>
                      {app.category && (
                        <span className="font-normal text-xs text-neutral-500">· {app.category}</span>
                      )}
                      {offer?.appId === app.id && (
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-[#7c3aed]/10 text-[#7c3aed]">
                          {offer.enabled ? 'Offer Bar' : 'Offer Bar (paused)'}
                        </span>
                      )}
                      {app.iconOnly && (
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-neutral-100 text-neutral-700">
                          Icon-only
                        </span>
                      )}
                      {app.visible === false && (
                        <span className="text-xs font-normal text-neutral-400">· Hidden</span>
                      )}
                      <span className="text-[11px] font-normal text-neutral-400">
                        · {btnCount} {btnCount === 1 ? 'button' : 'buttons'}
                      </span>
                    </div>
                    <div className="text-xs text-neutral-500 truncate">
                      {app.shortDescription || (app.iconOnly ? 'Text hidden on card' : 'No description')}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0 self-end sm:self-center">
                  <button
                    type="button"
                    disabled={offerBusyId === app.id}
                    onClick={() => toggleOfferBarApp(app)}
                    aria-label={
                      offer?.appId === app.id && offer?.enabled
                        ? `Remove ${app.name || app.slug} from Offer Bar`
                        : `Feature ${app.name || app.slug} in Offer Bar`
                    }
                    title={
                      offer?.appId === app.id && offer?.enabled
                        ? 'Featured in Offer Bar (click to clear)'
                        : 'Select for Offer Bar'
                    }
                    className={`p-2 rounded-lg border cursor-pointer disabled:opacity-50 ${
                      offer?.appId === app.id && offer?.enabled
                        ? 'border-[#7c3aed]/40 bg-[#7c3aed]/10 text-[#7c3aed]'
                        : 'border-neutral-200 text-neutral-600 hover:text-[#7c3aed] hover:bg-neutral-50'
                    }`}
                  >
                    {offerBusyId === app.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Megaphone className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleAppVisibility(app)}
                    aria-label={app.visible === false ? `Show ${app.name || app.slug}` : `Hide ${app.name || app.slug}`}
                    title={app.visible === false ? 'Hidden from public page' : 'Visible on public page'}
                    className={`p-2 rounded-lg border cursor-pointer ${
                      app.visible === false
                        ? 'border-neutral-200 bg-neutral-100 text-neutral-400 hover:text-neutral-700'
                        : 'border-neutral-200 text-neutral-700 hover:bg-neutral-50'
                    }`}
                  >
                    {app.visible === false ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                  <a
                    href={`/apps/${encodeURIComponent(app.slug)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Open live app page"
                    aria-label={`Open ${app.name || app.slug} page`}
                    className="p-2 rounded-lg border border-neutral-200 text-neutral-600 hover:text-[#7c3aed] hover:bg-neutral-50"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <button
                    type="button"
                    disabled={isFiltered || idx === 0}
                    onClick={() => moveApp(idx, -1)}
                    aria-label="Move app up"
                    title={isFiltered ? 'Clear filter to reorder' : 'Move up'}
                    className="p-2 rounded-lg border border-neutral-200 hover:bg-neutral-50 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={isFiltered || idx === visibleApps.length - 1}
                    onClick={() => moveApp(idx, 1)}
                    aria-label="Move app down"
                    title={isFiltered ? 'Clear filter to reorder' : 'Move down'}
                    className="p-2 rounded-lg border border-neutral-200 hover:bg-neutral-50 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditing({
                        ...app,
                        heroTitle: app.heroTitle || '',
                        fullDescription: app.fullDescription || '',
                        videoUrl: app.videoUrl || '',
                        featureImageUrl: app.featureImageUrl || '',
                        screenshotsJson: Array.isArray(app.screenshotsJson) ? app.screenshotsJson : [],
                        changelogsJson: Array.isArray(app.changelogsJson) ? app.changelogsJson : [],
                        privacyEnabled: Boolean(app.privacyEnabled),
                        privacySlug: app.privacySlug || 'privacy',
                        privacyPolicy: app.privacyPolicy || '',
                        dataDeletionEnabled: Boolean(app.dataDeletionEnabled),
                        dataDeletionSlug: app.dataDeletionSlug || 'delete-account',
                        dataDeletionInfo: app.dataDeletionInfo || '',
                        supportEmail: app.supportEmail || '',
                        linkedPageSlug: app.linkedPageSlug || '',
                        iconOnly: Boolean(app.iconOnly),
                        downloadLinksJson: deriveEditableLinks(app),
                      });
                      setFeatureInOfferBar(Boolean(offer && offer.enabled && offer.appId === app.id));
                      setShowForm(true);
                    }}
                    aria-label={`Edit ${app.name || app.slug}`}
                    className="p-2 rounded-lg text-neutral-600 hover:bg-neutral-100 cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  {confirmDeleteId === app.id ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleDelete(app.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(app.id)}
                      aria-label={`Delete ${app.name || app.slug}`}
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
        open={mediaTarget !== null}
        onClose={() => setMediaTarget(null)}
        onSelect={(url) => {
          if (mediaTarget === 'screenshot') {
            addScreenshotUrl(url);
          } else if (mediaTarget === 'featureImage') {
            setEditing((prev) => ({ ...prev, featureImageUrl: url }));
          } else {
            setEditing((prev) => ({ ...prev, iconUrl: url }));
          }
        }}
      />
    </div>
  );
}
