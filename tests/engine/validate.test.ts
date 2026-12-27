import { expect, test } from 'vitest';
import { DEFAULT_RULES, defaultScenario, INPUT_META, PARAM_META, RULE_META } from '../../src/engine/defaults';
import { UNCERTAIN_KEYS, type Scenario } from '../../src/engine/types';
import { validateScenario } from '../../src/engine/validate';

const issues = (edit: (s: Scenario) => void) => {
  const s = defaultScenario('roe');
  edit(s);
  return validateScenario(s);
};
const paths = (edit: (s: Scenario) => void) => issues(edit).map((issue) => issue.path);

test('the default scenarios have no issues and match spec 3.1 and 3.2', () => {
  expect(validateScenario(defaultScenario('meat'))).toEqual([]);
  expect(validateScenario(defaultScenario('roe'))).toEqual([]);

  const triples = (product: 'meat' | 'roe') => UNCERTAIN_KEYS.map((key) => Object.values(defaultScenario(product).inputs[key]));
  const shared = [[150, 200, 250], [0.38, 0.53, 0.61], [30, 250, 1000], [350, 500, 1000], [0, 10, 30], [60, 85, 100], [10, 25, 50]];
  expect(triples('meat')).toEqual([
    [54, 84, 100], [120_000, 150_000, 150_000], [160_000, 270_000, 550_000], [7, 30, 60], ...shared,
  ]);
  expect(triples('roe')).toEqual([
    [54, 84, 100], [180_000, 210_000, 250_000], [280_000, 550_000, 900_000], [10, 20, 35], ...shared,
  ]);
  expect(DEFAULT_RULES).toEqual({
    platformFeePct: 2, baseSharePct: 20, survivalThresholdPct: 85, lowTierPct: 70, midTierFactorPct: 50,
    grade2DiscountPct: 15, depositPct: 20, feedPctPerDay: 4.5, feedPricePerKg: 35_000, utilPerCrabDay: 350, liquidateAtPct: 0,
  });
  expect(defaultScenario('roe')).toMatchObject({
    product: 'roe', crabs: 100, preorderPct: 30, massDeathPct: 5, massDeathMaxSurvivalPct: 50, buyerDefaultPct: 5,
    corrBuySell: 0.6, corrMarketDiscount: -0.5, labourPerCrabDay: 400, equipmentPerCrabDay: 320, platformCostPerBatch: null,
    shape: 'pert',
  });
});

test('editing one default scenario does not change the next one', () => {
  const s = defaultScenario('roe');
  s.inputs.sellPrice.low = 1;
  s.rules.platformFeePct = 9;
  expect(defaultScenario('roe').inputs.sellPrice.low).toBe(280_000);
  expect(defaultScenario('roe').rules.platformFeePct).toBe(2);
});

test('a value that is not a number is reported once, at its own field', () => {
  for (const bad of [NaN, Infinity, -Infinity]) {
    expect(issues((s) => (s.inputs.sellPrice.low = bad))).toEqual([{ path: 'inputs.sellPrice.low', message: 'Hãy nhập một số.' }]);
    expect(paths((s) => (s.rules.platformFeePct = bad))).toEqual(['rules.platformFeePct']);
    expect(paths((s) => (s.crabs = bad))).toEqual(['crabs']);
    expect(paths((s) => (s.labourPerCrabDay = bad))).toEqual(['labourPerCrabDay']);
  }
});

test('low above mode and mode above high are reported at the typical value', () => {
  const message = 'Mức thường gặp phải nằm giữa mức thấp và mức cao.';
  expect(issues((s) => (s.inputs.sellPrice.low = 700_000))).toEqual([{ path: 'inputs.sellPrice.mode', message }]);
  expect(issues((s) => (s.inputs.days.high = 19))).toEqual([{ path: 'inputs.days.mode', message }]);
  expect(issues((s) => (s.inputs.days = { low: 24, mode: 24, high: 24 }))).toEqual([]);
});

test('numbers outside their limits are reported with the limits', () => {
  expect(issues((s) => (s.inputs.sellPrice.high = 5_000_001))).toEqual([
    { path: 'inputs.sellPrice.high', message: 'Hãy nhập số từ 1.000 đến 5.000.000.' },
  ]);
  expect(paths((s) => (s.inputs.buyPrice.low = 999))).toEqual(['inputs.buyPrice.low']);
  expect(paths((s) => (s.inputs.survivalPct.high = 100.1))).toEqual(['inputs.survivalPct.high']);
  expect(paths((s) => (s.inputs.days.low = 0))).toEqual(['inputs.days.low']);
  expect(paths((s) => (s.inputs.startWeightG.low = 49))).toEqual(['inputs.startWeightG.low']);
  expect(paths((s) => (s.inputs.gainPerDayG.high = 10.1))).toEqual(['inputs.gainPerDayG.high']);
  expect(paths((s) => (s.rules.platformFeePct = 21))).toEqual(['rules.platformFeePct']);
  expect(paths((s) => (s.preorderPct = -1))).toEqual(['preorderPct']);
  expect(issues((s) => (s.corrBuySell = 0.96))).toEqual([{ path: 'corrBuySell', message: 'Hãy nhập số từ −0,95 đến 0,95.' }]);
  expect(paths((s) => (s.corrMarketDiscount = -0.96))).toEqual(['corrMarketDiscount']);
  expect(paths((s) => (s.platformCostPerBatch = -1))).toEqual(['platformCostPerBatch']);
});

