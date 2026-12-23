import React, { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { ShimmerBar } from '../../components/LoadingSkeleton.tsx';
import { useAuth } from '../../lib/authContext.tsx';
import type { PricingPlan, SectionItem } from '../../types/cms.ts';

export function SectionsAndPricingModule({ mode }: { mode: 'sections' | 'pricing' }) {
  const { authFetch } = useAuth();
  const [sections, setSections] = useState<SectionItem[]>([]);
  const [plans, setPlans] = useState<PricingPlan[]>([]);
  const [activeTab, setActiveTab] = useState<'how_we_work' | 'services' | 'faq'>('how_we_work');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Section form
  const [editingSec, setEditingSec] = useState<Partial<SectionItem> | null>(null);

  // Plan form
  const [editingPlan, setEditingPlan] = useState<Partial<PricingPlan> | null>(null);
  const [featuresText, setFeaturesText] = useState('');
  const [confirmDeleteSecId, setConfirmDeleteSecId] = useState<number | null>(null);
  const [confirmDeletePlanId, setConfirmDeletePlanId] = useState<number | null>(null);

  useEffect(() => {
    if (confirmDeleteSecId === null) return;
    const t = window.setTimeout(() => setConfirmDeleteSecId(null), 4000);
    return () => window.clearTimeout(t);
  }, [confirmDeleteSecId]);

  useEffect(() => {
    if (confirmDeletePlanId === null) return;
    const t = window.setTimeout(() => setConfirmDeletePlanId(null), 4000);
    return () => window.clearTimeout(t);
  }, [confirmDeletePlanId]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (mode === 'sections') {
        const res = await authFetch('/api/admin/sections');
        if (!res.ok) throw new Error('Failed to load sections');
        const data = await res.json();
        setSections(Array.isArray(data) ? data : []);
      } else {
        const res = await authFetch('/api/admin/pricing');
        if (!res.ok) throw new Error('Failed to load pricing plans');
        const data = await res.json();
        setPlans(Array.isArray(data) ? data : []);
      }
    } catch {
      setError('Failed to load items');
    } finally {
      setLoading(false);
    }
  }, [authFetch, mode]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const saveSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSec) return;
    setSaving(true);
    setError(null);
    try {
      const url = editingSec.id ? `/api/admin/sections/${editingSec.id}` : '/api/admin/sections';
      const method = editingSec.id ? 'PUT' : 'POST';
      const res = await authFetch(url, {
        method,
        body: JSON.stringify({
          sectionType: editingSec.sectionType || activeTab,
          title: editingSec.title || '',
          description: editingSec.description || '',
          iconKey: editingSec.iconKey || null,
          stepLabel: editingSec.stepLabel || null,
          sortOrder: editingSec.sortOrder ?? sections.length + 1,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Save failed');
      setEditingSec(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const moveSection = async (filtered: SectionItem[], idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= filtered.length) return;
    const next = [...filtered];
    [next[idx], next[target]] = [next[target], next[idx]];
    setError(null);
    try {
      const res = await authFetch('/api/admin/sections/reorder', {
        method: 'POST',
        body: JSON.stringify({ ids: next.map((s) => s.id) }),
      });
      if (!res.ok) throw new Error('Failed to reorder sections');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reorder sections');
    }
  };

  const deleteSection = async (id: number) => {
    setError(null);
    try {
      const res = await authFetch(`/api/admin/sections/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || 'Failed to delete section');
      }
      setConfirmDeleteSecId(null);
      setSections((prev) => prev.filter((s) => s.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete section');
    }
  };

  const savePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPlan) return;
    setSaving(true);
    setError(null);
    try {
      const featuresJson = featuresText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      const url = editingPlan.id ? `/api/admin/pricing/${editingPlan.id}` : '/api/admin/pricing';
      const method = editingPlan.id ? 'PUT' : 'POST';
      const res = await authFetch(url, {
        method,
        body: JSON.stringify({
          name: editingPlan.name || '',
          audience: editingPlan.audience || '',
          price: editingPlan.price || '',
          period: editingPlan.period || '',
          description: editingPlan.description || '',
          featuresJson,
          ctaLabel: editingPlan.ctaLabel || 'Get started',
          ctaHref: editingPlan.ctaHref || '#contact',
          highlighted: Boolean(editingPlan.highlighted),
          sortOrder: editingPlan.sortOrder ?? plans.length + 1,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Save failed');
      setEditingPlan(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const deletePlan = async (id: number) => {
    setError(null);
    try {
      const res = await authFetch(`/api/admin/pricing/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || 'Failed to delete pricing plan');
      }
      setConfirmDeletePlanId(null);
      setPlans((prev) => prev.filter((p) => p.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete pricing plan');
    }
  };

  if (mode === 'sections') {
    const filtered = sections.filter((s) => s.sectionType === activeTab);
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="inline-flex p-1 bg-neutral-100 rounded-xl">
            {(
              [
                ['how_we_work', 'How We Work'],
                ['services', 'Services'],
                ['faq', 'FAQ'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setActiveTab(key);
                  setEditingSec(null);
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  activeTab === key ? 'bg-white text-neutral-950 shadow-xs' : 'text-neutral-600'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              setEditingSec({
                sectionType: activeTab,
                title: '',
                description: '',
                iconKey: activeTab === 'faq' ? null : 'sparkles',
                stepLabel: activeTab === 'faq' ? null : `0${filtered.length + 1}`,
              })
            }
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-neutral-950 text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Item</span>
          </button>
        </div>

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700">
            {error}
          </div>
        )}

        {editingSec && (
          <form onSubmit={saveSection} className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <input
                type="text"
                required
                placeholder={activeTab === 'faq' ? 'Question' : 'Title'}
                value={editingSec.title || ''}
                onChange={(e) => setEditingSec({ ...editingSec, title: e.target.value })}
                className="sm:col-span-2 px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
              />
              {activeTab !== 'faq' && (
                <input
                  type="text"
                  placeholder="Step label (e.g. 01)"
                  value={editingSec.stepLabel || ''}
                  onChange={(e) => setEditingSec({ ...editingSec, stepLabel: e.target.value })}
                  className="px-3.5 py-2 rounded-xl border border-neutral-200 text-sm font-mono"
                />
              )}
            </div>
            <textarea
              rows={3}
              required
              placeholder={activeTab === 'faq' ? 'Answer' : 'Description'}
              value={editingSec.description || ''}
              onChange={(e) => setEditingSec({ ...editingSec, description: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
            />
            <div className="flex gap-3">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-neutral-950 text-white text-xs font-semibold cursor-pointer"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Save Item</span>
              </button>
              <button
                type="button"
                onClick={() => setEditingSec(null)}
                className="px-4 py-2 rounded-xl border border-neutral-200 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        <div className="rounded-2xl border border-neutral-200 bg-white divide-y divide-neutral-100">
          {loading ? (
            <div className="p-8 text-center text-xs text-neutral-500">Loading items...</div>
          ) : (
            filtered.map((item, idx) => (
              <div key={item.id} className="p-4 sm:p-5 flex items-start justify-between gap-4">
                <div>
                  <div className="font-display text-sm font-bold text-neutral-950">
                    {item.stepLabel ? `${item.stepLabel}. ` : ''}
                    {item.title}
                  </div>
                  <p className="text-xs text-neutral-600 mt-1">{item.description}</p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => moveSection(filtered, idx, -1)}
                    disabled={idx === 0}
                    aria-label={`Move ${item.title} up`}
                    className="p-2 rounded-lg border border-neutral-200 hover:bg-neutral-50 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveSection(filtered, idx, 1)}
                    disabled={idx === filtered.length - 1}
                    aria-label={`Move ${item.title} down`}
                    className="p-2 rounded-lg border border-neutral-200 hover:bg-neutral-50 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingSec(item)}
                    aria-label={`Edit ${item.title}`}
                    className="p-2 rounded-lg text-neutral-600 hover:bg-neutral-100 cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  {confirmDeleteSecId === item.id ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => deleteSection(item.id)}
                        className="px-2 py-1.5 rounded-lg bg-red-600 text-white text-[11px] font-semibold hover:bg-red-700 cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteSecId(null)}
                        className="px-2 py-1.5 rounded-lg border border-neutral-200 text-neutral-600 text-[11px] font-semibold hover:bg-neutral-50 cursor-pointer"
                      >
                        No
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteSecId(item.id)}
                      aria-label={`Delete ${item.title}`}
                      className="p-2 rounded-lg text-neutral-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <p className="text-sm text-neutral-600">
          Edit studio packages and toggle highlighted plan. (Toggle section visibility in Site Settings.)
        </p>
        <button
          type="button"
          onClick={() => {
            setEditingPlan({
              name: '',
              audience: 'For growing teams',
              price: '$4,500',
              period: 'per project',
              description: '',
              ctaLabel: 'Get started',
              ctaHref: '#contact',
              highlighted: false,
            });
            setFeaturesText('Core feature 1\nCore feature 2');
          }}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-neutral-950 text-white text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add Plan</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {editingPlan && (
        <form onSubmit={savePlan} className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <input
              type="text"
              required
              placeholder="Plan Name"
              value={editingPlan.name || ''}
              onChange={(e) => setEditingPlan({ ...editingPlan, name: e.target.value })}
              className="px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
            />
            <input
              type="text"
              required
              placeholder="Audience"
              value={editingPlan.audience || ''}
              onChange={(e) => setEditingPlan({ ...editingPlan, audience: e.target.value })}
              className="px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
            />
            <input
              type="text"
              required
              placeholder="Price ($2,900)"
              value={editingPlan.price || ''}
              onChange={(e) => setEditingPlan({ ...editingPlan, price: e.target.value })}
              className="px-3.5 py-2 rounded-xl border border-neutral-200 text-sm font-mono"
            />
            <input
              type="text"
              required
              placeholder="Period (per project)"
              value={editingPlan.period || ''}
              onChange={(e) => setEditingPlan({ ...editingPlan, period: e.target.value })}
              className="px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
            />
          </div>

          <textarea
            rows={2}
            required
            placeholder="Plan description"
            value={editingPlan.description || ''}
            onChange={(e) => setEditingPlan({ ...editingPlan, description: e.target.value })}
            className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
          />

          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Features (one per line)
            </label>
            <textarea
              rows={4}
              required
              value={featuresText}
              onChange={(e) => setFeaturesText(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
            <input
              type="text"
              required
              placeholder="CTA Label"
              value={editingPlan.ctaLabel || ''}
              onChange={(e) => setEditingPlan({ ...editingPlan, ctaLabel: e.target.value })}
              className="px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
            />
            <input
              type="text"
              required
              placeholder="CTA Href"
              value={editingPlan.ctaHref || ''}
              onChange={(e) => setEditingPlan({ ...editingPlan, ctaHref: e.target.value })}
              className="px-3.5 py-2 rounded-xl border border-neutral-200 text-sm font-mono"
            />
            <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(editingPlan.highlighted)}
                onChange={(e) =>
                  setEditingPlan({ ...editingPlan, highlighted: e.target.checked })
                }
                className="w-4 h-4 accent-[#7c3aed]"
              />
              <span>Highlight as featured plan</span>
            </label>
          </div>

          <div className="flex gap-3">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-neutral-950 text-white text-xs font-semibold cursor-pointer"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Save Plan</span>
            </button>
            <button
              type="button"
              onClick={() => setEditingPlan(null)}
              className="px-4 py-2 rounded-xl border border-neutral-200 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {loading ? (
          [0, 1, 2].map((i) => (
            <div key={i} className="skeleton-card rounded-2xl p-5 space-y-3">
              <ShimmerBar className="h-3.5 w-20 rounded-md" />
              <ShimmerBar className="h-6 w-32 rounded-lg" />
              <ShimmerBar className="h-8 w-24 rounded-lg" />
              <ShimmerBar className="h-3 w-full rounded-md" />
              <ShimmerBar className="h-3 w-4/5 rounded-md" />
            </div>
          ))
        ) : (
          plans.map((p) => (
            <div
              key={p.id}
              className={`rounded-2xl border p-5 flex flex-col justify-between ${
                p.highlighted ? 'border-[#7c3aed] bg-[#faf7ff]' : 'border-neutral-200 bg-white'
              }`}
            >
              <div>
                <div className="text-xs text-neutral-500">{p.audience}</div>
                <div className="font-display text-lg font-bold text-neutral-950">{p.name}</div>
                <div className="mt-2 font-mono text-2xl font-bold text-neutral-950">
                  {p.price}{' '}
                  <span className="text-xs font-sans font-normal text-neutral-500">{p.period}</span>
                </div>
                <p className="mt-2 text-xs text-neutral-600">{p.description}</p>
              </div>
              <div className="mt-5 pt-3 border-t border-neutral-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingPlan(p);
                    setFeaturesText(p.featuresJson.join('\n'));
                  }}
                  aria-label={`Edit ${p.name}`}
                  className="p-2 rounded-lg text-neutral-600 hover:bg-neutral-100 cursor-pointer"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                {confirmDeletePlanId === p.id ? (
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => deletePlan(p.id)}
                      className="px-2 py-1.5 rounded-lg bg-red-600 text-white text-[11px] font-semibold hover:bg-red-700 cursor-pointer"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeletePlanId(null)}
                      className="px-2 py-1.5 rounded-lg border border-neutral-200 text-neutral-600 text-[11px] font-semibold hover:bg-neutral-50 cursor-pointer"
                    >
                      No
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeletePlanId(p.id)}
                    aria-label={`Delete ${p.name}`}
                    className="p-2 rounded-lg text-neutral-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
