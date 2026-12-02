import { describe, expect, it } from 'vitest';
import { readConfig } from '../src/config.js';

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
});
