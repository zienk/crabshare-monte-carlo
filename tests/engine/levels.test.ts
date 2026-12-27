import { describe, expect, test } from 'vitest';
import { median, pricePoints, priceLevels, quarterOf, studyLevels, type PriceRow } from '../../src/engine/levels';

const row = (place: string, month: string, low: number, high = low, url = `${place}${month}`): PriceRow => ({ place, month, low, high, url });

test('the middle of a list', () => {
  expect(median([3, 1, 2])).toBe(2);
  expect(median([4, 1, 2, 3])).toBe(2.5);
});

describe('prices', () => {
  test('grades of one article are one range, articles on one place and month are averaged', () => {
    const points = pricePoints([
      row('Cà Mau', '2026-01', 500_000, 500_000, 'a'),
      row('Cà Mau', '2026-01', 700_000, 800_000, 'a'),
      row('Cà Mau', '2026-01', 300_000, 400_000, 'b'),
      row('Bến Tre', '2026-01', 450_000),
    ]);
    expect(points).toEqual([
      { place: 'Bến Tre', month: '2026-01', low: 450_000, high: 450_000, articles: 1 },
      { place: 'Cà Mau', month: '2026-01', low: 400_000, high: 600_000, articles: 2 },
    ]);
  });

  test('quarters', () => {
    expect(['2025-01', '2025-03', '2025-04', '2026-12'].map(quarterOf)).toEqual(['2025-1', '2025-1', '2025-2', '2026-4']);
  });

  test('a quarter with much news weighs no more than a quiet one', () => {
    const tet = ['01', '02', '03'].flatMap((m) => [row('Cà Mau', `2026-${m}`, 900_000), row('Bến Tre', `2026-${m}`, 900_000)]);
    const quiet = [row('Cà Mau', '2026-05', 400_000), row('Cà Mau', '2026-08', 504_000)];
    expect(priceLevels(pricePoints([...tet, ...quiet]))).toEqual({ low: 400_000, mode: 500_000, high: 900_000 });
  });

  test('ends are ends, the typical level is the middle of the middles', () => {
    const points = pricePoints([row('A', '2025-01', 200_000, 300_000), row('A', '2025-04', 300_000, 500_000), row('A', '2025-07', 250_000, 290_000)]);
    expect(priceLevels(points)).toEqual({ low: 200_000, mode: 270_000, high: 500_000 });
  });
});

test('each study counts once', () => {
  expect(studyLevels([{ low: 50, high: 70 }, { low: 80, high: 90.4 }, { low: 60, high: 95.5 }], 1)).toEqual({ low: 50, mode: 78, high: 96 });
});
