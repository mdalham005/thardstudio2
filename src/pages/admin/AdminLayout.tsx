import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  BarChart3,
  Bot,
  Building2,
  CreditCard,
  ExternalLink,
  FileStack,
  FileText,
  FlaskConical,
  Globe,
  Image,
  KeyRound,
  LayoutDashboard,
  Layers,
  LogOut,
  Mail,
  Megaphone,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  PanelTop,
  PenTool,
  SearchCheck,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { ErrorBoundary } from '../../components/ErrorBoundary.tsx';
import { ThardLogoMark } from '../../components/Icons.tsx';
import { useAuth } from '../../lib/authContext.tsx';
import { applySiteFavicon } from '../../lib/seoHead.ts';
import { AdminLogin } from './AdminLogin.tsx';

const AdminOverview = lazy(() =>
  import('./AdminOverview.tsx').then((m) => ({ default: m.AdminOverview })),
);
const AppsModule = lazy(() =>
  import('./AppsModule.tsx').then((m) => ({ default: m.AppsModule })),
);
const AdsManagerModule = lazy(() =>
  import('./AdsManagerModule.tsx').then((m) => ({ default: m.AdsManagerModule })),
);
const BlogModule = lazy(() =>
  import('./BlogModule.tsx').then((m) => ({ default: m.BlogModule })),
);
const GrowthAndSeoModule = lazy(() =>
  import('./GrowthAndSeoModule.tsx').then((m) => ({ default: m.GrowthAndSeoModule })),
);
const HeaderFooterModule = lazy(() =>
  import('./HeaderFooterModule.tsx').then((m) => ({ default: m.HeaderFooterModule })),
);
const HeroAndOfferModule = lazy(() =>
  import('./HeroAndOfferModule.tsx').then((m) => ({ default: m.HeroAndOfferModule })),
);
const MediaModule = lazy(() =>
  import('./MediaModule.tsx').then((m) => ({ default: m.MediaModule })),
);
const MessagesModule = lazy(() =>
  import('./MessagesModule.tsx').then((m) => ({ default: m.MessagesModule })),
);
const PagesModule = lazy(() =>
  import('./PagesModule.tsx').then((m) => ({ default: m.PagesModule })),
);
const AboutUsModule = lazy(() =>
  import('./AboutUsModule.tsx').then((m) => ({ default: m.AboutUsModule })),
);
const PrivacyPolicyModule = lazy(() =>
  import('./PrivacyPolicyModule.tsx').then((m) => ({ default: m.PrivacyPolicyModule })),
);
const SectionsAndPricingModule = lazy(() =>
  import('./SectionsAndPricingModule.tsx').then((m) => ({ default: m.SectionsAndPricingModule })),
);
const SiteSettingsModule = lazy(() =>
  import('./SiteSettingsModule.tsx').then((m) => ({ default: m.SiteSettingsModule })),
);
const StatisticsModule = lazy(() =>
  import('./StatisticsModule.tsx').then((m) => ({ default: m.StatisticsModule })),
);
const UpcomingAppsModule = lazy(() =>
  import('./UpcomingAppsModule.tsx').then((m) => ({ default: m.UpcomingAppsModule })),
);
const UsersModule = lazy(() =>
  import('./UsersModule.tsx').then((m) => ({ default: m.UsersModule })),
);
const VisibilityModule = lazy(() =>
  import('./VisibilityModule.tsx').then((m) => ({ default: m.VisibilityModule })),
);
const AiDashboardWorkspace = lazy(() =>
  import('./ai/AiDashboardWorkspace.tsx').then((m) => ({
    default: m.AiDashboardWorkspace,
  })),
);
const AiSeoGrowthWorkspace = lazy(() =>
  import('./ai/AiSeoGrowthWorkspace.tsx').then((m) => ({
    default: m.AiSeoGrowthWorkspace,
  })),
);
const AiContentStudioWorkspace = lazy(() =>
  import('./ai/AiContentStudioWorkspace.tsx').then((m) => ({
    default: m.AiContentStudioWorkspace,
  })),
);
const AiSystemApiWorkspace = lazy(() =>
  import('./ai/AiSystemApiWorkspace.tsx').then((m) => ({
    default: m.AiSystemApiWorkspace,
  })),
);
const HealthSecurityWorkspace = lazy(() =>
  import('./ai/HealthSecurityWorkspace.tsx').then((m) => ({
    default: m.HealthSecurityWorkspace,
  })),
);

