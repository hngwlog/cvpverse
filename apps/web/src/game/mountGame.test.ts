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
  text: vi.fn(),
  textPos: vi.fn(),
  failWorld: true,
}));
vi.mock('phaser', () => {
  class Scene {
    add = {
      graphics: () => {
        if (mock.failWorld) throw new Error('cannot create world');
        const graphics = {
          fillStyle: () => graphics,
          fillRect: () => graphics,
          fillEllipse: () => graphics,
          lineStyle: () => graphics,
          strokeEllipse: () => graphics,
          clear: () => graphics,
          setDepth: (depth: number) => { mock.objectDepth(depth); return graphics; },
        };
        return graphics;
      },
      image: () => {
        if (mock.failWorld) throw new Error('cannot create world');
        const image = { setOrigin: () => image, setDisplaySize: () => image, setPosition: (...args: number[]) => { mock.position(...args); return image; }, setDepth: (depth: number) => { mock.playerDepth(depth); return image; }, setTexture: () => image };
        return image;
      },
      text: (...args: unknown[]) => {
        if (mock.failWorld) throw new Error('cannot create world');
        mock.text(...args);
        const label = {
          setOrigin: () => label,
          setDepth: () => label,
          setPosition: (...pos: number[]) => { mock.textPos(...pos); return label; },
        };
        return label;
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
});
