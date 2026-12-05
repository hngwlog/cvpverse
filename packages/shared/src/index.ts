export * from './multiplayer.js';
export * from './safety.js';
export * from './chat.js';

export const HEALTH_PATH = '/health';
export const AUTH_CONFIG_PATH = '/api/auth/config';
export const AUTH_SESSION_PATH = '/api/auth/session';
export const AUTH_GMAIL_PATH = '/api/auth/gmail';
export const AUTH_LOGOUT_PATH = '/api/auth/logout';
export const AUTH_GOOGLE_PATH = '/api/auth/google';
export const AUTH_CALLBACK_PATH = '/api/auth/callback';
export const ACCOUNT_PROFILE_PATH = '/api/profile';
export const ACCOUNT_PROFILE_IMPORT_PATH = '/api/profile/import';
export const ACCOUNT_CONTEXT_HEADER = 'X-CVP-Account';
export const VERIFICATION_REQUEST_PATH = '/api/verification/request';
export const ADMIN_VERIFICATIONS_PATH = '/api/admin/verifications';

export interface HealthResponse {
  status: 'ok';
}

export type AuthMode = 'guest' | 'gmail';
export type VerificationStatus = 'unverified' | 'pending' | 'verified' | 'rejected';

export interface AuthConfigResponse {
  googleClientId: string | null;
  googleOAuthEnabled?: boolean;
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
  account?: AccountIdentity;
}

export interface AccountIdentity {
  id: string;
  membership: 'unverified' | 'verified';
  ageEligibility: 'unknown' | 'minor' | 'adult';
}

export interface AccountProfile {
  displayName: string;
  cohort: string;
  className: string;
  appearance: {
    hairStyle: 'short' | 'long';
    clothing: 'uniform' | 'casual';
    pants: 'navy' | 'charcoal' | 'pleated';
    accessory: 'none' | 'glasses';
    skinColor: string;
    hairColor: string;
    accentColor: string;
  };
}

export interface AccountProfileResponse {
  profile: AccountProfile | null;
}

export const PROFILE_COHORTS = ['', 'K30', 'K29', 'K28', 'K27', 'K26', 'K25', 'K24', 'K23', 'Cựu HS', 'Khách'] as const;
export const PROFILE_CLASSES = [
  '', 'Chuyên Toán', 'Chuyên Tin', 'Chuyên Lý', 'Chuyên Hóa', 'Chuyên Sinh', 'Chuyên Văn',
  'Chuyên Sử', 'Chuyên Địa', 'Chuyên Anh', 'Chuyên Pháp', 'Chuyên Nhật', 'Khác',
] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isAccountId(value: unknown): value is string {
  return typeof value === 'string' && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value);
}

function isAccountIdentity(value: unknown): value is AccountIdentity {
  return isRecord(value)
    && isAccountId(value.id)
    && (value.membership === 'unverified' || value.membership === 'verified')
    && (value.ageEligibility === 'unknown' || value.ageEligibility === 'minor' || value.ageEligibility === 'adult');
}

/** Keep emails, dates, numeric identifiers and invisible controls out of account aliases and cards. */
export function normalizeAlias(value: string): string | null {
  const alias = value.normalize('NFC').trim().replace(/ +/g, ' ');
  return alias.length <= 30 && /^(?:\p{L}\p{M}*)+(?:[ '’-](?:\p{L}\p{M}*)+)*$/u.test(alias) ? alias : null;
}

export function isAccountProfile(value: unknown): value is AccountProfile {
  if (!isRecord(value) || Object.keys(value).length !== 4 || !isRecord(value.appearance)) return false;
  const { displayName, cohort, className, appearance } = value;
  return typeof displayName === 'string'
    && displayName === normalizeAlias(displayName)
    && PROFILE_COHORTS.some(option => option === cohort)
    && PROFILE_CLASSES.some(option => option === className)
    && Object.keys(appearance).length === 7
    && (appearance.hairStyle === 'short' || appearance.hairStyle === 'long')
    && (appearance.clothing === 'uniform' || appearance.clothing === 'casual')
    && (appearance.pants === 'navy' || appearance.pants === 'charcoal' || appearance.pants === 'pleated')
    && (appearance.accessory === 'none' || appearance.accessory === 'glasses')
    && [appearance.skinColor, appearance.hairColor, appearance.accentColor]
      .every(color => typeof color === 'string' && /^#[\da-f]{6}$/i.test(color));
}

export function isAccountProfileResponse(value: unknown): value is AccountProfileResponse {
  return isRecord(value) && (value.profile === null || isAccountProfile(value.profile));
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
  if (!isRecord(value)) return false;
  return value.account === undefined
    ? value.user === null || isUserProfileSummary(value.user)
    : value.user === null && isAccountIdentity(value.account);
}

export function isAuthConfigResponse(value: unknown): value is AuthConfigResponse {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    (record.googleClientId === null || typeof record.googleClientId === 'string') &&
    (record.googleOAuthEnabled === undefined || typeof record.googleOAuthEnabled === 'boolean') &&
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
