import { createHash } from 'node:crypto';
import { isAccountId, isAccountProfile, normalizeAlias, type AccountIdentity, type AccountProfile } from '@cvpverse/shared';
import type { SupabaseAuthOptions } from './config.js';

export interface Credentials {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

class UpstreamError extends Error {
  constructor(readonly status: number) {
    super('Supabase request failed');
  }
}

function isInvalidCredential(error: unknown): boolean {
  return error instanceof UpstreamError && [400, 401, 403, 422].includes(error.status);
}

export class SupabaseAuth {
  constructor(private readonly options: SupabaseAuthOptions) {}

  googleAuthorizeUrl(callbackUrl: URL, verifier: string): URL {
    const url = new URL('/auth/v1/authorize', this.options.url);
    url.searchParams.set('provider', 'google');
    url.searchParams.set('redirect_to', callbackUrl.toString());
    url.searchParams.set('code_challenge_method', 's256');
    url.searchParams.set('code_challenge', createHash('sha256').update(verifier).digest('base64url'));
    return url;
  }

  async exchangeCode(code: string, verifier: string): Promise<Credentials | null> {
    return this.requestCredentials('pkce', { auth_code: code, code_verifier: verifier });
  }

  async refresh(refreshToken: string): Promise<Credentials | null> {
    return this.requestCredentials('refresh_token', { refresh_token: refreshToken });
  }

  private async requestCredentials(grantType: string, body: object): Promise<Credentials | null> {
    try {
      const result = await this.request(`/auth/v1/token?grant_type=${grantType}`, { method: 'POST', body });
      if (!isRecord(result)
        || typeof result.access_token !== 'string' || !result.access_token
        || typeof result.refresh_token !== 'string' || !result.refresh_token
        || typeof result.expires_in !== 'number' || !Number.isFinite(result.expires_in)
        || result.expires_in < 0) {
        throw new Error('Supabase returned invalid credentials');
      }
      return {
        accessToken: result.access_token,
        refreshToken: result.refresh_token,
        expiresAt: Math.min(
          Date.now() + result.expires_in * 1_000,
          typeof result.expires_at === 'number' && Number.isFinite(result.expires_at)
            ? result.expires_at * 1_000 : Infinity,
        ),
      };
    } catch (error) {
      if (isInvalidCredential(error)) return null;
      throw error;
    }
  }

  async getUserId(accessToken: string): Promise<string | null> {
    try {
      const result = await this.request('/auth/v1/user', { accessToken });
      return isRecord(result) && isAccountId(result.id) && result.is_anonymous !== true ? result.id : null;
    } catch (error) {
      if (isInvalidCredential(error)) return null;
      throw error;
    }
  }

  async logout(accessToken: string): Promise<boolean> {
    try {
      await this.request('/auth/v1/logout?scope=local', { method: 'POST', accessToken });
      return true;
    } catch (error) {
      if (isInvalidCredential(error)) return false;
      throw error;
    }
  }

  async readIdentity(id: string, accessToken: string): Promise<AccountIdentity> {
    const [membershipRow, ageRow] = await Promise.all([
      this.readOwnRow('cvp_memberships', id, accessToken, 'status'),
      this.readOwnRow('cvp_age_eligibility', id, accessToken, 'status'),
    ]);
    const age = ageRow?.status;
    return {
      id,
      membership: membershipRow?.status === 'verified' ? 'verified' : 'unverified',
      ageEligibility: age === 'minor' || age === 'adult' ? age : 'unknown',
    };
  }

  async readProfile(userId: string, accessToken: string): Promise<AccountProfile | null> {
    const row = await this.readOwnRow('cvp_profiles', userId, accessToken, 'display_name,cohort,class_name,appearance');
    return row ? this.toProfile(row) : null;
  }

  async writeProfile(userId: string, accessToken: string, profile: AccountProfile, importOnly: boolean) {
    try {
      const result = await this.request('/rest/v1/cvp_profiles?select=user_id,display_name,cohort,class_name,appearance', {
        method: 'POST',
        accessToken,
        prefer: importOnly ? 'return=representation' : 'resolution=merge-duplicates,return=representation',
        body: {
          user_id: userId,
          display_name: profile.displayName,
          cohort: profile.cohort,
          class_name: profile.className,
          appearance: profile.appearance,
        },
      });
      const row = this.ownRow(result, userId);
      if (!row) throw new Error('Supabase did not return the saved profile');
      return this.toProfile(row);
    } catch (error) {
      if (importOnly && error instanceof UpstreamError && error.status === 409) return null;
      throw error;
    }
  }

  private async readOwnRow(table: string, id: string, accessToken: string, fields: string) {
    const search = new URLSearchParams({ user_id: `eq.${id}`, select: `user_id,${fields}` });
    const result = await this.request(`/rest/v1/${table}?${search}`, { accessToken });
    return this.ownRow(result, id);
  }

  private ownRow(result: unknown, userId: string) {
    if (Array.isArray(result)) {
      if (result.length === 0) return null;
      const row: unknown = result[0];
      if (result.length === 1 && isRecord(row) && row.user_id === userId) return row;
    }
    throw new Error('Supabase returned an unexpected account row');
  }

  private toProfile(row: Record<string, unknown>): AccountProfile {
    const profile = {
      // PostgreSQL's locale-dependent character classes are not identical to JavaScript Unicode
      // categories. Keep unsupported aliases editable without ever returning the raw value.
      displayName: typeof row.display_name === 'string' ? normalizeAlias(row.display_name) ?? 'Người chơi' : '',
      cohort: row.cohort,
      className: row.class_name,
      appearance: row.appearance,
    };
    if (!isAccountProfile(profile)) throw new Error('Supabase returned an invalid profile');
    return profile;
  }

  private async request(path: string, options: { method?: 'POST'; body?: object; accessToken?: string; prefer?: string } = {}): Promise<unknown> {
    const headers = new Headers({ apikey: this.options.publishableKey });
    if (options.accessToken) headers.set('Authorization', `Bearer ${options.accessToken}`);
    if (options.body) headers.set('Content-Type', 'application/json');
    if (options.prefer) headers.set('Prefer', options.prefer);
    const response = await fetch(new URL(path, this.options.url), {
      method: options.method ?? 'GET',
      headers,
      ...(options.body ? { body: JSON.stringify(options.body) } : {}),
      redirect: 'error',
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new UpstreamError(response.status);
    }
    return response.status === 204 ? null : response.json();
  }
}
