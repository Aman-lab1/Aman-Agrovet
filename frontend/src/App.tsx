import { lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/layout/AppLayout';
import { AuthProvider, useAuth } from './contexts/AuthContext';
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

function RouteLoadingFallback() {
  return (
    <div className="flex min-h-[240px] items-center justify-center">
      <div className="flex items-center gap-2.5 text-xs font-medium text-muted">
        <span
          className="h-4 w-4 animate-spin rounded-full border-2 border-border border-t-primary"
          aria-hidden="true"
        />
        <span>Loading...</span>
      </div>
    </div>
  );
}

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
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <p className="font-mono text-sm text-muted">Verifying session...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <LoginPage />;
  }

  return (
    <AppLayout>
      <Suspense fallback={<RouteLoadingFallback />}>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/add" element={<AddDataPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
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
      <BrowserRouter>
        <AuthenticatedRoutes />
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
