export type Vector = { x: number; y: number };
export type Rect = { x: number; y: number; width: number; height: number };
export type CollisionGrid = { bounds: Rect; cellSize: number; columns: number; rows: number; solid: Set<number> };

export function normalize(vector: Vector): Vector {
  const length = Math.hypot(vector.x, vector.y);
  return length > 1 ? { x: vector.x / length, y: vector.y / length } : vector;
}
export function intersects(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}
export function createCollisionGrid(bounds: Rect, obstacles: Rect[], cellSize = 8): CollisionGrid {
  const columns = Math.ceil(bounds.width / cellSize);
  const rows = Math.ceil(bounds.height / cellSize);
  const solid = new Set<number>();
  for (const obstacle of obstacles) {
    const minX = Math.max(0, Math.floor((obstacle.x - bounds.x) / cellSize));
    const maxX = Math.min(columns - 1, Math.ceil((obstacle.x + obstacle.width - bounds.x) / cellSize) - 1);
    const minY = Math.max(0, Math.floor((obstacle.y - bounds.y) / cellSize));
    const maxY = Math.min(rows - 1, Math.ceil((obstacle.y + obstacle.height - bounds.y) / cellSize) - 1);
    for (let y = minY; y <= maxY; y += 1) for (let x = minX; x <= maxX; x += 1) solid.add(y * columns + x);
  }
  return { bounds, cellSize, columns, rows, solid };
}
export function isBodyOpen(body: Rect, grid: CollisionGrid): boolean {
  const { bounds, cellSize, columns, rows, solid } = grid;
  if (body.x < bounds.x || body.y < bounds.y || body.x + body.width > bounds.x + bounds.width || body.y + body.height > bounds.y + bounds.height) return false;
  const minX = Math.floor((body.x - bounds.x) / cellSize);
  const maxX = Math.ceil((body.x + body.width - bounds.x) / cellSize) - 1;
  const minY = Math.floor((body.y - bounds.y) / cellSize);
  const maxY = Math.ceil((body.y + body.height - bounds.y) / cellSize) - 1;
  for (let y = minY; y <= maxY && y < rows; y += 1) for (let x = minX; x <= maxX && x < columns; x += 1) if (solid.has(y * columns + x)) return false;
  return true;
}
/** Small axis-separated steps prevent tunneling and allow sliding along obstacles. */
export function moveWithCollision(position: Vector, velocity: Vector, seconds: number, grid: CollisionGrid): Vector {
  const result = { ...position };
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(velocity.x * seconds), Math.abs(velocity.y * seconds)) / (grid.cellSize / 2)));
  const open = (x: number, y: number) => isBodyOpen({ x: x - 8, y: y - 10, width: 16, height: 10 }, grid);
  for (let i = 0; i < steps; i += 1) {
    const x = result.x + velocity.x * seconds / steps;
    if (open(x, result.y)) result.x = x;
    const y = result.y + velocity.y * seconds / steps;
    if (open(result.x, y)) result.y = y;
  }
  return result;
}
