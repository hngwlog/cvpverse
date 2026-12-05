import {
  ACCOUNT_CONTEXT_HEADER, SAFETY_REPORT_REASONS, isAccountId, isChatSnapshot, isChatText,
  isMultiplayerRecord, isMultiplayerToken,
} from '@cvpverse/shared';
import type { Request } from 'express';
import type { ReturnTypeOfMultiplayer } from './multiplayer.js';

export function readChatInput(value: unknown) {
  if (!isMultiplayerRecord(value)) return null;
  const { action, token, id, text, reason, roomToken } = value;
  const size = Object.keys(value).length;
  if (action === 'read' && (size === 1 || (size === 2 && isMultiplayerToken(token)))) {
    return { action, token: isMultiplayerToken(token) ? token : undefined };
  }
  if (!isAccountId(id)) return null;
  if (action === 'send' && (size === 3 || (size === 4 && isMultiplayerToken(roomToken)))
    && typeof text === 'string' && isChatText(text.trim())) {
    return { action, id, text: text.trim(), roomToken: isMultiplayerToken(roomToken) ? roomToken : undefined };
  }
  if ((action === 'block' || action === 'mute') && size === 2) return { action, id };
  if (action === 'report' && size === 3 && SAFETY_REPORT_REASONS.some(code => code === reason)) {
    return { action, id, reason };
  }
  return null;
}

export function readChatGuest(request: Request, multiplayer: ReturnTypeOfMultiplayer | undefined, token: string | undefined) {
  if (!token || request.get(ACCOUNT_CONTEXT_HEADER) !== undefined) return null;
  return multiplayer?.chatGuestVisibility(token) ?? null;
}

export function publicChatSnapshot(value: unknown, canSend: boolean) {
  if (!isChatSnapshot(value) || value.canSend !== canSend) throw new Error('Invalid chat snapshot');
  return {
    canSend,
    messages: value.messages.map(({ id, alias, text, createdAt, own }) =>
      ({ id, alias, text, createdAt, own: canSend && own })),
  };
}
