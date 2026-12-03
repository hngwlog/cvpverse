export const HEALTH_PATH = '/health';
export const AUTH_CONFIG_PATH = '/api/auth/config';
export const AUTH_SESSION_PATH = '/api/auth/session';
export const AUTH_GMAIL_PATH = '/api/auth/gmail';
export const AUTH_LOGOUT_PATH = '/api/auth/logout';
export const VERIFICATION_REQUEST_PATH = '/api/verification/request';
export const ADMIN_VERIFICATIONS_PATH = '/api/admin/verifications';

export interface HealthResponse {
  status: 'ok';
}

export type AuthMode = 'guest' | 'gmail';
export type VerificationStatus = 'unverified' | 'pending' | 'verified' | 'rejected';

export interface AuthConfigResponse {
  googleClientId: string | null;
  devGmailLoginEnabled: boolean;
  messengerAdminUrl: string | null;
  messengerConfigured: boolean;
}

/** Public-safe user profile summary: intentionally excludes email, exact DOB, and private student IDs. */
export interface UserProfileSummary {
  id: string;
  displayName: string;
  authMode: AuthMode;
  verificationStatus: VerificationStatus;
  verificationCode: string;
  classCohort?: string;
  badgeLabel?: string;
  messengerHandle?: string;
  reviewedAt?: string;
  reviewNote?: string;
}

export interface SessionResponse {
  user: UserProfileSummary | null;
}

export interface GmailLoginInput {
  email: string;
  displayName: string;
  classCohort?: string;
  idToken?: string;
}

export interface VerificationRequestInput {
  messengerHandle: string;
  classCohort?: string;
  note?: string;
}

export interface VerificationRequestRecord {
  id: string;
  userId: string;
  displayName: string;
  verificationCode: string;
  messengerHandle: string;
  classCohort?: string;
  note?: string;
  status: VerificationStatus;
  createdAt: string;
  reviewedAt?: string;
  reviewNote?: string;
}

export interface AdminReviewDecisionInput {
  decision: 'verified' | 'rejected';
  reviewNote?: string;
}

export interface AdminAuditEntry {
  id: string;
  requestId: string;
  userId: string;
  previousStatus: VerificationStatus;
  nextStatus: 'verified' | 'rejected';
  reviewNote?: string;
  at: string;
}

export interface AdminVerificationsResponse {
  requests: VerificationRequestRecord[];
  auditLog: AdminAuditEntry[];
}

export function isHealthResponse(value: unknown): value is HealthResponse {
  return (
    typeof value === 'object' &&
    value !== null &&
    'status' in value &&
    value.status === 'ok'
  );
}

/** Collapse whitespace and strip control characters & angle brackets to avoid unsafe HTML text. */
export function sanitizeText(value: string, maxLength: number): string {
  let clean = '';
  for (const ch of value) {
    const code = ch.charCodeAt(0);
    if (code < 32 || code === 127 || ch === '<' || ch === '>') {
      clean += ' ';
    } else {
      clean += ch;
    }
  }
  return clean.replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

const GMAIL_REGEX = /^[a-z0-9](?:[a-z0-9._%+-]{0,62}[a-z0-9])?@(?:gmail\.com|googlemail\.com)$/i;

export function isGmailAddress(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length <= 120 && GMAIL_REGEX.test(value.trim());
}

export function isVerificationStatus(value: unknown): value is VerificationStatus {
  return value === 'unverified' || value === 'pending' || value === 'verified' || value === 'rejected';
}

export function isUserProfileSummary(value: unknown): value is UserProfileSummary {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === 'string' &&
    record.id.length > 0 &&
    typeof record.displayName === 'string' &&
    record.displayName.length > 0 &&
    (record.authMode === 'guest' || record.authMode === 'gmail') &&
    isVerificationStatus(record.verificationStatus) &&
    typeof record.verificationCode === 'string' &&
    record.verificationCode.length > 0 &&
    !('email' in record)
  );
}

export function isSessionResponse(value: unknown): value is SessionResponse {
  if (typeof value !== 'object' || value === null || !('user' in value)) return false;
  const user = (value as Record<string, unknown>).user;
  return user === null || isUserProfileSummary(user);
}

export function isAuthConfigResponse(value: unknown): value is AuthConfigResponse {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    (record.googleClientId === null || typeof record.googleClientId === 'string') &&
    typeof record.devGmailLoginEnabled === 'boolean' &&
    (record.messengerAdminUrl === null || typeof record.messengerAdminUrl === 'string') &&
    typeof record.messengerConfigured === 'boolean'
  );
}

export function isAdminReviewDecisionInput(value: unknown): value is AdminReviewDecisionInput {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  if (record.decision !== 'verified' && record.decision !== 'rejected') return false;
  if (record.reviewNote !== undefined && typeof record.reviewNote !== 'string') return false;
  return true;
}
