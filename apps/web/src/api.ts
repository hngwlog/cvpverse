import {
  ADMIN_VERIFICATIONS_PATH,
  ACCOUNT_CONTEXT_HEADER,
  ACCOUNT_PROFILE_IMPORT_PATH,
  ACCOUNT_PROFILE_PATH,
  AUTH_CONFIG_PATH,
  AUTH_GMAIL_PATH,
  AUTH_LOGOUT_PATH,
  AUTH_SESSION_PATH,
  VERIFICATION_REQUEST_PATH,
  isAccountProfileResponse,
  isAuthConfigResponse,
  isSessionResponse,
  type AdminReviewDecisionInput,
  type AdminVerificationsResponse,
  type AccountProfile,
  type AuthConfigResponse,
  type GmailLoginInput,
  type SessionResponse,
  type UserProfileSummary,
  type VerificationRequestInput,
  type VerificationRequestRecord,
} from '@cvpverse/shared';

export const DEFAULT_AUTH_CONFIG: AuthConfigResponse = {
  googleClientId: null,
  devGmailLoginEnabled: false,
  messengerAdminUrl: null,
  messengerConfigured: false,
};

async function readErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const body = (await response.json()) as { error?: unknown };
    if (typeof body.error === 'string' && body.error.trim()) return body.error;
  } catch {
    // Ignore non-JSON error bodies.
  }
  return fallback;
}

export async function fetchAuthConfig(signal?: AbortSignal): Promise<AuthConfigResponse> {
  try {
    const response = await fetch(AUTH_CONFIG_PATH, { signal });
    if (!response.ok) return DEFAULT_AUTH_CONFIG;
    const data: unknown = await response.json();
    return isAuthConfigResponse(data) ? data : DEFAULT_AUTH_CONFIG;
  } catch {
    return DEFAULT_AUTH_CONFIG;
  }
}

export async function fetchSession(signal?: AbortSignal): Promise<SessionResponse> {
  try {
    const response = await fetch(AUTH_SESSION_PATH, { signal, credentials: 'same-origin', cache: 'no-store' });
    if (!response.ok) return { user: null };
    const data: unknown = await response.json();
    return isSessionResponse(data) ? data : { user: null };
  } catch {
    return { user: null };
  }
}

export async function loginWithGmail(input: GmailLoginInput): Promise<UserProfileSummary> {
  const response = await fetch(AUTH_GMAIL_PATH, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    throw new Error(await readErrorMessage(response, 'Không thể đăng nhập bằng Gmail lúc này.'));
  }
  const data: unknown = await response.json();
  if (!isSessionResponse(data) || !data.user) {
    throw new Error('Phản hồi đăng nhập không hợp lệ.');
  }
  return data.user;
}

export async function logoutSession(): Promise<void> {
  const response = await fetch(AUTH_LOGOUT_PATH, { method: 'POST', credentials: 'same-origin' });
  if (!response.ok) throw new Error('Không thể xác nhận đăng xuất. Vui lòng thử lại.');
}

export class AccountRequestError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

async function readAccountProfile(response: Response): Promise<AccountProfile | null> {
  if (!response.ok) {
    const message = response.status === 401
      ? 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
      : response.status === 409
        ? 'Tài khoản đã thay đổi hoặc đã có hồ sơ. Vui lòng kiểm tra lại.'
        : 'Không thể tải hoặc lưu hồ sơ. Vui lòng thử lại.';
    throw new AccountRequestError(response.status, message);
  }
  const data: unknown = await response.json();
  if (!isAccountProfileResponse(data)) throw new Error('Máy chủ trả về hồ sơ không hợp lệ.');
  return data.profile;
}

export async function fetchAccountProfile(accountId: string, signal?: AbortSignal): Promise<AccountProfile | null> {
  const response = await fetch(ACCOUNT_PROFILE_PATH, {
    signal,
    cache: 'no-store',
    credentials: 'same-origin',
    headers: { [ACCOUNT_CONTEXT_HEADER]: accountId },
  });
  return readAccountProfile(response);
}

export async function saveAccountProfile(accountId: string, profile: AccountProfile, importGuest: boolean): Promise<AccountProfile> {
  const response = await fetch(importGuest ? ACCOUNT_PROFILE_IMPORT_PATH : ACCOUNT_PROFILE_PATH, {
    method: importGuest ? 'POST' : 'PUT',
    credentials: 'same-origin',
    headers: {
      [ACCOUNT_CONTEXT_HEADER]: accountId,
      'content-type': 'application/json',
    },
    body: JSON.stringify(importGuest ? { consent: true, profile } : profile),
  });
  const saved = await readAccountProfile(response);
  if (!saved) throw new Error('Máy chủ không trả về hồ sơ đã lưu.');
  return saved;
}

export async function submitVerificationRequest(
  input: VerificationRequestInput,
): Promise<{ user: UserProfileSummary; request: VerificationRequestRecord }> {
  const response = await fetch(VERIFICATION_REQUEST_PATH, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    throw new Error(await readErrorMessage(response, 'Không thể gửi yêu cầu xác thực lúc này.'));
  }
  return (await response.json()) as { user: UserProfileSummary; request: VerificationRequestRecord };
}

export async function fetchAdminVerifications(token: string): Promise<AdminVerificationsResponse> {
  const response = await fetch(ADMIN_VERIFICATIONS_PATH, {
    headers: { authorization: `Bearer ${token}` },
  });
  if (!response.ok) {
    throw new Error(await readErrorMessage(response, 'Không thể tải danh sách chờ duyệt.'));
  }
  return (await response.json()) as AdminVerificationsResponse;
}

export async function submitAdminDecision(
  token: string,
  requestId: string,
  decision: AdminReviewDecisionInput,
): Promise<VerificationRequestRecord> {
  const response = await fetch(`${ADMIN_VERIFICATIONS_PATH}/${encodeURIComponent(requestId)}/decision`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(decision),
  });
  if (!response.ok) {
    throw new Error(await readErrorMessage(response, 'Không thể lưu quyết định duyệt.'));
  }
  const data = (await response.json()) as { request: VerificationRequestRecord };
  return data.request;
}
