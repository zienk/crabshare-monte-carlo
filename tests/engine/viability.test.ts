import { describe, expect, test } from 'vitest';
import check from '../../fixtures/python-check.json';
import { defaultScenario } from '../../src/engine/defaults';
import { makeQuantile, normalQuantile } from '../../src/engine/dist';
import { BLOCK, FLAG, PARTIES, runBlock, type Party } from '../../src/engine/simulate';
import { summarize, type PartySummary } from '../../src/engine/stats';
import type { Rules, Scenario, UncertainKey } from '../../src/engine/types';
import { validateScenario } from '../../src/engine/validate';
import {
  allowancePerCrabDay,
  assembleIncentive,
  fairestCell,
  flipRow,
  GRID_ALLOWANCES,
  GRID_SHARES,
  gridCell,
  gridRules,
  INCENTIVE_LEVELS,
  incentivePoint,
  incentiveVerdict,
  investorPriceCushion,
  measureFirst,
  neededLevel,
  stressCell,
  stressScenario,
  verdictOf,
  verdicts,
  withRules,
  type FlipRow,
  type GridCell,
  type NeedKey,
  type Verdict,
} from '../../src/engine/viability';

const meat = defaultScenario('meat');
const roe = defaultScenario('roe');
const fixed = (value: number) => ({ low: value, mode: value, high: value });
const inputsOf = (s: Scenario, inputs: Partial<Scenario['inputs']>): Scenario => ({ ...s, inputs: { ...s.inputs, ...inputs } });
const rulesOf = (s: Scenario, rules: Partial<Rules>): Scenario => ({ ...s, rules: { ...s.rules, ...rules } });

// The first n batches of a seed, from runBlock alone.
function batches(s: Scenario, seed: number, n: number): Record<Party, number[]> {
  const out: Record<Party, number[]> = { investor: [], farmer: [], platform: [] };
  for (let block = 0; block * BLOCK < n; block++) {
    const r = runBlock(s, seed, block, Math.min(BLOCK, n - block * BLOCK), false);
    for (const party of PARTIES) out[party].push(...r[party]);
  }
  return out;
}

function summaries(s: Scenario, seed: number, n: number): Record<Party, PartySummary> {
  const r = batches(s, seed, n);
  const of = (party: Party) => summarize(Float64Array.from(r[party]).sort());
  return { investor: of('investor'), farmer: of('farmer'), platform: of('platform') };
}

const mean = (values: number[]) => values.reduce((sum, x) => sum + x, 0) / values.length;
const meanTotal = (s: Scenario, seed: number, n: number) => {
  const r = batches(s, seed, n);
  return mean(r.investor.map((x, i) => x + r.farmer[i] + r.platform[i]));
};

describe('verdict', () => {
  const summary = (mean: number, loss: number, seMean = 1): PartySummary => ({
    mean, loss, seMean, se: 0, p5: 0, p25: 0, p50: 0, p75: 0, p95: 0, cvar5: 0,
  });

  test.each<[string, number, number, number, Verdict]>([
    ['gains on average, fewer than half lose', 1000, 0.4999, 100, 'ok'],
    ['gains on average, exactly half lose', 1000, 0.5, 100, 'shaky'],
    ['gains on average, most lose', 1000, 0.8, 100, 'shaky'],
    ['loses on average, fewer than half lose', -1000, 0.4999, 100, 'shaky'],
    ['loses on average, exactly half lose', -1000, 0.5, 100, 'bad'],
    ['loses on average, most lose', -1000, 0.8, 100, 'bad'],
    ['mean within two standard errors above 0', 1000, 0.1, 600, 'unclear'],
    ['mean within two standard errors below 0', -1000, 0.9, 600, 'unclear'],
    ['mean exactly two standard errors from 0', 1000, 0.1, 500, 'unclear'],
    ['mean just over two standard errors from 0', 1000, 0.1, 499, 'ok'],
    ['every batch gives exactly 0', 0, 0, 0, 'unclear'],
    ['every batch gives the same gain', 1, 0, 0, 'ok'],
  ])('%s', (_, mean, loss, seMean, expected) => {
    expect(verdictOf(summary(mean, loss, seMean))).toBe(expected);
  });

  test('CrabShare has no verdict until its cost is entered; 0 counts as entered', () => {
    const parties = { investor: summary(5, 0.1), farmer: summary(-5, 0.9), platform: summary(5, 0) };
    expect(verdicts(roe, { parties })).toEqual({ investor: 'ok', farmer: 'bad', platform: 'missing' });
    expect(verdicts({ ...roe, platformCostPerBatch: 0 }, { parties }).platform).toBe('ok');
  });

  test.each([
    ['roe', roe, 'ok', check.scenarios['roe-default']],
    ['meat', meat, 'bad', check.scenarios['meat-default']],
  ] as const)('the default %s scenario agrees with the independent Python model', (_, s, investor, python) => {
    const result = verdicts(s, { parties: summaries(s, 1, 100_000) });
    // The rule of spec 10.1 on Python's numbers, written out rather than taken from verdictOf.
    const { mean, meanSe, loss } = python.farmer;
    expect(Math.abs(mean)).toBeGreaterThan(2 * meanSe);
    const farmer = mean > 0 ? (loss < 0.5 ? 'ok' : 'shaky') : loss < 0.5 ? 'shaky' : 'bad';
    expect(result).toEqual({ investor, farmer, platform: 'missing' });
  });
});

