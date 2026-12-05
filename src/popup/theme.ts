import type { CSSProperties } from 'react';
import { isThemeMode, themesConfig, type ThemeMode } from '@web-authenticator/core/themeTokens';

const THEME_KEY = 'themeMode';

export const themeLabels: Record<ThemeMode, string> = {
  light: 'themeLight',
  dark: 'themeDark',
  'deep-blue': 'themeDeepBlue',
  'liquid-glass': 'themeLiquidGlass',
};

export function getInitialTheme(): ThemeMode {
  const saved = localStorage.getItem(THEME_KEY);
  if (isThemeMode(saved)) return saved;
  return matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

export function saveTheme(mode: ThemeMode): void {
  localStorage.setItem(THEME_KEY, mode);
}

export function getThemeStyle(mode: ThemeMode): CSSProperties {
  const { colors, components, mode: colorScheme } = themesConfig[mode];
  return {
    colorScheme,
    '--bg': components.bodyBg,
    '--surface': colors.background.paper,
    '--text': colors.text.primary,
    '--muted': colors.text.secondary,
    '--divider': colors.divider,
    '--accent': colors.primary.main,
    '--accent-light': colors.primary.light,
    '--accent-dark': colors.primary.dark,
    '--accent-text': colors.primary.contrastText,
    '--error': colorScheme === 'light' ? colors.error.dark : colors.error.light,
    '--warning': colorScheme === 'light' ? colors.warning.dark : colors.warning.main,
    '--input-bg': components.inputBg,
    '--input-border': components.inputBorder,
    '--focus': components.inputFocusBorder,
    '--card-bg': components.cardBg,
    '--card-border': components.cardBorder,
    '--card-shadow': components.cardShadow,
    '--hover': components.listItemHoverBg,
    '--progress-bg': components.progressBg,
    '--progress-bar': components.progressBar,
  } as CSSProperties;
}
