import { randomBytes } from 'node:crypto';
import type { CookieOptions, Express, Request, Response } from 'express';
import {
  ACCOUNT_CONTEXT_HEADER,
  ACCOUNT_PROFILE_IMPORT_PATH,
  ACCOUNT_PROFILE_PATH,
  AUTH_CALLBACK_PATH,
  AUTH_GOOGLE_PATH,
  AUTH_LOGOUT_PATH,
  AUTH_SESSION_PATH,
  isAccountProfile,
  type AccountProfileResponse,
  type SessionResponse,
} from '@cvpverse/shared';
import type { SupabaseAuthOptions } from './config.js';
import { readSafetyState, type SafetyState, type SafetyStore } from './safety.js';
import { SupabaseAuth, type Credentials } from './supabaseAuth.js';

const SESSION_LIFETIME_MS = 14 * 24 * 60 * 60 * 1_000;
const REFRESH_SKEW_MS = 5_000;
const MAX_SESSIONS = 10_000;
const BACKEND_UNAVAILABLE = 'Dịch vụ tài khoản tạm thời không khả dụng. Vui lòng thử lại.';
const guest: SessionResponse = { user: null };

interface Session {
  userId: string;
  credentials: Credentials;
  revision: number;
  refresh?: Promise<Credentials | null>;
  expiresAt: number;
}

type ValidatedSession = Pick<Session, 'userId' | 'credentials' | 'revision'>;
export interface RoomAccount {
  userId: string;
  revision: number;
  state: SafetyState;
  active: () => boolean;
  revalidate: () => Promise<SafetyState | null>;
}

function readCookie(request: Request, name: string): string | undefined {
  const prefix = `${name}=`;
  for (const part of request.headers.cookie?.split(';') ?? []) {
    const cookie = part.trim();
    if (!cookie.startsWith(prefix)) continue;
    const value = cookie.slice(prefix.length);
    return /^[\w-]{43}$/.test(value) ? value : undefined;
  }
  return undefined;
}

