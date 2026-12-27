import { describe, expect, test } from 'vitest';
import {
  assembleCompare,
  assembleLot,
  breakEven,
  compareBlock,
  computeDrivers,
  DRIVER_RUNS,
  driverScenario,
  sweepPoint,
  sweepValues,
  type SweepKey,
} from '../../src/engine/analysis';
import { evaluate } from '../../src/engine/batch';
import { defaultScenario } from '../../src/engine/defaults';
import { DRAW, modeInputs } from '../../src/engine/draws';
import { BLOCK, FLAG, PARTIES, runBlock, type BlockResult } from '../../src/engine/simulate';
import { quantileDots, spearman, summarize } from '../../src/engine/stats';
import { UNCERTAIN_KEYS, type Range3, type Rules, type Scenario, type UncertainKey } from '../../src/engine/types';

const meat = defaultScenario('meat');
const roe = defaultScenario('roe');
const withRules = (s: Scenario, rules: Partial<Rules>): Scenario => ({ ...s, rules: { ...s.rules, ...rules } });
const withInputs = (s: Scenario, inputs: Partial<Record<UncertainKey, Range3>>): Scenario => ({
  ...s,
  inputs: { ...s.inputs, ...inputs },
});
const fixed = (x: number): Range3 => ({ low: x, mode: x, high: x });
const allFixed = (s: Scenario): Scenario =>
  withInputs(s, Object.fromEntries(UNCERTAIN_KEYS.map((key) => [key, fixed(s.inputs[key].mode)])));

const run = (s: Scenario, blocks: number, seed = 1, keepDraws = false, n = BLOCK) =>
  Array.from({ length: blocks }, (_, block) => runBlock(s, seed, block, n, keepDraws));
const driverRun = (s: Scenario, seed = 1) => run(driverScenario(s), DRIVER_RUNS / BLOCK, seed, true);
const lot = (s: Scenario, blocks: number, seed = 1) => assembleLot(s, seed, run(s, blocks, seed), driverRun(s, seed));

const meatLot = lot(meat, 10);
const roeLot = lot(roe, 10);

// A block whose results are typed in by hand.
const block = (number: number, rows: { investor: number; farmer?: number; platform?: number; extra?: number; short?: number }[]): BlockResult => {
  const column = (pick: (row: (typeof rows)[number]) => number | undefined) => Float64Array.from(rows, (row) => pick(row) ?? 0);
  return {
    block: number,
    n: rows.length,
    investor: column((r) => r.investor),
    farmer: column((r) => r.farmer),
    platform: column((r) => r.platform),
    capital: column(() => 100),
    survivalPct: column(() => 90),
    shortage: column((r) => r.short),
    extra: column((r) => r.extra),
    flags: Uint8Array.from(rows, (r) => (r.short ? FLAG.SHORTAGE : 0)),
  };
};

