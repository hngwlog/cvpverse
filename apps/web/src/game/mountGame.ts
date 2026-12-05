import { isMultiplayerMapId, MULTIPLAYER_PORTAL_PADDING, isOpenMultiplayerPortal } from '@cvpverse/shared';
import Phaser from 'phaser';
import type { PlayerAppearance } from '../playerProfile';
import type { SeasonThemeId } from '../seasonTheme';
import { AVATAR_ORIGIN, AVATAR_WALK_FRAME_COUNT, avatarTextureKey, type AvatarDirection } from './avatarSprite';
import { createCampusAtmosphere, createChibiPlayerTextures, type AtmosphereHandle } from './campusAtmosphere';
import { canMoveBetweenDormSpawns, dormCorridorForFloor, dormSection } from './dormLayout';
import { createInteriorSignage, type InteriorSignageHandle } from './interiorSignage';
import { createInteriorFestival } from './interiorFestival';
import {
  createCollisionGrid,
  findPath,
  moveOnBridgeDeck,
  moveWithCollision,
  normalize,
  resolveBridgeElevation,
  stepTowardTarget,
  type BridgeOverpass,
  type ElevationLevel,
  type Vector,
} from './movement';
import { destinations, imageSources, loadMap, mapSources } from './maps';
import type { GameMap, MapLayer, MapObject } from './mapValidator.mjs';
import { connectMultiplayer, type MultiplayerConnection, type MultiplayerStatus, type RoomSafetyRoster } from './multiplayer';
import { createAvatarNameplate, interpolateAvatar, MultiplayerAvatars, onlineVisualTarget } from './multiplayerAvatars';
import {
  extractPortals,
  extractSeats,
  findNearestInteraction,
  getRoomDefinition,
  isStairPortal,
  resolveCorridorDoor,
  resolveDormDoor,
  resolvePortalTransition,
  type ClassSlotNumber,
  type DormFloorNumber,
  type FloorNumber,
  type InteractionPrompt,
  type PortalMetadata,
  type RoomContext,
  type RoomDefinition,
  type SeatPoint,
} from './rooms';

import {
  createNpcTextures,
  findNearestNpc,
  npcTextureKey,
  spawnNpcsForMap,
  updateNpcs,
  type NpcDialogue,
  type NpcInstance,
} from './npcs';
import {
  findNearestSportActivity,
  getSportsActivitiesForMap,
  type SportActivityPoint,
} from './sportsGames';
import {
  createVehicleTextures,
  extractVehicles,
  findNearestParkedVehicle,
  findSafeDismountPosition,
  getVehicleSpec,
  isDrivableMap,
  stepVehicleDrive,
  vehicleTextureKey,
  type ActiveVehicleState,
  type ParkedVehicle,
  type VehicleSpec,
  type VehicleVariantId,
} from './vehicles';

export type ActiveInteraction = {
  kind: 'portal' | 'seat' | 'stand' | 'vehicle' | 'npc' | 'sport';
  id: string;
  actionLabel: string;
};

type Callbacks = {
  onReady: () => void;
  onError: (error: Error) => void;
  reducedMotion?: boolean;
  season?: SeasonThemeId;
  mapId?: string;
  guestName?: string;
  playerAppearance?: PlayerAppearance;
  multiplayer?: boolean;
  multiplayerAccountId?: string;
  onRoomSafetyRoster?: (roster: RoomSafetyRoster | null) => void;
  onMultiplayerStatus?: (status: MultiplayerStatus) => void;
  onLandmark?: (name: string | null) => void;
  onRoomChange?: (room: RoomDefinition, context: RoomContext) => void;
  onInteractionChange?: (interaction: ActiveInteraction | null) => void;
  onVehicleChange?: (vehicle: ActiveVehicleState | null) => void;
  onNpcDialogue?: (dialogue: NpcDialogue) => void;
  onSportOpen?: (activity: SportActivityPoint) => void;
  onNotice?: (message: string | null) => void;
  onStairsOpen?: (room: RoomDefinition, context: RoomContext) => void;
};

export type GameHandle = {
  setInput: (vector: Vector) => void;
  moveTo: (target: Vector) => void;
  setActive: (active: boolean) => void;
  triggerInteract: () => void;
  dismountVehicle: () => void;
  mountVehicle: (id: VehicleVariantId) => void;
  enterRoom: (targetMapId: string, targetSpawnName?: string, nextContext?: Partial<RoomContext>) => boolean;
  setFloor: (floor: FloorNumber) => void;
  setDormFloor: (dormFloor: DormFloorNumber) => void;
  setClassSlot: (slot: ClassSlotNumber) => void;
  setSeason?: (season: SeasonThemeId) => void;
  submitRoomSafety?: MultiplayerConnection['submitSafety'];
  getGuestChatToken?: MultiplayerConnection['getGuestChatToken'];
  getAccountChatRoomToken?: MultiplayerConnection['getAccountChatRoomToken'];
  destroy: () => void;
};

/** Keep the player legible while retaining a useful view of the world on small screens. */
export function cameraZoom(width: number, height: number, isInterior = false): number {
  const base = Math.max(1.5, Math.min(2, width / 400, height / 300));
  if (!isInterior) return base;
  return Math.max(1.5, Math.min(2.25, width / 340, height / 260));
}

function isEditable(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || Boolean(target.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]')));
}