describe('rules only move money between the parties', () => {
  const changes: Partial<Rules>[] = [
    { platformFeePct: 0 }, { platformFeePct: 20 },
    { baseSharePct: 0 }, { baseSharePct: 50 },
    { survivalThresholdPct: 70 }, { survivalThresholdPct: 100 },
    { lowTierPct: 0 }, { lowTierPct: 100 },
    { midTierFactorPct: 0 }, { midTierFactorPct: 100 },
    { feedPctPerDay: 0 }, { feedPctPerDay: 15 },
    { feedPricePerKg: 0 }, { feedPricePerKg: 200_000 },
    { utilPerCrabDay: 0 }, { utilPerCrabDay: 5_000 },
  ];
  // At 1,000 đ/kg a batch loses more than the capital put into it.
  const ruinous: Scenario = { ...meat, inputs: { ...meat.inputs, sellPrice: fixed(1_000) } };

  test.each([
    ['meat', meat, false],
    ['roe with a platform cost', { ...roe, platformCostPerBatch: 90_000 }, false],
    ['sold for almost nothing', ruinous, true],
  ] as const)('%s', (_, s, pastCapital) => {
    const n = 5_000;
    const totals = (r: ReturnType<typeof runBlock>) => r.investor.map((x, i) => x + r.farmer[i] + r.platform[i]);
    const before = runBlock(s, 1, 0, n, false);
    const expected = totals(before);
    const harvested = [...before.flags.keys()].filter((i) => !(before.flags[i] & (FLAG.DEPLETED | FLAG.LIQUIDATED)));
    expect(harvested.length).toBeGreaterThan(0.9 * n);
    if (pastCapital) expect(harvested.some((i) => expected[i] < -before.capital[i])).toBe(true);

    for (const change of changes) {
      const after = runBlock(rulesOf(s, change), 1, 0, n, false);
      const total = totals(after);
      expect(harvested.filter((i) => total[i] !== expected[i]), JSON.stringify(change)).toEqual([]);
      // Without this a change that never reached the engine would pass. A batch without profit has none to share.
      const moved = PARTIES.some((party) => after[party].some((x, i) => x !== before[party][i]));
      if (!pastCapital) expect(moved, `${JSON.stringify(change)} moves money`).toBe(true);
    }
  });
});

