import { isAccountId } from './index.js';
import { isMultiplayerRecord } from './multiplayer.js';

export const COMMUNITY_CHAT_PATH = '/api/safety/chat';
export const CHAT_TEXT_LIMIT = 300;

export interface ChatMessage {
  id: string;
  alias: string;
  text: string;
  createdAt: string;
  own: boolean;
}

export interface ChatSnapshot {
  canSend: boolean;
  messages: ChatMessage[];
}

export function isChatText(value: unknown): value is string {
  return typeof value === 'string' && value.length <= CHAT_TEXT_LIMIT * 2
    && value === value.trim() && value.length > 0
    && !/[\p{Cc}\p{Cs}\p{Bidi_Control}]/u.test(value) && [...value].length <= CHAT_TEXT_LIMIT;
}

function isChatMessage(value: unknown): value is ChatMessage {
  return isMultiplayerRecord(value) && isAccountId(value.id)
    && typeof value.alias === 'string' && /^Người chơi [A-F0-9]{8}$/.test(value.alias)
    && isChatText(value.text) && typeof value.createdAt === 'string'
    && Number.isFinite(Date.parse(value.createdAt)) && typeof value.own === 'boolean';
}

export function isChatSnapshot(value: unknown): value is ChatSnapshot {
  return isMultiplayerRecord(value) && typeof value.canSend === 'boolean'
    && Array.isArray(value.messages) && value.messages.length <= 50 && value.messages.every(isChatMessage)
    && new Set(value.messages.map(message => message.id)).size === value.messages.length;
}
