import Phaser from 'phaser';
import { moveWithCollision, normalize, type Vector } from './movement';
import { createCollisionGrid } from './movement';
import { imageSources, loadMap } from './maps';
import type { GameMap, MapLayer } from './mapValidator.mjs';

type Callbacks = { onReady: () => void; onError: (error: Error) => void; reducedMotion?: boolean; mapId?: string };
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
      // Original procedural placeholder character, intentionally replaceable by M07 sprites.
      for (const direction of ['down', 'up', 'left', 'right'] as const) {
        for (let frame = 0; frame < 2; frame += 1) {
          const g = this.make.graphics({ x: 0, y: 0 });
          g.fillStyle(0x1b3244).fillRect(8, 3, 16, 8);
          g.fillStyle(0xe8b58c).fillRect(9, 10, 14, 9);
          if (direction !== 'up') {
            g.fillStyle(0x263945);
            if (direction !== 'right') g.fillRect(11, 13, 2, 2);
            if (direction !== 'left') g.fillRect(19, 13, 2, 2);
          }
          g.fillStyle(0xf5ead4).fillRect(8, 19, 16, 8);
          g.fillStyle(0x456e86).fillRect(10, 27, 12, 4);
          g.fillStyle(0x263945).fillRect(9 + frame, 31, 5, 3).fillRect(18 - frame, 31, 5, 3);
          g.generateTexture(`player-${direction}-${frame}`, 32, 36);
          g.destroy();
        }
      }
      this.scene.start('Campus');
    }
  }
  class Campus extends Phaser.Scene {
    private player: Phaser.GameObjects.Image | undefined;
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
      for (const object of layer('Objects').objects ?? []) {
        if (object.gid) renderTile(object.gid, object.x, object.y, object.width, object.height, object.y, 1);
      }
      this.player = this.add.image(this.position.x, this.position.y, 'player-down-0').setOrigin(0.5, 1);
      const cameraLerp = callbacks.reducedMotion ? 1 : 0.12;
      camera = this.cameras.main;
      camera.setZoom(cameraZoom(container.clientWidth, container.clientHeight));
      camera.setBounds(0, 0, world.width, world.height).startFollow(this.player, true, cameraLerp, cameraLerp);
      if (!destroyed) callbacks.onReady();
    }
    update(time: number, delta: number) {
      if (!active || !this.player) return;
      const keyboard = { x: Number(keys.has('d') || keys.has('arrowright')) - Number(keys.has('a') || keys.has('arrowleft')), y: Number(keys.has('s') || keys.has('arrowdown')) - Number(keys.has('w') || keys.has('arrowup')) };
      const input = normalize({ x: keyboard.x + touch.x, y: keyboard.y + touch.y });
      if (input.x || input.y) {
        if (Math.abs(input.x) > Math.abs(input.y)) this.direction = input.x < 0 ? 'left' : 'right';
        else this.direction = input.y < 0 ? 'up' : 'down';
        this.position = moveWithCollision(this.position, { x: input.x * 125, y: input.y * 125 }, Math.min(delta, 250) / 1000, grid);
      }
      const frame = input.x || input.y ? Math.floor(time / 180) % 2 : 0;
      this.player.setPosition(this.position.x, this.position.y).setDepth(this.position.y).setTexture(`player-${this.direction}-${frame}`);
    }
  }
  let game: Phaser.Game;
  try {
    game = new Phaser.Game({ type: Phaser.AUTO, parent: container, backgroundColor: '#789b71', pixelArt: true, roundPixels: true, scale: { mode: Phaser.Scale.RESIZE, width: Math.max(1, container.clientWidth), height: Math.max(1, container.clientHeight) }, scene: [Boot, Preload, Campus], audio: { noAudio: true } });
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
