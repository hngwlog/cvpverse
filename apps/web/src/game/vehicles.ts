import type Phaser from 'phaser';
import { DEFAULT_APPEARANCE, hexToColorNumber, type PlayerAppearance } from '../playerProfile';
import type { MapObject } from './mapValidator.mjs';
import { findNearestOpenPosition, isBodyOpen, isPositionOpen, type CollisionGrid, type Vector } from './movement';

export type VehicleKind = 'car' | 'ebike' | 'moto50';
export type CardinalDir = 'down' | 'up' | 'left' | 'right';

export type VehicleVariantId =
  | 'vehicle-car-white'
  | 'vehicle-car-navy'
  | 'vehicle-ebike-mint'
  | 'vehicle-ebike-cream'
  | 'vehicle-50cc-red'
  | 'vehicle-50cc-black';

export interface VehicleSpec {
  id: VehicleVariantId;
  kind: VehicleKind;
  label: string;
  shortLabel: string;
  ownerLabel: string;
  maxSpeed: number;
  accel: number;
  drag: number;
  bodyWidth: number;
  bodyHeight: number;
  bodyColor: number;
  roofColor: number;
  accentColor: number;
  helmetColor: number;
  maxDisplayKmh: number;
}

export interface ParkedVehicle {
  id: VehicleVariantId;
  spec: VehicleSpec;
  x: number;
  y: number;
  direction: CardinalDir;
}

export interface ActiveVehicleState {
  id: VehicleVariantId;
  kind: VehicleKind;
  label: string;
  shortLabel: string;
  speedKmh: number;
}

export const DRIVABLE_MAPS: ReadonlySet<string> = new Set(['campus-cvp', 'room-garage']);

export function isDrivableMap(mapId: string): boolean {
  return DRIVABLE_MAPS.has(mapId);
}

export const VEHICLE_CATALOG: Readonly<Record<VehicleVariantId, VehicleSpec>> = {
  'vehicle-car-white': {
    id: 'vehicle-car-white',
    kind: 'car',
    label: 'Ô tô giáo viên (Trắng)',
    shortLabel: 'Ô tô giáo viên',
    ownerLabel: 'Khu A · Giáo viên',
    maxSpeed: 235,
    accel: 460,
    drag: 540,
    bodyWidth: 24,
    bodyHeight: 16,
    bodyColor: 0xeef2f6,
    roofColor: 0xfbfdfe,
    accentColor: 0xbac4ce,
    helmetColor: 0x26445f,
    maxDisplayKmh: 32,
  },
  'vehicle-car-navy': {
    id: 'vehicle-car-navy',
    kind: 'car',
    label: 'Ô tô giáo viên (Xanh đen)',
    shortLabel: 'Ô tô giáo viên',
    ownerLabel: 'Khu A · Giáo viên',
    maxSpeed: 235,
    accel: 460,
    drag: 540,
    bodyWidth: 24,
    bodyHeight: 16,
    bodyColor: 0x2c4a6e,
    roofColor: 0x3b608c,
    accentColor: 0x1b3048,
    helmetColor: 0x26445f,
    maxDisplayKmh: 32,
  },
  'vehicle-ebike-mint': {
    id: 'vehicle-ebike-mint',
    kind: 'ebike',
    label: 'Xe máy điện học sinh (Bạc hà)',
    shortLabel: 'Xe điện HS',
    ownerLabel: 'Khu B · Học sinh',
    maxSpeed: 195,
    accel: 540,
    drag: 620,
    bodyWidth: 16,
    bodyHeight: 10,
    bodyColor: 0x4ac2a8,
    roofColor: 0x76dcc6,
    accentColor: 0xe6faf6,
    helmetColor: 0x2f8574,
    maxDisplayKmh: 26,
  },
  'vehicle-ebike-cream': {
    id: 'vehicle-ebike-cream',
    kind: 'ebike',
    label: 'Xe máy điện học sinh (Kem)',
    shortLabel: 'Xe điện HS',
    ownerLabel: 'Khu B · Học sinh',
    maxSpeed: 195,
    accel: 540,
    drag: 620,
    bodyWidth: 16,
    bodyHeight: 10,
    bodyColor: 0xf0e8d2,
    roofColor: 0xfbf6e8,
    accentColor: 0xc29e6c,
    helmetColor: 0xb5864c,
    maxDisplayKmh: 26,
  },
  'vehicle-50cc-red': {
    id: 'vehicle-50cc-red',
    kind: 'moto50',
    label: 'Xe 50cc học sinh (Đỏ trắng)',
    shortLabel: 'Xe 50cc HS',
    ownerLabel: 'Khu C · Học sinh',
    maxSpeed: 212,
    accel: 560,
    drag: 600,
    bodyWidth: 16,
    bodyHeight: 10,
    bodyColor: 0xd63438,
    roofColor: 0xf05256,
    accentColor: 0xf6f6f8,
    helmetColor: 0xb82428,
    maxDisplayKmh: 30,
  },
  'vehicle-50cc-black': {
    id: 'vehicle-50cc-black',
    kind: 'moto50',
    label: 'Xe 50cc học sinh (Đen nhám)',
    shortLabel: 'Xe 50cc HS',
    ownerLabel: 'Khu C · Học sinh',
    maxSpeed: 212,
    accel: 560,
    drag: 600,
    bodyWidth: 16,
    bodyHeight: 10,
    bodyColor: 0x363c44,
    roofColor: 0x525a66,
    accentColor: 0xc4ccd4,
    helmetColor: 0x262c34,
    maxDisplayKmh: 30,
  },
};

