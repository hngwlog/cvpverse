import type Phaser from 'phaser';
import {
  DEFAULT_APPEARANCE,
  hexToColorNumber,
  lightenColor,
  type PlayerAppearance,
} from '../playerProfile';
import type { GameMap, MapLayer, MapObject } from './mapValidator.mjs';

export type AtmosphereHandle = {
  update(time: number, deltaMs: number): void;
};

type LeafParticle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  amp: number;
  color: number;
  size: number;
};

type CloudShadow = {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
};

type PondBounds = {
  cx: number;
  cy: number;
  radius: number;
};

type RectBounds = {
  x: number;
  y: number;
  w: number;
  h: number;
};

type BoulevardCar = {
  x: number;
  y: number;
  vx: number;
  bodyColor: number;
  roofColor: number;
};

type GraphicsWithCurves = Phaser.GameObjects.Graphics & {
  fillEllipse?: (x: number, y: number, w: number, h: number) => Phaser.GameObjects.Graphics;
  fillCircle?: (x: number, y: number, r: number) => Phaser.GameObjects.Graphics;
  fillRoundedRect?: (x: number, y: number, w: number, h: number, r: number) => Phaser.GameObjects.Graphics;
  lineStyle?: (lineWidth: number, color: number, alpha?: number) => Phaser.GameObjects.Graphics;
  strokeEllipse?: (x: number, y: number, w: number, h: number) => Phaser.GameObjects.Graphics;
  strokeRoundedRect?: (x: number, y: number, w: number, h: number, r: number) => Phaser.GameObjects.Graphics;
  clear?: () => Phaser.GameObjects.Graphics;
};

function drawOval(g: GraphicsWithCurves, cx: number, cy: number, w: number, h: number) {
  if (typeof g.fillEllipse === 'function') {
    g.fillEllipse(cx, cy, w, h);
  } else {
    g.fillRect(cx - w / 2, cy - h / 2, w, h);
  }
}

function tilesetStem(image: string): string {
  const file = image.split('/').at(-1) ?? image;
  return file.endsWith('.png') ? file.slice(0, -4) : file;
}

function tilesetNameForGid(map: GameMap, gid: number): string | null {
  const tileset = map.tilesets.find(item => gid >= item.firstgid && gid < item.firstgid + item.tilecount);
  return tileset ? tilesetStem(tileset.image) : null;
}

function findPondBounds(map: GameMap, pathsLayer: MapLayer | undefined): PondBounds | null {
  const pondSet = map.tilesets.find(
    item => tilesetStem(item.image) === 'cvp-pond-round' || tilesetStem(item.image) === 'pond-round',
  );
  if (!pondSet || !pathsLayer?.data) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < pathsLayer.data.length; i += 1) {
    const gid = pathsLayer.data[i];
    if (gid !== undefined && gid >= pondSet.firstgid && gid < pondSet.firstgid + pondSet.tilecount) {
      const x = (i % map.width) * 32;
      const y = Math.floor(i / map.width) * 32;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x + 32 > maxX) maxX = x + 32;
      if (y + 32 > maxY) maxY = y + 32;
    }
  }
  if (!Number.isFinite(minX)) return null;
  return {
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
    radius: Math.min(maxX - minX, maxY - minY) * 0.34,
  };
}

function findWaterBasinBounds(map: GameMap, pathsLayer: MapLayer | undefined): RectBounds | null {
  const waterSet = map.tilesets.find(
    item => tilesetStem(item.image) === 'cvp-retention-pond' || tilesetStem(item.image) === 'water-fill',
  );
  if (!waterSet || !pathsLayer?.data) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < pathsLayer.data.length; i += 1) {
    const gid = pathsLayer.data[i];
    if (gid !== undefined && gid >= waterSet.firstgid && gid < waterSet.firstgid + waterSet.tilecount) {
      const x = (i % map.width) * 32;
      const y = Math.floor(i / map.width) * 32;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x + 32 > maxX) maxX = x + 32;
      if (y + 32 > maxY) maxY = y + 32;
    }
  }
  if (!Number.isFinite(minX)) return null;
  return { x: minX + 10, y: minY + 10, w: Math.max(16, maxX - minX - 20), h: Math.max(16, maxY - minY - 20) };
}

