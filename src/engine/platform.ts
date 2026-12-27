// CrabShare over twelve months, and one investor's money spread over several batches (spec 5.3).
import { emptyOutcome, makeEvaluator } from './batch';
import { DRAW, drawBatch, makeSampler, modeInputs } from './draws';
import { Rng } from './rng';
import { quantile, shareBelow } from './stats';
import type { Scenario } from './types';
import type { Issue } from './validate';

// A chunk's random numbers depend on its size, so every caller must cut the futures the same way.
export const FUTURES_PER_CHUNK = 100;

export interface PlatformPlan {
  batchesPerMonth: number; // 1 to 100
  roeShare: number; // this and the two below run from 0 to 1
  fixedCostPerMonth: number;
  marketShare: number; // part of the variance of z for the sale price that a month's batches share
  diseaseShare: number; // the same for mass death
}

// Paths such as 'plan.batchesPerMonth'; each message says how to fix the number.
export function validatePlan(plan: PlatformPlan): Issue[] {
  const issues: Issue[] = [];
  const check = (key: keyof PlatformPlan, ok: boolean, message: string) => {
    if (!ok) issues.push({ path: `plan.${key}`, message });
  };
  const { batchesPerMonth: batches, fixedCostPerMonth: cost } = plan;
  check('batchesPerMonth', Number.isInteger(batches) && batches >= 1 && batches <= MAX_BATCHES, 'Nhập số nguyên từ 1 đến 100.');
  check('fixedCostPerMonth', cost >= 0 && cost <= 1e10, 'Nhập từ 0 đến 10.000.000.000 đồng.');
  for (const key of ['roeShare', 'marketShare', 'diseaseShare'] as const) {
    check(key, plan[key] >= 0 && plan[key] <= 1, 'Nhập từ 0 đến 100%.');
  }
  return issues;
}

const requireValid = (plan: PlatformPlan) => {
  const [issue] = validatePlan(plan);
  if (issue) throw new RangeError(`${issue.path}: ${issue.message}`);
};

export interface PlatformChunk {
  futures: number;
  // [future][opening month][k]: platform money of the first k batches of that month, k from 0 to 100.
  feeByMonth: Float64Array;
  portfolio: Record<number, Float64Array>; // by number of batches: one return per đồng for every month
}

export interface PlatformResult {
  futures: number;
  neededBatches: number | null; // null = more than 100, or never when meanPerBatch is not above 0
  fan: { month: number; p5: number; p25: number; p50: number; p75: number; p95: number }[];
  endsPositive: number; // share of futures whose balance after 12 months is not below 0
  portfolio: { batches: number; loss: number; p5: number; p50: number }[];
  meanPerBatch: number; // the mean, not the median: it decides where the balance goes as batches add up
}

export const PORTFOLIO_SIZES = [1, 2, 3, 5, 10, 20, 50] as const;

const MONTHS = 12;
const MAX_BATCHES = 100;
const SUMS = MAX_BATCHES + 1;
export const ENOUGH = 0.9; // of all futures

// Seeds from 0 to 2^31 − 1 become negative here, so no single-lot run has the same stream.
const SEED_OFFSET = 0x80000000;

export const platformRng = (seed: number, chunk: number): Rng => Rng.forBlock(seed + SEED_OFFSET, chunk);

// Draws the batches that open in one month: two shared normals, then for each batch one uniform for
// its product and its 15 slots. Always 100 batches, so the plan's numbers do not change the draws.
// z = √share · shared + √(1 − share) · own is again standard normal, so a batch on its own is
// distributed as in a single-lot run.
export function drawMonth(
  rng: Rng,
  plan: Pick<PlatformPlan, 'roeShare' | 'marketShare' | 'diseaseShare'>,
  each: (batch: number, isRoe: boolean, z: Float64Array) => void,
): void {
  const market = Math.sqrt(plan.marketShare) * rng.normal();
  const disease = Math.sqrt(plan.diseaseShare) * rng.normal();
  const ownMarket = Math.sqrt(1 - plan.marketShare);
  const ownDisease = Math.sqrt(1 - plan.diseaseShare);
  const z = new Float64Array(DRAW.COUNT);
  for (let batch = 0; batch < MAX_BATCHES; batch++) {
    const isRoe = rng.uniform() < plan.roeShare;
    drawBatch(rng, z);
    z[DRAW.SELL] = market + ownMarket * z[DRAW.SELL];
    z[DRAW.MASS_DEATH] = disease + ownDisease * z[DRAW.MASS_DEATH];
    each(batch, isRoe, z);
  }
}

