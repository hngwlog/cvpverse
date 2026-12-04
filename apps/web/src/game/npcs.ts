import type Phaser from 'phaser';
import { findNearestOpenPosition, isPositionOpen, type CollisionGrid, type Vector } from './movement';
import type { CardinalDir } from './vehicles';

export type NpcRole = 'guard' | 'teacher-male' | 'teacher-female';

export interface NpcDialogue {
  npcId: string;
  name: string;
  roleTitle: string;
  role: NpcRole;
  lines: readonly string[];
  rewardItemId?: string;
}

export interface NpcInstance {
  id: string;
  name: string;
  roleTitle: string;
  role: NpcRole;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  patrolRadius: number;
  direction: CardinalDir;
  lines: readonly string[];
  rewardItemId?: string;
  moveTimerMs: number;
  targetX: number;
  targetY: number;
}

interface TeacherTemplate {
  id: string;
  name: string;
  roleTitle: string;
  role: 'teacher-male' | 'teacher-female';
  lines: readonly string[];
  rewardItemId?: string;
}

const TEACHER_POOL: ReadonlyArray<TeacherTemplate> = [
  {
    id: 'teacher-toan',
    name: 'Thầy Minh (Toán)',
    roleTitle: 'Giáo viên Chuyên Toán',
    role: 'teacher-male',
    lines: [
      'Chào em! Phòng Đội tuyển Toán nằm ở tầng 1 dãy 3, hôm nay lớp đang ôn bài rất sôi nổi.',
      'Học căng quá thì ghé sân bóng hoặc nhà đa năng vận động một chút cho tỉnh táo nhé!',
    ],
    rewardItemId: 'item-notebook',
  },
  {
    id: 'teacher-van',
    name: 'Cô Hương (Văn)',
    roleTitle: 'Giáo viên Chuyên Văn',
    role: 'teacher-female',
    lines: [
      'Chào em, nắng chiều qua Thư viện Cầu nối nhìn xuống Hồ tròn đẹp lắm đấy.',
      'Em nhớ ghé tầng 2 đọc vài trang sách rồi lưu lại kỷ niệm CVP nhé!',
    ],
    rewardItemId: 'item-bookmark',
  },
  {
    id: 'teacher-tin',
    name: 'Thầy Tuấn (Tin học)',
    roleTitle: 'Giáo viên Chuyên Tin',
    role: 'teacher-male',
    lines: [
      'Phòng Tin học nối giữa dãy 3 và dãy 4 mở cả 3 tầng, tầng 3 còn có phòng Đội tuyển Tin và phòng chờ.',
      'Chúc em có một buổi dạo quanh trường thật thú vị!',
    ],
  },
  {
    id: 'teacher-hoa',
    name: 'Cô Lan (Hóa học)',
    roleTitle: 'Giáo viên Phòng Thí nghiệm',
    role: 'teacher-female',
    lines: [
      'Hai block dãy bên trái Đại sảnh là khu Phòng Thí nghiệm Lý – Hóa – Sinh – STEM dùng chung cho toàn trường.',
      'Khi vào phòng lab nhớ chú ý an toàn dụng cụ thí nghiệm nhé em!',
    ],
  },
  {
    id: 'teacher-td',
    name: 'Thầy Dũng (Thể dục)',
    roleTitle: 'Giáo viên Giáo dục Thể chất',
    role: 'teacher-male',
    lines: [
      'Nhà đa năng vừa kẻ lại vạch bóng rổ, bóng chuyền, cầu lông, dưới cốt thấp còn có bể bơi 5 làn.',
      'Ra sân thử làm một ván ném rổ hoặc sút cầu môn xem kỷ lục của em được bao nhiêu điểm nào!',
    ],
  },
  {
    id: 'teacher-anh',
    name: 'Cô Mai (Tiếng Anh)',
    roleTitle: 'Giáo viên Ngoại ngữ',
    role: 'teacher-female',
    lines: [
      'Welcome back to CVP! Em vừa đi từ cổng chính vào hay gửi xe dưới hầm B1 lên vậy?',
      'Dạo một vòng khu Ký túc xá C1–C4 và Nhà ăn mặt kính cũng vui lắm đấy!',
    ],
  },
];

interface GuardAnchor {
  id: string;
  name: string;
  roleTitle: string;
  x: number;
  y: number;
  direction: CardinalDir;
  lines: readonly string[];
  rewardItemId?: string;
}

