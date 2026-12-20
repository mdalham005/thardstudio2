import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Loader2, Plus, Trash2, X } from 'lucide-react';
import { useAuth } from '../lib/authContext.tsx';

const ADD_NEW_VALUE = '__thard_add_new_category__';
const CATEGORIES_EVENT = 'thard-categories-updated';

interface CategoriesPayload {
  categories: string[];
  savedCategories: string[];
}

export function emitCategoriesUpdated(payload?: CategoriesPayload) {
  window.dispatchEvent(new CustomEvent(CATEGORIES_EVENT, { detail: payload }));
}

export function CategorySelect({
  value,
  onChange,
  allowEmpty = false,
  emptyLabel = 'None (hide category)',
  required = false,
  canDelete = false,
  compact = false,
  id,
  ariaLabel = 'Category',
}: {
  value: string;
  onChange: (nextValue: string) => void;
  allowEmpty?: boolean;
  emptyLabel?: string;
  required?: boolean;
  canDelete?: boolean;
  compact?: boolean;
  id?: string;
  ariaLabel?: string;
}) {
  const { authFetch } = useAuth();
  const [categories, setCategories] = useState<string[]>([]);
  const [savedCategories, setSavedCategories] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadCategories = useCallback(async () => {
    try {
      const res = await authFetch('/api/admin/categories');
      if (!res.ok) return;
      const data = (await res.json()) as CategoriesPayload;
      if (Array.isArray(data?.categories)) setCategories(data.categories);
      if (Array.isArray(data?.savedCategories)) setSavedCategories(data.savedCategories);
    } catch {
      // Ignore silent fetch failures; user can still add/select current value
    }
  }, [authFetch]);

  useEffect(() => {
    loadCategories();
    const onUpdated = (evt: Event) => {
      const detail = (evt as CustomEvent<CategoriesPayload | undefined>).detail;
      if (detail?.categories && detail?.savedCategories) {
        setCategories(detail.categories);
        setSavedCategories(detail.savedCategories);
      } else {
        loadCategories();
      }
    };
    window.addEventListener(CATEGORIES_EVENT, onUpdated);
    return () => {
      window.removeEventListener(CATEGORIES_EVENT, onUpdated);
    };
  }, [loadCategories]);

  const options = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) {
      const clean = c.trim();
      if (clean && !map.has(clean.toLowerCase())) map.set(clean.toLowerCase(), clean);
    }
    const current = (value || '').trim();
    if (current && !map.has(current.toLowerCase())) {
      map.set(current.toLowerCase(), current);
    }
    return Array.from(map.values()).sort((a, b) =>
      a.localeCompare(b, undefined, { sensitivity: 'base' }),
    );
  }, [categories, value]);

  const isSelectedSaved = useMemo(() => {
    const needle = (value || '').trim().toLowerCase();
    if (!needle) return false;
    return savedCategories.some((c) => c.trim().toLowerCase() === needle);
  }, [savedCategories, value]);

  const handleSaveNew = async () => {
    const clean = draftName.trim().slice(0, 60);
    if (!clean) {
      setError('Enter a category name.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await authFetch('/api/admin/categories', {
        method: 'POST',
        body: JSON.stringify({ name: clean }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not save category');
      const nextPayload: CategoriesPayload = {
        categories: Array.isArray(json.categories) ? json.categories : options,
        savedCategories: Array.isArray(json.savedCategories) ? json.savedCategories : savedCategories,
      };
      setCategories(nextPayload.categories);
      setSavedCategories(nextPayload.savedCategories);
      emitCategoriesUpdated(nextPayload);
      onChange(typeof json.name === 'string' && json.name ? json.name : clean);
      setDraftName('');
      setAdding(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save category');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveSaved = async () => {
    const target = (value || '').trim();
    if (!target || !isSelectedSaved) return;
    setBusy(true);
    setError(null);
    try {
      const res = await authFetch(`/api/admin/categories?name=${encodeURIComponent(target)}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not remove category');
      const nextPayload: CategoriesPayload = {
        categories: Array.isArray(json.categories) ? json.categories : categories,
        savedCategories: Array.isArray(json.savedCategories) ? json.savedCategories : [],
      };
      setCategories(nextPayload.categories);
      setSavedCategories(nextPayload.savedCategories);
      emitCategoriesUpdated(nextPayload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove category');
    } finally {
      setBusy(false);
    }
  };

  const inputPad = compact ? 'px-3 py-2 text-xs' : 'px-3.5 py-2 text-sm';
  const btnSize = compact ? 'px-2 py-2 text-xs' : 'px-2.5 py-2 text-xs';

  if (adding) {
    return (
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={draftName}
            maxLength={60}
            autoFocus
            placeholder="New category name"
            aria-label="New category name"
            onChange={(e) => {
              setDraftName(e.target.value);
              if (error) setError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleSaveNew();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                setAdding(false);
                setDraftName('');
                setError(null);
              }
            }}
            className={`min-w-0 flex-1 rounded-xl border border-[#7c3aed]/50 bg-white focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/20 ${inputPad}`}
          />
          <button
            type="button"
            disabled={busy}
            onClick={handleSaveNew}
            title="Save category for global reuse"
            aria-label="Save category"
            className={`inline-flex items-center justify-center rounded-xl bg-neutral-950 text-white hover:bg-neutral-800 disabled:opacity-50 shrink-0 cursor-pointer ${btnSize}`}
          >
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setAdding(false);
              setDraftName('');
              setError(null);
            }}
            title="Cancel"
            aria-label="Cancel adding category"
            className={`inline-flex items-center justify-center rounded-xl border border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50 shrink-0 cursor-pointer ${btnSize}`}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
        {error && <p className="text-[11px] text-red-600">{error}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1.5">
        <select
          id={id}
          aria-label={ariaLabel}
          required={required}
          value={value || ''}
          onChange={(e) => {
            const next = e.target.value;
            if (next === ADD_NEW_VALUE) {
              setAdding(true);
              setDraftName('');
              setError(null);
              return;
            }
            onChange(next);
          }}
          className={`min-w-0 flex-1 rounded-xl border border-neutral-200 bg-white ${inputPad}`}
        >
          {allowEmpty && <option value="">{emptyLabel}</option>}
          {!allowEmpty && !value && (
            <option value="" disabled>
              Select a category…
            </option>
          )}
          {options.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
          <option value={ADD_NEW_VALUE}>+ Add new category…</option>
        </select>

        <button
          type="button"
          onClick={() => {
            setAdding(true);
            setDraftName('');
            setError(null);
          }}
          title="Add and save a new global category"
          aria-label="Add new category"
          className={`inline-flex items-center justify-center rounded-xl border border-neutral-200 bg-white text-neutral-700 hover:border-[#7c3aed]/50 hover:text-[#7c3aed] shrink-0 cursor-pointer transition-colors ${btnSize}`}
        >
          <Plus className="w-3.5 h-3.5" />
        </button>

        {canDelete && isSelectedSaved && (
          <button
            type="button"
            disabled={busy}
            onClick={handleRemoveSaved}
            title={`Remove "${value}" from saved categories`}
            aria-label={`Remove saved category ${value}`}
            className={`inline-flex items-center justify-center rounded-xl border border-neutral-200 bg-white text-neutral-400 hover:border-red-200 hover:text-red-600 hover:bg-red-50 disabled:opacity-50 shrink-0 cursor-pointer transition-colors ${btnSize}`}
          >
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
          </button>
        )}
      </div>
      {error && <p className="text-[11px] text-red-600">{error}</p>}
    </div>
  );
}
