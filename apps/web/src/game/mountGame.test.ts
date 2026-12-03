import { afterEach, describe, expect, it, vi } from 'vitest';
import { cameraZoom, mountGame } from './mountGame';

type SceneInstance = { create(): void; update(time: number, delta: number): void };
const mock = vi.hoisted(() => ({
  scenes: [] as Array<new () => SceneInstance>,
  destroy: vi.fn(),
  disconnect: vi.fn(),
  follow: vi.fn(),
  position: vi.fn(),
  objectDepth: vi.fn(),
  playerDepth: vi.fn(),
  bounds: vi.fn(),
  failWorld: true,
}));
vi.mock('phaser', () => {
  class Scene {
    add = {
      graphics: () => {
        if (mock.failWorld) throw new Error('cannot create world');
        const graphics = { fillStyle: () => graphics, fillRect: () => graphics, setDepth: (depth: number) => { mock.objectDepth(depth); return graphics; } };
        return graphics;
      },
      image: () => {
        const image = { setOrigin: () => image, setPosition: (...args: number[]) => { mock.position(...args); return image; }, setDepth: (depth: number) => { mock.playerDepth(depth); return image; }, setTexture: () => image };
        return image;
      },
    };
    cameras = { main: { setZoom: vi.fn(), setBounds: (...args: number[]) => { mock.bounds(...args); return { startFollow: mock.follow }; } } };
  }
  class Game {
    scale = { resize: vi.fn() };
    destroy = mock.destroy;
    constructor(config: { scene: Array<new () => SceneInstance> }) { mock.scenes = config.scene; }
  }
  return { default: { Scene, Game, AUTO: 0, Scale: { RESIZE: 0 } } };
});

afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); mock.failWorld = true; });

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
    const { WORLD, BUILDINGS, TREES, BENCHES } = await import('./world');
    prepareObserver();
    mock.failWorld = false;
    const handle = mountGame(document.createElement('div'), { onReady: vi.fn(), onError: vi.fn() });
    const scene = campus();
    scene.create();
    expect(mock.bounds).toHaveBeenCalledWith(WORLD.x, WORLD.y, WORLD.width, WORLD.height);
    expect(mock.follow).toHaveBeenCalled();
    expect(mock.objectDepth.mock.calls.map(([depth]) => depth)).toEqual([
      ...BUILDINGS.map(building => building.y + building.height),
      ...TREES.map(tree => tree.y),
      ...BENCHES.map(bench => bench.y),
    ]);
    scene.update(16, 16);
    expect(mock.playerDepth).toHaveBeenLastCalledWith(590);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 's' }));
    scene.update(32, 16);
    expect(mock.playerDepth).toHaveBeenLastCalledWith(mock.position.mock.lastCall?.[1]);
    expect(mock.playerDepth.mock.lastCall?.[0]).toBeGreaterThan(590);
    handle.destroy();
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
});
