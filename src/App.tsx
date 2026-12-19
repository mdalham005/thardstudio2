import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider } from './lib/authContext.tsx';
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
import { AdminLayout } from './pages/admin/AdminLayout.tsx';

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
    <AuthProvider>
      <BrowserRouter>
        <ScrollToTop />
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/apps" element={<AppsPage />} />
          <Route path="/apps/:slug" element={<AppDetailPage />} />
          <Route path="/apps/:slug/privacy" element={<AppLegalPage mode="privacy" />} />
          <Route path="/apps/:slug/delete-account" element={<AppLegalPage mode="delete-account" />} />
          <Route path="/changelog" element={<ChangelogPage />} />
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
      </BrowserRouter>
    </AuthProvider>
  );
}
