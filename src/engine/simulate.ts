// Runs batches in blocks. A block depends only on the scenario, the seed and its own number, so any
// worker can run any block.
import { emptyOutcome, makeEvaluator } from './batch';
import { DRAW, drawBatch, makeSampler, modeInputs } from './draws';
import { Rng } from './rng';
import { UNCERTAIN_KEYS, type Scenario } from './types';

export const BLOCK = 10_000;
export const MAX_SEED = 2 ** 31 - 1; // from 0; platform streams start above it
export const PARTIES = ['investor', 'farmer', 'platform'] as const;
export type Party = (typeof PARTIES)[number];

// Results of n batches, one place per batch in the order they were drawn.
export interface BlockResult {
  block: number;
  n: number;
  investor: Float64Array;
  farmer: Float64Array;
  platform: Float64Array;
  capital: Float64Array;
  survivalPct: Float64Array;
  shortage: Float64Array; // pre-ordered crabs not delivered
  extra: Float64Array; // labour and equipment
  flags: Uint8Array; // sum of FLAG values
  draws?: Float64Array[]; // the standard normals of slots 0–10, indexed by DRAW slot
}

export const FLAG = { MASS_DEATH: 1, LIQUIDATED: 2, DEPLETED: 4, SHORTAGE: 8, BUYER_DEFAULT: 16 };

export function runBlock(s: Scenario, seed: number, block: number, n: number, keepDraws: boolean): BlockResult {
  const rng = Rng.forBlock(seed, block);
  const sample = makeSampler(s);
  const evaluate = makeEvaluator(s);
  const z = new Float64Array(DRAW.COUNT);
  const inputs = modeInputs(s);
  const outcome = emptyOutcome();

  const column = () => new Float64Array(n);
  const investor = column();
  const farmer = column();
  const platform = column();
  const capital = column();
  const survivalPct = column();
  const shortage = column();
  const extra = column();
  const flags = new Uint8Array(n);
  const draws = keepDraws ? UNCERTAIN_KEYS.map(column) : undefined;

  for (let i = 0; i < n; i++) {
    drawBatch(rng, z);
    sample(z, inputs);
    evaluate(inputs, outcome);
    investor[i] = outcome.investor;
    farmer[i] = outcome.farmer;
    platform[i] = outcome.platform;
    capital[i] = outcome.capital;
    survivalPct[i] = outcome.survivalPct;
    shortage[i] = outcome.shortageCrabs;
    extra[i] = outcome.extraCost;
    flags[i] =
      (inputs.massDeath ? FLAG.MASS_DEATH : 0) |
      (outcome.liquidated ? FLAG.LIQUIDATED : 0) |
      (outcome.depleted ? FLAG.DEPLETED : 0) |
      (outcome.shortageCrabs > 0 ? FLAG.SHORTAGE : 0) |
      (inputs.buyerDefaults ? FLAG.BUYER_DEFAULT : 0);
    if (draws) for (let slot = 0; slot < draws.length; slot++) draws[slot][i] = z[slot];
  }

  const result: BlockResult = { block, n, investor, farmer, platform, capital, survivalPct, shortage, extra, flags };
  if (draws) result.draws = draws;
  return result;
}
