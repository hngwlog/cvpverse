import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MultiplayerSnapshot } from '@cvpverse/shared';
import { DEFAULT_APPEARANCE } from '../playerProfile';
import { cameraZoom, mountGame } from './mountGame';

type SceneInstance = { create(): void; update(time: number, delta: number): void };
const mock = vi.hoisted(() => ({
  scenes: [] as Array<new () => SceneInstance>,
  destroy: vi.fn(),
  disconnect: vi.fn(),
  follow: vi.fn(),
  position: vi.fn(),
  texture: vi.fn(),
  objectDepth: vi.fn(),
  drawRect: vi.fn<(depth: number, color: number, x: number, y: number) => void>(),
  clearGraphics: vi.fn<(depth: number) => void>(),
  playerDepth: vi.fn(),
  bounds: vi.fn(),
  text: vi.fn(),
  textPos: vi.fn(),
  sceneStart: vi.fn(),
  bgColor: vi.fn(),
  onlineSnapshot: null as MultiplayerSnapshot | null,
  sendInput: vi.fn(),
  interact: vi.fn(),
  stop: vi.fn(),
  close: vi.fn(),
  imageDestroy: vi.fn(),
  textureRemove: vi.fn(),
  inputHandlers: new Map<string, Set<(...args: unknown[]) => void>>(),
  failWorld: true,
}));
vi.mock('./multiplayer', () => ({
  connectMultiplayer: () => ({
    get snapshot() { return mock.onlineSnapshot; },
    sendInput: mock.sendInput,
    interact: mock.interact,
    stop: mock.stop,
    close: mock.close,
  }),
}));
vi.mock('phaser', () => {
  class Scene {
    scene = { start: mock.sceneStart };
    events = { once: vi.fn() };
    textures = { remove: mock.textureRemove };
    make = {
      graphics: () => {
        const graphics = {
          fillStyle: () => graphics,
          fillRect: () => graphics,
          generateTexture: vi.fn(),
          destroy: vi.fn(),
        };
        return graphics;
      },
    };
    time = { now: 0 };
    input = {
      on: (event: string, fn: (...args: unknown[]) => void) => {
        const set = mock.inputHandlers.get(event) ?? new Set();
        set.add(fn);
        mock.inputHandlers.set(event, set);
      },
      off: (event: string, fn: (...args: unknown[]) => void) => {
        mock.inputHandlers.get(event)?.delete(fn);
      },
    };
    add = {
      graphics: () => {
        if (mock.failWorld) throw new Error('cannot create world');
        let depth = 0;
        let color = 0;
        const graphics = {
          fillStyle: (nextColor: number) => { color = nextColor; return graphics; },
          fillRect: (x: number, y: number) => { mock.drawRect(depth, color, x, y); return graphics; },
          fillEllipse: () => graphics,
          lineStyle: () => graphics,
          strokeEllipse: () => graphics,
          clear: () => { mock.clearGraphics(depth); return graphics; },
          setDepth: (nextDepth: number) => { depth = nextDepth; mock.objectDepth(depth); return graphics; },
        };
        return graphics;
      },
      image: (x: number, y: number, key: string) => {
        if (mock.failWorld) throw new Error('cannot create world');
        const image = {
          x, y,
          setOrigin: () => image,
          setDisplaySize: () => image,
          setPosition: (nextX: number, nextY: number) => {
            image.x = nextX;
            image.y = nextY;
            mock.position(nextX, nextY);
            return image;
          },
          setDepth: (depth: number) => { mock.playerDepth(depth); return image; },
          setTexture: (nextKey: string) => { mock.texture(nextKey); return image; },
          setVisible: () => image,
          destroy: () => mock.imageDestroy(key),
        };
        return image;
      },
      text: (...args: unknown[]) => {
        if (mock.failWorld) throw new Error('cannot create world');
        mock.text(...args);
        const label = {
          setOrigin: () => label,
          setDepth: () => label,
          setPosition: (...pos: number[]) => { mock.textPos(...pos); return label; },
          setText: () => label,
          setVisible: () => label,
          destroy: () => label,
        };
        return label;
      },
    };
    cameras = {
      main: {
        worldView: { x: 962, y: 1800, width: 260, height: 376 },
        setZoom: vi.fn(),
        setBackgroundColor: mock.bgColor,
        getWorldPoint: (x: number, y: number) => ({ x, y }),
        setBounds: (...args: number[]) => { mock.bounds(...args); return { startFollow: mock.follow }; },
      },
    };
  }
  class Game {
    scale = { resize: vi.fn() };
    destroy = mock.destroy;
    constructor(config: { scene: Array<new () => SceneInstance> }) { mock.scenes = config.scene; }
  }
  return { default: { Scene, Game, AUTO: 0, Scale: { RESIZE: 0 } } };
});

afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); mock.inputHandlers.clear(); mock.failWorld = true; mock.onlineSnapshot = null; });

function prepareObserver() {
  vi.stubGlobal('ResizeObserver', class {
    observe() { /* no layout in jsdom */ }
    disconnect() { mock.disconnect(); }
  });
}
function campus() {
  const Campus = mock.scenes[2];
  if (!Campus) throw new Error('Campus scene missing');
  return new Campus();
}

describe('game scene lifecycle', () => {
  it('carries the theme into interiors and clears their decor when returning to default', () => {
    prepareObserver();
    mock.failWorld = false;
    const onError = vi.fn();
    const handle = mountGame(document.createElement('div'), {
      mapId: 'campus-cvp', season: 'christmas', reducedMotion: true, onReady: vi.fn(), onError,
    });
    campus().create();
    expect(handle.enterRoom('room-lobby', 'from-campus')).toBe(true);
    mock.drawRect.mockClear();
    campus().create();
    expect(mock.drawRect).toHaveBeenCalledWith(-0.28, 0x2b5a48, 466, 305);
    expect(mock.drawRect.mock.calls.some(([depth, color]) => depth === 373.4 && color === 0x2b7859)).toBe(true);

    mock.drawRect.mockClear();
    handle.setSeason?.('new-year');
    expect(mock.drawRect).toHaveBeenCalledWith(-0.28, 0x9a3a35, 466, 305);
    expect(mock.drawRect.mock.calls.some(([depth, color]) => depth === 373.4 && color === 0xe6553d)).toBe(true);

    mock.clearGraphics.mockClear();
    mock.drawRect.mockClear();
    handle.setSeason?.('default');
    expect(mock.clearGraphics).toHaveBeenCalledWith(-0.28);
    expect(mock.clearGraphics).toHaveBeenCalledWith(373.4);
    expect(mock.drawRect).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
    handle.destroy();
  });

  it.each([false, true])('draws seasonal particles inside the entrance viewport only with motion enabled (%s)', reducedMotion => {
    prepareObserver();
    mock.failWorld = false;
    const handle = mountGame(document.createElement('div'), {
      mapId: 'campus-cvp', reducedMotion, onReady: vi.fn(), onError: vi.fn(),
    });
    const scene = campus();
    scene.create();
    handle.setActive(true);
    const worldHeight = mock.bounds.mock.calls.at(-1)?.[3];
    expect(typeof worldHeight).toBe('number');
    for (const [season, particleColor] of [['default', 0xf2ba54], ['christmas', 0xffffff], ['new-year', 0xff9eb5]] as const) {
      mock.drawRect.mockClear();
      handle.setSeason?.(season);
      const decorColor = season === 'christmas' ? 0x2b7859 : 0xe6553d;
      const decorations = mock.drawRect.mock.calls.filter(([depth, color]) => depth === 2058 && color === decorColor);
      expect(decorations.length > 0).toBe(season !== 'default');
      expect(decorations.every(([, , x]) => Math.abs(x - 1092) > 75)).toBe(true);
      if (season !== 'default') {
        const props = mock.drawRect.mock.calls.filter(([, color]) => color === decorColor);
        expect(props.some(([depth, , x]) => depth > 1700 && depth < 1820 && x > 1400)).toBe(true);
        expect(props.some(([depth, , x]) => depth > 1000 && depth < 1200 && x > 1500)).toBe(true);
        expect(props.some(([depth, , x]) => depth > 750 && depth < 900 && x < 850)).toBe(true);
      }
      mock.drawRect.mockClear();
      scene.update(1000, 16);
      const particles = mock.drawRect.mock.calls.filter(([depth]) => depth === Number(worldHeight) + 3);
      const visible = particles.some(([, color, x, y]) =>
        color === particleColor && x >= 962 && x <= 1222 && y >= 1800 && y <= 2176);
      expect(visible).toBe(!reducedMotion);
      expect(particles.some(([, , x]) => Math.abs(x - 1092) < 40)).toBe(false);
    }
    handle.destroy();
  });

  it('keeps the player legible across viewport sizes with a bounded camera zoom', () => {
    expect(cameraZoom(1440, 900)).toBe(2);
    expect(cameraZoom(390, 844)).toBe(1.5);
    expect(cameraZoom(844, 390)).toBe(1.5);
    expect(cameraZoom(700, 600)).toBe(1.75);
  });
  it('reports an initialization error once, disables updates and cleans up on destruction', () => {
    prepareObserver();
    const onError = vi.fn();
    const onReady = vi.fn();
    const handle = mountGame(document.createElement('div'), { onReady, onError });
    const scene = campus();
    scene.create();
    expect(onError).toHaveBeenCalledOnce();
    expect(onError.mock.calls[0]?.[0]).toEqual(new Error('cannot create world'));
    expect(onReady).not.toHaveBeenCalled();
    handle.setActive(true);
    expect(() => scene.update(10, 16)).not.toThrow();
    const key = new KeyboardEvent('keydown', { key: 'w', cancelable: true });
    window.dispatchEvent(key);
    expect(key.defaultPrevented).toBe(false);
    handle.destroy();
    handle.destroy();
    expect(mock.destroy).toHaveBeenCalledOnce();
    expect(mock.disconnect).toHaveBeenCalledOnce();
  });
  it.each([{ reducedMotion: true, lerp: 1 }, { reducedMotion: false, lerp: 0.12 }])('uses camera follow appropriate to reduced motion $reducedMotion', ({ reducedMotion, lerp }) => {
    prepareObserver();
    mock.failWorld = false;
    const onReady = vi.fn();
    const handle = mountGame(document.createElement('div'), { onReady, onError: vi.fn(), reducedMotion });
    campus().create();
    expect(onReady).toHaveBeenCalledOnce();
    expect(mock.follow).toHaveBeenCalledWith(expect.anything(), true, lerp, lerp);
    handle.destroy();
  });
  it('sets camera world bounds and sorts scenery and player by foot depth', async () => {
    prepareObserver();
    mock.failWorld = false;
    const handle = mountGame(document.createElement('div'), { onReady: vi.fn(), onError: vi.fn() });
    const scene = campus();
    scene.create();
    expect(mock.bounds).toHaveBeenCalledWith(0, 0, 1280, 960);
    expect(mock.follow).toHaveBeenCalled();
    expect(mock.playerDepth.mock.calls.map(([depth]) => depth)).toContain(295);
    expect(mock.playerDepth.mock.calls.map(([depth]) => depth)).toContain(410);
    scene.update(16, 16);
    expect(mock.playerDepth).toHaveBeenLastCalledWith(590);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 's' }));
    scene.update(32, 16);
    expect(mock.playerDepth).toHaveBeenLastCalledWith(mock.position.mock.lastCall?.[1]);
    expect(mock.playerDepth.mock.lastCall?.[0]).toBeGreaterThan(590);
    handle.destroy();
  });
  it('uses walking frames and settles to the matching idle texture in all four directions', () => {
    prepareObserver();
    mock.failWorld = false;
    const handle = mountGame(document.createElement('div'), { onReady: vi.fn(), onError: vi.fn() });
    const scene = campus();
    scene.create();
    let time = 0;
    for (const [direction, x, y] of [['down', 0, 1], ['up', 0, -1], ['left', -1, 0], ['right', 1, 0]] as const) {
      handle.setInput({ x, y });
      for (const frame of [1, 2, 3]) {
        time += 115;
        scene.update(time, 115);
        expect(mock.texture).toHaveBeenLastCalledWith(`player-${direction}-${frame}`);
      }
      handle.setInput({ x: 0, y: 0 });
      time += 16;
      scene.update(time, 16);
      expect(mock.texture).toHaveBeenLastCalledWith(`player-${direction}-0`);
    }
    handle.destroy();
  });
  it('initializes a second map with its own bounds and spawn', () => {
    prepareObserver();
    mock.failWorld = false;
    const onReady = vi.fn();
    const handle = mountGame(document.createElement('div'), { onReady, onError: vi.fn(), mapId: 'fixture' });
    const scene = campus();
    scene.create();
    scene.update(16, 16);
    expect(onReady).toHaveBeenCalledOnce();
    expect(mock.bounds).toHaveBeenCalledWith(0, 0, 512, 384);
    expect(mock.position).toHaveBeenLastCalledWith(100, 250);
    handle.destroy();
  });
  it('spawns at the gate, the lobby entrance and the courtyard return point', () => {
    prepareObserver();
    mock.failWorld = false;
    const onError = vi.fn();
    const handle = mountGame(document.createElement('div'), { mapId: 'campus-cvp', onReady: vi.fn(), onError });
    let scene = campus();
    scene.create();
    const walk = (y: number, frames: number) => {
      handle.setInput({ x: 0, y });
      for (let frame = 1; frame <= frames; frame += 1) scene.update(frame * 16, 16);
      handle.setInput({ x: 0, y: 0 });
    };

    walk(0, 1);
    expect(mock.position).toHaveBeenLastCalledWith(1092, 2048);
    for (const framesToEntrance of [172, 5, 5]) {
      walk(-1, framesToEntrance);
      handle.triggerInteract();
      scene = campus();
      scene.create();
      walk(0, 1);
      expect(mock.position).toHaveBeenLastCalledWith(512, 428);
      walk(-1, 16);
      expect(mock.position).toHaveBeenLastCalledWith(512, 396);
      walk(1, 16);
      handle.triggerInteract();
      scene = campus();
      scene.create();
      walk(0, 1);
      expect(mock.position).toHaveBeenLastCalledWith(1120, 1712);
    }
    expect(onError).not.toHaveBeenCalled();
    handle.destroy();
  });
  it('renders only server-assigned online players, follows snapshots, and removes peers on transfer or loss', () => {
    prepareObserver();
    mock.failWorld = false;
    const self = {
      id: '1111111111111111', alias: 'Khách AAAAAAAA', x: 1092, y: 1700,
      appearance: DEFAULT_APPEARANCE, direction: 'up', moving: false,
    } as const;
    const peer = {
      ...self, id: '2222222222222222', alias: 'Khách BBBBBBBB', x: 1112,
    };
    const snapshot: MultiplayerSnapshot = {
      version: 1, mapId: 'campus-cvp', selfId: self.id, players: [self, peer],
    };
    mock.onlineSnapshot = snapshot;
    const onError = vi.fn();
    const onRoomChange = vi.fn();
    const handle = mountGame(document.createElement('div'), {
      multiplayer: true,
      guestName: 'Tên riêng cục bộ',
      onReady: vi.fn(),
      onError,
      onRoomChange,
      reducedMotion: true,
    });
    const exterior = campus();
    exterior.create();
    // A background tab may receive its first snapshot before its first rendered frame.
    handle.setInput({ x: 1, y: 0 });
    exterior.update(16, 16);
    expect(mock.sendInput).toHaveBeenLastCalledWith({ x: 1, y: 0 });
    expect(mock.text).not.toHaveBeenCalledWith(expect.anything(), expect.anything(), 'Tên riêng cục bộ', expect.anything());
    expect(mock.text).toHaveBeenCalledWith(1092, 1660, self.alias, expect.anything());
    expect(mock.text).toHaveBeenCalledWith(1112, 1660, peer.alias, expect.anything());

    exterior.update(32, 16);
    expect(mock.sendInput).toHaveBeenLastCalledWith({ x: 1, y: 0 });
    expect(mock.position).toHaveBeenCalledWith(self.x, self.y);
    mock.onlineSnapshot = { ...snapshot, players: [self, { ...peer, x: 1125, direction: 'right', moving: true }] };
    exterior.update(148, 116);
    expect(mock.position).toHaveBeenLastCalledWith(1125, 1700);
    expect(mock.texture).toHaveBeenLastCalledWith('peer-2222222222222222-right-1');

    expect(handle.enterRoom('room-lobby', 'from-campus')).toBe(false);
    handle.triggerInteract();
    expect(mock.interact).toHaveBeenCalledExactlyOnceWith({ portal: 'portal-lobby' });
    expect(mock.sceneStart).not.toHaveBeenCalled();
    const lobbySelf = { ...self, x: 512, y: 428 };
    mock.onlineSnapshot = { ...snapshot, mapId: 'room-lobby', players: [lobbySelf] };
    exterior.update(164, 16);
    expect(mock.sceneStart).toHaveBeenLastCalledWith('Preload');
    expect(mock.imageDestroy).toHaveBeenCalledWith('peer-2222222222222222-up-0');
    expect(mock.textureRemove).toHaveBeenCalledTimes(16);
    const lobby = campus();
    lobby.create();
    lobby.update(180, 16);
    expect(onRoomChange).toHaveBeenLastCalledWith(expect.objectContaining({ mapId: 'room-lobby' }), expect.anything());
    expect(mock.position).toHaveBeenLastCalledWith(512, 428);
    const corridorSelf = { ...self, x: 160, y: 652 };
    mock.onlineSnapshot = { ...snapshot, mapId: 'room-corridor', floor: 2, players: [corridorSelf, peer] };
    lobby.update(196, 16);
    const secondFloor = campus();
    secondFloor.create();
    secondFloor.update(212, 16);
    expect(onRoomChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ mapId: 'room-corridor' }), expect.objectContaining({ floor: 2 }),
    );
    mock.onlineSnapshot = { ...snapshot, mapId: 'room-corridor', floor: 3, players: [corridorSelf] };
    secondFloor.update(228, 16);
    expect(mock.sceneStart).toHaveBeenLastCalledWith('Preload');
    const thirdFloor = campus();
    thirdFloor.create();
    thirdFloor.update(244, 16);
    expect(onRoomChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ mapId: 'room-corridor' }), expect.objectContaining({ floor: 3 }),
    );
    const classroomSelf = { ...self, x: 108, y: 176 };
    mock.onlineSnapshot = { ...snapshot, mapId: 'room-classroom', floor: 3, doorId: 'door-a1', players: [classroomSelf, peer] };
    thirdFloor.update(260, 16);
    const classroom = campus();
    classroom.create();
    classroom.update(276, 16);
    expect(onRoomChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ mapId: 'room-classroom' }),
      expect.objectContaining({ floor: 3, doorId: 'door-a1', slot: 1 }),
    );
    mock.imageDestroy.mockClear();
    mock.onlineSnapshot = { ...mock.onlineSnapshot, doorId: 'door-a2', players: [classroomSelf] };
    classroom.update(292, 16);
    expect(mock.imageDestroy).toHaveBeenCalledWith('peer-2222222222222222-up-0');
    const nextClassroom = campus();
    nextClassroom.create();
    nextClassroom.update(308, 16);
    expect(onRoomChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ mapId: 'room-classroom' }),
      expect.objectContaining({ floor: 3, doorId: 'door-a2', slot: 2 }),
    );
    mock.onlineSnapshot = null;
    nextClassroom.update(324, 16);
    expect(mock.stop).toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
    handle.destroy();
    expect(mock.close).toHaveBeenCalledOnce();
  });

  it.each([
    ['campus-cvp', 1, 1556, 904, 'sport-campus-football'],
    ['campus-cvp', 1, 2036, 1184, 'sport-campus-basketball'],
    ['room-sports-hall', 2, 204, 420, 'sport-hall-basketball'],
    ['room-sports-hall', 2, 460, 420, 'sport-hall-badminton'],
    ['room-pool', 1, 172, 268, 'sport-pool-swim'],
  ] as const)('offers local-only practice at %s/%s (%s, %s)', (mapId, floor, x, y, id) => {
    prepareObserver();
    mock.failWorld = false;
    mock.onlineSnapshot = {
      version: 1, mapId, floor, selfId: '1111111111111111',
      players: [{
        id: '1111111111111111', x, y, alias: 'Khách 11111111',
        appearance: DEFAULT_APPEARANCE, direction: 'up', moving: false,
      }],
    };
    const onSportOpen = vi.fn();
    const handle = mountGame(document.createElement('div'), {
      multiplayer: true, onReady: vi.fn(), onError: vi.fn(), onSportOpen,
    });
    const exterior = campus();
    exterior.create();
    exterior.update(16, 16);
    const scene = mapId === 'campus-cvp' ? exterior : campus();
    if (scene !== exterior) scene.create();
    scene.update(32, 16);
    handle.triggerInteract();
    expect(onSportOpen).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id }));
    expect(mock.interact).not.toHaveBeenCalled();
    handle.destroy();
  });

  it('offers fictional NPC dialogue online without a reward or room interaction', () => {
    prepareObserver();
    mock.failWorld = false;
    mock.onlineSnapshot = {
      version: 1, mapId: 'campus-cvp', selfId: '1111111111111111',
      players: [{
        id: '1111111111111111', x: 1052, y: 2012, alias: 'Khách 11111111',
        appearance: DEFAULT_APPEARANCE, direction: 'up', moving: false,
      }],
    };
    const onNpcDialogue = vi.fn();
    const handle = mountGame(document.createElement('div'), {
      multiplayer: true, onReady: vi.fn(), onError: vi.fn(), onNpcDialogue,
    });
    const scene = campus();
    scene.create();
    scene.update(16, 16);
    handle.triggerInteract();
    expect(onNpcDialogue).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      npcId: 'guard-main-gate', name: 'Bảo vệ hư cấu',
    }));
    expect(onNpcDialogue.mock.calls[0]?.[0]).not.toHaveProperty('rewardItemId');
    expect(JSON.stringify(onNpcDialogue.mock.calls[0])).not.toMatch(/B1|KTX/);
    expect(mock.interact).not.toHaveBeenCalled();
    handle.destroy();
  });

  it('routes between C3 and C4 via floor 2 and restores the room door on exit', () => {
    prepareObserver();
    mock.failWorld = false;
    const onRoomChange = vi.fn();
    const onError = vi.fn();
    const handle = mountGame(document.createElement('div'), { onReady: vi.fn(), onError, onRoomChange });
    const enter = (spawn: string, dormFloor: 1 | 2 | 3 | 4) =>
      handle.enterRoom('room-dorm-corridor', spawn, { dormFloor });
    expect(enter('bldg-c3', 3)).toBe(false);
    expect(enter('from-campus', 1)).toBe(true);
    expect(enter('bldg-c3', 2)).toBe(false);
    handle.setDormFloor(2);
    expect(enter('bldg-c3', 2)).toBe(true);
    handle.setDormFloor(3);
    expect(enter('bldg-c4', 3)).toBe(false);
    expect(enter('bldg-c4', 2)).toBe(false);

    expect(handle.enterRoom('room-dorm-room', 'from-dorm-corridor', { doorId: 'door-c4-r2' })).toBe(false);
    expect(handle.enterRoom('room-dorm-room', 'from-dorm-corridor', { doorId: 'door-c3-r2' })).toBe(true);
    campus().create();
    handle.triggerInteract();
    const corridor = campus();
    corridor.create();
    corridor.update(16, 16);
    expect(onRoomChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ kind: 'dorm-corridor' }),
      expect.objectContaining({ dormFloor: 3, doorId: undefined }),
    );
    expect(mock.position).toHaveBeenLastCalledWith(39.25 * 32, 22.375 * 32);

    handle.setDormFloor(2);
    expect(enter('bldg-c4', 2)).toBe(true);
    handle.setDormFloor(4);
    expect(enter('bldg-c3', 4)).toBe(false);
    handle.setDormFloor(1);
    expect(onRoomChange).toHaveBeenLastCalledWith(expect.objectContaining({ kind: 'community' }), expect.anything());
    expect(enter('from-dining', 1)).toBe(true);
    expect(onRoomChange).toHaveBeenLastCalledWith(expect.objectContaining({ kind: 'dorm-corridor' }), expect.objectContaining({ dormFloor: 2 }));
    const sharedFloor = campus();
    sharedFloor.create();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 's' }));
    for (let frame = 1; frame <= 27; frame += 1) sharedFloor.update(frame * 16, 16);
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 's' }));
    handle.triggerInteract();
    expect(onRoomChange).toHaveBeenLastCalledWith(expect.objectContaining({ kind: 'community' }), expect.objectContaining({ dormFloor: 1 }));
    campus().create();
    handle.triggerInteract();
    expect(onRoomChange).toHaveBeenLastCalledWith(expect.objectContaining({ kind: 'dorm-corridor' }), expect.objectContaining({ dormFloor: 2 }));
    expect(onError).not.toHaveBeenCalled();
    handle.destroy();
  });

  it('reports an unknown map and can recover on a fresh mount', () => {
    prepareObserver();
    mock.failWorld = false;
    const onError = vi.fn();
    const failed = mountGame(document.createElement('div'), { onReady: vi.fn(), onError, mapId: 'missing' });
    expect(onError).toHaveBeenCalledOnce();
    failed.destroy();
    const onReady = vi.fn();
    const recovered = mountGame(document.createElement('div'), { onReady, onError: vi.fn() });
    campus().create();
    expect(onReady).toHaveBeenCalledOnce();
    recovered.destroy();
  });
  it.each(['blur', 'hidden', 'overlay'])('clears held keyboard and touch input on %s', (reason) => {
    prepareObserver();
    mock.failWorld = false;
    const handle = mountGame(document.createElement('div'), { onReady: vi.fn(), onError: vi.fn() });
    const scene = campus();
    scene.create();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd' }));
    handle.setInput({ x: 1, y: 0 });
    scene.update(16, 16);
    const moved = mock.position.mock.lastCall;
    expect(moved?.[0]).toBeGreaterThan(620);
    if (reason === 'blur') window.dispatchEvent(new Event('blur'));
    if (reason === 'hidden') {
      vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
      document.dispatchEvent(new Event('visibilitychange'));
    }
    if (reason === 'overlay') { handle.setActive(false); handle.setActive(true); }
    scene.update(32, 16);
    expect(mock.position.mock.lastCall).toEqual(moved);
    handle.destroy();
    vi.restoreAllMocks();
  });
  it('draws campus shadows, respects reduced motion for ambient particles, and tracks guest nameplate', () => {
    prepareObserver();
    mock.failWorld = false;
    const activeHandle = mountGame(document.createElement('div'), {
      onReady: vi.fn(),
      onError: vi.fn(),
      mapId: 'campus-cvp',
      guestName: 'Mây',
      reducedMotion: false,
    });
    const activeScene = campus();
    activeScene.create();
    const activeDepths = mock.objectDepth.mock.calls.map(([depth]) => depth as number);
    expect(activeDepths).toContain(-0.5);
    expect(activeDepths).toContain(-0.4);
    expect(activeDepths).toContain(-0.38);
    expect(activeDepths).toContain(2178);
    expect(activeDepths).toContain(2179);
    expect(mock.text).toHaveBeenCalledWith(1092, 2008, 'Mây', expect.anything());
    activeScene.update(16, 16);
    expect(mock.textPos).toHaveBeenLastCalledWith(1092, 2008);
    activeHandle.destroy();

    mock.objectDepth.mockClear();
    const calmHandle = mountGame(document.createElement('div'), {
      onReady: vi.fn(),
      onError: vi.fn(),
      mapId: 'campus-cvp',
      reducedMotion: true,
    });
    campus().create();
    const calmDepths = mock.objectDepth.mock.calls.map(([depth]) => depth as number);
    expect(calmDepths).toContain(-0.5);
    expect(calmDepths).not.toContain(-0.38);
    expect(calmDepths).not.toContain(2178);
    expect(calmDepths).not.toContain(2179);
    calmHandle.destroy();
  });

  it('transitions cleanly between campus and interior rooms, supports sit/stand, and handles missing rooms safely', () => {
    prepareObserver();
    mock.failWorld = false;
    const onRoomChange = vi.fn();
    const onInteractionChange = vi.fn();
    const onNotice = vi.fn();
    const handle = mountGame(document.createElement('div'), {
      onReady: vi.fn(),
      onError: vi.fn(),
      mapId: 'campus-cvp',
      onRoomChange,
      onInteractionChange,
      onNotice,
    });
    const exterior = campus();
    exterior.create();
    expect(onRoomChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 'campus-cvp', kind: 'exterior' }),
      expect.objectContaining({ floor: 1, slot: 1 }),
    );

    // Safe fallback for missing room / invalid spawn
    expect(handle.enterRoom('room-missing', 'default')).toBe(false);
    expect(onNotice).toHaveBeenLastCalledWith(expect.stringContaining('Phòng đích chưa sẵn sàng'));
    expect(handle.enterRoom('room-library', 'bad-spawn')).toBe(false);
    expect(onNotice).toHaveBeenLastCalledWith(expect.stringContaining('Điểm xuất hiện'));

    // Enter Main Lobby -> Classroom (11A5, Floor 2 slot 5) -> back to Corridor at return-door-5
    expect(handle.enterRoom('room-lobby', 'from-campus')).toBe(true);
    expect(mock.sceneStart).toHaveBeenCalledWith('Preload');
    expect(onRoomChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 'room-lobby', kind: 'lobby' }),
      expect.objectContaining({ floor: 1 }),
    );

    expect(handle.enterRoom('room-classroom', 'from-corridor', { floor: 2, slot: 5 })).toBe(true);
    expect(onRoomChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 'room-classroom', kind: 'classroom' }),
      expect.objectContaining({ floor: 2, slot: 5 }),
    );

    const classroomScene = campus();
    classroomScene.create();
    expect(mock.bgColor).toHaveBeenLastCalledWith('#1b2b3a');
    expect(mock.bounds).toHaveBeenLastCalledWith(0, 0, 768, 512);
    expect(onInteractionChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ kind: 'portal', actionLabel: 'Ra Hành lang (Tầng 2 · Khối 11)' }),
    );

    // Switch class slot to A15 while inside classroom
    handle.setClassSlot(15);
    expect(onRoomChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 'room-classroom', kind: 'classroom' }),
      expect.objectContaining({ floor: 2, slot: 15 }),
    );

    // Triggering interact at classroom front door returns to corridor Floor 2 at return-door-15
    handle.triggerInteract();
    expect(onRoomChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 'room-corridor', kind: 'corridor' }),
      expect.objectContaining({ floor: 2, slot: 15 }),
    );

    // Switch floor to 3 (Khối 10) via setFloor
    handle.setFloor(3);
    expect(onRoomChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 'room-corridor', kind: 'corridor' }),
      expect.objectContaining({ floor: 3 }),
    );

    // Return to campus-cvp
    expect(handle.enterRoom('campus-cvp', 'return-classroom')).toBe(true);
    const returnedCampus = campus();
    returnedCampus.create();
    expect(mock.bounds).toHaveBeenLastCalledWith(0, 0, 3072, 2176);

    handle.destroy();
  });

  it('moves toward clicked world coordinates and cancels click-to-move on keyboard input or blur', () => {
    prepareObserver();
    mock.failWorld = false;
    const handle = mountGame(document.createElement('div'), { onReady: vi.fn(), onError: vi.fn() });
    const scene = campus();
    scene.create();
    scene.update(16, 16);
    const startPos = mock.position.mock.lastCall as [number, number];
    expect(startPos).toEqual([620, 590]);

    // Trigger pointerdown via Phaser input -> walk East toward (680, 590)
    const downHandlers = [...(mock.inputHandlers.get('pointerdown') ?? [])];
    expect(downHandlers.length).toBeGreaterThan(0);
    // Right-click should be ignored
    downHandlers.forEach(fn => fn({ x: 680, y: 590, worldX: 680, worldY: 590, isDown: true, event: new MouseEvent('mousedown', { button: 2 }) }));
    scene.update(32, 100);
    expect(mock.position.mock.lastCall).toEqual(startPos);

    // Primary left-click moves player toward target
    downHandlers.forEach(fn => fn({ x: 680, y: 590, worldX: 680, worldY: 590, isDown: true, event: new MouseEvent('mousedown', { button: 0 }) }));
    scene.update(132, 100);
    const midPos = mock.position.mock.lastCall as [number, number];
    expect(midPos[0]).toBeGreaterThan(620);
    expect(midPos[0]).toBeLessThanOrEqual(680);

    // Pressing keyboard immediately overrides click-to-move
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
    scene.update(232, 100);
    const afterLeft = mock.position.mock.lastCall as [number, number];
    expect(afterLeft[0]).toBeLessThan(midPos[0]);
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'a' }));

    // Direct handle.moveTo reaches target and stops cleanly
    handle.moveTo({ x: afterLeft[0] + 20, y: afterLeft[1] });
    for (let t = 300; t <= 800; t += 50) scene.update(t, 50);
    const settled = mock.position.mock.lastCall as [number, number];
    expect(settled[0]).toBeGreaterThan(afterLeft[0] + 15);
    scene.update(900, 100);
    expect(mock.position.mock.lastCall).toEqual(settled);

    handle.destroy();
  });

  it('mounts a garage vehicle, drives seamlessly onto campus-cvp, dismounts via F, and auto-parks indoors', () => {
    prepareObserver();
    mock.failWorld = false;
    const onVehicleChange = vi.fn();
    const onNotice = vi.fn();
    const handle = mountGame(document.createElement('div'), {
      onReady: vi.fn(),
      onError: vi.fn(),
      mapId: 'room-garage',
      onVehicleChange,
      onNotice,
    });
    const garageScene = campus();
    garageScene.create();

    // Mount teacher car directly
    handle.mountVehicle('vehicle-car-white');
    expect(onVehicleChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 'vehicle-car-white', kind: 'car' }),
    );

    // Drive East inside the garage
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd' }));
    garageScene.update(100, 100);
    const drivenPos = mock.position.mock.lastCall as [number, number];
    expect(drivenPos[0]).toBeGreaterThan(160);
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'd' }));

    // Transition up the ramp to campus-cvp -> vehicle persists!
    expect(handle.enterRoom('campus-cvp', 'return-garage')).toBe(true);
    const campusScene = campus();
    campusScene.create();
    expect(onVehicleChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 'vehicle-car-white', kind: 'car' }),
    );

    // Press F to park/dismount cleanly
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'f' }));
    expect(onVehicleChange).toHaveBeenLastCalledWith(null);

    // Remount student e-bike, then enter pedestrian-only lobby -> auto-parks with notice
    handle.mountVehicle('vehicle-ebike-mint');
    expect(onVehicleChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 'vehicle-ebike-mint', kind: 'ebike' }),
    );
    expect(handle.enterRoom('room-lobby', 'from-campus')).toBe(true);
    expect(onVehicleChange).toHaveBeenLastCalledWith(null);
    expect(onNotice).toHaveBeenLastCalledWith(expect.stringContaining('Đã đỗ xe'));

    handle.destroy();
  });
});
