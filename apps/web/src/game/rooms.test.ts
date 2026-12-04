import { describe, expect, it } from 'vitest';
import { destinations, mapSources } from './maps';
import {
  CLASSROOM_ERAS,
  CVP_CLASSES,
  ROOM_REGISTRY,
  extractPortals,
  extractSeats,
  findNearestInteraction,
  floorLabel,
  floorToGrade,
  formatDormRoomCode,
  getClassroomInfo,
  getRoomDefinition,
  isStairPortal,
  resolveActiveRoomHeader,
  resolveCorridorDoor,
  resolveDormDoor,
  resolvePortalTransition,
} from './rooms';

describe('M06 real CVP room registry, floor-aware doors, dorms C1-C4, sports hall, pool, and seating', () => {
  it('registers exterior and all twelve interior spaces with clear non-endorsement labels and no elevator', () => {
    expect(Object.keys(ROOM_REGISTRY)).toEqual([
      'campus-cvp',
      'room-lobby',
      'room-corridor',
      'room-classroom',
      'room-computer-lab',
      'room-science-lab',
      'room-lounge',
      'room-library',
      'room-community',
      'room-dorm-corridor',
      'room-dorm-room',
      'room-sports-hall',
      'room-pool',
      'room-garage',
    ]);
    expect(getRoomDefinition('room-lobby').genericLabel).toContain('Không có thang máy');
    expect(getRoomDefinition('room-science-lab').genericLabel).toContain('không của lớp nào');
    expect(getRoomDefinition('room-classroom').genericLabel).toContain('Không hiển thị danh sách học sinh');
    expect(getRoomDefinition('room-dorm-room').genericLabel).toContain('Không hiển thị thông tin cá nhân');
    expect(getRoomDefinition('room-sports-hall').genericLabel).toContain('khán đài');
    expect(getRoomDefinition('room-pool').genericLabel).toContain('Bể bơi');
    expect(getRoomDefinition('room-garage').genericLabel).toContain('PCCC');
    expect(getRoomDefinition('unknown-room').kind).toBe('exterior');
  });

  it('maps exact CVP 4 East wings (A1-A15), empty room, floor-aware Dãy 3 South, Bridge 3-4 IT, and West Labs', () => {
    expect(CVP_CLASSES).toHaveLength(15);
    expect(floorToGrade(1)).toBe(12);
    expect(floorToGrade(2)).toBe(11);
    expect(floorToGrade(3)).toBe(10);
    expect(floorLabel(1)).toBe('Tầng 1 · Khối 12');

    // Dãy 1: North A1-A3, South A4 + Phòng trống
    expect(getClassroomInfo(1, 1)).toEqual(expect.objectContaining({ code: '12A1', wing: 1, branch: 'north' }));
    expect(getClassroomInfo(1, 4)).toEqual(expect.objectContaining({ code: '12A4', wing: 1, branch: 'south' }));
    expect(resolveCorridorDoor('door-empty', 1)).toEqual(
      expect.objectContaining({ targetMap: 'room-classroom', plaqueText: 'Phòng trống', returnSpawn: 'return-door-empty' }),
    );

    // Dãy 2: South A5-A6, North A7-A9
    expect(getClassroomInfo(2, 5)).toEqual(expect.objectContaining({ code: '11A5', wing: 2, branch: 'south' }));
    expect(getClassroomInfo(2, 7)).toEqual(expect.objectContaining({ code: '11A7', wing: 2, branch: 'north' }));

    // Dãy 3 South changes dynamically across floors 1, 2, 3!
    expect(resolveCorridorDoor('door-w3-s1', 1)).toEqual(expect.objectContaining({ targetMap: 'room-classroom', plaqueText: 'ĐT Vật lý' }));
    expect(resolveCorridorDoor('door-w3-s2', 1)).toEqual(expect.objectContaining({ targetMap: 'room-classroom', plaqueText: 'ĐT Toán' }));
    expect(resolveCorridorDoor('door-w3-s1', 2)).toEqual(expect.objectContaining({ targetMap: 'room-computer-lab', plaqueText: 'Tin học 1' }));
    expect(resolveCorridorDoor('door-w3-s2', 2)).toEqual(expect.objectContaining({ targetMap: 'room-computer-lab', plaqueText: 'Tin học 2' }));
    expect(resolveCorridorDoor('door-w3-s1', 3)).toEqual(expect.objectContaining({ targetMap: 'room-computer-lab', plaqueText: 'ĐT Tin học' }));
    expect(resolveCorridorDoor('door-w3-s2', 3)).toEqual(expect.objectContaining({ targetMap: 'room-lounge', plaqueText: 'Phòng chờ' }));

    // Bridge between Dãy 3 & Dãy 4 is Computer Lab on ALL 3 floors!
    for (const f of [1, 2, 3] as const) {
      expect(resolveCorridorDoor('door-bridge-it', f)).toEqual(
        expect.objectContaining({ targetMap: 'room-computer-lab', returnSpawn: 'return-door-bridge-it' }),
      );
    }

    // West Labs enter room-science-lab with no class assignment
    const labDoor = resolveCorridorDoor('door-lab-ly1', 1);
    expect(labDoor).toEqual(expect.objectContaining({ targetMap: 'room-science-lab', plaqueText: 'PTN Vật lý 1' }));
    expect(labDoor?.classSlot).toBeUndefined();

    expect(isStairPortal('lobby-stairs-west')).toBe(true);
    expect(isStairPortal('corridor-stairs-center')).toBe(true);
    expect(isStairPortal('corridor-spiral-12')).toBe(true);
    expect(isStairPortal('corridor-spiral-34')).toBe(true);
    expect(isStairPortal('dorm-stairs-c1')).toBe(true);
    expect(isStairPortal('lobby-elevator')).toBe(false);

    // Dorm C1 -> C4, 4 floors, 6 rooms/floor (e.g., C1.1.3, C4.4.6)
    expect(formatDormRoomCode(1, 1, 3)).toBe('C1.1.3');
    expect(formatDormRoomCode(4, 4, 6)).toBe('C4.4.6');
    expect(resolveDormDoor('door-c1-r3', 1)).toEqual(
      expect.objectContaining({ code: 'C1.1.3', zoneLabel: 'KTX Nữ', returnSpawn: 'return-door-c1-r3' }),
    );
    expect(resolveDormDoor('door-c4-r6', 4)).toEqual(
      expect.objectContaining({ code: 'C4.4.6', zoneLabel: 'KTX Nam', returnSpawn: 'return-door-c4-r6' }),
    );
    expect(resolveDormDoor('door-c5-r1', 1)).toBeNull();

    expect(CLASSROOM_ERAS.length).toBeGreaterThanOrEqual(3);
    const header = resolveActiveRoomHeader(getRoomDefinition('room-classroom'), { floor: 3, slot: 15, doorId: 'door-a15' }, 'era-k26-k28');
    expect(header.title).toContain('10A15 · Chuyên Nhật');
    expect(header.returnSpawn).toBe('return-door-a15');
  });

  it('validates return spawns for every corridor door and produces safe fallbacks on missing targets', () => {
    const mapIds = Object.keys(mapSources);
    const doorIds = [
      ...Array.from({ length: 15 }, (_, i) => `door-a${i + 1}`),
      'door-empty',
      'door-w3-s1',
      'door-w3-s2',
      'door-bridge-it',
      'door-lab-ly1',
      'door-lab-hoa1',
      'door-lab-sinh1',
    ];
    for (const doorId of doorIds) {
      const ret = resolvePortalTransition(
        { destinationMap: 'room-corridor', destinationSpawn: `return-${doorId}` },
        mapIds,
        destinations,
      );
      expect(ret.ok).toBe(true);
    }

    // All 24 dorm room return spawns exist in room-dorm-corridor (C1..C4 x r1..r6)
    for (let b = 1; b <= 4; b++) {
      for (let r = 1; r <= 6; r++) {
        const ret = resolvePortalTransition(
          { destinationMap: 'room-dorm-corridor', destinationSpawn: `return-door-c${b}-r${r}` },
          mapIds,
          destinations,
        );
        expect(ret.ok).toBe(true);
      }
    }
    expect(resolvePortalTransition({ destinationMap: 'room-sports-hall', destinationSpawn: 'from-pool' }, mapIds, destinations).ok).toBe(true);
    expect(resolvePortalTransition({ destinationMap: 'room-pool', destinationSpawn: 'from-sports' }, mapIds, destinations).ok).toBe(true);

    expect(resolvePortalTransition(null, mapIds, destinations)).toEqual(
      expect.objectContaining({ ok: false, reason: 'missing-portal' }),
    );
    expect(
      resolvePortalTransition({ destinationMap: 'room-secret', destinationSpawn: 'default' }, mapIds, destinations),
    ).toEqual(expect.objectContaining({ ok: false, reason: 'missing-room' }));
    expect(
      resolvePortalTransition({ destinationMap: 'room-library', destinationSpawn: 'invalid-spawn' }, mapIds, destinations),
    ).toEqual(expect.objectContaining({ ok: false, reason: 'missing-spawn' }));
  });

  it('extracts portals and seats and finds nearest interaction with floor-aware labels', () => {
    const portals = extractPortals([
      {
        id: 1,
        name: 'door-w3-s2',
        x: 100,
        y: 100,
        width: 48,
        height: 48,
        properties: [
          { name: 'destinationMap', value: 'room-classroom' },
          { name: 'destinationSpawn', value: 'from-corridor' },
        ],
      },
    ]);
    const seats = extractSeats([
      { id: 2, name: 'seat-pc-1', x: 250, y: 250, width: 0, height: 0, point: true },
    ]);
    expect(portals).toHaveLength(1);
    expect(seats).toHaveLength(1);

    expect(findNearestInteraction({ x: 120, y: 155 }, portals, seats, 1)).toEqual(
      expect.objectContaining({ kind: 'portal', actionLabel: 'Vào Phòng Đội tuyển Toán' }),
    );
    expect(findNearestInteraction({ x: 120, y: 155 }, portals, seats, 3)).toEqual(
      expect.objectContaining({ kind: 'portal', actionLabel: 'Vào Phòng chờ (Tầng 3)' }),
    );
    expect(findNearestInteraction({ x: 252, y: 262 }, portals, seats)).toEqual(
      expect.objectContaining({ kind: 'seat', id: 'seat-pc-1', actionLabel: 'Ngồi xuống' }),
    );
    expect(findNearestInteraction({ x: 500, y: 500 }, portals, seats)).toBeNull();
  });
});
