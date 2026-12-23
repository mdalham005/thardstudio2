import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  CopyPlus,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Loader2,
  Megaphone,
  Monitor,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { AdUnitRenderer, invalidatePublicAdsCache } from '../../components/AdSlotView.tsx';
import { ErrorBoundary } from '../../components/ErrorBoundary.tsx';
import { useAuth } from '../../lib/authContext.tsx';
import { AdAnalyticsTab } from './AdAnalyticsTab.tsx';
import {
  AD_CODE_TEMPLATES,
  AD_DEVICE_OPTIONS,
  AD_FORMAT_OPTIONS,
  AD_PLACEMENT_OPTIONS,
  type AdAlignOption,
  type AdDeviceTarget,
  type AdFormatType,
  type AdPlacementType,
  type AdRenderMode,
  type AdsTxtAuditResult,
  type AdUnitItem,
} from '../../types/ads.ts';

interface AdFormState {
  key: string;
  name: string;
  adType: AdFormatType;
  placement: AdPlacementType;
  code: string;
  renderMode: AdRenderMode;
  deviceTarget: AdDeviceTarget;
  enabled: boolean;
  label: string;
  showLabel: boolean;
  align: AdAlignOption;
  maxWidth: number;
  minHeight: number;
  notes: string;
}

type FilterMode = 'all' | 'active' | 'hidden' | 'inline' | 'auto';
type SortMode = 'default' | 'name' | 'most_used' | 'updated';
type PreviewViewport = 'desktop' | 'mobile';

const EMPTY_FORM: AdFormState = {
  key: '',
  name: '',
  adType: 'adsense',
  placement: 'post_inline',
  code: '',
  renderMode: 'iframe',
  deviceTarget: 'all',
  enabled: true,
  label: 'Advertisement',
  showLabel: true,
  align: 'center',
  maxWidth: 728,
  minHeight: 90,
  notes: '',
};

function slugifyAdKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export function AdsManagerModule() {
  const { authFetch } = useAuth();
  const [activeTab, setActiveTab] = useState<'units' | 'analytics'>('units');
  const [, startTabTransition] = useTransition();
  const [ads, setAds] = useState<AdUnitItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<AdFormState>(EMPTY_FORM);
  const [showFormPreview, setShowFormPreview] = useState(false);
  const [formPreviewViewport, setFormPreviewViewport] = useState<PreviewViewport>('desktop');
  const [previewId, setPreviewId] = useState<number | null>(null);
  const [rowPreviewViewport, setRowPreviewViewport] = useState<PreviewViewport>('desktop');
  const [expandedUsageId, setExpandedUsageId] = useState<number | null>(null);
  const [propagateKeyRename, setPropagateKeyRename] = useState(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [busyIds, setBusyIds] = useState<Record<number, boolean>>({});
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [formatFilter, setFormatFilter] = useState<'all' | AdFormatType>('all');
  const [sortMode, setSortMode] = useState<SortMode>('default');
  const [search, setSearch] = useState('');
  const [audit, setAudit] = useState<AdsTxtAuditResult | null>(null);
  const [auditLoading, setAuditLoading] = useState(false);
  const [copiedSampleLine, setCopiedSampleLine] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const loadAbortRef = useRef<AbortController | null>(null);
  const loadSeqRef = useRef(0);
  const auditAbortRef = useRef<AbortController | null>(null);
  const auditSeqRef = useRef(0);
  const copyTimerRef = useRef<number | null>(null);
  const sampleCopyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      loadAbortRef.current?.abort();
      auditAbortRef.current?.abort();
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      if (sampleCopyTimerRef.current !== null) window.clearTimeout(sampleCopyTimerRef.current);
    };
  }, []);

  const setUnitBusy = useCallback((id: number, busy: boolean) => {
    if (!mountedRef.current) return;
    setBusyIds((prev) => {
      if (busy) return { ...prev, [id]: true };
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }, []);

  const loadAudit = useCallback(async () => {
    auditAbortRef.current?.abort();
    const controller = new AbortController();
    auditAbortRef.current = controller;
    const seq = ++auditSeqRef.current;

    if (mountedRef.current) setAuditLoading(true);
    try {
      const res = await authFetch('/api/admin/ads/audit', { signal: controller.signal });
      if (!mountedRef.current || seq !== auditSeqRef.current) return;
      if (res.ok) {
        const data = (await res.json().catch(() => ({}))) as { audit?: AdsTxtAuditResult };
        if (mountedRef.current && seq === auditSeqRef.current && data.audit) {
          setAudit(data.audit);
        }
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      // Ignore audit background errors
    } finally {
      if (mountedRef.current && seq === auditSeqRef.current) {
        setAuditLoading(false);
      }
    }
  }, [authFetch]);

  const load = useCallback(async () => {
    loadAbortRef.current?.abort();
    const controller = new AbortController();
    loadAbortRef.current = controller;
    const seq = ++loadSeqRef.current;

    if (mountedRef.current) {
      setLoading(true);
      setError(null);
    }
    try {
      const res = await authFetch('/api/admin/ads', { signal: controller.signal });
      if (!mountedRef.current || seq !== loadSeqRef.current) return;
      if (!res.ok) throw new Error('Failed to load ad units');
      const data = (await res.json().catch(() => ({}))) as { ads?: AdUnitItem[] };
      if (!mountedRef.current || seq !== loadSeqRef.current) return;
      setAds(Array.isArray(data.ads) ? data.ads.filter((a): a is AdUnitItem => Boolean(a && typeof a.id === 'number')) : []);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (mountedRef.current && seq === loadSeqRef.current) {
        setError(err instanceof Error ? err.message : 'Failed to load ad units');
      }
    } finally {
      if (mountedRef.current && seq === loadSeqRef.current) {
        setLoading(false);
      }
    }
    if (mountedRef.current && seq === loadSeqRef.current) {
      void loadAudit();
    }
  }, [authFetch, loadAudit]);

  useEffect(() => {
    void load();
  }, [load]);

  const switchSubTab = useCallback((nextTab: 'units' | 'analytics') => {
    if (nextTab === 'analytics') {
      // Cancel pending confirm-delete and unmount heavy row preview frames cleanly
      setConfirmDeleteId(null);
      setPreviewId(null);
    }
    startTabTransition(() => {
      setActiveTab(nextTab);
    });
  }, []);

  useEffect(() => {
    if (confirmDeleteId === null) return;
    const t = window.setTimeout(() => setConfirmDeleteId(null), 5000);
    return () => window.clearTimeout(t);
  }, [confirmDeleteId]);

  const editingUnit = useMemo(
    () => (editingId !== null ? ads.find((u) => u.id === editingId) || null : null),
    [ads, editingId],
  );

  const codeHealthHints = useMemo(() => {
    const hints: string[] = [];
    const raw = form.code.trim();
    if (form.enabled && !raw) {
      hints.push('Enabled without ad code — this slot will stay hidden on your site until code is added.');
    }
    if (raw) {
      if (
        form.adType === 'adsense' &&
        (raw.includes('ca-pub-XXXXXXXXXXXXXXXX') || raw.includes('data-ad-slot="XXXXXXXXXX"'))
      ) {
        hints.push('Replace placeholder AdSense publisher/slot IDs (ca-pub-XXXX / XXXXXXXXXX) with your real IDs.');
      }
      if (/https?:\/\/example\.com\b/i.test(raw)) {
        hints.push('Contains a placeholder example.com link — replace it with your live ad/sponsor URL.');
      }
      if (/\batOptions\s*=|\bdocument\.write\s*\(/i.test(raw)) {
        hints.push(
          'Detected an atOptions / document.write banner tag — it automatically renders inside an isolated sandboxed iframe to preserve exact dimensions (e.g. 320×50) and prevent page overwrites.',
        );
      }
    }
    return hints;
  }, [form.adType, form.code, form.enabled]);

  const filteredAds = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = ads.filter((u) => {
      if (filterMode === 'active' && !u.enabled) return false;
      if (filterMode === 'hidden' && u.enabled) return false;
      if (filterMode === 'inline' && u.placement !== 'post_inline') return false;
      if (filterMode === 'auto' && u.placement !== 'post_top' && u.placement !== 'post_bottom') {
        return false;
      }
      if (formatFilter !== 'all' && u.adType !== formatFilter) return false;
      if (!q) return true;
      return (
        (u.name || '').toLowerCase().includes(q) ||
        (u.key || '').toLowerCase().includes(q) ||
        (u.adType || '').toLowerCase().includes(q) ||
        (u.notes || '').toLowerCase().includes(q)
      );
    });

    if (sortMode === 'name') {
      return [...list].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    }
    if (sortMode === 'most_used') {
      return [...list].sort((a, b) => (b.usedInPosts || 0) - (a.usedInPosts || 0));
    }
    if (sortMode === 'updated') {
      return [...list].sort(
        (a, b) =>
          (new Date(b.updatedAt || 0).getTime() || 0) - (new Date(a.updatedAt || 0).getTime() || 0),
      );
    }
    return list;
  }, [ads, filterMode, formatFilter, sortMode, search]);

  const startCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowFormPreview(false);
    setFormPreviewViewport('desktop');
    setPropagateKeyRename(true);
    setShowForm(true);
    setBanner(null);
    setError(null);
  };

  const startEdit = (unit: AdUnitItem) => {
    setEditingId(unit.id);
    setForm({
      key: unit.key,
      name: unit.name,
      adType: unit.adType,
      placement: unit.placement,
      code: unit.code || '',
      renderMode: unit.renderMode || 'iframe',
      deviceTarget: unit.deviceTarget || 'all',
      enabled: unit.enabled,
      label: unit.label || 'Advertisement',
      showLabel: unit.showLabel !== false,
      align: unit.align || 'center',
      maxWidth: unit.maxWidth ?? 0,
      minHeight: unit.minHeight ?? 0,
      notes: unit.notes || '',
    });
    setShowFormPreview(false);
    setFormPreviewViewport('desktop');
    setPropagateKeyRename(true);
    setShowForm(true);
    setBanner(null);
    setError(null);
  };

  const cancelForm = () => {
    setShowForm(false);
    setShowFormPreview(false);
    setEditingId(null);
    setPropagateKeyRename(true);
    setForm(EMPTY_FORM);
  };

  const applyTemplate = (templateKey: string) => {
    const tpl = AD_CODE_TEMPLATES[templateKey];
    if (!tpl) return;
    setForm((prev) => ({
      ...prev,
      adType: tpl.adType,
      renderMode: tpl.renderMode,
      maxWidth: tpl.maxWidth,
      minHeight: tpl.minHeight,
      code: tpl.code,
    }));
    setShowFormPreview(tpl.renderMode === 'iframe');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setBanner(null);
    const cleanedKey = slugifyAdKey(form.key || form.name);
    if (cleanedKey.length < 2) {
      setError('Enter a valid slot key (at least 2 letters or numbers).');
      setSaving(false);
      return;
    }

    try {
      const endpoint = editingId ? `/api/admin/ads/${editingId}` : '/api/admin/ads';
      const method = editingId ? 'PUT' : 'POST';
      const res = await authFetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          key: cleanedKey,
          name: form.name.trim(),
          label: form.label.trim() || 'Advertisement',
          maxWidth: Math.max(0, Math.min(2000, Number(form.maxWidth) || 0)),
          minHeight: Math.max(0, Math.min(1200, Number(form.minHeight) || 0)),
          ...(editingId ? { propagateKeyRename } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to save ad unit');

      invalidatePublicAdsCache();
      if (!mountedRef.current) return;
      const syncedPosts = Number(data.updatedPostsCount || 0);
      const savedName = data.ad?.name || form.name.trim() || cleanedKey;
      const savedKey = data.ad?.key || cleanedKey;
      setBanner(
        editingId
          ? `Updated ad unit "${savedName}" (${savedKey})${
              syncedPosts > 0
                ? ` and updated ${syncedPosts} referencing post${syncedPosts === 1 ? '' : 's'}.`
                : '.'
            }`
          : `Created ad unit "${savedName}" (${savedKey}). Select it from any post Ad Slot block.`,
      );
      cancelForm();
      await load();
    } catch (err) {
      if (mountedRef.current) setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      if (mountedRef.current) setSaving(false);
    }
  };

  const handleDuplicate = async (unit: AdUnitItem) => {
    if (busyIds[unit.id]) return;
    setUnitBusy(unit.id, true);
    setError(null);
    setBanner(null);
    try {
      const res = await authFetch(`/api/admin/ads/${unit.id}/duplicate`, {
        method: 'POST',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to duplicate ad unit');
      invalidatePublicAdsCache();
      if (!mountedRef.current) return;
      const dupName = data.ad?.name || `${unit.name} (Copy)`;
      const dupKey = data.ad?.key || '';
      setBanner(`Duplicated "${unit.name}" as paused unit "${dupName}"${dupKey ? ` (${dupKey})` : ''}.`);
      await load();
    } catch (err) {
      if (mountedRef.current) setError(err instanceof Error ? err.message : 'Duplicate failed');
    } finally {
      setUnitBusy(unit.id, false);
    }
  };

  const toggleEnabled = async (unit: AdUnitItem) => {
    if (busyIds[unit.id]) return;
    setUnitBusy(unit.id, true);
    setError(null);
    try {
      const res = await authFetch(`/api/admin/ads/${unit.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: !unit.enabled }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to toggle ad unit');
      invalidatePublicAdsCache();
      if (!mountedRef.current) return;
      if (data.ad && typeof data.ad.id === 'number') {
        setAds((prev) => prev.map((a) => (a.id === unit.id ? data.ad : a)));
      } else {
        await load();
      }
    } catch (err) {
      if (mountedRef.current) setError(err instanceof Error ? err.message : 'Toggle failed');
    } finally {
      setUnitBusy(unit.id, false);
    }
  };

  const handleBulkToggle = async (enabled: boolean) => {
    if (bulkBusy) return;
    setBulkBusy(true);
    setError(null);
    setBanner(null);
    try {
      const res = await authFetch('/api/admin/ads/bulk-toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Bulk update failed');
      invalidatePublicAdsCache();
      if (!mountedRef.current) return;
      setBanner(
        enabled
          ? `Enabled all ${data.updated ?? 0} ad unit${data.updated === 1 ? '' : 's'}.`
          : `Paused all ${data.updated ?? 0} ad unit${data.updated === 1 ? '' : 's'} site-wide.`,
      );
      await load();
    } catch (err) {
      if (mountedRef.current) setError(err instanceof Error ? err.message : 'Bulk update failed');
    } finally {
      if (mountedRef.current) setBulkBusy(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (busyIds[id]) return;
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      return;
    }
    setUnitBusy(id, true);
    setError(null);
    try {
      const res = await authFetch(`/api/admin/ads/${id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to delete ad unit');
      invalidatePublicAdsCache();
      if (!mountedRef.current) return;
      setConfirmDeleteId(null);
      if (previewId === id) setPreviewId(null);
      if (editingId === id) cancelForm();
      setBanner('Deleted ad unit. Posts referencing it now hide that slot automatically.');
      await load();
    } catch (err) {
      if (mountedRef.current) setError(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setUnitBusy(id, false);
    }
  };

  const copyKey = async (key: string) => {
    try {
      await navigator.clipboard.writeText(key);
      if (!mountedRef.current) return;
      setCopiedKey(key);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      // Ignore clipboard errors in restricted frames
    }
  };

  const copySampleLine = async (line: string) => {
    try {
      await navigator.clipboard.writeText(line);
      if (!mountedRef.current) return;
      setCopiedSampleLine(line);
      if (sampleCopyTimerRef.current !== null) window.clearTimeout(sampleCopyTimerRef.current);
      sampleCopyTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) setCopiedSampleLine((prev) => (prev === line ? null : prev));
      }, 2000);
    } catch {
      // Ignore clipboard errors
    }
  };

  const enabledCount = ads.filter((a) => a.enabled).length;
  const totalReferences = ads.reduce((sum, a) => sum + (a.usedInPosts || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-neutral-950 flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-[#7c3aed]" />
            <span>Ads Manager</span>
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Central place for all ad codes (HTML, AdSense, JavaScript tags, iframe embeds, banners, native ads). Post Ad Slot blocks contain no raw code — they pull directly from here.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {ads.length > 0 && (
            <>
              <button
                type="button"
                disabled={bulkBusy || enabledCount === 0}
                onClick={() => void handleBulkToggle(false)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-50 disabled:opacity-40 cursor-pointer"
              >
                <EyeOff className="w-3.5 h-3.5" />
                <span>Pause All</span>
              </button>
              <button
                type="button"
                disabled={bulkBusy || enabledCount === ads.length}
                onClick={() => void handleBulkToggle(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-200 bg-emerald-50 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-40 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Enable All</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={startCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Ad Unit</span>
          </button>
        </div>
      </div>

      {/* Sub-Tab Switcher */}
      <div
        role="tablist"
        aria-label="Ads Manager sections"
        className="flex items-center gap-2 border-b border-neutral-200 pb-3"
      >
        <button
          id="ads-tab-units"
          role="tab"
          aria-selected={activeTab === 'units'}
          aria-controls="ads-panel-units"
          type="button"
          onClick={() => switchSubTab('units')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'units'
              ? 'bg-neutral-950 text-white'
              : 'bg-white border border-neutral-200 text-neutral-700 hover:bg-neutral-50'
          }`}
        >
          <Megaphone className="w-3.5 h-3.5" />
          <span>Ad Units ({ads.length})</span>
        </button>
        <button
          id="ads-tab-analytics"
          role="tab"
          aria-selected={activeTab === 'analytics'}
          aria-controls="ads-panel-analytics"
          type="button"
          onClick={() => switchSubTab('analytics')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'analytics'
              ? 'bg-neutral-950 text-white'
              : 'bg-white border border-neutral-200 text-neutral-700 hover:bg-neutral-50'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          <span>Ad Analytics</span>
        </button>
      </div>

      <ErrorBoundary scope="panel" resetKey={activeTab}>
      {activeTab === 'analytics' ? (
        <div id="ads-panel-analytics" role="tabpanel" aria-labelledby="ads-tab-analytics">
          <AdAnalyticsTab />
        </div>
      ) : (
        <div id="ads-panel-units" role="tabpanel" aria-labelledby="ads-tab-units" className="space-y-6">
          {/* Summary Stats */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-neutral-200 bg-white p-4">
          <div className="text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">
            Total Units
          </div>
          <div className="font-display text-2xl font-bold text-neutral-950 mt-1 tabular-nums">
            {ads.length}
          </div>
        </div>
        <div className="rounded-2xl border border-neutral-200 bg-white p-4">
          <div className="text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">
            Active (Visible)
          </div>
          <div className="font-display text-2xl font-bold text-emerald-700 mt-1 tabular-nums">
            {enabledCount}
          </div>
        </div>
        <div className="rounded-2xl border border-neutral-200 bg-white p-4">
          <div className="text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">
            Paused (Hidden)
          </div>
          <div className="font-display text-2xl font-bold text-neutral-600 mt-1 tabular-nums">
            {ads.length - enabledCount}
          </div>
        </div>
        <div className="rounded-2xl border border-neutral-200 bg-white p-4">
          <div className="text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">
            Post Placements
          </div>
          <div className="font-display text-2xl font-bold text-[#7c3aed] mt-1 tabular-nums">
            {totalReferences}
          </div>
        </div>
      </div>

      {/* Ads Readiness & ads.txt Verification Strip */}
      {audit && (
        <div
          className={`rounded-2xl border p-4 space-y-3 ${
            audit.status === 'fail'
              ? 'border-red-200 bg-red-50/70'
              : audit.status === 'warn'
                ? 'border-amber-200 bg-amber-50/70'
                : 'border-emerald-200 bg-emerald-50/60'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              {audit.status === 'pass' ? (
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    audit.status === 'fail' ? 'text-red-700' : 'text-amber-700'
                  }`}
                />
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-xs font-bold text-neutral-950">
                    Ads Readiness &amp; ads.txt Verification
                  </h3>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                      audit.status === 'fail'
                        ? 'bg-red-100 text-red-800'
                        : audit.status === 'warn'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {audit.status === 'pass'
                      ? 'Verified'
                      : audit.status === 'warn'
                        ? 'Needs Attention'
                        : 'Action Required'}
                  </span>
                </div>
                <p className="text-[11px] text-neutral-600 mt-0.5">
                  /ads.txt: <span className="font-semibold">{audit.adsTxtValidEntries}</span> valid rules
                  {' · '}
                  /app-ads.txt: <span className="font-semibold">{audit.appAdsTxtValidEntries}</span> valid rules
                  {Array.isArray(audit.detectedPublisherIds) && audit.detectedPublisherIds.length > 0 && (
                    <>
                      {' · '}
                      Active publisher IDs:{' '}
                      <span className="font-mono font-semibold text-neutral-800">
                        {audit.detectedPublisherIds.join(', ')}
                      </span>
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <a
                href="/ads.txt"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white text-[11px] font-semibold text-neutral-700 hover:bg-neutral-50"
              >
                <ExternalLink className="w-3 h-3" />
                <span>View /ads.txt</span>
              </a>
              <button
                type="button"
                disabled={auditLoading}
                onClick={() => void loadAudit()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white text-[11px] font-semibold text-neutral-700 hover:bg-neutral-50 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${auditLoading ? 'animate-spin' : ''}`} />
                <span>Re-check</span>
              </button>
            </div>
          </div>

          {Array.isArray(audit.recommendations) && audit.recommendations.length > 0 && (
            <ul className="space-y-1 text-[11px] text-neutral-700 pl-6 list-disc">
              {audit.recommendations.map((rec, i) => (
                <li key={i}>{rec}</li>
              ))}
            </ul>
          )}

          {Array.isArray(audit.invalidLines) && audit.invalidLines.length > 0 && (
            <div className="rounded-xl border border-red-200 bg-white/90 p-2.5 space-y-1 text-[11px]">
              <div className="font-semibold text-red-800">Syntax warnings</div>
              {audit.invalidLines.slice(0, 4).map((inv, idx) => (
                <div key={idx} className="text-neutral-700 font-mono text-[11px] truncate">
                  {inv.file}:{inv.lineNumber} — {inv.reason}
                </div>
              ))}
            </div>
          )}

          {Array.isArray(audit.sampleLines) && audit.sampleLines.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-neutral-200 bg-white px-3 py-2 text-[11px]">
              <div className="min-w-0">
                <span className="text-neutral-500 mr-2">Copy into Growth &amp; SEO → ads.txt:</span>
                <code className="font-mono font-semibold text-neutral-900">
                  {audit.sampleLines[0]}
                </code>
              </div>
              <button
                type="button"
                onClick={() => void copySampleLine(audit.sampleLines[0])}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-neutral-950 text-white text-[11px] font-semibold hover:bg-neutral-800 cursor-pointer shrink-0"
              >
                {copiedSampleLine === audit.sampleLines[0] ? (
                  <>
                    <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy Line</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      )}

      {banner && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800 flex items-center justify-between gap-2">
          <span>{banner}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
            aria-label="Dismiss message"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 flex items-center justify-between gap-2">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-red-600 hover:text-red-900 cursor-pointer"
            aria-label="Dismiss error"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Create / Edit Ad Unit Form */}
      {showForm && (
        <form
          onSubmit={handleSave}
          className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-4 shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-neutral-950">
              {editingId ? 'Edit Ad Unit' : 'Create New Ad Unit'}
            </h3>
            <button
              type="button"
              onClick={cancelForm}
              className="p-1.5 rounded-lg text-neutral-500 hover:bg-neutral-100 cursor-pointer"
              aria-label="Close form"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-neutral-700 mb-1">Display Name</label>
              <input
                required
                value={form.name}
                onChange={(e) => {
                  const val = e.target.value;
                  setForm((prev) => ({
                    ...prev,
                    name: val,
                    key: !editingId && !prev.key ? slugifyAdKey(val) : prev.key,
                  }));
                }}
                placeholder="e.g. In-Article Responsive Banner"
                className="w-full px-3 py-2 rounded-xl border border-neutral-200"
              />
            </div>

            <div>
              <label className="block font-semibold text-neutral-700 mb-1">Slot Key (unique)</label>
              <input
                required
                value={form.key}
                onChange={(e) => setForm({ ...form, key: e.target.value })}
                placeholder="e.g. in-article-banner-1"
                className="w-full px-3 py-2 rounded-xl border border-neutral-200 font-mono"
              />
              {editingUnit &&
                slugifyAdKey(form.key) !== editingUnit.key &&
                (editingUnit.usedInPosts || 0) > 0 && (
                  <label className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-amber-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={propagateKeyRename}
                      onChange={(e) => setPropagateKeyRename(e.target.checked)}
                      className="rounded border-amber-300 accent-[#7c3aed]"
                    />
                    <span>
                      Auto-update key in {editingUnit.usedInPosts} post
                      {editingUnit.usedInPosts === 1 ? '' : 's'}
                    </span>
                  </label>
                )}
            </div>

            <div>
              <label className="block font-semibold text-neutral-700 mb-1">Ad Format</label>
              <select
                value={form.adType}
                onChange={(e) => {
                  const nextType = e.target.value as AdFormatType;
                  setForm((prev) => ({
                    ...prev,
                    adType: nextType,
                    renderMode: nextType === 'adsense' ? 'direct' : prev.renderMode,
                  }));
                }}
                className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white"
              >
                {AD_FORMAT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-neutral-700 mb-1">Placement</label>
              <select
                value={form.placement}
                onChange={(e) =>
                  setForm({ ...form, placement: e.target.value as AdPlacementType })
                }
                className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white"
              >
                {AD_PLACEMENT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-neutral-700 mb-1">Render Mode</label>
              <select
                value={form.renderMode}
                onChange={(e) =>
                  setForm({ ...form, renderMode: e.target.value as AdRenderMode })
                }
                className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white"
              >
                <option value="iframe">Sandboxed Iframe (Isolated — Recommended)</option>
                <option value="direct">Direct Page Embed (AdSense / Host Scripts)</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-neutral-700 mb-1">Device Visibility</label>
              <select
                value={form.deviceTarget}
                onChange={(e) =>
                  setForm({ ...form, deviceTarget: e.target.value as AdDeviceTarget })
                }
                className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white"
              >
                {AD_DEVICE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-neutral-700 mb-1">Default Alignment</label>
              <select
                value={form.align}
                onChange={(e) =>
                  setForm({ ...form, align: e.target.value as AdAlignOption })
                }
                className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white"
              >
                <option value="center">Center</option>
                <option value="left">Left</option>
                <option value="right">Right</option>
                <option value="full">Full Width</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-neutral-700 mb-1">Label Text</label>
              <input
                value={form.label}
                onChange={(e) => setForm({ ...form, label: e.target.value })}
                placeholder="Advertisement"
                className="w-full px-3 py-2 rounded-xl border border-neutral-200"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold text-neutral-700 mb-1">Max W (px)</label>
                <input
                  type="number"
                  min={0}
                  max={2000}
                  value={form.maxWidth}
                  onChange={(e) => setForm({ ...form, maxWidth: Number(e.target.value) || 0 })}
                  className="w-full px-3 py-2 rounded-xl border border-neutral-200"
                />
              </div>
              <div>
                <label className="block font-semibold text-neutral-700 mb-1">Min H (px)</label>
                <input
                  type="number"
                  min={0}
                  max={1200}
                  value={form.minHeight}
                  onChange={(e) => setForm({ ...form, minHeight: Number(e.target.value) || 0 })}
                  className="w-full px-3 py-2 rounded-xl border border-neutral-200"
                />
              </div>
            </div>
          </div>

          {/* Starter Templates Bar */}
          <div className="space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="font-semibold text-neutral-700">
                Ad Code (HTML, AdSense, JS &lt;script&gt;, iframe, banner, or custom)
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[11px] text-neutral-500">
                  <Sparkles className="w-3 h-3 text-[#7c3aed]" />
                  <span>Templates:</span>
                </span>
                {Object.entries(AD_CODE_TEMPLATES).map(([k, tpl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => applyTemplate(k)}
                    className="px-2 py-1 rounded-lg border border-neutral-200 bg-neutral-50 hover:bg-neutral-100 text-[11px] font-semibold text-neutral-700 cursor-pointer"
                  >
                    {tpl.label.split(' ')[0]}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setShowFormPreview((v) => !v)}
                  className="px-2.5 py-1 rounded-lg border border-violet-200 bg-violet-50 hover:bg-violet-100 text-[11px] font-semibold text-[#7c3aed] cursor-pointer"
                >
                  {showFormPreview ? 'Hide Preview' : 'Live Preview'}
                </button>
              </div>
            </div>

            <textarea
              rows={8}
              spellCheck={false}
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value })}
              placeholder={
                '<script async src="https://pagead2.googlesyndication.com/..."></script>\n<ins class="adsbygoogle" ...></ins>\n<!-- or any HTML / banner / iframe / native ad code -->'
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 bg-neutral-950 text-emerald-100 font-mono text-[11px] leading-relaxed resize-y"
            />

            {codeHealthHints.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 space-y-1">
                {codeHealthHints.map((hint, i) => (
                  <div key={i} className="flex items-start gap-2 text-[11px] text-amber-800">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{hint}</span>
                  </div>
                ))}
              </div>
            )}

            {showFormPreview && (
              <div className="rounded-xl border border-dashed border-violet-300 bg-neutral-50 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] font-semibold text-neutral-500">
                    Live Preview (always isolated in sandbox inside editor)
                  </div>
                  <div className="inline-flex items-center rounded-lg border border-neutral-200 bg-white p-0.5">
                    <button
                      type="button"
                      onClick={() => setFormPreviewViewport('desktop')}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-semibold cursor-pointer ${
                        formPreviewViewport === 'desktop'
                          ? 'bg-neutral-950 text-white'
                          : 'text-neutral-600 hover:bg-neutral-100'
                      }`}
                    >
                      <Monitor className="w-3 h-3" />
                      <span>Desktop</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormPreviewViewport('mobile')}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-semibold cursor-pointer ${
                        formPreviewViewport === 'mobile'
                          ? 'bg-neutral-950 text-white'
                          : 'text-neutral-600 hover:bg-neutral-100'
                      }`}
                    >
                      <Smartphone className="w-3 h-3" />
                      <span>Mobile</span>
                    </button>
                  </div>
                </div>
                {form.code.trim() ? (
                  <div
                    className={`mx-auto transition-all duration-200 ${
                      formPreviewViewport === 'mobile'
                        ? 'max-w-[375px] rounded-2xl border border-neutral-300 bg-white p-2 shadow-xs'
                        : 'w-full'
                    }`}
                  >
                    <AdUnitRenderer
                      unit={{
                        id: editingId || 0,
                        key: form.key || 'preview-slot',
                        name: form.name || 'Preview',
                        adType: form.adType,
                        placement: form.placement,
                        code: form.code,
                        renderMode: 'iframe',
                        deviceTarget: 'all',
                        enabled: true,
                        label: form.label || 'Advertisement',
                        showLabel: form.showLabel,
                        align: form.align,
                        maxWidth: form.maxWidth,
                        minHeight: form.minHeight,
                      }}
                      forceSandbox
                      ignoreDeviceTarget
                    />
                  </div>
                ) : (
                  <div className="text-center text-xs text-neutral-500 py-4">
                    Paste ad code or pick a template above to preview.
                  </div>
                )}
              </div>
            )}

            <div className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-800">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Only admins can manage ad codes. Use <strong>Sandboxed Iframe</strong> to isolate third-party scripts from your site DOM; choose <strong>Direct Page Embed</strong> only for trusted networks like Google AdSense that require host-page context.
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-neutral-700 mb-1">
                Internal Admin Note (optional)
              </label>
              <input
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="e.g. AdSense unit ID 1234567890"
                className="w-full px-3 py-2 rounded-xl border border-neutral-200"
              />
            </div>

            <div className="flex flex-wrap items-end gap-5 pb-2">
              <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-neutral-800">
                <input
                  type="checkbox"
                  checked={form.enabled}
                  onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
                  className="rounded border-neutral-300 accent-[#7c3aed]"
                />
                <span>Enabled (show publicly)</span>
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-neutral-800">
                <input
                  type="checkbox"
                  checked={form.showLabel}
                  onChange={(e) => setForm({ ...form, showLabel: e.target.checked })}
                  className="rounded border-neutral-300 accent-[#7c3aed]"
                />
                <span>Show &ldquo;{form.label || 'Advertisement'}&rdquo; label</span>
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-neutral-100">
            <button
              type="button"
              onClick={cancelForm}
              className="px-4 py-2 rounded-xl border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{editingId ? 'Save Changes' : 'Create Ad Unit'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Ad Units List */}
      <div className="rounded-2xl border border-neutral-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-neutral-100 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-neutral-950">
              Configured Ad Units ({filteredAds.length}
              {filteredAds.length !== ads.length ? ` of ${ads.length}` : ''})
            </h3>
            <span className="text-[11px] text-neutral-500">
              In Posts Manager, add an &ldquo;Ad Slot&rdquo; block and choose any unit key below
            </span>
          </div>

          {ads.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['all', 'All'],
                    ['active', 'Active'],
                    ['hidden', 'Hidden'],
                    ['inline', 'In-Post'],
                    ['auto', 'Auto Top/Bottom'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setFilterMode(id)}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                      filterMode === id
                        ? 'bg-neutral-950 text-white'
                        : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
                <select
                  aria-label="Filter by ad format"
                  value={formatFilter}
                  onChange={(e) => setFormatFilter(e.target.value as 'all' | AdFormatType)}
                  className="px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs text-neutral-700"
                >
                  <option value="all">All formats</option>
                  {AD_FORMAT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Sort ad units"
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as SortMode)}
                  className="px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs text-neutral-700"
                >
                  <option value="default">Sort: Default</option>
                  <option value="most_used">Sort: Most used</option>
                  <option value="name">Sort: Name A–Z</option>
                  <option value="updated">Sort: Recently updated</option>
                </select>
                <div className="relative flex-1 sm:flex-initial sm:w-52">
                  <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search name, key..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-neutral-200 text-xs"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-neutral-500">Loading ad units…</div>
        ) : ads.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <div className="w-11 h-11 rounded-2xl bg-violet-50 text-[#7c3aed] flex items-center justify-center mx-auto">
              <Code2 className="w-5 h-5" />
            </div>
            <div className="text-sm font-semibold text-neutral-900">No ad units yet</div>
            <p className="text-xs text-neutral-500 max-w-md mx-auto">
              Add your first AdSense, HTML, JavaScript, iframe, banner, or native ad code here (or pick a starter template). Once created, you can place it inside any blog post using the Ad Slot block without pasting code into posts.
            </p>
            <button
              type="button"
              onClick={startCreate}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create First Ad Unit</span>
            </button>
          </div>
        ) : filteredAds.length === 0 ? (
          <div className="p-8 text-center text-xs text-neutral-500">
            No ad units match your current filter or search.
          </div>
        ) : (
          <div className="divide-y divide-neutral-100">
            {filteredAds.map((unit) => {
              const formatLabel =
                AD_FORMAT_OPTIONS.find((f) => f.value === unit.adType)?.label || unit.adType;
              const placementLabel =
                AD_PLACEMENT_OPTIONS.find((p) => p.value === unit.placement)?.label ||
                unit.placement;
              const isPreviewing = previewId === unit.id;
              const usedCount = unit.usedInPosts || 0;

              return (
                <div key={unit.id} className="p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-sm font-bold text-neutral-950">
                          {unit.name}
                        </span>
                        <span
                          className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-md ${
                            unit.enabled
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-neutral-100 text-neutral-500 border border-neutral-200'
                          }`}
                        >
                          {unit.enabled ? 'Visible' : 'Hidden'}
                        </span>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-violet-50 text-[#7c3aed] border border-violet-200">
                          {formatLabel}
                        </span>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-neutral-100 text-neutral-600">
                          {unit.renderMode === 'iframe' ? 'Sandboxed Iframe' : 'Direct Script'}
                        </span>
                        {unit.deviceTarget === 'desktop' && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200">
                            <Monitor className="w-3 h-3" />
                            <span>Desktop</span>
                          </span>
                        )}
                        {unit.deviceTarget === 'mobile' && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-orange-50 text-orange-700 border border-orange-200">
                            <Smartphone className="w-3 h-3" />
                            <span>Mobile</span>
                          </span>
                        )}
                        {usedCount > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedUsageId((prev) => (prev === unit.id ? null : unit.id))
                            }
                            className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 cursor-pointer"
                            title="View posts using this ad slot"
                          >
                            <FileText className="w-3 h-3" />
                            <span>
                              Used in {usedCount} post{usedCount === 1 ? '' : 's'}
                            </span>
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-neutral-500">
                        <button
                          type="button"
                          onClick={() => void copyKey(unit.key)}
                          className="inline-flex items-center gap-1 font-mono bg-neutral-100 hover:bg-neutral-200 text-neutral-800 px-2 py-0.5 rounded-md cursor-pointer"
                          title="Copy slot key"
                        >
                          <span>{unit.key}</span>
                          {copiedKey === unit.key ? (
                            <Check className="w-3 h-3 text-emerald-600" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                        <span>· {placementLabel}</span>
                        <span>· {unit.code?.trim() ? `${unit.code.length} chars` : 'No code yet'}</span>
                        {unit.notes && <span>· {unit.notes}</span>}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={Boolean(busyIds[unit.id])}
                        onClick={() => void toggleEnabled(unit)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                          unit.enabled
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                            : 'bg-neutral-100 border-neutral-200 text-neutral-700 hover:bg-neutral-200'
                        }`}
                        title={unit.enabled ? 'Hide this ad unit everywhere' : 'Show this ad unit'}
                      >
                        {unit.enabled ? (
                          <>
                            <Eye className="w-3.5 h-3.5" />
                            <span>Visible</span>
                          </>
                        ) : (
                          <>
                            <EyeOff className="w-3.5 h-3.5" />
                            <span>Hidden</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => setPreviewId(isPreviewing ? null : unit.id)}
                        className="px-2.5 py-1.5 rounded-lg border border-neutral-200 text-[11px] font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                      >
                        {isPreviewing ? 'Hide Preview' : 'Preview'}
                      </button>

                      <button
                        type="button"
                        disabled={Boolean(busyIds[unit.id])}
                        onClick={() => void handleDuplicate(unit)}
                        aria-label="Duplicate ad unit"
                        title="Duplicate as paused copy"
                        className="p-1.5 rounded-lg border border-neutral-200 text-neutral-600 hover:bg-neutral-50 disabled:opacity-40 cursor-pointer"
                      >
                        <CopyPlus className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => startEdit(unit)}
                        aria-label="Edit ad unit"
                        title="Edit ad unit"
                        className="p-1.5 rounded-lg border border-neutral-200 text-neutral-600 hover:bg-neutral-50 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        disabled={Boolean(busyIds[unit.id])}
                        onClick={() => void handleDelete(unit.id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                          confirmDeleteId === unit.id
                            ? 'bg-red-600 text-white'
                            : 'border border-neutral-200 text-neutral-500 hover:text-red-600 hover:bg-red-50'
                        }`}
                        aria-label="Delete ad unit"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        {confirmDeleteId === unit.id && (
                          <span>{usedCount > 0 ? `Delete (${usedCount} posts)` : 'Confirm'}</span>
                        )}
                      </button>
                    </div>
                  </div>

                  {expandedUsageId === unit.id && (unit.usedPosts?.length || 0) > 0 && (
                    <div className="rounded-xl border border-amber-200/80 bg-amber-50/50 p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-amber-900">
                        <span>Posts &amp; pages referencing &ldquo;{unit.key}&rdquo;</span>
                        <button
                          type="button"
                          onClick={() => setExpandedUsageId(null)}
                          className="text-amber-700 hover:text-amber-950 cursor-pointer"
                          aria-label="Close usage list"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <ul className="divide-y divide-amber-200/60">
                        {unit.usedPosts?.map((ref) => {
                          const isPage = ref.kind === 'page';
                          const viewHref = isPage
                            ? `/${encodeURIComponent(ref.slug)}`
                            : `/blog/${encodeURIComponent(ref.slug)}`;
                          return (
                            <li
                              key={`${ref.kind || 'post'}-${ref.id}`}
                              className="py-1.5 flex items-center justify-between gap-3 text-xs"
                            >
                              <div className="min-w-0 flex items-center gap-2">
                                <span
                                  className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${
                                    isPage
                                      ? 'bg-violet-100 text-[#7c3aed]'
                                      : 'bg-blue-100 text-blue-800'
                                  }`}
                                >
                                  {isPage ? 'Page' : 'Post'}
                                </span>
                                <span
                                  className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${
                                    ref.status === 'published'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-neutral-200 text-neutral-700'
                                  }`}
                                >
                                  {ref.status}
                                </span>
                                <span className="truncate font-medium text-neutral-900">
                                  {ref.title}
                                </span>
                              </div>
                              {ref.status === 'published' && (
                                <a
                                  href={viewHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#7c3aed] hover:underline shrink-0"
                                >
                                  <span>View</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}

                  {isPreviewing && (
                    <div className="rounded-xl border border-dashed border-neutral-300 bg-neutral-50 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-neutral-500">
                          Sandboxed Preview
                          {unit.deviceTarget !== 'all'
                            ? ` · Live on ${unit.deviceTarget === 'desktop' ? 'Desktop' : 'Mobile'} only`
                            : ''}
                        </span>
                        <div className="inline-flex items-center rounded-lg border border-neutral-200 bg-white p-0.5">
                          <button
                            type="button"
                            onClick={() => setRowPreviewViewport('desktop')}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-semibold cursor-pointer ${
                              rowPreviewViewport === 'desktop'
                                ? 'bg-neutral-950 text-white'
                                : 'text-neutral-600 hover:bg-neutral-100'
                            }`}
                          >
                            <Monitor className="w-3 h-3" />
                            <span>Desktop</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setRowPreviewViewport('mobile')}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-semibold cursor-pointer ${
                              rowPreviewViewport === 'mobile'
                                ? 'bg-neutral-950 text-white'
                                : 'text-neutral-600 hover:bg-neutral-100'
                            }`}
                          >
                            <Smartphone className="w-3 h-3" />
                            <span>Mobile</span>
                          </button>
                        </div>
                      </div>
                      {unit.code?.trim() ? (
                        <div
                          className={`mx-auto transition-all duration-200 ${
                            rowPreviewViewport === 'mobile'
                              ? 'max-w-[375px] rounded-2xl border border-neutral-300 bg-white p-2 shadow-xs'
                              : 'w-full'
                          }`}
                        >
                          <AdUnitRenderer
                            unit={{
                              ...unit,
                              renderMode: 'iframe',
                              deviceTarget: 'all',
                              enabled: true,
                            }}
                            forceSandbox
                            ignoreDeviceTarget
                          />
                          {/<script[^>]+src=|\batOptions\s*=/i.test(unit.code || '') && (
                            <div className="mt-2 flex flex-wrap items-center justify-center gap-2 text-[11px] text-neutral-500">
                              <span>
                                External ad scripts run with a strict sandbox inside the admin editor.
                              </span>
                              {unit.enabled && (
                                <a
                                  href={`/api/public/ads/frame/${encodeURIComponent(unit.key)}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="font-semibold text-[#7c3aed] hover:underline inline-flex items-center gap-1"
                                >
                                  <span>Test live frame</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="text-center text-xs text-neutral-500">
                          No ad code entered for this unit yet.
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
          </div>
        </div>
      )}
      </ErrorBoundary>
    </div>
  );
}
