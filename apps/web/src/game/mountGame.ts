import Phaser from 'phaser';
import { moveWithCollision, normalize, type Vector } from './movement';
import { BENCHES, BUILDINGS, GRID, TREES, WORLD } from "./world";

type Callbacks = { onReady: () => void; onError: (error: Error) => void; reducedMotion?: boolean };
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

  class Boot extends Phaser.Scene {
    constructor() { super('Boot'); }
    create() { this.scene.start('Preload'); }
  }
  class Preload extends Phaser.Scene {
    constructor() { super('Preload'); }
    create() {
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
    private position: Vector = { x: 620, y: 590 };
    private direction: 'down' | 'up' | 'left' | 'right' = 'down';
    constructor() { super('Campus'); }
    create() {
      try { this.createWorld(); } catch (error) { fail(error); }
    }
    private createWorld() {
      const ground = this.add.graphics();
      ground.fillStyle(0x789b71).fillRect(0, 0, WORLD.width, WORLD.height);
      ground.fillStyle(0xcbbd91).fillRect(0, 520, WORLD.width, 145).fillRect(550, 200, 150, 760);
      ground.fillStyle(0xded0a2).fillRect(0, 535, WORLD.width, 6).fillRect(562, 200, 6, 760);
      // Deliberately generic pixel details; no real school imagery or uniform.
      for (let y = 20; y < WORLD.height; y += 80) for (let x = 20; x < WORLD.width; x += 96) {
        if (y < 510 || y > 670) ground.fillStyle(0x648a65).fillRect(x, y, 5, 3).fillRect(x + 12, y + 8, 4, 3);
      }
      for (const b of BUILDINGS) {
        const g = this.add.graphics().setDepth(b.y + b.height);
        g.fillStyle(0x394c50).fillRect(b.x + 8, b.y + b.height - 4, b.width, 13);
        g.fillStyle(0xc8b99a).fillRect(b.x, b.y + 38, b.width, b.height - 38);
        g.fillStyle(0xe8dfc8).fillRect(b.x + 8, b.y + 45, b.width - 16, b.height - 55);
        g.fillStyle(0x754e49).fillRect(b.x - 12, b.y + 17, b.width + 24, 29);
        g.fillStyle(0x99695b).fillRect(b.x, b.y + 5, b.width, 16);
        for (let x = b.x + 25; x < b.x + b.width - 30; x += 58) {
          g.fillStyle(0x556e70).fillRect(x, b.y + 65, 31, 34);
          g.fillStyle(0x91b7bc).fillRect(x + 4, b.y + 69, 10, 26).fillRect(x + 17, b.y + 69, 10, 26);
        }
        g.fillStyle(0x735b4d).fillRect(b.x + b.width / 2 - 15, b.y + b.height - 46, 30, 46);
      }
      for (const tree of TREES) {
        const g = this.add.graphics().setDepth(tree.y);
        g.fillStyle(0x526c4d).fillRect(tree.x - 29, tree.y - 7, 58, 12);
        g.fillStyle(0x72543e).fillRect(tree.x - 8, tree.y - 47, 16, 47);
        g.fillStyle(0x426d51).fillRect(tree.x - 37, tree.y - 75, 74, 35).fillRect(tree.x - 27, tree.y - 91, 54, 56);
        g.fillStyle(0x719667).fillRect(tree.x - 26, tree.y - 83, 43, 17).fillRect(tree.x - 34, tree.y - 65, 30, 13);
      }
      for (const bench of BENCHES) {
        const g = this.add.graphics().setDepth(bench.y);
        g.fillStyle(0x604c40).fillRect(bench.x - 26, bench.y - 14, 52, 8).fillRect(bench.x - 22, bench.y - 3, 5, 10).fillRect(bench.x + 17, bench.y - 3, 5, 10);
        g.fillStyle(0xb18a63).fillRect(bench.x - 29, bench.y - 8, 58, 7);
      }
      this.player = this.add.image(this.position.x, this.position.y, 'player-down-0').setOrigin(0.5, 1);
      const cameraLerp = callbacks.reducedMotion ? 1 : 0.12;
      camera = this.cameras.main;
      camera.setZoom(cameraZoom(container.clientWidth, container.clientHeight));
      camera.setBounds(0, 0, WORLD.width, WORLD.height).startFollow(this.player, true, cameraLerp, cameraLerp);
      if (!destroyed) callbacks.onReady();
    }
    update(time: number, delta: number) {
      if (!active || !this.player) return;
      const keyboard = { x: Number(keys.has('d') || keys.has('arrowright')) - Number(keys.has('a') || keys.has('arrowleft')), y: Number(keys.has('s') || keys.has('arrowdown')) - Number(keys.has('w') || keys.has('arrowup')) };
      const input = normalize({ x: keyboard.x + touch.x, y: keyboard.y + touch.y });
      if (input.x || input.y) {
        if (Math.abs(input.x) > Math.abs(input.y)) this.direction = input.x < 0 ? 'left' : 'right';
        else this.direction = input.y < 0 ? 'up' : 'down';
        this.position = moveWithCollision(this.position, { x: input.x * 125, y: input.y * 125 }, Math.min(delta, 250) / 1000, GRID);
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
