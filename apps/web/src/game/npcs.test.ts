import { describe, expect, it } from 'vitest';
import { createCollisionGrid, isPositionOpen } from './movement';
import { findNearestNpc, npcTextureKey, spawnNpcsForMap, updateNpcs } from './npcs';

describe('campus security guards and randomized strolling teachers', () => {
  it('spawns permanent gate guards and randomized teachers on open walkable cells', () => {
    const grid = createCollisionGrid({ x: 0, y: 0, width: 3072, height: 2176 }, []);
    const campusNpcs = spawnNpcsForMap('campus-cvp', grid, () => 0.42);
    const guards = campusNpcs.filter(n => n.role === 'guard');
    const teachers = campusNpcs.filter(n => n.role !== 'guard');

    expect(guards).toHaveLength(3);
    expect(teachers).toHaveLength(3);
    for (const npc of campusNpcs) {
      expect(isPositionOpen({ x: npc.x, y: npc.y }, grid)).toBe(true);
      expect(npc.lines.length).toBeGreaterThanOrEqual(2);
    }

    const garageNpcs = spawnNpcsForMap('room-garage', grid, () => 0.2);
    expect(garageNpcs.some(n => n.id === 'guard-garage')).toBe(true);
    expect(npcTextureKey('guard', 'down')).toBe('npc-guard-down');
  });

  it('gently strolls roaming teachers and pauses facing the player when approached', () => {
    const grid = createCollisionGrid({ x: 0, y: 0, width: 3072, height: 2176 }, []);
    const npcs = spawnNpcsForMap('room-lobby', grid, () => 0.5);
    const teacher = npcs.find(n => n.role !== 'guard');
    expect(teacher).toBeDefined();
    if (!teacher) return;

    const startX = teacher.x;
    const startY = teacher.y;
    // Far player -> teacher picks a target and strolls over time
    for (let i = 0; i < 60; i += 1) {
      updateNpcs(npcs, { x: 2000, y: 2000 }, 80, grid, false, () => 0.25);
    }
    expect(Math.hypot(teacher.x - startX, teacher.y - startY)).toBeGreaterThan(2);

    // Near player to the left -> teacher pauses and turns left
    const beforePause = { x: teacher.x, y: teacher.y };
    updateNpcs(npcs, { x: teacher.x - 30, y: teacher.y }, 80, grid, false, () => 0.5);
    expect(teacher.x).toBe(beforePause.x);
    expect(teacher.direction).toBe('left');
    expect(findNearestNpc({ x: teacher.x - 30, y: teacher.y }, npcs, 52)?.id).toBe(teacher.id);
  });
});
