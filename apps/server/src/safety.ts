import { createHmac, randomBytes } from 'node:crypto';
import type { Express, Request, Response } from 'express';
import {
  ACCOUNT_CONTEXT_HEADER, SAFETY_DECISIONS, SAFETY_DECISION_REASONS, SAFETY_RELATIONSHIPS, SAFETY_REPORT_REASONS,
  isAccountId, isMultiplayerRecord, isMultiplayerToken,
} from '@cvpverse/shared';
import type { ReturnTypeOfMultiplayer } from './multiplayer.js';

export type SafetySession = { userId: string; revision: number };
export interface SafetyState {
  revision: number;
  banned: boolean;
  moderator: boolean;
  blocks: string[];
  ownBlocks: string[];
  mutes: string[];
  membership: 'verified' | 'unverified';
  ageEligibility: 'unknown' | 'minor' | 'adult';
}

export interface SafetyStore {
  call(action: string, actor: string | null, data?: object): Promise<unknown>;
}

export function createSafetyStore(url: string, key: string): SafetyStore {
  return {
    async call(action, actor, data = {}) {
      const headers = new Headers({ apikey: key, 'Content-Type': 'application/json' });
      if (!key.startsWith('sb_secret_')) headers.set('Authorization', `Bearer ${key}`);
      const response = await fetch(new URL('/rest/v1/rpc/cvp_safety', url), {
        method: 'POST', headers, body: JSON.stringify({ p_action: action, p_actor: actor, p_data: data }),
        signal: AbortSignal.timeout(5_000), redirect: 'error',
      });
      if (response.ok) return response.json();
      await response.body?.cancel();
      throw new Error('Safety data unavailable');
    },
  };
}

export async function readSafetyState(store: SafetyStore, userId: string): Promise<SafetyState | null> {
  const value = await store.call('state', userId);
  if (isMultiplayerRecord(value) && value.error === 'forbidden') return null;
  if (!isMultiplayerRecord(value) || typeof value.revision !== 'number' || !Number.isSafeInteger(value.revision) || value.revision < 0
    || typeof value.banned !== 'boolean' || typeof value.moderator !== 'boolean'
    || !strings(value.blocks) || !strings(value.ownBlocks) || !strings(value.mutes)
    || !oneOf(['verified', 'unverified'], value.membership) || !oneOf(['unknown', 'minor', 'adult'], value.ageEligibility)) {
    throw new Error('Invalid safety state');
  }
  return {
    revision: value.revision, banned: value.banned, moderator: value.moderator, blocks: value.blocks, ownBlocks: value.ownBlocks, mutes: value.mutes,
    membership: value.membership, ageEligibility: value.ageEligibility,
  };
}

function strings(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === 'string');
}

function oneOf<T extends string>(values: readonly T[], value: unknown): value is T {
  return values.some(item => item === value);
}

function fail(response: Response, status: number) {
  response.status(status).json({ error: 'Không thể thực hiện thao tác an toàn này.' });
}

function accept(result: unknown, response: Response): result is Record<string, unknown> {
  if (!isMultiplayerRecord(result)) throw new Error('Invalid safety response');
  if (!('error' in result)) return true;
  const status = { forbidden: 403, not_found: 404, conflict: 409, rate_limit: 429, invalid: 400 };
  const code = result.error;
  fail(response, oneOf(['forbidden', 'not_found', 'conflict', 'rate_limit', 'invalid'], code) ? status[code] : 503);
  return false;
}

