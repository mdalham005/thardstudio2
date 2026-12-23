import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Bot,
  DatabaseBackup,
  ExternalLink,
  Eye,
  FileText,
  Lightbulb,
  Loader2,
  Mail,
  RefreshCw,
  Route as RouteIcon,
  SearchCheck,
  ShieldAlert,
  Smartphone,
  Users,
} from 'lucide-react';
import { ShimmerBar } from '../../components/LoadingSkeleton.tsx';
import { useAuth } from '../../lib/authContext.tsx';
import type { BlogPost, ContactMessage } from '../../types/cms.ts';

interface DashboardData {
  counts: {
    totalPosts: number;
    publishedPosts: number;
    totalMessages: number;
    unreadMessages: number;
    totalVisits: number;
    totalApps: number;
    totalMedia: number;
    totalBetaSubscribers?: number;
    totalRedirects?: number;
  };
  recentMessages: ContactMessage[];
  recentPosts: BlogPost[];
}

export function AdminOverview({
  onNavigate,
}: {
  onNavigate: (tab: string) => void;
}) {
  const { authFetch, user } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exportingBackup, setExportingBackup] = useState(false);

  const handleBackupExport = async () => {
    setExportingBackup(true);
    try {
      const res = await authFetch('/api/admin/backup/export');
      if (!res.ok) throw new Error('Failed to export site backup');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `thard-studio-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Backup export failed');
    } finally {
      setExportingBackup(false);
    }
  };

  const loadOverview = useCallback(() => {
    setLoading(true);
    setError(null);
    authFetch('/api/admin/dashboard')
      .then(async (res) => {
        if (!res.ok) throw new Error('Failed to load overview');
        return (await res.json()) as DashboardData;
      })
      .then((payload) => {
        setData(payload);
        if (typeof payload.counts?.unreadMessages === 'number') {
          window.dispatchEvent(
            new CustomEvent('thard-messages-updated', {
              detail: { unreadCount: payload.counts.unreadMessages },
            }),
          );
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Load error'))
      .finally(() => setLoading(false));
  }, [authFetch]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  if (loading) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Loading dashboard overview">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="skeleton-card rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <ShimmerBar className="h-3.5 w-24 rounded-md" />
                <ShimmerBar className="w-8 h-8 rounded-lg" />
              </div>
              <ShimmerBar className="h-7 w-16 rounded-lg" />
              <ShimmerBar className="h-3 w-24 rounded-md" />
            </div>
          ))}
        </div>
        <div className="skeleton-card rounded-2xl p-5 space-y-4">
          <ShimmerBar className="h-5 w-40 rounded-md" />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <ShimmerBar className="h-24 rounded-xl" />
            <ShimmerBar className="h-24 rounded-xl" />
            <ShimmerBar className="h-24 rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 flex flex-wrap items-center justify-between gap-4 text-sm text-red-700">
        <span>{error || 'Unable to load dashboard metrics.'}</span>
        <button
          type="button"
          onClick={loadOverview}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-red-200 text-xs font-semibold text-red-700 hover:bg-red-100/60 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  const metrics = [
    {
      label: 'Blog Posts',
      value: data.counts.totalPosts,
      sub: `${data.counts.publishedPosts} published`,
      icon: FileText,
      tab: 'blog',
    },
    {
      label: 'Contact Messages',
      value: data.counts.totalMessages,
      sub: `${data.counts.unreadMessages} unread`,
      icon: Mail,
      tab: 'messages',
    },
    {
      label: 'Page Visits',
      value: data.counts.totalVisits,
      sub: user?.role === 'admin' ? 'View full statistics' : 'Recorded public views',
      icon: Eye,
      tab: 'statistics',
    },
    {
      label: 'Studio Apps',
      value: data.counts.totalApps,
      sub: `${data.counts.totalMedia} media assets`,
      icon: Smartphone,
      tab: 'apps',
    },
  ];

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between gap-4">
        <p className="text-xs text-neutral-500">
          Live snapshot across posts, messages, studio apps, and traffic.
        </p>
        <button
          type="button"
          onClick={loadOverview}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {metrics.map((m) => {
          const Icon = m.icon;
          const clickable =
            user?.role === 'admin' || m.tab === 'blog' || m.tab === 'overview';
          return (
            <button
              key={m.label}
              type="button"
              disabled={!clickable}
              onClick={() => clickable && onNavigate(m.tab)}
              className="text-left rounded-2xl border border-neutral-200 bg-white p-5 hover:border-neutral-300 transition-colors cursor-pointer disabled:cursor-default"
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-medium text-neutral-500">{m.label}</span>
                <Icon className="w-4 h-4 text-neutral-400" />
              </div>
              <div className="font-display text-3xl font-bold text-neutral-950 tabular-nums">
                {m.value}
              </div>
              <div className="mt-1 text-xs text-neutral-500">{m.sub}</div>
            </button>
          );
        })}
      </div>

      {/* AI Operations & SEO Command Center Shortcuts */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <Bot className="w-4 h-4 text-[#7c3aed]" />
            <h2 className="font-display text-sm font-bold text-neutral-950">
              AI SEO, Content &amp; Health Command Center
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('ai-dashboard')}
            className="text-xs font-semibold text-[#7c3aed] hover:underline cursor-pointer"
          >
            Open AI Dashboard →
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <button
            type="button"
            onClick={() => onNavigate('ai-seo-growth')}
            className="flex items-center gap-2.5 p-3 rounded-xl border border-neutral-200 hover:bg-neutral-50 text-left cursor-pointer"
          >
            <SearchCheck className="w-4 h-4 text-[#7c3aed] shrink-0" />
            <span className="font-semibold text-neutral-800">AI SEO &amp; Growth</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('ai-content-studio')}
            className="flex items-center gap-2.5 p-3 rounded-xl border border-neutral-200 hover:bg-neutral-50 text-left cursor-pointer"
          >
            <Lightbulb className="w-4 h-4 text-[#f58a4f] shrink-0" />
            <span className="font-semibold text-neutral-800">AI Content Studio</span>
          </button>
          {user?.role === 'admin' && (
            <>
              <button
                type="button"
                onClick={() => onNavigate('ai-system')}
                className="flex items-center gap-2.5 p-3 rounded-xl border border-neutral-200 hover:bg-neutral-50 text-left cursor-pointer"
              >
                <Activity className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="font-semibold text-neutral-800">AI System &amp; API</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('ai-health-security')}
                className="flex items-center gap-2.5 p-3 rounded-xl border border-neutral-200 hover:bg-neutral-50 text-left cursor-pointer"
              >
                <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
                <span className="font-semibold text-neutral-800">Health &amp; Security</span>
              </button>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Posts */}
        <div className="rounded-2xl border border-neutral-200 bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-100 flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-neutral-950">
              Recent Blog Posts
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('blog')}
              className="text-xs font-semibold text-[#7c3aed] hover:underline cursor-pointer"
            >
              Manage posts
            </button>
          </div>
          <div className="divide-y divide-neutral-100">
            {data.recentPosts.length === 0 ? (
              <div className="px-5 py-8 text-center text-xs text-neutral-500">
                No blog posts yet.
              </div>
            ) : (
              data.recentPosts.map((post) => (
                <div key={post.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-neutral-950 truncate">
                      {post.title}
                    </div>
                    <div className="text-xs text-neutral-500">
                      {post.category} · {post.status}
                    </div>
                  </div>
                  <span className="font-mono text-xs text-neutral-400 shrink-0 tabular-nums">
                    {new Date(post.updatedAt).toLocaleDateString()}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recent Contact Messages */}
        {user?.role === 'admin' && (
          <div className="rounded-2xl border border-neutral-200 bg-white overflow-hidden">
            <div className="px-5 py-4 border-b border-neutral-100 flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-neutral-950">
                Recent Messages
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('messages')}
                className="text-xs font-semibold text-[#7c3aed] hover:underline cursor-pointer"
              >
                View inbox
              </button>
            </div>
            <div className="divide-y divide-neutral-100">
              {data.recentMessages.length === 0 ? (
                <div className="px-5 py-8 text-center text-xs text-neutral-500">
                  No messages yet.
                </div>
              ) : (
                data.recentMessages.map((msg) => (
                  <div key={msg.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-neutral-950 truncate">
                        {msg.subject}
                      </div>
                      <div className="text-xs text-neutral-500 truncate">
                        {msg.name} · {msg.email}
                      </div>
                    </div>
                    <span className="text-xs font-medium text-neutral-500 shrink-0">
                      {msg.isRead ? 'Read' : 'Unread'}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* Growth & Production Tools (Admin only) */}
      {user?.role === 'admin' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 grid grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => onNavigate('growth')}
              className="text-left rounded-2xl border border-neutral-200 bg-white p-5 hover:border-neutral-300 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-medium text-neutral-500">Beta Waitlist</span>
                <Users className="w-4 h-4 text-[#7c3aed]" />
              </div>
              <div className="font-display text-2xl font-bold text-neutral-950 tabular-nums">
                {data.counts.totalBetaSubscribers ?? 0}
              </div>
              <div className="mt-1 text-xs text-neutral-500">Manage &amp; export CSV</div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('growth')}
              className="text-left rounded-2xl border border-neutral-200 bg-white p-5 hover:border-neutral-300 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-medium text-neutral-500">URL Redirects</span>
                <RouteIcon className="w-4 h-4 text-[#f58a4f]" />
              </div>
              <div className="font-display text-2xl font-bold text-neutral-950 tabular-nums">
                {data.counts.totalRedirects ?? 0}
              </div>
              <div className="mt-1 text-xs text-neutral-500">Active 301/302 rules</div>
            </button>
          </div>

          <div className="lg:col-span-7 rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-sm font-bold text-neutral-950">
                  Production Tools &amp; Site Backup
                </h2>
                <p className="text-xs text-neutral-500 mt-1">
                  Download a complete JSON snapshot of all apps, pages, posts, waitlist signups, redirects, and site settings.
                </p>
              </div>
              <button
                type="button"
                disabled={exportingBackup}
                onClick={handleBackupExport}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                {exportingBackup ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <DatabaseBackup className="w-3.5 h-3.5" />
                )}
                <span>Download Full JSON Backup</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-neutral-100 text-xs font-semibold">
              <a
                href="/sitemap.xml"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-neutral-600 hover:text-[#7c3aed]"
              >
                <span>/sitemap.xml</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              <a
                href="/rss.xml"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-neutral-600 hover:text-[#7c3aed]"
              >
                <span>/rss.xml</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              <a
                href="/app-ads.txt"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-neutral-600 hover:text-[#7c3aed]"
              >
                <span>/app-ads.txt</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              <a
                href="/ads.txt"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-neutral-600 hover:text-[#7c3aed]"
              >
                <span>/ads.txt</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              <a
                href="/robots.txt"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-neutral-600 hover:text-[#7c3aed]"
              >
                <span>/robots.txt</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              <a
                href="/changelog"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-neutral-600 hover:text-[#7c3aed]"
              >
                <span>/changelog</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              <a
                href="/about"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-neutral-600 hover:text-[#7c3aed]"
              >
                <span>/about</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              <a
                href="/llms.txt"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-neutral-600 hover:text-[#7c3aed]"
              >
                <span>/llms.txt</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