export function getVehicleSpec(id: string): VehicleSpec | null {
  if (Object.hasOwn(VEHICLE_CATALOG, id)) {
    return VEHICLE_CATALOG[id as VehicleVariantId];
  }
  return null;
}

export function extractVehicles(objects: ReadonlyArray<MapObject> | undefined): ParkedVehicle[] {
  if (!objects) return [];
  const result: ParkedVehicle[] = [];
  for (const obj of objects) {
    const spec = getVehicleSpec(obj.name);
    if (!spec) continue;
    result.push({
      id: spec.id,
      spec,
      x: obj.x,
      y: obj.y,
      direction: 'down',
    });
  }
  return result;
}

export function findNearestParkedVehicle(
  position: Vector,
  vehicles: ReadonlyArray<ParkedVehicle>,
  radius = 48,
): ParkedVehicle | null {
  let best: ParkedVehicle | null = null;
  let bestDistSq = radius * radius;
  for (const vehicle of vehicles) {
    const distSq = (position.x - vehicle.x) ** 2 + (position.y - vehicle.y) ** 2;
    if (distSq <= bestDistSq) {
      bestDistSq = distSq;
      best = vehicle;
    }
  }
  return best;
}

export function isVehicleBodyOpen(position: Vector, spec: VehicleSpec, grid: CollisionGrid): boolean {
  return isBodyOpen(
    {
      x: position.x - spec.bodyWidth / 2,
      y: position.y - spec.bodyHeight,
      width: spec.bodyWidth,
      height: spec.bodyHeight,
    },
    grid,
  );
}

/** Smooth acceleration, coasting drag, and axis-separated collision sliding for cars and scooters. */
export function stepVehicleDrive(
  position: Vector,
  velocity: Vector,
  input: Vector,
  seconds: number,
  spec: VehicleSpec,
  grid: CollisionGrid,
): { position: Vector; velocity: Vector; speedKmh: number; moving: boolean } {
  const dt = Math.max(0, Math.min(seconds, 0.25));
  let vx = velocity.x;
  let vy = velocity.y;
  const inputLen = Math.hypot(input.x, input.y);

  if (inputLen > 0.01) {
    const nx = input.x / Math.max(1, inputLen);
    const ny = input.y / Math.max(1, inputLen);
    const targetVx = nx * spec.maxSpeed;
    const targetVy = ny * spec.maxSpeed;
    const maxDelta = spec.accel * dt;
    const dvx = targetVx - vx;
    const dvy = targetVy - vy;
    const dvLen = Math.hypot(dvx, dvy);
    if (dvLen <= maxDelta || dvLen === 0) {
      vx = targetVx;
      vy = targetVy;
    } else {
      vx += (dvx / dvLen) * maxDelta;
      vy += (dvy / dvLen) * maxDelta;
    }
  } else {
    const speed = Math.hypot(vx, vy);
    const decel = spec.drag * dt;
    if (speed <= decel || speed === 0) {
      vx = 0;
      vy = 0;
    } else {
      const ratio = (speed - decel) / speed;
      vx *= ratio;
      vy *= ratio;
    }
  }

  const result = { ...position };
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(vx * dt), Math.abs(vy * dt)) / (grid.cellSize / 2)));
  let blockedX = false;
  let blockedY = false;

  for (let i = 0; i < steps; i += 1) {
    const nextX = result.x + (vx * dt) / steps;
    if (isVehicleBodyOpen({ x: nextX, y: result.y }, spec, grid)) {
      result.x = nextX;
    } else {
      blockedX = true;
    }
    const nextY = result.y + (vy * dt) / steps;
    if (isVehicleBodyOpen({ x: result.x, y: nextY }, spec, grid)) {
      result.y = nextY;
    } else {
      blockedY = true;
    }
  }

  if (blockedX) vx = 0;
  if (blockedY) vy = 0;

  const actualSpeed = Math.hypot(vx, vy);
  const speedKmh = Math.round((actualSpeed / spec.maxSpeed) * spec.maxDisplayKmh);
  return {
    position: result,
    velocity: { x: vx, y: vy },
    speedKmh,
    moving: actualSpeed > 4,
  };
}

