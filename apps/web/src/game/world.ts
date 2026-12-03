import { createCollisionGrid, type Rect } from './movement';

// Fictional demonstration scenery; these positions do not depict the real CVP campus.
export const WORLD = { x: 0, y: 0, width: 1280, height: 960 };
export const BUILDINGS = [{ x: 170, y: 125, width: 300, height: 170 }, { x: 790, y: 140, width: 245, height: 155 }];
export const TREES = [{ x: 95, y: 410 }, { x: 375, y: 470 }, { x: 755, y: 370 }, { x: 1100, y: 430 }, { x: 160, y: 765 }, { x: 1040, y: 740 }];
export const BENCHES = [{ x: 510, y: 395 }, { x: 880, y: 690 }];
export const OBSTACLES: Rect[] = [
  ...BUILDINGS.map(({ x, y, width, height }) => ({ x, y: y + 28, width, height: height - 28 })),
  ...TREES.map(({ x, y }) => ({ x: x - 12, y: y - 10, width: 24, height: 20 })),
  ...BENCHES.map(({ x, y }) => ({ x: x - 29, y: y - 10, width: 58, height: 20 })),
];
export const GRID = createCollisionGrid(WORLD, OBSTACLES);
