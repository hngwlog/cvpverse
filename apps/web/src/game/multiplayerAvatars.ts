import { MULTIPLAYER_SPEED, type MultiplayerSnapshot } from '@cvpverse/shared';
import type Phaser from 'phaser';
import { AVATAR_DIRECTIONS, AVATAR_ORIGIN, AVATAR_WALK_FRAME_COUNT, avatarTextureKey } from './avatarSprite';
import { createChibiPlayerTextures } from './campusAtmosphere';
import { moveWithCollision, type CollisionGrid, type Vector } from './movement';

type OnlinePlayer = MultiplayerSnapshot['players'][number];
type RemoteNode = {
  sprite: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
  prefix: string;
  walkCycleMs: number;
};

export function createAvatarNameplate(scene: Phaser.Scene, position: Vector, alias: string, depth: number) {
  return scene.add.text(position.x, position.y - 40, alias, {
    fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    fontSize: '7.5px',
    fontStyle: 'bold',
    color: '#ffffff',
    backgroundColor: '#12283ab8',
    padding: { left: 4, right: 4, top: 1, bottom: 1 },
    resolution: 3,
  }).setOrigin(0.5, 1).setDepth(depth);
}

/** Smooth rendered positions without predicting or modifying server positions. */
export function interpolateAvatar(previous: Vector, target: Vector, delta: number, reducedMotion: boolean): Vector {
  const dx = target.x - previous.x;
  const dy = target.y - previous.y;
  const distance = Math.hypot(dx, dy);
  if (reducedMotion || distance < 0.25 || distance > 70) return { x: target.x, y: target.y };
  const blend = 1 - Math.exp(-delta / 45);
  return { x: previous.x + dx * blend, y: previous.y + dy * blend };
}

/** An 80 ms visual lead only, anchored to the latest authoritative position. */
export function onlineVisualTarget(player: OnlinePlayer, intent: Vector, grid: CollisionGrid): Vector {
  if (player.seated || (!intent.x && !intent.y)) return player;
  return moveWithCollision(player, { x: intent.x * MULTIPLAYER_SPEED, y: intent.y * MULTIPLAYER_SPEED }, 0.08, grid);
}

export class MultiplayerAvatars {
  private readonly nodes = new Map<string, RemoteNode>();

  constructor(private readonly scene: Phaser.Scene, private readonly labelDepth: number) {}

  update(players: readonly OnlinePlayer[], selfId: string, delta: number, reducedMotion: boolean) {
    const seen = new Set<string>();
    for (const player of players) {
      if (player.id === selfId) continue;
      seen.add(player.id);
      const node = this.nodes.get(player.id) ?? this.create(player);
      const position = interpolateAvatar(node.sprite, player, delta, reducedMotion);
      node.walkCycleMs = player.moving ? node.walkCycleMs + delta : 0;
      const frame = Math.floor(node.walkCycleMs / 115) % AVATAR_WALK_FRAME_COUNT;
      node.sprite.setPosition(position.x, position.y).setDepth(position.y)
        .setTexture(avatarTextureKey(player.direction, frame, node.prefix));
      node.label.setPosition(position.x, position.y - 40);
    }
    for (const [id, node] of this.nodes) {
      if (!seen.has(id)) this.remove(id, node);
    }
  }

  clear() {
    for (const [id, node] of this.nodes) this.remove(id, node);
  }

  private create(player: OnlinePlayer): RemoteNode {
    const prefix = `peer-${player.id}`;
    createChibiPlayerTextures(this.scene, player.appearance, prefix);
    const sprite = this.scene.add.image(player.x, player.y, avatarTextureKey(player.direction, 0, prefix))
      .setOrigin(AVATAR_ORIGIN.x, AVATAR_ORIGIN.y);
    const label = createAvatarNameplate(this.scene, player, player.alias, this.labelDepth);
    const node = { sprite, label, prefix, walkCycleMs: 0 };
    this.nodes.set(player.id, node);
    return node;
  }

  private remove(id: string, { sprite, label, prefix }: RemoteNode) {
    sprite.destroy();
    label.destroy();
    for (const direction of AVATAR_DIRECTIONS) {
      for (let frame = 0; frame < AVATAR_WALK_FRAME_COUNT; frame += 1) {
        this.scene.textures.remove(avatarTextureKey(direction, frame, prefix));
      }
    }
    this.nodes.delete(id);
  }
}
