import React, { useEffect, useState } from 'react';
import { ExternalLink, Eye, Loader2, Pencil, RotateCcw, Save } from 'lucide-react';
import { RichContent } from '../../components/RichContent.tsx';
import { AdminModuleSkeleton } from '../../components/LoadingSkeleton.tsx';
import { useAuth } from '../../lib/authContext.tsx';
import { DEFAULT_PRIVACY_POLICY, normalizePrivacyPolicy } from '../../lib/siteDefaults.ts';
import type { PrivacyPolicyConfig, SiteSettings } from '../../types/cms.ts';

export function PrivacyPolicyModule() {
  const { authFetch } = useAuth();
  const [policy, setPolicy] = useState<PrivacyPolicyConfig>(DEFAULT_PRIVACY_POLICY);
  const [previewMode, setPreviewMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    setLoading(true);
    setError(null);
    setLoadFailed(false);
    authFetch('/api/admin/site')
      .then(async (r) => {
        if (!r.ok) {
          const json = await r.json().catch(() => ({}));
          throw new Error(json.error || 'Failed to load privacy policy');
        }
        return r.json();
      })
      .then((data: SiteSettings) => {
        setPolicy(normalizePrivacyPolicy(data.privacyPolicyJson));
      })
      .catch((err) => {
        setLoadFailed(true);
        setError(err instanceof Error ? err.message : 'Failed to load privacy policy');
      })
      .finally(() => setLoading(false));
  }, [authFetch]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatus(null);
    setError(null);

    try {
      const res = await authFetch('/api/admin/site/privacy', {
        method: 'PATCH',
        body: JSON.stringify(policy),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to save privacy policy');
      setPolicy(normalizePrivacyPolicy(json.privacyPolicyJson));
      setStatus('Privacy Policy updated successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <AdminModuleSkeleton variant="form" />;
  }

  if (loadFailed) {
    return (
      <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700">
        {error || 'Failed to load privacy policy.'}
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-neutral-600">
          Customize your public Privacy Policy page at <span className="font-mono text-[#7c3aed]">/privacy-policy</span> and control whether it is enabled.
        </p>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setPolicy(DEFAULT_PRIVACY_POLICY)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset template</span>
          </button>
          <a
            href="/privacy-policy"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-800 hover:bg-neutral-50"
          >
            <span>Open page</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-5">
        <label className="inline-flex items-center gap-2.5 cursor-pointer">
          <input
            type="checkbox"
            checked={policy.enabled}
            onChange={(e) => setPolicy({ ...policy, enabled: e.target.checked })}
            className="w-4 h-4 accent-[#7c3aed]"
          />
          <span className="text-sm font-semibold text-neutral-900">
            Enable public Privacy Policy page &amp; footer link
          </span>
        </label>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
              Page Title
            </label>
            <input
              type="text"
              required
              value={policy.title}
              onChange={(e) => setPolicy({ ...policy, title: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
              Last Updated Text
            </label>
            <input
              type="text"
              value={policy.lastUpdated}
              onChange={(e) => setPolicy({ ...policy, lastUpdated: e.target.value })}
              placeholder="December 2026"
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
            Subtitle / Summary
          </label>
          <input
            type="text"
            value={policy.subtitle}
            onChange={(e) => setPolicy({ ...policy, subtitle: e.target.value })}
            className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="block text-xs font-semibold text-neutral-700">
              Policy Body (Markdown)
            </label>
            <div className="inline-flex rounded-lg border border-neutral-200 p-0.5 bg-neutral-50">
              <button
                type="button"
                onClick={() => setPreviewMode(false)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                  !previewMode ? 'bg-white text-neutral-950 shadow-xs' : 'text-neutral-600'
                }`}
              >
                <Pencil className="w-3 h-3" />
                <span>Write</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode(true)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                  previewMode ? 'bg-white text-neutral-950 shadow-xs' : 'text-neutral-600'
                }`}
              >
                <Eye className="w-3 h-3" />
                <span>Preview</span>
              </button>
            </div>
          </div>

          {previewMode ? (
            <div className="rounded-xl border border-neutral-200 bg-white p-6 min-h-[320px]">
              <RichContent content={policy.content} />
            </div>
          ) : (
            <textarea
              rows={15}
              required
              value={policy.content}
              onChange={(e) => setPolicy({ ...policy, content: e.target.value })}
              className="w-full px-4 py-3 rounded-xl border border-neutral-200 text-sm font-mono leading-relaxed outline-none focus:border-[#7c3aed]"
            />
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-neutral-100">
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
              SEO Title
            </label>
            <input
              type="text"
              value={policy.seoTitle}
              onChange={(e) => setPolicy({ ...policy, seoTitle: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
              SEO Description
            </label>
            <input
              type="text"
              value={policy.seoDescription}
              onChange={(e) => setPolicy({ ...policy, seoDescription: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
            />
          </div>
        </div>
      </div>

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
        <span>Save Privacy Policy</span>
      </button>
    </form>
  );
}
