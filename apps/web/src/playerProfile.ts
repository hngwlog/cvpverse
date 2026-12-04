export type PlayerGender = 'male' | 'female';
export type PlayerRole = 'student' | 'alumni' | 'visitor';

export interface PlayerAppearance {
  gender: PlayerGender;
  skinColor: string;
  hairColor: string;
  accentColor: string;
}

export interface GuestProfile {
  displayName: string;
  cohort: string;
  className: string;
  role: PlayerRole;
  appearance: PlayerAppearance;
}

export interface SwatchOption {
  value: string;
  label: string;
}

export const CVP_COHORTS: ReadonlyArray<{ value: string; label: string }> = [
  { value: '', label: 'Không chọn niên khóa' },
  { value: 'K30', label: 'K30 (2026–2029)' },
  { value: 'K29', label: 'K29 (2025–2028)' },
  { value: 'K28', label: 'K28 (2024–2027)' },
  { value: 'K27', label: 'K27 (2023–2026)' },
  { value: 'K26', label: 'K26 (2022–2025)' },
  { value: 'K25', label: 'K25 (2021–2024)' },
  { value: 'K24', label: 'K24 (2020–2023)' },
  { value: 'K23', label: 'K23 (2019–2022)' },
  { value: 'Cựu HS', label: 'K22 trở về trước (Cựu HS)' },
  { value: 'Khách', label: 'Giáo viên / Khách mời' },
];

export const CVP_CLASSES: ReadonlyArray<{ value: string; label: string }> = [
  { value: '', label: 'Không chọn lớp chuyên' },
  { value: 'Chuyên Toán', label: 'Chuyên Toán' },
  { value: 'Chuyên Tin', label: 'Chuyên Tin' },
  { value: 'Chuyên Lý', label: 'Chuyên Lý' },
  { value: 'Chuyên Hóa', label: 'Chuyên Hóa' },
  { value: 'Chuyên Sinh', label: 'Chuyên Sinh' },
  { value: 'Chuyên Văn', label: 'Chuyên Văn' },
  { value: 'Chuyên Sử', label: 'Chuyên Sử' },
  { value: 'Chuyên Địa', label: 'Chuyên Địa' },
  { value: 'Chuyên Anh', label: 'Chuyên Anh' },
  { value: 'Chuyên Pháp', label: 'Chuyên Pháp' },
  { value: 'Chuyên Nhật', label: 'Chuyên Nhật' },
  { value: 'Khác', label: 'Không chuyên / Khác' },
];

export const PLAYER_ROLES: ReadonlyArray<{ value: PlayerRole; label: string }> = [
  { value: 'student', label: 'Học sinh' },
  { value: 'alumni', label: 'Cựu học sinh' },
  { value: 'visitor', label: 'Khách ghé thăm' },
];

export const SKIN_SWATCHES: ReadonlyArray<SwatchOption> = [
  { value: '#fde2c4', label: 'Da sáng' },
  { value: '#f9cda8', label: 'Da tự nhiên' },
  { value: '#e6b087', label: 'Da ấm' },
  { value: '#c68b61', label: 'Da ngăm' },
  { value: '#8d5a3b', label: 'Da nâu đậm' },
];

export const HAIR_SWATCHES: ReadonlyArray<SwatchOption> = [
  { value: '#24364e', label: 'Tóc xanh đen' },
  { value: '#2a1d17', label: 'Tóc nâu đậm' },
  { value: '#6e442c', label: 'Tóc nâu hạt dẻ' },
  { value: '#425166', label: 'Tóc xám khói' },
  { value: '#7c2f3a', label: 'Tóc đỏ trầm' },
];

export const ACCENT_SWATCHES: ReadonlyArray<SwatchOption> = [
  { value: '#4b8ea8', label: 'Áo xanh CVP' },
  { value: '#4b7f67', label: 'Áo xanh lá' },
  { value: '#b85d4b', label: 'Áo đỏ gạch' },
  { value: '#665b94', label: 'Áo tím than' },
];

