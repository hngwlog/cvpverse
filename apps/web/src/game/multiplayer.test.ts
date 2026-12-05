import { MULTIPLAYER_JOIN_PATH, MULTIPLAYER_SESSION_PATH, type MultiplayerSnapshot } from '@cvpverse/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_APPEARANCE } from '../playerProfile';
import { connectMultiplayer, type MultiplayerConnection } from './multiplayer';

const sdk = vi.hoisted(() => ({ reservations: vi.fn(), pendingRoom: vi.fn() }));

vi.mock('colyseus.js', () => ({
  Client: class {
    readonly auth = { token: 'unrelated-token' };

    createRoom() {
      return sdk.pendingRoom();
    }

    consumeSeatReservation(reservation: unknown) {
      this.createRoom();
      return sdk.reservations(reservation, this.auth.token);
    }
  },
}));

const token = 'a'.repeat(64);
const campusSeat = {
  sessionId: 'campus-seat',
  room: { roomId: 'campus-room', processId: 'server', name: 'campus-cvp', clients: 1, maxClients: 12 },
};
const lobbySeat = {
  sessionId: 'lobby-seat',
  room: { ...campusSeat.room, roomId: 'lobby-room', name: 'room-lobby' },
};
const self = {
  id: '1111111111111111',
  alias: 'Khách AAAAAAAA',
  appearance: DEFAULT_APPEARANCE,
  x: 1092, y: 2048, moving: false, direction: 'up',
} as const;
const campusSnapshot: MultiplayerSnapshot = {
  version: 1, mapId: 'campus-cvp', selfId: self.id, players: [self],
};

function fakeRoom() {
  const handlers = new Map<string, (data: unknown) => void>();
  let leave: (() => void) | undefined;
  const connection = {
    isOpen: true,
    close: vi.fn(() => {
      connection.isOpen = false;
      leave?.();
    }),
  };
  return {
    connection,
    onMessage: (type: string, handler: (data: unknown) => void) => handlers.set(type, handler),
    onLeave: (handler: () => void) => { leave = handler; },
    send: vi.fn(),
    emit: (type: string, data: unknown) => handlers.get(type)?.(data),
    disconnect() {
      connection.isOpen = false;
      leave?.();
    },
  };
}

let session: MultiplayerConnection | undefined;
afterEach(() => {
  session?.close();
  session = undefined;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe('guest multiplayer adapter', () => {
  it('sends only sequenced movement and interaction, then rejoins without retaining the old snapshot', async () => {
    vi.useFakeTimers();
    const room = fakeRoom();
    const resumed = fakeRoom();
    sdk.reservations.mockResolvedValueOnce(room).mockResolvedValueOnce(resumed);
    const response = vi.fn()
      .mockResolvedValueOnce(Response.json({ token, reservation: campusSeat }))
      .mockResolvedValueOnce(Response.json({ reservation: campusSeat }));
    vi.stubGlobal('fetch', response);

    const status = vi.fn();
    session = connectMultiplayer(DEFAULT_APPEARANCE, status);
    await vi.advanceTimersByTimeAsync(0);
    expect(response).toHaveBeenCalledWith(MULTIPLAYER_SESSION_PATH, expect.objectContaining({
      method: 'POST', credentials: 'omit',
      body: JSON.stringify({ version: 1, appearance: DEFAULT_APPEARANCE }),
    }));
    expect(sdk.reservations).toHaveBeenCalledWith(campusSeat, '');

    room.emit('snapshot', { ...campusSnapshot, version: 99 });
    expect(session.snapshot).toBeNull();
    room.emit('snapshot', campusSnapshot);
    expect(status).toHaveBeenLastCalledWith({ message: 'Đã kết nối · Khách AAAAAAAA', peers: 0 });
    session.sendInput({ x: 0, y: -1 });
    session.sendInput({ x: 0, y: -1 });
    session.stop();
    session.interact();
    expect(room.send.mock.calls).toEqual([
      ['intent', { seq: 1, x: 0, y: -1 }], ['intent', { seq: 2, x: 0, y: 0 }], ['interact'],
    ]);

    room.disconnect();
    expect(session.snapshot).toBeNull();
    room.emit('snapshot', campusSnapshot);
    expect(session.snapshot).toBeNull();
    await vi.advanceTimersByTimeAsync(700);
    expect(response).toHaveBeenLastCalledWith(MULTIPLAYER_JOIN_PATH, expect.objectContaining({
      body: JSON.stringify({ version: 1, token }),
    }));
    resumed.emit('snapshot', campusSnapshot);
    expect(session.snapshot).toEqual(campusSnapshot);
    session.close();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(resumed.connection.close).toHaveBeenCalledOnce();
    expect(response).toHaveBeenCalledTimes(2);
  });

  it('retains the original room on a full notice and drops it on a successful transfer', async () => {
    vi.useFakeTimers();
    const campus = fakeRoom();
    const lobby = fakeRoom();
    sdk.reservations.mockResolvedValueOnce(campus).mockResolvedValueOnce(lobby);
    const fetchSession = vi.fn().mockResolvedValueOnce(Response.json({ token, reservation: campusSeat }));
    vi.stubGlobal('fetch', fetchSession);
    const status = vi.fn();
    session = connectMultiplayer(DEFAULT_APPEARANCE, status);
    await vi.advanceTimersByTimeAsync(0);
    campus.emit('snapshot', campusSnapshot);

    campus.emit('notice', { code: 'full' });
    campus.emit('snapshot', campusSnapshot);
    expect(status).toHaveBeenLastCalledWith({ message: expect.stringContaining('Phòng đích đã đầy'), peers: 0 });
    expect(session.snapshot?.mapId).toBe('campus-cvp');
    expect(campus.connection.close).not.toHaveBeenCalled();
    campus.emit('transfer', { reservation: lobbySeat });
    expect(session.snapshot).toBeNull();
    await vi.advanceTimersByTimeAsync(0);
    expect(campus.connection.close).toHaveBeenCalledOnce();
    lobby.emit('snapshot', { ...campusSnapshot, mapId: 'room-lobby' });
    expect(session.snapshot?.mapId).toBe('room-lobby');
    expect(fetchSession).toHaveBeenCalledOnce();
  });

  it('closes a socket still awaiting admission when the player leaves online mode', async () => {
    vi.useFakeTimers();
    const openingRoom = fakeRoom();
    sdk.pendingRoom.mockReturnValue(openingRoom);
    sdk.reservations.mockImplementation(() => new Promise((_resolve, reject) => {
      openingRoom.connection.close.mockImplementation(() => reject(new Error('socket closed')));
    }));
    const fetchSession = vi.fn().mockResolvedValueOnce(Response.json({ token, reservation: campusSeat }));
    vi.stubGlobal('fetch', fetchSession);
    const status = vi.fn();
    session = connectMultiplayer(undefined, status);
    await vi.advanceTimersByTimeAsync(0);
    expect(sdk.reservations).toHaveBeenCalledOnce();
    session.close();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(openingRoom.connection.close).toHaveBeenCalled();
    expect(fetchSession).toHaveBeenCalledOnce();
    expect(status).toHaveBeenCalledOnce();
  });
});
