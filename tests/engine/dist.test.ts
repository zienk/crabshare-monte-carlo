import { expect, test } from 'vitest';
import { makeQuantile, normalCdf, normalQuantile } from '../../src/engine/dist';

// Mean of q(Z) for standard normal Z, by the trapezoid rule.
const meanOverNormal = (q: (z: number) => number) => {
  const step = 0.001;
  let sum = 0;
  let weight = 0;
  for (let i = -8000; i <= 8000; i++) {
    const z = i * step;
    const w = Math.exp(-0.5 * z * z);
    sum += w * q(z);
    weight += w;
  }
  return sum / weight;
};

test('normalQuantile known points', () => {
  expect(normalQuantile(0.5)).toBe(0);
  expect(Math.abs(normalQuantile(0.975) - 1.959963985)).toBeLessThan(1e-8);
  expect(Math.abs(normalQuantile(0.05) - -1.644853627)).toBeLessThan(1e-8);
  // Far tail, where the third AS241 branch applies.
  expect(Math.abs(normalQuantile(1e-20) - -9.262340089798408)).toBeLessThan(1e-8);
  expect(normalQuantile(0)).toBe(-Infinity);
  expect(normalQuantile(1)).toBe(Infinity);
});

test('normalCdf matches known values in both tails', () => {
  const known: [number, number][] = [
    [0, 0.5],
    [1, 0.8413447460685429],
    [-3, 0.0013498980316300933],
    [-6, 9.865876450376946e-10],
    [-10, 7.619853024160525e-24],
  ];
  for (const [z, p] of known) {
    expect(Math.abs(normalCdf(z) - p)).toBeLessThan(1e-9);
    expect(Math.abs(normalCdf(-z) - (1 - p))).toBeLessThan(1e-9);
  }
  // The quantile tables need relative accuracy in the tail, not only absolute.
  expect(Math.abs(normalCdf(-6) / 9.865876450376946e-10 - 1)).toBeLessThan(1e-8);
});

test('normalCdf inverts normalQuantile within 1e-9', () => {
  const tails = [1e-12, 1e-9, 1e-6, 0.001, 0.07, 0.0749, 0.0751];
  const grid = Array.from({ length: 999 }, (_, i) => (i + 1) / 1000);
  for (const p of [...tails, ...grid, ...tails.map((t) => 1 - t)]) {
    expect(Math.abs(normalCdf(normalQuantile(p)) - p)).toBeLessThan(1e-9);
  }
});

test('PERT mean is (a+4b+c)/6 within 0.2% for 55/85/96, 350/600/850, 0/10/30, 60/85/100', () => {
  for (const [a, b, c] of [[55, 85, 96], [350, 600, 850], [0, 10, 30], [60, 85, 100]]) {
    const expected = (a + 4 * b + c) / 6;
    const mean = meanOverNormal(makeQuantile(a, b, c, 'pert'));
    expect(Math.abs(mean / expected - 1)).toBeLessThan(0.002);
  }
});

test('PERT with mode at an end (0,0,10) and (0,10,10) stays inside the range and is increasing', () => {
  for (const [a, b, c] of [[0, 0, 10], [0, 10, 10]]) {
    const q = makeQuantile(a, b, c, 'pert');
    let previous = q(-6);
    expect(previous).toBeGreaterThanOrEqual(a);
    for (let z = -5.99; z <= 6; z += 0.01) {
      const x = q(z);
      expect(x).toBeGreaterThan(previous);
      expect(x).toBeLessThanOrEqual(c);
      previous = x;
    }
  }
  // Beta(1, 5) and Beta(5, 1) have closed-form quantiles.
  const atLow = makeQuantile(0, 0, 10, 'pert');
  const atHigh = makeQuantile(0, 10, 10, 'pert');
  for (const p of [0.001, 0.05, 0.5, 0.95, 0.999]) {
    const z = normalQuantile(p);
    expect(Math.abs(atLow(z) - 10 * (1 - (1 - p) ** 0.2))).toBeLessThan(0.001);
    expect(Math.abs(atHigh(z) - 10 * p ** 0.2)).toBeLessThan(0.001);
  }
});

test('PERT 55/85/96 quantiles at 0.05, 0.5, 0.95 match numeric integration of the Beta density within 0.01', () => {
  const [a, b, c] = [55, 85, 96];
  const alpha = 1 + (4 * (b - a)) / (c - a);
  const beta = 1 + (4 * (c - b)) / (c - a);
  const n = 200_000;
  const density = Array.from({ length: n }, (_, i) => {
    const x = (i + 0.5) / n;
    return x ** (alpha - 1) * (1 - x) ** (beta - 1);
  });
  const total = density.reduce((s, d) => s + d, 0);
  const q = makeQuantile(a, b, c, 'pert');
  for (const p of [0.05, 0.5, 0.95]) {
    let mass = 0;
    let i = 0;
    while (mass < p * total) mass += density[i++];
    expect(Math.abs(q(normalQuantile(p)) - (a + (c - a) * (i / n)))).toBeLessThan(0.01);
  }
});

test('triangular quantile matches the closed form within 0.1% of the range', () => {
  for (const [a, b, c] of [[55, 85, 96], [0, 0, 10], [0, 10, 10]]) {
    const q = makeQuantile(a, b, c, 'triangular');
    for (let z = -4; z <= 4; z += 0.0137) {
      const p = normalCdf(z);
      const x =
        p < (b - a) / (c - a)
          ? a + Math.sqrt(p * (c - a) * (b - a))
          : c - Math.sqrt((1 - p) * (c - a) * (c - b));
      expect(Math.abs(q(z) - x)).toBeLessThan(0.001 * (c - a));
    }
  }
});

test('quantile is clamped outside z in [-6, 6]', () => {
  const q = makeQuantile(55, 85, 96, 'pert');
  expect(q(-40)).toBe(q(-6));
  expect(q(40)).toBe(q(6));
  expect(q(-Infinity)).toBe(q(-6));
  expect(q(Infinity)).toBe(q(6));
});

test('low === high returns the constant', () => {
  for (const shape of ['pert', 'triangular'] as const) {
    const q = makeQuantile(7, 7, 7, shape);
    for (const z of [-10, 0, 10]) expect(q(z)).toBe(7);
  }
});

test('the same three values and shape reuse one table; anything else gets its own', () => {
  const first = makeQuantile(10, 20, 40, 'pert');
  expect(makeQuantile(10, 20, 40, 'pert')).toBe(first);
  const others = [
    makeQuantile(10, 20, 40, 'triangular'),
    makeQuantile(9, 20, 40, 'pert'),
    makeQuantile(10, 21, 40, 'pert'),
    makeQuantile(10, 20, 41, 'pert'),
  ];
  expect(new Set([first, ...others].map((q) => q(1))).size).toBe(5);

  // A table that stays in use is kept while many others come and go.
  for (let i = 0; i < 100; i++) {
    makeQuantile(i, i + 1, i + 3, 'triangular');
    expect(makeQuantile(10, 20, 40, 'pert')).toBe(first);
  }

  // Many other tables push the first one out; it is then built again with the same numbers.
  const before = first(0.7);
  for (let i = 0; i < 100; i++) makeQuantile(i, i + 1, i + 2, 'triangular');
  expect(makeQuantile(10, 20, 40, 'pert')).not.toBe(first);
  expect(makeQuantile(10, 20, 40, 'pert')(0.7)).toBe(before);
});