describe('trying other rules', () => {
  test('the allowance is what CrabShare pays per crab and day', () => {
    expect(allowancePerCrabDay(meat)).toBe(704.375);
    expect(allowancePerCrabDay(roe)).toBe(704.375);
    // 140 g falls in the 125-150 g bracket, budgeted at 138 g: 0.138 × 5% × 20,000 + 100.
    const small = rulesOf({ ...meat, inputs: { ...meat.inputs, startWeightG: fixed(140) } }, {
      feedPctPerDay: 5, feedPricePerKg: 20_000, utilPerCrabDay: 100,
    });
    expect(allowancePerCrabDay(small)).toBe(238);
  });

  test('withRules changes the utility norm and the share, nothing else', () => {
    const changed = withRules(meat, 1_000, 25)!;
    expect(changed).toEqual(rulesOf(meat, { utilPerCrabDay: 1_000 - 354.375, baseSharePct: 25 }));
    expect(allowancePerCrabDay(changed)).toBe(1_000);
    expect(meat).toEqual(defaultScenario('meat'));
  });

  test('an allowance below the feed norm alone is not possible', () => {
    expect(withRules(meat, 300, 20)).toBeNull();
    expect(gridCell(meat, 300, 20, 1, 100)).toBeNull();
    expect(withRules(meat, 354.375, 20)!.rules.utilPerCrabDay).toBe(0);
    // 0.225 × 4% × 100,000 is 900 on paper and must be in floating point too.
    const paper = rulesOf(meat, { feedPctPerDay: 4, feedPricePerKg: 100_000 });
    expect(withRules(paper, 900, 20)!.rules.utilPerCrabDay).toBe(0);
  });

  test('the grid has 65 sets of rules', () => {
    expect(GRID_ALLOWANCES).toEqual([500, 600, 700, 800, 900, 1000, 1100, 1200, 1300, 1400, 1500, 1600, 1700]);
    expect(GRID_SHARES).toEqual([10, 15, 20, 25, 30]);
  });

  test('the cell of the current rules equals a plain run of the same batches', () => {
    // Two and a half blocks.
    const plain = summaries(meat, 7, 25_000);
    const cell = gridCell(meat, allowancePerCrabDay(meat), 20, 7, 25_000)!;
    const each = (pick: (p: PartySummary) => number) => ({
      investor: pick(plain.investor), farmer: pick(plain.farmer), platform: pick(plain.platform),
    });
    expect(cell).toEqual({
      allowance: 704.375,
      sharePct: 20,
      loss: each((p) => p.loss),
      median: each((p) => p.p50),
      mean: each((p) => p.mean),
      worst: Math.max(plain.investor.loss, plain.farmer.loss),
      verdict: verdicts(meat, { parties: plain }),
    });
  });

  test('a higher allowance never helps the investor and never hurts the farmer', () => {
    for (const s of [meat, roe]) {
      for (const share of [10, 30]) {
        const cells = GRID_ALLOWANCES.map((allowance) => gridCell(s, allowance, share, 3, 2_000)!);
        for (let i = 1; i < cells.length; i++) {
          expect(cells[i].loss.investor).toBeGreaterThanOrEqual(cells[i - 1].loss.investor);
          expect(cells[i].loss.farmer).toBeLessThanOrEqual(cells[i - 1].loss.farmer);
          const both = (c: GridCell) => c.mean.investor + c.mean.farmer;
          expect(both(cells[i])).toBeCloseTo(both(cells[0]), 4);
        }
        expect(cells.at(-1)!.loss.farmer).toBeLessThan(cells[0].loss.farmer);
      }
    }
  });

  test('the rules in force are tried beside the 65 of the grid, unchanged to the đồng', () => {
    const tried = gridRules(meat);
    expect(tried).toHaveLength(66);
    expect(tried[0]).toEqual({ allowance: allowancePerCrabDay(meat), sharePct: meat.rules.baseSharePct });
    for (const utilPerCrabDay of [350, 0, 33.3, 2_200]) {
      const s = rulesOf(roe, { utilPerCrabDay });
      expect(withRules(s, allowancePerCrabDay(s), s.rules.baseSharePct)).toEqual(s);
    }
  });

  test('a suggestion is never worse than the rules in force', () => {
    // The farmer's costs are far above every allowance of the grid, and the rules already pay for them.
    const s = { ...rulesOf(roe, { utilPerCrabDay: 2_200 }), labourPerCrabDay: 1_500 };
    const current = gridCell(s, allowancePerCrabDay(s), s.rules.baseSharePct, 1, 5_000)!;
    const cells = gridRules(s).map(({ allowance, sharePct }) => gridCell(s, allowance, sharePct, 1, 5_000)!);
    expect(Math.min(...cells.slice(1).map((cell) => cell.worst))).toBeGreaterThan(current.worst);
    expect(fairestCell(s, cells)).toEqual(current);
  });

  test('the worse-off party is the investor or the farmer, never CrabShare', () => {
    const cell = gridCell({ ...roe, platformCostPerBatch: 5_000_000 }, 1_300, 20, 1, 5_000)!;
    expect(cell.loss.platform).toBe(1);
    expect(cell.worst).toBe(Math.max(cell.loss.investor, cell.loss.farmer));
    expect(cell.worst).toBeLessThan(1);
  });

  test('a cell carries the verdict of each party', () => {
    const s = withRules(roe, 1_300, 20)!;
    expect(gridCell(roe, 1_300, 20, 2, 20_000)!.verdict).toEqual(verdicts(s, { parties: summaries(s, 2, 20_000) }));
  });

  describe('the fairest cell', () => {
    const cell = (allowance: number, sharePct: number, worst: number): GridCell => {
      const loss = { investor: worst, farmer: worst / 2, platform: 1 };
      const verdict = { investor: 'bad', farmer: 'bad', platform: 'missing' } as const;
      return { allowance, sharePct, worst, loss, median: loss, mean: loss, verdict };
    };
    // The rules in force are 704.375 đ and 20%.
    test.each([
      ['lowest loss of the worse-off party', [cell(700, 20, 0.5), cell(1700, 10, 0.4)], 1],
      ['then the allowance nearest the current one', [cell(500, 20, 0.4), cell(800, 30, 0.4), cell(900, 20, 0.4)], 1],
      ['which counts before the share', [cell(700, 30, 0.4), cell(800, 20, 0.4)], 0],
      ['then the share nearest the current one', [cell(700, 10, 0.4), cell(700, 25, 0.4), cell(700, 30, 0.4)], 1],
    ])('%s', (_, cells, expected) => {
      expect(fairestCell(meat, cells)).toBe(cells[expected]);
      expect(fairestCell(meat, cells.toReversed())).toBe(cells[expected]);
    });

    test('null when no cell exists', () => {
      expect(fairestCell(meat, [])).toBeNull();
      // Feed alone costs more than the highest allowance tried.
      const dear = rulesOf(meat, { feedPricePerKg: 200_000 });
      expect(GRID_ALLOWANCES.map((allowance) => gridCell(dear, allowance, 20, 1, 10))).toEqual(GRID_ALLOWANCES.map(() => null));
    });

    test('does not depend on the order in which workers finish', () => {
      const cells = [cell(700, 25, 0.4), cell(700, 15, 0.4)];
      expect(fairestCell(meat, cells)).toBe(fairestCell(meat, cells.toReversed()));
    });
  });
});

