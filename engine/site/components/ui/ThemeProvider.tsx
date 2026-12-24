import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { MotionConfig } from 'framer-motion';
import { applyTheme, DARK_QUERY, useThemeStore } from '@/lib/stores/themeStore';
import type { ThemeSettings } from '@/lib/theme/settings';

const ThemeContext = createContext<ThemeSettings>({ mode: 'system', switcher: true });

/** Whether the page is light, dark or as the visitor's device is set, and how to change it. */
export function useTheme() {
  const { mode, switcher } = useContext(ThemeContext);
  const { theme: chosen, setTheme } = useThemeStore();

  // Without a button, nobody could undo an earlier choice
  return { theme: (switcher && chosen) || mode, setTheme, switcher };
}

function ThemeClass() {
  const { theme } = useTheme();

  useEffect(() => {
    applyTheme(theme);
    if (theme !== 'system') return;

    const media = window.matchMedia(DARK_QUERY);
    const onChange = () => applyTheme(theme);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [theme]);

  return null;
}

export function ThemeProvider({ mode, switcher, children }: ThemeSettings & { children: ReactNode }) {
  return (
    <ThemeContext.Provider value={{ mode, switcher }}>
      <ThemeClass />
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </ThemeContext.Provider>
  );
}