export function registerAccountRoutes(
  app: Express,
  config: SupabaseAuthOptions,
  allowWrite: (key: string) => boolean,
  safety?: SafetyStore,
) {
  const auth = new SupabaseAuth(config);
  // OAuth credentials never cross the browser boundary. A process restart requires sign-in again.
  const sessions = new Map<string, Session>();
  const secure = new URL(config.webOrigin).protocol === 'https:';
  const prefix = secure ? '__Host-' : '';
  const sessionCookie = `${prefix}cvp_account`;
  const verifierCookie = `${prefix}cvp_oauth_verifier`;
  const cookieOptions: CookieOptions = { httpOnly: true, sameSite: 'lax', path: '/', secure };

  function permittedWrite(request: Request, response: Response): boolean {
    if (request.headers.origin !== config.webOrigin) {
      response.status(403).json({ error: 'Nguồn gửi yêu cầu không hợp lệ.' });
      return false;
    }
    return rateLimit(request, response);
  }

  function rateLimit(request: Request, response: Response): boolean {
    if (allowWrite(`account:${request.ip ?? 'local'}`)) return true;
    response.status(429).json({ error: 'Thao tác quá nhanh, vui lòng thử lại sau ít phút.' });
    return false;
  }

  function removeSession(request: Request): Session | undefined {
    const token = readCookie(request, sessionCookie);
    if (!token) return undefined;
    const session = sessions.get(token);
    sessions.delete(token);
    return session;
  }

  async function revokeAtProvider(session: Session): Promise<void> {
    try {
      const credentials = (await session.refresh) ?? session.credentials;
      if (await auth.logout(credentials.accessToken)) return;
      const renewed = await auth.refresh(credentials.refreshToken);
      if (renewed) await auth.logout(renewed.accessToken);
    } catch {
      // Local logout is authoritative for this API even if the provider is unavailable.
    }
  }

  async function validated(token: string, session: Session) {
    const active = () => sessions.get(token) === session && session.expiresAt > Date.now();
    if (!active()) {
      sessions.delete(token);
      return null;
    }
    const credentials = await validateSession(session);
    const state = credentials && safety ? await readSafetyState(safety, session.userId) : null;
    if (!credentials || (safety && (!state || state.banned || state.revision !== session.revision)) || !active()) {
      sessions.delete(token);
      return null;
    }
    return { userId: session.userId, credentials, revision: session.revision, state, active };
  }

  async function readSession(request: Request) {
    const token = readCookie(request, sessionCookie);
    const session = token && sessions.get(token);
    return token && session ? validated(token, session) : null;
  }

  async function roomAccount(request: Request): Promise<RoomAccount | null> {
    const token = readCookie(request, sessionCookie);
    const session = token && sessions.get(token);
    if (!token || !session || request.get(ACCOUNT_CONTEXT_HEADER) !== session.userId) return null;
    const result = await validated(token, session);
    if (!result?.state) return null;
    return {
      userId: result.userId, revision: result.revision, state: result.state, active: result.active,
      revalidate: async () => (await validated(token, session))?.state ?? null,
    };
  }

  function revoke(userId: string, revision: number) {
    for (const [token, session] of sessions) {
      if (session.userId !== userId || session.revision >= revision) continue;
      sessions.delete(token);
      void revokeAtProvider(session);
    }
  }

  async function validateSession(session: Session): Promise<Credentials | null> {
    if (session.credentials.expiresAt <= Date.now() + REFRESH_SKEW_MS) {
      // Supabase rotates refresh tokens. Concurrent calls must share a single refresh.
      session.refresh ??= auth.refresh(session.credentials.refreshToken)
        .then(credentials => {
          if (credentials) session.credentials = credentials;
          return credentials;
        })
        .finally(() => { delete session.refresh; });
      if (!await session.refresh || session.credentials.expiresAt <= Date.now()) return null;
    }
    const credentials = session.credentials;
    return await auth.getUserId(credentials.accessToken) === session.userId ? credentials : null;
  }

  async function requireProfileSession(request: Request, response: Response): Promise<ValidatedSession | null> {
    const session = await readSession(request);
    if (!session) {
      response.status(401).json({ error: 'Vui lòng đăng nhập lại để tiếp tục.' });
      return null;
    }
    const expectedId = request.get(ACCOUNT_CONTEXT_HEADER);
    if ((request.method !== 'GET' || expectedId !== undefined) && expectedId !== session.userId) {
      response.status(409).json({ error: 'Tài khoản đã thay đổi. Vui lòng tải lại hồ sơ.' });
      return null;
    }
    return session;
  }

  app.get(AUTH_GOOGLE_PATH, (request, response) => {
    if (!rateLimit(request, response)) return;
    const verifier = randomBytes(32).toString('base64url');
    response.cookie(verifierCookie, verifier, { ...cookieOptions, maxAge: 10 * 60 * 1_000 });
    const callback = new URL(AUTH_CALLBACK_PATH, config.webOrigin);
    response.redirect(auth.googleAuthorizeUrl(callback, verifier).toString());
  });

  app.get(AUTH_CALLBACK_PATH, async (request, response) => {
    response.setHeader('Referrer-Policy', 'no-referrer');
    const verifier = readCookie(request, verifierCookie);
    response.clearCookie(verifierCookie, cookieOptions);
    const failureUrl = new URL('/?auth=error', config.webOrigin).href;
    const { code } = request.query;
    if (!rateLimit(request, response)) return;
    if (!verifier || typeof code !== 'string' || !/^[\w-]{1,256}$/.test(code)) {
      response.redirect(303, failureUrl);
      return;
    }
    try {
      const credentials = await auth.exchangeCode(code, verifier);
      const userId = credentials && credentials.expiresAt > Date.now() && await auth.getUserId(credentials.accessToken);
      if (!credentials || !userId) {
        response.redirect(303, failureUrl);
        return;
      }
      const state = safety && await readSafetyState(safety, userId);
      if (safety && (!state || state.banned)) {
        void auth.logout(credentials.accessToken).catch(() => {});
        response.redirect(303, failureUrl);
        return;
      }
      for (const [token, session] of sessions) {
        if (session.expiresAt <= Date.now()) sessions.delete(token);
      }
      const previous = removeSession(request);
      if (previous) void revokeAtProvider(previous);
      if (sessions.size >= MAX_SESSIONS) {
        await auth.logout(credentials.accessToken);
        response.redirect(303, failureUrl);
        return;
      }
      const token = randomBytes(32).toString('base64url');
      sessions.set(token, { userId, credentials, revision: state ? state.revision : 0, expiresAt: Date.now() + SESSION_LIFETIME_MS });
      response.cookie(sessionCookie, token, { ...cookieOptions, maxAge: SESSION_LIFETIME_MS });
      response.redirect(303, new URL('/?auth=success', config.webOrigin).href);
    } catch {
      response.redirect(303, failureUrl);
    }
  });

  app.get(AUTH_SESSION_PATH, async (request, response) => {
    try {
      const session = await readSession(request);
      const payload: SessionResponse = session
        ? { user: null, account: await auth.readIdentity(session.userId, session.credentials.accessToken) }
        : guest;
      response.json(payload);
    } catch {
      response.status(503).json({ error: BACKEND_UNAVAILABLE });
    }
  });

  app.post(AUTH_LOGOUT_PATH, (request, response) => {
    if (!permittedWrite(request, response)) return;
    const session = removeSession(request);
    response.clearCookie(sessionCookie, cookieOptions);
    response.clearCookie(verifierCookie, cookieOptions);
    response.json(guest);
    if (session) void revokeAtProvider(session);
  });

  app.get(ACCOUNT_PROFILE_PATH, async (request, response) => {
    try {
      const session = await requireProfileSession(request, response);
      if (!session) return;
      const profile = await auth.readProfile(session.userId, session.credentials.accessToken);
      response.json({ profile } satisfies AccountProfileResponse);
    } catch {
      response.status(503).json({ error: BACKEND_UNAVAILABLE });
    }
  });

  function saveProfile(importOnly: boolean) {
    return async (request: Request, response: Response) => {
      if (!permittedWrite(request, response)) return;
      try {
        const session = await requireProfileSession(request, response);
        if (!session) return;
        const body: unknown = request.body;
        const consentedImport = typeof body === 'object' && body !== null && 'consent' in body
          && body.consent === true && 'profile' in body && Object.keys(body).length === 2;
        const profile = importOnly ? (consentedImport ? body.profile : null) : body;
        if (!isAccountProfile(profile)) {
          response.status(400).json({ error: 'Dữ liệu hồ sơ hoặc lựa chọn nhập không hợp lệ.' });
          return;
        }
        const stored = await auth.writeProfile(session.userId, session.credentials.accessToken, profile, importOnly);
        if (!stored) {
          response.status(409).json({ error: 'Tài khoản đã có hồ sơ. Không ghi đè dữ liệu hiện có.' });
          return;
        }
        response.json({ profile: stored } satisfies AccountProfileResponse);
      } catch {
        response.status(503).json({ error: BACKEND_UNAVAILABLE });
      }
    };
  }

  app.put(ACCOUNT_PROFILE_PATH, saveProfile(false));
  app.post(ACCOUNT_PROFILE_IMPORT_PATH, saveProfile(true));
  return { readSession, roomAccount, revoke };
}