test('the limits are the ones in the brief and spec 3.2', () => {
  for (const product of ['meat', 'roe'] as const) {
    const limits = (key: (typeof UNCERTAIN_KEYS)[number]) => [INPUT_META[product][key].min, INPUT_META[product][key].max];
    for (const key of ['survivalPct', 'grade2Pct', 'sellThroughPct', 'surplusDiscountPct'] as const) expect(limits(key)).toEqual([0, 100]);
    for (const key of ['buyPrice', 'sellPrice'] as const) expect(limits(key)).toEqual([1_000, 5_000_000]);
    expect(limits('days')).toEqual([1, 120]);
    expect(limits('startWeightG')).toEqual([50, 1_000]);
    expect(limits('gainPerDayG')).toEqual([0, 10]);
  }
  const rule = (key: keyof typeof RULE_META) => [RULE_META[key].min, RULE_META[key].max];
  expect(rule('platformFeePct')).toEqual([0, 20]);
  expect(rule('baseSharePct')).toEqual([0, 50]);
  expect(rule('survivalThresholdPct')).toEqual([70, 100]);
  expect(rule('lowTierPct')).toEqual([0, 100]);
  expect(rule('midTierFactorPct')).toEqual([0, 100]);
  expect(rule('grade2DiscountPct')).toEqual([0, 50]);
  expect(rule('depositPct')).toEqual([0, 100]);
  expect(rule('feedPctPerDay')).toEqual([0, 15]);
  expect(rule('feedPricePerKg')).toEqual([0, 200_000]);
  expect(rule('utilPerCrabDay')).toEqual([0, 5_000]);
  expect([PARAM_META.crabs.min, PARAM_META.crabs.max]).toEqual([1, 10_000]);
});

test('crabs must be a whole number of at least 1', () => {
  const message = 'Hãy nhập số nguyên từ 1 đến 10.000.';
  for (const crabs of [0, -5, 1.5, 10_001]) expect(issues((s) => (s.crabs = crabs))).toEqual([{ path: 'crabs', message }]);
  expect(issues((s) => (s.crabs = 1))).toEqual([]);
});

test('the lower survival mark may not be above the upper one', () => {
  const message = 'Mốc này không được cao hơn mốc sống để nhận đủ.';
  expect(issues((s) => (s.rules.lowTierPct = 86))).toEqual([{ path: 'rules.lowTierPct', message }]);
  expect(issues((s) => (s.rules.lowTierPct = 85))).toEqual([]);
});

test('an unknown liquidation mark is reported', () => {
  expect(paths((s) => (s.rules.liquidateAtPct = 40 as 50))).toEqual(['rules.liquidateAtPct']);
  for (const mark of [0, 30, 50, 70] as const) expect(issues((s) => (s.rules.liquidateAtPct = mark))).toEqual([]);
});

test('every field has a label, help and note, and what is called sourced has a source', () => {
  const all = [...Object.values(INPUT_META.meat), ...Object.values(INPUT_META.roe), ...Object.values(RULE_META), ...Object.values(PARAM_META)];
  for (const meta of all) {
    expect(meta.label && meta.help && meta.note, meta.key).toBeTruthy();
    expect(meta.min < meta.max && meta.step > 0, meta.key).toBe(true);
    if (meta.provenance === 'source' || meta.provenance === 'partial') expect(meta.sources.length, meta.key).toBeGreaterThan(0);
    for (const source of meta.sources) expect(source.url).toMatch(/^https:\/\//);
    expect(`${meta.label} ${meta.help} ${meta.note}`).not.toMatch(/\bROI\b|lợi suất|cam kết|kỳ vọng/i);
  }
  for (const [key, meta] of Object.entries({ ...INPUT_META.roe, ...RULE_META, ...PARAM_META })) expect(meta.key).toBe(key);
});

test('rules say where they were read', () => {
  for (const meta of Object.values(RULE_META)) {
    expect(meta.provenance).toBe('system');
    expect(meta.note).toBe('Quy tắc đang chạy trong CrabShare, đọc từ code tại commit 2a0dd2bf.');
  }
});
