import type Phaser from 'phaser';
import type { SeasonThemeId } from '../seasonTheme';
import type { GameMap } from './mapValidator.mjs';

type Point = { x: number; y: number };
type Graphics = Phaser.GameObjects.Graphics;

// Relative to authored landmarks. Props are intentionally asymmetric at the pond
// and terraces, and never occupy the center of a portal or its approach.
const DISPLAYS = {
  'main-entry': [[-112, 48], [76, 48]],
  academic: [[76, 0]],
  auditorium: [[-136, 0]],
  terrace: [[64, 48]],
  library: [[-76, -48]],
  sports: [[-112, 48], [112, 48]],
  'rear-overlook': [[-112, 48], [112, 48]],
} as const;

export function rect(g: Graphics, color: number, x: number, y: number, w: number, h: number, alpha = 1) {
  g.fillStyle(color, alpha);
  g.fillRect(x, y, w, h);
}

export function lantern(g: Graphics, x: number, y: number, size: number) {
  rect(g, 0xffbd57, x - size * 1.5, y - size, size * 3, size * 2.5, 0.13);
  rect(g, 0x8e272b, x - size, y, size * 2, size + 2);
  rect(g, 0xe6553d, x - size + 2, y - 2, size * 2 - 4, size + 6);
  rect(g, 0xff8460, x - size / 2, y, size - 1, size + 2);
  rect(g, 0xffce68, x - size / 2, y - 3, size, 2);
  rect(g, 0xffce68, x - size / 2, y + size + 3, size, 2);
  rect(g, 0xe9a747, x - 1, y + size + 5, 2, 5);
}

export function winterDisplay(g: Graphics, x: number, y: number, centerpiece: boolean) {
  const scale = centerpiece ? 1.5 : 1;
  const pixel = (color: number, dx: number, dy: number, w: number, h: number, alpha = 1) =>
    rect(g, color, x + dx * scale, y + dy * scale, w * scale, h * scale, alpha);
  pixel(0x263a3f, -24, -2, 48, 5, 0.22);
  pixel(0xb6d8d9, -16, -3, 32, 4);
  pixel(0x85583d, -3, -11, 6, 10);
  for (let tier = 0; tier < 3; tier += 1) {
    for (let step = 0; step < 5; step += 1) {
      const width = 2 + tier * 4 + step * 2;
      const top = -52 + tier * 13 + step * 3;
      pixel(0x174c40, -width, top, width * 2, 3);
      pixel(0x2b7859, -width + 1, top, width + 4, 2);
      if (step === 3) pixel(0xb9e1db, -width + 2, top, 6 + tier * 2, 1);
    }
  }
  for (const [dx, dy, color] of [[2, -43, 0xffce64], [-5, -30, 0xee7167], [7, -25, 0xffd776],
    [-11, -17, 0xffca60], [13, -14, 0xf17669], [-2, -13, 0xffe4a0]] as const) {
    pixel(color, dx - 2, dy - 2, 7, 7, 0.19);
    pixel(color, dx, dy, 3, 3);
  }
  pixel(0xffd46e, -1, -60, 2, 10);
  pixel(0xffd46e, -4, -57, 8, 3);
  pixel(0xfff3c0, -1, -57, 2, 3);
  pixel(0xa83746, -22, -9, 11, 9);
  pixel(0xffc96b, -18, -10, 2, 10);
  pixel(0xc75553, -23, -10, 13, 3);
  pixel(0x2d8675, 13, -8, 10, 8);
  pixel(0xf5dc91, 17, -8, 2, 8);
}