export function registerSafetyRoutes(
  app: Express,
  store: SafetyStore | undefined,
  webOrigin: string | undefined,
  multiplayer: ReturnTypeOfMultiplayer | undefined,
  readSession: (request: Request) => Promise<(SafetySession & { state: SafetyState | null }) | null>,
  revoke: (userId: string, revision: number) => void,
  privacyHelpUrl?: string,
) {
  // M11 has no activation path for social features, even for verified adults and moderators.
  app.get('/api/safety/features', (_request, response) => {
    response.json({ available: Boolean(store && webOrigin), chat: false, friends: false,
      publicUgc: false, matching: false, rewards: false, ...(privacyHelpUrl ? { privacyHelpUrl } : {}) });
  });
  if (!store || !webOrigin) return;
  const handleKey = randomBytes(32);
  const buckets = new Map<string, number>();
  let rateReset = 0;

  function allowed(key: string, limit: number) {
    const now = Date.now();
    if (now >= rateReset) {
      rateReset = now + 60_000;
      buckets.clear();
    }
    const count = buckets.get(key) ?? 0;
    if (count >= limit || (!count && buckets.size >= 4_096)) return false;
    buckets.set(key, count + 1);
    return true;
  }

  app.use('/api/safety', (request, response, next) => {
    if (request.method === 'POST' && (request.get('origin') !== webOrigin || !request.is('application/json'))) {
      return fail(response, 403);
    }
    if (!allowed(`ip:${request.ip}`, 120)) return fail(response, 429);
    next();
  });

  async function account(request: Request, response: Response) {
    const session = await readSession(request);
    if (!session?.state) {
      fail(response, 401);
      return null;
    }
    const expected = request.get(ACCOUNT_CONTEXT_HEADER);
    if ((request.method === 'POST' || expected !== undefined) && expected !== session.userId) {
      fail(response, 409);
      return null;
    }
    if (!allowed(`account:${session.userId}`, 40)) {
      fail(response, 429);
      return null;
    }
    return { ...session, state: session.state };
  }

  app.get('/api/safety/access', async (request, response) => {
    const session = await account(request, response);
    if (!session) return;
    response.json({ moderator: session.state.moderator });
  });

  app.get('/api/safety/queue', async (request, response) => {
    const session = await account(request, response);
    if (!session) return;
    if (!session.state.moderator) return fail(response, 403);
    const result = await store.call('queue', session.userId, { revision: session.revision });
    if (!accept(result, response)) return;
    const rows = (value: unknown) => {
      if (!Array.isArray(value) || !value.every(isMultiplayerRecord)) throw new Error('Invalid queue');
      return value;
    };
    response.json({
      reports: rows(result.reports).map(({ id, reason, createdAt, mapId, targetAlias }) =>
        ({ id, reason, createdAt, mapId, targetAlias })),
      deletions: rows(result.deletions).map(({ id, createdAt }) => ({ id, createdAt })),
    });
  });

  function ownRelationships(session: SafetySession & { state: SafetyState }) {
    return (['block', 'mute'] as const).flatMap(kind =>
      (kind === 'block' ? session.state.ownBlocks : session.state.mutes).map(subject => ({
        kind, subject,
        id: createHmac('sha256', handleKey).update(JSON.stringify([session.userId, kind, subject])).digest('base64url'),
      })));
  }

  app.get('/api/safety/relationships', async (request, response) => {
    const session = await account(request, response);
    if (!session) return;
    response.json({ relationships: ownRelationships(session).map(({ kind, id }) => ({ kind, id })) });
  });

  app.post('/api/safety/relationships', async (request, response) => {
    const session = await account(request, response);
    if (!session) return;
    const body: unknown = request.body;
    if (!isMultiplayerRecord(body) || Object.keys(body).length !== 1 || typeof body.id !== 'string'
      || !/^[\w-]{43}$/.test(body.id)) return fail(response, 400);
    const entry = ownRelationships(session).find(({ id }) => id === body.id);
    if (!entry) return fail(response, 404);
    const result = await store.call('relationship', session.userId, {
      revision: session.revision, subject: entry.subject, action: entry.kind === 'block' ? 'unblock' : 'unmute',
    });
    if (!accept(result, response)) return;
    await multiplayer?.refreshRelationships(`account:${session.userId}`, entry.subject);
    response.json({ ok: true });
  });

  app.post('/api/safety/deletion', async (request, response) => {
    const session = await account(request, response);
    if (!session) return;
    const body: unknown = request.body;
    if (!isMultiplayerRecord(body) || Object.keys(body).length) return fail(response, 400);
    const result = await store.call('deletion', session.userId, { revision: session.revision });
    if (accept(result, response)) response.json({ ok: true });
  });

  app.post('/api/safety/decision', async (request, response) => {
    const session = await account(request, response);
    if (!session) return;
    if (!session.state.moderator) return fail(response, 403);
    const body: unknown = request.body;
    if (!isMultiplayerRecord(body) || Object.keys(body).length !== 3 || !isAccountId(body.id)
      || !oneOf(SAFETY_DECISIONS, body.action) || !oneOf(SAFETY_DECISION_REASONS, body.reason)) return fail(response, 400);
    const result = await store.call('decision', session.userId, { ...body, revision: session.revision });
    if (!accept(result, response)) return;
    if (body.action === 'ban' || body.action === 'revoke') {
      if (typeof result.subject !== 'string') throw new Error('Missing decision subject');
      if (result.subject.startsWith('account:')) {
        if (typeof result.revision !== 'number') throw new Error('Missing decision revision');
        revoke(result.subject.slice(8), result.revision);
      }
      multiplayer?.revokeSubject(result.subject, typeof result.revision === 'number' ? result.revision : undefined);
    }
    response.json({ ok: true });
  });

  app.post('/api/safety/room', async (request, response) => {
    if (!multiplayer) return fail(response, 404);
    const body: unknown = request.body;
    if (!isMultiplayerRecord(body) || !isMultiplayerToken(body.token)
      || typeof body.target !== 'string' || !/^[a-f0-9]{16}$/.test(body.target)
      || !(body.action === 'report' ? Object.keys(body).length === 4 && oneOf(SAFETY_REPORT_REASONS, body.reason)
        : Object.keys(body).length === 3 && oneOf(SAFETY_RELATIONSHIPS, body.action))) return fail(response, 400);

    const peer = multiplayer.safetyPeer(body.token);
    if (!peer) return fail(response, 401);
    if (!allowed(peer.subject, 24)) return fail(response, 429);
    const session = peer.account ? await account(request, response) : null;
    if (peer.account && !session) return;
    if (peer.account && (session?.userId !== peer.account.userId || session.revision !== peer.account.revision)) {
      return fail(response, 403);
    }

    const target = multiplayer.safetyTarget(peer, body.target, body.action === 'unblock' || body.action === 'unmute');
    if (!target) return fail(response, 404);
    if (body.action === 'report') {
      if (!allowed(`report:${peer.subject}`, 5)) return fail(response, 429);
      const result = await store.call('report', session?.userId ?? null, {
        revision: session?.revision, reporter: peer.subject, subject: target.subject, mapId: peer.placement.mapId,
        targetAlias: target.alias, reason: body.reason,
      });
      if (!accept(result, response)) return;
    } else if (oneOf(SAFETY_RELATIONSHIPS, body.action)) {
      if (session && target.subject.startsWith('account:')) {
        if (!multiplayer.rememberTarget(peer, body.target, target)) return fail(response, 409);
        const finishBlock = body.action === 'block' ? multiplayer.beginBlock(peer.subject, target.subject) : undefined;
        try {
          const result = await store.call('relationship', session.userId, {
            revision: session.revision, subject: target.subject, action: body.action,
          });
          if (!accept(result, response)) return;
          await multiplayer.refreshRelationships(peer.subject, target.subject);
        } finally {
          finishBlock?.();
        }
      } else {
        if (!multiplayer.setRelationship(peer, body.target, target, body.action)) return fail(response, 409);
      }
    }
    response.json({ ok: true });
  });
}
