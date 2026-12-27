// What the pages show about one kind of batch: results per party, drivers, break-even, two sets of
// rules side by side and one number swept over its range (spec sections 4, 5.1 and 5.2).
// Shares run from 0 to 1; only fields named per100 count per 100 batches.
import { emptyOutcome, makeEvaluator } from './batch';
import { INPUT_META } from './defaults';
import { DRAW, modeInputs } from './draws';
import { BLOCK, FLAG, PARTIES, runBlock, type BlockResult, type Party } from './simulate';
import {
  quantile,
  rankCorrelation,
  ranks,
  shareError,
  summarize,
  type ConvergencePoint,
  type PartySummary,
} from './stats';
import { UNCERTAIN_KEYS, type BatchInputs, type Scenario, type UncertainKey } from './types';

export type { ConvergencePoint } from './stats';

export const DRIVER_RUNS = 20_000;

export interface Driver {
  key: UncertainKey | 'massDeath' | 'buyerDefault';
  rho: number; // Spearman, with the party's result
  // Loss share in the 10% of batches with the lowest and the highest values. For the two events:
  // without and with the event.
  lossLow: number;
  lossHigh: number;
  constant: boolean; // nothing to compare: rho is 0 and both losses are the overall one
}

export interface BreakEven {
  sellPrice: number | null; // đ/kg
  survivalPct: number | null;
}

export interface LotResult {
  runs: number;
  seed: number;
  parties: Record<Party, PartySummary>;
  sorted: Record<Party, Float64Array>;
  total: PartySummary; // investor + farmer + platform of each batch (spec 10.2)
  totalSorted: Float64Array;
  beforeExtra: { farmer: PartySummary; total: PartySummary }; // labour and equipment added back
  medianCapital: number;
  per100: { massDeath: number; liquidated: number; depleted: number; shortage: number };
  meanShortageWhenShort: number; // crabs; 0 when no batch is short
  tiers: { none: number; half: number; full: number }; // share of batches in each survival tier
  drivers: Record<Party, Driver[]>; // strongest first
  driverLoss: Record<Party, number>; // loss share of the batches the drivers come from, which differ from those above
  convergence: ConvergencePoint[]; // the investor's loss share as batches are added
  breakEven: BreakEven;
}

export const perParty = <T>(f: (party: Party) => T): Record<Party, T> => ({
  investor: f('investor'),
  farmer: f('farmer'),
  platform: f('platform'),
});

// Workers finish in any order; everything below reads batches in the order they were drawn.
const inOrder = (blocks: BlockResult[]) => [...blocks].sort((a, b) => a.block - b.block);

const countRuns = (blocks: BlockResult[]) => blocks.reduce((n, b) => n + b.n, 0);

// One value per batch, from all blocks in turn.
function collect(blocks: BlockResult[], value: (b: BlockResult, i: number) => number): Float64Array {
  const out = new Float64Array(countRuns(blocks));
  let at = 0;
  for (const b of blocks) for (let i = 0; i < b.n; i++) out[at++] = value(b, i);
  return out;
}

// Each party's results in the first n batches of a seed: block 0, then 1, and so on.
export function runParties(s: Scenario, seed: number, n: number): Record<Party, Float64Array> {
  const blocks: BlockResult[] = [];
  for (let done = 0; done < n; done += BLOCK) {
    blocks.push(runBlock(s, seed, blocks.length, Math.min(BLOCK, n - done), false));
  }
  return perParty((party) => collect(blocks, (b, i) => b[party][i]));
}

