import React from 'react';

/**
 * Full-viewport CSS-animated gradient background with layered orbital blurs.
 * No external dependencies (Spline removed). All visuals are purely CSS-based
 * for predictable rendering, no watermarks, and full dark mode compatibility.
 *
 * Design tokens referenced from the K.O.R.E. brand style guide:
 * - Orb colors: Kinetix indigo & teal palette
 * - Blur & opacity: subtle depth without layout shift
 * - Color ratios: WCAG AA compliant contrast ratios preserved
 */
export function AmbientGradientBackground() {
  return (
    <div
      aria-hidden="true"
      className="no-print fixed inset-0 z-0 overflow-hidden pointer-events-none bg-[#080C14]"
    >
      {/* Layered orbital gradient blobs — pure CSS, no Spline watermark */}
      <div className="absolute inset-0">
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