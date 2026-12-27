import { describe, expect, test } from 'vitest';
import check from '../../fixtures/python-check.json';
import { evaluate } from '../../src/engine/batch';
import { defaultScenario } from '../../src/engine/defaults';
import { DRAW, makeSampler, modeInputs } from '../../src/engine/draws';
import {
  assemblePlatform,
  drawMonth,
  platformRng,
  PORTFOLIO_SIZES,
  runPlatformChunk,
  validatePlan,
  type PlatformChunk,
  type PlatformPlan,
} from '../../src/engine/platform';
import { Rng } from '../../src/engine/rng';
import type { Scenario } from '../../src/engine/types';

const meat = defaultScenario('meat');
const roe = defaultScenario('roe');
const plan: PlatformPlan = {
  batchesPerMonth: 20,
  roeShare: 0.5,
  fixedCostPerMonth: 1_000_000,
  marketShare: 0.5,
  diseaseShare: 0.3,
};
const chunks = (p: PlatformPlan, count: number, futures: number, seed = 1, m = meat, r = roe) =>
  Array.from({ length: count }, (_, chunk) => runPlatformChunk(m, r, p, seed, chunk, futures));

const pearson = (a: number[], b: number[]) => {
  const mean = (x: number[]) => x.reduce((s, v) => s + v, 0) / x.length;
  const ma = mean(a);
  const mb = mean(b);
  const dot = (x: number[], mx: number, y: number[], my: number) => x.reduce((s, v, i) => s + (v - mx) * (y[i] - my), 0);
  return dot(a, ma, b, mb) / Math.sqrt(dot(a, ma, a, ma) * dot(b, mb, b, mb));
};

// The draws of many months: slots[month][batch] holds the 15 slots, roe[month][batch] the product.
const drawMonths = (p: PlatformPlan, count: number, seed = 1) => {
  const rng = platformRng(seed, 0);
  return Array.from({ length: count }, () => {
    const batches: { roe: boolean; z: Float64Array }[] = [];
    drawMonth(rng, p, (batch, isRoe, z) => {
      expect(batch).toBe(batches.length);
      batches.push({ roe: isRoe, z: z.slice() });
    });
    return batches;
  });
};

describe('shared shocks', () => {
  const months = drawMonths(plan, 8000);
  const slotOf = (batch: number, slot: number) => months.map((m) => m[batch].z[slot]);

  test('a month always draws 100 batches', () => {
    expect(new Set(months.map((m) => m.length))).toEqual(new Set([100]));
  });

  test('two batches of one month share half of the variance of the sale price', () => {
    expect(Math.abs(pearson(slotOf(0, DRAW.SELL), slotOf(1, DRAW.SELL)) - 0.5)).toBeLessThan(0.03);
    expect(Math.abs(pearson(slotOf(3, DRAW.SELL), slotOf(77, DRAW.SELL)) - 0.5)).toBeLessThan(0.03);
    expect(Math.abs(pearson(slotOf(0, DRAW.MASS_DEATH), slotOf(1, DRAW.MASS_DEATH)) - 0.3)).toBeLessThan(0.03);
  });

  test('months are independent', () => {
    for (const slot of [DRAW.SELL, DRAW.MASS_DEATH]) {
      const first = slotOf(0, slot);
      expect(Math.abs(pearson(first.slice(1), first.slice(0, -1)))).toBeLessThan(0.03);
    }
  });

  test('nothing else is shared', () => {
    expect(Math.abs(pearson(slotOf(0, DRAW.SELL), slotOf(1, DRAW.MASS_DEATH)))).toBeLessThan(0.03);
    for (let slot = 0; slot < DRAW.COUNT; slot++) {
      if (slot === DRAW.SELL || slot === DRAW.MASS_DEATH) continue;
      expect(Math.abs(pearson(slotOf(0, slot), slotOf(1, slot)))).toBeLessThan(0.04);
    }
  });

  test('each batch on its own is unchanged: 5% mass death, and a standard normal sale price', () => {
    const sample = makeSampler(roe);
    const x = modeInputs(roe);
    let events = 0;
    let n = 0;
    let sum = 0;
    let squares = 0;
    let below = 0; // Φ(−1.6449) = 5%
    for (const month of months) {
      for (const { z } of month) {
        sample(z, x);
        if (x.massDeath) events++;
        n++;
        sum += z[DRAW.SELL];
        squares += z[DRAW.SELL] ** 2;
        if (z[DRAW.SELL] < -1.6448536269514722) below++;
      }
    }
    expect(Math.abs(events / n - 0.05)).toBeLessThan(0.005);
    expect(Math.abs(sum / n)).toBeLessThan(0.03);
    expect(Math.abs(squares / n - 1)).toBeLessThan(0.03);
    expect(Math.abs(below / n - 0.05)).toBeLessThan(0.005);
  });

  test('the product follows its share', () => {
    const share = (p: PlatformPlan, count: number) => {
      const all = drawMonths(p, count).flat();
      return all.filter((b) => b.roe).length / all.length;
    };
    expect(Math.abs(share({ ...plan, roeShare: 0.3 }, 500) - 0.3)).toBeLessThan(0.01);
    expect(share({ ...plan, roeShare: 0 }, 50)).toBe(0);
    expect(share({ ...plan, roeShare: 1 }, 50)).toBe(1);
  });

  test('shares of 0 and 1 leave batches independent or give them one shock', () => {
    const alone = drawMonths({ ...plan, marketShare: 0, diseaseShare: 0 }, 4000);
    expect(Math.abs(pearson(alone.map((m) => m[0].z[DRAW.SELL]), alone.map((m) => m[1].z[DRAW.SELL])))).toBeLessThan(0.05);
    const together = drawMonths({ ...plan, marketShare: 1, diseaseShare: 1 }, 20);
    for (const month of together) {
      for (const slot of [DRAW.SELL, DRAW.MASS_DEATH]) expect(new Set(month.map((b) => b.z[slot])).size).toBe(1);
    }
  });

  test('the plan’s money and size do not change the draws', () => {
    expect(drawMonths({ ...plan, batchesPerMonth: 99, fixedCostPerMonth: 0 }, 5)).toEqual(drawMonths(plan, 5));
  });

  test('never uses the stream of a single-lot run with the same seed', () => {
    for (const seed of [0, 1, 42, 2_147_483_647]) {
      const platform = platformRng(seed, 0);
      const first = [platform.nextU32(), platform.nextU32()];
      for (let block = 0; block < 100; block++) {
        const rng = Rng.forBlock(seed, block);
        expect([rng.nextU32(), rng.nextU32()]).not.toEqual(first);
      }
    }
    expect(platformRng(1, 0).nextU32()).not.toBe(platformRng(1, 1).nextU32());
  });
});

