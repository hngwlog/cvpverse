import {
  ACCOUNT_CONTEXT_HEADER, CHAT_TEXT_LIMIT, isAccountId, isMultiplayerMapId, isMultiplayerRecord,
  type DecisionAction, type DecisionReason, type MultiplayerMapId, type ReportReason, type RoomSafetyAction,
} from '@cvpverse/shared';
export type { DecisionAction, DecisionReason, ReportReason, RoomSafetyAction } from '@cvpverse/shared';

export const REPORT_REASONS = {
  harassment: 'Quấy rối',
  unsafe_behavior: 'Hành vi không an toàn',
  spam: 'Gây rối hoặc spam',
  other: 'Lý do khác',
} as const satisfies Record<ReportReason, string>;

export const DECISION_REASONS = {
  confirmed: 'Đã xác nhận vi phạm',
  insufficient_evidence: 'Chưa đủ căn cứ',
  safety_risk: 'Có nguy cơ mất an toàn',
} as const satisfies Record<DecisionReason, string>;

function isRoomAlias(value: unknown): value is string {
  return typeof value === 'string' && /^(Khách|Người chơi) [\dA-F]{8}$/.test(value);
}

function memberOf<T extends object>(value: unknown, options: T): value is Extract<keyof T, string> {
  return typeof value === 'string' && Object.hasOwn(options, value);
}

export const isReportReason = (value: unknown): value is ReportReason => memberOf(value, REPORT_REASONS);
export const isDecisionReason = (value: unknown): value is DecisionReason => memberOf(value, DECISION_REASONS);

async function safetyRequest(path: string, options: {
  signal?: AbortSignal;
  accountId?: string;
  body?: object;
  guest?: boolean;
} = {}): Promise<Response> {
  const headers = new Headers();
  if (options.accountId) headers.set(ACCOUNT_CONTEXT_HEADER, options.accountId);
  if (options.body) headers.set('Content-Type', 'application/json');
  return fetch(`/api/safety/${path}`, {
    method: options.body ? 'POST' : 'GET',
    headers,
    credentials: options.guest ? 'omit' : 'same-origin',
    cache: 'no-store',
    signal: options.signal,
    body: options.body && JSON.stringify(options.body),
  });
}

function ensureSuccess(response: Response) {
  if (response.ok) return;
  const messages: Record<number, string> = {
    401: 'Phiên không còn hợp lệ. Vui lòng kết nối hoặc đăng nhập lại.',
    403: 'Bạn không có quyền thực hiện thao tác này.',
    404: 'Không tìm thấy mục này hoặc người chơi đã rời phòng.',
    409: 'Trạng thái đã thay đổi. Vui lòng tải lại và kiểm tra.',
    429: 'Bạn thao tác quá nhanh. Vui lòng thử lại sau.',
  };
  throw new Error(messages[response.status] ?? 'Không thể hoàn tất thao tác lúc này.');
}

export interface SafetyFeatures {
  available: boolean;
  chat?: boolean;
  privacyHelpUrl?: string;
}

function safeHelpUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && url.hostname && !url.username && !url.password) return url.href;
  } catch { /* An invalid configured link is not displayed. */ }
}

export async function fetchSafetyFeatures(signal: AbortSignal): Promise<SafetyFeatures> {
  const response = await safetyRequest('features', { signal, guest: true });
  if (!response.ok) return { available: false };
  const value: unknown = await response.json();
  return isMultiplayerRecord(value)
    ? { available: value.available === true, chat: value.chat === true, privacyHelpUrl: safeHelpUrl(value.privacyHelpUrl) }
    : { available: false };
}

export async function postRoomSafety(
  token: string, target: string, input: RoomSafetyAction, accountId: string | undefined, signal: AbortSignal,
) {
  ensureSuccess(await safetyRequest('room', { accountId, signal, guest: !accountId, body: { token, target, ...input } }));
}

export async function fetchModerationAccess(accountId: string, signal: AbortSignal): Promise<boolean> {
  const response = await safetyRequest('access', { signal, accountId });
  if (!response.ok) return false;
  const value: unknown = await response.json();
  return isMultiplayerRecord(value) && value.moderator === true;
}

function readQueueItem(value: unknown) {
  if (!isMultiplayerRecord(value) || !isAccountId(value.id)
    || typeof value.createdAt !== 'string' || !Number.isFinite(Date.parse(value.createdAt))) {
    throw new Error('Hàng đợi có dữ liệu không hợp lệ.');
  }
  return { id: value.id, createdAt: value.createdAt };
}

export async function fetchModerationQueue(accountId: string, signal: AbortSignal) {
  const response = await safetyRequest('queue', { signal, accountId });
  ensureSuccess(response);
  const value: unknown = await response.json();
  if (!isMultiplayerRecord(value) || !Array.isArray(value.reports) || !Array.isArray(value.deletions)) {
    throw new Error('Hàng đợi có dữ liệu không hợp lệ.');
  }
  return {
    reports: value.reports.map((report: unknown) => {
      if (!isMultiplayerRecord(report) || !isReportReason(report.reason) || !isRoomAlias(report.targetAlias)
        || (report.chatText !== undefined && report.chatText !== null
          && (report.mapId !== 'community-chat' || typeof report.chatText !== 'string' || report.chatText.length > CHAT_TEXT_LIMIT * 2))) {
        throw new Error('Báo cáo có dữ liệu không hợp lệ.');
      }
      const mapId: MultiplayerMapId | 'community-chat' | null = report.mapId === 'community-chat' || isMultiplayerMapId(report.mapId)
        ? report.mapId : null;
      if (!mapId) throw new Error('Nguồn báo cáo không hợp lệ.');
      return {
        ...readQueueItem(report), reason: report.reason, mapId, targetAlias: report.targetAlias,
        chatText: typeof report.chatText === 'string' ? report.chatText : undefined,
      };
    }),
    deletions: value.deletions.map(readQueueItem),
  };
}
export type ModerationQueue = Awaited<ReturnType<typeof fetchModerationQueue>>;

export async function postModerationDecision(
  accountId: string, id: string, action: DecisionAction, reason: DecisionReason, signal: AbortSignal,
) {
  ensureSuccess(await safetyRequest('decision', { accountId, signal, body: { id, action, reason } }));
}

export async function requestDataDeletion(accountId: string, signal: AbortSignal) {
  ensureSuccess(await safetyRequest('deletion', { accountId, signal, body: {} }));
}

export interface SafetyRelationship {
  id: string;
  kind: 'block' | 'mute';
  alias?: string;
}

export async function fetchSafetyRelationships(accountId: string, signal: AbortSignal): Promise<SafetyRelationship[]> {
  const response = await safetyRequest('relationships', { accountId, signal });
  ensureSuccess(response);
  const value: unknown = await response.json();
  if (!isMultiplayerRecord(value) || !Array.isArray(value.relationships)) {
    throw new Error('Danh sách chặn và tắt tiếng không hợp lệ.');
  }
  return value.relationships.map((item: unknown) => {
    if (!isMultiplayerRecord(item) || typeof item.id !== 'string' || !/^[\w-]{43}$/.test(item.id)
      || (item.kind !== 'block' && item.kind !== 'mute')) {
      throw new Error('Mục chặn hoặc tắt tiếng không hợp lệ.');
    }
    return { id: item.id, kind: item.kind, alias: isRoomAlias(item.alias) ? item.alias : undefined };
  });
}

export async function removeSafetyRelationship(accountId: string, id: string, signal: AbortSignal) {
  ensureSuccess(await safetyRequest('relationships', { accountId, signal, body: { id } }));
}
