import React, { Component, lazy, Suspense, useState } from 'react';

const Spline = lazy(() => import('@splinetool/react-spline'));

const SPLINE_SCENE_URL =
  (import.meta.env.VITE_SPLINE_SCENE_URL as string | undefined) ||
  'https://prod.spline.design/6Qv2Auj20RrMxI9o/scene.splinecode';

interface ErrorBoundaryState {
  hasError: boolean;
}

class SplineErrorBoundary extends Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch() {
    // Gracefully fall back to the underlying CSS animated gradient if WebGL is unavailable
  }

  render() {
    if (this.state.hasError) {
      return null;
    }
    return this.props.children;
  }
}

/**
 * Full-viewport live Spline 3D animated gradient background with an instant
 * obsidian/cobalt/teal CSS gradient layer underneath while the scene loads
 * (or if WebGL is unavailable). Hidden during print for clean A4 reports.
 */
export function AmbientGradientBackground() {
  const [splineLoaded, setSplineLoaded] = useState(false);

  return (
    <div
      aria-hidden="true"
      className="no-print fixed inset-0 z-0 overflow-hidden pointer-events-none bg-[#080C14]"
    >
      {/* Instant fallback gradient while Spline initializes */}
      <div
        className={`absolute inset-0 transition-opacity duration-700 ${
          splineLoaded ? 'opacity-20' : 'opacity-90'
        }`}
      >
        <div
          className="kinetix-orb-1 absolute -top-[18%] -left-[12%] w-[68vw] h-[68vw] max-w-[920px] max-h-[920px] rounded-full blur-[110px]"
          style={{
            background:
              'radial-gradient(circle at 40% 40%, rgba(59, 130, 246, 0.48) 0%, rgba(37, 99, 235, 0.24) 42%, rgba(8, 12, 20, 0) 72%)',
          }}
        />
        <div
          className="kinetix-orb-3 absolute top-[14%] -right-[14%] w-[62vw] h-[62vw] max-w-[860px] max-h-[860px] rounded-full blur-[115px]"
          style={{
            background:
              'radial-gradient(circle at 50% 50%, rgba(14, 116, 144, 0.42) 0%, rgba(6, 95, 70, 0.24) 44%, rgba(8, 12, 20, 0) 72%)',
          }}
        />
      </div>

      {/* Live Spline 3D Scene Background */}
      <SplineErrorBoundary>
        <Suspense fallback={null}>
          <div
            className={`absolute inset-0 w-full h-full transition-opacity duration-700 ${
              splineLoaded ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <Spline
              scene={SPLINE_SCENE_URL}
              onLoad={() => setSplineLoaded(true)}
              style={{ width: '100%', height: '100%' }}
            />
          </div>
        </Suspense>
      </SplineErrorBoundary>

      {/* Subtle tactical scrim to keep foreground HUD text crisp and legible */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at 50% 35%, rgba(8, 12, 20, 0.16) 0%, rgba(8, 12, 20, 0.52) 82%, rgba(8, 12, 20, 0.72) 100%)',
        }}
      />
    </div>
  );
}
