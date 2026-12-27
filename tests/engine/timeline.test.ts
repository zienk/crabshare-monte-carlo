import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { evaluate } from '../../src/engine/batch';
import { defaultScenario } from '../../src/engine/defaults';
import { DRAW, drawBatch, makeSampler, modeInputs } from '../../src/engine/draws';
import { Rng } from '../../src/engine/rng';
import { runParties } from '../../src/engine/analysis';
import { runTimeline, SALE_WINDOW, trackOf, VIEWS, type Track } from '../../src/engine/timeline';
import type { BatchInputs, Scenario } from '../../src/engine/types';

// The typical roe batch that batch.test.ts works out by hand: 100 crabs, 24 days, 700 đ of feed.
const typical = (): Scenario => {
  const s = defaultScenario('roe');
  return {
    ...s,
    inputs: {
      ...s.inputs,
      sellPrice: { low: 350_000, mode: 600_000, high: 850_000 },
      buyPrice: { low: 250_000, mode: 300_000, high: 350_000 },
      days: { low: 15, mode: 24, high: 33 },
      survivalPct: { low: 55, mode: 85, high: 96 },
      startWeightG: { low: 200, mode: 225, high: 250 },
      gainPerDayG: { low: 0.5, mode: 0.55, high: 0.6 },
      feedActual: { low: 350, mode: 700, high: 1000 },
      utilActual: { low: 350, mode: 500, high: 1000 },
      grade2Pct: { low: 0, mode: 10, high: 30 },
      sellThroughPct: { low: 60, mode: 85, high: 100 },
      surplusDiscountPct: { low: 10, mode: 25, high: 50 },
    },
    preorderPct: 30,
    labourPerCrabDay: null,
    equipmentPerCrabDay: null,
  };
};
const at = (edit: Partial<BatchInputs> = {}, s = typical()) => {
  const inputs = { ...modeInputs(s), ...edit };
  return { track: trackOf(s, inputs), outcome: evaluate(s, inputs), s };
};
const herd = (t: Track, d: number) => t.growing[d] + t.waiting[d] + t.sold[d] + t.dead[d];

describe('a typical batch day by day', () => {
  const { track, outcome } = at();

  test('runs from stocking to the last sale', () => {
    expect(track.harvestDay).toBe(24);
    expect(track.endDay).toBe(24 + SALE_WINDOW);
    expect(track.total).toHaveLength(24 + SALE_WINDOW + 1);
  });

  test('most crabs die early in the season', () => {
    expect(track.growing[0]).toBe(100);
    expect(track.growing[12]).toBe(89); // 100 × (1 − 15% × (1 − 0.5²)) = 88.75: 11 of the 15 deaths by half-way
    expect(track.dead[12]).toBe(11);
  });

  test('delivers the pre-order on harvest day, then sells down to the clearance on the last day', () => {
    // 85 alive: 9 of grade 2 and 76 good, of which 30 were ordered.
    // Within two weeks 85% of 46 = 39 and 85% of 9 = 8; 8 crabs are left for the clearance.
    expect(track.growing[24]).toBe(0);
    expect(track.sold[24]).toBe(30);
    expect(track.waiting[24]).toBe(55);
    expect(track.sold[31]).toBe(30 + 24); // half of 47, halves up
    expect(track.waiting[37]).toBeGreaterThanOrEqual(8);
    expect(track.sold[38]).toBe(85);
    expect(track.waiting[38]).toBe(0);
  });

  test('takes out money every day until the first sale', () => {
    expect(track.total[0]).toBe(-6_750_000);
    // Day 12: 100 × (12 − 0.15 × (12²/24 − 12³/1,728)) = 1,125 crab-days × 700 đ, and 12 × 100 boxes × 500 đ.
    expect(track.spent[12]).toBe(6_750_000 + 787_500 + 600_000);
    expect(track.total[12]).toBe(-track.spent[12]);
    expect(track.received[23]).toBe(0);
    expect(track.received[24]).toBeGreaterThan(0);
  });

  test('CrabShare pays the farmer on day 0, half-way and at settlement', () => {
    expect(track.farmer[0]).toBe(1_029_000);
    expect(track.midPayDay).toBe(12);
    expect(track.farmer[12] - track.farmer[11]).toBeGreaterThan(900_000);
    expect(track.farmer[38]).toBe(outcome.farmer);
  });

  test("keeps the investor's capital until settlement", () => {
    expect(track.investor[0]).toBe(-outcome.capital);
    expect(track.investor[37]).toBe(-outcome.capital);
    expect(track.investor[38]).toBe(outcome.investor);
  });
});

test('an odd season pays the second half on the first whole day after half-way', () => {
  expect(at({ days: 25 }).track.midPayDay).toBe(13);
});

test('a batch that dies out ends on that day, without the second payment if it died early', () => {
  const { track, outcome } = at({ massDeath: true, massDeathAt: 0.3, massDeathSurvival: 0 });
  expect(outcome.depleted).toBe(true);
  expect(track.harvestDay).toBeNull();
  expect(track.midPayDay).toBeNull();
  expect(track.endDay).toBe(8); // 0.3 × 24 = 7.2
  expect(track.dead[8]).toBe(100);
  expect(track.received[8]).toBe(0);
  expect(track.farmer[8]).toBe(outcome.farmer);
});