export const DEFAULT_APPEARANCE: PlayerAppearance = {
  gender: 'male',
  skinColor: '#f9cda8',
  hairColor: '#24364e',
  accentColor: '#4b8ea8',
};

export const DEFAULT_GUEST_PROFILE: GuestProfile = {
  displayName: '',
  cohort: '',
  className: '',
  role: 'student',
  appearance: DEFAULT_APPEARANCE,
};

const STORAGE_KEY = 'cvp-guest-profile';

function isAllowedHex(value: unknown, list: ReadonlyArray<SwatchOption>): value is string {
  return typeof value === 'string' && list.some(item => item.value === value);
}

export function formatClassCohort(cohort: string, className: string): string {
  const parts = [cohort.trim(), className.trim()].filter(Boolean);
  return parts.join(' · ').slice(0, 24);
}

export function formatShortClassTag(classCohort?: string): string {
  if (!classCohort) return '';
  return classCohort.replace(/Chuyên\s+/gi, '').trim().slice(0, 14);
}

export function parseClassCohort(value?: string): { cohort: string; className: string } {
  if (!value) return { cohort: '', className: '' };
  const parts = value.split('·').map(item => item.trim()).filter(Boolean);
  let cohort = '';
  let className = '';
  for (const part of parts) {
    if (!cohort && CVP_COHORTS.some(item => item.value === part)) {
      cohort = part;
    } else if (!className && CVP_CLASSES.some(item => item.value === part)) {
      className = part;
    } else if (!className) {
      const matched = CVP_CLASSES.find(item => item.value.toLowerCase().endsWith(part.toLowerCase()));
      if (matched) className = matched.value;
    }
  }
  return { cohort, className };
}

export function roleLabel(role: PlayerRole): string {
  return PLAYER_ROLES.find(item => item.value === role)?.label ?? 'Học sinh';
}

export function readStoredGuestProfile(): GuestProfile {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_GUEST_PROFILE;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return DEFAULT_GUEST_PROFILE;
    const rec = parsed as Record<string, unknown>;
    const app = (typeof rec.appearance === 'object' && rec.appearance !== null
      ? rec.appearance
      : {}) as Record<string, unknown>;
    return {
      displayName: typeof rec.displayName === 'string' ? rec.displayName.slice(0, 30) : '',
      cohort: typeof rec.cohort === 'string' && CVP_COHORTS.some(c => c.value === rec.cohort) ? rec.cohort : '',
      className: typeof rec.className === 'string' && CVP_CLASSES.some(c => c.value === rec.className) ? rec.className : '',
      role: rec.role === 'student' || rec.role === 'alumni' || rec.role === 'visitor' ? rec.role : 'student',
      appearance: {
        gender: app.gender === 'female' ? 'female' : 'male',
        skinColor: isAllowedHex(app.skinColor, SKIN_SWATCHES) ? app.skinColor : DEFAULT_APPEARANCE.skinColor,
        hairColor: isAllowedHex(app.hairColor, HAIR_SWATCHES) ? app.hairColor : DEFAULT_APPEARANCE.hairColor,
        accentColor: isAllowedHex(app.accentColor, ACCENT_SWATCHES) ? app.accentColor : DEFAULT_APPEARANCE.accentColor,
      },
    };
  } catch {
    return DEFAULT_GUEST_PROFILE;
  }
}

export function saveStoredGuestProfile(profile: GuestProfile): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    /* Local storage is optional. */
  }
}

export function hexToColorNumber(hex: string, fallback: number): number {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return fallback;
  return Number.parseInt(clean, 16);
}

export function lightenColor(color: number, amount = 34): number {
  const r = Math.min(255, ((color >> 16) & 0xff) + amount);
  const g = Math.min(255, ((color >> 8) & 0xff) + amount);
  const b = Math.min(255, (color & 0xff) + amount);
  return (r << 16) | (g << 8) | b;
}