export function assembleLot(s: Scenario, seed: number, blocks: BlockResult[], driverBlocks: BlockResult[]): LotResult {
  const ordered = inOrder(blocks);
  const runs = countRuns(ordered);
  const results = perParty((party) => collect(ordered, (b, i) => b[party][i]));
  const totalSorted = collect(ordered, (b, i) => b.investor[i] + b.farmer[i] + b.platform[i]).sort();
  const farmerBefore = collect(ordered, (b, i) => b.farmer[i] + b.extra[i]).sort();
  const totalBefore = collect(ordered, (b, i) => b.investor[i] + b.farmer[i] + b.platform[i] + b.extra[i]).sort();

  let missing = 0;
  const tiers = { none: 0, half: 0, full: 0 };
  for (const b of ordered) {
    for (let i = 0; i < b.n; i++) {
      missing += b.shortage[i];
      if (b.survivalPct[i] < s.rules.lowTierPct) tiers.none++;
      else if (b.survivalPct[i] < s.rules.survivalThresholdPct) tiers.half++;
      else tiers.full++;
    }
  }
  const short = countFlag(ordered, FLAG.SHORTAGE);
  const convergence = converge(results.investor);

  const sorted = perParty((party) => results[party].sort());
  return {
    runs,
    seed,
    parties: perParty((party) => summarize(sorted[party])),
    sorted,
    total: summarize(totalSorted),
    totalSorted,
    beforeExtra: { farmer: summarize(farmerBefore), total: summarize(totalBefore) },
    medianCapital: quantile(collect(ordered, (b, i) => b.capital[i]).sort(), 0.5),
    per100: {
      massDeath: (100 * countFlag(ordered, FLAG.MASS_DEATH)) / runs,
      liquidated: (100 * countFlag(ordered, FLAG.LIQUIDATED)) / runs,
      depleted: (100 * countFlag(ordered, FLAG.DEPLETED)) / runs,
      shortage: (100 * short) / runs,
    },
    meanShortageWhenShort: short === 0 ? 0 : missing / short,
    tiers: { none: tiers.none / runs, half: tiers.half / runs, full: tiers.full / runs },
    drivers: computeDrivers(driverScenario(s), driverBlocks),
    driverLoss: perParty((party) => collect(driverBlocks, (b, i) => (b[party][i] < 0 ? 1 : 0)).reduce((a, b) => a + b, 0) / countRuns(driverBlocks)),
    convergence,
    breakEven: breakEven(s),
  };
}

function countFlag(blocks: BlockResult[], flag: number): number {
  let count = 0;
  for (const b of blocks) for (let i = 0; i < b.n; i++) if (b.flags[i] & flag) count++;
  return count;
}

const FIRST_POINT = 100;
const POINTS = 50;

// The loss share after the first n batches, at numbers n spread evenly on a log scale.
function converge(results: Float64Array): ConvergencePoint[] {
  const runs = results.length;
  const points: ConvergencePoint[] = [];
  let losses = 0;
  let done = 0;
  for (let k = 0; k < POINTS; k++) {
    const n = runs <= FIRST_POINT ? runs : Math.round(FIRST_POINT * (runs / FIRST_POINT) ** (k / (POINTS - 1)));
    if (n === done) continue;
    for (; done < n; done++) if (results[done] < 0) losses++;
    const loss = losses / n;
    points.push({ n, loss, se: shareError(loss, n) });
  }
  return points;
}

// With the correlations left in, a dear purchase would look harmless because it comes with a high
// sale price (spec section 4).
export function driverScenario(s: Scenario): Scenario {
  return { ...s, corrBuySell: 0, corrMarketDiscount: 0 };
}

// Where BlockResult.draws keeps each number; not the order of UNCERTAIN_KEYS.
export const SLOT: Record<UncertainKey, number> = {
  sellPrice: DRAW.SELL,
  buyPrice: DRAW.BUY,
  survivalPct: DRAW.SURVIVAL,
  days: DRAW.DAYS,
  startWeightG: DRAW.START_WEIGHT,
  gainPerDayG: DRAW.GAIN,
  feedActual: DRAW.FEED,
  utilActual: DRAW.UTIL,
  grade2Pct: DRAW.GRADE2,
  sellThroughPct: DRAW.SELL_THROUGH,
  surplusDiscountPct: DRAW.DISCOUNT,
};

