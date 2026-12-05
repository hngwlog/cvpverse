import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { Client } from 'colyseus.js';
import {
  MULTIPLAYER_FEATURES_PATH, MULTIPLAYER_SESSION_PATH, MULTIPLAYER_VERSION,
  isMultiplayerSeatReservation, isMultiplayerSnapshot,
} from '@cvpverse/shared';

const origin = 'https://staging.example.invalid';
const edgeKey = 'a'.repeat(64); // Loopback-only fixture, never a deployment key.
const trusted = { origin, 'x-cvp-edge-key': edgeKey };
const appearance = {
  hairStyle: 'short', clothing: 'casual', pants: 'navy', accessory: 'none',
  skinColor: '#f9cda8', hairColor: '#24364e', accentColor: '#665b94',
};
const entry = fileURLToPath(new URL('../dist/index.js', import.meta.url));

async function withProductionServer(enabled, test) {
  const probe = createServer().listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const { port } = probe.address();
  probe.close();
  await once(probe, 'close');
  const base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [entry], {
    env: {
      NODE_ENV: 'production', HOST: '127.0.0.1', PORT: String(port),
      CVP_MULTIPLAYER: String(enabled), CVP_COMMUNITY_CHAT: 'false',
      CVP_EDGE_KEY: edgeKey, CORS_ALLOWED_ORIGINS: origin,
    },
    stdio: 'inherit',
  });
  const exited = once(child, 'exit');
  try {
    for (let attempt = 0; ; attempt += 1) {
      const ready = await fetch(base + '/ready', { signal: AbortSignal.timeout(1000) }).catch(() => null);
      if (ready?.ok) break;
      if (attempt >= 30 || child.exitCode !== null) throw new Error('Production server did not become ready');
      await delay(100);
    }
    await test(base);
  } finally {
    child.kill('SIGTERM');
    const deadline = setTimeout(() => child.kill('SIGKILL'), 4000);
    await exited;
    clearTimeout(deadline);
  }
}

async function requestSeat(base, headers) {
  return fetch(base + MULTIPLAYER_SESSION_PATH, {
    method: 'POST', headers: { ...headers, 'content-type': 'application/json' },
    body: JSON.stringify({ version: MULTIPLAYER_VERSION, appearance }),
  });
}

await withProductionServer(false, async base => {
  const response = await fetch(base + MULTIPLAYER_FEATURES_PATH, { headers: trusted });
  assert.deepEqual(await response.json(), { enabled: false });
  assert.equal((await requestSeat(base, trusted)).status, 404);
});

await withProductionServer(true, async base => {
  const response = await fetch(base + MULTIPLAYER_FEATURES_PATH, { headers: trusted });
  assert.deepEqual(await response.json(), { enabled: true });
  assert.equal((await requestSeat(base, { origin })).status, 403);
  assert.equal((await requestSeat(base, { 'x-cvp-edge-key': edgeKey })).status, 403);
  assert.equal((await requestSeat(base, { ...trusted, origin: 'https://wrong.example.invalid' })).status, 403);

  async function reserve() {
    const seatResponse = await requestSeat(base, trusted);
    assert.equal(seatResponse.status, 200);
    assert.equal(seatResponse.headers.get('cache-control'), 'no-store');
    const { reservation } = await seatResponse.json();
    assert.ok(isMultiplayerSeatReservation(reservation));
    return reservation;
  }

  const seat = await reserve();
  await assert.rejects(new Client(base, { headers: { origin } }).consumeSeatReservation(seat));
  await assert.rejects(new Client(base, { headers: { ...trusted, origin: 'https://wrong.example.invalid' } }).consumeSeatReservation(seat));
  const first = await new Client(base, { headers: trusted }).consumeSeatReservation(seat);
  let second;
  try {
    const peers = new Promise((resolve, reject) => {
      const timer = setTimeout(() => { unsubscribe(); reject(new Error('No two-person snapshot')); }, 4000);
      const unsubscribe = first.onMessage('snapshot', data => {
        if (!isMultiplayerSnapshot(data) || data.players.length !== 2) return;
        clearTimeout(timer);
        unsubscribe();
        resolve(data);
      });
    });
    second = await new Client(base, { headers: trusted }).consumeSeatReservation(await reserve());
    assert.equal((await peers).mapId, 'campus-cvp');
  } finally {
    first.connection.close();
    second?.connection.close();
  }
});
console.info('Production HTTP admission and two WebSocket guests passed (loopback only).');
