import { lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Analytics } from '@vercel/analytics/react';
import { AppLoader } from './components/common/AppLoader';
import { AppLayout } from './components/layout/AppLayout';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ToastProvider } from './contexts/ToastContext';
import { LoginPage } from './pages/auth/LoginPage';

const DashboardPage = lazy(() =>
  import('./pages/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage })),
);
const AddDataPage = lazy(() =>
  import('./pages/add/AddDataPage').then((m) => ({ default: m.AddDataPage })),
);
const NotificationsPage = lazy(() =>
  import('./pages/notifications/NotificationsPage').then((m) => ({
    default: m.NotificationsPage,
  })),
);
const ReportsPage = lazy(() =>
  import('./pages/reports/ReportsPage').then((m) => ({ default: m.ReportsPage })),
);
const FarmsPage = lazy(() =>
  import('./pages/farms/FarmsPage').then((m) => ({ default: m.FarmsPage })),
);
const AuditLogsPage = lazy(() =>
  import('./pages/audit-logs/AuditLogsPage').then((m) => ({ default: m.AuditLogsPage })),
);
const SettingsPage = lazy(() =>
  import('./pages/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);

function OwnerRoute({ children }: { children: ReactNode }) {
  const { isOwner } = useAuth();
  if (!isOwner) {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}

function AuthenticatedRoutes() {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return <AppLoader fullScreen label="Verifying session..." />;
  }

  if (!isAuthenticated) {
    return <LoginPage />;
  }

  return (
    <AppLayout>
      <Suspense fallback={<AppLoader label="Loading page..." />}>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/add" element={<AddDataPage />} />
          <Route
            path="/notifications"
            element={
              <OwnerRoute>
                <NotificationsPage />
              </OwnerRoute>
            }
          />
          <Route
            path="/reports"
            element={
              <OwnerRoute>
                <ReportsPage />
              </OwnerRoute>
            }
          />
          <Route
            path="/houses"
            element={
              <OwnerRoute>
                <FarmsPage />
              </OwnerRoute>
            }
          />
          <Route path="/farms" element={<Navigate to="/houses" replace />} />
          <Route
            path="/audit-logs"
            element={
              <OwnerRoute>
                <AuditLogsPage />
              </OwnerRoute>
            }
          />
          <Route
            path="/settings"
            element={
              <OwnerRoute>
                <SettingsPage />
              </OwnerRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </AppLayout>
  );
}

export function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <BrowserRouter>
          <AuthenticatedRoutes />
          <Analytics />
        </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  );
}

export default App;
