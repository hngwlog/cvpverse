import { beforeEach, describe, expect, it } from 'vitest';
import {
  isSeasonThemeId,
  readStoredSeasonTheme,
  saveStoredSeasonTheme,
  SEASON_THEME_STORAGE_KEY,
  SEASON_THEMES,
} from './seasonTheme';

describe('seasonTheme', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('provides default, christmas, and new-year themes', () => {
    expect(SEASON_THEMES.map(item => item.id)).toEqual(['default', 'christmas', 'new-year']);
    expect(isSeasonThemeId('christmas')).toBe(true);
    expect(isSeasonThemeId('new-year')).toBe(true);
    expect(isSeasonThemeId('halloween')).toBe(false);
  });

  it('reads, persists, and safely falls back to default on invalid storage values', () => {
    expect(readStoredSeasonTheme()).toBe('default');
    saveStoredSeasonTheme('christmas');
    expect(readStoredSeasonTheme()).toBe('christmas');
    saveStoredSeasonTheme('new-year');
    expect(readStoredSeasonTheme()).toBe('new-year');
    localStorage.setItem(SEASON_THEME_STORAGE_KEY, 'unknown');
    expect(readStoredSeasonTheme()).toBe('default');
  });
});
