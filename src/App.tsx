import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { AuthProvider } from './lib/authContext.tsx';
import { AboutPage } from './pages/AboutPage.tsx';
import { AppDetailPage } from './pages/AppDetailPage.tsx';
import { AppLegalPage } from './pages/AppLegalPage.tsx';
import { AppsPage } from './pages/AppsPage.tsx';
import { BlogDetailPage } from './pages/BlogDetailPage.tsx';
import { BlogListPage } from './pages/BlogListPage.tsx';
import { ChangelogPage } from './pages/ChangelogPage.tsx';
import { CustomPageView } from './pages/CustomPageView.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { NotFoundPage } from './pages/NotFoundPage.tsx';
import { PrivacyPolicyPage } from './pages/PrivacyPolicyPage.tsx';

const AdminLayout = lazy(() =>
  import('./pages/admin/AdminLayout.tsx').then((m) => ({ default: m.AdminLayout })),
);

function AdminLoadingFallback() {
  return (
    <div className="min-h-dvh bg-neutral-50 flex items-center justify-center">
      <div className="w-8 h-8 rounded-full border-2 border-[#7c3aed] border-t-transparent animate-spin" />
    </div>
  );
}

function ScrollToTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (!hash) {
      window.scrollTo(0, 0);
    }
  }, [pathname, hash]);
  return null;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <BrowserRouter>
        <ScrollToTop />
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
          <Route
            path="/admin"
            element={
              <Suspense fallback={<AdminLoadingFallback />}>
                <AdminLayout />
              </Suspense>
            }
          />
          <Route path="/404" element={<NotFoundPage />} />
          <Route path="/:slug" element={<CustomPageView />} />
          <Route path="/:pageSlug/:slug" element={<BlogDetailPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ErrorBoundary>
  );
}
