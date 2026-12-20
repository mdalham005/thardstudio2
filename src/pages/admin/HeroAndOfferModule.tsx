import React, { useEffect, useState } from 'react';
import { Loader2, Plus, Save, Trash2 } from 'lucide-react';
import { useAuth } from '../../lib/authContext.tsx';
import type { AppItem, HeroSettings, OfferSettings } from '../../types/cms.ts';

function toLocalDatetimeInput(iso?: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

export function HeroAndOfferModule() {
  const { authFetch } = useAuth();
  const [hero, setHero] = useState<HeroSettings | null>(null);
  const [offer, setOffer] = useState<OfferSettings | null>(null);
  const [apps, setApps] = useState<AppItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingHero, setSavingHero] = useState(false);
  const [savingOffer, setSavingOffer] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    Promise.all([
      authFetch('/api/admin/hero').then(async (r) => {
        if (!r.ok) throw new Error('Failed to load hero settings');
        return r.json();
      }),
      authFetch('/api/admin/offer').then(async (r) => {
        if (!r.ok) throw new Error('Failed to load offer settings');
        return r.json();
      }),
      authFetch('/api/admin/apps')
        .then(async (r) => (r.ok ? r.json() : []))
        .catch(() => []),
    ])
      .then(([h, o, a]) => {
        setHero({ ...h, floatingCardAppId: h?.floatingCardAppId ?? null });
        setOffer(o);
        setApps(Array.isArray(a) ? a : []);
      })
      .catch(() => setError('Failed to load hero & offer settings'))
      .finally(() => setLoading(false));
  }, [authFetch]);

  const saveHero = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hero) return;
    setSavingHero(true);
    setMessage(null);
    setError(null);
    try {
      const res = await authFetch('/api/admin/hero', {
        method: 'PUT',
        body: JSON.stringify(hero),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to save hero');
      setHero(json);
      setMessage('Hero settings updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSavingHero(false);
    }
  };

  const saveOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!offer) return;
    setSavingOffer(true);
    setMessage(null);
    setError(null);
    try {
      const res = await authFetch('/api/admin/offer', {
        method: 'PUT',
        body: JSON.stringify({
          enabled: offer.enabled,
          text: offer.text,
          linkLabel: offer.linkLabel,
          linkHref: offer.linkHref,
          endsAt: offer.endsAt || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to save offer bar');
      setOffer(json);
      setMessage('Offer bar updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSavingOffer(false);
    }
  };

  if (loading) {
    return <div className="h-64 rounded-2xl bg-neutral-100 animate-pulse" />;
  }

  if (!hero || !offer) {
    return (
      <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700">
        {error || 'Failed to load hero & offer settings.'}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {message && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs text-emerald-700">
          {message}
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Offer Bar Editor */}
      <form onSubmit={saveOffer} className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-neutral-950">Offer Bar</h2>
            <p className="text-xs text-neutral-500">
              Centered announcement strip right below the hero with optional countdown.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={offer.enabled}
              onChange={(e) => setOffer({ ...offer, enabled: e.target.checked })}
              className="w-4 h-4 accent-[#7c3aed]"
            />
            <span>Enabled</span>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
              Announcement Text
            </label>
            <input
              type="text"
              required
              value={offer.text}
              onChange={(e) => setOffer({ ...offer, text: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
              Link Label
            </label>
            <input
              type="text"
              required
              value={offer.linkLabel}
              onChange={(e) => setOffer({ ...offer, linkLabel: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
              Link URL
            </label>
            <input
              type="text"
              required
              value={offer.linkHref}
              onChange={(e) => setOffer({ ...offer, linkHref: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
              Countdown End Date (optional)
            </label>
            <input
              type="datetime-local"
              value={toLocalDatetimeInput(offer.endsAt)}
              onChange={(e) => {
                const raw = e.target.value;
                if (!raw) {
                  setOffer({ ...offer, endsAt: null });
                  return;
                }
                const parsed = new Date(raw);
                if (!Number.isNaN(parsed.getTime())) {
                  setOffer({ ...offer, endsAt: parsed.toISOString() });
                }
              }}
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm font-mono"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={savingOffer}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 cursor-pointer"
        >
          {savingOffer ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          <span>Save Offer Bar</span>
        </button>
      </form>

      {/* Hero Editor */}
      <form onSubmit={saveHero} className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-5">
        <h2 className="font-display text-base font-bold text-neutral-950">Hero Content & Phone Mockup</h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">Heading Line 1</label>
            <input
              type="text"
              required
              value={hero.line1}
              onChange={(e) => setHero({ ...hero, line1: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
              Line 2 (Gradient Words)
            </label>
            <input
              type="text"
              required
              value={hero.line2Gradient}
              onChange={(e) => setHero({ ...hero, line2Gradient: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">Heading Line 3</label>
            <input
              type="text"
              required
              value={hero.line3}
              onChange={(e) => setHero({ ...hero, line3: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-neutral-700 mb-1.5">Hero Paragraph</label>
          <textarea
            rows={2}
            required
            value={hero.paragraph}
            onChange={(e) => setHero({ ...hero, paragraph: e.target.value })}
            className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">Primary Button</label>
            <input
              type="text"
              value={hero.primaryBtnLabel}
              onChange={(e) => setHero({ ...hero, primaryBtnLabel: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">Primary Link</label>
            <input
              type="text"
              value={hero.primaryBtnHref}
              onChange={(e) => setHero({ ...hero, primaryBtnHref: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">Secondary Button</label>
            <input
              type="text"
              value={hero.secondaryBtnLabel}
              onChange={(e) => setHero({ ...hero, secondaryBtnLabel: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">Secondary Link</label>
            <input
              type="text"
              value={hero.secondaryBtnHref}
              onChange={(e) => setHero({ ...hero, secondaryBtnHref: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-sm font-mono"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {hero.perksJson.map((perk, idx) => (
            <div key={idx}>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                Perk {idx + 1}
              </label>
              <input
                type="text"
                value={perk}
                onChange={(e) => {
                  const next = [...hero.perksJson];
                  next[idx] = e.target.value;
                  setHero({ ...hero, perksJson: next });
                }}
                className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-sm"
              />
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-neutral-100">
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">Rating Score</label>
            <input
              type="text"
              value={hero.ratingScore}
              onChange={(e) => setHero({ ...hero, ratingScore: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">Rating Label</label>
            <input
              type="text"
              value={hero.ratingLabel}
              onChange={(e) => setHero({ ...hero, ratingLabel: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-neutral-100">
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">Phone App Name</label>
            <input
              type="text"
              value={hero.phoneAppName}
              onChange={(e) => setHero({ ...hero, phoneAppName: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">Phone Stat Label</label>
            <input
              type="text"
              value={hero.phoneStatLabel}
              onChange={(e) => setHero({ ...hero, phoneStatLabel: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">Phone Stat Value</label>
            <input
              type="text"
              value={hero.phoneStatValue}
              onChange={(e) => setHero({ ...hero, phoneStatValue: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-neutral-700">Phone Mockup Items</span>
            <button
              type="button"
              onClick={() =>
                setHero({
                  ...hero,
                  phoneItemsJson: [
                    ...hero.phoneItemsJson,
                    { title: 'New task', subtitle: 'Today', metric: '15m' },
                  ],
                })
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-neutral-200 text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add row</span>
            </button>
          </div>
          {hero.phoneItemsJson.map((item, idx) => (
            <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
              <input
                type="text"
                value={item.title}
                onChange={(e) => {
                  const next = [...hero.phoneItemsJson];
                  next[idx] = { ...next[idx], title: e.target.value };
                  setHero({ ...hero, phoneItemsJson: next });
                }}
                className="sm:col-span-5 px-3 py-2 rounded-xl border border-neutral-200 text-sm"
              />
              <input
                type="text"
                value={item.subtitle}
                onChange={(e) => {
                  const next = [...hero.phoneItemsJson];
                  next[idx] = { ...next[idx], subtitle: e.target.value };
                  setHero({ ...hero, phoneItemsJson: next });
                }}
                className="sm:col-span-4 px-3 py-2 rounded-xl border border-neutral-200 text-sm"
              />
              <input
                type="text"
                value={item.metric}
                onChange={(e) => {
                  const next = [...hero.phoneItemsJson];
                  next[idx] = { ...next[idx], metric: e.target.value };
                  setHero({ ...hero, phoneItemsJson: next });
                }}
                className="sm:col-span-2 px-3 py-2 rounded-xl border border-neutral-200 text-sm font-mono"
              />
              <button
                type="button"
                onClick={() =>
                  setHero({
                    ...hero,
                    phoneItemsJson: hero.phoneItemsJson.filter((_, i) => i !== idx),
                  })
                }
                className="p-2 text-neutral-400 hover:text-red-600 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>

        <div className="space-y-4 pt-2 border-t border-neutral-100">
          <div>
            <label
              htmlFor="hero-floating-card-app"
              className="block text-xs font-semibold text-neutral-700 mb-1.5"
            >
              App shown in floating card
            </label>
            <select
              id="hero-floating-card-app"
              value={hero.floatingCardAppId ?? ''}
              onChange={(e) =>
                setHero({
                  ...hero,
                  floatingCardAppId: e.target.value ? Number(e.target.value) : null,
                })
              }
              className="w-full md:max-w-md px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
            >
              <option value="">Custom text (manual)</option>
              {apps.map((app) => (
                <option key={app.id} value={app.id}>
                  {(app.name?.trim() || app.slug) + (app.visible ? '' : ' (hidden)')}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                Floating Card App Name
              </label>
              <input
                type="text"
                value={hero.floatingCardAppName}
                disabled={Boolean(hero.floatingCardAppId)}
                onChange={(e) => setHero({ ...hero, floatingCardAppName: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm disabled:bg-neutral-50 disabled:text-neutral-500 disabled:cursor-not-allowed"
              />
              {hero.floatingCardAppId ? (
                <p className="text-[11px] text-neutral-500 mt-1">
                  Using the selected app&apos;s name
                </p>
              ) : null}
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                Floating Card Typing Text
              </label>
              <input
                type="text"
                value={hero.floatingCardText}
                placeholder={
                  hero.floatingCardAppId
                    ? "Optional override (leave blank for app's short description)"
                    : ''
                }
                onChange={(e) => setHero({ ...hero, floatingCardText: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
              />
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={savingHero}
          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-neutral-950 text-white text-sm font-semibold hover:bg-neutral-800 cursor-pointer"
        >
          {savingHero ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          <span>Save Hero Settings</span>
        </button>
      </form>
    </div>
  );
}
