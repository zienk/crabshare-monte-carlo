import { describe, expect, test } from 'vitest';
import { evaluate } from '../../src/engine/batch';
import { defaultScenario } from '../../src/engine/defaults';
import { DRAW, drawBatch, makeSampler, modeInputs } from '../../src/engine/draws';
import { Rng } from '../../src/engine/rng';
import { BLOCK, FLAG, PARTIES, runBlock, type BlockResult } from '../../src/engine/simulate';
import { UNCERTAIN_KEYS, type Rules, type Scenario } from '../../src/engine/types';

const roe = defaultScenario('roe');
const withRules = (s: Scenario, rules: Partial<Rules>): Scenario => ({ ...s, rules: { ...s.rules, ...rules } });
const count = (r: BlockResult, flag: number) => r.flags.filter((f) => f & flag).length;

test('two calls give identical arrays', () => {
  const a = runBlock(roe, 7, 3, 2000, true);
  expect(runBlock(roe, 7, 3, 2000, true)).toEqual(a);
  expect(a.block).toBe(3);
  expect(a.n).toBe(2000);
});

test('seed and block both change the batches; a shorter run is the start of a longer one', () => {
  const a = runBlock(roe, 7, 3, 500, false);
  expect(runBlock(roe, 8, 3, 500, false).investor).not.toEqual(a.investor);
  expect(runBlock(roe, 7, 4, 500, false).investor).not.toEqual(a.investor);
  expect(runBlock(roe, 7, 3, 900, false).investor.slice(0, 500)).toEqual(a.investor);
});

// Every field of a block against evaluate() on the same draws, one batch at a time.
test.each([
  ['defaults', roe],
  ['liquidation at 70% with many events', { ...withRules(roe, { liquidateAtPct: 70 }), massDeathPct: 40, buyerDefaultPct: 30 }],
  ['a few crabs that often all die', { ...roe, crabs: 3, preorderPct: 50, massDeathPct: 60, massDeathMaxSurvivalPct: 20 }],
] as [string, Scenario][])('a block holds what evaluate() gives: %s', (_, s) => {
  const n = 1500;
  const r = runBlock(s, 5, 2, n, true);
  const rng = Rng.forBlock(5, 2);
  const sample = makeSampler(s);
  const z = new Float64Array(DRAW.COUNT);
  const seen = { liquidated: 0, depleted: 0, short: 0 };
  for (let i = 0; i < n; i++) {
    drawBatch(rng, z);
    const x = modeInputs(s);
    sample(z, x);
    const o = evaluate(s, x);
    const expected = [o.investor, o.farmer, o.platform, o.capital, o.survivalPct, o.shortageCrabs, o.extraCost];
    expect([r.investor[i], r.farmer[i], r.platform[i], r.capital[i], r.survivalPct[i], r.shortage[i], r.extra[i]]).toEqual(expected);
    expect(r.flags[i]).toBe(
      (x.massDeath ? FLAG.MASS_DEATH : 0) |
        (o.liquidated ? FLAG.LIQUIDATED : 0) |
        (o.depleted ? FLAG.DEPLETED : 0) |
        (o.shortageCrabs > 0 ? FLAG.SHORTAGE : 0) |
        (x.buyerDefaults ? FLAG.BUYER_DEFAULT : 0),
    );
    expect(r.draws!.map((d) => d[i])).toEqual([...z.slice(0, UNCERTAIN_KEYS.length)]);
    seen.liquidated += Number(o.liquidated);
    seen.depleted += Number(o.depleted);
    seen.short += Number(o.shortageCrabs > 0);
  }
  expect(seen.short).toBeGreaterThan(0);
  if (s.rules.liquidateAtPct) expect(seen.liquidated).toBeGreaterThan(0);
  if (s.crabs === 3) expect(seen.depleted).toBeGreaterThan(0);
});

describe('draws', () => {
  test('are kept only when asked', () => {
    expect(runBlock(roe, 1, 0, 10, false).draws).toBeUndefined();
    expect(runBlock(roe, 1, 0, 10, true).draws).toHaveLength(UNCERTAIN_KEYS.length);
  });

  test('two sets of rules meet the same batches', () => {
    const a = runBlock(roe, 1, 0, 3000, true);
    const b = runBlock(withRules(roe, { liquidateAtPct: 70, baseSharePct: 30, platformFeePct: 5 }), 1, 0, 3000, true);
    expect(b.draws).toEqual(a.draws);
    expect(count(b, FLAG.MASS_DEATH)).toBe(count(a, FLAG.MASS_DEATH));
    expect(count(b, FLAG.BUYER_DEFAULT)).toBe(count(a, FLAG.BUYER_DEFAULT));
  });
});

test('an edit of the same scenario object is seen by the next run', () => {
  const s = defaultScenario('roe');
  const before = runBlock(s, 1, 0, 200, false);
  s.inputs.sellPrice = { low: 900_000, mode: 900_000, high: 900_000 };
  const after = runBlock(s, 1, 0, 200, false);
  expect(after.investor).not.toEqual(before.investor);
  expect(after).toEqual(runBlock(structuredClone(s), 1, 0, 200, false));
});

test('the extremes give whole đồng and no NaN', () => {
  const never = { low: 0, mode: 0, high: 0 };
  const full = { low: 100, mode: 100, high: 100 };
  const harsh: Scenario = {
    ...roe,
    crabs: 1,
    massDeathPct: 100,
    buyerDefaultPct: 100,
    inputs: { ...roe.inputs, survivalPct: never, surplusDiscountPct: full, grade2Pct: full, sellThroughPct: never },
  };
  const r = runBlock(harsh, 1, 0, 500, false);
  for (const party of PARTIES) expect(r[party].every(Number.isSafeInteger)).toBe(true);
  expect(count(r, FLAG.DEPLETED)).toBe(500);
  expect(count(r, FLAG.MASS_DEATH)).toBe(500);
  expect(BLOCK).toBe(10_000);
});
