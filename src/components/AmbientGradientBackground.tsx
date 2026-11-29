import React from 'react';

const SPLINE_VIEWER_URL = import.meta.env.VITE_SPLINE_VIEWER_URL as string | undefined;

/**
 * Full-viewport animated mesh gradient background inspired by Spline's
 * "Animated Gradient Background for Web" (obsidian, cobalt blue, deep teal,
 * emerald, and indigo luminescence). If a public published Spline Viewer URL
 * (e.g. https://my.spline.design/...) is configured via VITE_SPLINE_VIEWER_URL,
 * it overlays seamlessly on top of the gradient canvas.
 */
export function AmbientGradientBackground() {
  return (
    <div
      aria-hidden="true"
      className="no-print fixed inset-0 z-0 overflow-hidden pointer-events-none bg-[#060911]"
    >
      {/* Animated multi-layered fluid mesh gradient */}
      <div className="absolute inset-0 opacity-90">
        {/* Luminous cobalt/periwinkle upper-left wash */}
        <div
          className="kinetix-orb-1 absolute -top-[18%] -left-[12%] w-[68vw] h-[68vw] max-w-[920px] max-h-[920px] rounded-full blur-[110px]"
          style={{
            background:
              'radial-gradient(circle at 40% 40%, rgba(59, 130, 246, 0.52) 0%, rgba(37, 99, 235, 0.28) 42%, rgba(8, 12, 20, 0) 72%)',
          }}
        />

        {/* Deep royal-indigo & slate-blue lower-left drift */}
        <div
          className="kinetix-orb-2 absolute -bottom-[24%] left-[6%] w-[64vw] h-[64vw] max-w-[880px] max-h-[880px] rounded-full blur-[120px]"
          style={{
            background:
              'radial-gradient(circle at 50% 50%, rgba(79, 70, 229, 0.42) 0%, rgba(30, 64, 175, 0.28) 45%, rgba(8, 12, 20, 0) 74%)',
          }}
        />

        {/* Deep emerald-teal center-right abyss */}
        <div
          className="kinetix-orb-3 absolute top-[14%] -right-[14%] w-[62vw] h-[62vw] max-w-[860px] max-h-[860px] rounded-full blur-[115px]"
          style={{
            background:
              'radial-gradient(circle at 50% 50%, rgba(14, 116, 144, 0.44) 0%, rgba(6, 95, 70, 0.28) 44%, rgba(8, 12, 20, 0) 72%)',
          }}
        />

        {/* Soft Kinetic Cyan atmospheric highlight */}
        <div
          className="kinetix-orb-4 absolute bottom-[8%] right-[16%] w-[46vw] h-[46vw] max-w-[640px] max-h-[640px] rounded-full blur-[100px]"
          style={{
            background:
              'radial-gradient(circle at 50% 50%, rgba(0, 229, 255, 0.2) 0%, rgba(29, 78, 216, 0.22) 48%, rgba(8, 12, 20, 0) 74%)',
          }}
        />
      </div>

      {/* Optional published Spline Viewer iframe when configured */}
      {SPLINE_VIEWER_URL && (
        <iframe
          src={SPLINE_VIEWER_URL}
          title="Spline 3D Background"
          className="absolute inset-0 w-full h-full border-0 opacity-85"
          loading="lazy"
        />
      )}

      {/* Subtle dark vignette to preserve sharp contrast under tactical glass panels */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at 50% 35%, rgba(8, 12, 20, 0.18) 0%, rgba(8, 12, 20, 0.68) 78%, rgba(6, 9, 17, 0.88) 100%)',
        }}
      />
    </div>
  );
}
