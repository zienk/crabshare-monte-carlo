import { describe, expect, test } from 'vitest';
import check from '../../fixtures/python-check.json';
import { defaultScenario } from '../../src/engine/defaults';
import { BLOCK, FLAG, PARTIES, runBlock, type Party } from '../../src/engine/simulate';
import { summarize, type PartySummary } from '../../src/engine/stats';
import { UNCERTAIN_KEYS, type Rules, type Scenario } from '../../src/engine/types';
import {
  allowancePerCrabDay,
  fairestCell,
  GRID_ALLOWANCES,
  GRID_SHARES,
  gridCell,
  verdictOf,
  verdicts,
  withRules,
  type GridCell,
  type Verdict,
} from '../../src/engine/viability';

const meat = defaultScenario('meat');
const roe = defaultScenario('roe');
const fixed = (value: number) => ({ low: value, mode: value, high: value });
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

  describe('the fairest cell', () => {
    const cell = (allowance: number, sharePct: number, worst: number): GridCell => {
      const loss = { investor: worst, farmer: worst / 2, platform: 1 };
      return { allowance, sharePct, worst, loss, median: loss, mean: loss };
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

    test('does not depend on the order in which workers finish', () => {
      const cells = [cell(700, 25, 0.4), cell(700, 15, 0.4)];
      expect(fairestCell(meat, cells)).toBe(fairestCell(meat, cells.toReversed()));
    });
  });
});
