import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import golden from '../../fixtures/settlement-golden.json?raw';
import {
  floorPct,
  roundHalfAway,
  settle,
  type SettlementInput,
  type SettlementResult,
} from '../../src/engine/settlement';

const input = (
  actualRevenue: number,
  lockedStandardCost: number,
  operatorSharePct: number,
  taxWithholdingPct: number,
  ...capital: number[]
): SettlementInput => ({
  actualRevenue,
  lockedStandardCost,
  operatorSharePct,
  taxWithholdingPct,
  platformFee: 0,
  shares: capital.map((c, i) => ({ investorId: i + 1, capital: c })),
});

const profits = (r: SettlementResult) => r.lines.map((l) => l.profitShare);
const taxes = (r: SettlementResult) => r.lines.map((l) => l.taxWithheld);
const payouts = (r: SettlementResult) => r.lines.map((l) => l.netPayout);

// The five hand-worked cases of CrabShare's SettlementCalculatorTests.cs.

test('a gain pays the operator first, then splits by capital', () => {
  const r = settle(input(150_000_000, 100_000_000, 7, 0, 30_000_000, 50_000_000, 20_000_000));
  expect(r.revenuePool).toBe(50_000_000);
  expect(r.operatorRemuneration).toBe(3_500_000);
  expect(r.distributable).toBe(46_500_000);
  expect(profits(r)).toEqual([13_950_000, 23_250_000, 9_300_000]);
  expect(payouts(r)).toEqual([43_950_000, 73_250_000, 29_300_000]);
  expect(r.uncoveredLoss).toBe(0);
});

test('remuneration rounds down and the leftover đồng goes to the smallest id', () => {
  const r = settle(input(2_000_001, 1_000_000, 7, 0, 1_000_000, 1_000_000, 1_000_000));
  expect(r.operatorRemuneration).toBe(70_000);
  expect(profits(r)).toEqual([310_001, 310_000, 310_000]);
});

test('a loss pays no remuneration and no tax and splits by capital', () => {
  const r = settle(input(70_000_000, 100_000_000, 7, 5, 60_000_000, 40_000_000));
  expect(r.revenuePool).toBe(-30_000_000);
  expect(r.operatorRemuneration).toBe(0);
  expect(profits(r)).toEqual([-18_000_000, -12_000_000]);
  expect(payouts(r)).toEqual([42_000_000, 28_000_000]);
  expect(r.taxTotal).toBe(0);
});

test('a loss past total capital takes all capital and leaves the rest uncovered', () => {
  const r = settle(input(0, 100_000_000, 7, 0, 50_000_000, 30_000_000));
  expect(profits(r)).toEqual([-50_000_000, -30_000_000]);
  expect(payouts(r)).toEqual([0, 0]);
  expect(r.uncoveredLoss).toBe(20_000_000);
});

test('tax is withheld on gains, rounded down per investor', () => {
  const r = settle(input(110_000_333, 100_000_000, 5, 5, 1, 2));
  expect(profits(r)).toEqual([3_166_772, 6_333_545]);
  expect(taxes(r)).toEqual([158_338, 316_677]);
  expect(r.taxTotal).toBe(475_015);
  expect(payouts(r)).toEqual([1 + 3_166_772 - 158_338, 2 + 6_333_545 - 316_677]);
});

const flat = (r: SettlementResult) => [
  r.revenuePool,
  r.operatorRemuneration,
  r.distributable,
  r.uncoveredLoss,
  r.taxTotal,
  ...r.lines.flatMap((l) => [l.investorId, l.capital, l.profitShare, l.taxWithheld, l.netPayout]),
];

test('every golden case matches to the đồng', () => {
  const { cases } = JSON.parse(golden) as { cases: { input: SettlementInput; result: SettlementResult }[] };
  const mismatches = cases.flatMap(({ input, result }, index) => {
    const actual = flat(settle(input));
    const expected = flat(result);
    const same = actual.length === expected.length && actual.every((value, i) => Object.is(value, expected[i]));
    return same ? [] : [{ index, input, expected, actual }];
  });
  expect(cases.length).toBe(3000);
  expect({ mismatches: mismatches.length, firstThree: mismatches.slice(0, 3) }).toEqual({
    mismatches: 0,
    firstThree: [],
  });
});

