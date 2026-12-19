import { describe, expect, it } from 'vitest';
import { t } from './i18n';

describe('i18n dictionary integrity', () => {
  it('maintains exact key parity between TR and EN locales', () => {
    const trKeys = Object.keys(t.tr).sort();
    const enKeys = Object.keys(t.en).sort();

    expect(trKeys).toEqual(enKeys);
  });

  it('contains no empty strings, no BLOCKZA typo, and no raw HTML tags', () => {
    for (const locale of ['tr', 'en'] as const) {
      for (const [key, value] of Object.entries(t[locale])) {
        expect(value.trim().length, `${locale}.${key} should be non-empty`).toBeGreaterThan(0);
        expect(value, `${locale}.${key} should not contain BLOCKZA typo`).not.toMatch(/blockza/i);
        expect(value, `${locale}.${key} should not contain raw HTML tags`).not.toMatch(/<\/?[a-z][^>]*>/i);
      }
    }
  });

  it('uses unified BLOKZA branding and honest Target/Hedef rival labels', () => {
    expect(t.tr.brandName).toBe('BLOKZA');
    expect(t.en.brandName).toBe('BLOKZA');
    expect(t.tr.tutorialPlayBtn).toBe('OYNA');
    expect(t.tr.sourceRival).toBe('Hedef rakip');
    expect(t.en.sourceRival).toBe('Target rival');
  });
});
