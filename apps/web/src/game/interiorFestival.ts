import type Phaser from 'phaser';
import type { SeasonThemeId } from '../seasonTheme';
import type { RoomKind } from './rooms';
import { lantern, rect, springDisplay, winterDisplay } from './campusFestival';

type Graphics = Phaser.GameObjects.Graphics;
type SetPiece = 'arch' | 'showpiece' | 'wall' | 'table' | 'runner' | 'edge' | 'banner';
type Placement = readonly [piece: SetPiece, x: number, y: number, width?: number];

// World coordinates for the fictional room maps. Table/wall pieces deliberately
// attach to existing furniture or wall surfaces; runners only tint the floor.
const INTERIORS: Record<Exclude<RoomKind, 'exterior'>, readonly Placement[]> = {
  lobby: [['runner', 512, 362, 92], ['showpiece', 409, 373], ['showpiece', 615, 373], ['arch', 512, 329, 144], ['wall', 208, 148], ['wall', 816, 148]],
  corridor: [['edge', 416, 656, 92], ['edge', 832, 516, 86], ['edge', 1308, 654, 90], ['edge', 2112, 654, 90]],
  classroom: [['wall', 352, 84], ['table', 184, 109], ['edge', 192, 428, 72]],
  'computer-lab': [['wall', 352, 84], ['table', 184, 109], ['edge', 612, 82, 58]],
  'science-lab': [['wall', 352, 84], ['edge', 548, 94, 68]],
  lounge: [['wall', 304, 110], ['table', 288, 237], ['edge', 192, 360, 86]],
  library: [['wall', 208, 146], ['table', 142, 175], ['edge', 304, 203, 96], ['edge', 532, 203, 96], ['table', 320, 288], ['table', 544, 288]],
  community: [['banner', 448, 102, 142], ['table', 167, 209], ['table', 392, 308], ['table', 615, 306], ['table', 392, 401], ['table', 615, 401]],
  'dorm-corridor': [['edge', 352, 242, 64], ['edge', 1376, 363, 76], ['edge', 1504, 363, 76]],
  'dorm-room': [['wall', 320, 112], ['table', 527, 240], ['edge', 498, 142, 62]],
  'sports-hall': [['banner', 1008, 325, 114], ['wall', 1008, 275], ['edge', 256, 124, 104], ['edge', 224, 625, 104], ['wall', 48, 315]],
  pool: [['wall', 144, 74], ['edge', 386, 54, 94], ['edge', 660, 54, 94], ['wall', 928, 297]],
  garage: [['wall', 272, 103], ['edge', 272, 120, 45], ['wall', 1152, 82]],
};

function glow(g: Graphics, x: number, y: number, width: number, color: number) {
  const height = width * 0.44;
  g.fillStyle(color, 0.13);
  g.fillEllipse(x, y, width, height);
  g.fillStyle(color, 0.17);
  g.fillEllipse(x, y, width * 0.62, height * 0.58);
}

function wallPiece(g: Graphics, x: number, y: number, winter: boolean) {
  if (winter) {
    g.lineStyle(5, 0x244d43);
    g.strokeEllipse(x, y, 23, 19);
    g.lineStyle(2, 0x67a079);
    g.strokeEllipse(x - 1, y - 1, 21, 17);
    rect(g, 0xe26d56, x - 5, y + 6, 10, 4);
    rect(g, 0xf0c36d, x - 1, y + 5, 2, 6);
    for (const [dx, dy] of [[-8, -5], [7, -6], [9, 3]] as const) rect(g, 0xf5d78b, x + dx, y + dy, 2, 2);
  } else {
    rect(g, 0x6c3134, x - 19, y - 11, 12, 23);
    rect(g, 0x6c3134, x + 7, y - 11, 12, 23);
    for (const dx of [-18, 8]) {
      rect(g, 0xb93e39, x + dx, y - 10, 10, 21);
      rect(g, 0xf6cd77, x + dx, y - 10, 10, 1);
      rect(g, 0xf6cd77, x + dx, y + 10, 10, 1);
      for (const dy of [-5, 0, 5]) rect(g, 0xf6cd77, x + dx + 3, y + dy, 4, 1);
    }
    lantern(g, x, y - 8, 5);
  }
}

