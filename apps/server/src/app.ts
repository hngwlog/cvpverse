import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type ErrorRequestHandler, type Request, type Response, type Router } from 'express';
import {
  ADMIN_VERIFICATIONS_PATH,
  AUTH_CONFIG_PATH,
  AUTH_GMAIL_PATH,
  AUTH_LOGOUT_PATH,
  AUTH_SESSION_PATH,
  HEALTH_PATH,
  MULTIPLAYER_FEATURES_PATH,
  VERIFICATION_REQUEST_PATH,
  isAdminReviewDecisionInput,
  isGmailAddress,
  sanitizeText,
  type AdminVerificationsResponse,
  type AuthConfigResponse,
  type HealthResponse,
  type SessionResponse,
} from '@cvpverse/shared';
import type { ServerAppOptions } from './config.js';
import { registerAccountRoutes } from './accountRoutes.js';
import { registerSafetyRoutes, type SafetyStore } from './safety.js';
import type { ReturnTypeOfMultiplayer } from './multiplayer.js';
import { VerificationStore } from './verificationStore.js';

const SESSION_COOKIE = 'cvp_session';
const READY_PATH = '/ready';

function parseCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) {
      try {
        return decodeURIComponent(rest.join('='));
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

function safeTokenMatches(expected: string, provided: string): boolean {
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(provided, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function createRateLimiter(limit: number, windowMs: number) {
  const buckets = new Map<string, { count: number; resetAt: number }>();
  return (key: string): boolean => {
    const now = Date.now();
    const existing = buckets.get(key);
    if (!existing || now > existing.resetAt) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      return true;
    }
    if (existing.count >= limit) return false;
    existing.count += 1;
    return true;
  };
}

function buildSessionCookie(value: string, maxAgeSeconds: number, secure: boolean): string {
  const attributes = [
    `${SESSION_COOKIE}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (secure) {
    attributes.push('Secure');
  }
  return attributes.join('; ');
}

function isDataDirectoryWritable(dataFile: string | null): boolean {
  if (!dataFile) return true;
  try {
    const dir = path.dirname(dataFile);
    fs.mkdirSync(dir, { recursive: true });
    fs.accessSync(dir, fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

export function createApp(options: Partial<ServerAppOptions> = {}, multiplayerRoutes?: Router, safety?: SafetyStore, multiplayer?: ReturnTypeOfMultiplayer) {
  const config: ServerAppOptions = {
    devGmailLoginEnabled: !options.supabaseAuth && (options.devGmailLoginEnabled ?? false),
    adminReviewToken: options.adminReviewToken ?? null,
    messengerAdminUrl: options.messengerAdminUrl ?? null,
    dataFile: options.dataFile ?? null,
    allowedOrigins: options.allowedOrigins ?? [],
    trustProxy: options.trustProxy ?? false,
    cookieSecure: options.cookieSecure ?? false,
    supabaseAuth: options.supabaseAuth ?? null,
  };
  const allowedOriginSet = new Set(config.allowedOrigins);
  const store = new VerificationStore(config.devGmailLoginEnabled ? config.dataFile : null);
  const allowWrite = createRateLimiter(40, 60_000);

  const app = express();
  app.disable('x-powered-by');
  if (options.edgeKey) {
    const edgeKey = options.edgeKey;
    app.use('/api', (request, response, next) => {
      if (!safeTokenMatches(edgeKey, request.get('x-cvp-edge-key') ?? '')) {
        response.set('Cache-Control', 'no-store').status(403).json({ error: 'Không thể truy cập API trực tiếp.' });
        return;
      }
      next();
    });
  }
  if (config.trustProxy) {
    app.set('trust proxy', 1);
  }
  app.use((request, response, next) => {
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    const origin = request.headers.origin;
    if (origin && allowedOriginSet.has(origin)) {
      response.setHeader('Access-Control-Allow-Origin', origin);
      response.setHeader('Access-Control-Allow-Credentials', 'true');
      response.setHeader('Vary', 'Origin');
      if (request.method === 'OPTIONS') {
        response.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
        response.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-CVP-Account');
        response.setHeader('Access-Control-Max-Age', '600');
        response.status(204).end();
        return;
      }
    } else if (request.method === 'OPTIONS') {
      response.status(403).json({ error: 'Origin not allowed' });
      return;
    }
    if (request.path.startsWith('/api/')) {
      response.setHeader('Cache-Control', 'no-store');
    }
    next();
  });
  app.use(express.json({ limit: '16kb' }));
  app.get(MULTIPLAYER_FEATURES_PATH, (_request, response) => {
    response.set('Cache-Control', 'no-store').json({ enabled: Boolean(multiplayerRoutes) });
  });
  if (multiplayerRoutes) app.use(multiplayerRoutes);

  function useSecureCookie(request: Request): boolean {
    return config.cookieSecure || (config.trustProxy && request.secure);
  }

  function requireAdmin(request: Request, response: Response): boolean {
    if (!config.adminReviewToken) {
      response.status(503).json({ error: 'Chưa cấu hình ADMIN_REVIEW_TOKEN trên máy chủ.' });
      return false;
    }
    const authHeader = request.headers.authorization ?? '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token || !safeTokenMatches(config.adminReviewToken, token)) {
      response.status(401).json({ error: 'Không có quyền quản trị viên.' });
      return false;
    }
    return true;
  }

  app.get(HEALTH_PATH, (request, response) => {
    void request;
    const health: HealthResponse = { status: 'ok' };
    response.json(health);
  });

  app.get(READY_PATH, (_request, response) => {
    if (config.devGmailLoginEnabled && !isDataDirectoryWritable(config.dataFile)) {
      response.status(503).json({ status: 'not_ready' });
      return;
    }
    response.json({ status: 'ready' });
  });

  app.get(AUTH_CONFIG_PATH, (_request, response) => {
    const payload: AuthConfigResponse = {
      googleClientId: null,
      ...(config.supabaseAuth ? { googleOAuthEnabled: true } : {}),
      devGmailLoginEnabled: config.devGmailLoginEnabled,
      messengerAdminUrl: config.devGmailLoginEnabled ? config.messengerAdminUrl : null,
      messengerConfigured: config.devGmailLoginEnabled && Boolean(config.messengerAdminUrl),
    };
    response.json(payload);
  });

  const accounts = config.supabaseAuth && registerAccountRoutes(app, config.supabaseAuth, allowWrite, safety);
  if (safety && accounts) multiplayer?.bindAccounts(accounts.roomAccount);
  registerSafetyRoutes(app, safety, config.supabaseAuth?.webOrigin, multiplayer,
    accounts ? accounts.readSession : async () => null, accounts ? accounts.revoke : () => {}, options.safetyHelpUrl, options.communityChat);

  app.get(AUTH_SESSION_PATH, (request, response) => {
    const token = parseCookie(request.headers.cookie, SESSION_COOKIE);
    const payload: SessionResponse = { user: config.devGmailLoginEnabled ? store.getUserBySession(token) : null };
    response.json(payload);
  });

  app.post(AUTH_GMAIL_PATH, (request, response) => {
    if (!config.devGmailLoginEnabled) {
      response.status(404).json({ error: 'Tính năng tài khoản chưa mở.' });
      return;
    }
    if (!allowWrite(`gmail:${request.ip ?? 'local'}`)) {
      response.status(429).json({ error: 'Thao tác quá nhanh, vui lòng thử lại sau ít phút.' });
      return;
    }
    const body = request.body as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      response.status(400).json({ error: 'Dữ liệu đăng nhập không hợp lệ.' });
      return;
    }
    if (!isGmailAddress(body.email)) {
      response.status(400).json({ error: 'Vui lòng dùng địa chỉ Gmail hợp lệ (@gmail.com).' });
      return;
    }
    const rawName = typeof body.displayName === 'string' ? body.displayName : '';
    const displayName = sanitizeText(rawName, 30) || 'Thành viên CVP';
    const rawClass = typeof body.classCohort === 'string' ? body.classCohort : '';
    const classCohort = sanitizeText(rawClass, 24) || undefined;

    const { sessionToken, user } = store.signInGmail({
      email: body.email,
      displayName,
      classCohort,
    });
    response.setHeader(
      'Set-Cookie',
      buildSessionCookie(sessionToken, 2592000, useSecureCookie(request)),
    );
    const payload: SessionResponse = { user };
    response.status(200).json(payload);
  });

  app.post(AUTH_LOGOUT_PATH, (request, response) => {
    const token = parseCookie(request.headers.cookie, SESSION_COOKIE);
    store.logout(token);
    response.setHeader('Set-Cookie', buildSessionCookie('', 0, useSecureCookie(request)));
    const payload: SessionResponse = { user: null };
    response.json(payload);
  });

  app.post(VERIFICATION_REQUEST_PATH, (request, response) => {
    if (!config.devGmailLoginEnabled) {
      response.status(404).json({ error: 'Tính năng tài khoản chưa mở.' });
      return;
    }
    if (!allowWrite(`verify:${request.ip ?? 'local'}`)) {
      response.status(429).json({ error: 'Thao tác quá nhanh, vui lòng thử lại sau ít phút.' });
      return;
    }
    const token = parseCookie(request.headers.cookie, SESSION_COOKIE);
    const body = request.body as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      response.status(400).json({ error: 'Dữ liệu xác thực không hợp lệ.' });
      return;
    }
    const messengerHandle = sanitizeText(typeof body.messengerHandle === 'string' ? body.messengerHandle : '', 80);
    if (messengerHandle.length < 2) {
      response.status(400).json({ error: 'Vui lòng nhập tên hoặc liên kết Messenger để admin đối chiếu.' });
      return;
    }
    const classCohort = sanitizeText(typeof body.classCohort === 'string' ? body.classCohort : '', 24) || undefined;
    const note = sanitizeText(typeof body.note === 'string' ? body.note : '', 160) || undefined;

    const result = store.submitVerificationRequest(token, { messengerHandle, classCohort, note });
    if (!result) {
      response.status(401).json({ error: 'Vui lòng đăng nhập bằng Gmail trước khi gửi yêu cầu xác thực.' });
      return;
    }
    response.status(200).json(result);
  });

  app.get(ADMIN_VERIFICATIONS_PATH, (request, response) => {
    if (!config.devGmailLoginEnabled) {
      response.status(404).json({ error: 'Tính năng tài khoản chưa mở.' });
      return;
    }
    if (!requireAdmin(request, response)) return;
    const payload: AdminVerificationsResponse = store.listAdminQueue();
    response.json(payload);
  });

  app.post(`${ADMIN_VERIFICATIONS_PATH}/:id/decision`, (request, response) => {
    if (!config.devGmailLoginEnabled) {
      response.status(404).json({ error: 'Tính năng tài khoản chưa mở.' });
      return;
    }
    if (!requireAdmin(request, response)) return;
    if (!allowWrite(`admin:${request.ip ?? 'local'}`)) {
      response.status(429).json({ error: 'Thao tác quá nhanh, vui lòng thử lại sau ít phút.' });
      return;
    }
    if (!isAdminReviewDecisionInput(request.body)) {
      response.status(400).json({ error: 'Quyết định duyệt phải là verified hoặc rejected.' });
      return;
    }
    const requestId = sanitizeText(String(request.params.id ?? ''), 40);
    const reviewNote = request.body.reviewNote ? sanitizeText(request.body.reviewNote, 160) : undefined;
    const updated = store.reviewVerificationRequest(requestId, request.body.decision, reviewNote);
    if (!updated) {
      response.status(404).json({ error: 'Không tìm thấy yêu cầu xác thực.' });
      return;
    }
    response.json({ request: updated });
  });

  app.use((request, response) => {
    void request;
    response.status(404).json({ error: 'Not found' });
  });

  const handleError: ErrorRequestHandler = (error, request, response, next) => {
    void request;
    if (response.headersSent) {
      next(error);
      return;
    }
    if (error instanceof SyntaxError && 'status' in error && error.status === 400) {
      response.status(400).json({ error: 'Invalid JSON payload' });
      return;
    }
    response.status(500).json({ error: 'Internal server error' });
  };
  app.use(handleError);

  return app;
}
