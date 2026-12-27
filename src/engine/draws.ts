import { makeQuantile, normalQuantile } from './dist';
import type { Rng } from './rng';
import { roundHalfAway } from './settlement';
import type { BatchInputs, Scenario, UncertainKey } from './types';

// The fixed order in which a batch draws its random numbers (spec section 4). Every slot is drawn
// whether or not it is used, so two sets of rules meet the same batches. Slots 0–11 hold standard
// normals, 12–14 uniforms.
export const DRAW = {
  SELL: 0,
  BUY: 1,
  SURVIVAL: 2,
  DAYS: 3,
  START_WEIGHT: 4,
  GAIN: 5,
  FEED: 6,
  UTIL: 7,
  GRADE2: 8,
  SELL_THROUGH: 9,
  DISCOUNT: 10,
  MASS_DEATH: 11,
  MASS_DEATH_AT: 12,
  MASS_DEATH_SURVIVAL: 13,
  BUYER_DEFAULT: 14,
  COUNT: 15,
} as const;

export function drawBatch(rng: Rng, out: Float64Array): void {
  for (let i = 0; i < DRAW.MASS_DEATH_AT; i++) out[i] = rng.normal();
  for (let i = DRAW.MASS_DEATH_AT; i < DRAW.COUNT; i++) out[i] = rng.uniform();
}

// Turns the draws of one batch into its inputs (spec 3.1). Nothing here depends on the rules.
export function makeSampler(s: Scenario): (draws: Float64Array, out: BatchInputs) => void {
  const quantile = (key: UncertainKey) => {
    const { low, mode, high } = s.inputs[key];
    return makeQuantile(low, mode, high, s.shape);
  };
  const survivalPct = quantile('survivalPct');
  const buyPrice = quantile('buyPrice');
  const sellPrice = quantile('sellPrice');
  const days = quantile('days');
  const startWeightG = quantile('startWeightG');
  const gainPerDayG = quantile('gainPerDayG');
  const feedActual = quantile('feedActual');
  const utilActual = quantile('utilActual');
  const grade2Pct = quantile('grade2Pct');
  const sellThroughPct = quantile('sellThroughPct');
  const surplusDiscountPct = quantile('surplusDiscountPct');

  // Gaussian copula: z2 = ρ·z1 + √(1 − ρ²)·e.
  const buyOnSell = s.corrBuySell;
  const buyOwn = Math.sqrt(1 - buyOnSell * buyOnSell);
  const discountOnMarket = s.corrMarketDiscount;
  const discountOwn = Math.sqrt(1 - discountOnMarket * discountOnMarket);

  // −∞ for a chance of 0 and +∞ for 100, so the event then never or always happens.
  const massDeathBelow = normalQuantile(s.massDeathPct / 100);
  const massDeathMaxSurvival = s.massDeathMaxSurvivalPct / 100;
  const buyerDefaultBelow = s.buyerDefaultPct / 100;

  return (z, out) => {
    out.sellPrice = roundHalfAway(sellPrice(z[DRAW.SELL]));
    out.buyPrice = roundHalfAway(buyPrice(buyOnSell * z[DRAW.SELL] + buyOwn * z[DRAW.BUY]));
    out.survivalPct = survivalPct(z[DRAW.SURVIVAL]);
    out.days = roundHalfAway(days(z[DRAW.DAYS]));
    out.startWeightG = startWeightG(z[DRAW.START_WEIGHT]);
    out.gainPerDayG = gainPerDayG(z[DRAW.GAIN]);
    out.feedActual = feedActual(z[DRAW.FEED]);
    out.utilActual = utilActual(z[DRAW.UTIL]);
    out.grade2Pct = grade2Pct(z[DRAW.GRADE2]);
    out.sellThroughPct = sellThroughPct(z[DRAW.SELL_THROUGH]);
    out.surplusDiscountPct = surplusDiscountPct(discountOnMarket * z[DRAW.SELL_THROUGH] + discountOwn * z[DRAW.DISCOUNT]);
    out.massDeath = z[DRAW.MASS_DEATH] < massDeathBelow;
    out.massDeathAt = z[DRAW.MASS_DEATH_AT];
    out.massDeathSurvival = z[DRAW.MASS_DEATH_SURVIVAL] * massDeathMaxSurvival;
    out.buyerDefaults = z[DRAW.BUYER_DEFAULT] < buyerDefaultBelow;
  };
}

export function modeInputs(s: Scenario): BatchInputs {
  const { inputs } = s;
  return {
    survivalPct: inputs.survivalPct.mode,
    buyPrice: roundHalfAway(inputs.buyPrice.mode),
    sellPrice: roundHalfAway(inputs.sellPrice.mode),
    days: roundHalfAway(inputs.days.mode),
    startWeightG: inputs.startWeightG.mode,
    gainPerDayG: inputs.gainPerDayG.mode,
    feedActual: inputs.feedActual.mode,
    utilActual: inputs.utilActual.mode,
    grade2Pct: inputs.grade2Pct.mode,
    sellThroughPct: inputs.sellThroughPct.mode,
    surplusDiscountPct: inputs.surplusDiscountPct.mode,
    massDeath: false,
    massDeathAt: 0,
    massDeathSurvival: 0,
    buyerDefaults: false,
  };
}
