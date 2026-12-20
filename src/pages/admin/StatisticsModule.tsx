import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Globe2,
  Loader2,
  Mail,
  MonitorSmartphone,
  MousePointerClick,
  Plus,
  RefreshCw,
  Search,
  ShieldBan,
  Smartphone,
  Store,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { DynamicIcon } from '../../components/Icons.tsx';
import { useAuth } from '../../lib/authContext.tsx';

type RangeKey = '7d' | '30d' | '90d' | 'all';
type ChartMetric = 'visits' | 'downloads' | 'messages' | 'posts' | 'waitlist';
type ChartMode = 'single' | 'compare';

interface TimelinePoint {
  key: string;
  label: string;
  visits: number;
  downloads: number;
  messages: number;
  posts: number;
  waitlist: number;
}

interface TopPage {
  path: string;
  views: number;
  sharePct: number;
}

interface TopApp {
  id: number;
  name: string;
  slug: string;
  category: string;
  iconUrl: string | null;
  iconKey: string | null;
  accentColor: string;
  visible: boolean;
  views: number;
  downloads: number;
  conversionPct: number;
  sharePct: number;
}

interface BreakdownItem {
  label: string;
  count: number;
  sharePct: number;
}

interface TopStore {
  store: string;
  storeKey: string;
  count: number;
  sharePct: number;
}

interface TopPost {
  id: number;
  title: string;
  slug: string;
  category: string;
  status: string;
  parentSlug: string | null;
  views: number;
  sharePct: number;
}

interface RecentMessage {
  id: number;
  name: string;
  email: string;
  subject: string;
  isRead: boolean;
  createdAt: string;
}

interface StatisticsResponse {
  range: RangeKey;
  periodLabel: string;
  generatedAt: string;
  currentAdminIp: string;
  adminIps: string[];
  excludedAdminVisits: number;
  today: {
    visits: number;
    downloads: number;
    messages: number;
    waitlist: number;
    unreadInbox: number;
  };
  summary: {
    visits: {
      total: number;
      previous: number;
      uniqueVisitors: number;
      excludedAdminVisits: number;
    };
    downloads: {
      total: number;
      previous: number;
      uniqueDownloaders: number;
      conversionRatePct: number;
    };
    blog: {
      total: number;
      published: number;
      draft: number;
      scheduled: number;
      createdInPeriod: number;
      viewsInPeriod: number;
      previousViewsInPeriod: number;
    };
    messages: {
      totalInPeriod: number;
      unreadInPeriod: number;
      readInPeriod: number;
      previousInPeriod: number;
      lifetimeTotal: number;
      lifetimeUnread: number;
    };
    apps: {
      total: number;
      visible: number;
      hidden: number;
      featuredInHero: number;
      viewsInPeriod: number;
      previousViewsInPeriod: number;
      privacyPublished: number;
      deletionPublished: number;
      upcomingTotal: number;
      waitlistInPeriod: number;
      previousWaitlistInPeriod: number;
      waitlistLifetime: number;
    };
  };
  dayOfWeek: { day: string; count: number }[];
  peakHour: { hour: number; label: string; count: number };
  timeline: TimelinePoint[];
  topPages: TopPage[];
  topApps: TopApp[];
  topStores: TopStore[];
  topPosts: TopPost[];
  topReferrers: { source: string; count: number; sharePct: number }[];
  devices: BreakdownItem[];
  browsers: BreakdownItem[];
  countries: BreakdownItem[];
  blogCategories: { category: string; count: number }[];
  recentMessages: RecentMessage[];
}

const RANGE_OPTIONS: { id: RangeKey; label: string; short: string }[] = [
  { id: '7d', label: 'Last 7 days', short: '7 Days' },
  { id: '30d', label: 'Last 30 days', short: '30 Days' },
  { id: '90d', label: 'Last 90 days', short: '90 Days' },
  { id: 'all', label: 'Lifetime', short: 'Lifetime' },
];

const CHART_METRICS: {
  id: ChartMetric;
  label: string;
  barClass: string;
  hoverClass: string;
  dotClass: string;
}[] = [
  {
    id: 'visits',
    label: 'Visits',
    barClass: 'bg-[#7c3aed]',
    hoverClass: 'bg-[#6d28d9]',
    dotClass: 'bg-[#7c3aed]',
  },
  {
    id: 'downloads',
    label: 'Downloads',
    barClass: 'bg-sky-600',
    hoverClass: 'bg-sky-700',
    dotClass: 'bg-sky-600',
  },
  {
    id: 'messages',
    label: 'Messages',
    barClass: 'bg-[#f58a4f]',
    hoverClass: 'bg-[#ea6d28]',
    dotClass: 'bg-[#f58a4f]',
  },
  {
    id: 'posts',
    label: 'Posts',
    barClass: 'bg-neutral-900',
    hoverClass: 'bg-neutral-950',
    dotClass: 'bg-neutral-900',
  },
  {
    id: 'waitlist',
    label: 'Waitlist',
    barClass: 'bg-emerald-600',
    hoverClass: 'bg-emerald-700',
    dotClass: 'bg-emerald-600',
  },
];

function computeDelta(current: number, previous: number): { pct: number; up: boolean } | null {
  if (previous === 0) {
    if (current === 0) return null;
    return { pct: 100, up: true };
  }
  const diff = ((current - previous) / previous) * 100;
  return { pct: Math.abs(Math.round(diff)), up: diff >= 0 };
}

