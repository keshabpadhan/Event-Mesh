import { useTheme } from './theme';

/** Returns the light-mode variant when theme === 'light', else the dark variant. */
export function lightDark(light: string, dark: string) {
  const { theme } = useTheme();
  return theme === 'light' ? light : dark;
}

/**
 * Theme-aware semantic class groups for K.O.R.E.
 * Dark mode values are preserved; light mode uses:
 * --sky-blue-light: #8ecae6, --blue-green: #219ebc, --deep-space-blue: #023047,
 * --amber-flame: #ffb703, --princeton-orange: #fb8500.
 */
export function useThemeUI() {
  const { theme } = useTheme();
  const isLight = theme === 'light';

  return {
    // ---------- Layout ----------
    page: isLight
      ? 'bg-[#F4FAFD] text-[#023047] min-h-screen'
      : 'bg-transparent text-slate-100 min-h-screen',

    // ---------- Surfaces ----------
    // Primary card/panel surface
    surface: isLight
      ? 'bg-[#FFFFFF] border border-[#023047]/12 rounded-2xl shadow-[0_2px_8px_rgba(2,48,71,0.04),0_10px_24px_rgba(2,48,71,0.05)]'
      : 'bg-slate-900/80 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl',
    // Secondary/lighter surface (field app cards, etc.)
    surfaceSoft: isLight
      ? 'bg-[#8ECAE6]/12 border border-[#023047]/12 rounded-xl shadow-sm'
      : 'bg-[#0F172A]/80 backdrop-blur-md border border-[#1E293B] rounded-xl',
    // Tertiary surface (darker panel)
    surfacePanel: isLight
      ? 'bg-[#FFFFFF] border border-[#023047]/12 rounded-2xl shadow-[0_2px_8px_rgba(2,48,71,0.04),0_10px_24px_rgba(2,48,71,0.05)]'
      : 'bg-slate-900/80 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl',
    // Hover state for surfaces
    surfaceHover: isLight ? 'hover:bg-[#8ECAE6]/15' : 'hover:bg-white/[0.02]',

    // ---------- Borders ----------
    border: isLight ? 'border-[#023047]/15' : 'border-white/10',
    borderSoft: isLight ? 'border-[#219EBC]/30' : 'border-white/[0.05]',
    borderFocus: isLight ? 'border-[#219EBC]' : 'border-[#06B6D4]',

    // ---------- Text ----------
    textPrimary: isLight ? 'text-[#023047]' : 'text-slate-100',
    textSecondary: isLight ? 'text-[#023047]/90' : 'text-slate-200',
    textBody: isLight ? 'text-[#023047]/85' : 'text-slate-300',
    textMuted: isLight ? 'text-[#023047]/65' : 'text-slate-400',
    textOnPrimary: isLight ? 'text-[#FFFFFF]' : 'text-[#0F172A]',

    // ---------- Interactive ----------
    hover: isLight ? 'hover:bg-[#8ECAE6]/20' : 'hover:bg-white/[0.04]',
    active: isLight ? 'active:bg-[#219EBC]/20' : 'active:bg-white/[0.08]',

    // ---------- Buttons ----------
    // Primary brand button — deep-space-blue in light, cyan in dark
    btnPrimary: isLight
      ? 'bg-[#023047] hover:bg-[#219EBC] text-[#FFFFFF] shadow-[0_0_12px_rgba(2,48,71,0.22)]'
      : 'bg-[#06B6D4] hover:bg-[#22D3EE] text-[#0F172A] shadow-[0_0_12px_rgba(6,182,212,0.3)]',
    btnPrimaryText: isLight ? 'text-[#FFFFFF]' : 'text-[#0F172A]',
    // Ghost / secondary button
    btnGhost: isLight
      ? 'bg-[#FFFFFF] border border-[#023047]/20 text-[#023047] hover:bg-[#8ECAE6]/15 hover:border-[#219EBC]'
      : 'bg-slate-800/50 border border-white/10 text-slate-400 hover:text-slate-100 hover:border-white/20',
    // Danger (unchanged across themes)
    btnDanger: 'bg-[#EF4444] hover:bg-rose-500 text-white',
    btnSuccess: 'bg-[#10B981] hover:bg-emerald-400 text-[#0F172A]',

    // ---------- Inputs ----------
    input: isLight
      ? 'bg-[#FFFFFF] border border-[#023047]/20 text-[#023047] placeholder-[#023047]/50 focus:border-[#219EBC] focus:ring-[#8ECAE6]'
      : 'bg-[#080C14] border border-[#273549] text-slate-100 placeholder:text-slate-500 focus:border-[#06B6D4] focus:ring-[#06B6D4]',
    inputPlaceholder: isLight ? 'placeholder-[#023047]/50' : 'placeholder:text-slate-500',
    inputLabel: isLight ? 'text-[#023047]' : 'text-slate-200',
    inputHelper: isLight ? 'text-[#023047]/65' : 'text-slate-500',

    // ---------- Misc ----------
    skeleton: isLight ? 'bg-[#8ECAE6]/25 animate-pulse' : 'bg-slate-800/60 animate-pulse',
    divider: isLight ? 'divide-[#023047]/15' : 'divide-white/[0.07]',
    shadow: isLight ? 'shadow-sm' : 'shadow-2xl',

    // ---------- Status chips / dots ----------
    dotLive: isLight ? 'bg-[#10B981] shadow-[0_0_8px_#10B981]' : 'bg-[#10B981] shadow-[0_0_8px_#10B981]',
    dotReconnecting: isLight
      ? 'bg-[#FFB703] animate-pulse'
      : 'bg-[#F59E0B] animate-pulse',

    // ---------- KPI strip ----------
    kpiStrip: isLight
      ? 'bg-[#FFFFFF] border border-[#023047]/15 shadow-sm divide-y sm:divide-y-0 sm:divide-x divide-[#023047]/15'
      : 'bg-slate-900/80 backdrop-blur-xl border border-white/10 shadow-2xl divide-y sm:divide-y-0 sm:divide-x divide-white/10',
    kpiItem: isLight ? 'hover:bg-[#8ECAE6]/15 transition-colors' : 'hover:bg-white/[0.02] transition-colors',
    kpiValue: isLight ? 'text-[#023047]' : 'text-slate-100',
    kpiLabel: isLight ? 'text-[#023047]/65' : 'text-slate-400',
    kpiDotDanger: isLight
      ? 'bg-[#FB8500] shadow-[0_0_8px_rgba(251,133,0,0.6)]'
      : 'bg-[#EF4444] shadow-[0_0_8px_rgba(239,68,68,0.6)]',
    kpiDotWarn: isLight
      ? 'bg-[#FFB703] shadow-[0_0_8px_rgba(255,183,3,0.6)]'
      : 'bg-[#F59E0B] shadow-[0_0_8px_rgba(245,158,11,0.6)]',
    kpiDotNeutral: isLight ? 'bg-[#219EBC]' : 'bg-slate-600',

    // ---------- Map ----------
    mapContainer: isLight
      ? 'border border-[#023047]/15 bg-[#FFFFFF]'
      : 'border border-[#1E293B] bg-[#080C14]',
    mapHudBtn: isLight
      ? 'bg-[#FFFFFF] border border-[#023047]/20 text-[#023047] hover:border-[#219EBC] hover:text-[#219EBC] shadow-sm'
      : 'bg-[#0F172A]/90 backdrop-blur-md border border-[#1E293B] text-slate-200 hover:border-[#00E5FF]/60 hover:text-[#00E5FF] shadow-lg',
    mapLegend: isLight
      ? 'bg-[#FFFFFF] border border-[#023047]/15 text-[#023047] shadow-sm'
      : 'bg-[#0F172A]/90 backdrop-blur-md border border-[#1E293B] text-slate-300 shadow-lg',
    isLight,
    theme,
  };
}