describe('runPlatformChunk', () => {
  test('holds the running platform money and the portfolio returns of each month', () => {
    const p = { ...plan, roeShare: 0.4 };
    const s: Record<'meat' | 'roe', Scenario> = {
      meat: { ...meat, platformCostPerBatch: 50_000 },
      roe: { ...roe, platformCostPerBatch: 90_000 },
    };
    const chunk = runPlatformChunk(s.meat, s.roe, p, 6, 2, 3);
    expect(chunk.futures).toBe(3);
    expect(chunk.feeByMonth).toHaveLength(3 * 12 * 101);

    const rng = platformRng(6, 2);
    const samplers = { meat: makeSampler(s.meat), roe: makeSampler(s.roe) };
    for (let month = 0; month < 36; month++) {
      let money = 0;
      let returns = 0;
      const at = month * 101;
      expect(chunk.feeByMonth[at]).toBe(0);
      drawMonth(rng, p, (batch, isRoe, z) => {
        const product = isRoe ? 'roe' : 'meat';
        const x = modeInputs(s[product]);
        samplers[product](z, x);
        const o = evaluate(s[product], x);
        money += o.platform;
        returns += o.investor / o.capital;
        expect(chunk.feeByMonth[at + batch + 1]).toBe(money);
        const k = batch + 1;
        if ((PORTFOLIO_SIZES as readonly number[]).includes(k)) expect(chunk.portfolio[k][month]).toBe(returns / k);
      });
    }
    for (const k of PORTFOLIO_SIZES) expect(chunk.portfolio[k]).toHaveLength(36);
  });

  test('repeats exactly, and other chunks and seeds differ', () => {
    const a = runPlatformChunk(meat, roe, plan, 1, 0, 2);
    expect(runPlatformChunk(meat, roe, plan, 1, 0, 2)).toEqual(a);
    expect(runPlatformChunk(meat, roe, plan, 1, 1, 2).feeByMonth).not.toEqual(a.feeByMonth);
    expect(runPlatformChunk(meat, roe, plan, 2, 0, 2).feeByMonth).not.toEqual(a.feeByMonth);
  });
});

// Futures in which every batch of a future brings the same amount.
const steady = (...perBatch: number[]): PlatformChunk => ({
  futures: perBatch.length,
  feeByMonth: Float64Array.from(perBatch.flatMap((x) => Array.from({ length: 12 * 101 }, (_, i) => x * (i % 101)))),
  portfolio: Object.fromEntries(PORTFOLIO_SIZES.map((k) => [k, new Float64Array(12 * perBatch.length).fill(-0.01 * k)])),
});

