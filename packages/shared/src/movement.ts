export type Vector = { x: number; y: number };
export type Rect = { x: number; y: number; width: number; height: number };
export type CollisionGrid = { bounds: Rect; cellSize: number; columns: number; rows: number; solid: Set<number> };
export type ElevationLevel = 'ground' | 'bridge';

export interface BridgeOverpass {
  id: string;
  mapId: string;
  northY: number;
  southY: number;
  northCenterX: number;
  southCenterX: number;
  halfWidth: number;
  entryDepth: number;
}

/** Elevated bridges where entering from either end walks OVER the bridge deck, while crossing sideways walks UNDER. */
export const MAP_BRIDGES: ReadonlyArray<BridgeOverpass> = [
  {
    id: 'library-bridge',
    mapId: 'campus-cvp',
    northY: 896,
    southY: 1568,
    northCenterX: 1118,
    southCenterX: 1156,
    halfWidth: 42,
    entryDepth: 48,
  },
];

export function bridgeCenterXAt(bridge: BridgeOverpass, y: number): number {
  const t = Math.max(0, Math.min(1, (y - bridge.northY) / Math.max(1, bridge.southY - bridge.northY)));
  return bridge.northCenterX + (bridge.southCenterX - bridge.northCenterX) * t;
}

export function isOnBridgeDeck(position: Vector, bridge: BridgeOverpass): boolean {
  if (position.y < bridge.northY - 8 || position.y > bridge.southY + 8) return false;
  const cx = bridgeCenterXAt(bridge, position.y);
  return Math.abs(position.x - cx) <= bridge.halfWidth;
}

export function isAtBridgeEntrance(position: Vector, bridge: BridgeOverpass): boolean {
  const cx = bridgeCenterXAt(bridge, position.y);
  if (Math.abs(position.x - cx) > bridge.halfWidth) return false;
  const atNorth = position.y >= bridge.northY - 12 && position.y <= bridge.northY + bridge.entryDepth;
  const atSouth = position.y >= bridge.southY - bridge.entryDepth && position.y <= bridge.southY + 12;
  return atNorth || atSouth;
}

/** Resolves whether the player is walking on an overpass bridge deck or on the ground underneath. */
export function resolveBridgeElevation(
  position: Vector,
  current: ElevationLevel,
  mapId: string,
): { elevation: ElevationLevel; bridge: BridgeOverpass | null } {
  const bridges = MAP_BRIDGES.filter(b => b.mapId === mapId);
  for (const bridge of bridges) {
    if (current === 'bridge') {
      if (isOnBridgeDeck(position, bridge)) {
        return { elevation: 'bridge', bridge };
      }
    } else if (isAtBridgeEntrance(position, bridge)) {
      return { elevation: 'bridge', bridge };
    }
  }
  return { elevation: 'ground', bridge: null };
}

/** Moves along an elevated bridge deck constrained only by its side glass railings, bypassing ground stilts below. */
export function moveOnBridgeDeck(position: Vector, velocity: Vector, seconds: number, bridge: BridgeOverpass): Vector {
  const nextY = position.y + velocity.y * seconds;
  const nextX = position.x + velocity.x * seconds;
  const cx = bridgeCenterXAt(bridge, nextY);
  // Allow stepping cleanly off the north or south end onto ground, while clamping sideways within the bridge railings
  const withinDeckY = nextY >= bridge.northY - 4 && nextY <= bridge.southY + 4;
  const clampedX = withinDeckY
    ? Math.max(cx - bridge.halfWidth + 8, Math.min(cx + bridge.halfWidth - 8, nextX))
    : nextX;
  return { x: clampedX, y: nextY };
}

const PLAYER_HALF_W = 8;
const PLAYER_BODY_H = 10;

export function playerBodyAt(position: Vector): Rect {
  return { x: position.x - PLAYER_HALF_W, y: position.y - PLAYER_BODY_H, width: PLAYER_HALF_W * 2, height: PLAYER_BODY_H };
}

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
export function isPositionOpen(position: Vector, grid: CollisionGrid): boolean {
  return isBodyOpen(playerBodyAt(position), grid);
}
export function clampPlayerPosition(position: Vector, grid: CollisionGrid): Vector {
  const { bounds } = grid;
  return {
    x: Math.max(bounds.x + PLAYER_HALF_W, Math.min(bounds.x + bounds.width - PLAYER_HALF_W, position.x)),
    y: Math.max(bounds.y + PLAYER_BODY_H, Math.min(bounds.y + bounds.height, position.y)),
  };
}
/** Small axis-separated steps prevent tunneling and allow sliding along obstacles. */
export function moveWithCollision(position: Vector, velocity: Vector, seconds: number, grid: CollisionGrid): Vector {
  const result = { ...position };
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(velocity.x * seconds), Math.abs(velocity.y * seconds)) / (grid.cellSize / 2)));
  const open = (x: number, y: number) => isBodyOpen({ x: x - PLAYER_HALF_W, y: y - PLAYER_BODY_H, width: PLAYER_HALF_W * 2, height: PLAYER_BODY_H }, grid);
  for (let i = 0; i < steps; i += 1) {
    const x = result.x + velocity.x * seconds / steps;
    if (open(x, result.y)) result.x = x;
    const y = result.y + velocity.y * seconds / steps;
    if (open(result.x, y)) result.y = y;
  }
  return result;
}

