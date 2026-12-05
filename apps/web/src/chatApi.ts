import {
  ACCOUNT_CONTEXT_HEADER, COMMUNITY_CHAT_PATH, isChatSnapshot, isMultiplayerRecord,
  type ChatSnapshot, type ReportReason,
} from '@cvpverse/shared';

export type ChatWrite =
  | { action: 'send'; id: string; text: string }
  | { action: 'block' | 'mute'; id: string }
  | { action: 'report'; id: string; reason: ReportReason };

export class ChatError extends Error {
  constructor(readonly status: number) {
    super('Không thể hoàn tất thao tác trong kênh.');
  }
}

async function requestChat(
  body: { action: 'read'; token?: string } | ChatWrite,
  accountId: string | undefined,
  signal: AbortSignal,
): Promise<unknown> {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  if (accountId) headers.set(ACCOUNT_CONTEXT_HEADER, accountId);
  const response = await fetch(COMMUNITY_CHAT_PATH, {
    method: 'POST',
    headers,
    credentials: accountId ? 'same-origin' : 'omit',
    cache: 'no-store',
    body: JSON.stringify(body),
    signal: AbortSignal.any([signal, AbortSignal.timeout(7_000)]),
  });
  if (!response.ok) throw new ChatError(response.status);
  return response.json();
}

export async function readChat(accountId: string | undefined, token: string | undefined, signal: AbortSignal): Promise<ChatSnapshot> {
  const data = await requestChat({ action: 'read', ...(!accountId && { token }) }, accountId, signal);
  if (!isChatSnapshot(data)) throw new ChatError(503);
  return data;
}

export async function writeChat(input: ChatWrite, accountId: string, signal: AbortSignal) {
  const data = await requestChat(input, accountId, signal);
  if (!isMultiplayerRecord(data) || data.ok !== true) throw new ChatError(503);
}

export function createChatNonce(): string {
  // getRandomValues works on the HTTP LAN playtest as well as HTTPS.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = ((bytes[6] ?? 0) & 15) | 64;
  bytes[8] = ((bytes[8] ?? 0) & 63) | 128;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