export function runPlatformChunk(
  meat: Scenario,
  roe: Scenario,
  plan: PlatformPlan,
  seed: number,
  chunk: number,
  futures: number,
): PlatformChunk {
  requireValid(plan);
  const rng = platformRng(seed, chunk);
  const model = (s: Scenario) => ({ sample: makeSampler(s), evaluate: makeEvaluator(s), inputs: modeInputs(s) });
  const meatModel = model(meat);
  const roeModel = model(roe);
  const outcome = emptyOutcome();

  const months = futures * MONTHS;
  const feeByMonth = new Float64Array(months * SUMS);
  const portfolio: PlatformChunk['portfolio'] = {};
  for (const size of PORTFOLIO_SIZES) portfolio[size] = new Float64Array(months);

  for (let month = 0; month < months; month++) {
    let money = 0;
    let returns = 0;
    drawMonth(rng, plan, (batch, isRoe, z) => {
      const { sample, evaluate, inputs } = isRoe ? roeModel : meatModel;
      sample(z, inputs);
      evaluate(inputs, outcome);
      const opened = batch + 1;
      money += outcome.platform;
      feeByMonth[month * SUMS + opened] = money;
      // Equal money in each batch, so the return is the plain mean of the batches' returns.
      returns += outcome.investor / outcome.capital;
      if (opened in portfolio) portfolio[opened][month] = returns / opened;
    });
  }
  return { futures, feeByMonth, portfolio };
}

export function assemblePlatform(plan: PlatformPlan, chunks: PlatformChunk[]): PlatformResult {
  requireValid(plan);
  const futures = chunks.reduce((n, c) => n + c.futures, 0);

  // Each future's balance after `month` months with `batches` batches opened every month. A batch is
  // raised, sold and settled in over a month, so its fee arrives in the month after it opens.
  const balances = (batches: number, month: number): Float64Array => {
    const out = new Float64Array(futures);
    let at = 0;
    for (const { futures: count, feeByMonth } of chunks) {
      for (let future = 0; future < count; future++) {
        let balance = -month * plan.fixedCostPerMonth;
        for (let opened = 0; opened < month - 1; opened++) {
          balance += feeByMonth[(future * MONTHS + opened) * SUMS + batches];
        }
        out[at++] = balance;
      }
    }
    return out.sort();
  };
  const reach = (batches: number) => 1 - shareBelow(balances(batches, MONTHS), 0);

  let neededBatches: number | null = null;
  for (let batches = 1; batches <= MAX_BATCHES && neededBatches === null; batches++) {
    if (reach(batches) >= ENOUGH) neededBatches = batches;
  }

  const fan = Array.from({ length: MONTHS }, (_, i) => {
    const sorted = balances(plan.batchesPerMonth, i + 1);
    const [p5, p25, p50, p75, p95] = [0.05, 0.25, 0.5, 0.75, 0.95].map((p) => quantile(sorted, p));
    return { month: i + 1, p5, p25, p50, p75, p95 };
  });

  const portfolio = PORTFOLIO_SIZES.map((batches) => {
    const sorted = join(chunks.map((c) => c.portfolio[batches])).sort();
    return { batches, loss: shareBelow(sorted, 0), p5: quantile(sorted, 0.05), p50: quantile(sorted, 0.5) };
  });

  let money = 0; // of every batch drawn; the last sum of a month holds all its batches
  for (const { feeByMonth } of chunks) {
    for (let all = MAX_BATCHES; all < feeByMonth.length; all += SUMS) money += feeByMonth[all];
  }
  return {
    futures,
    neededBatches,
    fan,
    endsPositive: reach(plan.batchesPerMonth),
    portfolio,
    meanPerBatch: money / (futures * MONTHS * MAX_BATCHES),
  };
}

function join(arrays: Float64Array[]): Float64Array {
  const out = new Float64Array(arrays.reduce((n, a) => n + a.length, 0));
  let at = 0;
  for (const a of arrays) {
    out.set(a, at);
    at += a.length;
  }
  return out;
}
