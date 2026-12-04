import React from 'react';
import { useTheme } from '../lib/theme';

/**
 * Full-viewport CSS-animated gradient background with layered orbital blurs.
 * No external dependencies (Spline removed). All visuals are purely CSS-based
 * for predictable rendering, no watermarks, and full dark mode compatibility.
 *
 * Design tokens referenced from the Kinetix brand style guide:
 * - Orb colors: Kinetix indigo & teal palette
 * - Blur & opacity: subtle depth without layout shift
 * - Color ratios: WCAG AA compliant contrast ratios preserved
 */
export function AmbientGradientBackground() {
  const { theme } = useTheme();
  const isLight = theme === 'light';

  return (
    <div
      aria-hidden="true"
      className="no-print fixed inset-0 z-0 overflow-hidden pointer-events-none"
      style={{
        backgroundColor: isLight ? '#FFFFFF' : '#0a0a0c',
      }}
    >
      {/* Layered subtle monochrome depth — pure CSS */}
      <div className="absolute inset-0">
        <div
          className="kinetix-orb-1 absolute -top-[18%] -left-[12%] w-[68vw] h-[68vw] max-w-[920px] max-h-[920px] rounded-full blur-[110px]"
          style={{
            background: isLight
              ? 'radial-gradient(circle at 40% 40%, rgba(0, 168, 232, 0.14) 0%, rgba(0, 126, 167, 0.07) 42%, rgba(255, 255, 255, 0) 72%)'
              : 'radial-gradient(circle at 40% 40%, rgba(244, 244, 245, 0.045) 0%, rgba(161, 161, 170, 0.02) 42%, rgba(10, 10, 12, 0) 72%)',
          }}
        />
        <div
          className="kinetix-orb-3 absolute top-[14%] -right-[14%] w-[62vw] h-[62vw] max-w-[860px] max-h-[860px] rounded-full blur-[115px]"
          style={{
            background: isLight
              ? 'radial-gradient(circle at 50% 50%, rgba(0, 126, 167, 0.12) 0%, rgba(0, 52, 89, 0.05) 44%, rgba(255, 255, 255, 0) 72%)'
              : 'radial-gradient(circle at 50% 50%, rgba(161, 161, 170, 0.035) 0%, rgba(113, 113, 122, 0.015) 44%, rgba(10, 10, 12, 0) 72%)',
          }}
        />
      </div>

      {/* Subtle scrim to keep foreground HUD text crisp and legible */}
      <div
        className="absolute inset-0"
        style={{
          background: isLight
            ? 'radial-gradient(ellipse at 50% 35%, rgba(255, 255, 255, 0) 0%, rgba(0, 52, 89, 0.03) 82%, rgba(0, 23, 31, 0.06) 100%)'
            : 'radial-gradient(ellipse at 50% 35%, rgba(10, 10, 12, 0.12) 0%, rgba(10, 10, 12, 0.45) 82%, rgba(10, 10, 12, 0.65) 100%)',
        }}
      />
    </div>
  );
}