import { describe, expect, it } from 'vitest';
import { daysUntil, fileSize, money, titleCase, toInputDate } from './format';

describe('format helpers', () => {
  it('formats rupees in Indian grouping', () => {
    expect(money(2400000)).toBe('₹24,00,000');
    expect(money(null)).toBe('—');
  });
  it('turns enum values into labels', () => {
    expect(titleCase('CONSENT_TO_OPERATE')).toBe('Consent To Operate');
  });
  it('formats sizes and dates', () => {
    expect(fileSize(2048)).toBe('2 KB');
    expect(toInputDate('2026-07-01T00:00:00.000Z')).toBe('2026-07-01');
    expect(daysUntil(new Date(Date.now() + 3 * 86_400_000 - 1000))).toBe(3);
  });
});
