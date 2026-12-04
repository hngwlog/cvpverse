import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_APPEARANCE,
  DEFAULT_GUEST_PROFILE,
  readStoredGuestProfile,
  saveStoredGuestProfile,
} from './playerProfile';

const getItem = vi.fn<Storage['getItem']>();
const setItem = vi.fn<Storage['setItem']>();

beforeEach(() => {
  getItem.mockReset().mockReturnValue(null);
  setItem.mockReset().mockImplementation((_key, value) => getItem.mockReturnValue(value));
  vi.stubGlobal('localStorage', { getItem, setItem });
});

afterEach(() => vi.unstubAllGlobals());

describe('guest avatar storage', () => {
  it.each([null, '{', '[]', '{"version":99,"profile":{}}'])(
    'uses defaults for missing, corrupted or unsupported data: %s',
    raw => {
      getItem.mockReturnValue(raw);
      expect(readStoredGuestProfile()).toEqual(DEFAULT_GUEST_PROFILE);
    },
  );

  it('falls back per layer without discarding valid IDs', () => {
    getItem.mockReturnValue(JSON.stringify({
      version: 1,
      profile: { appearance: { hairStyle: 'unknown', skinColor: '#000000', pants: 'charcoal', accessory: null } },
    }));
    expect(readStoredGuestProfile().appearance).toEqual({ ...DEFAULT_APPEARANCE, pants: 'charcoal' });
  });

  it('preserves legacy hair and skirt without saving gender or requiring class details', () => {
    getItem.mockReturnValue(JSON.stringify({
      displayName: 'Mây',
      appearance: { gender: 'female', skinColor: '#8d5a3b', hairColor: '#6e442c', accentColor: '#665b94' },
    }));
    const profile = readStoredGuestProfile();
    expect(profile).toEqual({
      ...DEFAULT_GUEST_PROFILE,
      displayName: 'Mây',
      appearance: {
        ...DEFAULT_APPEARANCE,
        hairStyle: 'long',
        pants: 'pleated',
        skinColor: '#8d5a3b',
        hairColor: '#6e442c',
        accentColor: '#665b94',
      },
    });
    saveStoredGuestProfile(profile);
    expect(setItem).toHaveBeenCalledWith('cvp-guest-profile', JSON.stringify({ version: 1, profile }));
    expect(readStoredGuestProfile()).toEqual(profile);
  });

  it('continues with defaults when storage is unavailable', () => {
    getItem.mockImplementation(() => { throw new DOMException('Storage denied'); });
    setItem.mockImplementation(() => { throw new DOMException('Storage denied'); });
    expect(readStoredGuestProfile()).toEqual(DEFAULT_GUEST_PROFILE);
    expect(() => saveStoredGuestProfile(DEFAULT_GUEST_PROFILE)).not.toThrow();
  });
});
