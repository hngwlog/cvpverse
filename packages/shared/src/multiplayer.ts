import type { AccountProfile } from './index.js';

export const MULTIPLAYER_VERSION = 1;
export const MULTIPLAYER_SESSION_PATH = '/api/multiplayer/session';
export const MULTIPLAYER_JOIN_PATH = '/api/multiplayer/join';
export const MULTIPLAYER_CAPACITY = 12;
export const MULTIPLAYER_PORTAL_PADDING = 22;
export const MULTIPLAYER_MAPS = ['campus-cvp', 'room-lobby', 'room-corridor', 'room-library'] as const;

export type MultiplayerMapId = typeof MULTIPLAYER_MAPS[number];
export type MultiplayerAppearance = AccountProfile['appearance'];
export type MultiplayerFloor = 1 | 2 | 3;
export const MULTIPLAYER_ROOMS = {
  'campus-cvp': { mapId: 'campus-cvp', floor: 1 },
  'room-lobby': { mapId: 'room-lobby', floor: 1 },
  'room-corridor-f1': { mapId: 'room-corridor', floor: 1 },
  'room-corridor-f2': { mapId: 'room-corridor', floor: 2 },
  'room-corridor-f3': { mapId: 'room-corridor', floor: 3 },
  'room-library': { mapId: 'room-library', floor: 2 },
} as const satisfies Record<string, { mapId: MultiplayerMapId; floor: MultiplayerFloor }>;
export type MultiplayerRoomId = keyof typeof MULTIPLAYER_ROOMS;

export function isMultiplayerRoomId(value: unknown): value is MultiplayerRoomId {
  return typeof value === 'string' && Object.hasOwn(MULTIPLAYER_ROOMS, value);
}

export function isMultiplayerFloor(value: unknown): value is MultiplayerFloor {
  return value === 1 || value === 2 || value === 3;
}

export function isMultiplayerStair(name: string) {
  return /^(?:lobby-stairs-|corridor-stairs-|corridor-spiral-)/.test(name);
}

export function isOpenMultiplayerPortal(mapId: MultiplayerMapId, name: string) {
  switch (mapId) {
    case 'campus-cvp': return ['portal-lobby', 'portal-corridor', 'portal-lab'].includes(name);
    case 'room-lobby': return isMultiplayerStair(name)
      || ['exit-campus', 'lobby-to-library', 'to-corridor-west', 'to-corridor-east'].includes(name);
    case 'room-corridor': return isMultiplayerStair(name)
      || ['corridor-to-lobby', 'corridor-to-library', 'corridor-to-campus'].includes(name);
    case 'room-library': return ['exit-lobby', 'exit-corridor'].includes(name);
  }
}

export interface MovementIntent {
  seq: number;
  x: number;
  y: number;
}

export interface MultiplayerPlayer {
  id: string;
  x: number;
  y: number;
  alias: string;
  appearance: MultiplayerAppearance;
  direction: 'up' | 'down' | 'left' | 'right';
  moving: boolean;
  seated?: boolean;
}

export interface MultiplayerSnapshot {
  version: typeof MULTIPLAYER_VERSION;
  mapId: MultiplayerMapId;
  floor?: MultiplayerFloor;
  selfId: string;
  players: MultiplayerPlayer[];
}

// Only these matchmaking fields are emitted by the server. The seat ID is a
// short-lived, one-use credential and is never included in a room snapshot.
export interface MultiplayerSeatReservation {
  sessionId: string;
  room: {
    roomId: string;
    processId: string;
    name: string;
    clients: number;
    maxClients: number;
  };
}

export function isMultiplayerRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isMultiplayerMapId(value: unknown): value is MultiplayerMapId {
  return MULTIPLAYER_MAPS.some(mapId => mapId === value);
}

export function isMultiplayerAppearance(value: unknown): value is MultiplayerAppearance {
  if (!isMultiplayerRecord(value) || Object.keys(value).length !== 7) return false;
  return (value.hairStyle === 'short' || value.hairStyle === 'long')
    && (value.clothing === 'uniform' || value.clothing === 'casual')
    && (value.pants === 'navy' || value.pants === 'charcoal' || value.pants === 'pleated')
    && (value.accessory === 'none' || value.accessory === 'glasses')
    && [value.skinColor, value.hairColor, value.accentColor]
      .every(color => typeof color === 'string' && /^#[\da-f]{6}$/i.test(color));
}

export function isMultiplayerToken(value: unknown): value is string {
  return typeof value === 'string' && /^[\da-f]{64}$/.test(value);
}

export function isMovementIntent(value: unknown): value is MovementIntent {
  return isMultiplayerRecord(value) && Object.keys(value).length === 3
    && typeof value.seq === 'number' && Number.isSafeInteger(value.seq) && value.seq >= 0
    && typeof value.x === 'number' && Number.isFinite(value.x) && Math.abs(value.x) <= 1
    && typeof value.y === 'number' && Number.isFinite(value.y) && Math.abs(value.y) <= 1;
}

function isPublicId(value: unknown): value is string {
  return typeof value === 'string' && /^[\da-f]{16}$/.test(value);
}

function isPlayer(value: unknown): value is MultiplayerPlayer {
  return isMultiplayerRecord(value)
    && isPublicId(value.id)
    && typeof value.x === 'number' && Number.isFinite(value.x) && value.x >= 0
    && typeof value.y === 'number' && Number.isFinite(value.y) && value.y >= 0
    && typeof value.alias === 'string' && /^Khách [\dA-F]{8}$/.test(value.alias)
    && isMultiplayerAppearance(value.appearance)
    && (value.direction === 'up' || value.direction === 'down' || value.direction === 'left' || value.direction === 'right')
    && typeof value.moving === 'boolean'
    && (value.seated === undefined || typeof value.seated === 'boolean');
}

export function isMultiplayerSnapshot(value: unknown): value is MultiplayerSnapshot {
  if (!isMultiplayerRecord(value) || value.version !== MULTIPLAYER_VERSION || !isMultiplayerMapId(value.mapId)
    || !isPublicId(value.selfId) || !Array.isArray(value.players)
    || value.players.length > MULTIPLAYER_CAPACITY || !value.players.every(isPlayer)) return false;
  const floor = value.floor ?? (value.mapId === 'room-library' ? 2 : 1);
  if ((value.mapId === 'room-corridor' && !isMultiplayerFloor(value.floor))
    || !Object.values(MULTIPLAYER_ROOMS).some(room => room.mapId === value.mapId && room.floor === floor)) return false;
  return value.players.some(player => player.id === value.selfId);
}

function isSeatPart(value: unknown): value is string {
  return typeof value === 'string' && /^[\w-]{1,32}$/.test(value);
}

export function isMultiplayerSeatReservation(value: unknown): value is MultiplayerSeatReservation {
  return isMultiplayerRecord(value) && isSeatPart(value.sessionId) && isMultiplayerRecord(value.room)
    && isSeatPart(value.room.roomId) && isSeatPart(value.room.processId) && isMultiplayerRoomId(value.room.name)
    && typeof value.room.clients === 'number' && Number.isInteger(value.room.clients)
    && value.room.clients >= 0 && value.room.clients <= MULTIPLAYER_CAPACITY
    && value.room.maxClients === MULTIPLAYER_CAPACITY
    && !Object.hasOwn(value, 'devMode') && !Object.hasOwn(value, 'protocol')
    && !Object.hasOwn(value, 'reconnectionToken') && !Object.hasOwn(value.room, 'publicAddress');
}
