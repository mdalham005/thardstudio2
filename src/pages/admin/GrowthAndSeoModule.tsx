import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  Loader2,
  Plus,
  Route as RouteIcon,
  Save,
  Trash2,
  Users,
} from 'lucide-react';
import { useAuth } from '../../lib/authContext.tsx';
import { buildRecommendedRobotsTxt } from '../../lib/robotsTxt.ts';
import type { BetaSubscriber, SiteSettings, UrlRedirect } from '../../types/cms.ts';

export function GrowthAndSeoModule() {
  const { authFetch } = useAuth();
  const [subscribers, setSubscribers] = useState<BetaSubscriber[]>([]);
  const [redirects, setRedirects] = useState<UrlRedirect[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exportingCsv, setExportingCsv] = useState(false);

  // Redirect creation form
  const [fromPath, setFromPath] = useState('');
  const [toPath, setToPath] = useState('');
  const [statusCode, setStatusCode] = useState<301 | 302>(301);
  const [addingRedirect, setAddingRedirect] = useState(false);

  // Ads & Robots SEO files
  const [appAdsTxt, setAppAdsTxt] = useState('');
  const [adsTxt, setAdsTxt] = useState('');
  const [robotsTxt, setRobotsTxt] = useState('');
  const [savingSeoFiles, setSavingSeoFiles] = useState(false);
  const [seoFilesStatus, setSeoFilesStatus] = useState<string | null>(null);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const [confirmDeleteSubId, setConfirmDeleteSubId] = useState<number | null>(null);
  const [confirmDeleteRedirectId, setConfirmDeleteRedirectId] = useState<number | null>(null);

  useEffect(() => {
    if (confirmDeleteSubId === null) return;
    const t = window.setTimeout(() => setConfirmDeleteSubId(null), 4000);
    return () => window.clearTimeout(t);
  }, [confirmDeleteSubId]);

  useEffect(() => {
    if (confirmDeleteRedirectId === null) return;
    const t = window.setTimeout(() => setConfirmDeleteRedirectId(null), 4000);
    return () => window.clearTimeout(t);
  }, [confirmDeleteRedirectId]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [wRes, rRes, sRes] = await Promise.all([
        authFetch('/api/admin/waitlist'),
        authFetch('/api/admin/redirects'),
        authFetch('/api/admin/site'),
      ]);
      if (!wRes.ok || !rRes.ok) {
        throw new Error('Failed to load waitlist and redirects');
      }
      const [wData, rData, sData] = await Promise.all([
        wRes.json(),
        rRes.json(),
        sRes.ok ? (sRes.json() as Promise<SiteSettings>) : Promise.resolve(null),
      ]);
      setSubscribers(Array.isArray(wData) ? wData : []);
      setRedirects(Array.isArray(rData) ? rData : []);
      if (sData) {
        setAppAdsTxt(sData.appAdsTxt || '');
        setAdsTxt(sData.adsTxt || '');
        setRobotsTxt(sData.robotsTxt || '');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load data');
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleExportCsv = async () => {
    setExportingCsv(true);
    setError(null);
    try {
      const res = await authFetch('/api/admin/waitlist/export');
      if (!res.ok) throw new Error('Failed to export waitlist CSV');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `thard-studio-beta-testers-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'CSV export failed');
    } finally {
      setExportingCsv(false);
    }
  };

  const handleDeleteSubscriber = async (id: number) => {
    setError(null);
    try {
      const res = await authFetch(`/api/admin/waitlist/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to remove subscriber');
      setConfirmDeleteSubId(null);
      setSubscribers((prev) => prev.filter((s) => s.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const handleAddRedirect = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddingRedirect(true);
    setError(null);
    try {
      const res = await authFetch('/api/admin/redirects', {
        method: 'POST',
        body: JSON.stringify({ fromPath, toPath, statusCode }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to add redirect');
      setRedirects((prev) => [json, ...prev]);
      setFromPath('');
      setToPath('');
      setStatusCode(301);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create redirect');
    } finally {
      setAddingRedirect(false);
    }
  };

  const handleDeleteRedirect = async (id: number) => {
    setError(null);
    try {
      const res = await authFetch(`/api/admin/redirects/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to remove redirect');
      setConfirmDeleteRedirectId(null);
      setRedirects((prev) => prev.filter((r) => r.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const handleSaveSeoFiles = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSeoFiles(true);
    setSeoFilesStatus(null);
    setError(null);
    try {
      const res = await authFetch('/api/admin/site/seo-files', {
        method: 'PATCH',
        body: JSON.stringify({ appAdsTxt, adsTxt, robotsTxt }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to save verification files');
      setAppAdsTxt(json.appAdsTxt || '');
      setAdsTxt(json.adsTxt || '');
      setRobotsTxt(json.robotsTxt || '');
      setSeoFilesStatus('Saved app-ads.txt, ads.txt, and robots.txt. Public URLs are live immediately.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save files');
    } finally {
      setSavingSeoFiles(false);
    }
  };

  const handleCopyPublicUrl = async (relPath: string) => {
    const fullUrl = `${window.location.origin}${relPath}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedPath(relPath);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedPath((prev) => (prev === relPath ? null : prev));
        copyTimerRef.current = null;
      }, 2000);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const applyDefaultRobots = () => {
    setRobotsTxt(buildRecommendedRobotsTxt(window.location.origin));
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-56 rounded-2xl bg-neutral-100" />
        <div className="h-56 rounded-2xl bg-neutral-100" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Beta Tester Waitlist Panel */}
      <section className="rounded-2xl border border-neutral-200 bg-white overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-neutral-100 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-xl bg-[#7c3aed]/10 text-[#7c3aed] inline-flex items-center justify-center">
              <Users className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-neutral-950">
                Beta Tester Waitlist ({subscribers.length})
              </h2>
              <p className="text-xs text-neutral-500">
                Testers who opted in for closed Google Play or TestFlight early access tracks.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={exportingCsv || subscribers.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 disabled:opacity-45 cursor-pointer whitespace-nowrap"
          >
            {exportingCsv ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>Export CSV</span>
          </button>
        </div>

        {subscribers.length === 0 ? (
          <div className="p-8 text-center text-xs text-neutral-500">
            No beta testers have joined yet. Signups from the Upcoming Apps waitlist appear here.
          </div>
        ) : (
          <div className="divide-y divide-neutral-100">
            {subscribers.map((sub) => (
              <div
                key={sub.id}
                className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="text-sm font-semibold text-neutral-950 truncate">
                    {sub.email}
                    {sub.name ? (
                      <span className="font-normal text-neutral-500"> · {sub.name}</span>
                    ) : null}
                  </div>
                  <div className="text-xs text-neutral-500 flex flex-wrap items-center gap-2">
                    <span className="font-medium text-[#7c3aed]">{sub.appName}</span>
                    <span aria-hidden="true">·</span>
                    <span>{sub.platform}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">
                      {new Date(sub.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>
                {confirmDeleteSubId === sub.id ? (
                  <div className="inline-flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleDeleteSubscriber(sub.id)}
                      className="px-2 py-1.5 rounded-lg bg-red-600 text-white text-[11px] font-semibold hover:bg-red-700 cursor-pointer"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteSubId(null)}
                      className="px-2 py-1.5 rounded-lg border border-neutral-200 text-neutral-600 text-[11px] font-semibold hover:bg-neutral-50 cursor-pointer"
                    >
                      No
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteSubId(sub.id)}
                    aria-label={`Remove ${sub.email}`}
                    className="p-2 rounded-lg text-neutral-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* URL Redirects Manager */}
      <section className="rounded-2xl border border-neutral-200 bg-white overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-neutral-100 flex items-center gap-3">
          <span className="w-9 h-9 rounded-xl bg-[#f58a4f]/15 text-[#f58a4f] inline-flex items-center justify-center">
            <RouteIcon className="w-4 h-4" />
          </span>
          <div>
            <h2 className="font-display text-base font-bold text-neutral-950">
              URL Redirects Manager ({redirects.length})
            </h2>
            <p className="text-xs text-neutral-500">
              Forward old post or page slugs to new URLs cleanly so external links never hit 404s.
            </p>
          </div>
        </div>

        <form
          onSubmit={handleAddRedirect}
          className="p-5 sm:p-6 bg-neutral-50/70 border-b border-neutral-100 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
        >
          <div className="md:col-span-4">
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              From Path
            </label>
            <input
              type="text"
              required
              value={fromPath}
              onChange={(e) => setFromPath(e.target.value)}
              placeholder="/old-post-slug"
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-mono"
            />
          </div>
          <div className="md:col-span-4">
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Destination URL
            </label>
            <input
              type="text"
              required
              value={toPath}
              onChange={(e) => setToPath(e.target.value)}
              placeholder="/blog/new-post-slug or https://..."
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-mono"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Status
            </label>
            <select
              value={statusCode}
              onChange={(e) => setStatusCode(Number(e.target.value) === 302 ? 302 : 301)}
              className="w-full px-3 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-mono"
            >
              <option value={301}>301 Permanent</option>
              <option value={302}>302 Temporary</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={addingRedirect}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
            >
              {addingRedirect ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Plus className="w-3.5 h-3.5" />
              )}
              <span>Add Redirect</span>
            </button>
          </div>
        </form>

        {redirects.length === 0 ? (
          <div className="p-8 text-center text-xs text-neutral-500">
            No custom URL redirects configured yet.
          </div>
        ) : (
          <div className="divide-y divide-neutral-100">
            {redirects.map((r) => (
              <div
                key={r.id}
                className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex flex-wrap items-center gap-2 min-w-0 font-mono text-xs break-all">
                  <span className="px-2 py-0.5 rounded bg-neutral-100 text-neutral-800 font-bold shrink-0">
                    {r.statusCode}
                  </span>
                  <span className="text-neutral-950 min-w-0">{r.fromPath}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                  <span className="text-[#7c3aed] min-w-0">{r.toPath}</span>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono text-xs text-neutral-500 tabular-nums">
                    {r.hits} {r.hits === 1 ? 'hit' : 'hits'}
                  </span>
                  {confirmDeleteRedirectId === r.id ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleDeleteRedirect(r.id)}
                        className="px-2 py-1 rounded-lg bg-red-600 text-white text-[11px] font-semibold hover:bg-red-700 cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteRedirectId(null)}
                        className="px-2 py-1 rounded-lg border border-neutral-200 text-neutral-600 text-[11px] font-semibold hover:bg-neutral-50 cursor-pointer"
                      >
                        No
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteRedirectId(r.id)}
                      aria-label={`Delete redirect ${r.fromPath}`}
                      className="p-1.5 rounded-lg text-neutral-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Public Ads & SEO Crawler Files Manager */}
      <form
        onSubmit={handleSaveSeoFiles}
        className="rounded-2xl border border-neutral-200 bg-white overflow-hidden"
      >
        <div className="p-5 sm:p-6 border-b border-neutral-100 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 inline-flex items-center justify-center">
              <FileCode2 className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-neutral-950">
                Ads Verification &amp; SEO Crawler Files
              </h2>
              <p className="text-xs text-neutral-500">
                Public plain-text files readable by AdMob, Google Search, bots, and anyone with the direct link.
              </p>
            </div>
          </div>

          <button
            type="submit"
            disabled={savingSeoFiles}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            {savingSeoFiles ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            <span>Save Files</span>
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-6">
          {/* /app-ads.txt */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <label
                  htmlFor="admin-app-ads-txt"
                  className="font-display text-sm font-bold text-neutral-950"
                >
                  /app-ads.txt
                </label>
                <p className="text-xs text-neutral-500">
                  Mobile app ad network verification (Google AdMob, Unity Ads, AppLovin).
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopyPublicUrl('/app-ads.txt')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                >
                  {copiedPath === '/app-ads.txt' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedPath === '/app-ads.txt' ? 'Copied' : 'Copy link'}</span>
                </button>
                <a
                  href="/app-ads.txt"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
                >
                  <span>View</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
            <textarea
              id="admin-app-ads-txt"
              rows={4}
              value={appAdsTxt}
              onChange={(e) => setAppAdsTxt(e.target.value)}
              placeholder="google.com, pub-0000000000000000, DIRECT, f08c47fec0942fa0"
              className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 bg-neutral-50/50 text-xs font-mono leading-relaxed focus:bg-white focus:border-[#7c3aed] outline-none"
            />
          </div>

          {/* /ads.txt */}
          <div className="space-y-2 pt-4 border-t border-neutral-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <label
                  htmlFor="admin-ads-txt"
                  className="font-display text-sm font-bold text-neutral-950"
                >
                  /ads.txt
                </label>
                <p className="text-xs text-neutral-500">
                  Authorized digital sellers file for web ads (Google AdSense, display networks).
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopyPublicUrl('/ads.txt')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                >
                  {copiedPath === '/ads.txt' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedPath === '/ads.txt' ? 'Copied' : 'Copy link'}</span>
                </button>
                <a
                  href="/ads.txt"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
                >
                  <span>View</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
            <textarea
              id="admin-ads-txt"
              rows={4}
              value={adsTxt}
              onChange={(e) => setAdsTxt(e.target.value)}
              placeholder="google.com, pub-0000000000000000, DIRECT, f08c47fec0942fa0"
              className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 bg-neutral-50/50 text-xs font-mono leading-relaxed focus:bg-white focus:border-[#7c3aed] outline-none"
            />
          </div>

          {/* /robots.txt */}
          <div className="space-y-2 pt-4 border-t border-neutral-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <label
                  htmlFor="admin-robots-txt"
                  className="font-display text-sm font-bold text-neutral-950"
                >
                  /robots.txt (SEO Crawlers)
                </label>
                <p className="text-xs text-neutral-500">
                  Leave blank to serve the automatic SEO default allowing indexing and linking /sitemap.xml.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={applyDefaultRobots}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs font-semibold text-[#7c3aed] hover:bg-violet-50 cursor-pointer"
                >
                  Insert default
                </button>
                <button
                  type="button"
                  onClick={() => handleCopyPublicUrl('/robots.txt')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                >
                  {copiedPath === '/robots.txt' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedPath === '/robots.txt' ? 'Copied' : 'Copy link'}</span>
                </button>
                <a
                  href="/robots.txt"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
                >
                  <span>View</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
            <textarea
              id="admin-robots-txt"
              rows={8}
              value={robotsTxt}
              onChange={(e) => setRobotsTxt(e.target.value)}
              placeholder={buildRecommendedRobotsTxt(window.location.origin).trim()}
              className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 bg-neutral-50/50 text-xs font-mono leading-relaxed focus:bg-white focus:border-[#7c3aed] outline-none"
            />
          </div>

          {seoFilesStatus && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs text-emerald-700">
              {seoFilesStatus}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-neutral-100 text-xs font-semibold text-neutral-600">
            <span className="text-neutral-400 font-normal">Also public:</span>
            <a
              href="/sitemap.xml"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 hover:text-[#7c3aed]"
            >
              <span>/sitemap.xml</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href="/rss.xml"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 hover:text-[#7c3aed]"
            >
              <span>/rss.xml</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href="/llms.txt"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 hover:text-[#7c3aed]"
            >
              <span>/llms.txt</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href="/llms-full.txt"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 hover:text-[#7c3aed]"
            >
              <span>/llms-full.txt</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </form>
    </div>
  );
}