// Takes blocks of driverScenario(s) that kept their draws. Without correlations every input rises
// with its own normal draw, so ranks on the draws are ranks on the values before rounding.
export function computeDrivers(s: Scenario, blocks: BlockResult[]): Record<Party, Driver[]> {
  const ordered = inOrder(blocks);
  const runs = countRuns(ordered);
  const tenth = Math.max(1, Math.round(runs / 10));

  const inputs = UNCERTAIN_KEYS.map((key) => {
    const rank = ranks(
      collect(ordered, (b, i) => {
        if (!b.draws) throw new Error('Drivers need blocks that kept their draws.');
        return b.draws[SLOT[key]][i];
      }),
    );
    const constant = s.inputs[key].low === s.inputs[key].high;
    return { key, constant, rank, isLow: (r: number) => r <= tenth, isHigh: (r: number) => r > runs - tenth };
  });
  const events = ([['massDeath', FLAG.MASS_DEATH], ['buyerDefault', FLAG.BUYER_DEFAULT]] as const).map(([key, flag]) => {
    const happened = countFlag(ordered, flag);
    const rank = ranks(collect(ordered, (b, i) => (b.flags[i] & flag ? 1 : 0)));
    // The batches without the event share the lower of two ranks.
    const isHigh = (r: number) => r > runs - happened;
    return { key, constant: happened === 0 || happened === runs, rank, isLow: (r: number) => !isHigh(r), isHigh };
  });

  return perParty((party) => {
    const result = collect(ordered, (b, i) => b[party][i]);
    const resultRank = ranks(result);
    const lossWhere = (rank: Float64Array, chosen: (r: number) => boolean) => {
      let count = 0;
      let losses = 0;
      for (let i = 0; i < runs; i++) {
        if (!chosen(rank[i])) continue;
        count++;
        if (result[i] < 0) losses++;
      }
      return losses / count;
    };
    const overall = lossWhere(resultRank, () => true);
    const drivers = [...inputs, ...events].map(({ key, constant, rank, isLow, isHigh }): Driver =>
      constant
        ? { key, rho: 0, lossLow: overall, lossHigh: overall, constant }
        : { key, rho: rankCorrelation(rank, resultRank), lossLow: lossWhere(rank, isLow), lossHigh: lossWhere(rank, isHigh), constant },
    );
    return drivers.sort((a, b) => Math.abs(b.rho) - Math.abs(a.rho));
  });
}

// The lowest sale price and survival rate from which the investor gets the capital back, with every
// other number at its typical value and no event. Searches the range that the field allows.
export function breakEven(s: Scenario): BreakEven {
  const evaluate = makeEvaluator(s);
  const outcome = emptyOutcome();
  const enough = (change: Partial<BatchInputs>) => {
    evaluate({ ...modeInputs(s), ...change }, outcome);
    return outcome.investor >= 0;
  };
  const { sellPrice: price, survivalPct: survival } = INPUT_META[s.product];

  // The investor's result never falls as the price rises, so bisection finds the first whole đồng.
  let sellPrice: number | null = null;
  if (enough({ sellPrice: price.max })) {
    let low = price.min - 1;
    let high = price.max;
    while (high - low > 1) {
      const middle = Math.floor((low + high) / 2);
      if (enough({ sellPrice: middle })) high = middle;
      else low = middle;
    }
    sellPrice = high;
  }

  // An early sale can pay better than a poor harvest, so walk down from the top in steps of 0.1%
  // and stop at the first rate that is not enough. All rates above the answer are then enough.
  let survivalPct: number | null = null;
  for (let tenths = survival.max * 10; tenths >= survival.min * 10; tenths--) {
    if (!enough({ survivalPct: tenths / 10 })) break;
    survivalPct = tenths / 10;
  }
  return { sellPrice, survivalPct };
}

export interface MeanDiff {
  meanDiff: number; // b − a
  seDiff: number; // standard error of it; far below that of a or b, because the batches are the same
}

export interface PairedParty extends MeanDiff {
  a: PartySummary;
  b: PartySummary;
  better: number; // share of batches in which b gives more than a
  worse: number;
}