describe('assemblePlatform', () => {
  const shared = chunks(plan, 4, 50);

  test('any chunk order gives the same result', () => {
    const r = assemblePlatform(plan, shared);
    expect(r.futures).toBe(200);
    expect(assemblePlatform(plan, [2, 0, 3, 1].map((i) => shared[i]))).toEqual(r);
    expect(assemblePlatform(plan, chunks(plan, 4, 50))).toEqual(r);
  });

  test('a fee arrives the month after its batch opens', () => {
    const p = { ...plan, batchesPerMonth: 10, fixedCostPerMonth: 700 };
    const { fan } = assemblePlatform(p, [steady(100)]);
    expect(fan.map((f) => f.month)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    for (const { month, p5, p50, p95 } of fan) {
      const balance = 1000 * (month - 1) - 700 * month;
      expect([p5, p50, p95]).toEqual([balance, balance, balance]);
    }
    const first = assemblePlatform(plan, shared).fan[0];
    expect(first).toEqual({ month: 1, p5: -1_000_000, p25: -1_000_000, p50: -1_000_000, p75: -1_000_000, p95: -1_000_000 });
  });

  test('the fan is the quantiles of the balances', () => {
    const { fan } = assemblePlatform({ ...plan, batchesPerMonth: 1, fixedCostPerMonth: 0 }, [steady(0, 100, 200, 300, 400)]);
    expect(fan[11]).toEqual({ month: 12, p5: 220, p25: 1100, p50: 2200, p75: 3300, p95: 4180 });
  });

  test('needed batches: enough after 12 months in 90 of 100 futures, by hand', () => {
    // 11 months of X batches at 120 đ against 12 × 1,100 = 13,200 → X = 10 exactly.
    const need = (fixedCostPerMonth: number, ...perBatch: number[]) =>
      assemblePlatform({ ...plan, fixedCostPerMonth }, [steady(...perBatch)]).neededBatches;
    expect(need(1100, 120)).toBe(10);
    expect(need(1101, 120)).toBe(11);
    // One future in ten may fail, two may not.
    expect(need(1100, 1, ...Array(9).fill(120))).toBe(10);
    expect(need(1100, 1, 60, ...Array(8).fill(120))).toBe(20);
    expect(need(11_000, 120)).toBe(100);
    expect(need(11_001, 120)).toBeNull();
  });

  test('needed batches rise with the fixed cost, from 1 to more than 100', () => {
    const need = (fixedCostPerMonth: number) => assemblePlatform({ ...plan, fixedCostPerMonth }, shared).neededBatches;
    const costs = [0, 200_000, 1_000_000, 3_000_000, 10_000_000];
    const needed = costs.map((c) => need(c) ?? 101);
    for (let i = 1; i < needed.length; i++) expect(needed[i]).toBeGreaterThan(needed[i - 1]);
    expect(need(0)).toBe(1);
    expect(need(1e9)).toBeNull();
  });

  test('the planned number is enough exactly when it reaches the needed number', () => {
    const needed = assemblePlatform(plan, shared).neededBatches!;
    const reach = (batchesPerMonth: number) => assemblePlatform({ ...plan, batchesPerMonth }, shared).endsPositive;
    expect(needed).toBeGreaterThan(1);
    expect(reach(needed)).toBeGreaterThanOrEqual(0.9);
    expect(reach(needed - 1)).toBeLessThan(0.9);
    expect(reach(100)).toBe(1);
  });

  test('mean platform money per batch', () => {
    expect(assemblePlatform(plan, [steady(10, 20), steady(90)]).meanPerBatch).toBe(40);
    const r = assemblePlatform({ ...plan, roeShare: 1 }, chunks({ ...plan, roeShare: 1 }, 1, 20));
    // 2% of the revenue of a typical roe batch.
    const typical = evaluate(roe, modeInputs(roe)).fee;
    expect(Math.abs(r.meanPerBatch / typical - 1)).toBeLessThan(0.15);
  });

  test('spreading money over 50 roe batches lowers the chance of a loss', () => {
    const p = { ...plan, roeShare: 1 };
    const { portfolio } = assemblePlatform(p, chunks(p, 2, 100));
    expect(portfolio.map((x) => x.batches)).toEqual([1, 2, 3, 5, 10, 20, 50]);
    expect(portfolio[6].loss).toBeLessThan(portfolio[0].loss);
    expect(portfolio[6].p5).toBeGreaterThan(portfolio[0].p5);
    expect(Math.abs(portfolio[0].loss - check.scenarios['roe-default'].investor.loss)).toBeLessThan(0.04);
    for (const { loss, p5, p50 } of portfolio) {
      expect(loss).toBeGreaterThanOrEqual(0);
      expect(p5).toBeGreaterThanOrEqual(-1);
      expect(p50).toBeGreaterThan(p5);
    }
  });

  test('portfolio figures come from its own size', () => {
    const { portfolio } = assemblePlatform(plan, [steady(1, 2)]);
    expect(portfolio[3]).toEqual({ batches: 5, loss: 1, p5: -0.05, p50: -0.05 });
  });
});

test('a plan outside its limits is refused with a message for its field', () => {
  const bad: [Partial<PlatformPlan>, string][] = [
    [{ batchesPerMonth: 101 }, 'plan.batchesPerMonth'],
    [{ batchesPerMonth: 20.5 }, 'plan.batchesPerMonth'],
    [{ batchesPerMonth: 0 }, 'plan.batchesPerMonth'],
    [{ fixedCostPerMonth: Number.NaN }, 'plan.fixedCostPerMonth'],
    [{ roeShare: 1.2 }, 'plan.roeShare'],
    [{ diseaseShare: -0.1 }, 'plan.diseaseShare'],
  ];
  expect(validatePlan(plan)).toEqual([]);
  for (const [edit, path] of bad) {
    const wrong = { ...plan, ...edit };
    expect(validatePlan(wrong).map((issue) => issue.path)).toEqual([path]);
    expect(() => assemblePlatform(wrong, [])).toThrow(RangeError);
  }
});