describe('does the farmer gain from keeping more crabs alive', () => {
  test('the levels run from 55 to 95', () => {
    expect(INCENTIVE_LEVELS).toEqual([55, 60, 65, 70, 75, 80, 85, 90, 95]);
  });

  test('a point is the mean of both parties with survival fixed and the rest random', () => {
    const r = batches(inputsOf(roe, { survivalPct: fixed(65) }), 4, 12_000);
    const point = incentivePoint(roe, 65, 4, 12_000);
    expect(point.survivalPct).toBe(65);
    expect(point.farmer).toBeCloseTo(mean(r.farmer), 4);
    expect(point.investor).toBeCloseTo(mean(r.investor), 4);
  });

  test('on default meat crab the investor gains with survival and the farmer does not', () => {
    const { points, gap } = assembleIncentive(INCENTIVE_LEVELS.map((level) => incentivePoint(meat, level, 1, 10_000)));
    for (let i = 1; i < points.length; i++) expect(points[i].investor).toBeGreaterThan(points[i - 1].investor);
    expect(gap).toBeLessThan(0);
    expect(gap).toBe(points.at(-1)!.farmer - points[0].farmer);
  });

  const at = (survivalPct: number, farmer: number) => ({ survivalPct, farmer, investor: 0 });

  // The farmer's means at 55, 65, 75, 85 and 95%.
  test.each<[string, number[], ReturnType<typeof incentiveVerdict>]>([
    ['less at the end', [10, 20, 20, 20, 9], { kind: 'no' }],
    ['the same at the end', [10, 20, 20, 20, 10], { kind: 'no' }],
    ['more at the end after a dip', [10, 8, 9, 11, 12], { kind: 'partly', fromPct: 85 }],
    ['only the last level is higher', [10, 9, 9, 9, 11], { kind: 'partly', fromPct: 95 }],
    ['a rise before the dip does not count', [10, 12, 9, 11, 12], { kind: 'partly', fromPct: 85 }],
    ['the same as at the start is not more', [10, 9, 10, 11, 12], { kind: 'partly', fromPct: 85 }],
    ['negative means work the same way', [-10, -11, -12, -9, -8], { kind: 'partly', fromPct: 85 }],
    ['more at every level', [10, 11, 12, 13, 14], { kind: 'yes' }],
    ['never less, though not always rising', [10, 10, 15, 11, 12], { kind: 'yes' }],
  ])('verdict: %s', (_, means, expected) => {
    const points = means.map((farmer, i) => at(55 + 10 * i, farmer));
    expect(incentiveVerdict(points)).toEqual(expected);
    expect(incentiveVerdict(points.toReversed())).toEqual(expected);
  });

  test('verdict on the rules in force', () => {
    const verdict = (s: Scenario) => incentiveVerdict(INCENTIVE_LEVELS.map((level) => incentivePoint(s, level, 1, 10_000)));
    expect(verdict(meat)).toEqual({ kind: 'no' });
    expect(verdict(roe)).toEqual({ kind: 'partly', fromPct: 85 });
  });

  test('points may arrive in any order', () => {
    const points = [at(95, 7), at(55, 10), at(75, 99)];
    expect(assembleIncentive(points)).toEqual({ points: [at(55, 10), at(75, 99), at(95, 7)], gap: -3 });
    expect(points[0].survivalPct).toBe(95);
  });
});

