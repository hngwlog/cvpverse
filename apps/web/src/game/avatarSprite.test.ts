import { describe, expect, it } from 'vitest';
import { DEFAULT_APPEARANCE, type PlayerAppearance } from '../playerProfile';
import {
  AVATAR_DIRECTIONS,
  AVATAR_FRAME_HEIGHT,
  AVATAR_FRAME_WIDTH,
  AVATAR_WALK_FRAME_COUNT,
  composeAvatarFrame,
} from './avatarSprite';

const customized: PlayerAppearance = {
  ...DEFAULT_APPEARANCE,
  hairStyle: 'long',
  clothing: 'casual',
  pants: 'charcoal',
  accessory: 'glasses',
};

describe('shared pixel avatar', () => {
  it.each(AVATAR_DIRECTIONS)('keeps the %s idle and walking layers inside the same canvas and foot line', direction => {
    const frames = Array.from({ length: AVATAR_WALK_FRAME_COUNT }, (_, frame) =>
      composeAvatarFrame(customized, direction, frame),
    );
    for (const frame of frames) {
      const bottom = Math.max(...frame.map(rect => rect.y + rect.height));
      expect(bottom).toBe(41);
      expect(frame.every(({ x, y, width, height, color }) =>
        [x, y, width, height].every(Number.isInteger)
        && width > 0 && height > 0 && x >= 0 && y >= 0
        && x + width <= AVATAR_FRAME_WIDTH && y + height <= AVATAR_FRAME_HEIGHT
        && /^#[\da-f]{6}$/i.test(color),
      )).toBe(true);
    }
    expect(frames[1]).not.toEqual(frames[0]);
    expect(frames[3]).not.toEqual(frames[1]);
  });

  it('uses front-facing idle for the default preview and aligns mirrored side layers', () => {
    expect(composeAvatarFrame(DEFAULT_APPEARANCE)).toEqual(composeAvatarFrame(DEFAULT_APPEARANCE, 'down', 0));
    expect(composeAvatarFrame(customized, 'left', 1)).toEqual(composeAvatarFrame(customized, 'right', 1).map(rect => ({
      ...rect,
      x: AVATAR_FRAME_WIDTH - rect.x - rect.width,
    })));
  });

  it('composes each independent appearance layer, with glasses hidden from behind', () => {
    const patches: Partial<PlayerAppearance>[] = [
      { hairStyle: 'long' },
      { skinColor: '#8d5a3b' },
      { hairColor: '#6e442c' },
      { clothing: 'casual' },
      { accentColor: '#4b7f67' },
      { pants: 'charcoal' },
      { pants: 'pleated' },
      { accessory: 'glasses' },
    ];
    const idle = composeAvatarFrame(DEFAULT_APPEARANCE);
    for (const patch of patches) {
      expect(composeAvatarFrame({ ...DEFAULT_APPEARANCE, ...patch })).not.toEqual(idle);
    }
    expect(composeAvatarFrame({ ...DEFAULT_APPEARANCE, accessory: 'glasses' }, 'up'))
      .toEqual(composeAvatarFrame(DEFAULT_APPEARANCE, 'up'));
  });
});
