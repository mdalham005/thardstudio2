import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Globe,
  Link2,
  Loader2,
  Play,
  Sparkles,
} from 'lucide-react';
import { AdminModuleSkeleton } from '../../../components/LoadingSkeleton.tsx';
import { useAuth } from '../../../lib/authContext.tsx';
import type { PageSeoScoreItem, SeoAuditReportItem } from '../../../types/ai.ts';

interface SeoSuggestionState {
  usedAi: boolean;
  cached: boolean;
  providerSlug: string;
  model: string;
  suggestedTitle: string;
  suggestedMetaDescription: string;
  suggestedSlug: string;
  focusKeyword: string;
  relatedKeywords: string[];
  faqSuggestions: Array<{ question: string; answer: string }>;
  actionableTips: string[];
  error?: string;
}

export function AiSeoCenterModule() {
  const { authFetch } = useAuth();
  const [report, setReport] = useState<SeoAuditReportItem | null>(null);
  const [pages, setPages] = useState<PageSeoScoreItem[]>([]);
  const [selectedPage, setSelectedPage] = useState<PageSeoScoreItem | null>(null);
  const [suggestion, setSuggestion] = useState<SeoSuggestionState | null>(null);
  const [tab, setTab] = useState<'pages' | 'technical' | 'links' | 'duplicates'>('pages');
  const [loading, setLoading] = useState(true);
  const [auditing, setAuditing] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [applyingLinkIdx, setApplyingLinkIdx] = useState<number | null>(null);
  const [appliedLinkKeys, setAppliedLinkKeys] = useState<Set<string>>(new Set());
  const [linkActionMsg, setLinkActionMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadSeo = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/admin/ai/seo');
      if (!res.ok) throw new Error('Failed to load SEO audit data');
      const data = await res.json();
      setReport(data.report || null);
      setPages(data.pages || []);
      if (data.pages?.length) {
        setSelectedPage((prev) => prev || data.pages[0]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Load failed');
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void loadSeo();
  }, [loadSeo]);

  const runAudit = async () => {
    setAuditing(true);
    setError(null);
    try {
      const res = await authFetch('/api/admin/ai/seo/audit', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Audit failed');
      setReport(data.report);
      setPages(data.pages || []);
      setSelectedPage(data.pages?.[0] || null);
      setSuggestion(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Audit error');
    } finally {
      setAuditing(false);
    }
  };

  const generatePageSuggestion = async (pageId: number) => {
    setSuggesting(true);
    setSuggestion(null);
    try {
      const res = await authFetch('/api/admin/ai/seo/suggest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pageScoreId: pageId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate suggestions');
      setSuggestion(data as SeoSuggestionState);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Suggestion failed');
    } finally {
      setSuggesting(false);
    }
  };

  const applyOpportunityLink = async (
    idx: number,
    opp: { fromUrl: string; fromTitle: string; toUrl: string; toTitle: string },
  ) => {
    setApplyingLinkIdx(idx);
    setError(null);
    setLinkActionMsg(null);
    try {
      const matchedPage = pages.find(
        (p) => p.url.toLowerCase() === opp.fromUrl.toLowerCase() && p.entityId,
      );
      if (!matchedPage?.entityId) {
        throw new Error(`Could not resolve source post ID for ${opp.fromUrl}.`);
      }
      const anchor = opp.toTitle.split(/[:—–|]/)[0]?.trim() || opp.toTitle;
      const res = await authFetch('/api/admin/ai/internal-links/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          postId: matchedPage.entityId,
          saveToPost: true,
          links: [
            {
              url: opp.toUrl,
              anchorText: anchor,
            },
          ],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to insert internal link');
      setAppliedLinkKeys((prev) => new Set(prev).add(`${opp.fromUrl}->${opp.toUrl}`));
      setLinkActionMsg(
        data.addedCount > 0
          ? `Inserted link to ${opp.toUrl} inside "${opp.fromTitle}".`
          : `${opp.toUrl} is already linked inside "${opp.fromTitle}".`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to apply internal link');
    } finally {
      setApplyingLinkIdx(null);
    }
  };

  if (loading) {
    return (
      <AdminModuleSkeleton variant="dashboard" />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-neutral-950">
            Advanced AI SEO Engine
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Measurable technical &amp; on-page SEO checks across all pages, apps, and blog posts.
          </p>
        </div>
        <button
          type="button"
          disabled={auditing}
          onClick={() => void runAudit()}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
        >
          {auditing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
          <span>{auditing ? 'Auditing Site...' : 'Run Full SEO Audit'}</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {!report ? (
        <div className="rounded-2xl border border-neutral-200 bg-white p-10 text-center space-y-3">
          <Globe className="w-8 h-8 text-[#7c3aed] mx-auto" />
          <div className="font-display text-base font-bold text-neutral-950">
            No SEO audit recorded yet
          </div>
          <p className="text-xs text-neutral-500 max-w-md mx-auto">
            Click &ldquo;Run Full SEO Audit&rdquo; to inspect every page, app, blog post, XML sitemap, robots.txt, duplicate metadata, and internal links using deterministic rules (0 AI tokens).
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
            <div className="rounded-2xl border border-neutral-200 bg-white p-4">
              <div className="text-xs text-neutral-500">Overall SEO Score</div>
              <div className="font-display text-2xl font-bold text-neutral-950 mt-1 tabular-nums">
                {report.overallScore}/100
              </div>
            </div>
            <div className="rounded-2xl border border-neutral-200 bg-white p-4">
              <div className="text-xs text-neutral-500">URLs Analyzed</div>
              <div className="font-display text-2xl font-bold text-neutral-950 mt-1 tabular-nums">
                {report.analyzedCount}
              </div>
            </div>
            <div className="rounded-2xl border border-neutral-200 bg-white p-4">
              <div className="text-xs text-neutral-500">Critical Issues</div>
              <div className="font-display text-2xl font-bold text-red-600 mt-1 tabular-nums">
                {report.criticalCount}
              </div>
            </div>
            <div className="rounded-2xl border border-neutral-200 bg-white p-4">
              <div className="text-xs text-neutral-500">Warnings</div>
              <div className="font-display text-2xl font-bold text-amber-600 mt-1 tabular-nums">
                {report.warningCount}
              </div>
            </div>
            <div className="rounded-2xl border border-neutral-200 bg-white p-4">
              <div className="text-xs text-neutral-500">Passed (80+)</div>
              <div className="font-display text-2xl font-bold text-emerald-600 mt-1 tabular-nums">
                {report.passedCount}
              </div>
            </div>
          </div>

          {/* Sub-navigation Tabs */}
          <div className="flex flex-wrap gap-2 border-b border-neutral-200 pb-3">
            {[
              { id: 'pages', label: `Analyzed Pages (${pages.length})` },
              { id: 'technical', label: 'Technical, Robots & Sitemap' },
              { id: 'links', label: `Internal Links (${report.summaryJson.internalLinkOpportunities.length})` },
              {
                id: 'duplicates',
                label: `Duplicates (${report.duplicateTitlesCount + report.duplicateDescriptionsCount})`,
              },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as typeof tab)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                  tab === item.id
                    ? 'bg-neutral-950 text-white'
                    : 'bg-white border border-neutral-200 text-neutral-700 hover:bg-neutral-50'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {tab === 'pages' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 rounded-2xl border border-neutral-200 bg-white overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-neutral-100 bg-neutral-50 text-neutral-500">
                        <th className="px-4 py-3 font-semibold">URL &amp; Title</th>
                        <th className="px-3 py-3 font-semibold">Score</th>
                        <th className="px-3 py-3 font-semibold">Words</th>
                        <th className="px-3 py-3 font-semibold">Issues</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100">
                      {pages.map((p) => {
                        const active = selectedPage?.id === p.id;
                        return (
                          <tr
                            key={p.id}
                            onClick={() => {
                              setSelectedPage(p);
                              setSuggestion(null);
                            }}
                            className={`cursor-pointer transition-colors ${
                              active ? 'bg-violet-50/60' : 'hover:bg-neutral-50'
                            }`}
                          >
                            <td className="px-4 py-3 max-w-[260px]">
                              <div className="font-mono text-[11px] font-semibold text-neutral-900 truncate">
                                {p.url}
                              </div>
                              <div className="text-[11px] text-neutral-500 truncate">{p.title}</div>
                            </td>
                            <td className="px-3 py-3 font-bold tabular-nums">
                              <span
                                className={
                                  p.score >= 80
                                    ? 'text-emerald-700'
                                    : p.score >= 60
                                      ? 'text-amber-700'
                                      : 'text-red-600'
                                }
                              >
                                {p.score}
                              </span>
                            </td>
                            <td className="px-3 py-3 tabular-nums text-neutral-600">
                              {p.wordCount}
                            </td>
                            <td className="px-3 py-3 tabular-nums text-neutral-600">
                              {p.issuesJson.length}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Page Inspector & AI SEO Optimizer */}
              <div className="lg:col-span-5 rounded-2xl border border-neutral-200 bg-white p-5 space-y-4">
                {selectedPage ? (
                  <>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-mono text-xs font-semibold text-[#7c3aed] truncate">
                          {selectedPage.url}
                        </div>
                        <h3 className="font-display text-sm font-bold text-neutral-950 mt-0.5">
                          {selectedPage.title}
                        </h3>
                      </div>
                      <span className="font-display text-xl font-bold text-neutral-950 tabular-nums shrink-0">
                        {selectedPage.score}/100
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-[11px]">
                      <div className="rounded-xl bg-neutral-50 p-2.5">
                        <div className="text-neutral-500">Keyword</div>
                        <div className="font-semibold text-neutral-900 truncate">
                          {selectedPage.focusKeyword || '—'}
                        </div>
                      </div>
                      <div className="rounded-xl bg-neutral-50 p-2.5">
                        <div className="text-neutral-500">Density</div>
                        <div className="font-semibold text-neutral-900">
                          {selectedPage.keywordDensity}
                        </div>
                      </div>
                      <div className="rounded-xl bg-neutral-50 p-2.5">
                        <div className="text-neutral-500">H1 / H2 / ALT</div>
                        <div className="font-semibold text-neutral-900">
                          {selectedPage.h1Count} / {selectedPage.h2Count} / {selectedPage.missingAltCount} missing
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-neutral-900">
                        Detected Issues &amp; Fixes
                      </div>
                      {selectedPage.issuesJson.length === 0 ? (
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 inline-flex items-center gap-2 w-full">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>No structural or metadata issues detected.</span>
                        </div>
                      ) : (
                        selectedPage.issuesJson.map((iss, idx) => (
                          <div
                            key={idx}
                            className="rounded-xl border border-neutral-200 p-3 text-xs space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-neutral-900">{iss.title}</span>
                              <span
                                className={`text-[10px] uppercase font-bold ${
                                  iss.severity === 'critical'
                                    ? 'text-red-600'
                                    : iss.severity === 'warning'
                                      ? 'text-amber-600'
                                      : 'text-neutral-500'
                                }`}
                              >
                                {iss.severity}
                              </span>
                            </div>
                            <p className="text-neutral-500">{iss.description}</p>
                            <p className="text-neutral-800 font-medium">Fix: {iss.fix}</p>
                          </div>
                        ))
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={suggesting}
                      onClick={() => void generatePageSuggestion(selectedPage.id)}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#7c3aed] text-white text-xs font-semibold hover:bg-[#6d28d9] disabled:opacity-50 cursor-pointer"
                    >
                      {suggesting ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      <span>Generate AI Title, Meta, Keywords &amp; FAQ Schema</span>
                    </button>

                    {suggestion && (
                      <div className="rounded-xl border border-violet-200 bg-violet-50/50 p-4 space-y-3 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-neutral-900">AI Optimization Plan</span>
                          <span className="font-mono text-[10px] text-neutral-500">
                            {suggestion.providerSlug}/{suggestion.model}
                            {suggestion.cached ? ' · cached' : ''}
                          </span>
                        </div>
                        {suggestion.error && (
                          <p className="text-amber-800 text-[11px]">{suggestion.error}</p>
                        )}
                        <div>
                          <div className="text-[11px] text-neutral-500">Suggested SEO Title</div>
                          <div className="font-semibold text-neutral-900 mt-0.5">
                            {suggestion.suggestedTitle}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-neutral-500">Suggested Meta Description</div>
                          <div className="text-neutral-800 mt-0.5">
                            {suggestion.suggestedMetaDescription}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-neutral-500">Suggested Slug &amp; Keywords</div>
                          <div className="font-mono text-[11px] text-neutral-800 mt-0.5">
                            /{suggestion.suggestedSlug} · {suggestion.focusKeyword} (
                            {suggestion.relatedKeywords.join(', ')})
                          </div>
                        </div>
                        {suggestion.faqSuggestions.length > 0 && (
                          <div>
                            <div className="text-[11px] text-neutral-500 mb-1">
                              Recommended FAQ Schema Q&amp;A
                            </div>
                            {suggestion.faqSuggestions.map((faq, i) => (
                              <div key={i} className="bg-white rounded-lg p-2.5 border border-violet-100 mb-1.5">
                                <div className="font-semibold text-neutral-900">{faq.question}</div>
                                <div className="text-neutral-600 mt-0.5">{faq.answer}</div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-xs text-neutral-500">Select a URL on the left to inspect.</p>
                )}
              </div>
            </div>
          )}

          {tab === 'technical' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {report.summaryJson.technicalChecks.map((chk, idx) => (
                <div key={idx} className="rounded-2xl border border-neutral-200 bg-white p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-bold text-neutral-950">
                      {chk.name}
                    </span>
                    <span
                      className={`text-xs font-bold uppercase ${
                        chk.status === 'pass'
                          ? 'text-emerald-600'
                          : chk.status === 'warn'
                            ? 'text-amber-600'
                            : 'text-red-600'
                      }`}
                    >
                      {chk.status}
                    </span>
                  </div>
                  <p className="text-xs text-neutral-600 mt-2">{chk.detail}</p>
                </div>
              ))}
              <div className="rounded-2xl border border-neutral-200 bg-white p-5 md:col-span-2 space-y-2 text-xs">
                <h3 className="font-display text-sm font-bold text-neutral-950">
                  Sitemap, Robots &amp; Schema Recommendations
                </h3>
                {[
                  ...report.summaryJson.robotsRecommendations,
                  ...report.summaryJson.sitemapRecommendations,
                  ...report.summaryJson.schemaRecommendations,
                ].map((rec, i) => (
                  <div key={i} className="flex items-start gap-2 text-neutral-700">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#7c3aed] mt-0.5 shrink-0" />
                    <span>{rec}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'links' && (
            <div className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold text-neutral-950">
                  Internal Linking Opportunities
                </h3>
                {linkActionMsg && (
                  <span className="text-xs font-medium text-emerald-700">
                    {linkActionMsg}
                  </span>
                )}
              </div>
              {report.summaryJson.internalLinkOpportunities.length === 0 ? (
                <p className="text-xs text-neutral-500">
                  No missing obvious app mention links found across analyzed posts.
                </p>
              ) : (
                report.summaryJson.internalLinkOpportunities.map((opp, idx) => {
                  const key = `${opp.fromUrl}->${opp.toUrl}`;
                  const isApplied = appliedLinkKeys.has(key);
                  const canAutoInsert = Boolean(
                    pages.find((p) => p.url.toLowerCase() === opp.fromUrl.toLowerCase() && p.entityId && p.entityType === 'post'),
                  );
                  return (
                    <div key={idx} className="rounded-xl border border-neutral-100 p-3.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <Link2 className="w-4 h-4 text-[#7c3aed] mt-0.5 shrink-0" />
                        <div className="min-w-0">
                          <div className="font-semibold text-neutral-950">
                            Link <span className="font-mono">{opp.fromUrl}</span> →{' '}
                            <span className="font-mono">{opp.toUrl}</span>
                          </div>
                          <p className="text-neutral-600 mt-0.5">{opp.reason}</p>
                        </div>
                      </div>
                      {canAutoInsert && (
                        <button
                          type="button"
                          disabled={applyingLinkIdx === idx || isApplied}
                          onClick={() => void applyOpportunityLink(idx, opp)}
                          className={`self-end sm:self-center shrink-0 px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                            isApplied
                              ? 'bg-emerald-50 border border-emerald-200 text-emerald-700'
                              : 'bg-neutral-950 text-white hover:bg-neutral-800 disabled:opacity-50'
                          }`}
                        >
                          {applyingLinkIdx === idx
                            ? 'Applying...'
                            : isApplied
                              ? 'Applied'
                              : '1-Click Insert'}
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {tab === 'duplicates' && (
            <div className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-4 text-xs">
              {report.summaryJson.duplicateTitles.length === 0 &&
              report.summaryJson.duplicateDescriptions.length === 0 ? (
                <div className="inline-flex items-center gap-2 text-emerald-700">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>All analyzed URLs have unique titles and meta descriptions.</span>
                </div>
              ) : (
                <>
                  {report.summaryJson.duplicateTitles.map((d, i) => (
                    <div key={i} className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                      <div className="font-semibold text-amber-950 inline-flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>Duplicate Title: &ldquo;{d.title}&rdquo;</span>
                      </div>
                      <div className="font-mono text-[11px] text-amber-800 mt-1">
                        {d.urls.join(', ')}
                      </div>
                    </div>
                  ))}
                  {report.summaryJson.duplicateDescriptions.map((d, i) => (
                    <div key={i} className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                      <div className="font-semibold text-amber-950">
                        Duplicate Description: &ldquo;{d.description}&rdquo;
                      </div>
                      <div className="font-mono text-[11px] text-amber-800 mt-1">
                        {d.urls.join(', ')}
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