const GUARD_ANCHORS: Readonly<Record<string, ReadonlyArray<GuardAnchor>>> = {
  'campus-cvp': [
    {
      id: 'guard-main-gate',
      name: 'Bác Hùng (Bảo vệ)',
      roleTitle: 'Bảo vệ Cổng chính',
      x: 1052,
      y: 2012,
      direction: 'down',
      lines: [
        'Chào em về trường! Đi thẳng vào là Đại sảnh, rẽ phải ngay dốc là xuống Hầm để xe B1 nhé.',
        'Bác tặng em chiếc thẻ gửi xe B1, cứ xuống hầm lấy ô tô hoặc xe điện chạy quanh trường chơi!',
      ],
      rewardItemId: 'item-parking-card',
    },
    {
      id: 'guard-se-gate',
      name: 'Chú Thành (Bảo vệ)',
      roleTitle: 'Bảo vệ Cổng Đông-Nam',
      x: 2560,
      y: 2012,
      direction: 'down',
      lines: [
        'Cổng này dẫn thẳng vào Nhà đa năng, Bể bơi trong nhà và Sân vận động đấy em.',
        'Nhớ chạy xe chậm khi qua cổng và đỗ gọn gàng nhé!',
      ],
    },
    {
      id: 'guard-nw-gate',
      name: 'Bác Sơn (Bảo vệ)',
      roleTitle: 'Bảo vệ Cổng Ký túc xá',
      x: 112,
      y: 444,
      direction: 'right',
      lines: [
        'Khu này là lối vào Ký túc xá C1–C4 và Nhà ăn mặt kính của học sinh nội trú.',
        'Đi thăm các phòng mẫu nhớ giữ yên tĩnh giúp các bạn nhé em!',
      ],
    },
  ],
  'room-garage': [
    {
      id: 'guard-garage',
      name: 'Bác Bình (Trông xe B1)',
      roleTitle: 'Trực Hầm xe & PCCC',
      x: 244,
      y: 196,
      direction: 'down',
      lines: [
        'Hầm B1 chia rõ Khu A cho ô tô giáo viên, Khu B cho xe điện có ổ sạc và Khu C cho xe 50cc.',
        'Hệ thống sprinkler đỏ và tủ PCCC luôn sẵn sàng. Em bấm E cạnh xe để lái lên sân trường nhé!',
      ],
      rewardItemId: 'item-parking-card',
    },
  ],
};

const TEACHER_SPAWN_CANDIDATES: Readonly<Record<string, ReadonlyArray<Vector>>> = {
  'campus-cvp': [
    { x: 1120, y: 1748 },
    { x: 896, y: 1720 },
    { x: 1556, y: 1736 },
    { x: 1136, y: 1384 },
    { x: 748, y: 804 },
    { x: 1860, y: 1580 },
  ],
  'room-lobby': [
    { x: 356, y: 312 },
    { x: 668, y: 312 },
  ],
  'room-corridor': [
    { x: 384, y: 608 },
    { x: 928, y: 608 },
    { x: 1504, y: 608 },
    { x: 2048, y: 608 },
  ],
  'room-library': [
    { x: 420, y: 324 },
    { x: 680, y: 324 },
  ],
  'room-community': [
    { x: 280, y: 312 },
    { x: 560, y: 312 },
  ],
  'room-sports-hall': [
    { x: 240, y: 240 },
    { x: 520, y: 360 },
  ],
};

function pickRandomSubset<T>(items: ReadonlyArray<T>, count: number, rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    const swap = copy[j];
    if (tmp !== undefined && swap !== undefined) {
      copy[i] = swap;
      copy[j] = tmp;
    }
  }
  return copy.slice(0, Math.min(count, copy.length));
}