export interface CompareResult {
  runs: number;
  parties: Record<Party, PairedParty>;
  total: MeanDiff; // the three parties of each batch added up; 0 when the rules only divide money
  shortageA: number; // share of batches short of pre-ordered crabs
  shortageB: number;
}

// The same random batches under two scenarios.
export function compareBlock(a: Scenario, b: Scenario, seed: number, block: number, n: number): { a: BlockResult; b: BlockResult } {
  return { a: runBlock(a, seed, block, n, false), b: runBlock(b, seed, block, n, false) };
}

function meanDiffOf(diff: Float64Array): MeanDiff {
  const n = diff.length;
  let sum = 0;
  for (const d of diff) sum += d;
  const meanDiff = sum / n;
  let squares = 0;
  for (const d of diff) squares += (d - meanDiff) ** 2;
  return { meanDiff, seDiff: n > 1 ? Math.sqrt(squares / (n - 1) / n) : 0 };
}

export function assembleCompare(pairs: { a: BlockResult; b: BlockResult }[]): CompareResult {
  const allA = inOrder(pairs.map((p) => p.a));
  const allB = inOrder(pairs.map((p) => p.b));
  const runs = countRuns(allA);
  const totalDiff = new Float64Array(runs);
  const parties = perParty((party) => {
    const a = collect(allA, (block, i) => block[party][i]);
    const b = collect(allB, (block, i) => block[party][i]);
    const diff = b.map((x, i) => x - a[i]);
    let better = 0;
    let worse = 0;
    for (let i = 0; i < runs; i++) {
      totalDiff[i] += diff[i];
      if (diff[i] > 0) better++;
      else if (diff[i] < 0) worse++;
    }
    return { a: summarize(a.sort()), b: summarize(b.sort()), ...meanDiffOf(diff), better: better / runs, worse: worse / runs };
  });
  return {
    runs,
    parties,
    total: meanDiffOf(totalDiff),
    shortageA: countFlag(allA, FLAG.SHORTAGE) / runs,
    shortageB: countFlag(allB, FLAG.SHORTAGE) / runs,
  };
}

export type SweepKey =
  | 'sellPrice'
  | 'buyPrice'
  | 'survivalPct'
  | 'preorderPct'
  | 'platformFeePct'
  | 'baseSharePct'
  | 'survivalThresholdPct';

export interface SweepPoint {
  x: number;
  loss: Record<Party, number>;
  median: Record<Party, number>;
  mean: Record<Party, number>;
}

const SWEEP_STEPS = 10;

// What CrabShare allows (spec 5.2). The three inputs run from their low to their high value.
const RULE_RANGE = {
  preorderPct: [0, 50],
  platformFeePct: [0, 10],
  baseSharePct: [10, 30],
  survivalThresholdPct: [75, 95],
} as const;

const isInput = (key: SweepKey): key is 'sellPrice' | 'buyPrice' | 'survivalPct' => !(key in RULE_RANGE);

export function sweepValues(s: Scenario, key: SweepKey): number[] {
  const [low, high] = isInput(key) ? [s.inputs[key].low, s.inputs[key].high] : RULE_RANGE[key];
  return Array.from({ length: SWEEP_STEPS + 1 }, (_, i) => low + ((high - low) * i) / SWEEP_STEPS);
}

function withValue(s: Scenario, key: SweepKey, x: number): Scenario {
  if (isInput(key)) return { ...s, inputs: { ...s.inputs, [key]: { low: x, mode: x, high: x } } };
  if (key === 'preorderPct') return { ...s, preorderPct: x };
  return { ...s, rules: { ...s.rules, [key]: x } };
}

export function sweepPoint(s: Scenario, key: SweepKey, x: number, seed: number, n: number): SweepPoint {
  const results = runParties(withValue(s, key, x), seed, n);
  const summaries = perParty((party) => summarize(results[party].sort()));
  return {
    x,
    loss: perParty((party) => summaries[party].loss),
    median: perParty((party) => summaries[party].p50),
    mean: perParty((party) => summaries[party].mean),
  };
}