describe('the level one number must reach', () => {
  const n = 3_000;

  test('sale price', () => {
    for (const s of [meat, roe]) {
      const { current, needed } = neededLevel(s, 'sellPrice', 1, n);
      expect(current).toBe(s.inputs.sellPrice.mode);
      const at = (price: number) => meanTotal(inputsOf(s, { sellPrice: fixed(price) }), 1, n);
      expect(Math.abs(at(needed!))).toBeLessThan(1_000);
      expect(at(0.95 * needed!)).toBeLessThan(0);
    }
  });

  test('purchase price, which must be low', () => {
    const { current, needed } = neededLevel(meat, 'buyPrice', 1, n);
    expect(current).toBe(180_000);
    const at = (price: number) => meanTotal(inputsOf(meat, { buyPrice: fixed(price) }), 1, n);
    expect(Math.abs(at(needed!))).toBeLessThan(1_000);
    expect(at(1.05 * needed!)).toBeLessThan(0);
  });

  test('running cost is split over feed and utilities as their typical values are', () => {
    const { current, needed } = neededLevel(roe, 'runningCost', 1, n);
    expect(current).toBe(850);
    const at = (level: number) =>
      meanTotal(inputsOf(roe, { feedActual: fixed((level * 350) / 850), utilActual: fixed((level * 500) / 850) }), 1, n);
    expect(Math.abs(at(needed!))).toBeLessThan(1_000);
    expect(at(1.05 * needed!)).toBeLessThan(0);
  });

  test('running cost with typical values of 0 still has an answer', () => {
    const free = inputsOf(roe, { feedActual: { low: 0, mode: 0, high: 10 }, utilActual: fixed(0) });
    const { current, needed } = neededLevel(free, 'runningCost', 1, 2_000);
    expect(current).toBe(0);
    expect(needed).toBeGreaterThan(0);
  });

  test('survival, where whole crabs make the total jump past 0', () => {
    const { current, needed } = neededLevel(roe, 'survivalPct', 1, n);
    expect(current).toBe(85);
    const at = (level: number) => meanTotal(inputsOf(roe, { survivalPct: fixed(level) }), 1, n);
    expect(at(needed!)).toBeGreaterThanOrEqual(0);
    expect(at(needed! - 0.01)).toBeLessThan(0);
  });

  test('CrabShare running cost is part of the total', () => {
    const paid = { ...roe, platformCostPerBatch: 500_000 };
    expect(neededLevel(paid, 'sellPrice', 1, 2_000).needed!).toBeGreaterThan(neededLevel(roe, 'sellPrice', 1, 2_000).needed!);
  });

  // The mean over evenly spread probabilities of the distribution the batches are drawn from.
  test.each(['pert', 'triangular'] as const)('the average in use beside the typical value: %s', (shape) => {
    const steps = 20_000;
    const normals = Array.from({ length: steps }, (_, i) => normalQuantile((i + 0.5) / steps));
    const drawn = (s: Scenario, key: UncertainKey) => {
      const { low, mode, high } = s.inputs[key];
      return mean(normals.map(makeQuantile(low, mode, high, shape)));
    };
    for (const product of [meat, roe]) {
      const s: Scenario = { ...product, shape };
      const average = (key: NeedKey) => neededLevel(s, key, 1, 10).average;
      for (const key of ['sellPrice', 'buyPrice', 'survivalPct'] as const) {
        expect(Math.abs(average(key) / drawn(s, key) - 1)).toBeLessThan(1e-4);
      }
      expect(Math.abs(average('runningCost') / (drawn(s, 'feedActual') + drawn(s, 'utilActual')) - 1)).toBeLessThan(1e-4);
    }
  });

  test('a number without a range has its own value as average', () => {
    const { current, average } = neededLevel(inputsOf(roe, { sellPrice: fixed(600_000) }), 'sellPrice', 1, 10);
    expect([current, average]).toEqual([600_000, 600_000]);
  });

  test('null when no level is enough', () => {
    // Meat crab loses on average even when no crab dies.
    expect(meanTotal(inputsOf(meat, { survivalPct: fixed(100) }), 1, n)).toBeLessThan(0);
    expect(neededLevel(meat, 'survivalPct', 1, n)).toEqual({ key: 'survivalPct', current: 85, average: 491 / 6, needed: null });
    const worthless = inputsOf(meat, { sellPrice: fixed(1_000) });
    expect(neededLevel(worthless, 'buyPrice', 1, 500).needed).toBeNull();
    expect(neededLevel(worthless, 'runningCost', 1, 500).needed).toBeNull();
  });

  // Two crabs of 200 g, all inputs fixed. One is left from 25%, both from 75%; in between only the feed
  // bill grows. The total is above 0 from 25 to 60% and again from 75%.
  test('with several crossings, the one above which the total stays up', () => {
    const two: Scenario = {
      ...inputsOf(meat, {
        buyPrice: fixed(100_000), sellPrice: fixed(435_000), days: fixed(25), startWeightG: fixed(200), gainPerDayG: fixed(0),
        feedActual: fixed(1_000), utilActual: fixed(0), grade2Pct: fixed(0), sellThroughPct: fixed(100),
      }),
      crabs: 2, preorderPct: 0, massDeathPct: 0, buyerDefaultPct: 0, labourPerCrabDay: null, equipmentPerCrabDay: null,
    };
    const signs = [24, 25, 50, 74, 75, 100].map((level) => Math.sign(meanTotal(inputsOf(two, { survivalPct: fixed(level) }), 1, 1)));
    expect(signs).toEqual([-1, 1, 1, -1, 1, 1]);
    expect(neededLevel(two, 'survivalPct', 1, 1).needed).toBe(75);
  });
});

