import { normalizeAppearance, type PlayerAppearance } from '../playerProfile';

export const AVATAR_FRAME_WIDTH = 36;
export const AVATAR_FRAME_HEIGHT = 42;
export const AVATAR_ORIGIN = { x: 0.5, y: 1 } as const;
export const AVATAR_DIRECTIONS = ['down', 'up', 'left', 'right'] as const;
export const AVATAR_WALK_FRAME_COUNT = 4;

export type AvatarDirection = (typeof AVATAR_DIRECTIONS)[number];

export interface AvatarPixelRect {
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
}

export function avatarTextureKey(direction: AvatarDirection, frame = 0, prefix = 'player'): string {
  return `${prefix}-${direction}-${frame}`;
}

const OUTLINE = '#1b293b';
const SHOE = '#263547';
const WHITE = '#ffffff';
const IRIS = '#4b749f';
const CHEEK = '#db8992';
const GLASSES = '#475e77';

function shade(color: string, amount: number): string {
  const channels = [1, 3, 5].map(offset => {
    const value = Number.parseInt(color.slice(offset, offset + 2), 16) + amount;
    return Math.min(255, Math.max(0, value)).toString(16).padStart(2, '0');
  });
  return `#${channels.join('')}`;
}

/** One pixel-art composition for the setup preview and all on-foot game textures. */
export function composeAvatarFrame(
  appearance: PlayerAppearance,
  direction: AvatarDirection = 'down',
  frame = 0,
): readonly AvatarPixelRect[] {
  const { skinColor, hairColor, hairStyle, accentColor, clothing, pants, accessory } = normalizeAppearance(appearance);
  const pixels: AvatarPixelRect[] = [];
  const side = direction === 'left' || direction === 'right';
  const longHair = hairStyle === 'long';
  const uniform = clothing === 'uniform';
  const shirt = uniform ? '#fdfcf7' : accentColor;
  const shirtShade = uniform ? '#e1e8f0' : shade(shirt, -20);
  const bottoms = pants === 'charcoal' ? '#48434b' : '#2a4568';
  const bottomsShade = shade(bottoms, -20);
  const hairShade = shade(hairColor, -22);
  const hairHighlight = shade(hairColor, 38);
  const step = frame === 1 ? -1 : frame === 3 ? 1 : 0;
  const bob = step === 0 ? 0 : -1;

  // Author one side pose and mirror every layer about the same foot anchor.
  const fill = (color: string, x: number, y: number, width: number, height: number) => {
    const left = direction === 'left' ? AVATAR_FRAME_WIDTH - x - width : x;
    pixels.push({ x: left, y, width, height, color });
  };
  const oval = (color: string, x: number, y: number, width: number, height: number) => {
    for (let row = 0; row < height; row += 1) {
      const dy = (2 * row + 1) / height - 1;
      const inset = Math.floor(width * (1 - Math.sqrt(1 - dy * dy)) / 2);
      fill(color, x + inset, y + row, width - 2 * inset, 1);
    }
  };

  // Back hair, shoes, pants, and shirt are drawn behind the head and accessories.
  if (longHair && direction !== 'up') {
    fill(OUTLINE, 8, 14 + bob, 20, 14);
    fill(hairShade, 9, 15 + bob, 18, 12);
    fill(hairColor, 10, 15 + bob, 16, 10);
  }

  const stride = side ? step * 2 : 0;
  const leftFootY = 35 - (step < 0 ? 2 : 0);
  const rightFootY = 35 - (step > 0 ? 2 : 0);
  const feet = side
    ? [{ x: 13 - stride, y: leftFootY }, { x: 17 + stride, y: rightFootY }]
    : [{ x: 11, y: leftFootY }, { x: 19, y: rightFootY }];
  for (const foot of feet) {
    fill(OUTLINE, foot.x, foot.y, 6, 6);
    fill(SHOE, foot.x + 1, foot.y + 1, 4, 3);
    fill(WHITE, foot.x + 1, foot.y + 4, 4, 1);
  }

  fill(OUTLINE, 10, 22 + bob, 16, 14);
  fill(bottoms, 11, 30 + bob, 14, 5);
  if (pants === 'pleated') {
    fill(bottomsShade, 14, 31 + bob, 1, 4);
    fill(bottomsShade, 21, 31 + bob, 1, 4);
  } else {
    fill(bottomsShade, 17, 32 + bob, 2, 3);
  }
  fill(shirt, 11, 23 + bob, 14, 7);
  fill(shirtShade, 11, 28 + bob, 14, 2);
  if (uniform) {
    fill(accentColor, 13, 23 + bob, 10, 2);
    if (direction !== 'up') fill(accentColor, 17, 25 + bob, 2, 4);
  } else {
    fill(shirtShade, 15, 23 + bob, 6, 2);
    if (direction !== 'up') fill(shirtShade, 15, 27 + bob, 6, 1);
  }

  if (side) {
    const armX = 16 + step * 2;
    fill(OUTLINE, armX, 23 + bob, 5, 9);
    fill(shirt, armX + 1, 24 + bob, 3, 5);
    fill(skinColor, armX + 1, 29 + bob, 3, 2);
  } else {
    const arms = [{ x: 8, y: 23 + bob + step }, { x: 25, y: 23 + bob - step }];
    for (const arm of arms) {
      fill(OUTLINE, arm.x, arm.y, 3, 8);
      fill(shirt, arm.x + 1, arm.y + 1, 2, 4);
      fill(skinColor, arm.x + 1, arm.y + 5, 2, 2);
    }
  }

  oval(OUTLINE, 7, 4 + bob, 22, 19);
  oval(shade(skinColor, -20), 9, 6 + bob, 18, 16);
  oval(skinColor, 9, 6 + bob, 18, 15);
  oval(OUTLINE, 7, 2 + bob, 22, 12);
  oval(hairColor, 8, 3 + bob, 20, 10);
  fill(hairColor, 17, 1 + bob, 3, 3);
  fill(hairHighlight, 12, 5 + bob, 6, 2);
  fill(hairHighlight, 20, 6 + bob, 4, 2);

  if (direction === 'up') {
    fill(hairColor, 9, 8 + bob, 18, longHair ? 17 : 12);
    fill(hairShade, 9, (longHair ? 22 : 17) + bob, 18, 3);
    fill(hairHighlight, 12, 6 + bob, 10, 2);
  } else if (side) {
    fill(hairColor, 9, 8 + bob, 9, longHair ? 15 : 10);
    fill(hairColor, 18, 8 + bob, 5, 4);
    fill(CHEEK, 19, 17 + bob, 3, 2);
  } else {
    fill(hairColor, 9, 8 + bob, 3, longHair ? 13 : 8);
    fill(hairColor, 24, 8 + bob, 3, longHair ? 13 : 8);
    fill(hairColor, 13, 9 + bob, 3, 3);
    fill(hairColor, 19, 9 + bob, 4, 3);
    fill(CHEEK, 10, 17 + bob, 3, 2);
    fill(CHEEK, 23, 17 + bob, 3, 2);
    fill('#a85e58', 17, 18 + bob, 2, 1);
  }

  if (direction !== 'up') {
    const eyes = side ? [21] : [12, 21];
    for (const eyeX of eyes) {
      fill(OUTLINE, eyeX, 13 + bob, 3, 4);
      fill(IRIS, eyeX + 1, 15 + bob, 2, 2);
      fill(WHITE, eyeX, 13 + bob, 1, 2);
      if (accessory === 'glasses') {
        fill(GLASSES, eyeX - 1, 12 + bob, 5, 1);
        fill(GLASSES, eyeX - 1, 17 + bob, 5, 1);
        fill(GLASSES, eyeX - 1, 13 + bob, 1, 4);
        fill(GLASSES, eyeX + 3, 13 + bob, 1, 4);
      }
    }
    if (accessory === 'glasses') fill(GLASSES, 16, 14 + bob, 4, 1);
  }

  return pixels;
}
