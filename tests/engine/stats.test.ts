import { describe, expect, test } from 'vitest';
import { Rng } from '../../src/engine/rng';
import { quantileDots, shareBelow, spearman, summarize } from '../../src/engine/stats';

const sorted = (values: number[]) => Float64Array.from(values).sort();
const oneTo = (n: number) => Float64Array.from({ length: n }, (_, i) => i + 1);

describe('summarize', () => {
  test('1 to 100', () => {
    const s = summarize(oneTo(100));
    expect(s.p5).toBeCloseTo(5.95, 10);
    expect(s.p25).toBeCloseTo(25.75, 10);
    expect(s.p50).toBeCloseTo(50.5, 10);
    expect(s.p75).toBeCloseTo(75.25, 10);
    expect(s.p95).toBeCloseTo(95.05, 10);
    expect(s.cvar5).toBe(3);
    expect(s.mean).toBe(50.5);
    // Sample variance of 1..n is n(n + 1)/12 = 841.6667, so the mean's error is √(841.6667 / 100).
    expect(s.seMean).toBeCloseTo(Math.sqrt(8.416666666666667), 12);
    expect(s.loss).toBe(0);
    expect(s.se).toBe(0);
  });

  test('a loss is strictly below zero', () => {
    const s = summarize(sorted([-1, 0, -0, 5]));
    expect(s.loss).toBe(0.25);
    expect(s.se).toBeCloseTo(Math.sqrt((0.25 * 0.75) / 4), 15);
  });

  test('the worst 5% is ceil(n / 20) values', () => {
    // 0.05 × 140 is 7.000000000000001 in floating point; the seven lowest average 4, eight would give 4.5.
    expect(summarize(oneTo(140)).cvar5).toBe(4);
    expect(summarize(oneTo(141)).cvar5).toBe(4.5);
    expect(summarize(oneTo(19)).cvar5).toBe(1);
  });

  test('one value has no spread and no NaN', () => {
    expect(summarize(Float64Array.of(-7))).toEqual({
      loss: 1, se: 0, mean: -7, seMean: 0, p5: -7, p25: -7, p50: -7, p75: -7, p95: -7, cvar5: -7,
    });
  });

  test('equal values stay exactly equal', () => {
    const s = summarize(new Float64Array(1000).fill(1_234_567));
    expect([s.mean, s.p5, s.p50, s.p95, s.cvar5, s.seMean]).toEqual([1_234_567, 1_234_567, 1_234_567, 1_234_567, 1_234_567, 0]);
  });
});

test('shareBelow counts strictly below', () => {
  const values = sorted([1, 2, 2, 3]);
  expect([0, 1, 2, 2.5, 3, 4].map((x) => shareBelow(values, x))).toEqual([0, 0, 0.25, 0.75, 0.75, 1]);
});

describe('quantileDots', () => {
  test('never decrease and are results that occurred', () => {
    const rng = Rng.forBlock(3, 0);
    const values = Float64Array.from({ length: 12_345 }, () => rng.normal()).sort();
    const dots = quantileDots(values, 100);
    expect(dots).toHaveLength(100);
    for (let i = 1; i < 100; i++) expect(dots[i]).toBeGreaterThanOrEqual(dots[i - 1]);
    expect(dots.every((d) => values.includes(d))).toBe(true);
    // Dot i sits in the middle of the i-th hundredth.
    expect(Math.abs(shareBelow(values, dots[10]) - 0.105)).toBeLessThan(0.001);
    expect(Math.abs(shareBelow(values, dots[99]) - 0.995)).toBeLessThan(0.001);
  });

  test('100 results give themselves', () => {
    expect(quantileDots(oneTo(100), 100)).toEqual([...oneTo(100)]);
  });

  test.each([1, 7, 100, 200, 1000, 1999])('the dots below zero are the losses per 100, for every number of losses in %i batches', (n) => {
    for (let losses = 0; losses <= n; losses++) {
      const values = Float64Array.from({ length: n }, (_, i) => i - losses);
      const below = quantileDots(values, 100).filter((d) => d < 0).length;
      expect(below).toBe(Math.round((100 * losses) / n));
    }
  });
});

describe('spearman', () => {
  test('1, −1 and 0 on known vectors', () => {
    expect(spearman([1, 2, 3, 4], [10, 200, 3000, 40_000])).toBeCloseTo(1, 12);
    expect(spearman([1, 2, 3, 4], [8, 6, 4, 2])).toBeCloseTo(-1, 12);
    expect(spearman([1, 2, 3, 4], [2, 4, 1, 3])).toBeCloseTo(0, 12);
  });

  test('ties share their average rank', () => {
    // Ranks 1, 2.5, 2.5, 4 against 1, 2, 3, 4: 4.5 / √(4.5 × 5).
    expect(spearman([1, 5, 5, 9], [1, 2, 3, 4])).toBeCloseTo(4.5 / Math.sqrt(22.5), 12);
    // Ranks 1.5, 1.5, 3.5, 3.5 against 1, 2, 3, 4: 4 / √(4 × 5).
    expect(spearman([0, 0, 1, 1], [1, 2, 3, 4])).toBeCloseTo(4 / Math.sqrt(20), 12);
    // 0 and −0 are the same value.
    expect(spearman([0, -0, 1, 1], [1, 2, 3, 4])).toBeCloseTo(4 / Math.sqrt(20), 12);
  });

  test('0 when either side is constant', () => {
    expect(spearman([5, 5, 5], [1, 2, 3])).toBe(0);
    expect(spearman([1, 2, 3], [5, 5, 5])).toBe(0);
  });

  test('takes typed arrays and leaves them alone', () => {
    const a = Float64Array.of(3, 1, 2);
    const b = Uint8Array.of(9, 7, 8);
    expect(spearman(a, b)).toBeCloseTo(1, 12);
    expect([...a, ...b]).toEqual([3, 1, 2, 9, 7, 8]);
  });
});
