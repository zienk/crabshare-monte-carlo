// Does the model hold up, why, and what would help (spec section 10). The yardsticks here are fixed by
// the spec and never adjusted to a result. Every variant of a scenario is run on the same batches, so a
// difference between two of them comes from the change and not from chance.
import { perParty, runParties, sweepPoint } from './analysis';
import { budgetWeightG } from './batch';
import { INPUT_META, PARAM_META, type FieldMeta, type Provenance } from './defaults';
import type { Shape } from './dist';
import { PARTIES, type Party } from './simulate';
import { summarize, type PartySummary } from './stats';
import type { Range3, Scenario, UncertainKey } from './types';

export type Verdict = 'ok' | 'shaky' | 'bad' | 'unclear' | 'missing';

// Money is whole đồng, so the sum is exact and adding batch by batch or party by party is the same.
function meanOf(r: Record<Party, Float64Array>, parties: readonly Party[]): number {
  let sum = 0;
  for (const party of parties) for (const x of r[party]) sum += x;
  return sum / r.investor.length;
}

const summaries = (r: Record<Party, Float64Array>) => perParty((party) => summarize(r[party].toSorted()));

const withInputs = (s: Scenario, inputs: Partial<Scenario['inputs']>): Scenario => ({ ...s, inputs: { ...s.inputs, ...inputs } });

const fixed = (value: number): Range3 => ({ low: value, mode: value, high: value });

const clamp = (value: number, { min, max }: FieldMeta) => Math.min(max, Math.max(min, value));

// Spec 10.1. A mean within two standard errors of 0 says nothing yet, whatever the loss share.
export function verdictOf({ mean, seMean, loss }: PartySummary): Verdict {
  if (Math.abs(mean) <= 2 * seMean) return 'unclear';
  const mostGain = loss < 0.5;
  if (mean > 0) return mostGain ? 'ok' : 'shaky';
  return mostGain ? 'shaky' : 'bad';
}

// The fee is never negative, so without its running cost CrabShare would always look fine.
export function verdicts(s: Scenario, r: { parties: Record<Party, PartySummary> }): Record<Party, Verdict> {
  return perParty((party) =>
    party === 'platform' && s.platformCostPerBatch === null ? 'missing' : verdictOf(r.parties[party]),
  );
}

// The feed percent has four decimals, as in batch.ts. One division at the end keeps round amounts such
// as 900 đ exact.
function feedAllowance(s: Scenario): number {
  const budgetG = budgetWeightG(s.inputs.startWeightG.mode);
  return (budgetG * Math.round(s.rules.feedPctPerDay * 10_000) * s.rules.feedPricePerKg) / 1e9;
}

// What the rules pay the farmer per crab and day for feed, power and water (spec 10.3).
export function allowancePerCrabDay(s: Scenario): number {
  return feedAllowance(s) + s.rules.utilPerCrabDay;
}

// The same scenario with another allowance and farmer's share, or null when the feed norm alone is
// already more than the allowance.
export function withRules(s: Scenario, allowance: number, sharePct: number): Scenario | null {
  // Subtracting could leave the current norm a hair off, so it is kept as it is.
  const utilPerCrabDay = allowance === allowancePerCrabDay(s) ? s.rules.utilPerCrabDay : allowance - feedAllowance(s);
  return utilPerCrabDay < 0 ? null : { ...s, rules: { ...s.rules, utilPerCrabDay, baseSharePct: sharePct } };
}

export const GRID_ALLOWANCES: number[] = Array.from({ length: 13 }, (_, i) => 500 + 100 * i);
export const GRID_SHARES: number[] = [10, 15, 20, 25, 30];

export interface GridRules {
  allowance: number;
  sharePct: number;
}

// Every set of rules to try. The ones in force come first: they are usually not on the grid, and
// without them the fairest cell could be a step backwards.
export function gridRules(s: Scenario): GridRules[] {
  return [
    { allowance: allowancePerCrabDay(s), sharePct: s.rules.baseSharePct },
    ...GRID_ALLOWANCES.flatMap((allowance) => GRID_SHARES.map((sharePct) => ({ allowance, sharePct }))),
  ];
}