test('an early sale ends the batch on the day of that sale', () => {
  const base = typical();
  const s = { ...base, rules: { ...base.rules, liquidateAtPct: 70 as const } };
  const { track, outcome } = at({ massDeath: true, massDeathAt: 0.25, massDeathSurvival: 0.5 }, s);
  expect(outcome.liquidated).toBe(true);
  expect(track.endDay).toBe(outcome.daysUsed);
  expect(track.sold[track.endDay]).toBe(outcome.alive);
  expect(track.received[track.endDay]).toBe(outcome.revenue);
});

test('every batch ends on the đồng that the settlement gives, and never loses a crab', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: 100_000 }),
      fc.constantFrom('meat' as const, 'roe' as const),
      fc.constantFrom(0 as const, 30 as const, 50 as const, 70 as const),
      fc.integer({ min: 1, max: 400 }),
      fc.option(fc.integer({ min: 0, max: 900_000 }), { nil: null }),
      (seed, product, liquidateAtPct, crabs, platformCostPerBatch) => {
        const base = defaultScenario(product);
        const s: Scenario = { ...base, crabs, platformCostPerBatch, massDeathPct: 40, buyerDefaultPct: 30, rules: { ...base.rules, liquidateAtPct } };
        const z = new Float64Array(DRAW.COUNT);
        const inputs = modeInputs(s);
        drawBatch(Rng.forBlock(seed, 0), z);
        makeSampler(s)(z, inputs);
        const track = trackOf(s, inputs);
        const outcome = evaluate(s, inputs);
        const end = track.endDay;
        expect(track.investor[end]).toBe(outcome.investor);
        expect(track.farmer[end]).toBe(outcome.farmer);
        expect(track.total[end]).toBe(outcome.investor + outcome.farmer + outcome.platform);
        expect(track.received[end]).toBe(outcome.revenue);
        for (let d = 0; d <= end; d++) {
          expect(herd(track, d)).toBe(crabs);
          if (d > 0) {
            expect(track.dead[d]).toBeGreaterThanOrEqual(track.dead[d - 1]);
            expect(track.sold[d]).toBeGreaterThanOrEqual(track.sold[d - 1]);
            expect(track.spent[d]).toBeGreaterThanOrEqual(track.spent[d - 1]);
            expect(track.received[d]).toBeGreaterThanOrEqual(track.received[d - 1]);
          }
        }
        expect(track.growing[end] + track.waiting[end]).toBe(0);
      },
    ),
    { numRuns: 400 },
  );
});

describe('many batches', () => {
  const s = defaultScenario('roe');
  const result = runTimeline(s, 1, 2_000);

  test('are the same batches as in a single-lot run', () => {
    const { investor, farmer } = runParties(s, 1, 2_000);
    for (const [view, values] of [['investor', investor], ['farmer', farmer]] as const) {
      const last = result.views[view].bands.at(-1)!;
      const sorted = Float64Array.from(values).sort();
      expect(last.p50).toBeCloseTo((sorted[999] + sorted[1000]) / 2, 6);
      expect(result.views[view].loss).toBe(values.filter((v) => v < 0).length / 2_000);
    }
  });

  test('have bands in order on every day', () => {
    expect(result.lastDay).toBe(s.inputs.days.high + SALE_WINDOW);
    for (const view of VIEWS) {
      expect(result.views[view].bands).toHaveLength(result.lastDay + 1);
      for (const { p5, p25, p50, p75, p95 } of result.views[view].bands) {
        expect([p5, p25, p50, p75, p95]).toEqual([p5, p25, p50, p75, p95].toSorted((a, b) => a - b));
      }
    }
  });

  test('are shown by 20 of them, each for 5 in 100, from the worst end to the best', () => {
    for (const view of VIEWS) {
      const { lots, loss } = result.views[view];
      expect(lots).toHaveLength(20);
      const ends = lots.map((lot) => lot.track[view].at(-1)!);
      expect(ends).toEqual(ends.toSorted((a, b) => a - b));
      expect(Math.abs(ends.filter((end) => end < 0).length / 20 - loss)).toBeLessThanOrEqual(0.025 + 1e-9);
      for (const { track, inputs } of lots) expect(track).toEqual(trackOf(s, inputs));
    }
  });

  test('sum up when the money is out, short and back', () => {
    const { facts } = result;
    expect(facts.deepest.p50).toBeLessThan(0);
    expect(facts.lockedDays.p50).toBeGreaterThanOrEqual(s.inputs.days.low + SALE_WINDOW);
    const { share, beforeMidPay, withLargerFirst } = facts.farmerShort;
    expect(share).toBeLessThanOrEqual(1);
    expect(beforeMidPay).toBeLessThanOrEqual(share);
    expect(withLargerFirst).toBeLessThanOrEqual(share);
    expect(withLargerFirst).toBeGreaterThanOrEqual(0);
  });
});
