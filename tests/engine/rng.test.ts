import { expect, test } from 'vitest';
import { Rng } from '../../src/engine/rng';

const take = (rng: Rng, n: number) => Array.from({ length: n }, () => rng.nextU32());

test('matches the reference xoshiro128++ sequence for state 1,2,3,4', () => {
  expect(take(Rng.fromState(1, 2, 3, 4), 8)).toEqual([
    641, 1573767, 3222811527, 3517856514, 836907274, 4247214768, 3867114732, 1355841295,
  ]);
});

test('same seed and block repeat; different blocks and seeds differ', () => {
  const a = take(Rng.forBlock(42, 1), 16);
  expect(take(Rng.forBlock(42, 1), 16)).toEqual(a);
  expect(take(Rng.forBlock(42, 2), 16)).not.toEqual(a);
  expect(take(Rng.forBlock(43, 1), 16)).not.toEqual(a);
});

// Pinned so that a change in seeding, which would change every published result, cannot pass unnoticed.
test('the first outputs of seed 42 stay the same', () => {
  expect(take(Rng.forBlock(42, 0), 3)).toEqual([80372098, 2594957127, 2747729271]);
  expect(take(Rng.forBlock(42, 1), 3)).toEqual([3737426973, 2916760612, 2290536912]);
});

test('forBlock(seed, 3) equals block 0 stream jumped three times', () => {
  const jumped = Rng.forBlock(7, 0);
  jumped.jump();
  jumped.jump();
  jumped.jump();
  expect(take(Rng.forBlock(7, 3), 16)).toEqual(take(jumped, 16));
});

// Independent check of the jump constants: the state update is linear over GF(2), so
// 2^64 steps is the one-step matrix squared 64 times.
test('jump advances the stream by 2^64 steps', () => {
  const step = ([a, b, c, d]: number[]) => {
    const t = b << 9;
    c ^= a;
    d ^= b;
    b ^= c;
    a ^= d;
    c ^= t;
    d = (d << 11) | (d >>> 21);
    return [a, b, c, d];
  };
  const apply = (columns: number[][], v: number[]) => {
    const out = [0, 0, 0, 0];
    for (let bit = 0; bit < 128; bit++) {
      if ((v[bit >>> 5] >>> (bit & 31)) & 1) {
        for (let w = 0; w < 4; w++) out[w] ^= columns[bit][w];
      }
    }
    return out;
  };
  let matrix = Array.from({ length: 128 }, (_, bit) => {
    const unit = [0, 0, 0, 0];
    unit[bit >>> 5] = 1 << (bit & 31);
    return step(unit);
  });
  for (let i = 0; i < 64; i++) matrix = matrix.map((column) => apply(matrix, column));

  const [a, b, c, d] = apply(matrix, [1, 2, 3, 4]);
  const jumped = Rng.fromState(1, 2, 3, 4);
  jumped.jump();
  expect(take(jumped, 8)).toEqual(take(Rng.fromState(a, b, c, d), 8));
});

test('uniform mean 0.5±0.002 and variance 1/12±0.002 over 200k; normal mean 0±0.01, sd 1±0.01', () => {
  const n = 200_000;
  const moments = (next: () => number) => {
    let sum = 0;
    let squares = 0;
    for (let i = 0; i < n; i++) {
      const x = next();
      sum += x;
      squares += x * x;
    }
    const mean = sum / n;
    return { mean, variance: squares / n - mean * mean };
  };

  const u = Rng.forBlock(1, 0);
  const uniform = moments(() => u.uniform());
  expect(Math.abs(uniform.mean - 0.5)).toBeLessThan(0.002);
  expect(Math.abs(uniform.variance - 1 / 12)).toBeLessThan(0.002);

  const z = Rng.forBlock(2, 0);
  const normal = moments(() => z.normal());
  expect(Math.abs(normal.mean)).toBeLessThan(0.01);
  expect(Math.abs(Math.sqrt(normal.variance) - 1)).toBeLessThan(0.01);
});

test('normal consumes exactly one u32', () => {
  const a = Rng.forBlock(5, 0);
  const b = Rng.forBlock(5, 0);
  a.normal();
  b.nextU32();
  expect(a.nextU32()).toBe(b.nextU32());
});
