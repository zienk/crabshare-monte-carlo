import { expect, test } from 'vitest';
import { defaultScenario } from '../../src/engine/defaults';
import { sampleScenario } from './sample';
import { DRAW, drawBatch, makeSampler, modeInputs } from '../../src/engine/draws';
import { Rng } from '../../src/engine/rng';
import { UNCERTAIN_KEYS, type BatchInputs, type Scenario } from '../../src/engine/types';

const N = 100_000;

const sampleMany = (s: Scenario, n = N, seed = 1): BatchInputs[] => {
  const rng = Rng.forBlock(seed, 0);
  const draws = new Float64Array(DRAW.COUNT);
  const sample = makeSampler(s);
  return Array.from({ length: n }, () => {
    const x = modeInputs(s);
    drawBatch(rng, draws);
    sample(draws, x);
    return x;
  });
};

// Spearman's coefficient; ties get their average rank.
const ranks = (values: number[]) => {
  const order = values.map((_, i) => i).sort((a, b) => values[a] - values[b]);
  const out = new Float64Array(values.length);
  for (let i = 0; i < order.length; ) {
    let j = i;
    while (j < order.length && values[order[j]] === values[order[i]]) j++;
    for (let k = i; k < j; k++) out[order[k]] = (i + j - 1) / 2;
    i = j;
  }
  return out;
};
const spearman = (a: number[], b: number[]) => {
  const ra = ranks(a);
  const rb = ranks(b);
  const mean = (a.length - 1) / 2;
  let ab = 0;
  let aa = 0;
  let bb = 0;
  for (let i = 0; i < a.length; i++) {
    ab += (ra[i] - mean) * (rb[i] - mean);
    aa += (ra[i] - mean) ** 2;
    bb += (rb[i] - mean) ** 2;
  }
  return ab / Math.sqrt(aa * bb);
};

test('a batch always draws 12 normals, then 3 uniforms, in slot order', () => {
  expect(DRAW).toEqual({
    SELL: 0, BUY: 1, SURVIVAL: 2, DAYS: 3, START_WEIGHT: 4, GAIN: 5, FEED: 6, UTIL: 7, GRADE2: 8,
    SELL_THROUGH: 9, DISCOUNT: 10, MASS_DEATH: 11, MASS_DEATH_AT: 12, MASS_DEATH_SURVIVAL: 13, BUYER_DEFAULT: 14, COUNT: 15,
  });
  const a = Rng.forBlock(3, 0);
  const b = Rng.forBlock(3, 0);
  const out = new Float64Array(DRAW.COUNT);
  for (let batch = 0; batch < 3; batch++) {
    drawBatch(a, out);
    expect([...out]).toEqual(Array.from({ length: 15 }, (_, i) => (i < 12 ? b.normal() : b.uniform())));
  }
});

test('each slot moves only its own input', () => {
  const s = { ...defaultScenario('roe'), corrBuySell: 0, corrMarketDiscount: 0 };
  const sample = makeSampler(s);
  const changed = (slot: number, value: number) => {
    const draws = new Float64Array(DRAW.COUNT);
    draws[DRAW.MASS_DEATH_AT] = draws[DRAW.MASS_DEATH_SURVIVAL] = draws[DRAW.BUYER_DEFAULT] = 0.5;
    const before = modeInputs(s);
    const after = modeInputs(s);
    sample(draws, before);
    draws[slot] = value;
    sample(draws, after);
    return Object.keys(before).filter((key) => before[key as keyof BatchInputs] !== after[key as keyof BatchInputs]);
  };
  expect(changed(DRAW.SELL, 1)).toEqual(['sellPrice']);
  expect(changed(DRAW.BUY, 1)).toEqual(['buyPrice']);
  expect(changed(DRAW.SURVIVAL, 1)).toEqual(['survivalPct']);
  expect(changed(DRAW.DAYS, 1)).toEqual(['days']);
  expect(changed(DRAW.START_WEIGHT, 1)).toEqual(['startWeightG']);
  expect(changed(DRAW.GAIN, 1)).toEqual(['gainPerDayG']);
  expect(changed(DRAW.FEED, 1)).toEqual(['feedActual']);
  expect(changed(DRAW.UTIL, 1)).toEqual(['utilActual']);
  expect(changed(DRAW.GRADE2, 1)).toEqual(['grade2Pct']);
  expect(changed(DRAW.SELL_THROUGH, 1)).toEqual(['sellThroughPct']);
  expect(changed(DRAW.DISCOUNT, 1)).toEqual(['surplusDiscountPct']);
  expect(changed(DRAW.MASS_DEATH, -3)).toEqual(['massDeath']);
  expect(changed(DRAW.MASS_DEATH_AT, 0.7)).toEqual(['massDeathAt']);
  expect(changed(DRAW.MASS_DEATH_SURVIVAL, 0.7)).toEqual(['massDeathSurvival']);
  expect(changed(DRAW.BUYER_DEFAULT, 0.01)).toEqual(['buyerDefaults']);
});