export interface GridCell extends GridRules {
  loss: Record<Party, number>;
  median: Record<Party, number>;
  mean: Record<Party, number>;
  worst: number; // the larger loss share of investor and farmer
  verdict: Record<Party, Verdict>;
}

export function gridCell(s: Scenario, allowance: number, sharePct: number, seed: number, n: number): GridCell | null {
  const changed = withRules(s, allowance, sharePct);
  if (!changed) return null;
  const parties = summaries(runParties(changed, seed, n));
  return {
    allowance,
    sharePct,
    loss: perParty((party) => parties[party].loss),
    median: perParty((party) => parties[party].p50),
    mean: perParty((party) => parties[party].mean),
    worst: Math.max(parties.investor.loss, parties.farmer.loss),
    verdict: verdicts(changed, { parties }),
  };
}

// The cell whose worse-off party loses least often; ties go to the rules nearest the current ones. The
// last two keys only settle cells that are equally near, so that the order of `cells`, which depends on
// the workers, never matters. Null when no cell exists, which happens when feed alone costs more than
// every allowance tried.
export function fairestCell(s: Scenario, cells: GridCell[]): GridCell | null {
  const current = allowancePerCrabDay(s);
  const allowanceGap = (c: GridCell) => Math.abs(c.allowance - current);
  const shareGap = (c: GridCell) => Math.abs(c.sharePct - s.rules.baseSharePct);
  return cells.toSorted(
    (a, b) =>
      a.worst - b.worst ||
      allowanceGap(a) - allowanceGap(b) ||
      shareGap(a) - shareGap(b) ||
      a.allowance - b.allowance ||
      a.sharePct - b.sharePct,
  )[0] ?? null;
}

export const INCENTIVE_LEVELS: number[] = Array.from({ length: 9 }, (_, i) => 55 + 5 * i);

export interface Incentive {
  points: { survivalPct: number; farmer: number; investor: number }[]; // means
  gap: number; // the farmer's mean at the highest survival minus that at the lowest
}

// Survival is fixed; mass deaths and everything else stay random.
export function incentivePoint(s: Scenario, survivalPct: number, seed: number, n: number): Incentive['points'][number] {
  const { farmer, investor } = sweepPoint(s, 'survivalPct', survivalPct, seed, n).mean;
  return { survivalPct, farmer, investor };
}

export function assembleIncentive(points: Incentive['points']): Incentive {
  const sorted = points.toSorted((a, b) => a.survivalPct - b.survivalPct);
  return { points: sorted, gap: sorted[sorted.length - 1].farmer - sorted[0].farmer };
}

export type IncentiveVerdict = { kind: 'no' | 'yes' } | { kind: 'partly'; fromPct: number };

// Whether the farmer gains from keeping more crabs alive, judged on the whole line (spec 10.2). `fromPct`
// is the lowest level from which the farmer's mean stays above that at the first level.
export function incentiveVerdict(points: Incentive['points']): IncentiveVerdict {
  const [first, ...rest] = points.toSorted((a, b) => a.survivalPct - b.survivalPct);
  const last = rest.at(-1);
  if (!last || last.farmer <= first.farmer) return { kind: 'no' };
  if (rest.every((point) => point.farmer >= first.farmer)) return { kind: 'yes' };
  const lastNotAbove = rest.findLastIndex((point) => point.farmer <= first.farmer);
  return { kind: 'partly', fromPct: rest[lastNotAbove + 1].survivalPct };
}

export type NeedKey = 'sellPrice' | 'buyPrice' | 'survivalPct' | 'runningCost';

export interface Need {
  key: NeedKey;
  current: number; // typical value
  average: number; // mean of the values the batches draw; on a skewed range it is not the typical value
  needed: number | null;
}

