import { describe, expect, it } from 'vitest';
import { readAuthOptions, readCloudOptions, readCommunityChatOptions, readConfig, readMultiplayerOptions, readSafetyOptions, readSupabaseAuthOptions } from '../src/config.js';

describe('server configuration', () => {
  it('keeps hosted multiplayer off by default and requires a key and exact HTTPS origins when enabled', () => {
    expect(readMultiplayerOptions({ NODE_ENV: 'production' }).enabled).toBe(false);
    expect(readMultiplayerOptions({ NODE_ENV: 'development' }).enabled).toBe(true);
    expect(readMultiplayerOptions({ NODE_ENV: 'test', CVP_MULTIPLAYER: 'false' }).enabled).toBe(false);
    const env = { NODE_ENV: 'production', CVP_MULTIPLAYER: 'true', CVP_EDGE_KEY: 'a'.repeat(64) };
    expect(() => readMultiplayerOptions({ NODE_ENV: 'production', CVP_MULTIPLAYER: 'true' })).toThrow('CVP_EDGE_KEY');
    expect(() => readMultiplayerOptions({ ...env, CORS_ALLOWED_ORIGINS: 'http://preview.example.test' })).toThrow('HTTPS');
    expect(() => readMultiplayerOptions({ ...env, CORS_ALLOWED_ORIGINS: '*' })).toThrow('wildcard');
    expect(readMultiplayerOptions({ ...env, CORS_ALLOWED_ORIGINS: 'https://preview.example.test' })).toMatchObject({
      enabled: true, allowedOrigins: ['https://preview.example.test'],
    });
    expect(readCommunityChatOptions(env).enabled).toBe(false);
  });
  it('uses local development defaults', () => {
    expect(readConfig({})).toEqual({ host: '127.0.0.1', port: 3001 });
  });

  it('accepts a configured host and port', () => {
    expect(readConfig({ HOST: 'localhost', PORT: '8080' })).toEqual({ host: 'localhost', port: 8080 });
  });

  it.each(['', '0', '65536', '-1', '3.5', 'abc', ' 3001', '9007199254740992'])('rejects invalid port %j', (PORT) => {
    expect(() => readConfig({ PORT })).toThrow('PORT');
  });

  it.each(['', 'local host', 'http://localhost'])('rejects invalid host %j', (HOST) => {
    expect(() => readConfig({ HOST })).toThrow('HOST');
  });

  it('reads optional auth and Messenger verification env variables safely', () => {
    expect(readAuthOptions({})).toEqual({
      devGmailLoginEnabled: false,
      adminReviewToken: null,
      messengerAdminUrl: null,
      dataFile: null,
    });
    expect(readAuthOptions({
      MESSENGER_ADMIN_URL: 'https://m.me/cvpverse',
      ADMIN_REVIEW_TOKEN: 'secret-token',
    })).toMatchObject({
      messengerAdminUrl: 'https://m.me/cvpverse',
      adminReviewToken: 'secret-token',
    });
    expect(() => readAuthOptions({ MESSENGER_ADMIN_URL: 'http://m.me/insecure' })).toThrow('https://');
  });

  it('requires explicit opt-in and a development or test runtime for fake accounts', () => {
    expect(readAuthOptions({ NODE_ENV: 'production', CVP_DEV_GMAIL_LOGIN: 'true' }).devGmailLoginEnabled).toBe(false);
    expect(readAuthOptions({ CVP_DEV_GMAIL_LOGIN: 'true' }).devGmailLoginEnabled).toBe(false);
    expect(readAuthOptions({ NODE_ENV: 'development' }).devGmailLoginEnabled).toBe(false);
    expect(readAuthOptions({ NODE_ENV: 'test', CVP_DEV_GMAIL_LOGIN: 'true' }).devGmailLoginEnabled).toBe(true);
  });

  it('only enables Supabase with a complete, safe configuration and an unprivileged key', () => {
    const config = {
      SUPABASE_URL: 'http://127.0.0.1:54321',
      SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_fake-for-config-tests',
      CVP_WEB_ORIGIN: 'http://127.0.0.1:5173',
    };
    expect(readSupabaseAuthOptions({})).toBeNull();
    expect(readSupabaseAuthOptions(config)).toEqual({
      url: config.SUPABASE_URL,
      publishableKey: config.SUPABASE_PUBLISHABLE_KEY,
      webOrigin: config.CVP_WEB_ORIGIN,
    });
    expect(() => readSupabaseAuthOptions({ SUPABASE_URL: config.SUPABASE_URL })).toThrow('configured together');
    expect(() => readSupabaseAuthOptions({ ...config, NODE_ENV: 'production' })).toThrow('HTTPS');
    expect(() => readSupabaseAuthOptions({ ...config, CVP_WEB_ORIGIN: 'https://app.example.test/foo' })).toThrow('origin');
    expect(() => readSupabaseAuthOptions({
      ...config, SUPABASE_PUBLISHABLE_KEY: 'sb_secret_unacceptable',
    })).toThrow('publishable key');
    const legacyKey = (role: string) => `header.${Buffer.from(JSON.stringify({ role })).toString('base64url')}.signature`;
    expect(readSupabaseAuthOptions({
      ...config, SUPABASE_PUBLISHABLE_KEY: legacyKey('anon'),
    })?.publishableKey).toBe(legacyKey('anon'));
    expect(() => readSupabaseAuthOptions({
      ...config, SUPABASE_PUBLISHABLE_KEY: legacyKey('service_role'),
    })).toThrow('privileged');
  });

  it('reads cloud runtime options with strict origin and boolean validation', () => {
    expect(readCloudOptions({})).toEqual({
      allowedOrigins: [],
      trustProxy: false,
      cookieSecure: false,
    });

    expect(readCloudOptions({ NODE_ENV: 'production' })).toEqual({
      allowedOrigins: [],
      trustProxy: false,
      cookieSecure: true,
    });

    expect(
      readCloudOptions({
        CORS_ALLOWED_ORIGINS: 'https://chuyenvinhphuc.homes, https://www.chuyenvinhphuc.homes, https://chuyenvinhphuc.homes',
        TRUST_PROXY: 'true',
        COOKIE_SECURE: 'true',
      }),
    ).toEqual({
      allowedOrigins: ['https://chuyenvinhphuc.homes', 'https://www.chuyenvinhphuc.homes'],
      trustProxy: true,
      cookieSecure: true,
    });

    expect(() => readCloudOptions({ CORS_ALLOWED_ORIGINS: '*' })).toThrow('wildcard');
    expect(() => readCloudOptions({ CORS_ALLOWED_ORIGINS: 'https://chuyenvinhphuc.homes/api' })).toThrow('without path');
    expect(() => readCloudOptions({ CORS_ALLOWED_ORIGINS: 'ftp://chuyenvinhphuc.homes' })).toThrow('http:// or https://');
    expect(() => readCloudOptions({ TRUST_PROXY: 'maybe' })).toThrow('TRUST_PROXY');
    expect(() => readCloudOptions({ COOKIE_SECURE: 'yes' })).toThrow('COOKIE_SECURE');
  });
});

