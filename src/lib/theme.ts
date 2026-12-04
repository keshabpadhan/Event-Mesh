import React, {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useState,
  type ReactNode,
} from 'react';

const THEME_KEY = 'kinetix-theme';

export type Theme = 'light' | 'dark';
export type ThemeMode = 'light' | 'dark' | 'system';

/** Resolve a ThemeMode ('light' | 'dark' | 'system') to an active concrete theme. */
export function resolveTheme(mode: ThemeMode): Theme {
  if (mode === 'light' || mode === 'dark') return mode;
  if (typeof window === 'undefined' || !window.matchMedia) return 'dark';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/** Read the persisted preference ('light' | 'dark' | 'system'), defaulting to 'system'. */
export function getStoredThemeMode(): ThemeMode {
  if (typeof window === 'undefined') return 'system';
  try {
    const stored = localStorage.getItem(THEME_KEY);
    if (stored === 'light' || stored === 'dark' || stored === 'system') return stored;
  } catch {
    // Ignore storage read failures
  }
  return 'system';
}

/** Backward-compatible concrete theme getter. */
export function getStoredTheme(): Theme {
  return resolveTheme(getStoredThemeMode());
}

/** Apply ThemeMode to <html> and persist preference. */
export function applyThemeMode(mode: ThemeMode): Theme {
  const resolved = resolveTheme(mode);
  if (typeof document !== 'undefined') {
    const html = document.documentElement;
    html.dataset.theme = resolved;
    html.dataset.themeMode = mode;
  }
  try {
    localStorage.setItem(THEME_KEY, mode);
  } catch {
    // localStorage may be unavailable in private mode; ignore.
  }
  return resolved;
}

export function applyTheme(theme: Theme): void {
  applyThemeMode(theme);
}

const ThemeContext = createContext<{
  theme: Theme;
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
} | null>(null);

/** Provider holding 3-way Light / Dark / System theme state synced cleanly with OS preference. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>(() => getStoredThemeMode());
  const [theme, setTheme] = useState<Theme>(() => resolveTheme(getStoredThemeMode()));

  useLayoutEffect(() => {
    setTheme(applyThemeMode(mode));

    if (mode !== 'system' || typeof window === 'undefined' || !window.matchMedia) {
      return;
    }

    const mql = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => {
      setTheme(applyThemeMode('system'));
    };
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [mode]);

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setModeState((prev) => {
      const currentResolved = resolveTheme(prev);
      return currentResolved === 'light' ? 'dark' : 'light';
    });
  }, []);

  return React.createElement(
    ThemeContext.Provider,
    { value: { theme, mode, setMode, toggleTheme } },
    children
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used inside ThemeProvider');
  }
  return ctx;
}