function findBoulevardCenterY(map: GameMap, pathsLayer: MapLayer | undefined): number | null {
  const roadSet = map.tilesets.find(item => tilesetStem(item.image) === 'road-campus');
  if (!roadSet || !pathsLayer?.data) return null;
  const centerGid = roadSet.firstgid + 1;
  for (let i = 0; i < pathsLayer.data.length; i += 1) {
    if (pathsLayer.data[i] === centerGid) {
      return Math.floor(i / map.width) * 32 + 16;
    }
  }
  return null;
}

/** Generate original, sunlit chibi placeholder textures (replaceable in M07; no official uniform/insignia). */
export function createChibiPlayerTextures(
  scene: Phaser.Scene,
  appearance: PlayerAppearance = DEFAULT_APPEARANCE,
): void {
  const textures = scene.textures as { exists?: (key: string) => boolean; remove?: (key: string) => void } | undefined;
  const resetTexture = (key: string) => {
    if (textures?.exists?.(key)) textures.remove?.(key);
  };

  resetTexture('player-shadow');
  const shadow = scene.make.graphics({ x: 0, y: 0 }) as GraphicsWithCurves;
  shadow.fillStyle(0x162c24, 0.28);
  drawOval(shadow, 13, 5, 22, 8);
  shadow.generateTexture('player-shadow', 26, 10);
  shadow.destroy();

  const outline = 0x1b293b;
  const hair = hexToColorNumber(appearance.hairColor, 0x24364e);
  const hairHi = lightenColor(hair, 38);
  const hairShade = Math.max(0, ((hair >> 16) & 255) - 22) * 65536 + Math.max(0, ((hair >> 8) & 255) - 22) * 256 + Math.max(0, (hair & 255) - 22);
  const skin = hexToColorNumber(appearance.skinColor, 0xf9d2b0);
  const skinShade = Math.max(0, ((skin >> 16) & 255) - 18) * 65536 + Math.max(0, ((skin >> 8) & 255) - 22) * 256 + Math.max(0, (skin & 255) - 20);
  const cheek = 0xf4939d;
  const shirt = 0xfdfcf7;
  const shirtShade = 0xe1e8f0;
  const collar = hexToColorNumber(appearance.accentColor, 0x2d6896);
  const pants = 0x2a4568;
  const pantsShade = 0x1d324d;
  const shoe = 0x263547;
  const isFemale = appearance.gender === 'female';

  for (const direction of ['down', 'up', 'left', 'right'] as const) {
    for (let frame = 0; frame < 4; frame += 1) {
      const textureKey = `player-${direction}-${frame}`;
      resetTexture(textureKey);
      const g = scene.make.graphics({ x: 0, y: 0 }) as GraphicsWithCurves;
      const step = frame === 1 ? -1 : frame === 3 ? 1 : 0;
      const bob = step !== 0 ? -1 : 0;
      const cx = 18; // 36x42 crisp chibi canvas centered at x=18!

      // Flowing back hair layer for female avatar
      if (isFemale && direction !== 'up') {
        g.fillStyle(outline, 1);
        g.fillRect(cx - 10, 14 + bob, 20, 14);
        g.fillStyle(hairShade, 1);
        g.fillRect(cx - 9, 15 + bob, 18, 12);
        g.fillStyle(hair, 1);
        g.fillRect(cx - 8, 15 + bob, 16, 10);
      }

      // Legs & sneakers with clean 4-frame stride alternation
      const leftFootY = 35 + (step < 0 ? -2 : 0);
      const rightFootY = 35 + (step > 0 ? -2 : 0);
      if (direction === 'left' || direction === 'right') {
        const strideX = step * 3;
        g.fillStyle(outline, 1);
        g.fillRect(cx - 4 - strideX, 34, 6, 7);
        g.fillRect(cx - 2 + strideX, 34, 6, 7);
        g.fillStyle(shoe, 1);
        g.fillRect(cx - 3 - strideX, 36, 4, 3);
        g.fillRect(cx - 1 + strideX, 36, 4, 3);
        g.fillStyle(0xffffff, 1);
        g.fillRect(cx - 3 - strideX, 39, 4, 1);
        g.fillRect(cx - 1 + strideX, 39, 4, 1);
      } else {
        g.fillStyle(outline, 1);
        g.fillRect(cx - 7, leftFootY, 6, 6);
        g.fillRect(cx + 1, rightFootY, 6, 6);
        g.fillStyle(shoe, 1);
        g.fillRect(cx - 6, leftFootY + 1, 4, 3);
        g.fillRect(cx + 2, rightFootY + 1, 4, 3);
        g.fillStyle(0xffffff, 1);
        g.fillRect(cx - 6, leftFootY + 4, 4, 1);
        g.fillRect(cx + 2, rightFootY + 4, 4, 1);
      }

      // Crisp CVP uniform torso (white shirt + navy collar/tie + pleated skirt or trousers)
      g.fillStyle(outline, 1);
      g.fillRect(cx - 8, 22 + bob, 16, 14);
      g.fillStyle(shirt, 1);
      g.fillRect(cx - 7, 23 + bob, 14, 7);
      g.fillStyle(shirtShade, 1);
      g.fillRect(cx - 7, 28 + bob, 14, 2);
      // Collar + tie/ribbon
      g.fillStyle(collar, 1);
      if (direction !== 'up') {
        g.fillRect(cx - 5, 23 + bob, 10, 2);
        g.fillRect(cx - 1, 25 + bob, 2, isFemale ? 3 : 4);
      } else {
        g.fillRect(cx - 5, 23 + bob, 10, 3);
      }
      // Skirt / trousers
      g.fillStyle(pants, 1);
      g.fillRect(cx - 7, 30 + bob, 14, 5);
      g.fillStyle(pantsShade, 1);
      if (isFemale) {
        g.fillRect(cx - 4, 31 + bob, 1, 4);
        g.fillRect(cx + 3, 31 + bob, 1, 4);
      } else {
        g.fillRect(cx - 1, 32 + bob, 2, 3);
      }

      // Swinging arms with sleeves & hands
      if (direction === 'left' || direction === 'right') {
        const armSwing = step * 2;
        g.fillStyle(outline, 1);
        g.fillRect(cx - 2 + armSwing, 23 + bob, 5, 9);
        g.fillStyle(shirt, 1);
        g.fillRect(cx - 1 + armSwing, 24 + bob, 3, 5);
        g.fillStyle(skin, 1);
        g.fillRect(cx - 1 + armSwing, 29 + bob, 3, 2);
      } else {
        const lArmY = 23 + bob + (step > 0 ? 1 : step < 0 ? -1 : 0);
        const rArmY = 23 + bob + (step < 0 ? 1 : step > 0 ? -1 : 0);
        g.fillStyle(outline, 1);
        g.fillRect(cx - 10, lArmY, 3, 8);
        g.fillRect(cx + 7, rArmY, 3, 8);
        g.fillStyle(shirt, 1);
        g.fillRect(cx - 9, lArmY + 1, 2, 4);
        g.fillRect(cx + 7, rArmY + 1, 2, 4);
        g.fillStyle(skin, 1);
        g.fillRect(cx - 9, lArmY + 5, 2, 2);
        g.fillRect(cx + 7, rArmY + 5, 2, 2);
      }

      // Soft rounded chibi head + chin shading
      g.fillStyle(outline, 1);
      drawOval(g, cx, 13 + bob, 22, 19);
      g.fillStyle(skinShade, 1);
      drawOval(g, cx, 14 + bob, 19, 16);
      g.fillStyle(skin, 1);
      drawOval(g, cx, 13 + bob, 19, 15);

      // Layered hair crown + highlight shine + cute ahoge
      g.fillStyle(outline, 1);
      drawOval(g, cx, 8 + bob, 22, 12);
      g.fillStyle(hair, 1);
      drawOval(g, cx, 8 + bob, 20, 10);
      g.fillRect(cx - 1, 1 + bob, 3, 3);
      g.fillStyle(hairHi, 1);
      g.fillRect(cx - 6, 5 + bob, 6, 2);
      g.fillRect(cx + 2, 6 + bob, 4, 2);

      if (direction === 'up') {
        g.fillStyle(hair, 1);
        g.fillRect(cx - 9, 8 + bob, 18, isFemale ? 17 : 12);
        g.fillStyle(hairShade, 1);
        g.fillRect(cx - 9, (isFemale ? 22 : 17) + bob, 18, 3);
        g.fillStyle(hairHi, 1);
        g.fillRect(cx - 6, 6 + bob, 10, 2);
      } else if (direction === 'down') {
        // Front fringe bangs & side locks cleanly framed inside head
        g.fillStyle(hair, 1);
        g.fillRect(cx - 9, 8 + bob, 3, isFemale ? 13 : 8);
        g.fillRect(cx + 6, 8 + bob, 3, isFemale ? 13 : 8);
        g.fillRect(cx - 5, 9 + bob, 3, 3);
        g.fillRect(cx + 1, 9 + bob, 4, 3);
        // Large expressive 2-tone chibi eyes with white catchlights!
        g.fillStyle(outline, 1);
        g.fillRect(cx - 6, 13 + bob, 3, 4);
        g.fillRect(cx + 3, 13 + bob, 3, 4);
        g.fillStyle(0x4b749f, 1);
        g.fillRect(cx - 5, 15 + bob, 2, 2);
        g.fillRect(cx + 4, 15 + bob, 2, 2);
        g.fillStyle(0xffffff, 1);
        g.fillRect(cx - 6, 13 + bob, 1, 2);
        g.fillRect(cx + 3, 13 + bob, 1, 2);
        // Subtle rosy cheeks inside face bounds + tiny smile
        g.fillStyle(cheek, 0.72);
        g.fillRect(cx - 8, 17 + bob, 3, 2);
        g.fillRect(cx + 5, 17 + bob, 3, 2);
        g.fillStyle(0xa85e58, 1);
        g.fillRect(cx - 1, 18 + bob, 2, 1);
      } else {
        // Clean 3/4 side profile (LEFT or RIGHT) — zero stray pixels outside face!
        const facingRight = direction === 'right';
        g.fillStyle(hair, 1);
        if (facingRight) {
          g.fillRect(cx - 9, 8 + bob, 9, isFemale ? 15 : 10);
          g.fillRect(cx, 8 + bob, 5, 4);
        } else {
          g.fillRect(cx, 8 + bob, 9, isFemale ? 15 : 10);
          g.fillRect(cx - 5, 8 + bob, 5, 4);
        }
        // Single crisp side-profile eye + soft cheek cleanly inside the face!
        const eyeX = facingRight ? cx + 3 : cx - 6;
        g.fillStyle(outline, 1);
        g.fillRect(eyeX, 13 + bob, 3, 4);
        g.fillStyle(0x4b749f, 1);
        g.fillRect(eyeX + (facingRight ? 1 : 0), 15 + bob, 2, 2);
        g.fillStyle(0xffffff, 1);
        g.fillRect(eyeX, 13 + bob, 1, 2);
        g.fillStyle(cheek, 0.7);
        g.fillRect(facingRight ? cx + 1 : cx - 4, 17 + bob, 3, 2);
      }

      g.generateTexture(textureKey, 36, 42);
      g.destroy();
    }
  }
}