export function mountGame(container: HTMLElement, callbacks: Callbacks): GameHandle {
  let destroyed = false;
  let active = true;
  let failed = false;
  const isMultiplayer = callbacks.multiplayer === true;
  const showPrivateAreas = !isMultiplayer && (import.meta.env.DEV || import.meta.env.MODE === 'test');
  let multiplayer: MultiplayerConnection | undefined;
  let touch: Vector = { x: 0, y: 0 };
  const keys = new Set<string>();
  const movementKeys = new Set(['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd']);
  let sceneHandle: {
    reloadMap: () => void;
    getPosition: () => Vector;
    sitOn: (seat: SeatPoint) => void;
    standUp: () => void;
    mountParked: (vehicle: ParkedVehicle) => void;
    mountById: (id: VehicleVariantId) => void;
    dismount: () => void;
    parkActiveOnCurrentMap: () => void;
    refreshInteraction: () => void;
    refreshSignage: () => void;
    moveTo: (target: Vector) => void;
    clearPath: () => void;
    setSeason: (season: SeasonThemeId) => void;
  } | null = null;
  let currentSeason: SeasonThemeId = callbacks.season ?? 'default';
  let vehicleVelocity: Vector = { x: 0, y: 0 };
  const clearInput = () => {
    keys.clear();
    touch = { x: 0, y: 0 };
    vehicleVelocity = { x: 0, y: 0 };
    sceneHandle?.clearPath();
    multiplayer?.stop();
  };
  const fail = (error: unknown) => {
    if (destroyed || failed) return;
    failed = true;
    active = false;
    clearInput();
    multiplayer?.close();
    callbacks.onError(error instanceof Error ? error : new Error(String(error)));
  };

  let currentMapId = isMultiplayer ? 'campus-cvp' : callbacks.mapId ?? 'demo';
  let currentSpawnName = 'default';
  let map: GameMap;
  try { map = loadMap(currentMapId); } catch (error) {
    fail(error);
    return {
      setInput() {},
      moveTo() {},
      setActive() {},
      triggerInteract() {},
      dismountVehicle() {},
      mountVehicle() {},
      enterRoom() { return false; },
      setFloor() {},
      setDormFloor() {},
      setClassSlot() {},
      destroy() { destroyed = true; },
    };
  }

  let currentRoom: RoomDefinition = getRoomDefinition(currentMapId);
  if (currentRoom.kind === 'dorm-corridor') map = dormCorridorForFloor(map, 1);
  let sceneMap: GameMap | undefined;
  let currentFloor: FloorNumber = 1;
  let currentDormFloor: DormFloorNumber = 1;
  let currentSlot: ClassSlotNumber = 1;
  let currentDoorId: string | undefined;
  let activeInteraction: ActiveInteraction | null = null;
  let nearestPrompt: InteractionPrompt | null = null;
  let nearestVehicle: ParkedVehicle | null = null;
  let nearestNpc: NpcInstance | null = null;
  let nearestSport: SportActivityPoint | null = null;
  let sittingSeat: SeatPoint | null = null;
  let standReturnPos: Vector | null = null;
  let activeVehicle: VehicleSpec | null = null;
  let lastEmittedVehicle: ActiveVehicleState | null = null;
  const parkedByMap = new Map<string, ParkedVehicle[]>();

  function emitVehicle(next: ActiveVehicleState | null) {
    const unchanged =
      lastEmittedVehicle?.id === next?.id &&
      lastEmittedVehicle?.speedKmh === next?.speedKmh;
    if (unchanged) return;
    lastEmittedVehicle = next;
    callbacks.onVehicleChange?.(next);
  }

  function emitInteraction(next: ActiveInteraction | null) {
    const unchanged =
      activeInteraction?.kind === next?.kind &&
      activeInteraction?.id === next?.id &&
      activeInteraction?.actionLabel === next?.actionLabel;
    if (unchanged) return;
    activeInteraction = next;
    callbacks.onInteractionChange?.(next);
  }

  function dormPosition(): Vector {
    if (sceneMap === map && sceneHandle) return sceneHandle.getPosition();
    return getLayer(map, 'Spawns').objects?.find(spawn => spawn.name === currentSpawnName) ?? { x: 0, y: 0 };
  }

  function enterRoom(
    targetMapId: string,
    targetSpawnName = 'default',
    nextContext?: Partial<RoomContext>,
  ): boolean {
    if (destroyed || failed || isMultiplayer) return false;
    let targetDormFloor = nextContext?.dormFloor ?? currentDormFloor;
    if (targetMapId === 'room-dorm-corridor') {
      if (currentRoom.kind === 'dorm-room') {
        targetDormFloor = currentDormFloor;
        targetSpawnName = resolveDormDoor(currentDoorId ?? '', currentDormFloor)?.returnSpawn ?? 'return-door-c1-r1';
      } else if (currentRoom.kind === 'community') {
        targetDormFloor = 2;
        targetSpawnName = 'from-dining';
      } else if (currentRoom.kind !== 'dorm-corridor') {
        targetDormFloor = 1;
      }
    }
    const resolution = resolvePortalTransition(
      { destinationMap: targetMapId, destinationSpawn: targetSpawnName },
      Object.keys(mapSources),
      destinations,
    );
    if (!resolution.ok) {
      callbacks.onNotice?.(resolution.fallbackMessage);
      return false;
    }
    let nextMap: GameMap;
    try {
      nextMap = loadMap(resolution.destinationMap);
    } catch {
      callbacks.onNotice?.('Không thể tải phòng này; bạn được giữ an toàn tại vị trí hiện tại.');
      return false;
    }
    const blocked = () => {
      callbacks.onNotice?.('Đi qua sân chung hoặc cầu nối ở tầng 2 để đổi tòa KTX.');
      return false;
    };
    if (resolution.room.kind === 'dorm-corridor') {
      nextMap = dormCorridorForFloor(nextMap, targetDormFloor);
      const spawn = getLayer(nextMap, 'Spawns').objects?.find(item => item.name === resolution.destinationSpawn);
      if (!spawn || (currentRoom.kind === 'dorm-corridor' && !canMoveBetweenDormSpawns(
        dormPosition().x, currentDormFloor, spawn.x, targetDormFloor,
      ))) return blocked();
      currentDormFloor = targetDormFloor;
    }
    if (currentRoom.kind === 'dorm-corridor' && resolution.room.kind === 'community' &&
        dormSection(dormPosition().x) === 'female') return blocked();
    if (resolution.room.kind === 'dorm-room') {
      const door = resolveDormDoor(nextContext?.doorId ?? '', currentDormFloor);
      if (currentRoom.kind !== 'dorm-corridor' || !door || !getLayer(map, 'Portals').objects?.some(portal =>
        portal.name === door.doorId && canMoveBetweenDormSpawns(
          dormPosition().x, currentDormFloor, portal.x + portal.width / 2, currentDormFloor,
        ),
      )) return blocked();
    }
    if (resolution.room.kind === 'community') currentDormFloor = 1;
    if (nextContext?.floor) currentFloor = nextContext.floor;
    if (nextContext?.slot) currentSlot = nextContext.slot;
    if (nextContext && 'doorId' in nextContext) currentDoorId = nextContext.doorId;
    else if (
      resolution.destinationMap === 'room-corridor' ||
      resolution.destinationMap === 'room-dorm-corridor' ||
      resolution.destinationMap === 'campus-cvp' ||
      resolution.destinationMap === 'room-lobby'
    ) {
      currentDoorId = undefined;
    }
    if (resolution.destinationMap === 'room-library') currentFloor = 2;
    if (resolution.destinationMap === 'room-lobby') currentFloor = 1;
    let parkNotice: string | null = null;
    if (activeVehicle && !isDrivableMap(resolution.destinationMap)) {
      sceneHandle?.parkActiveOnCurrentMap();
      activeVehicle = null;
      vehicleVelocity = { x: 0, y: 0 };
      emitVehicle(null);
      parkNotice = 'Đã đỗ xe gọn gàng trước khi vào tòa nhà.';
    }
    callbacks.onNotice?.(parkNotice);
    currentMapId = resolution.destinationMap;
    currentSpawnName = resolution.destinationSpawn;
    currentRoom = resolution.room;
    map = nextMap;
    sittingSeat = null;
    standReturnPos = null;
    nearestPrompt = null;
    nearestVehicle = null;
    nearestNpc = null;
    nearestSport = null;
    emitInteraction(null);
    clearInput();
    callbacks.onLandmark?.(null);
    callbacks.onRoomChange?.(currentRoom, {
      floor: currentFloor,
      slot: currentSlot,
      doorId: currentDoorId,
      dormFloor: currentDormFloor,
    });
    sceneHandle?.reloadMap();
    return true;
  }

  function setFloor(floor: FloorNumber) {
    if (destroyed || failed) return;
    if (isMultiplayer) {
      if (nearestPrompt?.kind === 'portal' && nearestPrompt.isStairs) {
        multiplayer?.interact({ portal: nearestPrompt.id, floor });
      }
      return;
    }
    currentFloor = floor;
    callbacks.onNotice?.(null);
    callbacks.onRoomChange?.(currentRoom, {
      floor: currentFloor,
      slot: currentSlot,
      doorId: currentDoorId,
      dormFloor: currentDormFloor,
    });
    sceneHandle?.refreshSignage();
    sceneHandle?.refreshInteraction();
  }

  function setDormFloor(dormFloor: DormFloorNumber) {
    if (destroyed || failed || isMultiplayer || currentRoom.kind !== 'dorm-corridor' || dormFloor === currentDormFloor) return;
    const section = dormSection(dormPosition().x);
    if (dormFloor === 1 && section !== 'female') {
      enterRoom('room-community', 'from-dorm');
      return;
    }
    const stairs = section === 'female' ? 'c1' : section;
    enterRoom('room-dorm-corridor', `from-stairs-${stairs}`, { dormFloor });
  }

  function setClassSlot(slot: ClassSlotNumber) {
    if (destroyed || failed || isMultiplayer) return;
    currentSlot = slot;
    currentDoorId = `door-a${slot}`;
    callbacks.onNotice?.(null);
    callbacks.onRoomChange?.(currentRoom, {
      floor: currentFloor,
      slot: currentSlot,
      doorId: currentDoorId,
      dormFloor: currentDormFloor,
    });
    sceneHandle?.refreshSignage();
    sceneHandle?.refreshInteraction();
  }

  function openNpcDialogue(npc: NpcInstance) {
    clearInput();
    callbacks.onNpcDialogue?.({
      npcId: npc.id,
      name: !showPrivateAreas ? (npc.role === 'guard' ? 'Bảo vệ hư cấu' : 'Giáo viên hư cấu') : npc.name,
      roleTitle: !showPrivateAreas ? 'Nhân vật mô phỏng' : npc.roleTitle,
      role: npc.role,
      lines: !showPrivateAreas
        ? ['Chào bạn! Hãy đi theo biển chỉ dẫn để khám phá các khu mô phỏng đang mở.']
        : npc.lines,
      ...(showPrivateAreas ? { rewardItemId: npc.rewardItemId } : {}),
    });
  }

  function triggerInteract() {
    if (destroyed || failed || !active) return;
    if (isMultiplayer) {
      const snapshot = multiplayer?.snapshot;
      const self = snapshot?.players.find(player => player.id === snapshot.selfId);
      if (!self) return;
      if (self?.seated) {
        multiplayer?.interact({ stand: true });
      } else if (nearestPrompt?.kind === 'seat') {
        clearInput();
        multiplayer?.interact({ seat: nearestPrompt.id });
      } else if (nearestPrompt?.kind === 'portal') {
        clearInput();
        if (nearestPrompt.isStairs) {
          callbacks.onStairsOpen?.(currentRoom, { floor: currentFloor, slot: currentSlot });
        } else multiplayer?.interact({ portal: nearestPrompt.id });
      } else if (nearestSport) {
        clearInput();
        callbacks.onSportOpen?.(nearestSport);
      } else if (nearestNpc) {
        openNpcDialogue(nearestNpc);
      }
      return;
    }
    if (sittingSeat) {
      sceneHandle?.standUp();
      return;
    }
    if (!nearestPrompt) {
      if (!activeVehicle && nearestVehicle) {
        sceneHandle?.mountParked(nearestVehicle);
        return;
      }
      if (!activeVehicle && nearestNpc) {
        openNpcDialogue(nearestNpc);
        return;
      }
      if (!activeVehicle && nearestSport) {
        clearInput();
        callbacks.onSportOpen?.(nearestSport);
      }
      return;
    }
    if (nearestPrompt.kind === 'seat') {
      if (activeVehicle) return;
      sceneHandle?.sitOn({ name: nearestPrompt.id, x: nearestPrompt.x, y: nearestPrompt.y });
      return;
    }
    if (nearestPrompt.kind === 'portal') {
      const pid = nearestPrompt.id;
      if (isStairPortal(pid)) {
        if (callbacks.onStairsOpen) {
          clearInput();
          callbacks.onStairsOpen(currentRoom, {
            floor: currentFloor,
            slot: currentSlot,
            doorId: currentDoorId,
            dormFloor: currentDormFloor,
          });
          return;
        }
        if (pid.startsWith('dorm-stairs-')) {
          const nextDorm = currentDormFloor < 4 ? ((currentDormFloor + 1) as DormFloorNumber) : 1;
          setDormFloor(nextDorm);
          return;
        }
        const nextFloor = currentFloor < 3 ? ((currentFloor + 1) as FloorNumber) : 1;
        enterRoom('room-corridor', 'from-stairs', { floor: nextFloor });
        return;
      }
      const resolvedDorm = resolveDormDoor(pid, currentDormFloor);
      if (resolvedDorm) {
        enterRoom('room-dorm-room', 'from-dorm-corridor', {
          dormFloor: currentDormFloor,
          doorId: resolvedDorm.doorId,
        });
        return;
      }
      if (pid === 'to-corridor-west') {
        enterRoom('room-corridor', 'from-lobby-west', { floor: 1 });
        return;
      }
      if (pid === 'to-corridor-east') {
        enterRoom('room-corridor', 'from-lobby', { floor: 1 });
        return;
      }
      if (pid === 'lobby-to-library') {
        enterRoom('room-library', 'from-lobby', { floor: 2 });
        return;
      }
      const resolvedDoor = resolveCorridorDoor(pid, currentFloor);
      if (resolvedDoor) {
        enterRoom(resolvedDoor.targetMap, 'from-corridor', {
          floor: currentFloor,
          slot: resolvedDoor.classSlot ?? currentSlot,
          doorId: resolvedDoor.doorId,
        });
        return;
      }
      if (pid === 'exit-corridor-front' || pid === 'exit-corridor-rear') {
        const returnSpawn = currentDoorId
          ? `return-${currentDoorId}`
          : currentRoom.kind === 'computer-lab'
            ? 'return-door-bridge-it'
            : currentRoom.kind === 'science-lab'
              ? 'return-door-lab-ly1'
              : currentRoom.kind === 'lounge'
                ? 'return-door-w3-s2'
                : `return-door-a${currentSlot}`;
        enterRoom('room-corridor', returnSpawn, { floor: currentFloor, slot: currentSlot, doorId: undefined });
        return;
      }
      if (pid === 'corridor-to-library') {
        enterRoom('room-library', 'from-corridor', { floor: 2 });
        return;
      }
      if (pid === 'exit-corridor') {
        enterRoom('room-corridor', 'from-library', { floor: 2 });
        return;
      }
      if (pid === 'exit-lobby') {
        enterRoom('room-lobby', 'from-library', { floor: 1 });
        return;
      }
      enterRoom(nearestPrompt.destinationMap, nearestPrompt.destinationSpawn);
    }
  }

  const keyDown = (event: KeyboardEvent) => {
    const key = event.key.toLowerCase();
    if (!active || isEditable(event.target)) return;
    if (key === 'e' && !event.repeat) {
      event.preventDefault();
      triggerInteract();
      return;
    }
    if (key === 'f' && !event.repeat && activeVehicle) {
      event.preventDefault();
      sceneHandle?.dismount();
      return;
    }
    if (!movementKeys.has(key)) return;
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

  const getLayer = (targetMap: GameMap, name: string): MapLayer => {
    const result = targetMap.layers.find(item => item.name === name);
    if (!result) throw new Error(`Missing validated layer ${name}`);
    return result;
  };

  let previousLandmark: string | null = null;
  let notifiedInitialReady = false;

  class Boot extends Phaser.Scene {
    constructor() { super('Boot'); }
    create() { this.scene.start('Preload'); }
  }
  class Preload extends Phaser.Scene {
    constructor() { super('Preload'); }
    preload() {
      this.load.on('loaderror', (file: { key: string }) => fail(new Error(`Failed to load map asset: ${file.key}`)));
      const textures = this.textures as { exists?: (key: string) => boolean } | undefined;
      for (const tileset of map.tilesets) {
        if (textures?.exists?.(tileset.image)) continue;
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
      const textures = this.textures as { exists?: (key: string) => boolean } | undefined;
      if (!textures?.exists?.(avatarTextureKey('down'))) {
        createChibiPlayerTextures(this, callbacks.playerAppearance);
      }
      createVehicleTextures(this, callbacks.playerAppearance);
      createNpcTextures(this);
      this.scene.start('Campus');
    }
  }
  class Campus extends Phaser.Scene {
    private player: Phaser.GameObjects.Image | undefined;
    private playerShadow: Phaser.GameObjects.Image | undefined;
    private nameplate: Phaser.GameObjects.Text | undefined;
    private moveMarker: Phaser.GameObjects.Graphics | undefined;
    private sportMarkerFx: Phaser.GameObjects.Graphics | undefined;
    private atmosphere: AtmosphereHandle | undefined;
    private atmosphereElapsedMs = 0;
    private signage: InteriorSignageHandle | undefined;
    private interiorFestival: ((season: SeasonThemeId) => void) | undefined;
    private world = { x: 0, y: 0, width: map.width * 32, height: map.height * 32 };
    private grid = createCollisionGrid(this.world, getLayer(map, 'Collision').objects ?? []);
    private portals: PortalMetadata[] = [];
    private seats: SeatPoint[] = [];
    private markers: MapObject[] = [];
    private parkedSprites: Phaser.GameObjects.Image[] = [];
    private npcs: NpcInstance[] = [];
    private npcNodes: Array<{ sprite: Phaser.GameObjects.Image; label?: Phaser.GameObjects.Text }> = [];
    private sportPoints: SportActivityPoint[] = [];
    private position: Vector = { x: 0, y: 0 };
    private direction: AvatarDirection = 'down';
    private elevation: ElevationLevel = 'ground';
    private activeBridge: BridgeOverpass | null = null;
    private walkCycleMs = 0;
    private movePath: Vector[] = [];
    private moveMarkerPos: Vector | null = null;
    private stallMs = 0;
    private pointerHeld = false;
    private lastDragPathMs = 0;
    private multiplayerAvatars: MultiplayerAvatars | undefined;
    private onlineId: string | undefined;
    constructor() { super('Campus'); }
    create() {
      try { this.createWorld(); } catch (error) { fail(error); }
    }
    private currentParkedVehicles(): ParkedVehicle[] {
      return parkedByMap.get(currentMapId) ?? [];
    }
    private syncParkedVehicleSprites() {
      for (const sprite of this.parkedSprites) {
        const s = sprite as { destroy?: () => void };
        if (typeof s.destroy === 'function') s.destroy();
      }
      this.parkedSprites = [];
      for (const vehicle of this.currentParkedVehicles()) {
        const sprite = this.add
          .image(vehicle.x, vehicle.y, vehicleTextureKey(vehicle.id, false, vehicle.direction))
          .setOrigin(0.5, 0.85)
          .setDepth(vehicle.y);
        this.parkedSprites.push(sprite);
      }
    }
    private applyPlayerVisual(frame: number, position = this.position) {
      if (!this.player) return;
      const shadow = this.playerShadow as (Phaser.GameObjects.Image & { setVisible?: (v: boolean) => void }) | undefined;
      const onBridge = this.elevation === 'bridge';
      const baseDepth = onBridge ? this.world.height + 3 : position.y;
      if (activeVehicle) {
        if (typeof shadow?.setVisible === 'function') shadow.setVisible(false);
        const plateOffset = activeVehicle.kind === 'car' ? 42 : 44;
        this.nameplate?.setPosition(position.x, position.y - plateOffset);
        this.player
          .setOrigin(0.5, 0.85)
          .setPosition(position.x, position.y)
          .setDepth(baseDepth)
          .setTexture(vehicleTextureKey(activeVehicle.id, true, this.direction));
      } else {
        if (typeof shadow?.setVisible === 'function') shadow.setVisible(true);
        this.playerShadow?.setPosition(position.x, position.y - 1).setDepth(onBridge ? this.world.height + 2.5 : -0.35);
        this.nameplate?.setPosition(position.x, position.y - 40);
        this.player
          .setOrigin(AVATAR_ORIGIN.x, AVATAR_ORIGIN.y)
          .setPosition(position.x, position.y)
          .setDepth(baseDepth)
          .setTexture(avatarTextureKey(this.direction, frame));
      }
    }
    private clearMovePath() {
      this.movePath = [];
      this.moveMarkerPos = null;
      this.stallMs = 0;
      this.pointerHeld = false;
      this.moveMarker?.clear();
    }
    private setMoveTarget(worldPoint: Vector) {
      if (!active || destroyed || failed) return;
      if (isMultiplayer && multiplayer?.snapshot?.mapId !== currentMapId) return;
      if (sittingSeat) {
        sceneHandle?.standUp();
      }
      const computed = findPath(this.position, worldPoint, this.grid);
      if (computed.length === 0) {
        this.clearMovePath();
        return;
      }
      this.movePath = computed;
      this.moveMarkerPos = computed[computed.length - 1] ?? null;
      this.stallMs = 0;
    }
    private drawMoveMarker(time: number) {
      if (!this.moveMarker) return;
      this.moveMarker.clear();
      if (!this.moveMarkerPos) return;
      const pulse = callbacks.reducedMotion ? 0 : Math.sin(time / 150) * 1.6;
      const rx = 8.5 + pulse;
      const ry = 5 + pulse * 0.6;
      this.moveMarker.fillStyle(0xf5c451, 0.24);
      this.moveMarker.fillEllipse(this.moveMarkerPos.x, this.moveMarkerPos.y - 3, rx * 2, ry * 2);
      this.moveMarker.lineStyle(1.4, 0xf5c451, 0.92);
      this.moveMarker.strokeEllipse(this.moveMarkerPos.x, this.moveMarkerPos.y - 3, rx * 2, ry * 2);
    }
    private updateLandmark(position: Vector) {
      const notifyLandmark = callbacks.onLandmark;
      if (!notifyLandmark) return;
      if (currentRoom.kind !== 'exterior') {
        if (previousLandmark !== null) {
          previousLandmark = null;
          notifyLandmark(null);
        }
        return;
      }
      let nearest: string | null = null;
      let distanceSquared = 80 ** 2;
      for (const marker of this.markers) {
        if (marker.name.startsWith('seat-') || marker.name.startsWith('vehicle-')) continue;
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
    private updateInteraction(position: Vector) {
      if (isMultiplayer) {
        const snapshot = multiplayer?.snapshot;
        nearestSport = null;
        nearestNpc = null;
        if (snapshot?.players.some(player => player.id === snapshot.selfId && player.seated)) {
          nearestPrompt = null;
          emitInteraction({ kind: 'stand', id: 'seat', actionLabel: 'Đứng dậy' });
          return;
        }
        nearestPrompt = findNearestInteraction(position, this.portals, this.seats, currentFloor, MULTIPLAYER_PORTAL_PADDING);
        if (nearestPrompt) {
          const actionLabel = nearestPrompt.id === 'portal-community' ? 'Vào Nhà ăn mẫu' : nearestPrompt.actionLabel;
          emitInteraction({ kind: nearestPrompt.kind, id: nearestPrompt.id, actionLabel });
          return;
        }
        nearestSport = findNearestSportActivity(position, currentMapId);
        if (nearestSport) {
          emitInteraction({ kind: 'sport', id: nearestSport.id, actionLabel: 'Tập cá nhân · ' + nearestSport.title });
          return;
        }
        nearestNpc = findNearestNpc(position, this.npcs, 52);
        emitInteraction(nearestNpc && { kind: 'npc', id: nearestNpc.id, actionLabel: 'Trò chuyện với nhân vật hư cấu' });
        return;
      }
      if (sittingSeat) {
        nearestPrompt = null;
        nearestVehicle = null;
        nearestNpc = null;
        nearestSport = null;
        emitInteraction({ kind: 'stand', id: sittingSeat.name, actionLabel: 'Đứng dậy' });
        return;
      }
      nearestPrompt = findNearestInteraction(
        position,
        this.portals,
        activeVehicle ? [] : this.seats,
        currentFloor,
        activeVehicle ? 28 : 22,
        30,
        currentDormFloor,
      );
      if (nearestPrompt) {
        nearestVehicle = null;
        nearestNpc = null;
        nearestSport = null;
        emitInteraction({
          kind: nearestPrompt.kind,
          id: nearestPrompt.id,
          actionLabel: nearestPrompt.actionLabel,
        });
        return;
      }
      if (!activeVehicle) {
        nearestVehicle = findNearestParkedVehicle(position, this.currentParkedVehicles(), 48);
        if (nearestVehicle) {
          nearestNpc = null;
          nearestSport = null;
          emitInteraction({
            kind: 'vehicle',
            id: nearestVehicle.id,
            actionLabel: `Lái ${nearestVehicle.spec.label}`,
          });
          return;
        }
        nearestNpc = findNearestNpc(position, this.npcs, 52);
        if (nearestNpc) {
          nearestSport = null;
          emitInteraction({
            kind: 'npc',
            id: nearestNpc.id,
            actionLabel: `Nói chuyện · ${nearestNpc.name}`,
          });
          return;
        }
        nearestSport = findNearestSportActivity(position, currentMapId);
        if (nearestSport) {
          emitInteraction({
            kind: 'sport',
            id: nearestSport.id,
            actionLabel: `${nearestSport.icon} ${nearestSport.actionLabel}`,
          });
          return;
        }
      } else {
        nearestVehicle = null;
        nearestNpc = null;
        nearestSport = null;
      }
      emitInteraction(null);
    }
    private createWorld() {
      const activeMap = map;
      this.world = { x: 0, y: 0, width: activeMap.width * 32, height: activeMap.height * 32 };
      this.grid = createCollisionGrid(this.world, getLayer(activeMap, 'Collision').objects ?? []);
      this.portals = extractPortals(getLayer(activeMap, 'Portals').objects);
      if (isMultiplayer && isMultiplayerMapId(currentMapId)) {
        const onlineMapId = currentMapId;
        this.portals = this.portals.filter(portal => isOpenMultiplayerPortal(onlineMapId, portal.name));
      }
      const interactionObjects = getLayer(activeMap, 'Interactions').objects ?? [];
      this.seats = extractSeats(interactionObjects);
      this.markers = interactionObjects;
      if (!parkedByMap.has(currentMapId)) {
        const mapVehicles = extractVehicles(interactionObjects);
        if (mapVehicles.length > 0) {
          parkedByMap.set(currentMapId, mapVehicles);
        }
      }
      previousLandmark = null;

      const spawns = getLayer(activeMap, 'Spawns').objects ?? [];
      const spawn = spawns.find(item => item.name === currentSpawnName) ?? spawns.find(item => item.name === 'default');
      if (!spawn) throw new Error('Missing validated default spawn');
      this.position = { x: spawn.x, y: spawn.y };
      this.direction = currentRoom.kind === 'exterior' ? 'down' : 'up';
      this.elevation = 'ground';
      this.activeBridge = null;
      this.walkCycleMs = 0;

      const renderTile = (gid: number, x: number, y: number, width: number, height: number, depth: number, originY: number) => {
        const tileset = activeMap.tilesets.find(item => gid >= item.firstgid && gid < item.firstgid + item.tilecount);
        if (!tileset) throw new Error(`Unknown tile ${gid}`);
        this.add.image(x, y, tileset.image, gid - tileset.firstgid).setOrigin(0, originY).setDisplaySize(width, height).setDepth(depth);
      };
      for (const [name, depth] of [['Ground', -2], ['Paths', -1], ['Foreground', this.world.height + 1]] as const) {
        getLayer(activeMap, name).data?.forEach((gid, index) => {
          if (gid) renderTile(gid, (index % activeMap.width) * 32, Math.floor(index / activeMap.width) * 32, 32, 32, depth, 0);
        });
      }
      if (currentRoom.kind === 'exterior') {
        const entrance = currentMapId === 'campus-cvp' ? spawns.find(point => point.name === 'default') : undefined;
        this.atmosphere = createCampusAtmosphere(this, activeMap, this.world, Boolean(callbacks.reducedMotion), currentSeason, entrance);
        this.signage = undefined;
        this.interiorFestival = undefined;
      } else {
        this.atmosphere = undefined;
        this.interiorFestival = createInteriorFestival(this, currentRoom.kind);
        this.interiorFestival(currentSeason);
        this.signage = createInteriorSignage(this, currentRoom.kind, currentRoom.mapId, this.world.height, {
          floor: currentFloor,
          slot: currentSlot,
          doorId: currentDoorId,
          dormFloor: currentDormFloor,
        }, !showPrivateAreas);
      }
      for (const object of getLayer(activeMap, 'Objects').objects ?? []) {
        if (object.gid) renderTile(object.gid, object.x, object.y, object.width, object.height, object.y, 1);
      }
      this.moveMarker = typeof this.add.graphics === 'function' ? this.add.graphics().setDepth(-0.36) : undefined;
      this.sportMarkerFx = typeof this.add.graphics === 'function' ? this.add.graphics().setDepth(-0.37) : undefined;
      this.clearMovePath();
      this.parkedSprites = [];
      this.syncParkedVehicleSprites();

      // Spawn permanent gate security guards & randomized strolling teachers
      this.npcs = spawnNpcsForMap(currentMapId, this.grid);
      this.npcNodes = this.npcs.map(npc => {
        const sprite = this.add
          .image(npc.x, npc.y, npcTextureKey(npc.role, npc.direction))
          .setOrigin(0.5, 1)
          .setDepth(npc.y);
        let label: Phaser.GameObjects.Text | undefined;
        if (typeof this.add.text === 'function') {
          const shortName = isMultiplayer ? (npc.role === 'guard' ? 'Bảo vệ · NPC' : 'Giáo viên · NPC')
            : npc.name.split(' (')[0] ?? npc.name;
          label = this.add.text(npc.x, npc.y - 38, shortName, {
            fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
            fontSize: '6.5px',
            fontStyle: 'bold',
            color: npc.role === 'guard' ? '#fde68a' : '#e0f2fe',
            backgroundColor: npc.role === 'guard' ? '#1e3a5fd0' : '#1b4332d0',
            padding: { left: 3, right: 3, top: 1, bottom: 1 },
            resolution: 3,
          }).setOrigin(0.5, 1).setDepth(this.world.height + 3);
        }
        return { sprite, label };
      });
      this.sportPoints = getSportsActivitiesForMap(currentMapId);
      if (this.sportMarkerFx && this.sportPoints.length > 0) {
        this.sportMarkerFx.clear();
        for (const sp of this.sportPoints) {
          this.sportMarkerFx.fillStyle(0x38bdf8, 0.16);
          this.sportMarkerFx.fillEllipse(sp.x, sp.y, 44, 24);
          this.sportMarkerFx.lineStyle(1.5, 0xfde68a, 0.85);
          this.sportMarkerFx.strokeEllipse(sp.x, sp.y, 44, 24);
        }
      }

      this.playerShadow = this.add.image(this.position.x, this.position.y - 1, 'player-shadow').setOrigin(0.5, 0.5).setDepth(-0.35);
      this.player = this.add
        .image(this.position.x, this.position.y, avatarTextureKey(this.direction))
        .setOrigin(AVATAR_ORIGIN.x, AVATAR_ORIGIN.y);
      this.nameplate = undefined;
      if (isMultiplayer) {
        this.onlineId = undefined;
        this.player.setVisible(false);
        this.playerShadow.setVisible(false);
        const avatars = new MultiplayerAvatars(this, this.world.height + 4);
        this.multiplayerAvatars = avatars;
        this.events.once('shutdown', () => avatars.clear());
      } else if (callbacks.guestName && typeof this.add.text === 'function') {
        const alias = callbacks.guestName.trim().slice(0, 18);
        if (alias) {
          this.nameplate = createAvatarNameplate(this, this.position, alias, this.world.height + 4);
        }
      }
      if (activeVehicle) {
        this.applyPlayerVisual(0);
      }
      const cameraLerp = callbacks.reducedMotion ? 1 : 0.12;
      camera = this.cameras.main;
      const isInterior = currentRoom.kind !== 'exterior';
      if (typeof camera.setBackgroundColor === 'function') {
        camera.setBackgroundColor(currentRoom.backgroundColor);
      }
      const zoom = cameraZoom(container.clientWidth, container.clientHeight, isInterior);
      const padX = isInterior ? Math.max(0, (container.clientWidth / zoom - this.world.width) / 2) : 0;
      const padY = isInterior ? Math.max(0, (container.clientHeight / zoom - this.world.height) / 2) : 0;
      camera.setZoom(zoom);
      camera
        .setBounds(padX ? -padX : 0, padY ? -padY : 0, this.world.width + padX * 2, this.world.height + padY * 2)
        .startFollow(this.player, true, cameraLerp, cameraLerp);

      const inputPlugin = this.input as Phaser.Input.InputPlugin | undefined;
      if (inputPlugin && typeof inputPlugin.on === 'function') {
        const handlePointerTarget = (pointer: Phaser.Input.Pointer) => {
          if (!active || destroyed || failed || !camera) return;
          const domEvent = pointer.event as Event | undefined;
          const canvas = (this.game as { canvas?: EventTarget } | undefined)?.canvas;
          if (domEvent?.target && canvas && domEvent.target !== canvas) return;
          if (typeof MouseEvent !== 'undefined' && domEvent instanceof MouseEvent && domEvent.button !== 0) return;
          const worldPoint =
            typeof camera.getWorldPoint === 'function'
              ? camera.getWorldPoint(pointer.x, pointer.y)
              : { x: pointer.worldX, y: pointer.worldY };
          this.setMoveTarget({ x: worldPoint.x, y: worldPoint.y });
        };
        const onPointerDown = (pointer: Phaser.Input.Pointer) => {
          this.pointerHeld = true;
          this.lastDragPathMs = this.time?.now ?? 0;
          handlePointerTarget(pointer);
        };
        const onPointerMove = (pointer: Phaser.Input.Pointer) => {
          if (!this.pointerHeld || !pointer.isDown) return;
          const now = this.time?.now ?? 0;
          if (now - this.lastDragPathMs < 90) return;
          this.lastDragPathMs = now;
          handlePointerTarget(pointer);
        };
        const onPointerUp = () => {
          this.pointerHeld = false;
        };
        inputPlugin.on('pointerdown', onPointerDown);
        inputPlugin.on('pointermove', onPointerMove);
        inputPlugin.on('pointerup', onPointerUp);
        inputPlugin.on('pointerupoutside', onPointerUp);
        inputPlugin.on('gameout', onPointerUp);
        const eventsPlugin = this.events as { once?: (event: string, fn: () => void) => void } | undefined;
        eventsPlugin?.once?.('shutdown', () => {
          inputPlugin.off('pointerdown', onPointerDown);
          inputPlugin.off('pointermove', onPointerMove);
          inputPlugin.off('pointerup', onPointerUp);
          inputPlugin.off('pointerupoutside', onPointerUp);
          inputPlugin.off('gameout', onPointerUp);
        });
      }

      sceneMap = activeMap;
      sceneHandle = {
        getPosition: () => this.position,
        setSeason: (nextSeason: SeasonThemeId) => {
          this.atmosphere?.setSeason(nextSeason);
          this.interiorFestival?.(nextSeason);
        },
        reloadMap: () => {
          this.clearMovePath();
          this.scene.start('Preload');
        },
        sitOn: (seat: SeatPoint) => {
          this.clearMovePath();
          sittingSeat = seat;
          standReturnPos = { ...this.position };
          this.position = { x: seat.x, y: seat.y };
          this.direction = 'up';
          this.playerShadow?.setPosition(this.position.x, this.position.y - 1);
          this.nameplate?.setPosition(this.position.x, this.position.y - 36);
          this.player?.setPosition(this.position.x, this.position.y - 4).setDepth(this.position.y + 2).setTexture(avatarTextureKey('up'));
          this.updateInteraction(this.position);
        },
        standUp: () => {
          if (!sittingSeat) return;
          if (standReturnPos) this.position = { ...standReturnPos };
          sittingSeat = null;
          standReturnPos = null;
          this.applyPlayerVisual(0);
          this.updateInteraction(this.position);
        },
        mountParked: (vehicle: ParkedVehicle) => {
          if (activeVehicle || !isDrivableMap(currentMapId)) return;
          this.clearMovePath();
          const list = this.currentParkedVehicles().filter(item => item !== vehicle);
          parkedByMap.set(currentMapId, list);
          activeVehicle = vehicle.spec;
          vehicleVelocity = { x: 0, y: 0 };
          this.position = { x: vehicle.x, y: vehicle.y };
          this.direction = vehicle.direction;
          this.syncParkedVehicleSprites();
          this.applyPlayerVisual(0);
          emitVehicle({
            id: vehicle.spec.id,
            kind: vehicle.spec.kind,
            label: vehicle.spec.label,
            shortLabel: vehicle.spec.shortLabel,
            speedKmh: 0,
          });
          callbacks.onNotice?.(null);
          this.updateInteraction(this.position);
        },
        mountById: (id: VehicleVariantId) => {
          if (!isDrivableMap(currentMapId)) return;
          const spec = getVehicleSpec(id);
          if (!spec) return;
          if (activeVehicle) {
            sceneHandle?.dismount();
          }
          const existing = this.currentParkedVehicles().find(item => item.id === id);
          if (existing) {
            sceneHandle?.mountParked(existing);
            return;
          }
          this.clearMovePath();
          activeVehicle = spec;
          vehicleVelocity = { x: 0, y: 0 };
          this.applyPlayerVisual(0);
          emitVehicle({
            id: spec.id,
            kind: spec.kind,
            label: spec.label,
            shortLabel: spec.shortLabel,
            speedKmh: 0,
          });
          callbacks.onNotice?.(null);
          this.updateInteraction(this.position);
        },
        dismount: () => {
          if (!activeVehicle) return;
          this.clearMovePath();
          const parked: ParkedVehicle = {
            id: activeVehicle.id,
            spec: activeVehicle,
            x: this.position.x,
            y: this.position.y,
            direction: this.direction,
          };
          const list = this.currentParkedVehicles().filter(item => item.id !== parked.id);
          list.push(parked);
          parkedByMap.set(currentMapId, list);
          this.position = findSafeDismountPosition(this.position, this.direction, this.grid);
          activeVehicle = null;
          vehicleVelocity = { x: 0, y: 0 };
          this.syncParkedVehicleSprites();
          this.applyPlayerVisual(0);
          emitVehicle(null);
          this.updateLandmark(this.position);
          this.updateInteraction(this.position);
        },
        parkActiveOnCurrentMap: () => {
          if (!activeVehicle || !isDrivableMap(currentMapId)) return;
          const parked: ParkedVehicle = {
            id: activeVehicle.id,
            spec: activeVehicle,
            x: this.position.x,
            y: this.position.y,
            direction: this.direction,
          };
          const list = this.currentParkedVehicles().filter(item => item.id !== parked.id);
          list.push(parked);
          parkedByMap.set(currentMapId, list);
        },
        refreshInteraction: () => {
          this.updateInteraction(this.position);
        },
        refreshSignage: () => {
          this.signage?.updateContext({
            floor: currentFloor,
            slot: currentSlot,
            doorId: currentDoorId,
            dormFloor: currentDormFloor,
          });
        },
        moveTo: (target: Vector) => {
          this.setMoveTarget(target);
        },
        clearPath: () => {
          this.clearMovePath();
        },
      };

      if (!destroyed) {
        callbacks.onRoomChange?.(currentRoom, {
          floor: currentFloor,
          slot: currentSlot,
          doorId: currentDoorId,
          dormFloor: currentDormFloor,
        });
        if (!isMultiplayer) {
          this.updateLandmark(this.position);
          this.updateInteraction(this.position);
        }
        if (!notifiedInitialReady) {
          notifiedInitialReady = true;
          callbacks.onReady();
        }
      }
    }
    private hideOnlinePlayers() {
      if (this.onlineId) clearInput();
      this.onlineId = undefined;
      this.player?.setVisible(false);
      this.playerShadow?.setVisible(false);
      this.nameplate?.setVisible(false);
      this.multiplayerAvatars?.clear();
      nearestPrompt = null;
      nearestSport = null;
      nearestNpc = null;
      emitInteraction(null);
    }

    private steeringIntent(input: Vector, delta: number): Vector {
      if (input.x || input.y) {
        if (this.movePath.length > 0) this.clearMovePath();
        return input;
      }
      let waypoint = this.movePath[0];
      while (waypoint && Math.hypot(waypoint.x - this.position.x, waypoint.y - this.position.y) < 5) {
        this.movePath.shift();
        waypoint = this.movePath[0];
      }
      if (!waypoint || this.stallMs > 450) {
        if (this.moveMarkerPos) this.clearMovePath();
        return { x: 0, y: 0 };
      }
      const dx = waypoint.x - this.position.x;
      const dy = waypoint.y - this.position.y;
      const speedScale = Math.max(16, Math.hypot(dx, dy));
      this.stallMs += delta;
      return { x: dx / speedScale, y: dy / speedScale };
    }

    private updateOnline(time: number, delta: number, input: Vector) {
      const snapshot = multiplayer?.snapshot;
      const self = snapshot?.players.find(player => player.id === snapshot.selfId);
      if (!snapshot || !self) {
        this.hideOnlinePlayers();
        return;
      }
      const floor = snapshot.floor ?? (snapshot.mapId === 'room-library' ? 2 : 1);
      if (snapshot.mapId !== currentMapId || floor !== currentFloor || snapshot.doorId !== currentDoorId) {
        this.hideOnlinePlayers();
        try {
          if (snapshot.mapId !== currentMapId) map = loadMap(snapshot.mapId);
        } catch (error) {
          fail(error);
          return;
        }
        currentMapId = snapshot.mapId;
        currentFloor = floor;
        currentDoorId = snapshot.doorId;
        currentSlot = currentDoorId ? resolveCorridorDoor(currentDoorId, floor)?.classSlot ?? 1 : 1;
        nearestPrompt = null;
        emitInteraction(null);
        currentRoom = getRoomDefinition(currentMapId);
        if (currentRoom.kind === 'community') {
          currentRoom = { ...currentRoom, title: 'Nhà ăn mẫu', genericLabel: 'Nhà ăn mô phỏng · Chỉ mở lối ra sân' };
        }
        callbacks.onLandmark?.(null);
        sceneHandle?.reloadMap();
        return;
      }
      if (sceneMap !== map || !this.player) return;

      const newlyJoined = this.onlineId !== self.id;
      if (newlyJoined) {
        this.onlineId = self.id;
        this.nameplate?.destroy();
        this.nameplate = createAvatarNameplate(this, self, self.alias, this.world.height + 4);
      }
      if (this.position.x !== self.x || this.position.y !== self.y) this.stallMs = 0;
      this.position = { x: self.x, y: self.y };
      this.direction = self.direction;
      const intent = active ? this.steeringIntent(input, delta) : { x: 0, y: 0 };
      if (active) multiplayer?.sendInput(intent);
      this.player.setVisible(true);
      this.walkCycleMs = self.moving ? this.walkCycleMs + delta : 0;
      const frame = Math.floor(this.walkCycleMs / 115) % AVATAR_WALK_FRAME_COUNT;
      const snap = newlyJoined || Boolean(callbacks.reducedMotion);
      const target = snap ? self : onlineVisualTarget(self, intent, this.grid);
      const position = interpolateAvatar(this.player, target, delta, snap);
      this.applyPlayerVisual(frame, position);
      this.multiplayerAvatars?.update(snapshot.players, self.id, delta, Boolean(callbacks.reducedMotion), position);
      this.drawMoveMarker(time);
      this.updateLandmark(this.position);
      this.updateInteraction(this.position);
    }

    update(time: number, delta: number) {
      if (!this.player || (!active && !isMultiplayer)) return;
      if (this.atmosphere) {
        if (isMultiplayer) {
          // Decorative graphics are rebuilt on each update; keep them off the avatar's frame budget.
          this.atmosphereElapsedMs += delta;
          if (this.atmosphereElapsedMs >= 40) {
            this.atmosphere.update(time, this.atmosphereElapsedMs);
            this.atmosphereElapsedMs = 0;
          }
        } else this.atmosphere.update(time, delta);
      }
      if (this.npcs.length > 0) {
        updateNpcs(this.npcs, this.position, delta, this.grid, Boolean(callbacks.reducedMotion));
        this.npcs.forEach((npc, idx) => {
          const node = this.npcNodes[idx];
          if (!node) return;
          node.sprite.setPosition(npc.x, npc.y).setDepth(npc.y).setTexture(npcTextureKey(npc.role, npc.direction));
          node.label?.setPosition(npc.x, npc.y - 38);
        });
      }
      const seconds = Math.min(delta, 250) / 1000;
      const keyboard = { x: Number(keys.has('d') || keys.has('arrowright')) - Number(keys.has('a') || keys.has('arrowleft')), y: Number(keys.has('s') || keys.has('arrowdown')) - Number(keys.has('w') || keys.has('arrowup')) };
      const input = normalize({ x: keyboard.x + touch.x, y: keyboard.y + touch.y });
      if (isMultiplayer) {
        this.updateOnline(time, delta, input);
        return;
      }
      const hasManualInput = Boolean(input.x || input.y);
      if (hasManualInput && (this.movePath.length > 0 || this.moveMarkerPos)) {
        this.clearMovePath();
      }
      if (sittingSeat) {
        if (hasManualInput || this.movePath.length > 0) {
          sceneHandle?.standUp();
        } else {
          return;
        }
      }
      let moving = false;
      if (activeVehicle) {
        let driveInput: Vector = { x: 0, y: 0 };
        if (hasManualInput) {
          driveInput = input;
        } else if (this.movePath.length > 0) {
          const waypoint = this.movePath[0];
          if (waypoint) {
            const dx = waypoint.x - this.position.x;
            const dy = waypoint.y - this.position.y;
            const dist = Math.hypot(dx, dy);
            if (dist <= 10) {
              this.movePath.shift();
              this.stallMs = 0;
              if (this.movePath.length === 0) {
                this.moveMarkerPos = null;
                this.moveMarker?.clear();
              }
            } else {
              driveInput = { x: dx / dist, y: dy / dist };
            }
          }
        }
        const drive = stepVehicleDrive(this.position, vehicleVelocity, driveInput, seconds, activeVehicle, this.grid);
        const movedDist = Math.hypot(drive.position.x - this.position.x, drive.position.y - this.position.y);
        vehicleVelocity = drive.velocity;
        if (driveInput.x || driveInput.y) {
          if (Math.abs(driveInput.x) > Math.abs(driveInput.y)) this.direction = driveInput.x < 0 ? 'left' : 'right';
          else this.direction = driveInput.y < 0 ? 'up' : 'down';
        }
        this.position = drive.position;
        moving = drive.moving;
        if (!hasManualInput && this.movePath.length > 0) {
          if (movedDist < 0.25) {
            this.stallMs += delta;
            if (this.stallMs > 260) {
              this.clearMovePath();
              vehicleVelocity = { x: 0, y: 0 };
            }
          } else {
            this.stallMs = 0;
          }
        }
        if (movedDist > 0.01) {
          this.updateLandmark(this.position);
          this.updateInteraction(this.position);
        }
        emitVehicle({
          id: activeVehicle.id,
          kind: activeVehicle.kind,
          label: activeVehicle.label,
          shortLabel: activeVehicle.shortLabel,
          speedKmh: drive.speedKmh,
        });
      } else if (hasManualInput) {
        if (Math.abs(input.x) > Math.abs(input.y)) this.direction = input.x < 0 ? 'left' : 'right';
        else this.direction = input.y < 0 ? 'up' : 'down';
        const vel = { x: input.x * 125, y: input.y * 125 };
        const nextPos =
          this.elevation === 'bridge' && this.activeBridge
            ? moveOnBridgeDeck(this.position, vel, seconds, this.activeBridge)
            : moveWithCollision(this.position, vel, seconds, this.grid);
        this.position = nextPos;
        const elev = resolveBridgeElevation(this.position, this.elevation, currentMapId);
        this.elevation = elev.elevation;
        this.activeBridge = elev.bridge;
        this.updateLandmark(this.position);
        this.updateInteraction(this.position);
        moving = true;
      } else if (this.movePath.length > 0) {
        const waypoint = this.movePath[0];
        if (waypoint) {
          const step =
            this.elevation === 'bridge' && this.activeBridge
              ? (() => {
                  const dx = waypoint.x - this.position.x;
                  const dy = waypoint.y - this.position.y;
                  const d = Math.hypot(dx, dy);
                  if (d <= 4) return { position: this.position, direction: { x: 0, y: 0 }, arrived: true };
                  const dir = { x: dx / d, y: dy / d };
                  const pos = moveOnBridgeDeck(this.position, { x: dir.x * 125, y: dir.y * 125 }, seconds, this.activeBridge);
                  return { position: pos, direction: dir, arrived: Math.hypot(waypoint.x - pos.x, waypoint.y - pos.y) <= 4 };
                })()
              : stepTowardTarget(this.position, waypoint, 125, seconds, this.grid);
          const movedDist = Math.hypot(step.position.x - this.position.x, step.position.y - this.position.y);
          if (step.direction.x || step.direction.y) {
            if (Math.abs(step.direction.x) > Math.abs(step.direction.y)) this.direction = step.direction.x < 0 ? 'left' : 'right';
            else this.direction = step.direction.y < 0 ? 'up' : 'down';
          }
          this.position = step.position;
          const elev = resolveBridgeElevation(this.position, this.elevation, currentMapId);
          this.elevation = elev.elevation;
          this.activeBridge = elev.bridge;
          this.updateLandmark(this.position);
          this.updateInteraction(this.position);
          moving = movedDist > 0.05;
          if (step.arrived) {
            this.movePath.shift();
            this.stallMs = 0;
            if (this.movePath.length === 0) {
              this.moveMarkerPos = null;
              this.moveMarker?.clear();
            }
          } else if (movedDist < 0.25) {
            this.stallMs += delta;
            if (this.stallMs > 200) {
              this.clearMovePath();
              moving = false;
            }
          } else {
            this.stallMs = 0;
          }
        }
      }
      this.drawMoveMarker(time);
      this.walkCycleMs = moving ? this.walkCycleMs + delta : 0;
      const frame = moving ? Math.floor(this.walkCycleMs / 115) % AVATAR_WALK_FRAME_COUNT : 0;
      this.applyPlayerVisual(frame);
    }
  }
  let game: Phaser.Game;
  try {
    game = new Phaser.Game({ type: Phaser.AUTO, parent: container, backgroundColor: currentRoom.backgroundColor, pixelArt: true, roundPixels: true, scale: { mode: Phaser.Scale.RESIZE, width: Math.max(1, container.clientWidth), height: Math.max(1, container.clientHeight) }, scene: [Boot, Preload, Campus], audio: { noAudio: true } });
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
      const isInterior = currentRoom.kind !== 'exterior';
      const zoom = cameraZoom(container.clientWidth, container.clientHeight, isInterior);
      camera?.setZoom(zoom);
      if (camera) {
        const w = map.width * 32;
        const h = map.height * 32;
        const padX = isInterior ? Math.max(0, (container.clientWidth / zoom - w) / 2) : 0;
        const padY = isInterior ? Math.max(0, (container.clientHeight / zoom - h) / 2) : 0;
        camera.setBounds(padX ? -padX : 0, padY ? -padY : 0, w + padX * 2, h + padY * 2);
      }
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
  if (isMultiplayer) {
    multiplayer = connectMultiplayer(callbacks.playerAppearance, status => callbacks.onMultiplayerStatus?.(status), {
      prepareMap: loadMap,
      accountId: callbacks.multiplayerAccountId,
      onRoster: callbacks.onRoomSafetyRoster,
    });
  }
  return {
    submitRoomSafety: multiplayer?.submitSafety,
    getGuestChatToken: multiplayer?.getGuestChatToken,
    getAccountChatRoomToken: multiplayer?.getAccountChatRoomToken,
    setInput(vector) {
      touch = active ? normalize(vector) : { x: 0, y: 0 };
      if (touch.x || touch.y) sceneHandle?.clearPath();
    },
    moveTo(target) {
      if (!active || destroyed || failed) return;
      sceneHandle?.moveTo(target);
    },
    setActive(value) { active = value && !failed && !destroyed; if (!active) clearInput(); },
    triggerInteract,
    dismountVehicle() {
      if (!active || destroyed || failed || isMultiplayer) return;
      sceneHandle?.dismount();
    },
    mountVehicle(id) {
      if (!active || destroyed || failed || isMultiplayer) return;
      sceneHandle?.mountById(id);
    },
    enterRoom,
    setFloor,
    setDormFloor,
    setClassSlot,
    setSeason(nextSeason: SeasonThemeId) {
      currentSeason = nextSeason;
      if (!destroyed && !failed) sceneHandle?.setSeason(nextSeason);
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      sceneHandle = null;
      clearInput();
      multiplayer?.close();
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