test('equal remainders favour the larger capital, for gains and losses, in input order', () => {
  expect(profits(settle(input(2, 0, 0, 0, 1, 3)))).toEqual([0, 2]);
  expect(profits(settle(input(0, 2, 0, 0, 1, 3)))).toEqual([0, -2]);
  expect(profits(settle(input(2, 0, 0, 0, 3, 1)))).toEqual([2, 0]);
});

// All three remainders are 1/3. A C# decimal holds 3.333… to 28 places but 33.333… and 63.333… to 27,
// so the first is the largest there and wins. The C# engine answers 4, 33, 63.
test('equal remainders are ordered as C# decimals round them', () => {
  expect(profits(settle(input(100, 0, 0, 0, 1, 10, 19)))).toEqual([4, 33, 63]);
});

test('a break-even batch returns capital with plain zeros', () => {
  const r = settle(input(10, 10, 7, 5, 3, 1));
  expect(flat(r)).toEqual([0, 0, 0, 0, 0, 1, 3, 0, 0, 3, 2, 1, 0, 0, 1]);
});

test('settle rejects what the C# engine rejects', () => {
  expect(() => settle(input(10, 0, 7, 5))).toThrow();
  expect(() => settle(input(10, 0, 7, 5, 10, 0))).toThrow();
  expect(() => settle({ ...input(10, 0, 7, 5, 10), shares: [{ investorId: 1, capital: 1 }, { investorId: 1, capital: 2 }] })).toThrow();
  expect(() => settle(input(10, 0, -1, 5, 10))).toThrow();
  expect(() => settle(input(10, 0, 101, 5, 10))).toThrow();
  expect(() => settle(input(10, 0, 7, -1, 10))).toThrow();
  expect(() => settle(input(10, 0, 7, 101, 10))).toThrow();
  expect(() => settle({ ...input(10, 0, 7, 5, 10), platformFee: -1 })).toThrow();
});

test('floorPct is exact where floating point is not', () => {
  // Math.floor(amount * pct / 100) gives 8199, 56 and 202 for the first three.
  expect(floorPct(100_000, 8.2)).toBe(8200);
  expect(floorPct(10_000, 0.57)).toBe(57);
  expect(floorPct(10_000, 2.03)).toBe(203);
  expect(floorPct(0, 7)).toBe(0);
  expect(floorPct(999, 0)).toBe(0);
  expect(floorPct(9_007_199_254_740_991, 100)).toBe(9_007_199_254_740_991);
});

test('floorPct equals whole-number arithmetic for any amount and any rate with four decimals', () => {
  fc.assert(
    fc.property(
      fc.oneof(fc.maxSafeNat(), fc.nat(100_000_000)),
      fc.nat(1_000_000),
      (amount, tenThousandths) =>
        floorPct(amount, tenThousandths / 10_000) === Number((BigInt(amount) * BigInt(tenThousandths)) / 1_000_000n),
    ),
    { numRuns: 20_000 },
  );
});

test('roundHalfAway rounds halves away from zero and never returns negative zero', () => {
  const known: [number, number][] = [
    [0.5, 1],
    [-0.5, -1],
    [2.5, 3],
    [-2.5, -3],
    [2.4, 2],
    [-2.4, -2],
    [-0.4, 0],
    [-0, 0],
    [0.49999999999999994, 0],
    [4_503_599_627_370_497, 4_503_599_627_370_497],
    [-4_503_599_627_370_497, -4_503_599_627_370_497],
  ];
  for (const [x, rounded] of known) expect(roundHalfAway(x)).toBe(rounded);
});

test('settle rejects money that is not a whole number it can hold exactly', () => {
  const good = input(1_000, 500, 7, 5, 300, 200);
  expect(() => settle(good)).not.toThrow();
  for (const bad of [10.5, NaN, Infinity, 2 ** 53]) {
    expect(() => settle({ ...good, actualRevenue: bad }), `revenue ${bad}`).toThrow(RangeError);
    expect(() => settle({ ...good, lockedStandardCost: bad }), `cost ${bad}`).toThrow(RangeError);
    expect(() => settle({ ...good, platformFee: bad }), `fee ${bad}`).toThrow(RangeError);
    expect(() => settle(input(1_000, 500, 7, 5, 300, bad)), `capital ${bad}`).toThrow(RangeError);
  }
});