function drawStaticCastShadows(scene: Phaser.Scene, map: GameMap, objects: MapObject[]): void {
  const shadows = scene.add.graphics() as GraphicsWithCurves;
  shadows.setDepth(-0.5);

  // Soft elevated cast shadow projected beneath the Foreground curved glass Bridge-Library onto the valley floor!
  const fgLayer = map.layers.find(item => item.name === 'Foreground');
  const bridgeSet = map.tilesets.find(item => tilesetStem(item.image) === 'cvp-library-bridge');
  if (fgLayer?.data && bridgeSet) {
    shadows.fillStyle(0x163329, 0.1);
    for (let i = 0; i < fgLayer.data.length; i += 1) {
      const gid = fgLayer.data[i];
      if (gid !== undefined && gid >= bridgeSet.firstgid && gid < bridgeSet.firstgid + bridgeSet.tilecount) {
        const bx = (i % map.width) * 32;
        const by = Math.floor(i / map.width) * 32;
        shadows.fillRect(bx + 6, by + 12, 20, 22);
      }
    }
  }

  for (const obj of objects) {
    if (!obj.gid) continue;
    const name = tilesetNameForGid(map, obj.gid);
    if (!name) continue;
    if (name === 'tree') {
      shadows.fillStyle(0x1b3b2a, 0.19);
      drawOval(shadows, obj.x + obj.width * 0.58, obj.y - 3, obj.width * 0.82, 24);
    } else if (name === 'cvp-palm') {
      shadows.fillStyle(0x1b3b2a, 0.19);
      drawOval(shadows, obj.x + obj.width * 0.56, obj.y - 3, obj.width * 0.78, 16);
    } else if (name === 'shrub') {
      shadows.fillStyle(0x1b3b2a, 0.16);
      drawOval(shadows, obj.x + obj.width * 0.56, obj.y - 2, obj.width * 0.82, 11);
    } else if (name === 'bench-bin') {
      shadows.fillStyle(0x1c342e, 0.17);
      drawOval(shadows, obj.x + obj.width * 0.54, obj.y - 1, obj.width * 0.84, 9);
    } else if (name === 'wayfinding') {
      shadows.fillStyle(0x1c342e, 0.2);
      drawOval(shadows, obj.x + obj.width * 0.58, obj.y - 2, 18, 8);
    } else if (name === 'cvp-library-stilt') {
      shadows.fillStyle(0x1c342e, 0.2);
      drawOval(shadows, obj.x + 19, obj.y - 2, 16, 7);
      drawOval(shadows, obj.x + 45, obj.y - 2, 16, 7);
    } else if (name === 'cvp-west-pond-wing') {
      shadows.fillStyle(0x193530, 0.16);
      shadows.fillRect(obj.x + 6, obj.y - 4, 86, 12);
      shadows.fillRect(obj.x + 86, obj.y - 140, 162, 12);
    } else if (name === 'library-diagonal-depth') {
      shadows.fillStyle(0x18382c, 0.15);
      shadows.fillRect(obj.x + 8, obj.y - 14, obj.width + 2, 20);
    } else if (name === 'cvp-dorm-bridge') {
      shadows.fillStyle(0x193530, 0.14);
      shadows.fillRect(obj.x + 2, obj.y - 12, obj.width - 4, 14);
    } else if (name === 'main-gate') {
      shadows.fillStyle(0x18322c, 0.22);
      shadows.fillRect(obj.x + 12, obj.y - 6, 80, 12);
      shadows.fillRect(obj.x + 146, obj.y - 4, 24, 9);
      shadows.fillRect(obj.x + 224, obj.y - 6, 62, 12);
      shadows.fillStyle(0x18322c, 0.12);
      shadows.fillRect(obj.x + 16, obj.y - 3, obj.width - 24, 10);
    } else if (name === 'cvp-academic-link') {
      shadows.fillStyle(0x193530, 0.13);
      shadows.fillRect(obj.x + 4, obj.y - 12, obj.width - 8, 14);
      shadows.fillStyle(0x193530, 0.2);
      drawOval(shadows, obj.x + obj.width * 0.52, obj.y - 10, 48, 14);
    } else if (
      name === 'academic-bay'
      || name === 'academic-end'
      || name === 'academic-depth'
      || name === 'campus-frontage'
      || name === 'main-entry'
      || name === 'hall-bay'
      || name === 'residential-dining'
      || name === 'sports-roof'
      || name === 'cvp-auditorium'
      || name === 'cvp-main-lobby'
      || name === 'cvp-academic-front'
      || name === 'cvp-academic-wing'
      || name === 'cvp-academic-complex'
      || name === 'cvp-sports-hall'
      || name === 'cvp-sports-complex'
      || name === 'cvp-secondary-gate'
      || name === 'cvp-secondary-gate-v'
      || name === 'cvp-dormitory'
      || name === 'cvp-dorm-female'
      || name === 'cvp-dorm-male'
    ) {
      shadows.fillStyle(0x193530, 0.16);
      shadows.fillRect(obj.x + 6, obj.y - 4, obj.width + 2, 12);
    }
  }
}

