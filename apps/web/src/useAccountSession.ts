import type { AccountIdentity, AccountProfile, UserProfileSummary } from '@cvpverse/shared';
import { useCallback, useRef, useState } from 'react';
import { AccountRequestError, fetchAccountProfile, fetchSession, logoutSession, saveAccountProfile } from './api';

interface GoogleAccount {
  identity: AccountIdentity;
  profile: AccountProfile | null;
  loaded: boolean;
}

export function useAccountSession() {
  const [legacyAccount, setLegacyAccount] = useState<UserProfileSummary | null>(null);
  const [googleAccount, setGoogleAccount] = useState<GoogleAccount | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const version = useRef(0);
  const mutating = useRef(false);
  const invalidated = useRef(false);

  const refresh = useCallback(async (signal?: AbortSignal, invalidate = false) => {
    if (invalidate) {
      setGoogleAccount(null);
      setLegacyAccount(null);
      invalidated.current = mutating.current;
    }
    if (mutating.current) return;
    const request = ++version.current;
    const session = await fetchSession(signal);
    const current = () => request === version.current && !signal?.aborted;
    if (!current()) return;
    setLegacyAccount(session.user);
    if (!session.account) {
      setGoogleAccount(null);
      return;
    }

    const identity = session.account;
    setGoogleAccount(previous => previous?.identity.id === identity.id
      ? { ...previous, identity }
      : { identity, profile: null, loaded: false });
    try {
      const profile = await fetchAccountProfile(identity.id, signal);
      if (!current()) return;
      setGoogleAccount(previous => ({
        identity,
        profile: previous?.identity.id === identity.id && JSON.stringify(previous.profile) === JSON.stringify(profile)
          ? previous.profile
          : profile,
        loaded: true,
      }));
    } catch (err) {
      if (!current()) return;
      if (err instanceof AccountRequestError && (err.status === 401 || err.status === 409)) {
        setGoogleAccount(null);
      }
      setError('Không thể kiểm tra hồ sơ tài khoản. Vui lòng thử lại.');
    }
  }, []);

  async function mutate(action: () => Promise<void>): Promise<boolean> {
    if (mutating.current) return false;
    mutating.current = true;
    version.current += 1;
    setBusy(true);
    setError(null);
    try {
      await action();
      return true;
    } catch (err) {
      if (err instanceof AccountRequestError && (err.status === 401 || err.status === 409)) {
        invalidated.current = true;
      }
      setError(err instanceof AccountRequestError ? err.message : 'Không thể hoàn tất thao tác. Vui lòng thử lại.');
      return false;
    } finally {
      mutating.current = false;
      setBusy(false);
      if (invalidated.current) {
        invalidated.current = false;
        void refresh(undefined, true);
      }
    }
  }

  async function save(accountId: string, profile: AccountProfile, importGuest = false): Promise<boolean> {
    if (googleAccount?.identity.id !== accountId) return false;
    return mutate(async () => {
      const saved = await saveAccountProfile(accountId, profile, importGuest);
      if (!invalidated.current) setGoogleAccount({ ...googleAccount, profile: saved, loaded: true });
    });
  }

  async function logout(): Promise<boolean> {
    return mutate(async () => {
      await logoutSession();
      setLegacyAccount(null);
      setGoogleAccount(null);
    });
  }

  return { legacyAccount, setLegacyAccount, googleAccount, refresh, save, logout, busy, error };
}
