import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  BarChart3,
  CreditCard,
  ExternalLink,
  FileStack,
  FileText,
  FlaskConical,
  Globe,
  Image,
  LayoutDashboard,
  Layers,
  LogOut,
  Mail,
  Menu,
  PanelTop,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { ThardLogoMark } from '../../components/Icons.tsx';
import { useAuth } from '../../lib/authContext.tsx';
import { applySiteFavicon } from '../../lib/seoHead.ts';
import { AdminLogin } from './AdminLogin.tsx';
import { AdminOverview } from './AdminOverview.tsx';
import { AppsModule } from './AppsModule.tsx';
import { BlogModule } from './BlogModule.tsx';
import { GrowthAndSeoModule } from './GrowthAndSeoModule.tsx';
import { HeaderFooterModule } from './HeaderFooterModule.tsx';
import { HeroAndOfferModule } from './HeroAndOfferModule.tsx';
import { MediaModule } from './MediaModule.tsx';
import { MessagesModule } from './MessagesModule.tsx';
import { PagesModule } from './PagesModule.tsx';
import { PrivacyPolicyModule } from './PrivacyPolicyModule.tsx';
import { SectionsAndPricingModule } from './SectionsAndPricingModule.tsx';
import { SiteSettingsModule } from './SiteSettingsModule.tsx';
import { StatisticsModule } from './StatisticsModule.tsx';
import { UpcomingAppsModule } from './UpcomingAppsModule.tsx';
import { UsersModule } from './UsersModule.tsx';
import { VisibilityModule } from './VisibilityModule.tsx';

export function AdminLayout() {
  const { user, loading, logout } = useAuth();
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
  const [pendingPostPageId, setPendingPostPageId] = useState<number | null>(null);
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

  const allNavItems = [
    { id: 'overview', label: 'Dashboard', icon: LayoutDashboard, adminOnly: false },
    { id: 'statistics', label: 'Statistics', icon: BarChart3, adminOnly: true },
    { id: 'visibility', label: 'Feature Toggles', icon: SlidersHorizontal, adminOnly: true },
    { id: 'header-footer', label: 'Header & Footer', icon: PanelTop, adminOnly: true },
    { id: 'privacy', label: 'Privacy Policy', icon: ShieldCheck, adminOnly: true },
    { id: 'site', label: 'Brand & SEO', icon: Globe, adminOnly: true },
    { id: 'hero', label: 'Hero & Offer Bar', icon: Sparkles, adminOnly: true },
    { id: 'apps', label: 'Apps Manager', icon: Smartphone, adminOnly: true },
    { id: 'upcoming', label: 'Upcoming / Testing', icon: FlaskConical, adminOnly: true },
    { id: 'sections', label: 'Sections & FAQ', icon: Layers, adminOnly: true },
    { id: 'pricing', label: 'Pricing Plans', icon: CreditCard, adminOnly: true },
    { id: 'pages', label: 'Pages', icon: FileStack, adminOnly: true },
    { id: 'blog', label: 'Posts Manager', icon: FileText, adminOnly: false },
    { id: 'growth', label: 'Beta, Ads & SEO', icon: TrendingUp, adminOnly: true },
    { id: 'messages', label: 'Messages', icon: Mail, adminOnly: true },
    { id: 'media', label: 'Media Library', icon: Image, adminOnly: false },
    { id: 'users', label: 'Users & Roles', icon: Users, adminOnly: true },
  ];

  const navItems = allNavItems.filter(
    (item) => user.role === 'admin' || !item.adminOnly,
  );

  const currentItem = navItems.find((n) => n.id === activeTab) || navItems[0];

  const renderContent = () => {
    switch (currentItem.id) {
      case 'overview':
        return <AdminOverview onNavigate={setActiveTab} />;
      case 'statistics':
        return <StatisticsModule onNavigate={setActiveTab} />;
      case 'visibility':
        return <VisibilityModule />;
      case 'header-footer':
        return <HeaderFooterModule />;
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

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="px-5 py-5 border-b border-neutral-200 flex items-center gap-3">
        <ThardLogoMark logoUrl={branding.logoUrl} brandName={branding.brandName} size="sm" />
        <div className="min-w-0">
          <div className="font-display text-sm font-bold text-neutral-950 truncate">
            {branding.brandName}
          </div>
          <div className="text-[11px] text-neutral-500 capitalize">
            {user.role} Portal · <span className="font-mono">v1.7.0</span>
          </div>
        </div>
      </div>

      <nav aria-label="Admin navigation" className="flex-1 p-3 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = currentItem.id === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setMobileNavOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-neutral-950 text-white'
                  : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-neutral-200 space-y-2">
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
          className="w-full px-2 py-1 rounded-xl flex items-center gap-2.5 text-left hover:bg-neutral-50 disabled:hover:bg-transparent cursor-pointer disabled:cursor-default transition-colors"
        >
          {user.avatarUrl?.trim() ? (
            <img
              src={user.avatarUrl.trim()}
              alt={user.name}
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-full object-cover border border-neutral-200 shrink-0"
            />
          ) : null}
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-neutral-950 truncate">{user.name}</div>
            <div className="text-[11px] text-neutral-500 truncate">{user.email}</div>
          </div>
        </button>
        <button
          type="button"
          onClick={() => logout()}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh bg-neutral-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 bg-white border-r border-neutral-200 shrink-0">
        <div className="sticky top-0 h-dvh">{sidebarContent}</div>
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
            {sidebarContent}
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

        <main className="p-3.5 sm:p-8 max-w-6xl w-full mx-auto min-w-0">{renderContent()}</main>
      </div>
    </div>
  );
}