/** Add grounded daylight shadows, animated pond shimmer, cloud shadows, and drifting leaves. */
export function createCampusAtmosphere(
  scene: Phaser.Scene,
  map: GameMap,
  world: { width: number; height: number },
  reducedMotion: boolean,
): AtmosphereHandle {
  const objectsLayer = map.layers.find(item => item.name === 'Objects');
  const pathsLayer = map.layers.find(item => item.name === 'Paths');
  drawStaticCastShadows(scene, map, objectsLayer?.objects ?? []);

  const pond = findPondBounds(map, pathsLayer);
  const basin = findWaterBasinBounds(map, pathsLayer);
  const pondFx = pond || basin ? (scene.add.graphics() as GraphicsWithCurves) : null;
  pondFx?.setDepth(-0.4);

  const boulevardY = findBoulevardCenterY(map, pathsLayer);
  const trafficFx = !reducedMotion && boulevardY !== null ? (scene.add.graphics() as GraphicsWithCurves) : null;
  trafficFx?.setDepth(-0.38);
  const cars: BoulevardCar[] = boulevardY === null ? [] : [
    { x: world.width * 0.18, y: boulevardY + 18, vx: 68, bodyColor: 0xf4ead3, roofColor: 0xffffff },
    { x: world.width * 0.78, y: boulevardY - 18, vx: -58, bodyColor: 0x6ba7c4, roofColor: 0xe6f4f8 },
  ];

  const cloudFx = reducedMotion ? null : (scene.add.graphics() as GraphicsWithCurves);
  cloudFx?.setDepth(world.height + 2);
  const clouds: CloudShadow[] = [
    { x: world.width * 0.15, y: world.height * 0.22, w: 280, h: 110, vx: 11, vy: 2.2 },
    { x: world.width * 0.55, y: world.height * 0.58, w: 340, h: 130, vx: 9, vy: 1.8 },
    { x: world.width * 0.85, y: world.height * 0.35, w: 250, h: 95, vx: 12.5, vy: 2.6 },
  ];

  const leafFx = reducedMotion ? null : (scene.add.graphics() as GraphicsWithCurves);
  leafFx?.setDepth(world.height + 3);
  const leafPalette = [0xf2ba54, 0x9cd96b, 0xf2959c, 0x74c668];
  const leaves: LeafParticle[] = Array.from({ length: 16 }, (_, i) => ({
    x: ((i * 197 + 83) % Math.max(1, world.width)),
    y: ((i * 131 + 47) % Math.max(1, world.height)),
    vx: 10 + (i % 4) * 3.2,
    vy: 7 + (i % 3) * 2.4,
    phase: i * 1.13,
    amp: 4 + (i % 3) * 2,
    color: leafPalette[i % leafPalette.length] ?? 0x9cd96b,
    size: i % 3 === 0 ? 3 : 2,
  }));

  function renderPond(time: number) {
    if ((!pond && !basin) || !pondFx || typeof pondFx.clear !== 'function') return;
    pondFx.clear();
    const t = reducedMotion ? 0 : time / 1000;
    if (pond) {
      // Soft expanding ripple rings
      if (typeof pondFx.lineStyle === 'function' && typeof pondFx.strokeEllipse === 'function') {
        for (let i = 0; i < 2; i += 1) {
          const phase = (t * 0.28 + i * 0.5) % 1;
          const alpha = reducedMotion ? 0.18 : (1 - phase) * 0.32;
          const rx = 10 + phase * pond.radius * 0.95;
          const ry = rx * 0.62;
          const ox = i === 0 ? -12 : 14;
          const oy = i === 0 ? -6 : 10;
          pondFx.lineStyle(1.5, 0xd8f6fc, alpha);
          pondFx.strokeEllipse(pond.cx + ox, pond.cy + oy, rx, ry);
        }
      }
      // Shimmering sunlight glints
      for (let i = 0; i < 5; i += 1) {
        const a = reducedMotion ? 0.55 : 0.3 + 0.45 * Math.sin(t * 2.1 + i * 1.4);
        const gx = pond.cx + Math.cos(i * 1.9) * pond.radius * 0.58 + (reducedMotion ? 0 : Math.sin(t + i) * 2.5);
        const gy = pond.cy + Math.sin(i * 2.3) * pond.radius * 0.48;
        pondFx.fillStyle(0xe8fbff, a);
        pondFx.fillRect(gx - 4, gy, 8 + (i % 2) * 4, 1.5);
      }
    }
    if (basin) {
      for (let i = 0; i < 8; i += 1) {
        const a = reducedMotion ? 0.45 : 0.22 + 0.4 * Math.sin(t * 1.8 + i * 1.1);
        const gx = basin.x + 18 + ((i * 37) % Math.max(24, basin.w - 36)) + (reducedMotion ? 0 : Math.sin(t + i) * 3);
        const gy = basin.y + 18 + ((i * 43) % Math.max(24, basin.h - 36));
        pondFx.fillStyle(0xe6fbff, a);
        pondFx.fillRect(gx, gy, 10 + (i % 3) * 4, 1.5);
      }
    }
  }

  renderPond(0);

  return {
    update(time: number, deltaMs: number) {
      renderPond(time);
      if (reducedMotion) return;
      const dt = Math.min(deltaMs, 100) / 1000;

      if (trafficFx && typeof trafficFx.clear === 'function') {
        trafficFx.clear();
        for (const car of cars) {
          car.x += car.vx * dt;
          if (car.vx > 0 && car.x > world.width + 64) car.x = -64;
          if (car.vx < 0 && car.x < -64) car.x = world.width + 64;
          const cx = car.x;
          const cy = car.y;
          // Ground shadow
          trafficFx.fillStyle(0x162228, 0.28);
          trafficFx.fillRect(cx - 21, cy + 5, 42, 7);
          // Body outline + sunlit sedan silhouette
          trafficFx.fillStyle(0x1f313d, 1);
          trafficFx.fillRect(cx - 21, cy - 8, 42, 16);
          trafficFx.fillStyle(car.bodyColor, 1);
          trafficFx.fillRect(cx - 19, cy - 6, 38, 12);
          trafficFx.fillStyle(0x5288a4, 1);
          trafficFx.fillRect(cx - 11, cy - 5, 22, 10);
          trafficFx.fillStyle(car.roofColor, 1);
          trafficFx.fillRect(cx - 7, cy - 4, 14, 8);
          // Warm headlights facing travel direction
          trafficFx.fillStyle(0xffe896, 1);
          if (car.vx > 0) {
            trafficFx.fillRect(cx + 17, cy - 5, 2, 3);
            trafficFx.fillRect(cx + 17, cy + 2, 2, 3);
          } else {
            trafficFx.fillRect(cx - 19, cy - 5, 2, 3);
            trafficFx.fillRect(cx - 19, cy + 2, 2, 3);
          }
        }
      }

      if (cloudFx && typeof cloudFx.clear === 'function') {
        cloudFx.clear();
        cloudFx.fillStyle(0x16332a, 0.055);
        for (const cloud of clouds) {
          cloud.x += cloud.vx * dt;
          cloud.y += cloud.vy * dt;
          if (cloud.x - cloud.w / 2 > world.width + 60) cloud.x = -cloud.w / 2 - 40;
          if (cloud.y - cloud.h / 2 > world.height + 60) cloud.y = -cloud.h / 2 - 40;
          drawOval(cloudFx, cloud.x, cloud.y, cloud.w, cloud.h);
          drawOval(cloudFx, cloud.x + cloud.w * 0.24, cloud.y - cloud.h * 0.12, cloud.w * 0.62, cloud.h * 0.72);
        }
      }

      if (leafFx && typeof leafFx.clear === 'function') {
        leafFx.clear();
        const t = time / 1000;
        for (const leaf of leaves) {
          leaf.x += leaf.vx * dt;
          leaf.y += leaf.vy * dt;
          if (leaf.x > world.width + 16) leaf.x = -12;
          if (leaf.y > world.height + 16) leaf.y = -12;
          const swayX = leaf.x + Math.sin(t * 2.2 + leaf.phase) * leaf.amp;
          const swayY = leaf.y + Math.cos(t * 1.7 + leaf.phase) * 2;
          // Ground shadow below floating leaf
          leafFx.fillStyle(0x1b3a2b, 0.16);
          leafFx.fillRect(swayX + 2, swayY + 12, leaf.size + 1, 2);
          // Sunlit leaf / petal
          leafFx.fillStyle(leaf.color, 0.92);
          leafFx.fillRect(swayX, swayY, leaf.size + 1, leaf.size);
        }
      }
    },
  };
}