/** Spawns permanent gate guards and randomized strolling teachers on collision-safe map points. */
export function spawnNpcsForMap(
  mapId: string,
  grid: CollisionGrid,
  rng: () => number = Math.random,
): NpcInstance[] {
  const result: NpcInstance[] = [];

  for (const guard of GUARD_ANCHORS[mapId] ?? []) {
    const pos = isPositionOpen({ x: guard.x, y: guard.y }, grid)
      ? { x: guard.x, y: guard.y }
      : findNearestOpenPosition({ x: guard.x, y: guard.y }, grid, 64, 8);
    if (!pos) continue;
    result.push({
      id: guard.id,
      name: guard.name,
      roleTitle: guard.roleTitle,
      role: 'guard',
      x: pos.x,
      y: pos.y,
      homeX: pos.x,
      homeY: pos.y,
      patrolRadius: 0,
      direction: guard.direction,
      lines: guard.lines,
      rewardItemId: guard.rewardItemId,
      moveTimerMs: 0,
      targetX: pos.x,
      targetY: pos.y,
    });
  }

  const candidates = TEACHER_SPAWN_CANDIDATES[mapId] ?? [];
  if (candidates.length > 0) {
    const teacherCount = mapId === 'campus-cvp' ? 3 : mapId === 'room-corridor' ? 2 : 1;
    const spots = pickRandomSubset(candidates, teacherCount, rng);
    const chosenTeachers = pickRandomSubset(TEACHER_POOL, spots.length, rng);
    spots.forEach((spot, idx) => {
      const tpl = chosenTeachers[idx];
      if (!tpl) return;
      const pos = isPositionOpen(spot, grid)
        ? spot
        : findNearestOpenPosition(spot, grid, 64, 8);
      if (!pos) return;
      result.push({
        id: `${tpl.id}-${mapId}`,
        name: tpl.name,
        roleTitle: tpl.roleTitle,
        role: tpl.role,
        x: pos.x,
        y: pos.y,
        homeX: pos.x,
        homeY: pos.y,
        patrolRadius: mapId === 'campus-cvp' ? 68 : 44,
        direction: 'down',
        lines: tpl.lines,
        rewardItemId: tpl.rewardItemId,
        moveTimerMs: 1200 + Math.floor(rng() * 1800),
        targetX: pos.x,
        targetY: pos.y,
      });
    });
  }

  return result;
}

/** Gentle autonomous strolling for roaming teachers; pauses automatically when player is nearby. */
export function updateNpcs(
  npcs: NpcInstance[],
  playerPos: Vector,
  deltaMs: number,
  grid: CollisionGrid,
  reducedMotion: boolean,
  rng: () => number = Math.random,
): void {
  if (reducedMotion) return;
  const dt = Math.min(deltaMs, 100) / 1000;
  for (const npc of npcs) {
    if (npc.patrolRadius <= 0) continue;
    const distToPlayer = Math.hypot(playerPos.x - npc.x, playerPos.y - npc.y);
    if (distToPlayer < 56) {
      // Face the player politely while paused!
      const dx = playerPos.x - npc.x;
      const dy = playerPos.y - npc.y;
      if (Math.abs(dx) > Math.abs(dy)) npc.direction = dx < 0 ? 'left' : 'right';
      else npc.direction = dy < 0 ? 'up' : 'down';
      continue;
    }

    const dx = npc.targetX - npc.x;
    const dy = npc.targetY - npc.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 3) {
      const speed = 34;
      const step = Math.min(dist, speed * dt);
      const nx = npc.x + (dx / dist) * step;
      const ny = npc.y + (dy / dist) * step;
      if (isPositionOpen({ x: nx, y: ny }, grid)) {
        npc.x = nx;
        npc.y = ny;
        if (Math.abs(dx) > Math.abs(dy)) npc.direction = dx < 0 ? 'left' : 'right';
        else npc.direction = dy < 0 ? 'up' : 'down';
      } else {
        npc.targetX = npc.x;
        npc.targetY = npc.y;
        npc.moveTimerMs = 1500;
      }
    } else {
      npc.moveTimerMs -= deltaMs;
      if (npc.moveTimerMs <= 0) {
        const angle = rng() * Math.PI * 2;
        const radius = 16 + rng() * (npc.patrolRadius - 16);
        const cand = {
          x: npc.homeX + Math.cos(angle) * radius,
          y: npc.homeY + Math.sin(angle) * radius,
        };
        if (isPositionOpen(cand, grid)) {
          npc.targetX = cand.x;
          npc.targetY = cand.y;
        }
        npc.moveTimerMs = 2400 + Math.floor(rng() * 2600);
      }
    }
  }
}

export function findNearestNpc(
  position: Vector,
  npcs: ReadonlyArray<NpcInstance>,
  radius = 48,
): NpcInstance | null {
  let best: NpcInstance | null = null;
  let bestDistSq = radius * radius;
  for (const npc of npcs) {
    const dSq = (position.x - npc.x) ** 2 + (position.y - npc.y) ** 2;
    if (dSq <= bestDistSq) {
      bestDistSq = dSq;
      best = npc;
    }
  }
  return best;
}

export function npcTextureKey(role: NpcRole, dir: CardinalDir): string {
  return `npc-${role}-${dir}`;
}