test('buy and sell prices, sell-through and discount reach the rank correlation of the given coefficient', () => {
  const batches = sampleMany(defaultScenario('roe'));
  const column = (key: 'buyPrice' | 'sellPrice' | 'sellThroughPct' | 'surplusDiscountPct' | 'survivalPct') =>
    batches.map((x) => x[key]);
  // 6/π · asin(ρ/2) for ρ = 0.6 and −0.5.
  expect(Math.abs(spearman(column('buyPrice'), column('sellPrice')) - 0.582)).toBeLessThan(0.02);
  expect(Math.abs(spearman(column('sellThroughPct'), column('surplusDiscountPct')) - -0.483)).toBeLessThan(0.02);
  expect(Math.abs(spearman(column('survivalPct'), column('sellPrice')))).toBeLessThan(0.02);
});

test('sampled inputs stay in range; prices are whole đồng and days whole numbers', () => {
  for (const product of ['meat', 'roe'] as const) {
    const s = defaultScenario(product);
    const batches = sampleMany(s);
    for (const key of UNCERTAIN_KEYS) {
      const { low, mode, high } = s.inputs[key];
      const values = batches.map((x) => x[key]);
      expect(values.every((v) => v >= low && v <= high)).toBe(true);
      const mean = values.reduce((a, b) => a + b, 0) / N;
      expect(Math.abs(mean - (low + 4 * mode + high) / 6)).toBeLessThan((high - low) * 0.005);
    }
    expect(batches.every((x) => Number.isInteger(x.days) && Number.isInteger(x.buyPrice) && Number.isInteger(x.sellPrice))).toBe(true);
  }
});

test('mass death hits 5% of batches at any time and leaves up to half the herd; buyers default in 5%', () => {
  const batches = sampleMany(defaultScenario('roe'));
  const share = (hit: (x: BatchInputs) => boolean) => batches.filter(hit).length / N;
  expect(Math.abs(share((x) => x.massDeath) - 0.05)).toBeLessThan(0.003);
  expect(Math.abs(share((x) => x.buyerDefaults) - 0.05)).toBeLessThan(0.003);
  expect(Math.abs(share((x) => x.massDeathAt < 0.25) - 0.25)).toBeLessThan(0.01);
  expect(Math.abs(share((x) => x.massDeathSurvival < 0.25) - 0.5)).toBeLessThan(0.01);
  expect(batches.every((x) => x.massDeathAt > 0 && x.massDeathAt < 1 && x.massDeathSurvival > 0 && x.massDeathSurvival < 0.5)).toBe(true);
});

test('an event with chance 0 never happens and with chance 100 always does', () => {
  const never = sampleMany({ ...defaultScenario('roe'), massDeathPct: 0, buyerDefaultPct: 0 });
  expect(never.some((x) => x.massDeath || x.buyerDefaults)).toBe(false);
  const always = sampleMany({ ...defaultScenario('roe'), massDeathPct: 100, buyerDefaultPct: 100 });
  expect(always.every((x) => x.massDeath && x.buyerDefaults)).toBe(true);
});

test('changing the rules never changes the inputs of the same draws', () => {
  const s = defaultScenario('roe');
  const other: Scenario = {
    ...s,
    preorderPct: 0,
    rules: { ...s.rules, platformFeePct: 10, baseSharePct: 30, survivalThresholdPct: 75, feedPricePerKg: 1, liquidateAtPct: 50 },
  };
  expect(sampleMany(other, 2_000)).toEqual(sampleMany(s, 2_000));
});

test('modeInputs is every input at its typical value, with no event', () => {
  const s = sampleScenario('meat');
  expect(modeInputs(s)).toEqual({
    survivalPct: 85, buyPrice: 180_000, sellPrice: 330_000, days: 25, startWeightG: 225, gainPerDayG: 0.55,
    feedActual: 350, utilActual: 500, grade2Pct: 10, sellThroughPct: 85, surplusDiscountPct: 25,
    massDeath: false, massDeathAt: 0, massDeathSurvival: 0, buyerDefaults: false,
  });
  s.inputs.days.mode = 24.5;
  expect(modeInputs(s).days).toBe(25);
});