function tabletop(g: Graphics, x: number, y: number, winter: boolean) {
  rect(g, 0x4f3933, x - 7, y - 2, 14, 3, 0.35);
  if (winter) {
    rect(g, 0x755146, x - 1, y - 6, 2, 6);
    for (const [dy, w] of [[-19, 4], [-15, 8], [-11, 12], [-7, 16]] as const) {
      rect(g, 0x33775b, x - w / 2, y + dy, w, 4);
    }
    rect(g, 0xffd683, x - 1, y - 21, 2, 3);
    rect(g, 0xf48872, x + 2, y - 10, 2, 2);
  } else {
    rect(g, 0x8e5042, x - 5, y - 8, 10, 8);
    rect(g, 0xeab364, x - 6, y - 8, 12, 2);
    rect(g, 0x7d5742, x - 1, y - 20, 2, 12);
    for (const [dx, dy, color] of [[-5, -16, 0xe8799a], [1, -22, 0xf4a0b5], [5, -15, 0xffce68]] as const) {
      rect(g, color, x + dx - 2, y + dy, 5, 2);
      rect(g, color, x + dx, y + dy - 2, 2, 5);
    }
  }
}

function trim(g: Graphics, x: number, y: number, width: number, winter: boolean, arch: boolean) {
  const left = x - width / 2;
  rect(g, winter ? 0x234d41 : 0x864238, left, y, width, 2);
  if (arch) {
    for (const edge of [left, left + width - 2]) {
      rect(g, winter ? 0x365746 : 0x8b493c, edge, y, 3, 22);
      rect(g, 0xf2ce7b, edge - 1, y + 20, 5, 2);
    }
  }
  for (let dx = 10; dx < width - 5; dx += arch ? 20 : 15) {
    if (winter) {
      rect(g, 0xffd287, left + dx - 2, y - 2, 7, 8, 0.23);
      rect(g, dx % 3 === 0 ? 0xf1866d : 0xffdf9c, left + dx, y + 1, 3, 3);
    } else if (arch) {
      lantern(g, left + dx, y + 3, 4);
    } else {
      rect(g, 0xc7423d, left + dx - 3, y + 2, 7, 5);
      rect(g, 0xe7aa59, left + dx - 2, y + 6, 5, 1);
    }
  }
}

function banner(g: Graphics, x: number, y: number, width: number, winter: boolean) {
  const left = x - width / 2;
  const fabric = winter ? 0x285849 : 0xa23136;
  rect(g, 0x514641, left - 4, y - 18, width + 8, 3);
  rect(g, fabric, left, y - 15, width, 20);
  rect(g, 0xe7b86a, left + 3, y - 13, width - 6, 1);
  rect(g, 0xe7b86a, left + 3, y + 2, width - 6, 1);
  for (const dx of [-width / 3, 0, width / 3]) {
    rect(g, 0xffda83, x + dx - 1, y - 12, 2, 12);
    rect(g, 0xffda83, x + dx - 4, y - 9, 8, 5);
    rect(g, winter ? 0xfff2bb : 0xf89977, x + dx - 1, y - 8, 2, 3);
  }
}

export function createInteriorFestival(scene: Phaser.Scene, room: Exclude<RoomKind, 'exterior'>) {
  const floor = scene.add.graphics().setDepth(-0.28);
  const layers = INTERIORS[room].map(([piece, x, y, width = 60]) => ({
    piece, x, y, width,
    graphics: piece === 'runner' ? floor : scene.add.graphics().setDepth(y + (piece === 'table' || piece === 'edge' ? 32.4 : 0.4)),
  }));

  return (season: SeasonThemeId) => {
    floor.clear();
    for (const { piece, x, y, width, graphics } of layers) {
      if (graphics !== floor) graphics.clear();
      if (season === 'default') continue;
      const winter = season === 'christmas';
      const amber = winter ? 0xffcf7a : 0xffb96e;
      if (piece === 'runner') {
        rect(floor, winter ? 0x2b5a48 : 0x9a3a35, x - width / 2, y - 57, width, 112, 0.75);
        for (const side of [-1, 1]) rect(floor, 0xf1c975, x + side * (width / 2 - 5), y - 54, 2, 106, 0.72);
      } else if (piece === 'showpiece') {
        glow(floor, x, y, 94, amber);
        if (winter) winterDisplay(graphics, x, y, true);
        else springDisplay(graphics, x, y, true, x > 512);
      } else if (piece === 'banner') {
        banner(graphics, x, y, width, winter);
      } else if (piece === 'table') {
        tabletop(graphics, x, y, winter);
      } else if (piece === 'wall') {
        wallPiece(graphics, x, y, winter);
      } else {
        glow(floor, x, y + 20, width, amber);
        trim(graphics, x, y, width, winter, piece === 'arch');
      }
    }
  };
}
