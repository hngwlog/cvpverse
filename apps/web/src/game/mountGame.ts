import Phaser from 'phaser';
import type { PlayerAppearance } from '../playerProfile';
import { createCampusAtmosphere, createChibiPlayerTextures, type AtmosphereHandle } from './campusAtmosphere';
import { moveWithCollision, normalize, type Vector } from './movement';
import { createCollisionGrid } from './movement';
import { imageSources, loadMap } from './maps';
import type { GameMap, MapLayer } from './mapValidator.mjs';

type Callbacks = {
  onReady: () => void;
  onError: (error: Error) => void;
  reducedMotion?: boolean;
  mapId?: string;
  guestName?: string;
  playerAppearance?: PlayerAppearance;
  onLandmark?: (name: string | null) => void;
};
type GameHandle = { setInput: (vector: Vector) => void; setActive: (active: boolean) => void; destroy: () => void };

/** Keep the player legible while retaining a useful view of the world on small screens. */
export function cameraZoom(width: number, height: number): number {
  return Math.max(1.5, Math.min(2, width / 400, height / 300));
}

function isEditable(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || Boolean(target.closest('input, textarea, select, button, [contenteditable="true"], [role="dialog"]')));
}

export function mountGame(container: HTMLElement, callbacks: Callbacks): GameHandle {
  let destroyed = false;
  let active = true;
  let failed = false;
  let touch: Vector = { x: 0, y: 0 };
  const keys = new Set<string>();
  const movementKeys = new Set(['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd']);
  const clearInput = () => { keys.clear(); touch = { x: 0, y: 0 }; };
  const fail = (error: unknown) => {
    if (destroyed || failed) return;
    failed = true;
    active = false;
    clearInput();
    callbacks.onError(error instanceof Error ? error : new Error(String(error)));
  };
  const keyDown = (event: KeyboardEvent) => {
    const key = event.key.toLowerCase();
    if (!active || isEditable(event.target) || !movementKeys.has(key)) return;
    event.preventDefault();
    keys.add(key);
  };
  const keyUp = (event: KeyboardEvent) => { keys.delete(event.key.toLowerCase()); };
  const focusIn = (event: FocusEvent) => { if (isEditable(event.target)) clearInput(); };
  const visibilityChange = () => { if (document.hidden) clearInput(); };
  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  window.addEventListener('blur', clearInput);
  document.addEventListener('focusin', focusIn);
  document.addEventListener('visibilitychange', visibilityChange);

  let camera: Phaser.Cameras.Scene2D.Camera | undefined;
  let map: GameMap;
  try { map = loadMap(callbacks.mapId ?? 'demo'); } catch (error) {
    fail(error);
    window.removeEventListener('keydown', keyDown);
    window.removeEventListener('keyup', keyUp);
    window.removeEventListener('blur', clearInput);
    document.removeEventListener('focusin', focusIn);
    document.removeEventListener('visibilitychange', visibilityChange);
    return { setInput() {}, setActive() {}, destroy() { destroyed = true; } };
  }
  const layer = (name: string): MapLayer => {
    const result = map.layers.find(item => item.name === name);
    if (!result) throw new Error(`Missing validated layer ${name}`);
    return result;
  };
  const world = { x: 0, y: 0, width: map.width * 32, height: map.height * 32 };
  const grid = createCollisionGrid(world, layer('Collision').objects ?? []);
  const spawn = layer('Spawns').objects?.find(item => item.name === 'default');
  if (!spawn) throw new Error('Missing validated default spawn');
  const initialPosition = { x: spawn.x, y: spawn.y };
  const notifyLandmark = callbacks.onLandmark;
  const markers = notifyLandmark ? layer('Interactions').objects ?? [] : [];
  let previousLandmark: string | null = null;
  function updateLandmark(position: Vector) {
    if (!notifyLandmark) return;
    let nearest: string | null = null;
    let distanceSquared = 80 ** 2;
    for (const marker of markers) {
      const candidate = (position.x - marker.x) ** 2 + (position.y - marker.y) ** 2;
      if (candidate < distanceSquared) {
        distanceSquared = candidate;
        nearest = marker.name;
      }
    }
    if (nearest !== previousLandmark) {
      previousLandmark = nearest;
      notifyLandmark(nearest);
    }
  }

  class Boot extends Phaser.Scene {
    constructor() { super('Boot'); }
    create() { this.scene.start('Preload'); }
  }
  class Preload extends Phaser.Scene {
    constructor() { super('Preload'); }
    preload() {
      this.load.on('loaderror', (file: { key: string }) => fail(new Error(`Failed to load map asset: ${file.key}`)));
      for (const tileset of map.tilesets) {
        const url = imageSources[tileset.image];
        if (!url) { fail(new Error(`Missing map asset: ${tileset.image}`)); return; }
        this.load.spritesheet(tileset.image, url, { frameWidth: tileset.tilewidth, frameHeight: tileset.tileheight });
      }
    }
    create() {
      if (failed) return;
      try { this.createTextures(); } catch (error) { fail(error); }
    }
    private createTextures() {
      // Original procedural chibi placeholder character, intentionally replaceable by M07 sprites.
      createChibiPlayerTextures(this, callbacks.playerAppearance);
      this.scene.start('Campus');
    }
  }
  class Campus extends Phaser.Scene {
    private player: Phaser.GameObjects.Image | undefined;
    private playerShadow: Phaser.GameObjects.Image | undefined;
    private nameplate: Phaser.GameObjects.Text | undefined;
    private atmosphere: AtmosphereHandle | undefined;
    private position: Vector = { ...initialPosition };
    private direction: 'down' | 'up' | 'left' | 'right' = 'down';
    constructor() { super('Campus'); }
    create() {
      try { this.createWorld(); } catch (error) { fail(error); }
    }
    private createWorld() {
      const renderTile = (gid: number, x: number, y: number, width: number, height: number, depth: number, originY: number) => {
        const tileset = map.tilesets.find(item => gid >= item.firstgid && gid < item.firstgid + item.tilecount);
        if (!tileset) throw new Error(`Unknown tile ${gid}`);
        this.add.image(x, y, tileset.image, gid - tileset.firstgid).setOrigin(0, originY).setDisplaySize(width, height).setDepth(depth);
      };
      for (const [name, depth] of [['Ground', -2], ['Paths', -1], ['Foreground', world.height + 1]] as const) {
        layer(name).data?.forEach((gid, index) => {
          if (gid) renderTile(gid, (index % map.width) * 32, Math.floor(index / map.width) * 32, 32, 32, depth, 0);
        });
      }
      this.atmosphere = createCampusAtmosphere(this, map, world, Boolean(callbacks.reducedMotion));
      for (const object of layer('Objects').objects ?? []) {
        if (object.gid) renderTile(object.gid, object.x, object.y, object.width, object.height, object.y, 1);
      }
      this.playerShadow = this.add.image(this.position.x, this.position.y - 1, 'player-shadow').setOrigin(0.5, 0.5).setDepth(-0.35);
      this.player = this.add.image(this.position.x, this.position.y, 'player-down-0').setOrigin(0.5, 1);
      if (callbacks.guestName && typeof this.add.text === 'function') {
        const alias = callbacks.guestName.trim().slice(0, 18);
        if (alias) {
          this.nameplate = this.add.text(this.position.x, this.position.y - 40, alias, {
            fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
            fontSize: '7.5px',
            fontStyle: 'bold',
            color: '#ffffff',
            backgroundColor: '#12283ab8',
            padding: { left: 4, right: 4, top: 1, bottom: 1 },
            resolution: 3,
          }).setOrigin(0.5, 1).setDepth(world.height + 4);
        }
      }
      const cameraLerp = callbacks.reducedMotion ? 1 : 0.12;
      camera = this.cameras.main;
      camera.setZoom(cameraZoom(container.clientWidth, container.clientHeight));
      camera.setBounds(0, 0, world.width, world.height).startFollow(this.player, true, cameraLerp, cameraLerp);
      if (!destroyed) {
        updateLandmark(this.position);
        callbacks.onReady();
      }
    }
    update(time: number, delta: number) {
      if (!active || !this.player) return;
      this.atmosphere?.update(time, delta);
      const keyboard = { x: Number(keys.has('d') || keys.has('arrowright')) - Number(keys.has('a') || keys.has('arrowleft')), y: Number(keys.has('s') || keys.has('arrowdown')) - Number(keys.has('w') || keys.has('arrowup')) };
      const input = normalize({ x: keyboard.x + touch.x, y: keyboard.y + touch.y });
      if (input.x || input.y) {
        if (Math.abs(input.x) > Math.abs(input.y)) this.direction = input.x < 0 ? 'left' : 'right';
        else this.direction = input.y < 0 ? 'up' : 'down';
        this.position = moveWithCollision(this.position, { x: input.x * 125, y: input.y * 125 }, Math.min(delta, 250) / 1000, grid);
        updateLandmark(this.position);
      }
      const frame = input.x || input.y ? Math.floor(time / 130) % 4 : 0;
      this.playerShadow?.setPosition(this.position.x, this.position.y - 1);
      this.nameplate?.setPosition(this.position.x, this.position.y - 40);
      this.player.setPosition(this.position.x, this.position.y).setDepth(this.position.y).setTexture(`player-${this.direction}-${frame}`);
    }
  }
  let game: Phaser.Game;
  try {
    game = new Phaser.Game({ type: Phaser.AUTO, parent: container, backgroundColor: '#70b05e', pixelArt: true, roundPixels: true, scale: { mode: Phaser.Scale.RESIZE, width: Math.max(1, container.clientWidth), height: Math.max(1, container.clientHeight) }, scene: [Boot, Preload, Campus], audio: { noAudio: true } });
  } catch (error) {
    window.removeEventListener('keydown', keyDown);
    window.removeEventListener('keyup', keyUp);
    window.removeEventListener('blur', clearInput);
    document.removeEventListener('focusin', focusIn);
    document.removeEventListener('visibilitychange', visibilityChange);
    throw error;
  }
  let resize: ResizeObserver | undefined;
  try {
    resize = new ResizeObserver(() => {
    if (!destroyed && container.clientWidth && container.clientHeight) {
      game.scale.resize(container.clientWidth, container.clientHeight);
      camera?.setZoom(cameraZoom(container.clientWidth, container.clientHeight));
    }
  });
    resize.observe(container);
  } catch (error) {
    resize?.disconnect();
    game.destroy(true);
    window.removeEventListener("keydown", keyDown);
    window.removeEventListener("keyup", keyUp);
    window.removeEventListener("blur", clearInput);
    document.removeEventListener("focusin", focusIn);
    document.removeEventListener('visibilitychange', visibilityChange);
    throw error;
  }
  return {
    setInput(vector) { touch = active ? normalize(vector) : { x: 0, y: 0 }; },
    setActive(value) { active = value && !failed && !destroyed; if (!active) clearInput(); },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      clearInput();
      resize?.disconnect();
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
      window.removeEventListener('blur', clearInput);
      document.removeEventListener('focusin', focusIn);
      document.removeEventListener('visibilitychange', visibilityChange);
      game.destroy(true);
    },
  };
}
