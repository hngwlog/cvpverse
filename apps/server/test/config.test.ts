import { describe, expect, it } from 'vitest';
import { readAuthOptions, readCloudOptions, readConfig } from '../src/config.js';

describe('server configuration', () => {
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
