import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Loader2, Sparkles } from 'lucide-react';
import { ShimmerBar } from '../../../components/LoadingSkeleton.tsx';
import { useAuth } from '../../../lib/authContext.tsx';
import type { BlogPost } from '../../../types/cms.ts';

interface OptimizationDiff {
  postId: number;
  title: string;
  slug: string;
  current: {
    seoTitle: string;
    metaTitle: string;
    seoDescription: string;
    focusKeyword: string;
    coverAlt: string;
    tags: string[];
    faqsCount: number;
    wordCount: number;
    missingImageAltCount: number;
  };
  suggested: {
    seoTitle: string;
    metaTitle: string;
    metaDescription: string;
    slug: string;
    focusKeyword: string;
    secondaryKeywords: string[];
    tags: string[];
    coverAlt: string;
    faqs: Array<{ question: string; answer: string }>;
    internalLinks: Array<{ title: string; url: string; reason: string }>;
  };
  recommendations: string[];
}

export function AiPostOptimizerPanel() {
  const { authFetch } = useAuth();
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [selectedPostId, setSelectedPostId] = useState<number | ''>('');
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [applying, setApplying] = useState(false);
  const [diff, setDiff] = useState<OptimizationDiff | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedFields, setSelectedFields] = useState({
    seoTitle: true,
    metaTitle: true,
    seoDescription: true,
    focusKeyword: true,
    coverAlt: true,
    tags: true,
    faqs: true,
  });

  const loadPosts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/admin/blog');
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        throw new Error(errBody?.error || 'Failed to load blog posts');
      }
      const d = await res.json();
      const list: BlogPost[] = Array.isArray(d) ? d : Array.isArray(d.posts) ? d.posts : [];
      setPosts(list);
      setSelectedPostId((prev) => (prev === '' && list.length > 0 ? list[0].id : prev));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load blog posts');
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void loadPosts();
  }, [loadPosts]);

  const analyze = async () => {
    if (!selectedPostId) return;
    setAnalyzing(true);
    setError(null);
    setNotice(null);
    try {
      const res = await authFetch('/api/admin/ai/seo/optimize-post', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ postId: Number(selectedPostId), useAi: true }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Analysis failed');
      setDiff(d);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to analyze post');
    } finally {
      setAnalyzing(false);
    }
  };

  const applySelected = async () => {
    if (!diff) return;
    setApplying(true);
    setError(null);
    setNotice(null);
    try {
      const res = await authFetch('/api/admin/ai/seo/apply-optimization', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          postId: diff.postId,
          approved: true,
          applyFields: selectedFields,
          suggested: diff.suggested,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Apply failed');
      setNotice('Approved SEO improvements applied to this post. Existing content was preserved.');
      await analyze();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Apply failed');
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-lg font-bold text-neutral-950">
          Optimize Existing Blog Post
        </h2>
        <p className="text-xs text-neutral-500 mt-0.5">
          Compare current vs suggested SEO metadata, tags, cover alt text, and FAQ schema side by side. Changes are never applied without your approval.
        </p>
      </div>

      <div className="rounded-2xl border border-neutral-200 bg-white p-5 flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-[240px]">
          <label className="block text-xs font-semibold text-neutral-700 mb-1">
            Select Blog Post
          </label>
          {loading ? (
            <ShimmerBar className="h-10 rounded-xl" />
          ) : (
            <select
              value={selectedPostId}
              onChange={(e) => {
                setSelectedPostId(e.target.value ? Number(e.target.value) : '');
                setDiff(null);
                setNotice(null);
              }}
              className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 bg-white text-sm"
            >
              <option value="">Choose a post...</option>
              {posts.map((p) => (
                <option key={p.id} value={p.id}>
                  [{p.status}] {p.title}
                </option>
              ))}
            </select>
          )}
        </div>
        <button
          type="button"
          disabled={!selectedPostId || analyzing}
          onClick={() => void analyze()}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
        >
          {analyzing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
          <span>{analyzing ? 'Analyzing...' : 'Generate Side-by-Side Diff'}</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {diff && (
        <div className="space-y-4">
          {diff.recommendations.length > 0 && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 space-y-1.5">
              <div className="text-xs font-bold text-amber-900">
                Actionable Findings ({diff.current.wordCount} visible words · {diff.current.missingImageAltCount} missing inline image alt)
              </div>
              <ul className="list-disc pl-5 text-xs text-amber-800 space-y-1">
                {diff.recommendations.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="rounded-2xl border border-neutral-200 bg-white overflow-hidden">
            <div className="px-5 py-3 bg-neutral-50 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-bold text-neutral-900">
                Review Proposed Changes — Check the fields you approve
              </span>
              <button
                type="button"
                disabled={applying}
                onClick={() => void applySelected()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
              >
                {applying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                <span>{applying ? 'Applying...' : 'Apply Selected Approved Changes'}</span>
              </button>
            </div>

            <div className="divide-y divide-neutral-100 text-xs">
              {([
                {
                  key: 'seoTitle',
                  label: 'SEO Title',
                  current: diff.current.seoTitle || '(empty)',
                  suggested: diff.suggested.seoTitle,
                },
                {
                  key: 'metaTitle',
                  label: 'Meta Title',
                  current: diff.current.metaTitle || '(empty)',
                  suggested: diff.suggested.metaTitle,
                },
                {
                  key: 'seoDescription',
                  label: 'Meta Description',
                  current: diff.current.seoDescription || '(empty)',
                  suggested: diff.suggested.metaDescription,
                },
                {
                  key: 'focusKeyword',
                  label: 'Focus Keyword',
                  current: diff.current.focusKeyword || '(empty)',
                  suggested: diff.suggested.focusKeyword,
                },
                {
                  key: 'coverAlt',
                  label: 'Cover Image Alt Text',
                  current: diff.current.coverAlt || '(empty)',
                  suggested: diff.suggested.coverAlt,
                },
                {
                  key: 'tags',
                  label: 'SEO Tags',
                  current: diff.current.tags.join(', ') || '(none)',
                  suggested: diff.suggested.tags.join(', '),
                },
                {
                  key: 'faqs',
                  label: 'FAQ Schema Entries',
                  current: `${diff.current.faqsCount} existing item(s)`,
                  suggested: `${diff.suggested.faqs.length} item(s): ${diff.suggested.faqs.map((f) => f.question).join(' | ')}`,
                },
              ] as const).map((row) => (
                <label
                  key={row.key}
                  className="grid grid-cols-1 md:grid-cols-12 gap-3 px-5 py-3.5 hover:bg-neutral-50/70 cursor-pointer items-start"
                >
                  <div className="md:col-span-3 flex items-center gap-2 font-semibold text-neutral-900">
                    <input
                      type="checkbox"
                      checked={selectedFields[row.key]}
                      onChange={(e) =>
                        setSelectedFields((prev) => ({ ...prev, [row.key]: e.target.checked }))
                      }
                      className="accent-[#7c3aed]"
                    />
                    <span>{row.label}</span>
                  </div>
                  <div className="md:col-span-4 rounded-lg bg-neutral-50 border border-neutral-200 px-3 py-2 text-neutral-600">
                    <div className="text-[10px] uppercase font-bold text-neutral-400 mb-0.5">Current</div>
                    <div>{row.current}</div>
                  </div>
                  <div className="md:col-span-5 rounded-lg bg-emerald-50/60 border border-emerald-200 px-3 py-2 text-emerald-950">
                    <div className="text-[10px] uppercase font-bold text-emerald-700 mb-0.5">Suggested</div>
                    <div>{row.suggested}</div>
                  </div>
                </label>
              ))}
            </div>
          </div>

          {diff.suggested.internalLinks.length > 0 && (
            <div className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-2">
              <div className="text-xs font-bold text-neutral-900">Recommended Internal Links</div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                {diff.suggested.internalLinks.map((lnk) => (
                  <div key={lnk.url} className="rounded-xl bg-neutral-50 border border-neutral-200 p-3">
                    <div className="font-semibold text-neutral-900">{lnk.title}</div>
                    <div className="font-mono text-[11px] text-[#7c3aed]">{lnk.url}</div>
                    <div className="text-neutral-500 mt-0.5">{lnk.reason}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
