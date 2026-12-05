import type Phaser from 'phaser';
import { DEFAULT_APPEARANCE, type PlayerAppearance } from '../playerProfile';
import type { SeasonThemeId } from '../seasonTheme';
import { createCampusFestival } from './campusFestival';
import {
  AVATAR_DIRECTIONS,
  AVATAR_FRAME_HEIGHT,
  AVATAR_FRAME_WIDTH,
  AVATAR_WALK_FRAME_COUNT,
  avatarTextureKey,
  composeAvatarFrame,
} from './avatarSprite';
import type { GameMap, MapLayer, MapObject } from './mapValidator.mjs';

export type AtmosphereHandle = {
  update(time: number, deltaMs: number): void;
  setSeason(season: SeasonThemeId): void;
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

/** Bake the shared on-foot avatar layers into Phaser textures. */
export function createChibiPlayerTextures(
  scene: Phaser.Scene,
  appearance: PlayerAppearance = DEFAULT_APPEARANCE,
  prefix = 'player',
): void {
  if (prefix === 'player') {
    const shadow = scene.make.graphics({ x: 0, y: 0 }, false);
    shadow.fillStyle(0x162c24, 0.28);
    drawOval(shadow, 13, 5, 22, 8);
    shadow.generateTexture('player-shadow', 26, 10);
    shadow.destroy();
  }

  for (const direction of AVATAR_DIRECTIONS) {
    for (let frame = 0; frame < AVATAR_WALK_FRAME_COUNT; frame += 1) {
      const graphics = scene.make.graphics({ x: 0, y: 0 }, false);
      for (const { x, y, width, height, color } of composeAvatarFrame(appearance, direction, frame)) {
        graphics.fillStyle(Number.parseInt(color.slice(1), 16), 1);
        graphics.fillRect(x, y, width, height);
      }
      graphics.generateTexture(avatarTextureKey(direction, frame, prefix), AVATAR_FRAME_WIDTH, AVATAR_FRAME_HEIGHT);
      graphics.destroy();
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
  initialSeason: SeasonThemeId = 'default',
  entrance?: { x: number; y: number },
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

  let activeSeason: SeasonThemeId = initialSeason;
  const renderSeasonDecor = entrance ? createCampusFestival(scene, map, entrance) : undefined;

  const leafFx = reducedMotion ? null : (scene.add.graphics() as GraphicsWithCurves);
  leafFx?.setDepth(world.height + 3);
  const seasonTintFx = typeof scene.add.graphics === 'function' ? (scene.add.graphics() as GraphicsWithCurves) : null;
  seasonTintFx?.setDepth(world.height + 4);

  const leafPalette = [0xf2ba54, 0x9cd96b, 0xd49a41, 0x74c668];
  const leaves: LeafParticle[] = Array.from({ length: 10 }, (_, i) => ({
    x: ((i * 197 + 83) % 997) / 997,
    y: ((i * 131 + 47) % 991) / 991,
    vx: 10 + (i % 4) * 3.2,
    vy: 7 + (i % 3) * 2.4,
    phase: i * 1.13,
    amp: 4 + (i % 3) * 2,
    color: leafPalette[i % leafPalette.length] ?? 0x9cd96b,
    size: i % 3 === 0 ? 3 : 2,
  }));

  const snowPalette = [0xffffff, 0xe3f4ff, 0xf2faff];
  const snowflakes: LeafParticle[] = Array.from({ length: 16 }, (_, i) => ({
    x: ((i * 173 + 41) % 997) / 997,
    y: ((i * 109 + 29) % 991) / 991,
    vx: -5 + (i % 5) * 2.4,
    vy: 11 + (i % 4) * 4,
    phase: i * 0.91,
    amp: 6 + (i % 4) * 2.5,
    color: snowPalette[i % snowPalette.length] ?? 0xffffff,
    size: i % 4 === 0 ? 3 : 2,
  }));

  const blossomPalette = [0xff9eb5, 0xffc2d1, 0xffd54f, 0xffe57f, 0xff758f];
  const blossoms: LeafParticle[] = Array.from({ length: 12 }, (_, i) => ({
    x: ((i * 163 + 53) % 997) / 997,
    y: ((i * 127 + 67) % 991) / 991,
    vx: 8 + (i % 4) * 2.6,
    vy: 8 + (i % 4) * 3,
    phase: i * 1.07,
    amp: 7 + (i % 3) * 3,
    color: blossomPalette[i % blossomPalette.length] ?? 0xff9eb5,
    size: i % 3 === 0 ? 3 : 2,
  }));

  const fireworkSeeds = [
    { x: 0.18, y: 0.23, color: 0xffd54f, offset: 0 },
    { x: 0.82, y: 0.23, color: 0xff887f, offset: 7 },
  ];

  function renderSeasonOverlay(time: number) {
    if (!seasonTintFx || typeof seasonTintFx.clear !== 'function') return;
    seasonTintFx.clear();
    const view = scene.cameras?.main.worldView;
    if (activeSeason === 'christmas') {
      seasonTintFx.fillStyle(0xffdfa1, 0.06);
      seasonTintFx.fillRect(0, 0, world.width, world.height);
    } else if (activeSeason === 'new-year') {
      seasonTintFx.fillStyle(0xffc46e, 0.06);
      seasonTintFx.fillRect(0, 0, world.width, world.height);
      if (!reducedMotion && view && view.width > 0) {
        const t = time / 1000;
        for (const fw of fireworkSeeds) {
          const cycle = (t + fw.offset) % 14;
          if (cycle > 1.6) continue;
          const progress = cycle / 1.6;
          const radius = 7 + progress * 25;
          const alpha = Math.sin(progress * Math.PI) * 0.83;
          const centerX = view.x + fw.x * view.width;
          const centerY = view.y + fw.y * view.height;
          seasonTintFx.fillStyle(fw.color, alpha);
          for (let ray = 0; ray < 8; ray += 1) {
            const angle = (ray / 8) * Math.PI * 2 + progress * 0.25;
            const px = centerX + Math.cos(angle) * radius;
            const py = centerY + Math.sin(angle) * radius + progress * progress * 8;
            seasonTintFx.fillRect(px - 1, py - 1, 2, 2);
          }
        }
      }
    }
  }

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
  renderSeasonDecor?.(activeSeason);
  renderSeasonOverlay(0);

  return {
    setSeason(nextSeason: SeasonThemeId) {
      if (nextSeason === activeSeason) return;
      activeSeason = nextSeason;
      leafFx?.clear?.();
      renderSeasonDecor?.(activeSeason);
      renderSeasonOverlay(0);
    },
    update(time: number, deltaMs: number) {
      if (reducedMotion) return;
      renderPond(time);
      if (activeSeason !== 'default') renderSeasonOverlay(time);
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
        const view = scene.cameras?.main.worldView;
        if (!view || view.width <= 0 || view.height <= 0) return;
        const t = time / 1000;
        const particles = activeSeason === 'christmas'
          ? snowflakes
          : activeSeason === 'new-year'
            ? blossoms
            : leaves;
        const marginX = 16 / view.width;
        const marginY = 16 / view.height;
        for (const particle of particles) {
          particle.x += particle.vx * dt / view.width;
          particle.y += particle.vy * dt / view.height;
          if (particle.x > 1 + marginX) particle.x = -marginX;
          if (particle.x < -marginX) particle.x = 1 + marginX;
          if (particle.y > 1 + marginY) particle.y = -marginY;
          const swayX = view.x + particle.x * view.width + Math.sin(t * 2.2 + particle.phase) * particle.amp;
          const swayY = view.y + particle.y * view.height + Math.cos(t * 1.7 + particle.phase) * 2;
          // Fade near the middle so the player and interaction prompts stay clear.
          const edge = Math.min(1, Math.max(0, (Math.abs((swayX - view.x) / view.width - 0.5) - 0.18) / 0.17));
          if (edge === 0) continue;
          if (activeSeason === 'christmas') {
            leafFx.fillStyle(particle.color, 0.94 * edge);
            leafFx.fillRect(swayX, swayY, particle.size, particle.size);
          } else if (activeSeason === 'new-year') {
            leafFx.fillStyle(particle.color, 0.88 * edge);
            leafFx.fillRect(swayX - 1, swayY, particle.size + 2, particle.size - 1);
            leafFx.fillRect(swayX, swayY - 1, particle.size, particle.size + 1);
            leafFx.fillStyle(0xba4949, 0.48 * edge);
            leafFx.fillRect(swayX + 1, swayY + 1, 1, 1);
          } else {
            leafFx.fillStyle(particle.color, 0.66 * edge);
            leafFx.fillRect(swayX, swayY, particle.size + 1, particle.size - 1);
          }
        }
      }
    },
  };
}
