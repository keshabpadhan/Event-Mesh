import React, { lazy, Suspense } from 'react';
import {
  BrowserRouter,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
  useParams,
} from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AmbientGradientBackground } from './components/AmbientGradientBackground';
import { TopNav } from './components/TopNav';
import LoginPage from './pages/LoginPage';
import { ThemeProvider } from './lib/theme';
import styles from './App.module.css';

// Strict lazy chunk boundaries:
// - SmoothScrollProvider (ReactLenis + GSAP) loads ONLY on desktop/showcase routes
// - ShowcasePage isolates Three.js + @react-three/fiber
// - FieldAppPage stays ultra-lightweight with zero Three.js, Lenis, or GSAP
const SmoothScrollProvider = lazy(() =>
  import('./components/motion/SmoothScrollProvider').then((m) => ({
    default: m.SmoothScrollProvider,
  }))
);
const CommandPalette = lazy(() =>
  import('./components/motion/CommandPalette').then((m) => ({
    default: m.CommandPalette,
  }))
);
const ShowcasePage = lazy(() => import('./pages/ShowcasePage'));
const CommandCenterPage = lazy(() => import('./pages/CommandCenterPage'));
const IncidentDetailPage = lazy(() => import('./pages/IncidentDetailPage'));
const PlanBoardPage = lazy(() => import('./pages/PlanBoardPage'));
const FieldAppPage = lazy(() => import('./pages/FieldAppPage'));
const ReportsPage = lazy(() => import('./pages/ReportsPage'));

function GlassRouteFallback({ label }: { label: string }) {
  return (
    <div className={styles.centerFallback}>
      <div className={`kinetix-shimmer ${styles.fallbackPill}`}>{label}</div>
    </div>
  );
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return <GlassRouteFallback label="Verifying session..." />;
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

/** Desktop Event Layout: wraps Command, Plan, and Reports with SmoothScrollProvider + CommandPalette. */
function DesktopEventLayout() {
  const { eventId } = useParams<{ eventId: string }>();
  if (!eventId) return <Navigate to="/login" replace />;

  return (
    <ProtectedRoute>
      <Suspense fallback={<GlassRouteFallback label="Loading workspace..." />}>
        <SmoothScrollProvider>
          <CommandPalette eventId={eventId} />
          <div className={styles.workspaceShell}>
            <TopNav eventId={eventId} />
            <div className={styles.workspaceContent}>
              <Suspense fallback={<div className={styles.viewLoading}>Loading view...</div>}>
                <Outlet />
              </Suspense>
            </div>
          </div>
        </SmoothScrollProvider>
      </Suspense>
    </ProtectedRoute>
  );
}

/** Field Ops Layout: completely bypasses Lenis, GSAP, and CommandPalette for native mobile touch scroll. */
function FieldEventLayout() {
  const { eventId } = useParams<{ eventId: string }>();
  if (!eventId) return <Navigate to="/login" replace />;

  return (
    <ProtectedRoute>
      <div className={styles.workspaceShell}>
        <TopNav eventId={eventId} />
        <div className={styles.workspaceContent}>
          <Suspense fallback={<div className={styles.viewLoading}>Loading field ops...</div>}>
            <Outlet />
          </Suspense>
        </div>
      </div>
    </ProtectedRoute>
  );
}

function SectionAliasRedirect({ section }: { section: 'command' | 'plan' | 'field' | 'reports' }) {
  const { user, landingRoute, loading } = useAuth();
  const location = useLocation();
  if (loading) {
    return <GlassRouteFallback label="Resolving workspace..." />;
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  const activeEventId =
    user.assignments[0]?.eventId ||
    landingRoute.split('/')[2] ||
    'evt_bhubaneswar_2025';
  return <Navigate to={`/${section}/${activeEventId}${location.search}`} replace />;
}

function FallbackRedirect() {
  const { user, landingRoute, loading } = useAuth();
  if (loading) {
    return <GlassRouteFallback label="Loading Kinetix..." />;
  }
  return <Navigate to={user ? landingRoute : '/'} replace />;
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <ThemeProvider>
          <div className={styles.appRoot}>
            <AmbientGradientBackground />
            <div className={styles.appLayer}>
              <BrowserRouter>
                <Routes>
                  <Route
                    path="/"
                    element={
                      <Suspense fallback={<GlassRouteFallback label="Initializing spatial showcase..." />}>
                        <SmoothScrollProvider>
                          <ShowcasePage />
                        </SmoothScrollProvider>
                      </Suspense>
                    }
                  />
                  <Route path="/login" element={<LoginPage />} />

                  {/* Friendly section aliases preserving query parameters */}
                  <Route path="/command-centre" element={<SectionAliasRedirect section="command" />} />
                  <Route path="/plan-board" element={<SectionAliasRedirect section="plan" />} />
                  <Route path="/report" element={<SectionAliasRedirect section="reports" />} />
                  <Route path="/field-app" element={<SectionAliasRedirect section="field" />} />

                  <Route path="/command/:eventId" element={<DesktopEventLayout />}>
                    <Route index element={<CommandCenterPage />} />
                    <Route path="incidents/:id" element={<IncidentDetailPage />} />
                  </Route>

                  <Route path="/plan/:eventId" element={<DesktopEventLayout />}>
                    <Route index element={<PlanBoardPage />} />
                  </Route>

                  <Route path="/field/:eventId" element={<FieldEventLayout />}>
                    <Route index element={<FieldAppPage />} />
                  </Route>

                  <Route path="/reports/:eventId" element={<DesktopEventLayout />}>
                    <Route index element={<ReportsPage />} />
                  </Route>

                  <Route path="*" element={<FallbackRedirect />} />
                </Routes>
              </BrowserRouter>
            </div>
          </div>
        </ThemeProvider>
      </AuthProvider>
    </MotionConfig>
  );
}
