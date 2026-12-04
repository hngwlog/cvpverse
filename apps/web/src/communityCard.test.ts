import { beforeEach, describe, expect, it } from 'vitest';
import { cardAlias, cardClassCohort, readOrCreateCardId } from './communityCard';

describe('community card data', () => {
  beforeEach(() => localStorage.clear());

  it('normalizes Unicode aliases without accepting contact details, dates or numeric identifiers', () => {
    expect(cardAlias('  Ma\u0302y   Trắng ')).toBe('Mây Trắng');
    for (const invalid of ['a@example.test', '1234567', '01/02/2003', 'Mây\u202e', '<Mây>', 'Á'.repeat(31)]) {
      expect(cardAlias(invalid)).toBeNull();
    }
  });

  it('only uses catalog choices for self-reported class details', () => {
    expect(cardClassCohort('K28', 'Chuyên Hóa')).toBe('K28 · Chuyên Hóa');
    expect(cardClassCohort('01/02/2003', 'a@example.test')).toBe('');
  });

  it('replaces invalid stored IDs and preserves the generated ID across reads', () => {
    localStorage.setItem('cvp-guest-card-id', '1234567');
    const id = readOrCreateCardId();
    expect(id).toMatch(/^CVP-[0-9A-F]{16}$/);
    expect(readOrCreateCardId()).toBe(id);
  });
});