describe('how far sale prices can fall', () => {
  test('the investor breaks even after the fall', () => {
    const fall = investorPriceCushion(roe, 1, 3_000)!;
    const { low, mode, high } = roe.inputs.sellPrice;
    const left = 1 - fall / 100;
    const after = inputsOf(roe, { sellPrice: { low: low * left, mode: mode * left, high: high * left } });
    expect(Math.abs(mean(batches(after, 1, 3_000).investor))).toBeLessThan(1_000);
    expect(fall).toBeGreaterThan(0);
  });

  test('null when the investor already loses on average', () => {
    expect(investorPriceCushion(meat, 1, 3_000)).toBeNull();
  });
});

describe('which number to ask about first', () => {
  const n = 3_000;

  test('a better sale price raises the total, dearer feed lowers it', () => {
    for (const s of [meat, roe]) {
      const price = flipRow(s, 'sellPrice', 1, n);
      expect(price.meanLow).toBeLessThan(price.meanBase);
      expect(price.meanBase).toBeLessThan(price.meanHigh);
      const feed = flipRow(s, 'feedActual', 1, n);
      expect(feed.meanLow).toBeGreaterThan(feed.meanBase);
      expect(feed.meanBase).toBeGreaterThan(feed.meanHigh);
    }
  });

  // The typical value moves half way to one end; both ends stay.
  test.each([
    ['roe', roe, 'sellPrice', [475_000, 725_000]],
    ['meat', meat, 'sellPrice', [280_000, 415_000]],
    ['meat', meat, 'buyPrice', [155_000, 205_000]],
    ['roe', roe, 'survivalPct', [70, 90.5]],
  ] as const)('%s: a row holds the means of investor and farmer and the changed verdicts (%#)', (_, s, key, [lowMode, highMode]) => {
    const variants = [s, ...[lowMode, highMode].map((mode) => inputsOf(s, { [key]: { ...s.inputs[key], mode } }))];
    const [base, low, high] = variants.map((v) => summaries(v, 1, n));
    const [vBase, vLow, vHigh] = [base, low, high].map((parties, i) => verdicts(variants[i], { parties }));
    const row = flipRow(s, key, 1, n);
    expect(row.key).toBe(key);
    for (const [got, parties] of [[row.meanBase, base], [row.meanLow, low], [row.meanHigh, high]] as const) {
      expect(got).toBeCloseTo(parties.investor.mean + parties.farmer.mean, 4);
    }
    expect(row.flips).toEqual(PARTIES.filter((party) => vLow[party] !== vBase[party] || vHigh[party] !== vBase[party]));
  });

  test('an input without a range changes nothing', () => {
    const row = flipRow(inputsOf(roe, { days: fixed(24) }), 'days', 1, 2_000);
    expect([row.meanLow, row.meanHigh]).toEqual([row.meanBase, row.meanBase]);
    expect(row.flips).toEqual([]);
  });

  test('labour and equipment are halved and raised by half', () => {
    for (const key of ['labourPerCrabDay', 'equipmentPerCrabDay'] as const) {
      const row = flipRow(roe, key, 1, 2_000);
      const both = (value: number) => {
        const r = batches({ ...roe, [key]: value }, 1, 2_000);
        return mean(r.investor) + mean(r.farmer);
      };
      expect(row.meanLow).toBeCloseTo(both(roe[key]! / 2), 4);
      expect(row.meanHigh).toBeCloseTo(both(roe[key]! * 1.5), 4);
      expect(row.meanLow).toBeGreaterThan(row.meanHigh);
    }
  });

  test('labour that is not entered stays out, and the most the field takes is not passed', () => {
    const empty = flipRow({ ...roe, labourPerCrabDay: null }, 'labourPerCrabDay', 1, 500);
    expect([empty.meanLow, empty.meanHigh]).toEqual([empty.meanBase, empty.meanBase]);
    const full = flipRow({ ...roe, labourPerCrabDay: 50_000 }, 'labourPerCrabDay', 1, 500);
    expect(full.meanHigh).toBe(full.meanBase);
    expect(full.meanLow).toBeGreaterThan(full.meanBase);
  });

  test('each row names the kind of source behind its number', () => {
    const provenance = (key: FlipRow['key']) => flipRow(roe, key, 1, 10).provenance;
    expect(['sellPrice', 'buyPrice', 'utilActual', 'labourPerCrabDay'].map((key) => provenance(key as FlipRow['key'])))
      .toEqual(['source', 'partial', 'assumption', 'partial']);
  });

  test('ask first about the widest row without a full source', () => {
    const row = (key: FlipRow['key'], meanLow: number, meanHigh: number, provenance: FlipRow['provenance']): FlipRow =>
      ({ key, meanLow, meanBase: 0, meanHigh, flips: [], provenance });
    const rows = [
      row('sellPrice', -900, 900, 'source'),
      row('buyPrice', -10, 20, 'partial'),
      row('feedActual', 50, -40, 'assumption'),
      row('labourPerCrabDay', 30, -30, 'partial'),
    ];
    expect(measureFirst(rows)).toBe(rows[2]);
    expect(measureFirst([rows[1], rows[3]])).toBe(rows[3]);
    expect(measureFirst(rows.slice(0, 1))).toBeNull();
    expect(measureFirst([])).toBeNull();
    // A number that changes nothing is not worth asking about.
    expect(measureFirst([row('days', 5, 5, 'assumption')])).toBeNull();
  });
});

