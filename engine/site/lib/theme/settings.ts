import type { ThemeConfig, ThemeMode } from './css.ts';

/** What the browser has to know about the theme. The colours are in the page's CSS. */
export interface ThemeSettings {
  mode: ThemeMode;
  /** Visitors can change between light and dark. */
  switcher: boolean;
}

const MODES: ThemeMode[] = ['system', 'light', 'dark'];

export function getThemeSettings({ mode, switcher }: ThemeConfig = {}): ThemeSettings {
  return { mode: MODES.find((name) => name === mode) ?? 'system', switcher: switcher !== false };
}
