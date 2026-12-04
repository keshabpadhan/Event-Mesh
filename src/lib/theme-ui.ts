import { useTheme } from './theme';

/** Returns the light-mode variant when theme === 'light', else the dark variant. */
export function lightDark(light: string, dark: string) {
  const { theme } = useTheme();
  return theme === 'light' ? light : dark;
}

/**
 * Theme-aware semantic class groups for Kinetix.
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
      : 'bg-[#0a0a0c] text-[#f4f4f5] min-h-screen',

    // ---------- Surfaces ----------
    // Primary card/panel surface
    surface: isLight
      ? 'bg-[#FFFFFF] border border-[#023047]/12 rounded-2xl shadow-[0_2px_8px_rgba(2,48,71,0.04),0_10px_24px_rgba(2,48,71,0.05)]'
      : 'bg-[#121215] border border-[#26262c] rounded-2xl',
    // Secondary/lighter surface (field app cards, etc.)
    surfaceSoft: isLight
      ? 'bg-[#8ECAE6]/12 border border-[#023047]/12 rounded-xl shadow-sm'
      : 'bg-[#1a1a1f] border border-[#26262c] rounded-xl',
    // Tertiary surface (darker panel)
    surfacePanel: isLight
      ? 'bg-[#FFFFFF] border border-[#023047]/12 rounded-2xl shadow-[0_2px_8px_rgba(2,48,71,0.04),0_10px_24px_rgba(2,48,71,0.05)]'
      : 'bg-[#121215] border border-[#26262c] rounded-2xl',
    // Hover state for surfaces
    surfaceHover: isLight ? 'hover:bg-[#8ECAE6]/15' : 'hover:bg-[#1a1a1f]',

    // ---------- Borders ----------
    border: isLight ? 'border-[#023047]/15' : 'border-[#26262c]',
    borderSoft: isLight ? 'border-[#219EBC]/30' : 'border-[#26262c]/70',
    borderFocus: isLight ? 'border-[#219EBC]' : 'border-[#a1a1aa]',

    // ---------- Text ----------
    textPrimary: isLight ? 'text-[#023047]' : 'text-[#f4f4f5]',
    textSecondary: isLight ? 'text-[#023047]/90' : 'text-[#e4e4e7]',
    textBody: isLight ? 'text-[#023047]/85' : 'text-[#a1a1aa]',
    textMuted: isLight ? 'text-[#023047]/65' : 'text-[#71717a]',
    textOnPrimary: isLight ? 'text-[#FFFFFF]' : 'text-[#0a0a0c]',

    // ---------- Interactive ----------
    hover: isLight ? 'hover:bg-[#8ECAE6]/20' : 'hover:bg-[#1a1a1f]',
    active: isLight ? 'active:bg-[#219EBC]/20' : 'active:bg-[#26262c]',

    // ---------- Buttons ----------
    // Primary brand button — deep-space-blue in light, crisp off-white in dark monochrome
    btnPrimary: isLight
      ? 'bg-[#023047] hover:bg-[#219EBC] text-[#FFFFFF] shadow-[0_0_12px_rgba(2,48,71,0.22)]'
      : 'bg-[#f4f4f5] hover:bg-[#e4e4e7] text-[#0a0a0c] border border-[#f4f4f5]/20',
    btnPrimaryText: isLight ? 'text-[#FFFFFF]' : 'text-[#0a0a0c]',
    // Ghost / secondary button
    btnGhost: isLight
      ? 'bg-[#FFFFFF] border border-[#023047]/20 text-[#023047] hover:bg-[#8ECAE6]/15 hover:border-[#219EBC]'
      : 'bg-[#1a1a1f] border border-[#26262c] text-[#a1a1aa] hover:text-[#f4f4f5] hover:border-[#3f3f46]',
    // Danger (unchanged across themes)
    btnDanger: 'bg-[#EF4444] hover:bg-rose-500 text-white',
    btnSuccess: 'bg-[#10B981] hover:bg-emerald-400 text-[#0a0a0c]',

    // ---------- Inputs ----------
    input: isLight
      ? 'bg-[#FFFFFF] border border-[#023047]/20 text-[#023047] placeholder-[#023047]/50 focus:border-[#219EBC] focus:ring-[#8ECAE6]'
      : 'bg-[#0a0a0c] border border-[#26262c] text-[#f4f4f5] placeholder:text-[#71717a] focus:border-[#a1a1aa] focus:ring-[#f4f4f5]/20',
    inputPlaceholder: isLight ? 'placeholder-[#023047]/50' : 'placeholder:text-[#71717a]',
    inputLabel: isLight ? 'text-[#023047]' : 'text-[#e4e4e7]',
    inputHelper: isLight ? 'text-[#023047]/65' : 'text-[#71717a]',

    // ---------- Misc ----------
    skeleton: isLight ? 'bg-[#8ECAE6]/25 animate-pulse' : 'bg-[#1a1a1f] animate-pulse',
    divider: isLight ? 'divide-[#023047]/15' : 'divide-[#26262c]',
    shadow: isLight ? 'shadow-sm' : 'shadow-none',

    // ---------- Status chips / dots ----------
    dotLive: isLight ? 'bg-[#10B981] shadow-[0_0_8px_#10B981]' : 'bg-[#10B981] shadow-[0_0_8px_#10B981]',
    dotReconnecting: isLight
      ? 'bg-[#FFB703] animate-pulse'
      : 'bg-[#F59E0B] animate-pulse',

    // ---------- KPI strip ----------
    kpiStrip: isLight
      ? 'bg-[#FFFFFF] border border-[#023047]/15 shadow-sm divide-y sm:divide-y-0 sm:divide-x divide-[#023047]/15'
      : 'bg-[#121215] border border-[#26262c] divide-y sm:divide-y-0 sm:divide-x divide-[#26262c]',
    kpiItem: isLight ? 'hover:bg-[#8ECAE6]/15 transition-colors' : 'hover:bg-[#1a1a1f] transition-colors',
    kpiValue: isLight ? 'text-[#023047]' : 'text-[#f4f4f5]',
    kpiLabel: isLight ? 'text-[#023047]/65' : 'text-[#71717a]',
    kpiDotDanger: isLight
      ? 'bg-[#FB8500] shadow-[0_0_8px_rgba(251,133,0,0.6)]'
      : 'bg-[#EF4444] shadow-[0_0_8px_rgba(239,68,68,0.6)]',
    kpiDotWarn: isLight
      ? 'bg-[#FFB703] shadow-[0_0_8px_rgba(255,183,3,0.6)]'
      : 'bg-[#F59E0B] shadow-[0_0_8px_rgba(245,158,11,0.6)]',
    kpiDotNeutral: isLight ? 'bg-[#219EBC]' : 'bg-[#71717a]',

    // ---------- Map ----------
    mapContainer: isLight
      ? 'border border-[#023047]/15 bg-[#FFFFFF]'
      : 'border border-[#26262c] bg-[#0a0a0c]',
    mapHudBtn: isLight
      ? 'bg-[#FFFFFF] border border-[#023047]/20 text-[#023047] hover:border-[#219EBC] hover:text-[#219EBC] shadow-sm'
      : 'bg-[#121215] border border-[#26262c] text-[#e4e4e7] hover:bg-[#1a1a1f] hover:border-[#3f3f46] hover:text-[#f4f4f5]',
    mapLegend: isLight
      ? 'bg-[#FFFFFF] border border-[#023047]/15 text-[#023047] shadow-sm'
      : 'bg-[#121215] border border-[#26262c] text-[#a1a1aa]',
    isLight,
    theme,
  };
}
