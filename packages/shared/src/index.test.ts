import { describe, expect, it } from 'vitest';
import {
  HEALTH_PATH,
  isAdminReviewDecisionInput,
  isAuthConfigResponse,
  isGmailAddress,
  isHealthResponse,
  isSessionResponse,
  isUserProfileSummary,
  sanitizeText,
} from './index.js';

describe('health contract', () => {
  it('uses the expected endpoint and accepts a healthy response', () => {
    expect(HEALTH_PATH).toBe('/health');
    expect(isHealthResponse({ status: 'ok' })).toBe(true);
  });

  it.each([null, 'ok', {}, { status: 'error' }, { status: 1 }])(
    'rejects invalid response %j',
    (payload) => {
      expect(isHealthResponse(payload)).toBe(false);
    },
  );
});

describe('auth and verification contracts', () => {
  it('accepts valid Gmail addresses and rejects non-Gmail or malformed addresses', () => {
    expect(isGmailAddress('hocsinh.cvp@gmail.com')).toBe(true);
    expect(isGmailAddress('alumni+k30@googlemail.com')).toBe(true);
    expect(isGmailAddress('student@outlook.com')).toBe(false);
    expect(isGmailAddress('bad email@gmail.com')).toBe(false);
    expect(isGmailAddress('')).toBe(false);
  });

  it('sanitizes control characters and HTML brackets safely', () => {
    expect(sanitizeText('  <b>Mây</b>\n  K32  ', 30)).toBe('b Mây /b K32');
    expect(sanitizeText('a'.repeat(50), 10)).toBe('aaaaaaaaaa');
  });

  it('validates public user profiles and rejects payloads leaking raw email', () => {
    const valid = {
      id: 'usr-1',
      displayName: 'Mây',
      authMode: 'gmail',
      verificationStatus: 'verified',
      verificationCode: 'CVP-AB12',
      badgeLabel: 'CVP đã xác thực',
    };
    expect(isUserProfileSummary(valid)).toBe(true);
    expect(isSessionResponse({ user: valid })).toBe(true);
    expect(isSessionResponse({ user: null })).toBe(true);
    expect(isUserProfileSummary({ ...valid, email: 'leak@gmail.com' })).toBe(false);
  });

  it('validates auth config and admin review decisions', () => {
    expect(isAuthConfigResponse({
      googleClientId: null,
      devGmailLoginEnabled: true,
      messengerAdminUrl: 'https://m.me/cvpverse',
      messengerConfigured: true,
    })).toBe(true);
    expect(isAdminReviewDecisionInput({ decision: 'verified', reviewNote: 'Đã đối chiếu Messenger' })).toBe(true);
    expect(isAdminReviewDecisionInput({ decision: 'rejected' })).toBe(true);
    expect(isAdminReviewDecisionInput({ decision: 'pending' })).toBe(false);
  });
});
