import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { recall, remember } from '@/lib/storage';
import type { ThemeMode } from '@/lib/theme/css';

interface ThemeStore {
  /** What the visitor chose, now or on an earlier visit */
  theme?: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
}

export const useThemeStore = create<ThemeStore>()(
  persist((set) => ({ setTheme: (theme) => set({ theme }) }), {
    name: 'theme-storage',
    storage: createJSONStorage(() => ({ getItem: recall, setItem: remember, removeItem: remember })),
  }),
);

export const DARK_QUERY = '(prefers-color-scheme: dark)';

export function applyTheme(theme: ThemeMode) {
  const effective = theme === 'system' ? (window.matchMedia(DARK_QUERY).matches ? 'dark' : 'light') : theme;
  const root = document.documentElement;
  root.classList.remove('light', 'dark');
  root.classList.add(effective);
  root.setAttribute('data-theme', effective);
}
