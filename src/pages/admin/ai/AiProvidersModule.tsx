import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ClipboardPaste,
  Eye,
  EyeOff,
  KeyRound,
  Layers,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { AdminModuleSkeleton } from '../../../components/LoadingSkeleton.tsx';
import { useAuth } from '../../../lib/authContext.tsx';
import type {
  AiCredentialMasked,
  AiProviderItem,
  AiSettingsConfig,
} from '../../../types/ai.ts';

interface ProvidersResponse {
  providers: AiProviderItem[];
  credentials: AiCredentialMasked[];
  settings: AiSettingsConfig;
  envKeysConfigured: {
    gemini: boolean;
    groq?: boolean;
    cerebras?: boolean;
    sambanova?: boolean;
    mistral?: boolean;
    openrouter?: boolean;
    huggingface?: boolean;
    cohere?: boolean;
    masterEncryptionKey: boolean;
  };
}

type AddMode = 'single' | 'multiple' | 'bulk';

interface MultiKeyRow {
  id: string;
  label: string;
  apiKey: string;
  show: boolean;
}

interface ParsedBulkEntry {
  label?: string;
  apiKey: string;
  last4: string;
}

interface InlineTestResult {
  ok: boolean;
  message: string;
}

function makeRowId(): string {
  return `row_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function createEmptyRows(count = 2): MultiKeyRow[] {
  return Array.from({ length: count }, () => ({
    id: makeRowId(),
    label: '',
    apiKey: '',
    show: false,
  }));
}

function parseBulkKeys(raw: string): {
  valid: ParsedBulkEntry[];
  invalidCount: number;
  duplicateCount: number;
} {
  const lines = raw.split(/\r?\n/);
  const valid: ParsedBulkEntry[] = [];
  const seen = new Set<string>();
  let invalidCount = 0;
  let duplicateCount = 0;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    let label: string | undefined;
    let apiKey = line;

    // Support "Label: api_key", "Label = api_key", or "Label, api_key"
    const colonIdx = line.indexOf(':');
    const commaIdx = line.indexOf(',');
    const eqIdx = line.indexOf('=');

    const candidates = [
      { idx: colonIdx, sep: ':' },
      { idx: eqIdx, sep: '=' },
      { idx: commaIdx, sep: ',' },
    ].filter((c) => c.idx > 0);

    if (candidates.length > 0) {
      candidates.sort((a, b) => a.idx - b.idx);
      const first = candidates[0];
      const left = line.slice(0, first.idx).trim();
      const right = line.slice(first.idx + 1).trim();
      // Only treat left side as a label if right looks like a real key token (no spaces, >= 8 chars)
      if (left.length > 0 && right.length >= 8 && !/\s/.test(right)) {
        label = left.slice(0, 80);
        apiKey = right;
      }
    }

    apiKey = apiKey.replace(/^["']|["']$/g, '').trim();

    if (apiKey.length < 8 || apiKey.length > 300 || /\s/.test(apiKey)) {
      invalidCount += 1;
      continue;
    }

    if (seen.has(apiKey)) {
      duplicateCount += 1;
      continue;
    }
    seen.add(apiKey);

    valid.push({
      label,
      apiKey,
      last4: apiKey.slice(-4),
    });
  }

  return { valid, invalidCount, duplicateCount };
}

export function AiProvidersModule() {
  const { authFetch } = useAuth();
  const vaultFormRef = useRef<HTMLDivElement | null>(null);

  const [data, setData] = useState<ProvidersResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [testingSlug, setTestingSlug] = useState<string | null>(null);

  // Add Key Form (Single / Multiple Rows / Bulk Paste)
  const [addMode, setAddMode] = useState<AddMode>('multiple');
  const [selectedProviderId, setSelectedProviderId] = useState<number>(1);
  const [dailyTokenLimit, setDailyTokenLimit] = useState(250000);
  const [priority, setPriority] = useState(1);
  const [savingKey, setSavingKey] = useState(false);

  // Single mode state
  const [keyLabel, setKeyLabel] = useState('');
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showSingleKey, setShowSingleKey] = useState(false);

  // Multi-row mode state
  const [multiRows, setMultiRows] = useState<MultiKeyRow[]>(() => createEmptyRows(2));

  // Bulk paste mode state
  const [bulkText, setBulkText] = useState('');

  // Stored keys filtering & actions
  const [filterProviderId, setFilterProviderId] = useState<number | 'all'>('all');
  const [testingCredId, setTestingCredId] = useState<number | null>(null);
  const [credTestResults, setCredTestResults] = useState<Record<number, InlineTestResult>>({});
  const [busyCredId, setBusyCredId] = useState<number | null>(null);

  // Inline edit / rotate key state
  const [editingCredId, setEditingCredId] = useState<number | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [editNewKey, setEditNewKey] = useState('');
  const [editShowKey, setEditShowKey] = useState(false);
  const [editPriority, setEditPriority] = useState(1);
  const [editDailyLimit, setEditDailyLimit] = useState(250000);
  const [savingEdit, setSavingEdit] = useState(false);

  // Add Custom Provider Form
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customSlug, setCustomSlug] = useState('');
  const [customName, setCustomName] = useState('');
  const [customBaseUrl, setCustomBaseUrl] = useState('https://');
  const [customLightModel, setCustomLightModel] = useState('');
  const [customStdModel, setCustomStdModel] = useState('');
  const [customAdvModel, setCustomAdvModel] = useState('');
  const [savingCustom, setSavingCustom] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/admin/ai/providers');
      if (!res.ok) throw new Error('Failed to load AI providers');
      const payload = (await res.json()) as ProvidersResponse;
      setData(payload);
      if (payload.providers.length > 0) {
        setSelectedProviderId((prev) =>
          payload.providers.some((p) => p.id === prev) ? prev : payload.providers[0].id,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Load error');
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void load();
  }, [load]);

  // Auto-suggest next free failover priority for selected provider
  useEffect(() => {
    if (!data) return;
    const providerCreds = data.credentials.filter((c) => c.providerId === selectedProviderId);
    const maxPriority = providerCreds.reduce((max, c) => Math.max(max, c.priority), 0);
    setPriority(Math.min(100, maxPriority + 1));
  }, [data, selectedProviderId]);

  const bulkParsed = useMemo(() => parseBulkKeys(bulkText), [bulkText]);
  const validMultiRows = useMemo(
    () => multiRows.filter((r) => r.apiKey.trim().length >= 8),
    [multiRows],
  );

  // Compute key counts & per-provider failover order
  const providerKeyStats = useMemo(() => {
    const map = new Map<number, { total: number; active: number }>();
    if (!data) return map;
    for (const p of data.providers) {
      map.set(p.id, { total: 0, active: 0 });
    }
    for (const c of data.credentials) {
      const entry = map.get(c.providerId) || { total: 0, active: 0 };
      entry.total += 1;
      if (c.enabled) entry.active += 1;
      map.set(c.providerId, entry);
    }
    return map;
  }, [data]);

  const enabledOrderByCredId = useMemo(() => {
    const rankMap = new Map<number, number>();
    if (!data) return rankMap;
    const byProvider = new Map<number, AiCredentialMasked[]>();
    for (const c of data.credentials) {
      if (!c.enabled) continue;
      const arr = byProvider.get(c.providerId) || [];
      arr.push(c);
      byProvider.set(c.providerId, arr);
    }
    for (const list of byProvider.values()) {
      list.sort((a, b) => a.priority - b.priority || a.id - b.id);
      list.forEach((c, idx) => rankMap.set(c.id, idx + 1));
    }
    return rankMap;
  }, [data]);

  const filteredCredentials = useMemo(() => {
    if (!data) return [];
    const base =
      filterProviderId === 'all'
        ? data.credentials
        : data.credentials.filter((c) => c.providerId === filterProviderId);
    return [...base].sort((a, b) => {
      if (filterProviderId === 'all' && a.providerId !== b.providerId) {
        return a.providerId - b.providerId;
      }
      return a.priority - b.priority || a.id - b.id;
    });
  }, [data, filterProviderId]);

  const jumpToAddKeys = (providerId: number, mode: AddMode = 'multiple') => {
    setSelectedProviderId(providerId);
    setAddMode(mode);
    setBanner(null);
    setError(null);
    requestAnimationFrame(() => {
      vaultFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const handleAddSingleKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingKey(true);
    setBanner(null);
    setError(null);
    try {
      const cleanKey = apiKeyInput.trim();
      if (cleanKey.length < 8) {
        throw new Error('API key must be at least 8 characters.');
      }
      const res = await authFetch('/api/admin/ai/credentials', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          providerId: selectedProviderId,
          label: keyLabel.trim(),
          apiKey: cleanKey,
          priority,
          dailyTokenLimit,
          enabled: true,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Failed to save key');
      setKeyLabel('');
      setApiKeyInput('');
      setShowSingleKey(false);
      setBanner(`Encrypted and saved key "${d.credential.label}" (${d.credential.maskedKey}).`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to store API key');
    } finally {
      setSavingKey(false);
    }
  };

  const handleAddMultiRows = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    setError(null);

    const prepared = multiRows
      .map((r) => ({
        label: r.label.trim() || undefined,
        apiKey: r.apiKey.trim(),
      }))
      .filter((r) => r.apiKey.length > 0);

    if (prepared.length === 0) {
      setError('Enter at least one API key before saving.');
      return;
    }

    const tooShort = prepared.filter((r) => r.apiKey.length < 8).length;
    const validEntries = prepared.filter((r) => r.apiKey.length >= 8).slice(0, 25);

    if (validEntries.length === 0) {
      setError('Each API key must be at least 8 characters.');
      return;
    }

    setSavingKey(true);
    try {
      const res = await authFetch('/api/admin/ai/credentials/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          providerId: selectedProviderId,
          entries: validEntries,
          startingPriority: priority,
          dailyTokenLimit,
          enabled: true,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Failed to store keys');
      // Immediately clear plaintext secret inputs from state
      setMultiRows(createEmptyRows(2));
      const skippedTotal = (d.skippedCount || 0) + tooShort;
      setBanner(
        `Encrypted and stored ${d.created.length} API key${d.created.length === 1 ? '' : 's'}${
          skippedTotal > 0 ? ` (${skippedTotal} invalid skipped)` : ''
        }.`,
      );
      setFilterProviderId(selectedProviderId);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to store multiple API keys');
    } finally {
      setSavingKey(false);
    }
  };

  const handleAddBulkPaste = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    setError(null);

    if (bulkParsed.valid.length === 0) {
      setError('Paste at least one valid API key (minimum 8 characters, no spaces).');
      return;
    }

    const toSend = bulkParsed.valid.slice(0, 25).map((item) => ({
      label: item.label,
      apiKey: item.apiKey,
    }));

    setSavingKey(true);
    try {
      const res = await authFetch('/api/admin/ai/credentials/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          providerId: selectedProviderId,
          entries: toSend,
          startingPriority: priority,
          dailyTokenLimit,
          enabled: true,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Failed to store pasted keys');
      const truncated = Math.max(0, bulkParsed.valid.length - 25);
      // Immediately wipe raw pasted secrets from state
      setBulkText('');
      const notes: string[] = [];
      if (bulkParsed.invalidCount > 0) notes.push(`${bulkParsed.invalidCount} invalid skipped`);
      if (bulkParsed.duplicateCount > 0)
        notes.push(`${bulkParsed.duplicateCount} duplicates skipped`);
      if (truncated > 0) notes.push(`${truncated} exceeded 25-key batch limit`);
      setBanner(
        `Encrypted and stored ${d.created.length} API key${d.created.length === 1 ? '' : 's'}${
          notes.length > 0 ? ` (${notes.join(', ')})` : ''
        }.`,
      );
      setFilterProviderId(selectedProviderId);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to store pasted keys');
    } finally {
      setSavingKey(false);
    }
  };

  const updateMultiRow = (id: string, patch: Partial<MultiKeyRow>) => {
    setMultiRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const addMultiRow = () => {
    setMultiRows((prev) => (prev.length >= 25 ? prev : [...prev, ...createEmptyRows(1)]));
  };

  const removeMultiRow = (id: string) => {
    setMultiRows((prev) => (prev.length <= 1 ? createEmptyRows(1) : prev.filter((r) => r.id !== id)));
  };

  const toggleCredential = async (cred: AiCredentialMasked) => {
    setBusyCredId(cred.id);
    setError(null);
    try {
      const res = await authFetch(`/api/admin/ai/credentials/${cred.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: !cred.enabled, resetCooldown: !cred.enabled }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || 'Failed to update key status');
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update key status');
    } finally {
      setBusyCredId(null);
    }
  };

  const resetCooldown = async (cred: AiCredentialMasked) => {
    setBusyCredId(cred.id);
    setBanner(null);
    setError(null);
    try {
      const res = await authFetch(`/api/admin/ai/credentials/${cred.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resetCooldown: true }),
      });
      if (!res.ok) throw new Error('Failed to reset cooldown');
      setBanner(`Cleared cooldown and error state for "${cred.label}".`);
      setCredTestResults((prev) => {
        const next = { ...prev };
        delete next[cred.id];
        return next;
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cooldown reset failed');
    } finally {
      setBusyCredId(null);
    }
  };

  const movePriority = async (cred: AiCredentialMasked, direction: 'up' | 'down') => {
    if (!data) return;
    const siblings = data.credentials
      .filter((c) => c.providerId === cred.providerId)
      .sort((a, b) => a.priority - b.priority || a.id - b.id);
    const idx = siblings.findIndex((c) => c.id === cred.id);
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (idx === -1 || swapIdx < 0 || swapIdx >= siblings.length) return;

    const neighbor = siblings[swapIdx];
    let newCredPriority = neighbor.priority;
    let newNeighborPriority = cred.priority;
    if (newCredPriority === newNeighborPriority) {
      newCredPriority = direction === 'up' ? Math.max(1, cred.priority - 1) : cred.priority + 1;
      newNeighborPriority = direction === 'up' ? cred.priority + 1 : Math.max(1, cred.priority - 1);
    }

    setBusyCredId(cred.id);
    setError(null);
    try {
      const [r1, r2] = await Promise.all([
        authFetch(`/api/admin/ai/credentials/${cred.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ priority: Math.min(100, Math.max(1, newCredPriority)) }),
        }),
        authFetch(`/api/admin/ai/credentials/${neighbor.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ priority: Math.min(100, Math.max(1, newNeighborPriority)) }),
        }),
      ]);
      if (!r1.ok || !r2.ok) throw new Error('Failed to reorder priority');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reorder failed');
    } finally {
      setBusyCredId(null);
    }
  };

  const testCredential = async (cred: AiCredentialMasked) => {
    setTestingCredId(cred.id);
    setCredTestResults((prev) => {
      const next = { ...prev };
      delete next[cred.id];
      return next;
    });
    try {
      const res = await authFetch(`/api/admin/ai/credentials/${cred.id}/test`, {
        method: 'POST',
      });
      const d = await res.json();
      if (!res.ok) {
        setCredTestResults((prev) => ({
          ...prev,
          [cred.id]: { ok: false, message: d.error || 'Key verification failed' },
        }));
      } else if (d.ok) {
        setCredTestResults((prev) => ({
          ...prev,
          [cred.id]: { ok: true, message: `Verified in ${d.latencyMs}ms (${d.model})` },
        }));
      } else {
        setCredTestResults((prev) => ({
          ...prev,
          [cred.id]: { ok: false, message: d.error || 'Verification failed' },
        }));
      }
      await load();
    } catch (err) {
      setCredTestResults((prev) => ({
        ...prev,
        [cred.id]: { ok: false, message: err instanceof Error ? err.message : 'Test failed' },
      }));
    } finally {
      setTestingCredId(null);
    }
  };

  const startEdit = (cred: AiCredentialMasked) => {
    setEditingCredId(cred.id);
    setEditLabel(cred.label);
    setEditNewKey('');
    setEditShowKey(false);
    setEditPriority(cred.priority);
    setEditDailyLimit(cred.dailyTokenLimit);
  };

  const cancelEdit = () => {
    setEditingCredId(null);
    setEditNewKey('');
    setEditShowKey(false);
  };

  const saveEdit = async (cred: AiCredentialMasked) => {
    if (!editLabel.trim()) {
      setError('Key label cannot be empty.');
      return;
    }
    const trimmedKey = editNewKey.trim();
    if (trimmedKey && trimmedKey.length < 8) {
      setError('Replacement API key must be at least 8 characters.');
      return;
    }

    setSavingEdit(true);
    setBanner(null);
    setError(null);
    try {
      const payload: Record<string, unknown> = {
        label: editLabel.trim(),
        priority: Math.min(100, Math.max(1, editPriority)),
        dailyTokenLimit: Math.max(0, editDailyLimit),
      };
      if (trimmedKey) {
        payload.apiKey = trimmedKey;
        payload.resetCooldown = true;
      }

      const res = await authFetch(`/api/admin/ai/credentials/${cred.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Failed to update key');
      cancelEdit();
      setBanner(
        trimmedKey
          ? `Rotated and updated key "${d.credential.label}" (${d.credential.maskedKey}).`
          : `Updated settings for key "${d.credential.label}".`,
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setSavingEdit(false);
    }
  };

  const deleteCred = async (id: number) => {
    setBusyCredId(id);
    setError(null);
    try {
      const res = await authFetch(`/api/admin/ai/credentials/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || 'Failed to delete key');
      }
      if (editingCredId === id) cancelEdit();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete key');
    } finally {
      setBusyCredId(null);
    }
  };

  const setDefaultProvider = async (prov: AiProviderItem) => {
    setBanner(null);
    setError(null);
    try {
      const res = await authFetch('/api/admin/ai/providers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: prov.id,
          slug: prov.slug,
          name: prov.name,
          providerType: prov.providerType,
          baseUrl: prov.baseUrl,
          enabled: true,
          isDefault: true,
          priority: prov.priority,
          defaultLightModel: prov.defaultLightModel,
          defaultStandardModel: prov.defaultStandardModel,
          defaultAdvancedModel: prov.defaultAdvancedModel,
          rateLimitRpm: prov.rateLimitRpm,
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || 'Failed to set default provider');
      }
      setBanner(`Default AI provider set to ${prov.name}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to set default provider');
    }
  };

  const testProvider = async (slug: string) => {
    setTestingSlug(slug);
    setBanner(null);
    setError(null);
    try {
      const res = await authFetch('/api/admin/ai/providers/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ providerSlug: slug }),
      });
      const d = await res.json();
      if (!res.ok || !d.ok) {
        throw new Error(d.error || 'Connection test failed');
      }
      setBanner(
        `Provider "${d.providerSlug}" (${d.model}) responded cleanly in ${d.latencyMs}ms.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Test failed');
    } finally {
      setTestingSlug(null);
    }
  };

  const handleAddCustomProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCustom(true);
    setError(null);
    try {
      const res = await authFetch('/api/admin/ai/providers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: customSlug.trim().toLowerCase(),
          name: customName.trim(),
          providerType: 'openai_compatible',
          baseUrl: customBaseUrl.trim(),
          enabled: true,
          isDefault: false,
          priority: 10,
          defaultLightModel: customLightModel.trim(),
          defaultStandardModel: customStdModel.trim() || customLightModel.trim(),
          defaultAdvancedModel:
            customAdvModel.trim() || customStdModel.trim() || customLightModel.trim(),
          rateLimitRpm: 30,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Failed to add provider');
      setShowCustomForm(false);
      setCustomSlug('');
      setCustomName('');
      setCustomBaseUrl('https://');
      setCustomLightModel('');
      setCustomStdModel('');
      setCustomAdvModel('');
      setBanner(`Added custom OpenAI-compatible provider "${d.provider.name}".`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Custom provider save failed');
    } finally {
      setSavingCustom(false);
    }
  };

  if (loading || !data) {
    return <AdminModuleSkeleton variant="cards" />;
  }

  const selectedProviderStats = providerKeyStats.get(selectedProviderId) || {
    total: 0,
    active: 0,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-neutral-950">
            Free &amp; Open-Source AI Providers ({data.providers.length})
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Only free-tier and open-source providers are configured (paid-only providers like OpenAI &amp; Anthropic removed). Add AES-256-GCM encrypted keys for automatic failover.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCustomForm((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-800 hover:bg-neutral-50 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Custom Compatible Provider</span>
        </button>
      </div>

      {/* Encryption & Env Notice */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 text-neutral-700">
          <Shield className="w-4 h-4 text-[#7c3aed] shrink-0" />
          <span>
            Vault status:{' '}
            <strong>
              {data.envKeysConfigured.masterEncryptionKey
                ? 'Dedicated AI_MASTER_ENCRYPTION_KEY active'
                : 'Using fallback runtime/session key — set AI_MASTER_ENCRYPTION_KEY in .env'}
            </strong>
          </span>
        </div>
        <div className="text-[11px] text-neutral-500 font-mono">
          Env fallbacks: GEMINI={data.envKeysConfigured.gemini ? 'set' : 'unset'} ·
          GROQ={data.envKeysConfigured.groq ? 'set' : 'unset'} ·
          CEREBRAS={data.envKeysConfigured.cerebras ? 'set' : 'unset'} ·
          OPENROUTER={data.envKeysConfigured.openrouter ? 'set' : 'unset'}
        </div>
      </div>

      {banner && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{banner}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            aria-label="Dismiss notice"
            className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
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
            aria-label="Dismiss error"
            className="text-red-600 hover:text-red-900 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {showCustomForm && (
        <form
          onSubmit={handleAddCustomProvider}
          className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-4"
        >
          <h3 className="font-display text-sm font-bold text-neutral-950">
            Register Future / Custom OpenAI-Compatible Provider
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <input
              required
              value={customSlug}
              onChange={(e) => setCustomSlug(e.target.value)}
              placeholder="Slug (e.g. together-ai)"
              className="px-3 py-2 rounded-xl border border-neutral-200"
            />
            <input
              required
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="Display Name (e.g. Together AI)"
              className="px-3 py-2 rounded-xl border border-neutral-200"
            />
            <input
              required
              value={customBaseUrl}
              onChange={(e) => setCustomBaseUrl(e.target.value)}
              placeholder="https://api.together.xyz/v1"
              className="px-3 py-2 rounded-xl border border-neutral-200"
            />
            <input
              required
              value={customLightModel}
              onChange={(e) => setCustomLightModel(e.target.value)}
              placeholder="Light model ID"
              className="px-3 py-2 rounded-xl border border-neutral-200"
            />
            <input
              value={customStdModel}
              onChange={(e) => setCustomStdModel(e.target.value)}
              placeholder="Standard model ID"
              className="px-3 py-2 rounded-xl border border-neutral-200"
            />
            <input
              value={customAdvModel}
              onChange={(e) => setCustomAdvModel(e.target.value)}
              placeholder="Advanced model ID"
              className="px-3 py-2 rounded-xl border border-neutral-200"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCustomForm(false)}
              className="px-3.5 py-2 rounded-xl border border-neutral-200 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingCustom}
              className="px-4 py-2 rounded-xl bg-neutral-950 text-white text-xs font-semibold cursor-pointer"
            >
              {savingCustom ? 'Saving...' : 'Save Provider'}
            </button>
          </div>
        </form>
      )}

      {/* Add Encrypted API Keys Vault Card */}
      <div
        ref={vaultFormRef}
        className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-4 scroll-mt-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#7c3aed]" />
            <div>
              <h3 className="font-display text-sm font-bold text-neutral-950">
                Add Encrypted API Keys
              </h3>
              <p className="text-[11px] text-neutral-500">
                Keys are encrypted with AES-256-GCM before saving and automatically fail over in priority order.
              </p>
            </div>
          </div>

          {/* 3-Mode Toggle */}
          <div className="inline-flex rounded-xl border border-neutral-200 bg-neutral-50 p-1 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setAddMode('single')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                addMode === 'single'
                  ? 'bg-white text-neutral-950 shadow-xs'
                  : 'text-neutral-600 hover:text-neutral-950'
              }`}
            >
              <KeyRound className="w-3 h-3" />
              <span>Single Key</span>
            </button>
            <button
              type="button"
              onClick={() => setAddMode('multiple')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                addMode === 'multiple'
                  ? 'bg-white text-neutral-950 shadow-xs'
                  : 'text-neutral-600 hover:text-neutral-950'
              }`}
            >
              <Layers className="w-3 h-3" />
              <span>Multiple Rows</span>
            </button>
            <button
              type="button"
              onClick={() => setAddMode('bulk')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                addMode === 'bulk'
                  ? 'bg-white text-neutral-950 shadow-xs'
                  : 'text-neutral-600 hover:text-neutral-950'
              }`}
            >
              <ClipboardPaste className="w-3 h-3" />
              <span>Bulk Paste</span>
            </button>
          </div>
        </div>

        {/* Shared Provider / Priority / Token Limit Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-1 border-t border-neutral-100">
          <div>
            <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
              Target Provider{' '}
              <span className="font-normal text-neutral-400">
                ({selectedProviderStats.active}/{selectedProviderStats.total} active)
              </span>
            </label>
            <select
              value={selectedProviderId}
              onChange={(e) => setSelectedProviderId(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white"
            >
              {data.providers.map((p) => {
                const st = providerKeyStats.get(p.id) || { total: 0, active: 0 };
                return (
                  <option key={p.id} value={p.id}>
                    {p.name} ({st.total} key{st.total === 1 ? '' : 's'})
                  </option>
                );
              })}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
              Daily Token Limit (per key)
            </label>
            <input
              type="number"
              min={0}
              value={dailyTokenLimit}
              onChange={(e) => setDailyTokenLimit(Math.max(0, Number(e.target.value)))}
              className="w-full px-3 py-2 rounded-xl border border-neutral-200"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
              {addMode === 'single' ? 'Failover Priority (1 = first)' : 'Starting Priority'}
            </label>
            <input
              type="number"
              min={1}
              max={100}
              value={priority}
              onChange={(e) =>
                setPriority(Math.min(100, Math.max(1, Number(e.target.value) || 1)))
              }
              className="w-full px-3 py-2 rounded-xl border border-neutral-200"
            />
          </div>
        </div>

        {/* Mode 1: Single Key */}
        {addMode === 'single' && (
          <form onSubmit={handleAddSingleKey} className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                  Key Label
                </label>
                <input
                  required
                  value={keyLabel}
                  onChange={(e) => setKeyLabel(e.target.value)}
                  placeholder="e.g. Primary Gemini Key"
                  className="w-full px-3 py-2 rounded-xl border border-neutral-200"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                  Secret API Key
                </label>
                <div className="relative">
                  <input
                    required
                    type={showSingleKey ? 'text' : 'password'}
                    autoComplete="off"
                    value={apiKeyInput}
                    onChange={(e) => setApiKeyInput(e.target.value)}
                    placeholder="Paste API key..."
                    className="w-full px-3 py-2 pr-9 rounded-xl border border-neutral-200 font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSingleKey((v) => !v)}
                    aria-label={showSingleKey ? 'Hide key' : 'Show key'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 cursor-pointer"
                  >
                    {showSingleKey ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingKey}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-neutral-950 text-white font-semibold hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
              >
                {savingKey && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{savingKey ? 'Encrypting...' : 'Store Key'}</span>
              </button>
            </div>
          </form>
        )}

        {/* Mode 2: Multiple Rows */}
        {addMode === 'multiple' && (
          <form onSubmit={handleAddMultiRows} className="space-y-3 text-xs">
            <div className="space-y-2">
              {multiRows.map((row, idx) => (
                <div
                  key={row.id}
                  className="grid grid-cols-1 sm:grid-cols-[36px_1fr_1.4fr_auto] gap-2 items-center"
                >
                  <div className="text-[11px] font-mono text-neutral-400 text-center">
                    #{priority + idx}
                  </div>
                  <input
                    value={row.label}
                    onChange={(e) => updateMultiRow(row.id, { label: e.target.value })}
                    placeholder={`Label (optional, e.g. Backup Key ${idx + 1})`}
                    className="w-full px-3 py-2 rounded-xl border border-neutral-200"
                  />
                  <div className="relative">
                    <input
                      type={row.show ? 'text' : 'password'}
                      autoComplete="off"
                      value={row.apiKey}
                      onChange={(e) => updateMultiRow(row.id, { apiKey: e.target.value })}
                      placeholder="Paste API key..."
                      className="w-full px-3 py-2 pr-9 rounded-xl border border-neutral-200 font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => updateMultiRow(row.id, { show: !row.show })}
                      aria-label={row.show ? 'Hide key' : 'Show key'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 cursor-pointer"
                    >
                      {row.show ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeMultiRow(row.id)}
                    aria-label="Remove key row"
                    className="p-2 rounded-xl border border-neutral-200 text-neutral-400 hover:text-red-600 hover:border-red-200 hover:bg-red-50 cursor-pointer justify-self-end"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={multiRows.length >= 25}
                  onClick={addMultiRow}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-neutral-200 text-[11px] font-semibold text-neutral-700 hover:bg-neutral-50 disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Another Key Row</span>
                </button>
                <span className="text-[11px] text-neutral-500">
                  {validMultiRows.length} valid key{validMultiRows.length === 1 ? '' : 's'} ready
                  (max 25 per batch)
                </span>
              </div>

              <button
                type="submit"
                disabled={savingKey || validMultiRows.length === 0}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-neutral-950 text-white font-semibold hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
              >
                {savingKey && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {savingKey
                    ? 'Encrypting...'
                    : `Encrypt & Store ${validMultiRows.length || ''} Key${
                        validMultiRows.length === 1 ? '' : 's'
                      }`.trim()}
                </span>
              </button>
            </div>
          </form>
        )}

        {/* Mode 3: Bulk Paste */}
        {addMode === 'bulk' && (
          <form onSubmit={handleAddBulkPaste} className="space-y-3 text-xs">
            <div>
              <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                Paste one API key per line, or use <span className="font-mono">Label: api_key</span>{' '}
                / <span className="font-mono">Label, api_key</span>
              </label>
              <textarea
                rows={5}
                autoComplete="off"
                spellCheck={false}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={'Primary Key: your-first-api-key\nBackup Key, your-second-api-key\nyour-third-api-key'}
                className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 font-mono text-[11px] leading-relaxed"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-[11px] text-neutral-600 space-y-1">
                <div>
                  Detected:{' '}
                  <strong className="text-neutral-950">
                    {bulkParsed.valid.length} valid key{bulkParsed.valid.length === 1 ? '' : 's'}
                  </strong>
                  {bulkParsed.invalidCount > 0 && (
                    <span className="text-amber-700">
                      {' '}
                      · {bulkParsed.invalidCount} invalid skipped
                    </span>
                  )}
                  {bulkParsed.duplicateCount > 0 && (
                    <span className="text-neutral-500">
                      {' '}
                      · {bulkParsed.duplicateCount} duplicate{bulkParsed.duplicateCount === 1 ? '' : 's'} ignored
                    </span>
                  )}
                  {bulkParsed.valid.length > 25 && (
                    <span className="text-amber-700"> · first 25 saved per batch</span>
                  )}
                </div>
                {bulkParsed.valid.length > 0 && (
                  <div className="font-mono text-[10px] text-neutral-400">
                    Masked preview:{' '}
                    {bulkParsed.valid
                      .slice(0, 6)
                      .map((entry) => (entry.label ? `${entry.label} (•••${entry.last4})` : `•••${entry.last4}`))
                      .join(' · ')}
                    {bulkParsed.valid.length > 6 ? ` · +${bulkParsed.valid.length - 6} more` : ''}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                {bulkText && (
                  <button
                    type="button"
                    onClick={() => setBulkText('')}
                    className="px-3 py-2 rounded-xl border border-neutral-200 text-[11px] font-semibold text-neutral-600 hover:bg-neutral-50 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
                <button
                  type="submit"
                  disabled={savingKey || bulkParsed.valid.length === 0}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-neutral-950 text-white font-semibold hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
                >
                  {savingKey && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {savingKey
                      ? 'Encrypting...'
                      : `Encrypt & Store ${Math.min(25, bulkParsed.valid.length) || ''} Key${
                          bulkParsed.valid.length === 1 ? '' : 's'
                        }`.trim()}
                  </span>
                </button>
              </div>
            </div>
          </form>
        )}
      </div>

      {/* Configured Keys Table with Filter Tabs, Reorder, Edit/Rotate, Test */}
      <div className="rounded-2xl border border-neutral-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-neutral-100 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-neutral-950">
              Stored Encrypted Keys ({data.credentials.length})
            </h3>
            <span className="text-[11px] text-neutral-500">
              Failover tries enabled keys from lowest priority number (#1 first)
            </span>
          </div>

          {/* Provider Filter Tabs */}
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setFilterProviderId('all')}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                filterProviderId === 'all'
                  ? 'bg-neutral-950 text-white'
                  : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
              }`}
            >
              All ({data.credentials.length})
            </button>
            {data.providers.map((prov) => {
              const st = providerKeyStats.get(prov.id) || { total: 0, active: 0 };
              return (
                <button
                  key={prov.id}
                  type="button"
                  onClick={() => setFilterProviderId(prov.id)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                    filterProviderId === prov.id
                      ? 'bg-neutral-950 text-white'
                      : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
                  }`}
                >
                  {prov.name} ({st.active}/{st.total})
                </button>
              );
            })}
          </div>
        </div>

        {filteredCredentials.length === 0 ? (
          <div className="p-6 text-xs text-neutral-500 flex flex-wrap items-center justify-between gap-3">
            <span>
              {filterProviderId === 'all'
                ? 'No custom credentials stored yet. Add one or more keys above to enable multi-key rotation and failover.'
                : 'No keys stored for this provider yet.'}
            </span>
            {filterProviderId !== 'all' && (
              <button
                type="button"
                onClick={() => jumpToAddKeys(filterProviderId, 'multiple')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-neutral-950 text-white text-[11px] font-semibold cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Add Keys</span>
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-neutral-100">
            {filteredCredentials.map((c) => {
              const siblings = data.credentials
                .filter((x) => x.providerId === c.providerId)
                .sort((a, b) => a.priority - b.priority || a.id - b.id);
              const sibIdx = siblings.findIndex((x) => x.id === c.id);
              const failoverRank = enabledOrderByCredId.get(c.id);
              const inCooldown = Boolean(c.cooldownUntil && new Date(c.cooldownUntil) > new Date());
              const hasHealthIssue = inCooldown || c.errorCount > 0 || Boolean(c.lastError);
              const testResult = credTestResults[c.id];
              const isEditing = editingCredId === c.id;

              return (
                <div key={c.id} className="px-5 py-3.5 text-xs space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-bold ${
                            c.enabled && failoverRank === 1
                              ? 'bg-violet-50 text-[#7c3aed] border border-violet-200'
                              : c.enabled
                                ? 'bg-neutral-100 text-neutral-700 border border-neutral-200'
                                : 'bg-neutral-50 text-neutral-400 border border-neutral-200'
                          }`}
                        >
                          #{c.priority}{' '}
                          {c.enabled
                            ? failoverRank === 1
                              ? 'Primary'
                              : `Fallback ${failoverRank ? failoverRank - 1 : ''}`.trim()
                            : 'Paused'}
                        </span>
                        <span className="font-semibold text-neutral-950">{c.label}</span>
                        <span className="font-mono text-neutral-500 text-[11px]">
                          {c.providerName || c.providerSlug} · {c.maskedKey}
                        </span>
                      </div>
                      <div className="text-[11px] text-neutral-500">
                        Today: {c.tokensUsedToday.toLocaleString()} /{' '}
                        {c.dailyTokenLimit > 0 ? c.dailyTokenLimit.toLocaleString() : 'Unlimited'}{' '}
                        tokens
                        {c.lastUsedAt
                          ? ` · Last used ${new Date(c.lastUsedAt).toLocaleString()}`
                          : ' · Never used yet'}
                        {inCooldown && c.cooldownUntil
                          ? ` · Cooldown until ${new Date(c.cooldownUntil).toLocaleTimeString()}`
                          : ''}
                      </div>
                      {c.lastError && (
                        <div className="text-[11px] text-amber-700 break-words">
                          Last error: {c.lastError}
                        </div>
                      )}
                      {testResult && (
                        <div
                          className={`text-[11px] font-medium ${
                            testResult.ok ? 'text-emerald-700' : 'text-red-600'
                          }`}
                        >
                          {testResult.ok ? '✓ ' : '✗ '}
                          {testResult.message}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {/* Reorder Priority */}
                      <div className="inline-flex rounded-lg border border-neutral-200 overflow-hidden">
                        <button
                          type="button"
                          disabled={sibIdx <= 0 || busyCredId === c.id}
                          onClick={() => void movePriority(c, 'up')}
                          title="Move higher priority"
                          aria-label="Move key up"
                          className="p-1.5 text-neutral-600 hover:bg-neutral-50 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={
                            sibIdx === -1 || sibIdx >= siblings.length - 1 || busyCredId === c.id
                          }
                          onClick={() => void movePriority(c, 'down')}
                          title="Move lower priority"
                          aria-label="Move key down"
                          className="p-1.5 border-l border-neutral-200 text-neutral-600 hover:bg-neutral-50 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <button
                        type="button"
                        disabled={testingCredId === c.id}
                        onClick={() => void testCredential(c)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 text-[11px] font-semibold text-neutral-800 hover:bg-neutral-50 disabled:opacity-50 cursor-pointer"
                      >
                        {testingCredId === c.id ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Zap className="w-3 h-3" />
                        )}
                        <span>Test Key</span>
                      </button>

                      {hasHealthIssue && (
                        <button
                          type="button"
                          disabled={busyCredId === c.id}
                          onClick={() => void resetCooldown(c)}
                          title="Clear cooldown and error counter"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Reset</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => (isEditing ? cancelEdit() : startEdit(c))}
                        title="Edit or rotate key"
                        aria-label="Edit or rotate key"
                        className={`p-1.5 rounded-lg border cursor-pointer ${
                          isEditing
                            ? 'border-neutral-950 bg-neutral-950 text-white'
                            : 'border-neutral-200 text-neutral-600 hover:bg-neutral-50'
                        }`}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        disabled={busyCredId === c.id}
                        onClick={() => void toggleCredential(c)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                          c.enabled
                            ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                            : 'bg-neutral-100 border border-neutral-200 text-neutral-600'
                        }`}
                      >
                        {c.enabled ? 'Enabled' : 'Disabled'}
                      </button>

                      <button
                        type="button"
                        disabled={busyCredId === c.id}
                        onClick={() => void deleteCred(c.id)}
                        aria-label="Delete key"
                        className="p-1.5 rounded-lg text-neutral-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Inline Edit / Rotate Key Drawer */}
                  {isEditing && (
                    <div className="rounded-xl bg-neutral-50 border border-neutral-200 p-3.5 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <div>
                          <label className="block text-[10px] font-semibold text-neutral-600 mb-1">
                            Label
                          </label>
                          <input
                            value={editLabel}
                            onChange={(e) => setEditLabel(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-neutral-600 mb-1">
                            Rotate API Key (leave blank to keep current)
                          </label>
                          <div className="relative">
                            <input
                              type={editShowKey ? 'text' : 'password'}
                              autoComplete="off"
                              value={editNewKey}
                              onChange={(e) => setEditNewKey(e.target.value)}
                              placeholder="Enter replacement key..."
                              className="w-full px-2.5 py-1.5 pr-8 rounded-lg border border-neutral-200 bg-white font-mono text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => setEditShowKey((v) => !v)}
                              aria-label={editShowKey ? 'Hide key' : 'Show key'}
                              className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 cursor-pointer"
                            >
                              {editShowKey ? (
                                <EyeOff className="w-3 h-3" />
                              ) : (
                                <Eye className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-neutral-600 mb-1">
                            Priority (1 = first)
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={100}
                            value={editPriority}
                            onChange={(e) =>
                              setEditPriority(Math.min(100, Math.max(1, Number(e.target.value) || 1)))
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-neutral-600 mb-1">
                            Daily Token Limit
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={editDailyLimit}
                            onChange={(e) => setEditDailyLimit(Math.max(0, Number(e.target.value)))}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs"
                          />
                        </div>
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={cancelEdit}
                          className="px-3 py-1.5 rounded-lg border border-neutral-200 bg-white text-[11px] font-semibold text-neutral-700 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={savingEdit}
                          onClick={() => void saveEdit(c)}
                          className="px-3.5 py-1.5 rounded-lg bg-neutral-950 text-white text-[11px] font-semibold hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
                        >
                          {savingEdit ? 'Saving...' : 'Save Changes'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Providers & Honest Model Pricing */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {data.providers.map((prov) => {
          const st = providerKeyStats.get(prov.id) || { total: 0, active: 0 };
          return (
            <div key={prov.id} className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-sm font-bold text-neutral-950">
                      {prov.name}
                    </h3>
                    {prov.isDefault && (
                      <span className="px-2 py-0.5 rounded-md bg-violet-50 text-[#7c3aed] text-[10px] font-bold">
                        DEFAULT
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded-md bg-neutral-100 text-neutral-600 text-[10px] font-semibold">
                      {st.active}/{st.total} key{st.total === 1 ? '' : 's'} active
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-neutral-500 mt-0.5">
                    {prov.baseUrl || 'Google GenAI SDK'} · {prov.rateLimitRpm} RPM limit
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => jumpToAddKeys(prov.id, 'multiple')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-neutral-200 text-[11px] font-semibold text-neutral-800 hover:bg-neutral-50 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Keys</span>
                  </button>
                  {!prov.isDefault && (
                    <button
                      type="button"
                      onClick={() => void setDefaultProvider(prov)}
                      className="px-2.5 py-1.5 rounded-xl border border-neutral-200 text-[11px] font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                    >
                      Set Default
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={testingSlug === prov.slug}
                    onClick={() => void testProvider(prov.slug)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-neutral-950 text-white text-[11px] font-semibold hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
                  >
                    {testingSlug === prov.slug ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Zap className="w-3 h-3" />
                    )}
                    <span>Test</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {prov.modelsJson.map((m) => (
                  <div key={m.id} className="rounded-xl bg-neutral-50 p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-neutral-900">
                        {m.label}{' '}
                        <span className="font-mono text-[10px] text-neutral-500">({m.id})</span>
                      </span>
                      <span
                        className={`text-[10px] font-bold uppercase ${
                          m.freeTierAvailable ? 'text-emerald-700' : 'text-neutral-600'
                        }`}
                      >
                        {m.freeTierAvailable
                          ? m.inputPer1MTokensUsd === 0 && m.outputPer1MTokensUsd === 0
                            ? 'Free / Open Source'
                            : 'Free tier'
                          : 'Paid API'}
                      </span>
                    </div>
                    <div className="text-[11px] text-neutral-600 mt-1">
                      {m.inputPer1MTokensUsd !== null && m.inputPer1MTokensUsd > 0
                        ? `Est. $${m.inputPer1MTokensUsd}/1M in · $${m.outputPer1MTokensUsd}/1M out — `
                        : ''}
                      {m.pricingNote}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