/** Finds the closest walkable player position when clicking directly on a solid door, bench, or wall. */
export function findNearestOpenPosition(target: Vector, grid: CollisionGrid, maxRadius = 64, step = 8): Vector | null {
  const clamped = clampPlayerPosition(target, grid);
  if (isPositionOpen(clamped, grid)) return clamped;
  for (let radius = step; radius <= maxRadius; radius += step) {
    const samples = Math.max(8, Math.round((2 * Math.PI * radius) / step));
    let best: Vector | null = null;
    let bestDistSq = Infinity;
    for (let i = 0; i < samples; i += 1) {
      const angle = (i * 2 * Math.PI) / samples;
      const candidate = clampPlayerPosition(
        { x: clamped.x + Math.cos(angle) * radius, y: clamped.y + Math.sin(angle) * radius },
        grid,
      );
      if (!isPositionOpen(candidate, grid)) continue;
      const dSq = (candidate.x - clamped.x) ** 2 + (candidate.y - clamped.y) ** 2;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = candidate;
      }
    }
    if (best) return best;
  }
  return null;
}

export function isLineWalkable(from: Vector, to: Vector, grid: CollisionGrid): boolean {
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  const stepSize = Math.max(4, grid.cellSize / 2);
  const steps = Math.max(1, Math.ceil(distance / stepSize));
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    const sample = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
    if (!isPositionOpen(sample, grid)) return false;
  }
  return true;
}

