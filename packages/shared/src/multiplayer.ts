import { isChatText } from './chat.js';
import type { AccountProfile } from './index.js';

export const MULTIPLAYER_VERSION = 1;
export const MULTIPLAYER_SESSION_PATH = '/api/multiplayer/session';
export const MULTIPLAYER_JOIN_PATH = '/api/multiplayer/join';
export const MULTIPLAYER_FEATURES_PATH = '/api/multiplayer/features';
export const MULTIPLAYER_CAPACITY = 12;
export const MULTIPLAYER_PORTAL_PADDING = 22;
export const MULTIPLAYER_SPEED = 125;
const CORRIDOR_INTERIORS = ['room-classroom', 'room-computer-lab', 'room-science-lab', 'room-lounge'] as const;
export const MULTIPLAYER_MAPS = [
  'campus-cvp', 'room-lobby', 'room-corridor', 'room-library', ...CORRIDOR_INTERIORS,
  'room-community', 'room-sports-hall', 'room-pool',
] as const;

export type MultiplayerMapId = typeof MULTIPLAYER_MAPS[number];
export type MultiplayerAppearance = AccountProfile['appearance'];
export type MultiplayerFloor = 1 | 2 | 3;
export type CorridorInterior = typeof CORRIDOR_INTERIORS[number];
export interface MultiplayerLocation {
  id: string;
  mapId: MultiplayerMapId;
  floor: MultiplayerFloor;
  doorId?: string;
}

const CLASS_DOORS = Array.from({ length: 15 }, (_, i) => 'door-a' + (i + 1));
export const LAB_DOORS = [
  'door-lab-ly1', 'door-lab-ly2', 'door-lab-stem', 'door-lab-hoa1', 'door-lab-hoa2',
  'door-lab-sinh1', 'door-lab-sinh2', 'door-lab-th', 'door-lab-nn', 'door-lab-tb',
] as const;
export const CORRIDOR_DOORS = [...CLASS_DOORS, 'door-empty', 'door-w3-s1', 'door-w3-s2', 'door-bridge-it', ...LAB_DOORS];

export function corridorDoorMap(doorId: string, floor: MultiplayerFloor): CorridorInterior | undefined {
  if (CLASS_DOORS.includes(doorId) || doorId === 'door-empty') return 'room-classroom';
  if (doorId === 'door-bridge-it') return 'room-computer-lab';
  if (doorId === 'door-w3-s1') return floor === 1 ? 'room-classroom' : 'room-computer-lab';
  if (doorId === 'door-w3-s2') return floor === 1 ? 'room-classroom' : floor === 2 ? 'room-computer-lab' : 'room-lounge';
  if (LAB_DOORS.some(name => name === doorId)) return 'room-science-lab';
}

export function corridorRoomId(floor: MultiplayerFloor, doorId?: string): string {
  return 'room-corridor-f' + floor + (doorId === undefined ? '' : '-' + doorId);
}

const locations: MultiplayerLocation[] = [
  { id: 'campus-cvp', mapId: 'campus-cvp', floor: 1 },
  { id: 'room-lobby', mapId: 'room-lobby', floor: 1 },
  { id: 'room-library', mapId: 'room-library', floor: 2 },
  { id: 'room-community', mapId: 'room-community', floor: 1 },
  { id: 'room-sports-hall', mapId: 'room-sports-hall', floor: 2 },
  { id: 'room-pool', mapId: 'room-pool', floor: 1 },
];
for (const floor of [1, 2, 3] as const) {
  locations.push({ id: corridorRoomId(floor), mapId: 'room-corridor', floor });
  for (const doorId of CORRIDOR_DOORS) {
    const mapId = corridorDoorMap(doorId, floor);
    if (!mapId) throw new Error('Missing corridor door destination');
    locations.push({ id: corridorRoomId(floor, doorId), mapId, floor, doorId });
  }
}

const rooms = new Map(locations.map(location => [location.id, location]));
export const MULTIPLAYER_ROOMS: ReadonlyMap<string, MultiplayerLocation> = rooms;