function csvSafeCell(value: string | number): string {
  const raw = String(value ?? '');
  const trimmed = raw.replace(/\r?\n/g, ' ');
  const neutralized = /^[=+\-@\t\r]/.test(trimmed) ? `'${trimmed}` : trimmed;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

function formatAxisTick(value: number): string {
  if (value >= 1000) return `${(value / 1000).toFixed(value >= 10000 ? 0 : 1)}k`;
  return String(Math.round(value));
}

function DeltaBadge({ delta }: { delta: { pct: number; up: boolean } | null }) {
  if (!delta) return null;
  return (
    <span
      className={`inline-flex items-center gap-0.5 text-xs font-semibold tabular-nums ${
        delta.up ? 'text-emerald-600' : 'text-rose-600'
      }`}
    >
      {delta.up ? (
        <ArrowUpRight className="w-3.5 h-3.5" />
      ) : (
        <ArrowDownRight className="w-3.5 h-3.5" />
      )}
      {delta.pct}%
    </span>
  );
}

export function StatisticsModule({
  onNavigate,
}: {
  onNavigate?: (tab: string) => void;
}) {
  const { authFetch } = useAuth();
  const [range, setRange] = useState<RangeKey>('30d');
  const [metric, setMetric] = useState<ChartMetric>('visits');
  const [chartMode, setChartMode] = useState<ChartMode>('single');
  const [autoRefresh, setAutoRefresh] = useState(false);

  const [data, setData] = useState<StatisticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const [appSearch, setAppSearch] = useState('');
  const [postSearch, setPostSearch] = useState('');

  const [ipPanelOpen, setIpPanelOpen] = useState(false);
  const [newIpInput, setNewIpInput] = useState('');
  const [ipBusy, setIpBusy] = useState(false);
  const [ipFeedback, setIpFeedback] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);
  const [copiedIp, setCopiedIp] = useState<string | null>(null);
  const [confirmPurge, setConfirmPurge] = useState(false);
  const copyIpTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyIpTimerRef.current !== null) {
        window.clearTimeout(copyIpTimerRef.current);
      }
    };
  }, []);

  const loadStats = useCallback(
    async (selectedRange: RangeKey, isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await authFetch(`/api/admin/statistics?range=${selectedRange}`);
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          throw new Error(body?.error || 'Failed to load statistics');
        }
        const json = (await res.json()) as StatisticsResponse;
        setData(json);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load statistics');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [authFetch],
  );

  useEffect(() => {
    loadStats(range);
    setHoveredIdx(null);
    setConfirmPurge(false);
  }, [range, loadStats]);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = window.setInterval(() => {
      loadStats(range, true);
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [autoRefresh, range, loadStats]);

  const handleAddIp = async (ipValue?: string) => {
    const target = (ipValue ?? newIpInput).trim();
    if (!target && !data?.currentAdminIp) return;
    setIpBusy(true);
    setIpFeedback(null);
    try {
      const res = await authFetch('/api/admin/statistics/admin-ips', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(target ? { ip: target } : {}),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || 'Could not add IP');
      setNewIpInput('');
      setIpFeedback({ text: 'IP added to exclusion list.', tone: 'ok' });
      await loadStats(range, true);
    } catch (err) {
      setIpFeedback({
        text: err instanceof Error ? err.message : 'Could not add IP',
        tone: 'err',
      });
    } finally {
      setIpBusy(false);
    }
  };

  const handleRemoveIp = async (ipToRemove: string) => {
    setIpBusy(true);
    setIpFeedback(null);
    try {
      const res = await authFetch(
        `/api/admin/statistics/admin-ips?ip=${encodeURIComponent(ipToRemove)}`,
        { method: 'DELETE' },
      );
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || 'Could not remove IP');
      setIpFeedback({ text: 'IP removed from exclusion list.', tone: 'ok' });
      await loadStats(range, true);
    } catch (err) {
      setIpFeedback({
        text: err instanceof Error ? err.message : 'Could not remove IP',
        tone: 'err',
      });
    } finally {
      setIpBusy(false);
    }
  };

  const handlePurgeAdminVisits = async () => {
    setIpBusy(true);
    setIpFeedback(null);
    try {
      const res = await authFetch('/api/admin/statistics/purge-admin-visits', {
        method: 'DELETE',
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || 'Could not purge matching visits');
      setConfirmPurge(false);
      const removed = Number(json?.deletedCount || 0);
      setIpFeedback({
        text:
          removed > 0
            ? `Permanently removed ${removed} matching admin ${removed === 1 ? 'visit' : 'visits'}.`
            : 'No historical admin visits matched your excluded IPs.',
        tone: 'ok',
      });
      await loadStats(range, true);
    } catch (err) {
      setIpFeedback({
        text: err instanceof Error ? err.message : 'Could not purge matching visits',
        tone: 'err',
      });
    } finally {
      setIpBusy(false);
    }
  };

  const handleCopyIp = (ip: string) => {
    if (!navigator.clipboard) return;
    navigator.clipboard
      .writeText(ip)
      .then(() => {
        setCopiedIp(ip);
        if (copyIpTimerRef.current !== null) {
          window.clearTimeout(copyIpTimerRef.current);
        }
        copyIpTimerRef.current = window.setTimeout(() => {
          setCopiedIp((cur) => (cur === ip ? null : cur));
          copyIpTimerRef.current = null;
        }, 1500);
      })
      .catch(() => {});
  };

  const handleExportCsv = () => {
    if (!data) return;
    const rows: (string | number)[][] = [
      ['Report', `Thard Studio Statistics (${data.periodLabel})`],
      ['Generated At', data.generatedAt],
      ['Excluded Admin Visits', data.excludedAdminVisits],
      [''],
      ['Today Pulse', 'Value'],
      ['Visits Today', data.today.visits],
      ['Downloads Today', data.today.downloads ?? 0],
      ['Messages Today', data.today.messages],
      ['Waitlist Today', data.today.waitlist],
      ['Unread Inbox', data.today.unreadInbox],
      [''],
      ['Summary', 'Value', 'Previous Period'],
      ['Site Visits (Filtered)', data.summary.visits.total, data.summary.visits.previous],
      ['Unique Visitors', data.summary.visits.uniqueVisitors, ''],
      ['Download Clicks', data.summary.downloads?.total ?? 0, data.summary.downloads?.previous ?? 0],
      ['Unique Downloaders', data.summary.downloads?.uniqueDownloaders ?? 0, ''],
      ['App View -> Download CTR', `${data.summary.downloads?.conversionRatePct ?? 0}%`, ''],
      ['Blog Views in Period', data.summary.blog.viewsInPeriod, data.summary.blog.previousViewsInPeriod],
      ['Published Posts', data.summary.blog.published, ''],
      ['Total Posts', data.summary.blog.total, ''],
      ['Messages in Period', data.summary.messages.totalInPeriod, data.summary.messages.previousInPeriod],
      ['Unread Messages in Period', data.summary.messages.unreadInPeriod, ''],
      ['Lifetime Messages', data.summary.messages.lifetimeTotal, ''],
      ['App Page Views in Period', data.summary.apps.viewsInPeriod, data.summary.apps.previousViewsInPeriod],
      ['Visible Apps', data.summary.apps.visible, ''],
      ['Total Apps', data.summary.apps.total, ''],
      ['Waitlist Signups in Period', data.summary.apps.waitlistInPeriod, data.summary.apps.previousWaitlistInPeriod],
      [''],
      ['Period', 'Visits', 'Downloads', 'Messages', 'Blog Posts', 'Waitlist'],
      ...data.timeline.map((pt) => [
        pt.label,
        pt.visits,
        pt.downloads ?? 0,
        pt.messages,
        pt.posts,
        pt.waitlist,
      ]),
      [''],
      ['Day of Week', 'Visits'],
      ...data.dayOfWeek.map((d) => [d.day, d.count]),
      [''],
      ['Top Stores', 'Clicks', 'Share %'],
      ...(data.topStores || []).map((s) => [s.store, s.count, `${s.sharePct}%`]),
      [''],
      ['Devices', 'Visits', 'Share %'],
      ...(data.devices || []).map((d) => [d.label, d.count, `${d.sharePct}%`]),
      [''],
      ['Browsers', 'Visits', 'Share %'],
      ...(data.browsers || []).map((b) => [b.label, b.count, `${b.sharePct}%`]),
      [''],
      ['Countries', 'Visits', 'Share %'],
      ...(data.countries || []).map((c) => [c.label, c.count, `${c.sharePct}%`]),
      [''],
      ['Top Pages', 'Views', 'Share %'],
      ...data.topPages.map((p) => [p.path, p.views, `${p.sharePct}%`]),
      [''],
      ['Top Referrers', 'Visits', 'Share %'],
      ...data.topReferrers.map((r) => [r.source, r.count, `${r.sharePct}%`]),
      [''],
      ['Top Apps', 'Category', 'Views', 'Downloads', 'CTR %', 'Share %'],
      ...data.topApps.map((a) => [
        a.name,
        a.category,
        a.views,
        a.downloads ?? 0,
        `${a.conversionPct ?? 0}%`,
        `${a.sharePct}%`,
      ]),
      [''],
      ['Top Blog Posts', 'Category', 'Status', 'Views', 'Share %'],
      ...data.topPosts.map((p) => [p.title, p.category, p.status, p.views, `${p.sharePct}%`]),
    ];

    const csv = rows.map((row) => row.map(csvSafeCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `thard-studio-stats-${data.range}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const activeMetricConfig = useMemo(
    () => CHART_METRICS.find((m) => m.id === metric) || CHART_METRICS[0],
    [metric],
  );

  const chartStats = useMemo(() => {
    const timeline = data?.timeline ?? [];
    const values = timeline.map((pt) => pt[metric]);
    const total = values.reduce((sum, v) => sum + v, 0);
    const max = Math.max(0, ...values);
    const avg = timeline.length > 0 ? total / timeline.length : 0;
    const peakIdx = max > 0 ? values.indexOf(max) : -1;
    const peakLabel = peakIdx >= 0 ? timeline[peakIdx].label : '—';

    const compareMax = Math.max(
      0,
      ...timeline.map((pt) =>
        Math.max(pt.visits, pt.downloads ?? 0, pt.messages, pt.posts, pt.waitlist),
      ),
    );
    const combinedTotal = timeline.reduce(
      (sum, pt) => sum + pt.visits + (pt.downloads ?? 0) + pt.messages + pt.posts + pt.waitlist,
      0,
    );

    return { timeline, total, max, avg, peakLabel, compareMax, combinedTotal };
  }, [data, metric]);

  const activeChartMax = chartMode === 'compare' ? chartStats.compareMax : chartStats.max;

  const showLabelEvery = useMemo(() => {
    const len = chartStats.timeline.length;
    if (len <= 10) return 1;
    if (len <= 18) return 2;
    if (len <= 24) return 3;
    return 5;
  }, [chartStats.timeline.length]);

  const filteredApps = useMemo(() => {
    const list = data?.topApps ?? [];
    const q = appSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        a.slug.toLowerCase().includes(q),
    );
  }, [data, appSearch]);

  const filteredPosts = useMemo(() => {
    const list = data?.topPosts ?? [];
    const q = postSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q),
    );
  }, [data, postSearch]);

  const dayStats = useMemo(() => {
    const list = data?.dayOfWeek ?? [];
    const max = Math.max(0, ...list.map((d) => d.count));
    const best = list.reduce(
      (acc, cur) => (cur.count > acc.count ? cur : acc),
      { day: '—', count: 0 },
    );
    return { list, max, best };
  }, [data]);

  const isLifetime = data?.range === 'all';
  const visitsDelta =
    data && !isLifetime
      ? computeDelta(data.summary.visits.total, data.summary.visits.previous)
      : null;
  const downloadsDelta =
    data && !isLifetime
      ? computeDelta(data.summary.downloads?.total ?? 0, data.summary.downloads?.previous ?? 0)
      : null;
  const blogViewsDelta =
    data && !isLifetime
      ? computeDelta(data.summary.blog.viewsInPeriod, data.summary.blog.previousViewsInPeriod)
      : null;
  const messagesDelta =
    data && !isLifetime
      ? computeDelta(data.summary.messages.totalInPeriod, data.summary.messages.previousInPeriod)
      : null;
  const appViewsDelta =
    data && !isLifetime
      ? computeDelta(data.summary.apps.viewsInPeriod, data.summary.apps.previousViewsInPeriod)
      : null;
  const waitlistDelta =
    data && !isLifetime
      ? computeDelta(
          data.summary.apps.waitlistInPeriod,
          data.summary.apps.previousWaitlistInPeriod,
        )
      : null;

  const currentIpExcluded = Boolean(
    data &&
      data.currentAdminIp &&
      data.currentAdminIp !== 'unknown' &&
      data.adminIps.includes(data.currentAdminIp),
  );

  if (loading && !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-14 rounded-2xl bg-neutral-200/70" />
        <div className="h-14 rounded-2xl bg-neutral-200/50" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-32 rounded-2xl bg-neutral-200/70" />
          ))}
        </div>
        <div className="h-80 rounded-2xl bg-neutral-200/70" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-64 rounded-2xl bg-neutral-200/70" />
          <div className="h-64 rounded-2xl bg-neutral-200/70" />
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="text-sm text-red-700">{error}</div>
        <button
          type="button"
          onClick={() => loadStats(range)}
          className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700 cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!data) return null;

  const maxAppViews = Math.max(1, ...data.topApps.map((a) => a.views));
  const maxPostViews = Math.max(1, ...data.topPosts.map((p) => p.views));
  const maxRefCount = Math.max(1, ...data.topReferrers.map((r) => r.count));
  const totalBlog = Math.max(1, data.summary.blog.total);
  const totalMsgInPeriod = Math.max(1, data.summary.messages.totalInPeriod);

  const tooltipAlignClass = (idx: number, len: number) => {
    if (idx <= 1) return 'left-0';
    if (idx >= len - 2) return 'right-0';
    return 'left-1/2 -translate-x-1/2';
  };

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white border border-neutral-200 rounded-2xl p-4 sm:p-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-base font-bold text-neutral-950">
              Studio Analytics &amp; Insights
            </h2>
            {refreshing && (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#7c3aed]" />
            )}
          </div>
          <p className="text-xs text-neutral-500 mt-0.5">
            Showing <span className="font-semibold text-neutral-800">{data.periodLabel}</span> · Updated{' '}
            <span className="font-mono">
              {new Date(data.generatedAt).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>{' '}
            · Bot traffic &amp; admin self-visits excluded
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Statistics time range"
            className="inline-flex items-center p-1 rounded-xl bg-neutral-100 border border-neutral-200"
          >
            {RANGE_OPTIONS.map((opt) => {
              const active = range === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setRange(opt.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-neutral-950 text-white shadow-xs'
                      : 'text-neutral-600 hover:text-neutral-950'
                  }`}
                >
                  {opt.short}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            title="Auto-refresh every 60 seconds"
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              autoRefresh
                ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                : 'border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>{autoRefresh ? 'Live 60s' : 'Auto'}</span>
          </button>

          <button
            type="button"
            disabled={refreshing}
            onClick={() => loadStats(range, true)}
            title="Refresh statistics"
            aria-label="Refresh statistics"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-50 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Today's Snapshot Strip */}
      <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="rounded-xl border border-neutral-200 bg-white px-4 py-3 flex items-center justify-between gap-2">
          <span className="text-xs text-neutral-500">Visits today</span>
          <span className="font-mono text-sm font-bold text-neutral-950 tabular-nums">
            {data.today.visits.toLocaleString()}
          </span>
        </div>
        <div className="rounded-xl border border-neutral-200 bg-white px-4 py-3 flex items-center justify-between gap-2">
          <span className="text-xs text-neutral-500">Downloads today</span>
          <span className="font-mono text-sm font-bold text-sky-700 tabular-nums">
            {(data.today.downloads ?? 0).toLocaleString()}
          </span>
        </div>
        <div className="rounded-xl border border-neutral-200 bg-white px-4 py-3 flex items-center justify-between gap-2">
          <span className="text-xs text-neutral-500">Messages today</span>
          <span className="font-mono text-sm font-bold text-neutral-950 tabular-nums">
            {data.today.messages.toLocaleString()}
          </span>
        </div>
        <div className="rounded-xl border border-neutral-200 bg-white px-4 py-3 flex items-center justify-between gap-2">
          <span className="text-xs text-neutral-500">Waitlist today</span>
          <span className="font-mono text-sm font-bold text-emerald-700 tabular-nums">
            {data.today.waitlist.toLocaleString()}
          </span>
        </div>
        <button
          type="button"
          onClick={() => onNavigate?.('messages')}
          className="rounded-xl border border-neutral-200 bg-white px-4 py-3 flex items-center justify-between gap-2 hover:border-[#f58a4f]/60 transition-colors cursor-pointer text-left"
        >
          <span className="text-xs text-neutral-500">Unread inbox</span>
          <span
            className={`font-mono text-sm font-bold tabular-nums ${
              data.today.unreadInbox > 0 ? 'text-[#f58a4f]' : 'text-neutral-950'
            }`}
          >
            {data.today.unreadInbox.toLocaleString()}
          </span>
        </button>
      </div>

      {/* Admin IP Exclusion Bar */}
      <div className="rounded-2xl border border-violet-200/80 bg-violet-50/50 overflow-hidden">
        <div className="px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-2.5 min-w-0">
            <ShieldBan className="w-4 h-4 text-[#7c3aed] shrink-0 mt-0.5 sm:mt-0" />
            <div className="text-xs text-neutral-700 leading-relaxed">
              <span className="font-semibold text-neutral-950">Admin self-visit exclusion active:</span>{' '}
              logged-in admin sessions &amp; IP{' '}
              <span className="font-mono font-semibold text-neutral-900">
                {data.currentAdminIp}
              </span>{' '}
              are ignored.{' '}
              <span className="font-semibold text-[#7c3aed]">
                {data.excludedAdminVisits} matching{' '}
                {data.excludedAdminVisits === 1 ? 'visit' : 'visits'} filtered
              </span>{' '}
              in {data.periodLabel.toLowerCase()}.
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setIpPanelOpen((prev) => !prev);
              setIpFeedback(null);
              setConfirmPurge(false);
            }}
            className="text-xs font-semibold text-[#7c3aed] hover:text-[#6d28d9] whitespace-nowrap cursor-pointer"
          >
            {ipPanelOpen ? 'Hide IP list' : `Manage IPs (${data.adminIps.length})`}
          </button>
        </div>

        {ipPanelOpen && (
          <div className="px-4 sm:px-5 pb-4 pt-3 border-t border-violet-200/70 bg-white space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={newIpInput}
                onChange={(e) => setNewIpInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && newIpInput.trim()) handleAddIp();
                }}
                placeholder="Add IPv4 or IPv6 to exclude (e.g. 203.0.113.10)"
                className="w-full sm:w-auto sm:flex-1 sm:min-w-[220px] px-3 py-2 rounded-xl border border-neutral-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/30 focus:border-[#7c3aed]"
              />
              <button
                type="button"
                disabled={ipBusy || !newIpInput.trim()}
                onClick={() => handleAddIp()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 disabled:opacity-40 cursor-pointer"
              >
                {ipBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                <span>Add IP</span>
              </button>
              {!currentIpExcluded && data.currentAdminIp !== 'unknown' && (
                <button
                  type="button"
                  disabled={ipBusy}
                  onClick={() => handleAddIp(data.currentAdminIp)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-violet-200 bg-violet-50 text-[#7c3aed] text-xs font-semibold hover:bg-violet-100 disabled:opacity-40 cursor-pointer"
                >
                  <span>Exclude my IP</span>
                </button>
              )}

              {data.adminIps.length > 0 && !confirmPurge && (
                <button
                  type="button"
                  disabled={ipBusy}
                  onClick={() => setConfirmPurge(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-50 disabled:opacity-40 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                  <span>Purge historical</span>
                </button>
              )}
              {confirmPurge && (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-rose-50 border border-rose-200">
                  <span className="text-[11px] font-medium text-rose-700">Delete old admin visits?</span>
                  <button
                    type="button"
                    disabled={ipBusy}
                    onClick={handlePurgeAdminVisits}
                    className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-semibold hover:bg-rose-700 cursor-pointer disabled:opacity-50"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmPurge(false)}
                    className="px-2 py-1 rounded-lg text-[11px] font-semibold text-neutral-600 hover:bg-white cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>

            {ipFeedback && (
              <div
                className={`text-xs font-medium ${
                  ipFeedback.tone === 'err' ? 'text-rose-600' : 'text-[#7c3aed]'
                }`}
              >
                {ipFeedback.text}
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {data.adminIps.length === 0 ? (
                <span className="text-xs text-neutral-500">No excluded IPs saved yet.</span>
              ) : (
                data.adminIps.map((ip) => (
                  <div
                    key={ip}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-neutral-200 bg-neutral-50 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => handleCopyIp(ip)}
                      title="Copy IP"
                      className="inline-flex items-center gap-1.5 font-mono text-neutral-800 hover:text-[#7c3aed] cursor-pointer"
                    >
                      <span>{ip}</span>
                      {copiedIp === ip ? (
                        <Check className="w-3 h-3 text-emerald-600" />
                      ) : (
                        <Copy className="w-3 h-3 text-neutral-400" />
                      )}
                    </button>
                    {ip === data.currentAdminIp && (
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-[#7c3aed]">
                        You
                      </span>
                    )}
                    <button
                      type="button"
                      disabled={ipBusy}
                      onClick={() => handleRemoveIp(ip)}
                      aria-label={`Remove ${ip}`}
                      className="text-neutral-400 hover:text-rose-600 cursor-pointer disabled:opacity-40"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* Primary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        {/* Site Visits */}
        <div className="rounded-2xl border border-neutral-200 bg-white p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-3">
            <span className="text-xs font-semibold text-neutral-500">Site Visits</span>
            <span className="w-8 h-8 rounded-xl bg-violet-50 text-[#7c3aed] flex items-center justify-center">
              <Eye className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-baseline gap-2.5">
            <span className="font-display text-3xl font-bold text-neutral-950 tabular-nums">
              {data.summary.visits.total.toLocaleString()}
            </span>
            <DeltaBadge delta={visitsDelta} />
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-neutral-500">
            <span>{data.summary.visits.uniqueVisitors.toLocaleString()} unique</span>
            {data.excludedAdminVisits > 0 && (
              <span className="text-neutral-400">-{data.excludedAdminVisits} self</span>
            )}
          </div>
        </div>

        {/* Download Clicks */}
        <div className="rounded-2xl border border-neutral-200 bg-white p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-3">
            <span className="text-xs font-semibold text-neutral-500">Download Clicks</span>
            <span className="w-8 h-8 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
              <MousePointerClick className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-baseline gap-2.5">
            <span className="font-display text-3xl font-bold text-neutral-950 tabular-nums">
              {(data.summary.downloads?.total ?? 0).toLocaleString()}
            </span>
            <DeltaBadge delta={downloadsDelta} />
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-neutral-500">
            <span>{(data.summary.downloads?.uniqueDownloaders ?? 0).toLocaleString()} clickers</span>
            <span className="font-semibold text-sky-700 tabular-nums">
              {data.summary.downloads?.conversionRatePct ?? 0}% CTR
            </span>
          </div>
        </div>

        {/* Blog Views */}
        <div className="rounded-2xl border border-neutral-200 bg-white p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-3">
            <span className="text-xs font-semibold text-neutral-500">Blog Views</span>
            <span className="w-8 h-8 rounded-xl bg-neutral-100 text-neutral-800 flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-baseline gap-2.5">
            <span className="font-display text-3xl font-bold text-neutral-950 tabular-nums">
              {data.summary.blog.viewsInPeriod.toLocaleString()}
            </span>
            <DeltaBadge delta={blogViewsDelta} />
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-neutral-500">
            <span>
              {data.summary.blog.published}/{data.summary.blog.total} published
            </span>
            <span className="text-neutral-400">+{data.summary.blog.createdInPeriod} new</span>
          </div>
        </div>

        {/* Contact Messages */}
        <div className="rounded-2xl border border-neutral-200 bg-white p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-3">
            <span className="text-xs font-semibold text-neutral-500">Contact Messages</span>
            <span className="w-8 h-8 rounded-xl bg-orange-50 text-[#f58a4f] flex items-center justify-center">
              <Mail className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-baseline gap-2.5">
            <span className="font-display text-3xl font-bold text-neutral-950 tabular-nums">
              {data.summary.messages.totalInPeriod.toLocaleString()}
            </span>
            <DeltaBadge delta={messagesDelta} />
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-neutral-500">
            <span
              className={
                data.summary.messages.unreadInPeriod > 0
                  ? 'font-semibold text-[#f58a4f]'
                  : 'text-neutral-500'
              }
            >
              {data.summary.messages.unreadInPeriod} unread
            </span>
            <span className="text-neutral-400">
              {data.summary.messages.lifetimeTotal} lifetime
            </span>
          </div>
        </div>

        {/* App Page Views */}
        <div className="rounded-2xl border border-neutral-200 bg-white p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-3">
            <span className="text-xs font-semibold text-neutral-500">App Page Views</span>
            <span className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Smartphone className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-baseline gap-2.5">
            <span className="font-display text-3xl font-bold text-neutral-950 tabular-nums">
              {data.summary.apps.viewsInPeriod.toLocaleString()}
            </span>
            <DeltaBadge delta={appViewsDelta} />
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-neutral-500">
            <span>
              {data.summary.apps.visible}/{data.summary.apps.total} visible apps
            </span>
            <span className="text-emerald-700 font-medium inline-flex items-center gap-1">
              +{data.summary.apps.waitlistInPeriod} waitlist
              {waitlistDelta && (
                <span className="text-[10px] opacity-80">
                  ({waitlistDelta.up ? '+' : '-'}
                  {waitlistDelta.pct}%)
                </span>
              )}
            </span>
          </div>
        </div>
      </div>

      {/* Interactive Timeline Chart */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 mb-5">
          <div>
            <h3 className="font-display text-sm font-bold text-neutral-950">
              {chartMode === 'compare'
                ? 'Combined Activity Comparison'
                : `Activity Over Time — ${activeMetricConfig.label}`}
            </h3>
            {chartMode === 'compare' ? (
              <p className="text-xs text-neutral-500 mt-0.5">
                Combined events:{' '}
                <span className="font-semibold text-neutral-900 tabular-nums">
                  {chartStats.combinedTotal.toLocaleString()}
                </span>{' '}
                across visits, downloads, messages, blog posts, and waitlist signups
              </p>
            ) : (
              <p className="text-xs text-neutral-500 mt-0.5">
                Total:{' '}
                <span className="font-semibold text-neutral-900 tabular-nums">
                  {chartStats.total.toLocaleString()}
                </span>{' '}
                · Average:{' '}
                <span className="font-semibold text-neutral-900 tabular-nums">
                  {chartStats.avg.toFixed(chartStats.avg >= 10 ? 0 : 1)}
                </span>{' '}
                · Peak:{' '}
                <span className="font-semibold text-neutral-900 tabular-nums">
                  {chartStats.max.toLocaleString()}
                </span>{' '}
                ({chartStats.peakLabel})
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Mode Switch */}
            <div className="inline-flex items-center p-0.5 rounded-lg bg-neutral-100 border border-neutral-200">
              <button
                type="button"
                onClick={() => {
                  setChartMode('single');
                  setHoveredIdx(null);
                }}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                  chartMode === 'single'
                    ? 'bg-white text-neutral-950 shadow-xs'
                    : 'text-neutral-500 hover:text-neutral-900'
                }`}
              >
                Single
              </button>
              <button
                type="button"
                onClick={() => {
                  setChartMode('compare');
                  setHoveredIdx(null);
                }}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                  chartMode === 'compare'
                    ? 'bg-white text-neutral-950 shadow-xs'
                    : 'text-neutral-500 hover:text-neutral-900'
                }`}
              >
                Compare All
              </button>
            </div>

            {chartMode === 'single' && (
              <div className="flex flex-wrap items-center gap-1.5">
                {CHART_METRICS.map((m) => {
                  const active = metric === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setMetric(m.id);
                        setHoveredIdx(null);
                      }}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        active
                          ? 'border-neutral-950 bg-neutral-950 text-white'
                          : 'border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50 hover:text-neutral-950'
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${active ? 'bg-white' : m.dotClass}`}
                      />
                      <span>{m.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Legend when Compare mode */}
        {chartMode === 'compare' && (
          <div className="flex flex-wrap items-center gap-4 mb-3 text-[11px] font-medium text-neutral-600">
            {CHART_METRICS.map((m) => (
              <span key={m.id} className="inline-flex items-center gap-1.5">
                <span className={`w-2.5 h-2.5 rounded-xs ${m.dotClass}`} />
                {m.label}
              </span>
            ))}
          </div>
        )}

        {/* Bar Chart Area with Y-Axis Ticks */}
        <div className="flex gap-2 pt-8 pb-1">
          <div className="w-8 shrink-0 flex flex-col justify-between pb-7 text-right font-mono text-[10px] text-neutral-400 tabular-nums select-none">
            <span>{formatAxisTick(activeChartMax)}</span>
            <span>{formatAxisTick(activeChartMax / 2)}</span>
            <span>0</span>
          </div>

          <div className="relative flex-1 min-w-0">
            <div className="absolute inset-x-0 top-0 bottom-7 flex flex-col justify-between pointer-events-none">
              {[0, 1, 2].map((line) => (
                <div key={line} className="w-full border-t border-dashed border-neutral-100" />
              ))}
            </div>

            {chartStats.timeline.length === 0 ? (
              <div className="h-52 flex items-center justify-center text-xs text-neutral-500">
                No timeline data available for this range.
              </div>
            ) : (
              <div className="relative z-10 flex items-end gap-1 sm:gap-2 h-56">
                {chartStats.timeline.map((pt, idx) => {
                  const isHovered = hoveredIdx === idx;
                  const showLabel =
                    idx % showLabelEvery === 0 || idx === chartStats.timeline.length - 1;
                  const alignCls = tooltipAlignClass(idx, chartStats.timeline.length);

                  return (
                    <div
                      key={pt.key}
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onMouseLeave={() => setHoveredIdx(null)}
                      className="flex-1 min-w-0 flex flex-col items-center justify-end h-full relative"
                    >
                      {isHovered && (
                        <div
                          className={`absolute -top-2 -translate-y-full ${alignCls} z-30 px-2.5 py-1.5 rounded-lg bg-neutral-950 text-white text-[11px] font-medium whitespace-nowrap shadow-lg pointer-events-none tabular-nums`}
                        >
                          <div className="font-semibold mb-0.5">{pt.label}</div>
                          {chartMode === 'compare' ? (
                            <div className="flex items-center gap-2.5 text-[10px]">
                              <span className="text-violet-300">V: {pt.visits}</span>
                              <span className="text-sky-300">D: {pt.downloads ?? 0}</span>
                              <span className="text-orange-300">M: {pt.messages}</span>
                              <span className="text-neutral-300">P: {pt.posts}</span>
                              <span className="text-emerald-300">W: {pt.waitlist}</span>
                            </div>
                          ) : (
                            <div className="font-bold">{(pt[metric] ?? 0).toLocaleString()}</div>
                          )}
                        </div>
                      )}

                      <div className="w-full flex-1 flex items-end justify-center pb-1.5 gap-[2px]">
                        {chartMode === 'compare' ? (
                          CHART_METRICS.map((m) => {
                            const val = pt[m.id];
                            const hPct =
                              activeChartMax > 0
                                ? Math.max(val > 0 ? 5 : 1.5, (val / activeChartMax) * 100)
                                : 1.5;
                            return (
                              <div
                                key={m.id}
                                className={`flex-1 max-w-[10px] rounded-t-xs transition-all duration-150 ${
                                  val === 0
                                    ? 'bg-neutral-100'
                                    : isHovered
                                      ? m.hoverClass
                                      : m.barClass
                                }`}
                                style={{ height: `${hPct}%` }}
                              />
                            );
                          })
                        ) : (
                          <div
                            className={`w-full max-w-[34px] rounded-t-md transition-all duration-150 ${
                              pt[metric] === 0
                                ? isHovered
                                  ? 'bg-neutral-300'
                                  : 'bg-neutral-100'
                                : isHovered
                                  ? activeMetricConfig.hoverClass
                                  : activeMetricConfig.barClass
                            }`}
                            style={{
                              height: `${
                                activeChartMax > 0
                                  ? Math.max(
                                      pt[metric] > 0 ? 6 : 2,
                                      (pt[metric] / activeChartMax) * 100,
                                    )
                                  : 2
                              }%`,
                            }}
                          />
                        )}
                      </div>

                      <span className="h-5 text-[10px] font-medium text-neutral-400 truncate max-w-full leading-5">
                        {showLabel ? pt.label : ''}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Top Apps & Top Blog Posts with Search */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Top Apps */}
        <div className="rounded-2xl border border-neutral-200 bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-100 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-bold text-neutral-950">
                  Apps Performance
                </h3>
                <p className="text-[11px] text-neutral-500">
                  Views per app page in {data.periodLabel.toLowerCase()}
                </p>
              </div>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('apps')}
                  className="text-xs font-semibold text-[#7c3aed] hover:underline cursor-pointer"
                >
                  Manage apps
                </button>
              )}
            </div>
            {data.topApps.length > 4 && (
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={appSearch}
                  onChange={(e) => setAppSearch(e.target.value)}
                  placeholder="Filter apps..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-neutral-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/20 focus:border-[#7c3aed]"
                />
              </div>
            )}
          </div>
          <div className="divide-y divide-neutral-100 max-h-[420px] overflow-y-auto">
            {filteredApps.length === 0 ? (
              <div className="px-5 py-10 text-center text-xs text-neutral-500">
                {data.topApps.length === 0
                  ? 'No apps created yet.'
                  : 'No apps match your search.'}
              </div>
            ) : (
              filteredApps.map((appItem) => {
                const widthPct = Math.round((appItem.views / maxAppViews) * 100);
                return (
                  <div key={appItem.id} className="px-5 py-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {appItem.iconUrl ? (
                          <img
                            src={appItem.iconUrl}
                            alt={appItem.name}
                            className="w-8 h-8 rounded-lg object-cover border border-neutral-200 shrink-0"
                          />
                        ) : (
                          <div
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0"
                            style={{ backgroundColor: appItem.accentColor || '#7c3aed' }}
                          >
                            <DynamicIcon
                              name={appItem.iconKey || 'Smartphone'}
                              className="w-4 h-4"
                            />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-xs font-semibold text-neutral-950 truncate">
                              {appItem.name}
                            </span>
                            {!appItem.visible && (
                              <span className="text-[10px] font-medium text-neutral-400 shrink-0">
                                (Hidden)
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-neutral-500 truncate">
                            {appItem.category}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <div className="text-right font-mono tabular-nums">
                          <div className="text-xs text-neutral-500">
                            <strong className="text-neutral-900">
                              {appItem.views.toLocaleString()}
                            </strong>{' '}
                            <span className="text-[10px]">views</span>
                          </div>
                          <div className="text-[10px] text-sky-700 font-semibold">
                            {(appItem.downloads ?? 0).toLocaleString()} dl · {appItem.conversionPct ?? 0}% CTR
                          </div>
                        </div>
                        <a
                          href={`/apps/${appItem.slug}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open ${appItem.name}`}
                          className="text-neutral-400 hover:text-[#7c3aed]"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </div>
                    <div className="h-1.5 rounded-full bg-neutral-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-all"
                        style={{ width: `${appItem.views > 0 ? Math.max(4, widthPct) : 0}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Top Blog Posts */}
        <div className="rounded-2xl border border-neutral-200 bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-100 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-bold text-neutral-950">
                  Top Blog Posts
                </h3>
                <p className="text-[11px] text-neutral-500">
                  Article reads in {data.periodLabel.toLowerCase()}
                </p>
              </div>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('blog')}
                  className="text-xs font-semibold text-[#7c3aed] hover:underline cursor-pointer"
                >
                  Manage posts
                </button>
              )}
            </div>
            {data.topPosts.length > 4 && (
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={postSearch}
                  onChange={(e) => setPostSearch(e.target.value)}
                  placeholder="Filter posts..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-neutral-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/20 focus:border-[#7c3aed]"
                />
              </div>
            )}
          </div>
          <div className="divide-y divide-neutral-100 max-h-[420px] overflow-y-auto">
            {filteredPosts.length === 0 ? (
              <div className="px-5 py-10 text-center text-xs text-neutral-500">
                {data.topPosts.length === 0
                  ? 'No blog posts created yet.'
                  : 'No posts match your search.'}
              </div>
            ) : (
              filteredPosts.map((post) => {
                const widthPct = Math.round((post.views / maxPostViews) * 100);
                const href = post.parentSlug
                  ? `/${post.parentSlug}/${post.slug}`
                  : `/blog/${post.slug}`;
                return (
                  <div key={post.id} className="px-5 py-3.5 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-neutral-950 truncate">
                          {post.title}
                        </div>
                        <div className="text-[11px] text-neutral-500 capitalize">
                          {post.category} · {post.status}
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="font-mono text-xs text-neutral-500 tabular-nums">
                          <strong className="text-neutral-900">
                            {post.views.toLocaleString()}
                          </strong>{' '}
                          <span className="text-[10px]">({post.sharePct}%)</span>
                        </span>
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open ${post.title}`}
                          className="text-neutral-400 hover:text-[#7c3aed]"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </div>
                    <div className="h-1.5 rounded-full bg-neutral-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#7c3aed] transition-all"
                        style={{ width: `${post.views > 0 ? Math.max(4, widthPct) : 0}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Store Breakdown & Audience Insights */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
        {/* Top Stores */}
        <div className="rounded-2xl border border-neutral-200 bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-100 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Store className="w-4 h-4 text-sky-600" />
              <h3 className="font-display text-sm font-bold text-neutral-950">
                Top Stores
              </h3>
            </div>
            <span className="font-mono text-[11px] font-semibold text-sky-700 tabular-nums">
              {(data.summary.downloads?.total ?? 0).toLocaleString()} clicks
            </span>
          </div>
          <div className="p-5 space-y-3.5">
            {(!data.topStores || data.topStores.length === 0) ? (
              <div className="py-6 text-center space-y-1">
                <div className="text-xs font-medium text-neutral-600">
                  No download clicks tracked yet.
                </div>
                <div className="text-[11px] text-neutral-400">
                  Clicks appear automatically when visitors tap store buttons.
                </div>
              </div>
            ) : (
              data.topStores.slice(0, 6).map((st) => (
                <div key={st.storeKey} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-neutral-800 truncate">{st.store}</span>
                    <span className="font-mono text-neutral-500 tabular-nums shrink-0">
                      <strong className="text-neutral-900">{st.count}</strong> ({st.sharePct}%)
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-neutral-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-sky-600"
                      style={{ width: `${Math.max(4, st.sharePct)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Devices */}
        <div className="rounded-2xl border border-neutral-200 bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-100 flex items-center gap-2">
            <MonitorSmartphone className="w-4 h-4 text-[#7c3aed]" />
            <h3 className="font-display text-sm font-bold text-neutral-950">
              Devices
            </h3>
          </div>
          <div className="p-5 space-y-3.5">
            {(!data.devices || data.devices.length === 0) ? (
              <div className="py-6 text-center text-xs text-neutral-500">
                No device data yet.
              </div>
            ) : (
              data.devices.map((item) => (
                <div key={item.label} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-neutral-800 truncate">{item.label}</span>
                    <span className="font-mono text-neutral-500 tabular-nums shrink-0">
                      <strong className="text-neutral-900">{item.count}</strong> ({item.sharePct}%)
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-neutral-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#7c3aed]"
                      style={{ width: `${Math.max(4, item.sharePct)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Browsers */}
        <div className="rounded-2xl border border-neutral-200 bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-100 flex items-center gap-2">
            <Globe2 className="w-4 h-4 text-emerald-600" />
            <h3 className="font-display text-sm font-bold text-neutral-950">
              Browsers
            </h3>
          </div>
          <div className="p-5 space-y-3.5">
            {(!data.browsers || data.browsers.length === 0) ? (
              <div className="py-6 text-center text-xs text-neutral-500">
                No browser data yet.
              </div>
            ) : (
              data.browsers.slice(0, 6).map((item) => (
                <div key={item.label} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-neutral-800 truncate">{item.label}</span>
                    <span className="font-mono text-neutral-500 tabular-nums shrink-0">
                      <strong className="text-neutral-900">{item.count}</strong> ({item.sharePct}%)
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-neutral-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{ width: `${Math.max(4, item.sharePct)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Countries */}
        <div className="rounded-2xl border border-neutral-200 bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-100 flex items-center gap-2">
            <Globe2 className="w-4 h-4 text-[#f58a4f]" />
            <h3 className="font-display text-sm font-bold text-neutral-950">
              Countries
            </h3>
          </div>
          <div className="p-5 space-y-3.5">
            {(!data.countries || data.countries.length === 0) ? (
              <div className="py-6 text-center text-xs text-neutral-500">
                No country data yet.
              </div>
            ) : (
              data.countries.slice(0, 6).map((item) => (
                <div key={item.label} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-neutral-800 truncate">{item.label}</span>
                    <span className="font-mono text-neutral-500 tabular-nums shrink-0">
                      <strong className="text-neutral-900">{item.count}</strong> ({item.sharePct}%)
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-neutral-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#f58a4f]"
                      style={{ width: `${Math.max(4, item.sharePct)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
            {data.countries &&
              data.countries.length > 0 &&
              data.countries.every((c) => c.label === 'Unknown') && (
                <p className="text-[11px] text-neutral-400 pt-1 leading-snug">
                  Countries populate automatically behind Cloudflare, Vercel, or Cloud CDN geo headers.
                </p>
              )}
          </div>
        </div>
      </div>

      {/* Pages, Referrers, Patterns & Health */}
      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-4 gap-6">
        {/* Most Visited Pages */}
        <div className="rounded-2xl border border-neutral-200 bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-100 flex items-center gap-2">
            <Globe2 className="w-4 h-4 text-[#7c3aed]" />
            <h3 className="font-display text-sm font-bold text-neutral-950">
              Top Pages
            </h3>
          </div>
          <div className="p-5 space-y-3.5">
            {data.topPages.length === 0 ? (
              <div className="py-6 text-center text-xs text-neutral-500">
                No page visits recorded yet.
              </div>
            ) : (
              data.topPages.slice(0, 7).map((pg) => (
                <div key={pg.path} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-neutral-800 truncate">{pg.path}</span>
                    <span className="text-neutral-500 shrink-0 tabular-nums">
                      <strong className="text-neutral-900">{pg.views}</strong> ({pg.sharePct}%)
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-neutral-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-neutral-900"
                      style={{ width: `${Math.max(3, pg.sharePct)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Traffic Sources */}
        <div className="rounded-2xl border border-neutral-200 bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-100 flex items-center gap-2">
            <Users className="w-4 h-4 text-[#f58a4f]" />
            <h3 className="font-display text-sm font-bold text-neutral-950">
              Traffic Sources
            </h3>
          </div>
          <div className="p-5 space-y-3.5">
            {data.topReferrers.length === 0 ? (
              <div className="py-6 text-center text-xs text-neutral-500">
                No referrer data yet.
              </div>
            ) : (
              data.topReferrers.slice(0, 7).map((ref) => {
                const widthPct = Math.round((ref.count / maxRefCount) * 100);
                return (
                  <div key={ref.source} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-neutral-800 truncate">{ref.source}</span>
                      <span className="font-mono text-neutral-500 tabular-nums shrink-0">
                        <strong className="text-neutral-900">{ref.count}</strong> ({ref.sharePct}%)
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-neutral-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#f58a4f]"
                        style={{ width: `${Math.max(4, widthPct)}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Peak Traffic Patterns */}
        <div className="rounded-2xl border border-neutral-200 bg-white overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-neutral-100 flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-[#7c3aed]" />
            <h3 className="font-display text-sm font-bold text-neutral-950">
              Traffic Patterns
            </h3>
          </div>
          <div className="p-5 flex-1 flex flex-col justify-between gap-4">
            <div className="flex items-end gap-1.5 h-28">
              {dayStats.list.map((d) => {
                const pct =
                  dayStats.max > 0 ? Math.max(d.count > 0 ? 10 : 3, (d.count / dayStats.max) * 100) : 3;
                const isPeak = dayStats.max > 0 && d.count === dayStats.max;
                return (
                  <div key={d.day} className="flex-1 flex flex-col items-center justify-end h-full gap-1.5">
                    <span className="font-mono text-[10px] text-neutral-400 tabular-nums">
                      {d.count > 0 ? d.count : ''}
                    </span>
                    <div className="w-full flex-1 flex items-end justify-center">
                      <div
                        className={`w-full max-w-[24px] rounded-t-md ${
                          isPeak
                            ? 'bg-[#7c3aed]'
                            : d.count > 0
                              ? 'bg-violet-300'
                              : 'bg-neutral-100'
                        }`}
                        style={{ height: `${pct}%` }}
                      />
                    </div>
                    <span
                      className={`text-[10px] font-semibold ${
                        isPeak ? 'text-[#7c3aed]' : 'text-neutral-500'
                      }`}
                    >
                      {d.day.slice(0, 2)}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-neutral-100 text-xs">
              <div className="rounded-xl bg-neutral-50 p-2.5">
                <div className="text-[10px] uppercase tracking-wider text-neutral-400 font-semibold">
                  Busiest day
                </div>
                <div className="font-display text-sm font-bold text-neutral-950 mt-0.5">
                  {dayStats.best.count > 0 ? dayStats.best.day : '—'}
                </div>
              </div>
              <div className="rounded-xl bg-neutral-50 p-2.5">
                <div className="text-[10px] uppercase tracking-wider text-neutral-400 font-semibold inline-flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  Peak hour
                </div>
                <div className="font-display text-sm font-bold text-neutral-950 mt-0.5">
                  {data.peakHour.label}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Content & Inbox Health */}
        <div className="rounded-2xl border border-neutral-200 bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-100 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <h3 className="font-display text-sm font-bold text-neutral-950">
              Content Health
            </h3>
          </div>
          <div className="p-5 space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-neutral-900">Blog Status</span>
                <span className="text-neutral-500 tabular-nums">{data.summary.blog.total}</span>
              </div>
              <div className="h-2 rounded-full bg-neutral-100 overflow-hidden flex">
                <div
                  className="bg-emerald-500 h-full"
                  style={{ width: `${(data.summary.blog.published / totalBlog) * 100}%` }}
                />
                <div
                  className="bg-amber-400 h-full"
                  style={{ width: `${(data.summary.blog.scheduled / totalBlog) * 100}%` }}
                />
                <div
                  className="bg-neutral-300 h-full"
                  style={{ width: `${(data.summary.blog.draft / totalBlog) * 100}%` }}
                />
              </div>
              <div className="flex flex-wrap gap-x-2.5 gap-y-0.5 text-[11px] text-neutral-500">
                <span>Pub: <strong className="text-neutral-800">{data.summary.blog.published}</strong></span>
                <span>Sched: <strong className="text-neutral-800">{data.summary.blog.scheduled}</strong></span>
                <span>Draft: <strong className="text-neutral-800">{data.summary.blog.draft}</strong></span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-neutral-900">Inbox ({data.range === 'all' ? 'All' : data.range})</span>
                <span className="text-neutral-500 tabular-nums">
                  {data.summary.messages.totalInPeriod}
                </span>
              </div>
              <div className="h-2 rounded-full bg-neutral-100 overflow-hidden flex">
                <div
                  className="bg-emerald-500 h-full"
                  style={{
                    width: `${(data.summary.messages.readInPeriod / totalMsgInPeriod) * 100}%`,
                  }}
                />
                <div
                  className="bg-[#f58a4f] h-full"
                  style={{
                    width: `${(data.summary.messages.unreadInPeriod / totalMsgInPeriod) * 100}%`,
                  }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-neutral-500">
                <span>Read: <strong className="text-neutral-800">{data.summary.messages.readInPeriod}</strong></span>
                <span>Unread: <strong className="text-[#f58a4f]">{data.summary.messages.unreadInPeriod}</strong></span>
              </div>
            </div>

            <div className="pt-3 border-t border-neutral-100 grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl bg-neutral-50 p-2.5">
                <div className="text-[10px] text-neutral-500">Privacy Pages</div>
                <div className="font-display text-base font-bold text-neutral-950 tabular-nums mt-0.5">
                  {data.summary.apps.privacyPublished}/{data.summary.apps.total}
                </div>
              </div>
              <div className="rounded-xl bg-neutral-50 p-2.5">
                <div className="text-[10px] text-neutral-500">Deletion Pages</div>
                <div className="font-display text-base font-bold text-neutral-950 tabular-nums mt-0.5">
                  {data.summary.apps.deletionPublished}/{data.summary.apps.total}
                </div>
              </div>
              <div className="rounded-xl bg-neutral-50 p-2.5">
                <div className="text-[10px] text-neutral-500">Upcoming</div>
                <div className="font-display text-base font-bold text-neutral-950 tabular-nums mt-0.5">
                  {data.summary.apps.upcomingTotal}
                </div>
              </div>
              <div className="rounded-xl bg-neutral-50 p-2.5">
                <div className="text-[10px] text-neutral-500">Waitlist All</div>
                <div className="font-display text-base font-bold text-neutral-950 tabular-nums mt-0.5">
                  {data.summary.apps.waitlistLifetime}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Blog Categories + Recent Contact Messages */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 rounded-2xl border border-neutral-200 bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-100">
            <h3 className="font-display text-sm font-bold text-neutral-950">
              Blog Categories
            </h3>
            <p className="text-[11px] text-neutral-500">Distribution of all articles</p>
          </div>
          <div className="p-5 space-y-3">
            {data.blogCategories.length === 0 ? (
              <div className="py-6 text-center text-xs text-neutral-500">No categories yet.</div>
            ) : (
              data.blogCategories.map((cat) => {
                const pct = Math.round((cat.count / totalBlog) * 100);
                return (
                  <div key={cat.category} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-neutral-800 truncate">{cat.category}</span>
                      <span className="font-mono text-neutral-500 tabular-nums">
                        <strong className="text-neutral-900">{cat.count}</strong> ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-neutral-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#7c3aed]"
                        style={{ width: `${Math.max(4, pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="lg:col-span-8 rounded-2xl border border-neutral-200 bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-100 flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-neutral-950">
                Recent Contact Messages
              </h3>
              <p className="text-[11px] text-neutral-500">
                {data.summary.messages.lifetimeUnread} unread across{' '}
                {data.summary.messages.lifetimeTotal} lifetime messages
              </p>
            </div>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('messages')}
                className="text-xs font-semibold text-[#7c3aed] hover:underline cursor-pointer"
              >
                Open inbox
              </button>
            )}
          </div>
          <div className="divide-y divide-neutral-100">
            {data.recentMessages.length === 0 ? (
              <div className="px-5 py-8 text-center text-xs text-neutral-500">
                No contact messages received yet.
              </div>
            ) : (
              data.recentMessages.map((msg) => (
                <div
                  key={msg.id}
                  className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-neutral-50/70 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        msg.isRead ? 'bg-neutral-200' : 'bg-[#f58a4f]'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-neutral-950 truncate">
                        {msg.subject}
                      </div>
                      <div className="text-[11px] text-neutral-500 truncate">
                        {msg.name} · {msg.email}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`text-[11px] font-semibold ${
                        msg.isRead ? 'text-neutral-400' : 'text-[#f58a4f]'
                      }`}
                    >
                      {msg.isRead ? 'Read' : 'Unread'}
                    </span>
                    <span className="font-mono text-[11px] text-neutral-400 tabular-nums hidden sm:inline">
                      {new Date(msg.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