describe('stress cases', () => {
  test('each case changes its own numbers', () => {
    for (const s of [meat, roe]) {
      const before = structuredClone(s);
      const { sellPrice, feedActual, utilActual } = s.inputs;
      const price = stressScenario(s, 'price');
      for (const end of ['low', 'mode', 'high'] as const) expect(price.inputs.sellPrice[end]).toBeCloseTo(sellPrice[end] * 0.8, 6);
      expect(price).toEqual(inputsOf(s, { sellPrice: price.inputs.sellPrice }));

      expect(stressScenario(s, 'disease')).toEqual({ ...s, massDeathPct: 20 });
      // Never milder than what the user entered.
      expect(stressScenario({ ...s, massDeathPct: 40 }, 'disease').massDeathPct).toBe(40);

      const cost = stressScenario(s, 'cost');
      for (const end of ['low', 'mode', 'high'] as const) {
        expect(cost.inputs.feedActual[end]).toBeCloseTo(feedActual[end] * 1.3, 6);
        expect(cost.inputs.utilActual[end]).toBeCloseTo(utilActual[end] * 1.3, 6);
      }
      expect(cost).toEqual(inputsOf(s, { feedActual: cost.inputs.feedActual, utilActual: cost.inputs.utilActual }));

      expect(stressScenario(s, 'all')).toEqual({ ...cost, massDeathPct: 20, inputs: { ...cost.inputs, sellPrice: price.inputs.sellPrice } });
      expect(s).toEqual(before);
    }
  });

  test('a stressed scenario stays inside the limits of the fields', () => {
    const edge = inputsOf(meat, {
      sellPrice: { low: 1_000, mode: 1_200, high: 2_000 },
      feedActual: { low: 0, mode: 40_000, high: 50_000 },
      utilActual: fixed(50_000),
    });
    for (const s of [meat, roe, edge]) {
      expect(validateScenario(s)).toEqual([]);
      for (const id of ['price', 'disease', 'cost', 'all'] as const) expect(validateScenario(stressScenario(s, id))).toEqual([]);
    }
    expect(stressScenario(edge, 'all').inputs).toMatchObject({
      sellPrice: { low: 1_000, mode: 1_000, high: 1_600 },
      feedActual: { low: 0, mode: 50_000, high: 50_000 },
      utilActual: fixed(50_000),
    });
  });

  test('a stress cell sums up the batches of the stressed scenario, party by party and in total', () => {
    const n = 12_000;
    const s = { ...roe, platformCostPerBatch: 200_000 };
    for (const id of ['base', 'price', 'all'] as const) {
      const stressed = id === 'base' ? s : stressScenario(s, id);
      const r = batches(stressed, 3, n);
      const parties = summaries(stressed, 3, n);
      const cell = stressCell(s, id, 3, n);
      for (const party of PARTIES) {
        expect(cell.loss[party]).toBe(parties[party].loss);
        expect(cell.mean[party]).toBe(parties[party].mean);
        expect(cell.verdict[party]).toBe(verdictOf(parties[party]));
      }
      expect(cell.totalLoss).toBe(r.investor.filter((x, i) => x + r.farmer[i] + r.platform[i] < 0).length / n);
    }
    expect(stressCell(roe, 'base', 3, 1_000).verdict.platform).toBe('missing');

    // Free crabs that eat nothing and all die: the money only changes hands, and 0 đ is not a loss.
    const nothing = inputsOf(roe, { survivalPct: fixed(0), buyPrice: fixed(0), feedActual: fixed(0), utilActual: fixed(0) });
    expect(stressCell({ ...nothing, labourPerCrabDay: null, equipmentPerCrabDay: null }, 'base', 3, 1_000).totalLoss).toBe(0);
  });
});