describe('assembleLot', () => {
  test('the order in which blocks arrive does not matter', () => {
    const blocks = run(roe, 10);
    const drivers = driverRun(roe);
    const forward = assembleLot(roe, 1, blocks, drivers);
    expect(assembleLot(roe, 1, [...blocks].reverse(), [...drivers].reverse())).toEqual(forward);
    const mixed = [3, 9, 0, 7, 1, 5, 8, 2, 6, 4].map((i) => blocks[i]);
    expect(assembleLot(roe, 1, mixed, drivers)).toEqual(forward);
    expect(blocks.map((b) => b.block)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  test('default loss shares agree with the independent model', () => {
    expect(meatLot.runs).toBe(100_000);
    expect(meatLot.parties.investor.loss).toBeGreaterThan(0.52);
    expect(meatLot.parties.investor.loss).toBeLessThan(0.58);
    expect(roeLot.parties.investor.loss).toBeGreaterThan(0.14);
    expect(roeLot.parties.investor.loss).toBeLessThan(0.18);
  });

  test('total adds the three results of the same batch, and beforeExtra gives labour and equipment back', () => {
    // Totals −5, 13, 1 in batch order; adding sorted columns instead would give −14, 2 and 21.
    const rows = [
      { investor: -10, farmer: 4, platform: 1, extra: 2 },
      { investor: 20, farmer: -8, platform: 1, extra: 3 },
      { investor: 5, farmer: -4, platform: 0, extra: 7 },
    ];
    const r = assembleLot(roe, 1, [block(1, rows.slice(1)), block(0, rows.slice(0, 1))], driverRun(roe));
    expect([...r.totalSorted]).toEqual([-5, 1, 13]);
    expect(r.total).toEqual(summarize(Float64Array.of(-5, 1, 13)));
    expect([...r.sorted.farmer]).toEqual([-8, -4, 4]);
    expect(r.beforeExtra.farmer).toEqual(summarize(Float64Array.of(-5, 3, 6)));
    expect(r.beforeExtra.total).toEqual(summarize(Float64Array.of(-3, 8, 16)));
  });

  test('the total does not depend on the fee or the farmer’s share', () => {
    const other = lot(withRules(roe, { platformFeePct: 5, baseSharePct: 30 }), 10);
    expect(other.totalSorted).toEqual(roeLot.totalSorted);
    expect(other.beforeExtra.total).toEqual(roeLot.beforeExtra.total);
    expect(other.sorted.investor).not.toEqual(roeLot.sorted.investor);
  });

  test('counts events, shortages, tiers and capital', () => {
    const s = { ...withRules(roe, { liquidateAtPct: 70 }), massDeathMaxSurvivalPct: 5, preorderPct: 50 };
    const blocks = run(s, 2);
    const r = assembleLot(s, 1, blocks, driverRun(s));
    const n = 20_000;
    let sum = 0;
    let short = 0;
    const events = { massDeath: 0, liquidated: 0, depleted: 0 };
    const tiers = { none: 0, half: 0, full: 0 };
    const capital: number[] = [];
    for (const b of blocks) {
      for (let i = 0; i < b.n; i++) {
        if (b.shortage[i] > 0) short++;
        sum += b.shortage[i];
        if (b.flags[i] & FLAG.MASS_DEATH) events.massDeath++;
        if (b.flags[i] & FLAG.LIQUIDATED) events.liquidated++;
        if (b.flags[i] & FLAG.DEPLETED) events.depleted++;
        tiers[b.survivalPct[i] < 70 ? 'none' : b.survivalPct[i] < 85 ? 'half' : 'full']++;
        capital.push(b.capital[i]);
      }
    }
    expect(Math.min(short, ...Object.values(events), ...Object.values(tiers))).toBeGreaterThan(0);
    expect(r.per100).toEqual({
      massDeath: (100 * events.massDeath) / n,
      liquidated: (100 * events.liquidated) / n,
      depleted: (100 * events.depleted) / n,
      shortage: (100 * short) / n,
    });
    expect(r.meanShortageWhenShort).toBeCloseTo(sum / short, 10);
    expect(r.tiers).toEqual({ none: tiers.none / n, half: tiers.half / n, full: tiers.full / n });
    capital.sort((a, b) => a - b);
    expect(r.medianCapital).toBe((capital[n / 2 - 1] + capital[n / 2]) / 2);
  });

  test('no shortage gives 0, not NaN', () => {
    const s = { ...roe, preorderPct: 0 };
    expect(assembleLot(s, 1, run(s, 1), driverRun(s)).meanShortageWhenShort).toBe(0);
  });

  test('convergence follows the investor’s loss share in the order the batches were drawn', () => {
    const points = roeLot.convergence;
    const inOrder = run(roe, 10).flatMap((b) => [...b.investor]);
    expect(points[0].n).toBe(100);
    expect(points.at(-1)).toEqual({ n: 100_000, loss: roeLot.parties.investor.loss, se: roeLot.parties.investor.se });
    for (let i = 0; i < points.length; i++) {
      const { n, loss, se } = points[i];
      if (i > 0) expect(n).toBeGreaterThan(points[i - 1].n);
      expect(loss).toBe(inOrder.slice(0, n).filter((x) => x < 0).length / n);
      expect(se).toBeCloseTo(Math.sqrt((loss * (1 - loss)) / n), 15);
    }
    // Fewer batches than the first point: one point holds them all.
    const small = assembleLot(roe, 1, run(roe, 1, 1, false, 30), driverRun(roe));
    expect(small.convergence.map((p) => p.n)).toEqual([30]);
  });

  test('the 100 boxes below zero are the headline number, for every party', () => {
    for (const r of [meatLot, roeLot]) {
      for (const party of PARTIES) {
        const below = quantileDots(r.sorted[party], 100).filter((d) => d < 0).length;
        // Not Math.round(100 * loss): 100 × 0.145 is 14.499999999999998.
        const losses = r.sorted[party].filter((v) => v < 0).length;
        expect(below).toBe(Math.round((100 * losses) / r.runs));
      }
    }
  });
});

describe('drivers', () => {
  const find = (r: { drivers: ReturnType<typeof computeDrivers> }, party: (typeof PARTIES)[number], key: string) =>
    r.drivers[party].find((d) => d.key === key)!;

  test('the driver run drops both correlations and nothing else', () => {
    expect(driverScenario(roe)).toEqual({ ...roe, corrBuySell: 0, corrMarketDiscount: 0 });
    expect(roe.corrBuySell).toBe(0.6);
  });

  test('every input fixed: all constant, no effect, no NaN', () => {
    const s: Scenario = { ...allFixed(roe), massDeathPct: 0, buyerDefaultPct: 100 };
    const r = lot(s, 1);
    for (const party of PARTIES) {
      expect(r.drivers[party]).toHaveLength(13);
      const { loss } = r.parties[party];
      for (const d of r.drivers[party]) {
        expect(d).toEqual({ key: d.key, rho: 0, lossLow: loss, lossHigh: loss, constant: true });
      }
      expect(new Set(quantileDots(r.sorted[party], 100)).size).toBe(1);
      expect(Object.values(r.parties[party]).some(Number.isNaN)).toBe(false);
    }
  });

  test('the overall loss is that of the same batches: the two sides of an event average to it', () => {
    const drivers = driverRun(roe);
    const r = assembleLot(roe, 1, run(roe, 10), drivers);
    const happened = drivers.flatMap((b) => [...b.flags]).filter((flags) => flags & FLAG.BUYER_DEFAULT).length / DRIVER_RUNS;
    for (const party of PARTIES) {
      const { lossLow, lossHigh } = find(r, party, 'buyerDefault');
      expect(r.driverLoss[party]).toBeCloseTo((1 - happened) * lossLow + happened * lossHigh, 10);
    }
    expect(r.driverLoss.investor).not.toBeCloseTo(r.parties.investor.loss, 2);
  });

  test('one fixed input is constant while the others keep their effect', () => {
    const r = lot(withInputs(roe, { sellPrice: fixed(600_000) }), 1);
    expect(find(r, 'investor', 'sellPrice')).toMatchObject({ rho: 0, constant: true });
    expect(find(r, 'investor', 'survivalPct').constant).toBe(false);
    expect(find(r, 'investor', 'survivalPct').rho).toBeGreaterThan(0.2);
    expect(r.drivers.investor.at(-1)!.key).toBe('sellPrice');
  });

  test('are sorted by strength; the sale price is the strongest for the roe investor', () => {
    for (const r of [meatLot, roeLot]) {
      for (const party of PARTIES) {
        const strength = r.drivers[party].map((d) => Math.abs(d.rho));
        expect(strength).toEqual([...strength].sort((a, b) => b - a));
      }
    }
    expect(roeLot.drivers.investor[0].key).toBe('sellPrice');
    expect(roeLot.drivers.investor[0].rho).toBeGreaterThan(0);
    expect(roeLot.drivers.investor[0].lossLow).toBeGreaterThan(roeLot.drivers.investor[0].lossHigh);
  });

  test('a dear purchase raises the investor’s loss although it goes with a high sale price', () => {
    for (const r of [meatLot, roeLot]) {
      const d = find(r, 'investor', 'buyPrice');
      expect(d.rho).toBeLessThan(-0.05);
      expect(d.lossHigh).toBeGreaterThan(d.lossLow);
    }
  });

  test('costs the farmer pays touch the farmer and not the investor', () => {
    expect(find(roeLot, 'farmer', 'feedActual').rho).toBeLessThan(-0.3);
    expect(Math.abs(find(roeLot, 'investor', 'feedActual').rho)).toBeLessThan(0.03);
  });

  test('rho and the two losses, worked out the long way', () => {
    const blocks = driverRun(roe);
    const drivers = computeDrivers(driverScenario(roe), blocks);
    const slot = { sellPrice: DRAW.SELL, buyPrice: DRAW.BUY, survivalPct: DRAW.SURVIVAL, days: DRAW.DAYS,
      startWeightG: DRAW.START_WEIGHT, gainPerDayG: DRAW.GAIN, feedActual: DRAW.FEED, utilActual: DRAW.UTIL,
      grade2Pct: DRAW.GRADE2, sellThroughPct: DRAW.SELL_THROUGH, surplusDiscountPct: DRAW.DISCOUNT };
    const share = (rows: { y: number }[]) => rows.filter((r) => r.y < 0).length / rows.length;
    for (const party of PARTIES) {
      const y = blocks.flatMap((b) => [...b[party]]);
      for (const key of UNCERTAIN_KEYS) {
        const z = blocks.flatMap((b) => [...b.draws![slot[key]]]);
        const rows = z.map((value, i) => ({ z: value, y: y[i] })).sort((a, b) => a.z - b.z);
        const d = drivers[party].find((x) => x.key === key)!;
        expect(d.rho).toBeCloseTo(spearman(z, y), 12);
        expect(d.lossLow).toBe(share(rows.slice(0, 2000)));
        expect(d.lossHigh).toBe(share(rows.slice(-2000)));
        expect(d.constant).toBe(false);
      }
      for (const [key, flag] of [['massDeath', FLAG.MASS_DEATH], ['buyerDefault', FLAG.BUYER_DEFAULT]] as const) {
        const happened = blocks.flatMap((b) => [...b.flags].map((f) => (f & flag ? 1 : 0)));
        const d = drivers[party].find((x) => x.key === key)!;
        expect(d.rho).toBeCloseTo(spearman(happened, y), 12);
        expect(d.lossLow).toBe(share(y.filter((_, i) => !happened[i]).map((value) => ({ y: value }))));
        expect(d.lossHigh).toBe(share(y.filter((_, i) => happened[i]).map((value) => ({ y: value }))));
      }
    }
  });

  test('mass death ruins the investor', () => {
    const d = find(roeLot, 'investor', 'massDeath');
    expect(d.lossHigh).toBeGreaterThan(0.9);
    expect(d.lossLow).toBeLessThan(0.2);
    expect(d.rho).toBeLessThan(0);
  });

  test('an event too rare to occur in the run is constant', () => {
    const r = lot({ ...roe, massDeathPct: 1e-7 }, 1);
    expect(find(r, 'investor', 'massDeath')).toMatchObject({ constant: true, rho: 0 });
  });
});

describe('breakEven', () => {
  const investorAt = (s: Scenario, change: Partial<Record<UncertainKey, number>>) =>
    evaluate(s, { ...modeInputs(s), ...change });

  test.each([['meat', meat], ['roe', roe]] as [string, Scenario][])('the typical %s batch just returns its capital', (_, s) => {
    const { sellPrice, survivalPct } = breakEven(s);
    const at = investorAt(s, { sellPrice: sellPrice! });
    expect(Math.abs(at.investor)).toBeLessThan(0.01 * at.capital);
    expect(at.investor).toBeGreaterThanOrEqual(0);
    expect(investorAt(s, { sellPrice: sellPrice! - 1 }).investor).toBeLessThan(0);
    expect(investorAt(s, { sellPrice: Math.round(sellPrice! * 0.95) }).investor).toBeLessThan(0);

    expect(investorAt(s, { survivalPct: survivalPct! }).investor).toBeGreaterThanOrEqual(0);
    expect(investorAt(s, { survivalPct: (Math.round(survivalPct! * 10) - 1) / 10 }).investor).toBeLessThan(0);
  });

  test('is null when no allowed value is enough', () => {
    // Nobody left to sell, whatever the price.
    expect(breakEven(withInputs(roe, { survivalPct: fixed(0) })).sellPrice).toBeNull();
    // Sold for less than it cost, whatever survives.
    expect(breakEven(withInputs(roe, { sellPrice: fixed(200_000) })).survivalPct).toBeNull();
  });

  test('every survival rate from the answer up is enough, even when an earlier sale does better than a later one', () => {
    // A vote before half of the season saves the second instalment, so 39% beats 41% here.
    const s = withRules(withInputs(roe, { sellPrice: fixed(1_050_000) }), { liquidateAtPct: 70 });
    expect(investorAt(s, { survivalPct: 39 }).investor).toBeGreaterThan(0);
    expect(investorAt(s, { survivalPct: 41 }).investor).toBeLessThan(0);

    const from = breakEven(s).survivalPct!;
    expect(from).toBeGreaterThan(41);
    for (let tenths = Math.round(from * 10); tenths <= 1000; tenths++) {
      expect(investorAt(s, { survivalPct: tenths / 10 }).investor).toBeGreaterThanOrEqual(0);
    }
    expect(investorAt(s, { survivalPct: (Math.round(from * 10) - 1) / 10 }).investor).toBeLessThan(0);
  });

  test('does not change the scenario', () => {
    const before = structuredClone(roe);
    breakEven(roe);
    expect(roe).toEqual(before);
  });
});

describe('comparing two sets of rules', () => {
  const compare = (a: Scenario, b: Scenario, blocks = 2) =>
    Array.from({ length: blocks }, (_, i) => compareBlock(a, b, 1, i, 5000));

  test('a scenario against itself', () => {
    const r = assembleCompare(compare(roe, structuredClone(roe)));
    expect(r.runs).toBe(10_000);
    for (const party of PARTIES) {
      expect(r.parties[party]).toMatchObject({ meanDiff: 0, better: 0, worse: 0 });
      expect(r.parties[party].b).toEqual(r.parties[party].a);
    }
    expect(r.shortageA).toBe(r.shortageB);
  });

  test.each([['meat', meat], ['roe', roe], ['roe with early stop', withRules(roe, { liquidateAtPct: 70 })]] as [string, Scenario][])(
    'a larger farmer share never helps the investor and never hurts the farmer: %s',
    (_, s) => {
      for (const [low, high] of [[10, 20], [20, 30]]) {
        for (const { a, b } of compare(withRules(s, { baseSharePct: low }), withRules(s, { baseSharePct: high }))) {
          for (let i = 0; i < a.n; i++) {
            if (b.investor[i] > a.investor[i] || b.farmer[i] < a.farmer[i]) throw new Error(`batch ${a.block}/${i}`);
          }
        }
      }
    },
  );

  test('differences are B minus A, batch by batch', () => {
    const pairs = [
      { a: block(1, [{ investor: 10 }]), b: block(1, [{ investor: 4 }]) },
      { a: block(0, [{ investor: 1, short: 3 }, { investor: 2, short: 1 }, { investor: 3 }]), b: block(0, [{ investor: 3, short: 2 }, { investor: 2 }, { investor: 5 }]) },
    ];
    const r = assembleCompare(pairs);
    expect(r.runs).toBe(4);
    expect(r.parties.investor).toMatchObject({ meanDiff: -0.5, better: 0.5, worse: 0.25 });
    expect(r.parties.investor.a).toEqual(summarize(Float64Array.of(1, 2, 3, 10)));
    expect(r.parties.investor.b).toEqual(summarize(Float64Array.of(2, 3, 4, 5)));
    expect([r.shortageA, r.shortageB]).toEqual([0.5, 0.25]);
    expect(assembleCompare([...pairs].reverse())).toEqual(r);
  });

  test('the error of a mean difference comes from the pairs, not from the spread of the batches', () => {
    // B gives 5 less, 1 less, 1 less and 5 less, although the batches themselves lie far apart.
    const pairs = [
      { a: block(0, [{ investor: -900, platform: 1 }, { investor: 100 }, { investor: 4000 }, { investor: 70 }]), b: block(0, [{ investor: -905, platform: 6 }, { investor: 99 }, { investor: 3999 }, { investor: 65 }]) },
    ];
    const r = assembleCompare(pairs);
    expect(r.parties.investor.meanDiff).toBe(-3);
    expect(r.parties.investor.seDiff).toBeCloseTo(Math.sqrt(16 / 3 / 4), 12);
    expect(r.parties.farmer).toMatchObject({ meanDiff: 0, seDiff: 0 });
    // Investor, farmer and platform of each batch added up: 0, −1, −1, −5.
    expect(r.total.meanDiff).toBe(-1.75);
    expect(r.total.seDiff).toBeCloseTo(Math.sqrt(14.75 / 3 / 4), 12);
  });

  test('a rule that only divides money leaves the three parties together where they were', () => {
    const share = assembleCompare(compare(roe, withRules(roe, { baseSharePct: 30, utilPerCrabDay: 560 })));
    expect(share.parties.farmer.meanDiff).toBeGreaterThan(0);
    expect(share.total).toEqual({ meanDiff: 0, seDiff: 0 });
    const noPreorder = assembleCompare(compare(roe, { ...roe, preorderPct: 0 }));
    expect(noPreorder.total.meanDiff).toBeLessThan(-2 * noPreorder.total.seDiff);
  });
});

describe('sweep', () => {
  const N = 4000;
  const KEYS: SweepKey[] = ['sellPrice', 'buyPrice', 'survivalPct', 'preorderPct', 'platformFeePct', 'baseSharePct', 'survivalThresholdPct'];

  test('11 even steps over the range of each number', () => {
    const ends: Record<SweepKey, [number, number]> = {
      sellPrice: [350_000, 850_000],
      buyPrice: [250_000, 350_000],
      survivalPct: [55, 96],
      preorderPct: [0, 50],
      platformFeePct: [0, 10],
      baseSharePct: [10, 30],
      survivalThresholdPct: [75, 95],
    };
    for (const key of KEYS) {
      const x = sweepValues(roe, key);
      expect(x).toHaveLength(11);
      expect([x[0], x[10]]).toEqual(ends[key]);
      const step = (ends[key][1] - ends[key][0]) / 10;
      for (let i = 1; i < 11; i++) expect(x[i] - x[i - 1]).toBeCloseTo(step, 6);
    }
  });

  test('a point is a plain run with that number fixed, on the same batches', () => {
    const point = sweepPoint(roe, 'sellPrice', 500_000, 9, BLOCK + 500);
    const s = withInputs(roe, { sellPrice: fixed(500_000) });
    const blocks = [runBlock(s, 9, 0, BLOCK, false), runBlock(s, 9, 1, 500, false)];
    expect(point.x).toBe(500_000);
    for (const party of PARTIES) {
      const all = summarize(Float64Array.from(blocks.flatMap((b) => [...b[party]])).sort());
      expect(point.loss[party]).toBe(all.loss);
      expect(point.median[party]).toBe(all.p50);
      expect(point.mean[party]).toBe(all.mean);
    }
  });

  test('each key changes its own number', () => {
    const expected: Record<SweepKey, (x: number) => Scenario> = {
      sellPrice: (x) => withInputs(roe, { sellPrice: fixed(x) }),
      buyPrice: (x) => withInputs(roe, { buyPrice: fixed(x) }),
      survivalPct: (x) => withInputs(roe, { survivalPct: fixed(x) }),
      preorderPct: (x) => ({ ...roe, preorderPct: x }),
      platformFeePct: (x) => withRules(roe, { platformFeePct: x }),
      baseSharePct: (x) => withRules(roe, { baseSharePct: x }),
      survivalThresholdPct: (x) => withRules(roe, { survivalThresholdPct: x }),
    };
    for (const key of KEYS) {
      const x = sweepValues(roe, key)[8];
      const { investor, farmer, platform } = runBlock(expected[key](x), 1, 0, 1000, false);
      const point = sweepPoint(roe, key, x, 1, 1000);
      expect([point.mean.investor, point.mean.farmer, point.mean.platform]).toEqual(
        [investor, farmer, platform].map((values) => summarize(values.slice().sort()).mean),
      );
    }
  });

  test('the investor loses less often as the sale price rises, and more often as the purchase price rises', () => {
    const losses = (key: SweepKey) => sweepValues(roe, key).map((x) => sweepPoint(roe, key, x, 1, N).loss.investor);
    const up = losses('sellPrice');
    const down = losses('buyPrice');
    for (let i = 1; i < 11; i++) {
      expect(up[i]).toBeLessThanOrEqual(up[i - 1]);
      expect(down[i]).toBeGreaterThanOrEqual(down[i - 1]);
    }
    expect(up[0]).toBeGreaterThan(up[10]);
  });
});
