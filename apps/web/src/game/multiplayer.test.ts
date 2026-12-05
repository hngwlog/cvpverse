import { ACCOUNT_CONTEXT_HEADER, MULTIPLAYER_JOIN_PATH, MULTIPLAYER_SESSION_PATH, type MultiplayerSnapshot } from '@cvpverse/shared';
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
  let leave: ((code?: number) => void) | undefined;
  const connection = {
    isOpen: true,
    close: vi.fn(() => {
      connection.isOpen = false;
      leave?.();
    }),
  };
  return {
    connection,
    onMessage: (type: string, handler: (data: unknown) => void) => {
      handlers.set(type, handler);
      return () => handlers.delete(type);
    },
    onLeave: Object.assign((handler: (code?: number) => void) => { leave = handler; }, {
      remove: (handler: (code?: number) => void) => { if (handler === leave) leave = undefined; },
    }),
    send: vi.fn(),
    emit: (type: string, data: unknown) => handlers.get(type)?.(data),
    disconnect(code?: number) {
      connection.isOpen = false;
      leave?.(code);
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
      method: 'POST', credentials: 'same-origin',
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
    expect(session.snapshot).toBe(campusSnapshot);
    await vi.advanceTimersByTimeAsync(0);
    expect(campus.connection.close).not.toHaveBeenCalled();
    lobby.emit('snapshot', { ...campusSnapshot, mapId: 'room-lobby' });
    await vi.advanceTimersByTimeAsync(0);
    expect(session.snapshot?.mapId).toBe('room-lobby');
    expect(campus.connection.close).toHaveBeenCalledOnce();
    expect(fetchSession).toHaveBeenCalledOnce();
  });

  it('cancels a failed destination without replacing the source session or avatar', async () => {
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
    campus.emit('transfer', { reservation: lobbySeat });
    await vi.advanceTimersByTimeAsync(0);
    lobby.disconnect(1008);
    await vi.advanceTimersByTimeAsync(0);
    expect(campus.send).toHaveBeenLastCalledWith('cancel-transfer', lobbySeat.sessionId);
    expect(campus.connection.close).not.toHaveBeenCalled();
    expect(status).toHaveBeenLastCalledWith({ message: expect.stringContaining('vẫn ở phòng hiện tại'), peers: 0 });
    expect(session.snapshot).toBe(campusSnapshot);
    expect(session.getGuestChatToken()).toBe(token);
    expect(fetchSession).toHaveBeenCalledOnce();
  });

  it('waits for the reserved classroom door, not another room that shares the map and floor', async () => {
    vi.useFakeTimers();
    const source = fakeRoom();
    const classroom = fakeRoom();
    sdk.reservations.mockResolvedValueOnce(source).mockResolvedValueOnce(classroom);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json({ token, reservation: campusSeat })));
    session = connectMultiplayer(undefined, vi.fn());
    await vi.advanceTimersByTimeAsync(0);
    source.emit('snapshot', campusSnapshot);
    source.emit('transfer', { reservation: {
      ...lobbySeat, room: { ...lobbySeat.room, name: 'room-corridor-f2-door-a1' },
    } });
    await vi.advanceTimersByTimeAsync(0);
    const arrival = { ...campusSnapshot, mapId: 'room-classroom', floor: 2, doorId: 'door-a2' };
    classroom.emit('snapshot', arrival);
    await vi.advanceTimersByTimeAsync(0);
    expect(session.snapshot).toBe(campusSnapshot);
    expect(source.connection.close).not.toHaveBeenCalled();
    classroom.emit('snapshot', { ...arrival, doorId: 'door-a1' });
    await vi.advanceTimersByTimeAsync(0);
    expect(session.snapshot).toMatchObject({ mapId: 'room-classroom', floor: 2, doorId: 'door-a1' });
    expect(source.connection.close).toHaveBeenCalledOnce();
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

  it('uses the M09 context for account admission and moderation, and never retries a revoked socket', async () => {
    vi.useFakeTimers();
    const accountId = '00000000-0000-0000-0000-000000000001';
    const room = fakeRoom();
    const peer = { ...self, id: '2222222222222222', alias: 'Khách 22222222' };
    sdk.reservations.mockResolvedValueOnce(room);
    const fetchSession = vi.fn()
      .mockResolvedValueOnce(Response.json({ token, reservation: campusSeat }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchSession);
    const status = vi.fn();
    const onRoster = vi.fn();
    session = connectMultiplayer(DEFAULT_APPEARANCE, status, { accountId, onRoster });
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchSession).toHaveBeenCalledWith(MULTIPLAYER_SESSION_PATH, expect.objectContaining({
      credentials: 'same-origin', headers: expect.objectContaining({ [ACCOUNT_CONTEXT_HEADER]: accountId }),
    }));
    room.emit('snapshot', { ...campusSnapshot, players: [self, peer] });
    room.emit('snapshot', { ...campusSnapshot, players: [self, { ...peer, x: peer.x + 10 }] });
    expect(onRoster).toHaveBeenCalledOnce();
    expect(onRoster).toHaveBeenCalledWith({ session: expect.any(Symbol), targets: [{ id: peer.id, alias: peer.alias }] });

    await session.submitSafety(peer.id, { action: 'report', reason: 'harassment' });
    expect(fetchSession).toHaveBeenLastCalledWith('/api/safety/room', expect.objectContaining({
      credentials: 'same-origin',
      body: JSON.stringify({ token, target: peer.id, action: 'report', reason: 'harassment' }),
    }));
    expect(new Headers(fetchSession.mock.calls[1]?.[1]?.headers).get(ACCOUNT_CONTEXT_HEADER)).toBe(accountId);

    room.disconnect(4003);
    expect(onRoster).toHaveBeenLastCalledWith(null);
    expect(session.snapshot).toBe(null);
    expect(status).toHaveBeenLastCalledWith({ message: expect.stringContaining('không còn quyền truy cập'), peers: 0 });
    await expect(session.submitSafety(peer.id, { action: 'block' })).rejects.toThrow('Không còn kết nối');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(fetchSession).toHaveBeenCalledTimes(2);
  });

  it('does not reconnect a revoked guest if revocation races a room transfer', async () => {
    vi.useFakeTimers();
    const campus = fakeRoom();
    const lobby = fakeRoom();
    let finishTransfer: (room: ReturnType<typeof fakeRoom>) => void = () => undefined;
    sdk.reservations.mockResolvedValueOnce(campus).mockImplementationOnce(() => new Promise(resolve => {
      finishTransfer = resolve;
    }));
    const fetchSession = vi.fn().mockResolvedValueOnce(Response.json({ token, reservation: campusSeat }));
    vi.stubGlobal('fetch', fetchSession);
    const status = vi.fn();
    session = connectMultiplayer(DEFAULT_APPEARANCE, status);
    await vi.advanceTimersByTimeAsync(0);
    campus.emit('snapshot', campusSnapshot);
    campus.emit('transfer', { reservation: lobbySeat });
    campus.disconnect(4003);
    finishTransfer(lobby);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(lobby.connection.close).toHaveBeenCalledOnce();
    expect(fetchSession).toHaveBeenCalledOnce();
    expect(status).toHaveBeenLastCalledWith({ message: expect.stringContaining('không còn quyền truy cập'), peers: 0 });
  });
});