export function springDisplay(g: Graphics, x: number, y: number, centerpiece: boolean, gold: boolean) {
  const bloom = gold ? 0xf5b83e : 0xe3759c;
  const petal = gold ? 0xffe197 : 0xffb9cd;
  rect(g, 0x293a34, x - 24, y - 2, 48, 5, 0.20);
  rect(g, 0x823e37, x - 16, y - 12, 24, 12);
  rect(g, 0xb86049, x - 18, y - 12, 28, 4);
  rect(g, 0xe6a657, x - 12, y - 7, 16, 2);
  rect(g, 0x81533e, x - 5, y - 45, 3, 33);
  rect(g, 0x81533e, x - 15, y - 34, 13, 2);
  rect(g, 0x81533e, x + 3, y - 39, 10, 2);
  rect(g, 0x81533e, x + 3, y - 37, 2, 12);
  for (const [dx, dy] of [[-15, -34], [-12, -28], [-6, -45], [0, -39], [12, -39], [8, -29], [-4, -24]] as const) {
    rect(g, bloom, x + dx - 4, y + dy - 2, 9, 5);
    rect(g, bloom, x + dx - 2, y + dy - 4, 5, 9);
    rect(g, petal, x + dx - 1, y + dy - 2, 3, 3);
  }
  const poleX = x + 21;
  const poleTop = y - (centerpiece ? 64 : 49);
  rect(g, 0x87543e, poleX, poleTop, 3, y - poleTop);
  rect(g, 0xd6a04e, poleX - 14, poleTop, 17, 3);
  rect(g, 0x754633, poleX - 11, poleTop + 2, 2, 5);
  lantern(g, poleX - 10, poleTop + 9, centerpiece ? 9 : 7);
}

function pondDisplay(g: Graphics, x: number, y: number, season: SeasonThemeId) {
  g.clear();
  if (season === 'default') return;
  rect(g, 0x283b3a, x - 25, y - 2, 50, 5, 0.22);
  if (season === 'christmas') {
    rect(g, 0xa9d0d8, x - 21, y - 3, 42, 4);
    rect(g, 0xc3e1e6, x - 13, y - 18, 26, 14);
    rect(g, 0xeaf9f6, x - 10, y - 21, 20, 20);
    rect(g, 0xeaf9f6, x - 8, y - 35, 16, 15);
    rect(g, 0x9ac4cc, x - 8, y - 23, 16, 3);
    rect(g, 0x304559, x - 8, y - 42, 15, 7);
    rect(g, 0x304559, x - 11, y - 36, 22, 3);
    rect(g, 0xb8434d, x - 10, y - 22, 21, 4);
    rect(g, 0xb8434d, x + 5, y - 19, 4, 9);
    rect(g, 0xf1ab5b, x - 1, y - 27, 6, 2);
    rect(g, 0x344757, x - 4, y - 31, 2, 2);
    rect(g, 0x344757, x + 3, y - 31, 2, 2);
  } else {
    rect(g, 0x9c4738, x - 24, y - 13, 48, 13);
    rect(g, 0xe5a554, x - 26, y - 14, 52, 4);
    for (const [dx, dy, color] of [[-19, -17, 0xffca54], [-12, -24, 0xf895a7], [-4, -18, 0xffd672],
      [4, -25, 0xf18fa6], [12, -19, 0xffcb52], [20, -23, 0xf49baa]] as const) {
      rect(g, 0x4d8054, x + dx - 1, y + dy, 3, -dy - 10);
      rect(g, color, x + dx - 4, y + dy - 3, 9, 6);
      rect(g, color, x + dx - 2, y + dy - 5, 5, 10);
      rect(g, 0xffe7a7, x + dx - 1, y + dy - 1, 3, 3);
    }
  }
}