function ModuleSkeleton() {
  return (
    <div className="space-y-4 animate-pulse" aria-busy="true" aria-label="Loading section">
      <div className="h-8 w-48 rounded-xl bg-neutral-200/70" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-24 rounded-2xl bg-neutral-200/60" />
        ))}
      </div>
      <div className="h-64 rounded-2xl bg-neutral-200/50" />
    </div>
  );
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'A';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function AdminLayout() {
  const { user, loading, logout, authFetch } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'overview';
  const setActiveTab = useCallback(
    (tab: string) => {
      const next = new URLSearchParams(searchParams);
      if (tab === 'overview') next.delete('tab');
      else next.set('tab', tab);
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [pendingPostPageId, setPendingPostPageId] = useState<number | null>(null);
  const [unreadMessages, setUnreadMessages] = useState<number>(0);
  const [branding, setBranding] = useState<{ brandName: string; logoUrl: string | null }>({
    brandName: 'Thard Studio',
    logoUrl: null,
  });

  useEffect(() => {
    fetch('/api/public/site')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.siteSettings) {
          setBranding({
            brandName: d.siteSettings.brandName || 'Thard Studio',
            logoUrl: d.siteSettings.logoUrl || null,
          });
          applySiteFavicon(d.siteSettings.logoUrl);
        }
      })
      .catch(() => {});

    const handleBrandingUpdate = (evt: Event) => {
      const detail = (evt as CustomEvent<{ brandName?: string; logoUrl?: string | null }>).detail;
      if (!detail) return;
      setBranding((prev) => ({
        brandName: detail.brandName || prev.brandName,
        logoUrl: detail.logoUrl !== undefined ? detail.logoUrl : prev.logoUrl,
      }));
    };

    window.addEventListener('thard-branding-updated', handleBrandingUpdate);
    return () => {
      window.removeEventListener('thard-branding-updated', handleBrandingUpdate);
    };
  }, []);

  useEffect(() => {
    if (!user || user.role !== 'admin') {
      setUnreadMessages(0);
      return;
    }
    let active = true;
    const fetchUnread = () => {
      authFetch('/api/admin/dashboard')
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (active && typeof d?.counts?.unreadMessages === 'number') {
            setUnreadMessages(d.counts.unreadMessages);
          }
        })
        .catch(() => {});
    };
    fetchUnread();

    const handleMessagesUpdated = (evt: Event) => {
      const detail = (evt as CustomEvent<{ unreadCount?: number }>).detail;
      if (typeof detail?.unreadCount === 'number') {
        setUnreadMessages(detail.unreadCount);
      } else {
        fetchUnread();
      }
    };
    window.addEventListener('thard-messages-updated', handleMessagesUpdated);
    return () => {
      active = false;
      window.removeEventListener('thard-messages-updated', handleMessagesUpdated);
    };
  }, [user, authFetch]);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileNavOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileNavOpen]);

  if (loading) {
    return (
      <div className="min-h-dvh bg-neutral-50 flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-2 border-[#7c3aed] border-t-transparent animate-spin" />
      </div>
    );
  }

  if (!user) {
    return <AdminLogin brandName={branding.brandName} logoUrl={branding.logoUrl} />;
  }

  // Exactly FIVE main AI sidebar workspaces + existing CMS items
  const allNavItems = [
    { id: 'overview', label: 'Dashboard', icon: LayoutDashboard, adminOnly: false },
    { id: 'ai-dashboard', label: 'AI Dashboard', icon: Bot, adminOnly: false },
    { id: 'ai-seo-growth', label: 'AI SEO & Growth', icon: SearchCheck, adminOnly: false },
    { id: 'ai-content-studio', label: 'AI Content Studio', icon: PenTool, adminOnly: false },
    { id: 'ai-system', label: 'AI System & API', icon: KeyRound, adminOnly: true },
    { id: 'ai-health-security', label: 'Website Health & Security', icon: ShieldCheck, adminOnly: true },
    { id: 'statistics', label: 'Statistics', icon: BarChart3, adminOnly: true },
    { id: 'visibility', label: 'Feature Toggles', icon: SlidersHorizontal, adminOnly: true },
    { id: 'header-footer', label: 'Header & Footer', icon: PanelTop, adminOnly: true },
    { id: 'about', label: 'About Us', icon: Building2, adminOnly: true },
    { id: 'privacy', label: 'Privacy Policy', icon: ShieldCheck, adminOnly: true },
    { id: 'site', label: 'Brand & SEO', icon: Globe, adminOnly: true },
    { id: 'hero', label: 'Hero & Offer Bar', icon: Sparkles, adminOnly: true },
    { id: 'apps', label: 'Apps Manager', icon: Smartphone, adminOnly: true },
    { id: 'upcoming', label: 'Upcoming / Testing', icon: FlaskConical, adminOnly: true },
    { id: 'sections', label: 'Sections & FAQ', icon: Layers, adminOnly: true },
    { id: 'pricing', label: 'Pricing Plans', icon: CreditCard, adminOnly: true },
    { id: 'pages', label: 'Pages', icon: FileStack, adminOnly: true },
    { id: 'blog', label: 'Posts Manager', icon: FileText, adminOnly: false },
    { id: 'ads', label: 'Ads Manager', icon: Megaphone, adminOnly: true },
    { id: 'growth', label: 'Beta, Ads & SEO', icon: TrendingUp, adminOnly: true },
    { id: 'messages', label: 'Messages', icon: Mail, adminOnly: true },
    { id: 'media', label: 'Media Library', icon: Image, adminOnly: false },
    { id: 'users', label: 'Users & Roles', icon: Users, adminOnly: true },
  ];

  // Legacy ?tab= compatibility mapping
  const legacyMap: Record<string, { workspace: string; sub?: string }> = {
    'ai-assistant': { workspace: 'ai-dashboard' },
    'ai-seo': { workspace: 'ai-seo-growth', sub: 'audit' },
    'ai-blog-ideas': { workspace: 'ai-seo-growth', sub: 'ideas' },
    'ai-recommendations': { workspace: 'ai-seo-growth', sub: 'recommendations' },
    'ai-health': { workspace: 'ai-health-security', sub: 'health' },
    'ai-security': { workspace: 'ai-health-security', sub: 'security' },
    'ai-providers': { workspace: 'ai-system', sub: 'providers' },
    'ai-usage': { workspace: 'ai-system', sub: 'usage' },
    'ai-logs': { workspace: 'ai-system', sub: 'logs' },
    'ai-settings': { workspace: 'ai-system', sub: 'settings' },
  };
  const resolvedLegacy = legacyMap[activeTab];
  const resolvedTabId = resolvedLegacy ? resolvedLegacy.workspace : activeTab;

  const navItems = allNavItems.filter(
    (item) => user.role === 'admin' || !item.adminOnly,
  );

  const currentItem = navItems.find((n) => n.id === resolvedTabId) || navItems[0];

  const renderContent = () => {
    switch (currentItem.id) {
      case 'overview':
        return <AdminOverview onNavigate={setActiveTab} />;
      case 'ai-dashboard':
        return <AiDashboardWorkspace onNavigate={setActiveTab} />;
      case 'ai-seo-growth':
        return (
          <AiSeoGrowthWorkspace
            initialTab={(resolvedLegacy?.sub as 'audit' | 'optimize' | 'ideas' | 'recommendations') || 'audit'}
            onOpenPostsManager={() => setActiveTab('blog')}
          />
        );
      case 'ai-content-studio':
        return (
          <AiContentStudioWorkspace
            initialTab={(resolvedLegacy?.sub as 'writer' | 'library' | 'images') || 'writer'}
            initialPageId={pendingPostPageId}
            onClearInitialPage={() => setPendingPostPageId(null)}
          />
        );
      case 'ai-system':
        return (
          <AiSystemApiWorkspace
            initialTab={(resolvedLegacy?.sub as 'providers' | 'tasks' | 'usage' | 'logs' | 'settings') || 'providers'}
          />
        );
      case 'ai-health-security':
        return (
          <HealthSecurityWorkspace
            initialTab={(resolvedLegacy?.sub as 'health' | 'security') || 'health'}
          />
        );
      case 'statistics':
        return <StatisticsModule onNavigate={setActiveTab} />;
      case 'visibility':
        return <VisibilityModule />;
      case 'header-footer':
        return <HeaderFooterModule />;
      case 'about':
        return <AboutUsModule />;
      case 'privacy':
        return <PrivacyPolicyModule />;
      case 'site':
        return <SiteSettingsModule />;
      case 'hero':
        return <HeroAndOfferModule />;
      case 'apps':
        return <AppsModule />;
      case 'upcoming':
        return <UpcomingAppsModule />;
      case 'sections':
        return <SectionsAndPricingModule mode="sections" />;
      case 'pricing':
        return <SectionsAndPricingModule mode="pricing" />;
      case 'pages':
        return (
          <PagesModule
            onCreatePostForPage={(pageId) => {
              setPendingPostPageId(pageId);
              setActiveTab('blog');
            }}
          />
        );
      case 'blog':
        return (
          <BlogModule
            initialPageId={pendingPostPageId}
            onClearInitialPage={() => setPendingPostPageId(null)}
          />
        );
      case 'ads':
        return <AdsManagerModule />;
      case 'growth':
        return <GrowthAndSeoModule />;
      case 'messages':
        return <MessagesModule />;
      case 'media':
        return <MediaModule />;
      case 'users':
        return <UsersModule />;
      default:
        return <AdminOverview onNavigate={setActiveTab} />;
    }
  };

  const renderSidebarContent = (collapsed: boolean) => (
    <div className="flex flex-col h-full">
      <div className={`py-4 border-b border-neutral-200 flex items-center ${collapsed ? 'justify-center px-2' : 'justify-between gap-2 px-4'}`}>
        <div className={`flex items-center gap-2.5 min-w-0 ${collapsed ? 'justify-center' : ''}`}>
          <ThardLogoMark logoUrl={branding.logoUrl} brandName={branding.brandName} size="sm" />
          {!collapsed && (
            <div className="min-w-0">
              <div className="font-display text-sm font-bold text-neutral-950 truncate">
                {branding.brandName}
              </div>
              <div className="text-[11px] text-neutral-500 capitalize">
                {user.role} Portal · <span className="font-mono">v1.7.3</span>
              </div>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => setSidebarCollapsed((v) => !v)}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden lg:inline-flex p-1.5 rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 cursor-pointer shrink-0"
        >
          {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
        </button>
      </div>

      <nav aria-label="Admin navigation" className="flex-1 p-2.5 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = currentItem.id === item.id;
          return (
            <button
              key={item.id}
              type="button"
              title={collapsed ? item.label : undefined}
              aria-current={active ? 'page' : undefined}
              onClick={() => {
                setActiveTab(item.id);
                setMobileNavOpen(false);
              }}
              className={`w-full flex items-center ${collapsed ? 'justify-center px-2' : 'gap-2.5 px-3'} py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-neutral-950 text-white'
                  : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {!collapsed && <span className="truncate flex-1 text-left">{item.label}</span>}
              {!collapsed && item.id === 'messages' && unreadMessages > 0 && (
                <span
                  aria-label={`${unreadMessages} unread`}
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums shrink-0 ${
                    active ? 'bg-white text-neutral-950' : 'bg-[#7c3aed] text-white'
                  }`}
                >
                  {unreadMessages > 99 ? '99+' : unreadMessages}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className={`p-3 border-t border-neutral-200 space-y-2 ${collapsed ? 'flex flex-col items-center' : ''}`}>
        <button
          type="button"
          disabled={user.role !== 'admin'}
          onClick={() => {
            if (user.role === 'admin') {
              setActiveTab('users');
              setMobileNavOpen(false);
            }
          }}
          title={user.role === 'admin' ? 'Manage profile & author icon in Users & Roles' : undefined}
          className={`rounded-xl flex items-center gap-2.5 text-left hover:bg-neutral-50 disabled:hover:bg-transparent cursor-pointer disabled:cursor-default transition-colors ${collapsed ? 'p-1 justify-center' : 'w-full px-2 py-1'}`}
        >
          {user.avatarUrl?.trim() ? (
            <img
              src={user.avatarUrl.trim()}
              alt={user.name}
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-full object-cover border border-neutral-200 shrink-0"
            />
          ) : (
            <span
              aria-hidden="true"
              className="w-8 h-8 rounded-full bg-neutral-950 text-white text-[11px] font-bold inline-flex items-center justify-center shrink-0"
            >
              {getInitials(user.name)}
            </span>
          )}
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-neutral-950 truncate">{user.name}</div>
              <div className="text-[11px] text-neutral-500 truncate">{user.email}</div>
            </div>
          )}
        </button>
        <button
          type="button"
          onClick={() => logout()}
          title="Sign out"
          className={`flex items-center gap-2 py-2 rounded-xl text-xs font-semibold text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950 cursor-pointer ${collapsed ? 'px-2 justify-center' : 'w-full px-3'}`}
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {!collapsed && <span>Sign out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh bg-neutral-50 flex">
      {/* Desktop Sidebar */}
      <aside className={`hidden lg:block bg-white border-r border-neutral-200 shrink-0 transition-all duration-200 ${sidebarCollapsed ? 'w-[72px]' : 'w-60'}`}>
        <div className="sticky top-0 h-dvh">{renderSidebarContent(sidebarCollapsed)}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-[min(17rem,85vw)] bg-white h-full border-r border-neutral-200 shadow-xl relative z-10">
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close sidebar"
              className="absolute top-3 right-3 min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg hover:bg-neutral-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            {renderSidebarContent(false)}
          </div>
          <div
            className="flex-1 bg-black/40"
            onClick={() => setMobileNavOpen(false)}
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="bg-white border-b border-neutral-200 px-3.5 sm:px-8 py-3 sm:py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open sidebar"
              className="lg:hidden min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg border border-neutral-200 shrink-0 cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="text-xs text-neutral-500 truncate">Admin / {currentItem.label}</div>
              <h1 className="font-display text-base sm:text-lg font-bold text-neutral-950 truncate">
                {currentItem.label}
              </h1>
            </div>
          </div>

          <Link
            to="/"
            className="inline-flex items-center gap-1.5 px-3 sm:px-4 min-h-[40px] rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-800 hover:bg-neutral-50 whitespace-nowrap shrink-0"
          >
            <span>View site</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </header>

        <main className="p-3.5 sm:p-8 max-w-6xl w-full mx-auto min-w-0">
          <ErrorBoundary scope="panel" resetKey={currentItem.id}>
            <Suspense fallback={<ModuleSkeleton />}>{renderContent()}</Suspense>
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}
