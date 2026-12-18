import { useEffect, useState } from 'react';
import { Eye, FileText, Mail, Smartphone } from 'lucide-react';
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

  useEffect(() => {
    setLoading(true);
    authFetch('/api/admin/dashboard')
      .then(async (res) => {
        if (!res.ok) throw new Error('Failed to load overview');
        return (await res.json()) as DashboardData;
      })
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Load error'))
      .finally(() => setLoading(false));
  }, [authFetch]);

  if (loading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-28 rounded-2xl bg-neutral-100" />
        ))}
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
        {error || 'Unable to load dashboard metrics.'}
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
      sub: 'Recorded public views',
      icon: Eye,
      tab: 'overview',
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
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {metrics.map((m) => {
          const Icon = m.icon;
          const clickable = user?.role === 'admin' || m.tab === 'blog' || m.tab === 'overview';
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
            {data.recentPosts.map((post) => (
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
            ))}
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
    </div>
  );
}