it('accepts only server-side keys and credential-free HTTPS help links for M11', () => {
  const localService = 'test.' + Buffer.from('{"role":"service_role"}').toString('base64url') + '.fixture';
  expect(readSafetyOptions({ CVP_SAFETY_SERVICE_KEY: localService })).toEqual({ key: localService, help: undefined });
  expect(readSafetyOptions({ CVP_SAFETY_SERVICE_KEY: 'sb_secret_fixture', CVP_SAFETY_HELP_URL: 'https://help.invalid/privacy' }))
    .toEqual({ key: 'sb_secret_fixture', help: 'https://help.invalid/privacy' });
  expect(() => readSafetyOptions({ CVP_SAFETY_SERVICE_KEY: 'sb_publishable_fixture' })).toThrow('server-only');
  expect(() => readSafetyOptions({ CVP_SAFETY_HELP_URL: 'https://fixture:secret@help.invalid' })).toThrow('credentials');
  expect(() => readSafetyOptions({ CVP_SAFETY_HELP_URL: 'http://help.invalid' })).toThrow('https://');
});

it('keeps M12 disabled by default including production, and gates guest reading separately', () => {
  expect(readCommunityChatOptions({ NODE_ENV: 'test' })).toEqual({ enabled: false, guestRead: false });
  expect(readCommunityChatOptions({ NODE_ENV: 'production' })).toEqual({ enabled: false, guestRead: false });
  expect(readCommunityChatOptions({ NODE_ENV: 'production', CVP_COMMUNITY_CHAT: 'true' })).toEqual({ enabled: true, guestRead: false });
  expect(readCommunityChatOptions({ NODE_ENV: 'test', CVP_COMMUNITY_CHAT: 'true' })).toEqual({ enabled: true, guestRead: false });
  expect(readCommunityChatOptions({ NODE_ENV: 'test', CVP_COMMUNITY_CHAT: 'true', CVP_COMMUNITY_CHAT_GUEST_READ: 'true' }))
    .toEqual({ enabled: true, guestRead: true });
});
