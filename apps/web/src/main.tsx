import { StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './lib/auth';
import { queryClient } from './lib/queryClient';
import { useFeatures, useVisibleModules } from './lib/useModules';
import { Layout } from './components/Layout';
import { Toaster } from './components/toast';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Spinner } from './components/ui';
import Login from './pages/Login';
import Account from './pages/Account';
import NotFound from './pages/NotFound';
import './index.css';

function AppRoutes() {
  const { user, ready } = useAuth();
  const modules = useVisibleModules();
  const features = useFeatures();

  if (!ready) return <Spinner label="Starting…" />;
  if (!user) {
    return (
      <Routes>
        <Route path="*" element={<Login />} />
      </Routes>
    );
  }
  // Wait for the module switches so deep links (e.g. /projects/123) don't flash "not found".
  if (features.isLoading) return <Spinner label="Loading…" />;
  return (
    <Layout>
      <Routes>
        {modules.flatMap((m) => m.routes.map((r) => <Route key={r.path} path={r.path} element={<r.page />} />))}
        <Route path="/account" element={<Account />} />
        <Route path="/login" element={<Navigate to="/" replace />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Layout>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <BrowserRouter>
            <Suspense fallback={<Spinner />}>
              <AppRoutes />
            </Suspense>
          </BrowserRouter>
          <Toaster />
        </AuthProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  </StrictMode>,
);
