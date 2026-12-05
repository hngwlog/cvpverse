import type { AccountProfile } from './index.js';

export const MULTIPLAYER_VERSION = 1;
export const MULTIPLAYER_SESSION_PATH = '/api/multiplayer/session';
export const MULTIPLAYER_JOIN_PATH = '/api/multiplayer/join';
export const MULTIPLAYER_CAPACITY = 12;
export const MULTIPLAYER_PORTAL_PADDING = 22;
export const MULTIPLAYER_MAPS = ['campus-cvp', 'room-lobby'] as const;

export type MultiplayerMapId = typeof MULTIPLAYER_MAPS[number];
export type MultiplayerAppearance = AccountProfile['appearance'];
export const MULTIPLAYER_PORTALS: Record<MultiplayerMapId, string> = {
  'campus-cvp': 'portal-lobby',
  'room-lobby': 'exit-campus',
};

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
}

export interface MultiplayerSnapshot {
  version: typeof MULTIPLAYER_VERSION;
  mapId: MultiplayerMapId;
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
    && typeof value.moving === 'boolean';
}

export function isMultiplayerSnapshot(value: unknown): value is MultiplayerSnapshot {
  if (!isMultiplayerRecord(value) || value.version !== MULTIPLAYER_VERSION || !isMultiplayerMapId(value.mapId)
    || !isPublicId(value.selfId) || !Array.isArray(value.players)
    || value.players.length > MULTIPLAYER_CAPACITY || !value.players.every(isPlayer)) return false;
  return value.players.some(player => player.id === value.selfId);
}

function isSeatPart(value: unknown): value is string {
  return typeof value === 'string' && /^[\w-]{1,32}$/.test(value);
}

export function isMultiplayerSeatReservation(value: unknown): value is MultiplayerSeatReservation {
  return isMultiplayerRecord(value) && isSeatPart(value.sessionId) && isMultiplayerRecord(value.room)
    && isSeatPart(value.room.roomId) && isSeatPart(value.room.processId) && isMultiplayerMapId(value.room.name)
    && typeof value.room.clients === 'number' && Number.isInteger(value.room.clients)
    && value.room.clients >= 0 && value.room.clients <= MULTIPLAYER_CAPACITY
    && value.room.maxClients === MULTIPLAYER_CAPACITY
    && !Object.hasOwn(value, 'devMode') && !Object.hasOwn(value, 'protocol')
    && !Object.hasOwn(value, 'reconnectionToken') && !Object.hasOwn(value.room, 'publicAddress');
}
