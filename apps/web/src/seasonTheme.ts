export type SeasonThemeId = 'default' | 'christmas' | 'new-year';

export type SeasonThemeOption = {
  id: SeasonThemeId;
  label: string;
  shortLabel: string;
  icon: string;
  description: string;
};

export const SEASON_THEME_STORAGE_KEY = 'cvp-season-theme';

export const SEASON_THEMES: readonly SeasonThemeOption[] = [
  {
    id: 'default',
    label: 'Mặc định',
    shortLabel: 'Nắng sớm',
    icon: '☀️',
    description: 'Nắng sớm CVP với lá rơi nhẹ.',
  },
  {
    id: 'christmas',
    label: 'Giáng sinh',
    shortLabel: 'Giáng sinh',
    icon: '❄️',
    description: 'Tuyết rơi nhẹ, ánh đèn ấm, sắc xanh thông và đỏ.',
  },
  {
    id: 'new-year',
    label: 'Năm mới / Tết',
    shortLabel: 'Năm mới',
    icon: '🌸',
    description: 'Hoa đào, hoa mai rơi và pháo hoa nhẹ.',
  },
] as const;

export function isSeasonThemeId(value: unknown): value is SeasonThemeId {
  return value === 'default' || value === 'christmas' || value === 'new-year';
}

export function readStoredSeasonTheme(): SeasonThemeId {
  try {
    const raw = localStorage.getItem(SEASON_THEME_STORAGE_KEY);
    return isSeasonThemeId(raw) ? raw : 'default';
  } catch {
    return 'default';
  }
}

export function saveStoredSeasonTheme(theme: SeasonThemeId): void {
  try {
    localStorage.setItem(SEASON_THEME_STORAGE_KEY, theme);
  } catch {
    /* Storage is optional. */
  }
}
