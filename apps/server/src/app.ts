import crypto from 'node:crypto';
import express, { type ErrorRequestHandler, type Request, type Response } from 'express';
import {
  ADMIN_VERIFICATIONS_PATH,
  AUTH_CONFIG_PATH,
  AUTH_GMAIL_PATH,
  AUTH_LOGOUT_PATH,
  AUTH_SESSION_PATH,
  HEALTH_PATH,
  VERIFICATION_REQUEST_PATH,
  isAdminReviewDecisionInput,
  isGmailAddress,
  sanitizeText,
  type AdminVerificationsResponse,
  type AuthConfigResponse,
  type HealthResponse,
  type SessionResponse,
} from '@cvpverse/shared';
import type { AuthServerOptions } from './config.js';
import { VerificationStore } from './verificationStore.js';

const SESSION_COOKIE = 'cvp_session';

function parseCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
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

export function createApp(options: Partial<AuthServerOptions> = {}) {
  const config: AuthServerOptions = {
    googleClientId: options.googleClientId ?? null,
    adminReviewToken: options.adminReviewToken ?? null,
    messengerAdminUrl: options.messengerAdminUrl ?? null,
    dataFile: options.dataFile ?? null,
  };
  const store = new VerificationStore(config.dataFile);
  const allowWrite = createRateLimiter(40, 60_000);

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));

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

  app.get(AUTH_CONFIG_PATH, (_request, response) => {
    const payload: AuthConfigResponse = {
      googleClientId: config.googleClientId,
      devGmailLoginEnabled: !config.googleClientId,
      messengerAdminUrl: config.messengerAdminUrl,
      messengerConfigured: Boolean(config.messengerAdminUrl),
    };
    response.json(payload);
  });

  app.get(AUTH_SESSION_PATH, (request, response) => {
    const token = parseCookie(request.headers.cookie, SESSION_COOKIE);
    const payload: SessionResponse = { user: store.getUserBySession(token) };
    response.json(payload);
  });

  app.post(AUTH_GMAIL_PATH, (request, response) => {
    if (!allowWrite(`gmail:${request.ip ?? 'local'}`)) {
      response.status(429).json({ error: 'Thao tác quá nhanh, vui lòng thử lại sau ít phút.' });
      return;
    }
    const body = request.body as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      response.status(400).json({ error: 'Dữ liệu đăng nhập không hợp lệ.' });
      return;
    }
    if (config.googleClientId && (typeof body.idToken !== 'string' || !body.idToken.trim())) {
      response.status(401).json({ error: 'Yêu cầu mã xác thực Google OAuth hợp lệ.' });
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
      `${SESSION_COOKIE}=${encodeURIComponent(sessionToken)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000`,
    );
    const payload: SessionResponse = { user };
    response.status(200).json(payload);
  });

  app.post(AUTH_LOGOUT_PATH, (request, response) => {
    const token = parseCookie(request.headers.cookie, SESSION_COOKIE);
    store.logout(token);
    response.setHeader('Set-Cookie', `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
    const payload: SessionResponse = { user: null };
    response.json(payload);
  });

  app.post(VERIFICATION_REQUEST_PATH, (request, response) => {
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
    if (!requireAdmin(request, response)) return;
    const payload: AdminVerificationsResponse = store.listAdminQueue();
    response.json(payload);
  });

  app.post(`${ADMIN_VERIFICATIONS_PATH}/:id/decision`, (request, response) => {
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
