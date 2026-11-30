import React, { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useParams } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AmbientGradientBackground } from './components/AmbientGradientBackground';
import { TopNav } from './components/TopNav';
import LoginPage from './pages/LoginPage';

// Code-split routes so Field App bundle stays lightweight (<300 KB gzipped)
const CommandCenterPage = lazy(() => import('./pages/CommandCenterPage'));
const IncidentDetailPage = lazy(() => import('./pages/IncidentDetailPage'));
const PlanBoardPage = lazy(() => import('./pages/PlanBoardPage'));
const FieldAppPage = lazy(() => import('./pages/FieldAppPage'));
const ReportsPage = lazy(() => import('./pages/ReportsPage'));

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-slate-300">
        Verifying session...
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

function EventLayout() {
  const { eventId } = useParams<{ eventId: string }>();
  if (!eventId) return <Navigate to="/login" replace />;

  return (
    <ProtectedRoute>
      <div className="min-h-screen flex flex-col bg-transparent text-slate-100 print:bg-white print:text-slate-900">
        <TopNav eventId={eventId} />
        <Suspense
          fallback={
            <div className="flex-1 flex items-center justify-center text-sm text-slate-300">
              Loading view...
            </div>
          }
        >
          <Outlet />
        </Suspense>
      </div>
    </ProtectedRoute>
  );
}

function RootRedirect() {
  const { user, landingRoute, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-slate-300">
        Loading K.O.R.E...
      </div>
    );
  }
  return <Navigate to={user ? landingRoute : '/login'} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <div className="relative min-h-screen">
        <AmbientGradientBackground />
        <div className="relative z-10 min-h-screen">
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<RootRedirect />} />
              <Route path="/login" element={<LoginPage />} />

              <Route path="/command/:eventId" element={<EventLayout />}>
                <Route index element={<CommandCenterPage />} />
                <Route path="incidents/:id" element={<IncidentDetailPage />} />
              </Route>

              <Route path="/plan/:eventId" element={<EventLayout />}>
                <Route index element={<PlanBoardPage />} />
              </Route>

              <Route path="/field/:eventId" element={<EventLayout />}>
                <Route index element={<FieldAppPage />} />
              </Route>

              <Route path="/reports/:eventId" element={<EventLayout />}>
                <Route index element={<ReportsPage />} />
              </Route>

              <Route path="*" element={<RootRedirect />} />
            </Routes>
          </BrowserRouter>
        </div>
      </div>
    </AuthProvider>
  );
}