// The mean of a PERT or triangular distribution.
export const averageOf = ({ low, mode, high }: Range3, shape: Shape) =>
  shape === 'pert' ? (low + 4 * mode + high) / 6 : (low + mode + high) / 3;

// Bisects whole numbers between `good`, which passes, and `bad`, which does not. Returns a number that
// passes while its neighbour towards `bad` does not.
function lastThatPasses(good: number, bad: number, passes: (k: number) => boolean): number {
  while (Math.abs(good - bad) > 1) {
    const middle = Math.trunc((good + bad) / 2);
    if (passes(middle)) good = middle;
    else bad = middle;
  }
  return good;
}

// The level at which the mean of investor + farmer + platform reaches 0 with every other number as it
// is (spec 10.3), on the side where it is not below 0. Prices are searched in whole đồng, the rest in
// hundredths. Null when even the best level of the field is not enough (or, with absurd inputs, when
// even the worst one is).
//
// The total rises with the sale price and falls with the purchase price and the running cost, so these
// cross 0 once. Survival can cross several times: the number of crabs alive is whole, and between two
// crabs only the feed bill grows; a liquidation mark adds larger jumps. The answer is then the highest
// crossing, above which the total stays at or above 0. It is looked for from the top in whole percents,
// so a dip that fits between two of them can be missed.
export function neededLevel(s: Scenario, key: NeedKey, seed: number, n: number): Need {
  const meta = INPUT_META[s.product];
  const parts = key === 'runningCost' ? [s.inputs.feedActual, s.inputs.utilActual] : [s.inputs[key]];
  const current = parts.reduce((sum, range) => sum + range.mode, 0);
  const average = parts.reduce((sum, range) => sum + averageOf(range, s.shape), 0);
  const feedPart = current > 0 ? s.inputs.feedActual.mode / current : 0.5; // of the running cost

  const min = key === 'runningCost' ? 0 : meta[key].min;
  const max = key === 'runningCost' ? meta.feedActual.max + meta.utilActual.max : meta[key].max;
  const perUnit = key === 'survivalPct' || key === 'runningCost' ? 100 : 1;

  const passes = (k: number) => {
    const level = k / perUnit;
    const inputs =
      key === 'runningCost'
        ? { feedActual: fixed(level * feedPart), utilActual: fixed(level * (1 - feedPart)) }
        : { [key]: fixed(level) };
    return meanOf(runParties(withInputs(s, inputs), seed, n), PARTIES) >= 0;
  };

  const highIsGood = key === 'sellPrice' || key === 'survivalPct';
  let good = (highIsGood ? max : min) * perUnit;
  let bad = (highIsGood ? min : max) * perUnit;
  if (!passes(good) || passes(bad)) return { key, current, average, needed: null };
  if (key === 'survivalPct') {
    while (passes(good - perUnit)) good -= perUnit;
    bad = good - perUnit;
  }
  return { key, current, average, needed: lastThatPasses(good, bad, passes) / perUnit };
}

// By how many percent all three sale prices can fall before the investor's mean reaches 0, to a
// thousandth of a percent; null when the mean is not positive now.
export function investorPriceCushion(s: Scenario, seed: number, n: number): number | null {
  const investorMean = (fallPct: number) => {
    const { low, mode, high } = s.inputs.sellPrice;
    const left = 1 - fallPct / 100;
    return meanOf(runParties(withInputs(s, { sellPrice: { low: low * left, mode: mode * left, high: high * left } }), seed, n), ['investor']);
  };
  if (investorMean(0) <= 0) return null;
  // Crab given away for free always loses the capital, so 100% never passes.
  return lastThatPasses(0, 100_000, (k) => investorMean(k / 1_000) >= 0) / 1_000;
}

export interface FlipRow {
  key: UncertainKey | 'labourPerCrabDay' | 'equipmentPerCrabDay';
  meanLow: number; // means of investor + farmer
  meanBase: number;
  meanHigh: number;
  flips: Party[]; // parties whose verdict changes in either direction
  provenance: Provenance;
}