/** Lightweight 8-directional A* pathfinder with line-of-sight smoothing for responsive click-to-move. */
export function findPath(start: Vector, goal: Vector, grid: CollisionGrid, maxExpansions = 3200): Vector[] {
  const snappedGoal = findNearestOpenPosition(goal, grid);
  if (!snappedGoal) return [];
  if (Math.hypot(snappedGoal.x - start.x, snappedGoal.y - start.y) <= 3) return [];
  if (isLineWalkable(start, snappedGoal, grid)) return [snappedGoal];

  const navStep = grid.cellSize * 2;
  const cols = Math.max(1, Math.floor(grid.bounds.width / navStep));
  const rows = Math.max(1, Math.floor(grid.bounds.height / navStep));
  const toCell = (p: Vector) => ({
    cx: Math.max(0, Math.min(cols - 1, Math.floor((p.x - grid.bounds.x) / navStep))),
    cy: Math.max(0, Math.min(rows - 1, Math.floor((p.y - grid.bounds.y) / navStep))),
  });
  const toWorld = (cx: number, cy: number): Vector => ({
    x: grid.bounds.x + cx * navStep + navStep / 2,
    y: grid.bounds.y + cy * navStep + navStep / 2,
  });
  const keyOf = (cx: number, cy: number) => cy * cols + cx;

  const startCell = toCell(start);
  const goalCell = toCell(snappedGoal);
  const startKey = keyOf(startCell.cx, startCell.cy);
  const goalKey = keyOf(goalCell.cx, goalCell.cy);

  const openCache = new Map<number, boolean>();
  const isCellOpen = (cx: number, cy: number): boolean => {
    if (cx < 0 || cy < 0 || cx >= cols || cy >= rows) return false;
    const k = keyOf(cx, cy);
    if (k === startKey) return true;
    const cached = openCache.get(k);
    if (cached !== undefined) return cached;
    const result = isPositionOpen(toWorld(cx, cy), grid);
    openCache.set(k, result);
    return result;
  };

  const heuristic = (cx: number, cy: number) => Math.hypot(goalCell.cx - cx, goalCell.cy - cy);

  // Binary min-heap of [fScore, cellKey]
  const heap: Array<{ key: number; f: number }> = [{ key: startKey, f: heuristic(startCell.cx, startCell.cy) }];
  const pushHeap = (item: { key: number; f: number }) => {
    heap.push(item);
    let idx = heap.length - 1;
    while (idx > 0) {
      const parent = (idx - 1) >> 1;
      const pItem = heap[parent];
      const cItem = heap[idx];
      if (!pItem || !cItem || pItem.f <= cItem.f) break;
      heap[parent] = cItem;
      heap[idx] = pItem;
      idx = parent;
    }
  };
  const popHeap = (): { key: number; f: number } | undefined => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length > 0 && last) {
      heap[0] = last;
      let idx = 0;
      const len = heap.length;
      while (true) {
        const left = idx * 2 + 1;
        const right = left + 1;
        let smallest = idx;
        if (left < len && (heap[left]?.f ?? Infinity) < (heap[smallest]?.f ?? Infinity)) smallest = left;
        if (right < len && (heap[right]?.f ?? Infinity) < (heap[smallest]?.f ?? Infinity)) smallest = right;
        if (smallest === idx) break;
        const tmp = heap[idx];
        const next = heap[smallest];
        if (tmp && next) {
          heap[idx] = next;
          heap[smallest] = tmp;
        }
        idx = smallest;
      }
    }
    return top;
  };

  const gScore = new Map<number, number>([[startKey, 0]]);
  const cameFrom = new Map<number, number>();
  const closed = new Set<number>();

  let bestKey = startKey;
  let bestH = heuristic(startCell.cx, startCell.cy);
  let reachedGoal = false;
  let expansions = 0;

  const dirs: ReadonlyArray<readonly [number, number, number]> = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, Math.SQRT2],
    [1, -1, Math.SQRT2],
    [-1, 1, Math.SQRT2],
    [-1, -1, Math.SQRT2],
  ];

  while (heap.length > 0 && expansions < maxExpansions) {
    const current = popHeap();
    if (!current) break;
    if (closed.has(current.key)) continue;
    closed.add(current.key);
    expansions += 1;

    if (current.key === goalKey) {
      reachedGoal = true;
      bestKey = goalKey;
      break;
    }

    const cx = current.key % cols;
    const cy = Math.floor(current.key / cols);
    const h = heuristic(cx, cy);
    if (h < bestH) {
      bestH = h;
      bestKey = current.key;
    }

    const currentG = gScore.get(current.key) ?? Infinity;
    for (const [dx, dy, cost] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!isCellOpen(nx, ny)) continue;
      // Prevent corner-cutting around solid walls on diagonal steps
      if (dx !== 0 && dy !== 0 && (!isCellOpen(cx + dx, cy) || !isCellOpen(cx, cy + dy))) continue;
      const nKey = keyOf(nx, ny);
      if (closed.has(nKey)) continue;
      const tentativeG = currentG + cost;
      if (tentativeG < (gScore.get(nKey) ?? Infinity)) {
        cameFrom.set(nKey, current.key);
        gScore.set(nKey, tentativeG);
        pushHeap({ key: nKey, f: tentativeG + heuristic(nx, ny) });
      }
    }
  }

  if (bestKey === startKey) return [snappedGoal];

  const rawPoints: Vector[] = [];
  let cursor: number | undefined = bestKey;
  while (cursor !== undefined && cursor !== startKey) {
    rawPoints.push(toWorld(cursor % cols, Math.floor(cursor / cols)));
    cursor = cameFrom.get(cursor);
  }
  rawPoints.reverse();
  if (reachedGoal && rawPoints.length > 0) {
    rawPoints[rawPoints.length - 1] = snappedGoal;
  }

  // Greedy line-of-sight string-pulling to remove grid zig-zags
  const smoothed: Vector[] = [];
  let anchor = start;
  let i = 0;
  while (i < rawPoints.length) {
    let farthest = i;
    for (let j = rawPoints.length - 1; j > i; j -= 1) {
      const candidate = rawPoints[j];
      if (candidate && isLineWalkable(anchor, candidate, grid)) {
        farthest = j;
        break;
      }
    }
    const chosen = rawPoints[farthest];
    if (chosen) {
      smoothed.push(chosen);
      anchor = chosen;
    }
    i = farthest + 1;
  }

  return smoothed;
}

export function stepTowardTarget(
  position: Vector,
  target: Vector,
  speed: number,
  seconds: number,
  grid: CollisionGrid,
): { position: Vector; direction: Vector; arrived: boolean } {
  const dx = target.x - position.x;
  const dy = target.y - position.y;
  const distance = Math.hypot(dx, dy);
  if (distance <= 3) {
    return { position, direction: { x: 0, y: 0 }, arrived: true };
  }
  const unit = { x: dx / distance, y: dy / distance };
  const maxStep = speed * seconds;
  const velocity = distance <= maxStep && seconds > 0
    ? { x: dx / seconds, y: dy / seconds }
    : { x: unit.x * speed, y: unit.y * speed };
  const next = moveWithCollision(position, velocity, seconds, grid);
  const remaining = Math.hypot(target.x - next.x, target.y - next.y);
  return { position: next, direction: unit, arrived: remaining <= 3 };
}