/** Generates crisp procedural 4-directional chibi textures for Security Guards and Teachers. */
export function createNpcTextures(scene: Phaser.Scene): void {
  const make = scene.make as { graphics?: (cfg: { x: number; y: number }, add: boolean) => Phaser.GameObjects.Graphics } | undefined;
  const textures = scene.textures as { exists?: (key: string) => boolean } | undefined;
  if (!make || typeof make.graphics !== 'function') return;

  const outline = 0x1c2833;
  const skin = 0xf4cfba;
  const dirs: ReadonlyArray<CardinalDir> = ['down', 'up', 'left', 'right'];

  const palettes: Record<NpcRole, { shirt: number; pants: number; hair: number; cap?: number; accent: number; longDress?: boolean }> = {
    guard: { shirt: 0x8ec5e8, pants: 0x1e324a, hair: 0x3a424c, cap: 0x1b3454, accent: 0xf4c542 },
    'teacher-male': { shirt: 0xe6eff8, pants: 0x263544, hair: 0x2a2e38, accent: 0x2b5c8f },
    'teacher-female': { shirt: 0x38988a, pants: 0xf4f7fa, hair: 0x382820, accent: 0xe8b95a, longDress: true },
  };

  for (const role of ['guard', 'teacher-male', 'teacher-female'] as const) {
    const pal = palettes[role];
    for (const dir of dirs) {
      const key = npcTextureKey(role, dir);
      if (textures?.exists?.(key)) continue;

      const g = make.graphics({ x: 0, y: 0 }, false);

      // Shadow
      g.fillStyle(0x14202a, 0.24);
      g.fillRect(9, 32, 14, 4);

      // Legs / shoes
      g.fillStyle(outline, 1);
      g.fillRect(10, 30, 5, 5);
      g.fillRect(17, 30, 5, 5);
      g.fillStyle(0x28323c, 1);
      g.fillRect(11, 31, 3, 3);
      g.fillRect(18, 31, 3, 3);

      // Torso / uniform / áo dài
      g.fillStyle(outline, 1);
      g.fillRect(9, 19, 14, pal.longDress ? 13 : 12);
      g.fillStyle(pal.shirt, 1);
      g.fillRect(10, 20, 12, pal.longDress ? 10 : 7);
      if (!pal.longDress) {
        g.fillStyle(pal.pants, 1);
        g.fillRect(10, 27, 12, 3);
      }
      // Badge / tie / collar detail
      g.fillStyle(pal.accent, 1);
      if (role === 'guard') {
        g.fillRect(12, 22, 3, 2); // gold security badge
        g.fillRect(18, 22, 2, 2);
      } else if (role === 'teacher-male') {
        g.fillRect(15, 21, 2, 6); // neat necktie
      } else {
        g.fillRect(13, 20, 6, 2); // collar trim
      }

      // Arms
      g.fillStyle(outline, 1);
      g.fillRect(7, 20, 3, 7);
      g.fillRect(22, 20, 3, 7);
      g.fillStyle(pal.shirt, 1);
      g.fillRect(8, 21, 2, 4);
      g.fillRect(22, 21, 2, 4);
      g.fillStyle(skin, 1);
      g.fillRect(8, 25, 2, 2);
      g.fillRect(22, 25, 2, 2);

      // Head
      g.fillStyle(outline, 1);
      g.fillRect(7, 5, 18, 15);
      g.fillStyle(skin, 1);
      g.fillRect(8, 6, 16, 13);

      // Hair or Security Cap
      if (pal.cap !== undefined) {
        g.fillStyle(pal.cap, 1);
        g.fillRect(7, 3, 18, 6);
        g.fillStyle(0x102034, 1);
        g.fillRect(8, 8, 16, 2); // cap visor
        g.fillStyle(pal.accent, 1);
        g.fillRect(15, 5, 2, 2); // cap emblem
      } else {
        g.fillStyle(pal.hair, 1);
        g.fillRect(7, 4, 18, 6);
        if (role === 'teacher-female') {
          g.fillRect(6, 8, 3, 11);
          g.fillRect(23, 8, 3, 11);
        }
      }

      if (dir === 'up') {
        g.fillStyle(pal.cap ?? pal.hair, 1);
        g.fillRect(8, 6, 16, 12);
      } else {
        // Eyes (and glasses for male teacher!)
        const eyeOffset = dir === 'left' ? -2 : dir === 'right' ? 2 : 0;
        g.fillStyle(outline, 1);
        g.fillRect(11 + eyeOffset, 12, 2, 2);
        g.fillRect(19 + eyeOffset, 12, 2, 2);
        if (role === 'teacher-male') {
          g.fillStyle(0x3a5268, 0.85);
          g.fillRect(10 + eyeOffset, 11, 4, 1);
          g.fillRect(18 + eyeOffset, 11, 4, 1);
          g.fillRect(14 + eyeOffset, 12, 4, 1);
        }
      }

      g.generateTexture(key, 32, 38);
      g.destroy();
    }
  }
}
