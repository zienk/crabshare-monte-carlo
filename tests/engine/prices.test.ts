import { describe, expect, test } from 'vitest';
import { PRICE_WINDOW, PRICES, usedPrices } from '../../src/data/prices';

// docs/cach-chon-so.md, sections 1 to 4
describe('the prices behind the levels', () => {
  const used = PRICES.filter(({ skip }) => !skip);

  test('every price names its place, month and page', () => {
    for (const { place, month, url, low, high } of PRICES) {
      expect(place).not.toBe('');
      expect(month).toMatch(/^20\d\d-(0[1-9]|1[0-2])$/);
      expect(url).toMatch(/^https?:\/\//);
      expect(low).toBeGreaterThan(0);
      expect(high).toBeGreaterThanOrEqual(low);
    }
  });

  test('sellers and social media never set a level, nor does an old price', () => {
    for (const price of used) {
      expect(['A', 'B']).toContain(price.class);
      expect(price.month >= PRICE_WINDOW.from && price.month <= PRICE_WINDOW.to).toBe(true);
    }
  });

  test('a price that is left out says why', () => {
    expect(new Set(PRICES.map(({ skip }) => skip).filter((skip) => skip !== undefined && skip.length < 5))).toEqual(new Set());
  });

  test('selling prices cover at least seven of the eight quarters, in more than one place', () => {
    for (const product of ['meat', 'roe'] as const) {
      const prices = usedPrices(product, 'sell');
      expect(new Set(prices.map(({ month }) => `${month.slice(0, 4)}-${Math.ceil(Number(month.slice(5)) / 3)}`)).size).toBeGreaterThanOrEqual(7);
      expect(new Set(prices.map(({ place }) => place)).size).toBeGreaterThanOrEqual(3);
    }
  });
});