export function createCampusFestival(scene: Phaser.Scene, map: GameMap, entrance: Point) {
  const points = map.layers.find(layer => layer.name === 'Interactions')?.objects ?? [];
  const spawns = map.layers.find(layer => layer.name === 'Spawns')?.objects ?? [];
  // Only the arrival walk, the west garden and the sports approach get lit trees.
  // The perimeter and pond edge remain quieter so displays are readable.
  const litTrees = new Set([
    'Cây cọ mặt tiền 03', 'Cây cọ mặt tiền 04', 'Cây cọ mặt tiền 05',
    'Cây cọ mặt tiền 06', 'Cây cọ mặt tiền 07', 'Cây cọ mặt tiền 08',
    'Cây xanh 12', 'Cây xanh 13', 'Cây xanh 15', 'Cây xanh 20', 'Cây xanh 21',
  ]);
  const trees = map.layers.find(layer => layer.name === 'Objects')?.objects
    ?.filter(object => object.gid && litTrees.has(object.name)) ?? [];
  const light = scene.add.graphics().setDepth(-0.28);
  const layer = (x: number, y: number, centerpiece: boolean, gold: boolean) =>
    ({ x, y, centerpiece, gold, graphics: scene.add.graphics().setDepth(y) });
  const displays = [
    layer(entrance.x - 102, entrance.y + 10, false, false),
    layer(entrance.x + 102, entrance.y + 10, false, true),
    ...points.flatMap(point => {
      const offsets = Object.entries(DISPLAYS).find(([id]) => id === point.name)?.[1] ?? [];
      return offsets.map(([dx, dy], index) => layer(point.x + dx, point.y + dy, index === 0, index === 1));
    }),
    ...spawns.flatMap(point => {
      if (point.name === 'return-sports') return [layer(point.x - 30, point.y + 56, false, true)];
      if (point.name === 'return-pool') return [layer(point.x + 56, point.y, false, true)];
      return [];
    }),
  ];
  const canopies = trees.map(tree => ({
    x: tree.x + tree.width / 2,
    y: tree.y - tree.height * 0.57,
    graphics: scene.add.graphics().setDepth(tree.y + 0.25),
  }));
  const garlands = points.filter(point => point.name === 'main-entry' || point.name === 'sports')
    .map(point => ({ x: point.x, y: point.y + 18, graphics: scene.add.graphics().setDepth(point.y + 70) }));
  const pond = points.find(point => point.name === 'pond');
  const pondLayer = pond ? layer(pond.x + 59, pond.y + 95, false, false) : undefined;

  return (season: SeasonThemeId) => {
    light.clear();
    for (const { graphics, x, y, centerpiece, gold } of displays) {
      graphics.clear();
      if (season === 'christmas') winterDisplay(graphics, x, y, centerpiece);
      if (season === 'new-year') springDisplay(graphics, x, y, centerpiece, gold);
      if (season !== 'default') {
        light.fillStyle(season === 'christmas' ? 0xffd693 : 0xf8ae67, 0.18);
        light.fillEllipse(x, y + 2, centerpiece ? 82 : 54, centerpiece ? 24 : 16);
      }
    }
    for (const { graphics, x, y } of canopies) {
      graphics.clear();
      if (season === 'christmas') {
        for (const [dx, dy, color] of [[-13, -4, 0xffdb83], [-5, 1, 0xed7968], [4, 2, 0xffe6a1], [13, -3, 0x8fe5c0]] as const) {
          rect(graphics, color, x + dx - 2, y + dy - 2, 7, 7, 0.22);
          rect(graphics, color, x + dx, y + dy, 3, 3);
        }
      }
      if (season === 'new-year') {
        lantern(graphics, x - 10, y + 4, 5);
        lantern(graphics, x + 10, y + 8, 6);
      }
    }
    for (const { graphics, x, y } of garlands) {
      graphics.clear();
      if (season === 'default') continue;
      const cableY = y - 98;
      for (const side of [-1, 1]) {
        rect(graphics, 0x725749, x + side * 64, cableY, 3, y - cableY);
        rect(graphics, 0xd9ab60, x + side * 64 - 1, cableY - 2, 5, 3);
      }
      for (let dx = -64; dx < 64; dx += 4) {
        const sag = Math.round(10 * (1 - (dx / 64) ** 2));
        rect(graphics, 0x3b4c42, x + dx, cableY + sag, 5, 2);
        if ((dx + 64) % 16 !== 8) continue;
        if (season === 'christmas') {
          rect(graphics, 0xffcb78, x + dx - 2, cableY + 1 + sag, 7, 8, 0.22);
          rect(graphics, (dx + 64) % 32 === 8 ? 0xf47965 : 0xffdc87, x + dx, cableY + 3 + sag, 3, 4);
        } else {
          lantern(graphics, x + dx, cableY + 8 + sag, 4);
        }
      }
    }
    if (pondLayer) pondDisplay(pondLayer.graphics, pondLayer.x, pondLayer.y, season);
  };
}
