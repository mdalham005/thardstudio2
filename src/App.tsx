import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { PublicPageSkeleton } from './components/LoadingSkeleton.tsx';
import { AuthProvider } from './lib/authContext.tsx';
import { scheduleIdleRoutePrefetch } from './lib/routePrefetch.ts';
import { HomePage } from './pages/HomePage.tsx';

const AboutPage = lazy(() =>
  import('./pages/AboutPage.tsx').then((m) => ({ default: m.AboutPage })),
);
const AppDetailPage = lazy(() =>
  import('./pages/AppDetailPage.tsx').then((m) => ({ default: m.AppDetailPage })),
);
const AppLegalPage = lazy(() =>
  import('./pages/AppLegalPage.tsx').then((m) => ({ default: m.AppLegalPage })),
);
const AppsPage = lazy(() =>
  import('./pages/AppsPage.tsx').then((m) => ({ default: m.AppsPage })),
);
const BlogDetailPage = lazy(() =>
  import('./pages/BlogDetailPage.tsx').then((m) => ({ default: m.BlogDetailPage })),
);
const BlogListPage = lazy(() =>
  import('./pages/BlogListPage.tsx').then((m) => ({ default: m.BlogListPage })),
);
const ChangelogPage = lazy(() =>
  import('./pages/ChangelogPage.tsx').then((m) => ({ default: m.ChangelogPage })),
);
const CustomPageView = lazy(() =>
  import('./pages/CustomPageView.tsx').then((m) => ({ default: m.CustomPageView })),
);
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage.tsx').then((m) => ({ default: m.NotFoundPage })),
);
const PrivacyPolicyPage = lazy(() =>
  import('./pages/PrivacyPolicyPage.tsx').then((m) => ({ default: m.PrivacyPolicyPage })),
);
const AdminLayout = lazy(() =>
  import('./pages/admin/AdminLayout.tsx').then((m) => ({ default: m.AdminLayout })),
);

function RouteLoadingFallback() {
  return <PublicPageSkeleton variant="listing" />;
}

function ScrollToTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (!hash) {
      window.scrollTo(0, 0);
    }
  }, [pathname, hash]);

  useEffect(() => {
    if (pathname.startsWith('/admin')) return;
    return scheduleIdleRoutePrefetch(['/apps', '/blog', '/about']);
  }, [pathname]);

  return null;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <BrowserRouter>
          <ScrollToTop />
          <Suspense fallback={<RouteLoadingFallback />}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/apps" element={<AppsPage />} />
              <Route path="/apps/:slug" element={<AppDetailPage />} />
              <Route path="/apps/:slug/:legalSlug" element={<AppLegalPage />} />
              <Route path="/changelog" element={<ChangelogPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/about-us" element={<Navigate to="/about" replace />} />
              <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
              <Route path="/privacy" element={<Navigate to="/privacy-policy" replace />} />
              <Route path="/blog" element={<BlogListPage />} />
              <Route path="/blog/:slug" element={<BlogDetailPage />} />
              <Route path="/admin" element={<AdminLayout />} />
              <Route path="/404" element={<NotFoundPage />} />
              <Route path="/:slug" element={<CustomPageView />} />
              <Route path="/:pageSlug/:slug" element={<BlogDetailPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </ErrorBoundary>
  );
}
