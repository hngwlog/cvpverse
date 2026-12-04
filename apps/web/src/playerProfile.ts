export type PlayerRole = 'student' | 'alumni' | 'visitor';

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
  { value: '#4b8ea8', label: 'Xanh lam' },
  { value: '#4b7f67', label: 'Xanh lá' },
  { value: '#b85d4b', label: 'Đỏ gạch' },
  { value: '#665b94', label: 'Tím than' },
];

export const AVATAR_ASSET_MANIFEST = {
  hairStyle: [{ value: 'short', label: 'Tóc ngắn' }, { value: 'long', label: 'Tóc dài' }],
  clothing: [
    { value: 'uniform', label: 'Đồng phục mẫu (không chính thức)' },
    { value: 'casual', label: 'Áo thường ngày' },
  ],
  pants: [
    { value: 'navy', label: 'Quần xanh đậm' },
    { value: 'charcoal', label: 'Quần xám than' },
    { value: 'pleated', label: 'Váy xếp ly' },
  ],
  accessory: [{ value: 'none', label: 'Không đeo' }, { value: 'glasses', label: 'Kính' }],
  skinColor: SKIN_SWATCHES,
  hairColor: HAIR_SWATCHES,
  accentColor: ACCENT_SWATCHES,
} as const;

export type PlayerAppearance = {
  -readonly [Layer in keyof typeof AVATAR_ASSET_MANIFEST]: typeof AVATAR_ASSET_MANIFEST[Layer][number]['value'];
};

export const DEFAULT_APPEARANCE: PlayerAppearance = {
  hairStyle: 'short',
  clothing: 'uniform',
  pants: 'navy',
  accessory: 'none',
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

const STORAGE_VERSION = 1;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function assetId<Id extends string>(value: unknown, options: readonly { value: Id }[], fallback: Id): Id {
  return options.find(option => option.value === value)?.value ?? fallback;
}

export function normalizeAppearance(value: unknown): PlayerAppearance {
  const appearance = isRecord(value) ? value : {};
  const assets = AVATAR_ASSET_MANIFEST;
  const defaults = DEFAULT_APPEARANCE;
  return {
    hairStyle: assetId(appearance.hairStyle, assets.hairStyle, defaults.hairStyle),
    clothing: assetId(appearance.clothing, assets.clothing, defaults.clothing),
    pants: assetId(appearance.pants, assets.pants, defaults.pants),
    accessory: assetId(appearance.accessory, assets.accessory, defaults.accessory),
    skinColor: assetId(appearance.skinColor, assets.skinColor, defaults.skinColor),
    hairColor: assetId(appearance.hairColor, assets.hairColor, defaults.hairColor),
    accentColor: assetId(appearance.accentColor, assets.accentColor, defaults.accentColor),
  };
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
    if (!isRecord(parsed)) return DEFAULT_GUEST_PROFILE;
    const legacy = !('version' in parsed);
    const rec = legacy ? parsed : parsed.profile;
    if ((!legacy && parsed.version !== STORAGE_VERSION) || !isRecord(rec)) return DEFAULT_GUEST_PROFILE;
    const appearance = legacy && isRecord(rec.appearance)
      ? {
          ...rec.appearance,
          hairStyle: rec.appearance.gender === 'female' ? 'long' : 'short',
          pants: rec.appearance.gender === 'female' ? 'pleated' : 'navy',
        }
      : rec.appearance;
    return {
      displayName: typeof rec.displayName === 'string' ? rec.displayName.slice(0, 30) : '',
      cohort: typeof rec.cohort === 'string' && CVP_COHORTS.some(c => c.value === rec.cohort) ? rec.cohort : '',
      className: typeof rec.className === 'string' && CVP_CLASSES.some(c => c.value === rec.className) ? rec.className : '',
      role: rec.role === 'student' || rec.role === 'alumni' || rec.role === 'visitor' ? rec.role : 'student',
      appearance: normalizeAppearance(appearance),
    };
  } catch {
    return DEFAULT_GUEST_PROFILE;
  }
}

export function saveStoredGuestProfile(profile: GuestProfile): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: STORAGE_VERSION, profile }));
  } catch {
    /* Local storage is optional. */
  }
}

export function hexToColorNumber(hex: string, fallback: number): number {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return fallback;
  return Number.parseInt(clean, 16);
}
