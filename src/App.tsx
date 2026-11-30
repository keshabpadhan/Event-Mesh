import React, { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AmbientGradientBackground } from './components/AmbientGradientBackground';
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
            <Suspense
              fallback={
                <div className="min-h-screen flex items-center justify-center text-sm text-slate-300">
                  Loading view...
                </div>
              }
            >
              <Routes>
                <Route path="/" element={<RootRedirect />} />
                <Route path="/login" element={<LoginPage />} />
                <Route
                  path="/command/:eventId"
                  element={
                    <ProtectedRoute>
                      <CommandCenterPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/command/:eventId/incidents/:id"
                  element={
                    <ProtectedRoute>
                      <IncidentDetailPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/plan/:eventId"
                  element={
                    <ProtectedRoute>
                      <PlanBoardPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/field/:eventId"
                  element={
                    <ProtectedRoute>
                      <FieldAppPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/reports/:eventId"
                  element={
                    <ProtectedRoute>
                      <ReportsPage />
                    </ProtectedRoute>
                  }
                />
                <Route path="*" element={<RootRedirect />} />
              </Routes>
            </Suspense>
          </BrowserRouter>
        </div>
      </div>
    </AuthProvider>
  );
}