// The typical value half way to the end `toward`, with both ends kept. Labour and equipment have no
// ends: they are halved or raised by half. A cost that is not entered stays that way.
function shifted(s: Scenario, key: FlipRow['key'], toward: 'low' | 'high'): Scenario {
  if (key === 'labourPerCrabDay' || key === 'equipmentPerCrabDay') {
    const value = s[key];
    return value === null ? s : { ...s, [key]: clamp(value * (toward === 'low' ? 0.5 : 1.5), PARAM_META[key]) };
  }
  const range = s.inputs[key];
  return withInputs(s, { [key]: { ...range, mode: (range.mode + range[toward]) / 2 } });
}

// Spec 10.5. The three runs meet the same batches.
export function flipRow(s: Scenario, key: FlipRow['key'], seed: number, n: number): FlipRow {
  const measure = (variant: Scenario) => {
    const r = runParties(variant, seed, n);
    return { mean: meanOf(r, ['investor', 'farmer']), verdict: verdicts(variant, { parties: summaries(r) }) };
  };
  const base = measure(s);
  const low = measure(shifted(s, key, 'low'));
  const high = measure(shifted(s, key, 'high'));
  const meta = key === 'labourPerCrabDay' || key === 'equipmentPerCrabDay' ? PARAM_META[key] : INPUT_META[s.product][key];
  return {
    key,
    meanLow: low.mean,
    meanBase: base.mean,
    meanHigh: high.mean,
    flips: PARTIES.filter((party) => low.verdict[party] !== base.verdict[party] || high.verdict[party] !== base.verdict[party]),
    provenance: meta.provenance,
  };
}

// The number to ask about first: of those without a full source, the one that moves the result most.
// Null when there is none, or when none of them moves it.
export function measureFirst(rows: FlipRow[]): FlipRow | null {
  let first: FlipRow | null = null;
  let widest = 0;
  for (const row of rows) {
    const width = Math.abs(row.meanHigh - row.meanLow);
    if ((row.provenance === 'assumption' || row.provenance === 'partial') && width > widest) {
      first = row;
      widest = width;
    }
  }
  return first;
}

export type StressId = 'price' | 'disease' | 'cost' | 'all';

// Spec 10.4. Preset examples, not forecasts, and never milder than what the user entered.
export function stressScenario(s: Scenario, id: StressId): Scenario {
  const meta = INPUT_META[s.product];
  const has = (one: StressId) => id === one || id === 'all';
  const scaled = (key: 'sellPrice' | 'feedActual' | 'utilActual', pct: number) => {
    const scale = (x: number) => clamp((x * pct) / 100, meta[key]);
    const { low, mode, high } = s.inputs[key];
    return { [key]: { low: scale(low), mode: scale(mode), high: scale(high) } };
  };
  const stressed = withInputs(s, {
    ...(has('price') && scaled('sellPrice', 80)),
    ...(has('cost') && { ...scaled('feedActual', 130), ...scaled('utilActual', 130) }),
  });
  return has('disease') ? { ...stressed, massDeathPct: Math.max(20, s.massDeathPct) } : stressed;
}

export interface StressCell {
  loss: Record<Party, number>;
  mean: Record<Party, number>;
  verdict: Record<Party, Verdict>;
  totalLoss: number; // share of batches in which the three parties together lose
}

// One scenario under one stress case; 'base' leaves it as entered.
export function stressCell(s: Scenario, id: StressId | 'base', seed: number, n: number): StressCell {
  const stressed = id === 'base' ? s : stressScenario(s, id);
  const r = runParties(stressed, seed, n);
  const parties = summaries(r);
  let totalLosses = 0;
  for (let i = 0; i < n; i++) if (r.investor[i] + r.farmer[i] + r.platform[i] < 0) totalLosses++;
  return {
    loss: perParty((party) => parties[party].loss),
    mean: perParty((party) => parties[party].mean),
    verdict: verdicts(stressed, { parties }),
    totalLoss: totalLosses / n,
  };
}
