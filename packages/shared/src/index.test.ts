import { describe, expect, it } from 'vitest';
import { HEALTH_PATH, isHealthResponse } from './index.js';

describe('health contract', () => {
  it('uses the expected endpoint and accepts a healthy response', () => {
    expect(HEALTH_PATH).toBe('/health');
    expect(isHealthResponse({ status: 'ok' })).toBe(true);
  });

  it.each([null, 'ok', {}, { status: 'error' }, { status: 1 }])(
    'rejects invalid response %s',
    (value) => expect(isHealthResponse(value)).toBe(false),
  );
});