export function isMultiplayerFloor(value: unknown): value is MultiplayerFloor {
  return value === 1 || value === 2 || value === 3;
}

export function isMultiplayerStair(name: string) {
  return /^(?:lobby-stairs-|corridor-stairs-|corridor-spiral-)/.test(name);
}

export function isOpenMultiplayerPortal(mapId: MultiplayerMapId, name: string) {
  switch (mapId) {
    case 'campus-cvp': return ['portal-lobby', 'portal-corridor', 'portal-lab', 'portal-community', 'portal-sports', 'portal-pool'].includes(name);
    case 'room-lobby': return isMultiplayerStair(name)
      || ['exit-campus', 'lobby-to-library', 'to-corridor-west', 'to-corridor-east'].includes(name);
    case 'room-corridor': return isMultiplayerStair(name)
      || ['corridor-to-lobby', 'corridor-to-library', 'corridor-to-campus'].includes(name)
      || CORRIDOR_DOORS.includes(name);
    case 'room-library': return ['exit-lobby', 'exit-corridor'].includes(name);
    case 'room-community': return name === 'exit-campus';
    case 'room-sports-hall': return name === 'exit-campus' || name === 'sports-to-pool';
    case 'room-pool': return name === 'exit-campus' || name === 'pool-to-sports';
    case 'room-lounge': return name === 'exit-corridor-front';
    case 'room-classroom':
    case 'room-computer-lab':
    case 'room-science-lab':
      return name === 'exit-corridor-front' || name === 'exit-corridor-rear';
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
  chatBubble?: string;
}

export interface MultiplayerSnapshot {
  version: typeof MULTIPLAYER_VERSION;
  mapId: MultiplayerMapId;
  floor?: MultiplayerFloor;
  doorId?: string;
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
    && (value.chatBubble === undefined || isChatText(value.chatBubble))
    && typeof value.moving === 'boolean'
    && (value.seated === undefined || typeof value.seated === 'boolean');
}

export function isMultiplayerSnapshot(value: unknown): value is MultiplayerSnapshot {
  if (!isMultiplayerRecord(value) || value.version !== MULTIPLAYER_VERSION || !isMultiplayerMapId(value.mapId)
    || !isPublicId(value.selfId) || !Array.isArray(value.players)
    || value.players.length > MULTIPLAYER_CAPACITY || !value.players.every(isPlayer)) return false;
  if (value.floor !== undefined && !isMultiplayerFloor(value.floor)) return false;
  if (value.doorId !== undefined && typeof value.doorId !== 'string') return false;
  if (value.floor === undefined && (value.mapId === 'room-corridor' || value.doorId !== undefined)) return false;
  const floor = value.floor ?? (value.mapId === 'room-library' ? 2 : 1);
  const id = value.mapId === 'room-corridor' || value.doorId !== undefined
    ? corridorRoomId(floor, value.doorId)
    : value.mapId;
  const location = rooms.get(id);
  if (!location || location.mapId !== value.mapId || location.floor !== floor) return false;
  return value.players.some(player => player.id === value.selfId);
}

function isSeatPart(value: unknown): value is string {
  return typeof value === 'string' && /^[\w-]{1,32}$/.test(value);
}

export function isMultiplayerSeatReservation(value: unknown): value is MultiplayerSeatReservation {
  return isMultiplayerRecord(value) && isSeatPart(value.sessionId) && isMultiplayerRecord(value.room)
    && isSeatPart(value.room.roomId) && isSeatPart(value.room.processId) && typeof value.room.name === 'string' && rooms.has(value.room.name)
    && typeof value.room.clients === 'number' && Number.isInteger(value.room.clients)
    && value.room.clients >= 0 && value.room.clients <= MULTIPLAYER_CAPACITY
    && value.room.maxClients === MULTIPLAYER_CAPACITY
    && !Object.hasOwn(value, 'devMode') && !Object.hasOwn(value, 'protocol')
    && !Object.hasOwn(value, 'reconnectionToken') && !Object.hasOwn(value.room, 'publicAddress');
}