/** Finds an open standing spot next to the driver's side door when dismounting a vehicle. */
export function findSafeDismountPosition(
  vehiclePos: Vector,
  direction: CardinalDir,
  grid: CollisionGrid,
): Vector {
  const offsets: Vector[] =
    direction === 'up' || direction === 'down'
      ? [
          { x: -24, y: 0 },
          { x: 24, y: 0 },
          { x: 0, y: 24 },
          { x: 0, y: -24 },
        ]
      : [
          { x: 0, y: 22 },
          { x: 0, y: -22 },
          { x: -26, y: 0 },
          { x: 26, y: 0 },
        ];
  for (const off of offsets) {
    const candidate = { x: vehiclePos.x + off.x, y: vehiclePos.y + off.y };
    if (isPositionOpen(candidate, grid)) return candidate;
  }
  return findNearestOpenPosition(vehiclePos, grid, 64, 8) ?? { ...vehiclePos };
}

export function vehicleTextureKey(id: VehicleVariantId, occupied: boolean, dir: CardinalDir): string {
  return `veh-${id}-${occupied ? 'ride' : 'parked'}-${dir}`;
}

/** Generates crisp 4-directional top-down 3/4 pixel-art sprites for teacher cars & student e-bikes/50cc. */
export function createVehicleTextures(scene: Phaser.Scene, appearance: PlayerAppearance = DEFAULT_APPEARANCE): void {
  const make = scene.make as { graphics?: (cfg: { x: number; y: number }, add: boolean) => Phaser.GameObjects.Graphics } | undefined;
  const textures = scene.textures as { exists?: (key: string) => boolean } | undefined;
  if (!make || typeof make.graphics !== 'function') return;

  const outline = 0x1e2832;
  const tire = 0x20262c;
  const glass = 0x4b789a;
  const glassHi = 0xb4ddf4;
  const headlight = 0xfff0a8;
  const taillight = 0xdc3232;
  const skin = hexToColorNumber(appearance.skinColor || DEFAULT_APPEARANCE.skinColor, 0xf6d4be);
  const shirt = hexToColorNumber(appearance.accentColor || DEFAULT_APPEARANCE.accentColor, 0xf5f8fc);

  const dirs: ReadonlyArray<CardinalDir> = ['down', 'up', 'left', 'right'];

  for (const spec of Object.values(VEHICLE_CATALOG)) {
    for (const occupied of [false, true]) {
      for (const dir of dirs) {
        const key = vehicleTextureKey(spec.id, occupied, dir);
        if (textures?.exists?.(key)) continue;

        const isHoriz = dir === 'left' || dir === 'right';
        if (spec.kind === 'car') {
          const w = isHoriz ? 56 : 38;
          const h = isHoriz ? 34 : 52;
          const g = make.graphics({ x: 0, y: 0 }, false);

          if (!isHoriz) {
            // Vertical sedan (up / down)
            g.fillStyle(0x141e28, 0.28);
            g.fillRect(4, 6, 32, 44);
            // Tires
            g.fillStyle(tire, 1);
            g.fillRect(2, 10, 4, 10);
            g.fillRect(32, 10, 4, 10);
            g.fillRect(2, 32, 4, 10);
            g.fillRect(32, 32, 4, 10);
            // Chassis outline & paint
            g.fillStyle(outline, 1);
            g.fillRect(4, 3, 30, 46);
            g.fillStyle(spec.bodyColor, 1);
            g.fillRect(6, 5, 26, 42);
            // Side mirrors
            const mirrorY = dir === 'down' ? 28 : 19;
            g.fillStyle(outline, 1);
            g.fillRect(1, mirrorY, 4, 4);
            g.fillRect(33, mirrorY, 4, 4);
            // Windshield & rear glass
            const frontY = dir === 'down' ? 30 : 12;
            const rearY = dir === 'down' ? 10 : 34;
            g.fillStyle(glass, 1);
            g.fillRect(8, frontY, 22, 10);
            g.fillRect(8, rearY, 22, 7);
            g.fillStyle(glassHi, 0.72);
            g.fillRect(10, frontY + 2, 7, 3);
            // Roof
            g.fillStyle(spec.roofColor, 1);
            g.fillRect(8, 18, 22, 14);
            g.fillStyle(spec.accentColor, 0.55);
            g.fillRect(8, 18, 22, 2);
            // Headlights & taillights
            const hlY = dir === 'down' ? 44 : 5;
            const tlY = dir === 'down' ? 5 : 44;
            g.fillStyle(headlight, 1);
            g.fillRect(7, hlY, 6, 3);
            g.fillRect(25, hlY, 6, 3);
            if (occupied) {
              // Subtle forward headlight glow cone when engine is on!
              g.fillStyle(headlight, 0.22);
              g.fillRect(6, dir === 'down' ? 47 : 0, 8, 5);
              g.fillRect(24, dir === 'down' ? 47 : 0, 8, 5);
            }
            g.fillStyle(taillight, 1);
            g.fillRect(7, tlY, 6, 2);
            g.fillRect(25, tlY, 6, 2);
          } else {
            // Horizontal sedan (left / right)
            const facingRight = dir === 'right';
            g.fillStyle(0x141e28, 0.28);
            g.fillRect(4, 16, 48, 16);
            // Wheels
            g.fillStyle(tire, 1);
            g.fillRect(10, 24, 10, 6);
            g.fillRect(36, 24, 10, 6);
            g.fillStyle(0x8894a0, 1);
            g.fillRect(13, 26, 4, 3);
            g.fillRect(39, 26, 4, 3);
            // Lower body
            g.fillStyle(outline, 1);
            g.fillRect(3, 12, 50, 15);
            g.fillStyle(spec.bodyColor, 1);
            g.fillRect(5, 14, 46, 11);
            // Upper cabin & glass windows
            const cabX = facingRight ? 13 : 15;
            g.fillStyle(outline, 1);
            g.fillRect(cabX, 4, 28, 12);
            g.fillStyle(spec.roofColor, 1);
            g.fillRect(cabX + 2, 5, 24, 4);
            g.fillStyle(glass, 1);
            g.fillRect(cabX + 2, 9, 10, 6);
            g.fillRect(cabX + 14, 9, 10, 6);
            g.fillStyle(glassHi, 0.72);
            g.fillRect(cabX + 3, 10, 4, 2);
            g.fillRect(cabX + 15, 10, 4, 2);
            // Driver silhouette inside cabin when occupied
            if (occupied) {
              const drvX = facingRight ? cabX + 16 : cabX + 4;
              g.fillStyle(skin, 1);
              g.fillRect(drvX, 10, 5, 4);
            }
            // Headlights & taillights
            const hlX = facingRight ? 49 : 4;
            const tlX = facingRight ? 4 : 49;
            g.fillStyle(headlight, 1);
            g.fillRect(hlX, 15, 3, 5);
            if (occupied) {
              g.fillStyle(headlight, 0.25);
              g.fillRect(facingRight ? 52 : 0, 14, 4, 7);
            }
            g.fillStyle(taillight, 1);
            g.fillRect(tlX, 15, 3, 5);
          }
          g.generateTexture(key, w, h);
          g.destroy();
        } else {
          // Student Electric Bike / 50cc Motorbike (with optional chibi rider wearing helmet!)
          const w = 36;
          const h = 42;
          const g = make.graphics({ x: 0, y: 0 }, false);
          const is50cc = spec.kind === 'moto50';

          // Ground shadow
          g.fillStyle(0x141e28, 0.28);
          g.fillRect(isHoriz ? 5 : 10, 32, isHoriz ? 26 : 16, 6);

          if (!isHoriz) {
            // Vertical bike (down / up)
            g.fillStyle(tire, 1);
            g.fillRect(15, 12, 6, 8);
            g.fillRect(15, 28, 6, 9);
            // Frame & fairing
            g.fillStyle(outline, 1);
            g.fillRect(11, 14, 14, 20);
            g.fillStyle(spec.bodyColor, 1);
            g.fillRect(12, 15, 12, 18);
            if (is50cc) {
              g.fillStyle(spec.accentColor, 1);
              g.fillRect(11, dir === 'down' ? 23 : 16, 14, 5);
            }
            // Saddle
            g.fillStyle(0x2e343c, 1);
            g.fillRect(13, 18, 10, 8);
            // Handlebars
            const barY = dir === 'down' ? 25 : 15;
            g.fillStyle(outline, 1);
            g.fillRect(7, barY, 22, 3);
            if (dir === 'down') {
              g.fillStyle(headlight, 1);
              g.fillRect(16, 28, 4, 3);
              if (occupied) {
                g.fillStyle(headlight, 0.25);
                g.fillRect(14, 31, 8, 5);
              }
            } else {
              g.fillStyle(taillight, 1);
              g.fillRect(16, 31, 4, 2);
            }
            // Rider sitting on bike with cute safety helmet!
            if (occupied) {
              g.fillStyle(outline, 1);
              g.fillRect(11, 14, 14, 11);
              g.fillStyle(shirt, 1);
              g.fillRect(12, 15, 12, 8);
              // Helmet + visor
              g.fillStyle(outline, 1);
              g.fillRect(10, 3, 16, 13);
              g.fillStyle(spec.helmetColor, 1);
              g.fillRect(11, 4, 14, 9);
              g.fillStyle(0xffffff, 0.35);
              g.fillRect(13, 5, 5, 2);
              if (dir === 'down') {
                g.fillStyle(skin, 1);
                g.fillRect(12, 11, 12, 4);
                g.fillStyle(outline, 1);
                g.fillRect(14, 12, 2, 2);
                g.fillRect(20, 12, 2, 2);
              }
            }
          } else {
            // Horizontal bike (left / right)
            const facingRight = dir === 'right';
            // Rear & front wheels
            g.fillStyle(tire, 1);
            g.fillRect(6, 27, 8, 8);
            g.fillRect(22, 27, 8, 8);
            g.fillStyle(0x98a4b0, 1);
            g.fillRect(9, 30, 2, 2);
            g.fillRect(25, 30, 2, 2);
            // Scooter / 50cc silhouette
            g.fillStyle(outline, 1);
            g.fillRect(6, 20, 24, 10);
            g.fillStyle(spec.bodyColor, 1);
            g.fillRect(8, 21, 20, 8);
            // Front apron & leg shield
            const frontX = facingRight ? 22 : 8;
            g.fillStyle(is50cc ? spec.accentColor : spec.roofColor, 1);
            g.fillRect(frontX, 17, 6, 12);
            // Handlebars & headlight
            g.fillStyle(outline, 1);
            g.fillRect(facingRight ? 23 : 9, 14, 4, 5);
            g.fillStyle(headlight, 1);
            g.fillRect(facingRight ? 28 : 5, 19, 3, 4);
            if (occupied) {
              g.fillStyle(headlight, 0.25);
              g.fillRect(facingRight ? 31 : 1, 18, 4, 6);
            }
            // Saddle
            g.fillStyle(0x2e343c, 1);
            g.fillRect(facingRight ? 10 : 16, 19, 10, 4);
            // Rider sitting on bike wearing helmet!
            if (occupied) {
              const rx = facingRight ? 12 : 14;
              g.fillStyle(outline, 1);
              g.fillRect(rx, 13, 10, 11);
              g.fillStyle(shirt, 1);
              g.fillRect(rx + 1, 14, 8, 8);
              // Helmeted head
              g.fillStyle(outline, 1);
              g.fillRect(rx - 1, 2, 13, 12);
              g.fillStyle(spec.helmetColor, 1);
              g.fillRect(rx, 3, 11, 8);
              g.fillStyle(0xffffff, 0.35);
              g.fillRect(rx + 2, 4, 4, 2);
              // Face peeking forward
              g.fillStyle(skin, 1);
              g.fillRect(facingRight ? rx + 6 : rx + 1, 9, 4, 4);
            }
          }

          g.generateTexture(key, w, h);
          g.destroy();
        }
      }
    }
  }
}
