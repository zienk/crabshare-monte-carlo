import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { emptyOutcome, evaluate, makeEvaluator, trace } from '../../src/engine/batch';
import { INPUT_META, PARAM_META, RULE_META } from '../../src/engine/defaults';
import { DRAW, drawBatch, makeSampler, modeInputs } from '../../src/engine/draws';
import { Rng } from '../../src/engine/rng';
import { roundHalfAway, settle } from '../../src/engine/settlement';
import {
  UNCERTAIN_KEYS,
  type BatchInputs,
  type BatchOutcome,
  type Rules,
  type Scenario,
  type UncertainKey,
} from '../../src/engine/types';
import { validateScenario } from '../../src/engine/validate';
import { sampleScenario } from './sample';

type ScenarioEdit = Partial<Omit<Scenario, 'rules'>> & { rules?: Partial<Rules> };

// The hand cases below use 700 đ of feed and no labour or equipment cost, whatever the defaults are.
const roe = (edit: ScenarioEdit = {}): Scenario => {
  const defaults = sampleScenario('roe');
  const base: Scenario = {
    ...defaults,
    inputs: { ...defaults.inputs, feedActual: { low: 350, mode: 700, high: 1000 } },
    labourPerCrabDay: null,
    equipmentPerCrabDay: null,
  };
  return { ...base, ...edit, rules: { ...base.rules, ...edit.rules } };
};
// The typical roe batch, with some inputs replaced.
const run = (inputs: Partial<BatchInputs> = {}, edit: ScenarioEdit = {}) => {
  const s = roe(edit);
  return evaluate(s, { ...modeInputs(s), ...inputs });
};
const steps = (inputs: Partial<BatchInputs> = {}, edit: ScenarioEdit = {}) => {
  const s = roe(edit);
  return trace(s, { ...modeInputs(s), ...inputs });
};
const event = (at: number, left: number): Partial<BatchInputs> => ({
  massDeath: true,
  massDeathAt: at,
  massDeathSurvival: left,
});

/*
The typical roe batch by hand (spec 3.3 to 3.7).

Planning
  budget weight        mode 225 g lies in 200–250 → 225 g
  seedBudget           100 × 0.225 × 300,000                    = 6,750,000
  feedKg               100 × 0.225 × 4.5% × (24 + 3.5) = 27.84375 → 27.8
  feedBudget           27.8 × 35,000                            =   973,000
  utilBudget           100 × 350 × (24 + 7)                     = 1,085,000
  costPerCrab          8,808,000 / 100                          =    88,080
  capital              88,080 × 100                             = 8,808,000
  opsBudget            973,000 + 1,085,000                      = 2,058,000   (1,029,000 twice)
Farming
  seedPayable          100 × 0.225 × 300,000 = 6,750,000, so savings 0 and overage 0
  alive                100 × 85%                                = 85
  w                    225 + 0.55 × 24                          = 238.2 g
  crab-days            100 × 24 × (1 − 0.15 × 2/3), as ∫g = 2/3  = 2,160
Selling
  g2                   85 × 10% = 8.5 → 9, good 85 − 9          = 76
  Q                    100 × 30% = 30, all delivered, good left = 46
  window               46 × 85% = 39.1 → 39;  9 × 85% = 7.65 → 8     (47 crabs)
  surplus              46 − 39 = 7;           9 − 8 = 1              ( 8 crabs)
  prices               grade 2 510,000; surplus good 450,000; surplus grade 2 382,500
  pre-order            30 × 0.2382 × 600,000                    = 4,287,600
  window good          39 × 0.2382 × 600,000                    = 5,573,880
  window grade 2        8 × 0.2382 × 510,000                    =   971,856
  surplus good          7 × 0.2382 × 450,000                    =   750,330
  surplus grade 2       1 × 0.2382 × 382,500 = 91,111.5         →    91,112   (an exact half, up)
  revenue                                                       = 11,674,778
Settlement
  disbursed            6,750,000 + 2,058,000                    = 8,808,000
  deductible           8,808,000 − 0                            = 8,808,000
  fee                  11,674,778 × 2% = 233,495.56             →   233,496
  pool                 11,674,778 − 233,496 − 8,808,000         = 2,633,282
  rate                 survival 85.00% reaches 85%              → 20%
  remuneration         526,656.4 down                           →   526,656
  topUp                8,808,000 − 8,808,000                    = 0
Parties
  investor             2,633,282 − 526,656                      = 2,106,626
  feed cost            700 × (2,160 + 7 × 47 + 14 × 8 = 2,601)  = 1,820,700
  utility cost         500 × (2,400 + 329 + 112 = 2,841)        = 1,420,500
  farmer               2,058,000 + 526,656 − 1,820,700 − 1,420,500 = −656,544
  platform                                                      = 233,496
*/
test('the typical roe batch matches the hand calculation', () => {
  expect(run()).toEqual<BatchOutcome>({
    capital: 8_808_000,
    revenue: 11_674_778,
    fee: 233_496,
    deductible: 8_808_000,
    disbursed: 8_808_000,
    remuneration: 526_656,
    topUp: 0,
    overage: 0,
    investor: 2_106_626,
    farmer: -656_544,
    platform: 233_496,
    survivalPct: 85,
    remunerationPct: 20,
    alive: 85,
    shortageCrabs: 0,
    liquidated: false,
    depleted: false,
    daysUsed: 24,
    feedCost: 1_820_700,
    utilCost: 1_420_500,
    extraCost: 0,
  });
});

test('the trace of the typical roe batch shows every hand-worked number', () => {
  const shown = steps().map(({ group, label, value, unit }) => [group, label, value, unit]);
  expect(shown).toEqual([
    ['von', 'Khối lượng dự toán mỗi con', 225, 'g'],
    ['von', 'Tiền mua cua dự toán', 6_750_000, 'đ'],
    ['von', 'Thức ăn dự toán, làm tròn tới 0,1 kg', 27_800, 'g'],
    ['von', 'Tiền thức ăn dự toán', 973_000, 'đ'],
    ['von', 'Tiền điện nước dự toán', 1_085_000, 'đ'],
    ['von', 'Vốn mỗi con, làm tròn lên', 88_080, 'đ'],
    ['von', 'Vốn của lô', 8_808_000, 'đ'],
    ['von', 'Tiền nuôi chuyển đợt 1', 1_029_000, 'đ'],
    ['von', 'Tiền nuôi chuyển đợt 2', 1_029_000, 'đ'],
    ['nuoi', 'Tiền mua cua thực tế', 6_750_000, 'đ'],
    ['nuoi', 'Số cua còn sống lúc thu hoạch', 85, 'con'],
    ['nuoi', 'Tỷ lệ sống', 85, '%'],
    ['nuoi', 'Khối lượng mỗi con lúc bán', expect.closeTo(238.2, 9), 'g'],
    ['nuoi', 'Số ngày ăn của cả đàn trong vụ', expect.closeTo(2_160, 9), 'ngày'],
    ['ban', 'Cua loại 2', 9, 'con'],
    ['ban', 'Cua đạt chuẩn', 76, 'con'],
    ['ban', 'Số cua được đặt trước', 30, 'con'],
    ['ban', 'Giao cho người đặt trước', 30, 'con'],
    ['ban', 'Cua đạt chuẩn bán trong 14 ngày', 39, 'con'],
    ['ban', 'Cua loại 2 bán trong 14 ngày', 8, 'con'],
    ['ban', 'Cua đạt chuẩn còn dư, bán xả', 7, 'con'],
    ['ban', 'Cua loại 2 còn dư, bán xả', 1, 'con'],
    ['ban', 'Giá cua loại 2', 510_000, 'đ'],
    ['ban', 'Giá bán xả cua đạt chuẩn', 450_000, 'đ'],
    ['ban', 'Giá bán xả cua loại 2', 382_500, 'đ'],
    ['ban', 'Tiền từ người đặt trước', 4_287_600, 'đ'],
    ['ban', 'Tiền bán cua đạt chuẩn trong 14 ngày', 5_573_880, 'đ'],
    ['ban', 'Tiền bán cua loại 2 trong 14 ngày', 971_856, 'đ'],
    ['ban', 'Tiền bán xả cua đạt chuẩn', 750_330, 'đ'],
    ['ban', 'Tiền bán xả cua loại 2', 91_112, 'đ'],
    ['ban', 'Doanh thu', 11_674_778, 'đ'],
    ['quyet-toan', 'Vốn đã chuyển ra', 8_808_000, 'đ'],
    ['quyet-toan', 'Chi phí được trừ', 8_808_000, 'đ'],
    ['quyet-toan', 'Phí nền tảng', 233_496, 'đ'],
    ['quyet-toan', 'Tiền lời của lô, âm là lỗ', 2_633_282, 'đ'],
    ['quyet-toan', 'Phần lời người nuôi được chia', 20, '%'],
    ['quyet-toan', 'Thù lao người nuôi, bỏ phần lẻ', 526_656, 'đ'],
    ['quyet-toan', 'Trả bù cho người nuôi', 0, 'đ'],
    ['moi-ben', 'Thức ăn thực tế', 1_820_700, 'đ'],
    ['moi-ben', 'Điện nước thực tế', 1_420_500, 'đ'],
    ['moi-ben', 'Nhà đầu tư', 2_106_626, 'đ'],
    ['moi-ben', 'Người nuôi', -656_544, 'đ'],
    ['moi-ben', 'CrabShare', 233_496, 'đ'],
  ]);
});

test('the trace writes its formulas with the numbers put in, in Vietnamese format', () => {
  const formula = (label: string) => steps().find((step) => step.label === label)?.formula;
  expect(formula('Tiền mua cua dự toán')).toBe('100 con × 0,225 kg × 300.000 đ');
  expect(formula('Thức ăn dự toán, làm tròn tới 0,1 kg')).toBe('100 con × 225 g × 4,5% × 27,5 ngày');
  expect(formula('Tiền bán xả cua loại 2')).toBe('1 con × 0,2382 kg × 382.500 đ');
  expect(formula('Người nuôi')).toBe('2.058.000 đ + 0 đ + 526.656 đ − 0 đ − 1.820.700 đ − 1.420.500 đ − 0 đ');
});

test('the budget weight follows the bracket of the typical start weight', () => {
  const budget = (mode: number) => {
    const s = roe();
    s.inputs = { ...s.inputs, startWeightG: { low: 50, mode, high: 1000 } };
    return trace(s, modeInputs(s))[0].value;
  };
  const known = [
    [50, 113], [100, 113], [124.9, 113], [125, 138], [150, 175], [199.9, 175], [200, 225],
    [250, 275], [299.9, 275], [300, 325], [349.9, 325], [350, 375], [1000, 375],
  ];
  for (const [mode, weight] of known) expect([mode, budget(mode)]).toEqual([mode, weight]);
});

test('survival tiers: 84.99 → 10%, 85 → 20%, 69.99 → 0%, 70 → 10%', () => {
  const tier = (survivalPct: number) => {
    const o = run({ survivalPct }, { crabs: 10_000 });
    return [o.survivalPct, o.remunerationPct];
  };
  expect(tier(84.99)).toEqual([84.99, 10]);
  expect(tier(85)).toEqual([85, 20]);
  expect(tier(69.99)).toEqual([69.99, 0]);
  expect(tier(70)).toEqual([70, 10]);
});

test('the survival rate is cut, not rounded, to two decimals', () => {
  // 2 of 3 crabs = 66.666…%
  expect(run({ survivalPct: 66.7 }, { crabs: 3 }).survivalPct).toBe(66.66);
});

// seedPayable 100 × 0.230 × 300,000 = 6,900,000, overage 150,000. w = 243.2 g.
// Revenue 4,377,600 + 5,690,880 + 992,256 + 766,080 + 93,024 = 11,919,840; fee 238,396.8 → 238,397.
// Pool 11,919,840 − 238,397 − 8,808,000 = 2,873,443; remuneration 574,688.6 → 574,688.
// Farmer 2,058,000 + 574,688 − 150,000 − 1,820,700 − 1,420,500 = −758,512.
test('start weight 230 g over a 225 g budget: overage hits the farmer, not the investor', () => {
  expect(run({ startWeightG: 230 })).toMatchObject({
    capital: 8_808_000,
    overage: 150_000,
    disbursed: 8_808_000,
    deductible: 8_808_000,
    revenue: 11_919_840,
    fee: 238_397,
    remuneration: 574_688,
    investor: 2_298_755,
    farmer: -758_512,
  });
});

// seedPayable 6,300,000, savings 450,000. w = 223.2 g.
// Revenue 4,017,600 + 5,222,880 + 910,656 + 703,080 + 85,374 = 10,939,590; fee 218,791.8 → 218,792.
// Pool 10,939,590 − 218,792 − 8,358,000 = 2,362,798; remuneration 472,559.6 → 472,559.
// Farmer 2,058,000 + 472,559 − 1,820,700 − 1,420,500 = −710,641.
test('start weight 210 g: savings lower the deductible cost', () => {
  expect(run({ startWeightG: 210 })).toMatchObject({
    capital: 8_808_000,
    overage: 0,
    disbursed: 8_358_000,
    deductible: 8_358_000,
    revenue: 10_939_590,
    fee: 218_792,
    remuneration: 472_559,
    topUp: 0,
    investor: 1_890_239,
    farmer: -710_641,
  });
});

// Deposit 20% × 30 × 0.2382 × 600,000 = 857,520. All 76 good crabs go to stock:
// window 76 × 85% = 64.6 → 65 and 8; surplus 11 and 1.
// Revenue 9,289,800 + 971,856 + 1,179,090 + 91,112 + 857,520 = 12,389,378; fee 247,787.56 → 247,788.
// Pool 3,333,590; remuneration 666,718. Feed 700 × (2,160 + 511 + 168) = 1,987,300;
// utilities 500 × (2,400 + 511 + 168) = 1,539,500. Farmer 2,058,000 + 666,718 − 3,526,800 = −802,082.
test('buyer default: deposit is revenue, crabs return to stock', () => {
  expect(run({ buyerDefaults: true })).toMatchObject({
    revenue: 12_389_378,
    fee: 247_788,
    remuneration: 666_718,
    investor: 2_666_872,
    feedCost: 1_987_300,
    utilCost: 1_539_500,
    farmer: -802_082,
    shortageCrabs: 0,
  });
});

test('the forfeited deposit uses the planned weight, not the weight reached', () => {
  const step = steps({ buyerDefaults: true, startWeightG: 210 }).find((x) => x.label === 'Tiền cọc người mua bỏ');
  expect(step?.value).toBe(857_520);
});

// All 20 alive are good: revenue 20 × 0.2382 × 600,000 = 2,858,400, fee 57,168,
// pool 2,858,400 − 57,168 − 8,808,000 = −6,006,768. Crab-days 2,400 × (1 − 0.8 × 2/3) = 1,120.
// Farmer 2,058,000 − 784,000 − 1,200,000 = 74,000.
test('shortage: 20 alive with 30 pre-ordered records the missing crabs', () => {
  expect(run({ survivalPct: 20, grade2Pct: 0 })).toMatchObject({
    alive: 20,
    shortageCrabs: 10,
    revenue: 2_858_400,
    fee: 57_168,
    remunerationPct: 0,
    remuneration: 0,
    investor: -6_006_768,
    farmer: 74_000,
  });
  // Grade 2 crabs do not fill a pre-order: 2 of the 20 are grade 2, so 18 are delivered.
  expect(run({ survivalPct: 20 }).shortageCrabs).toBe(12);
});

/*
Deaths so far are g(t) = 1 − (1 − t)². Event at 0.4 leaves 50%: f(0.4) = (1 − 0.15 × 0.64) × 0.5 = 0.452 ≤ 0.5,
so t_c = 0.4, day 9.6 → 10, dL = 13 of 24.
  alive       (1 − 0.15 × (1 − (11/24)²)) × 0.5 = 44.076% → 44
  w           225 + 0.55 × 13 = 232.15 g
  price       (300,000 + 300,000 × 13/24) × 75% = 346,875
  revenue     44 × 0.23215 × 346,875 = 3,543,189.375 → 3,543,189;  fee 70,863.78 → 70,864
  disbursed   6,750,000 + 1,029,000 = 7,779,000   (t_c < 0.5 although 13/24 > 0.5)
  crab-days   100 × (9.1008 + 0.5 × (12.134462 − 9.1008)) = 1,061.763 with ∫ = d − 0.15 (d²/24 − d³/1,728)
  feed        700 × 1,061.763 = 743,234.16 → 743,234;  utilities 500 × 1,300 = 650,000
  deductible  6,750,000 + 743,234 + 650,000 = 8,143,234, above disbursed and below 8,808,000
  pool        3,543,189 − 70,864 − 8,143,234 = −4,670,909;  topUp 8,143,234 − 7,779,000 = 364,234
  farmer      1,029,000 + 364,234 − 743,234 − 650,000 = 0
*/
test('liquidation at 50 after an event at 0.4: day, price, second instalment withheld', () => {
  const edit: ScenarioEdit = { rules: { liquidateAtPct: 50 } };
  expect(run(event(0.4, 0.5), edit)).toEqual<BatchOutcome>({
    capital: 8_808_000,
    revenue: 3_543_189,
    fee: 70_864,
    deductible: 8_143_234,
    disbursed: 7_779_000,
    remuneration: 0,
    topUp: 364_234,
    overage: 0,
    investor: -4_670_909,
    farmer: 0,
    platform: 70_864,
    survivalPct: 44,
    remunerationPct: 0,
    alive: 44,
    shortageCrabs: 30,
    liquidated: true,
    depleted: false,
    daysUsed: 13,
    feedCost: 743_234,
    utilCost: 650_000,
    extraCost: 0,
  });
  const value = (label: string) => steps(event(0.4, 0.5), edit).find((x) => x.label === label)?.value;
  expect(value('Ngày bán thanh lý')).toBe(13);
  expect(value('Giá thanh lý')).toBe(346_875);
});

/*
40% survive, sold when 70% are left: 60% × g = 30% at t_c = 1 − √0.5 = 0.293, day 7.03 → 8, dL = 11 of 24.
The event at 0.4 comes after the vote and before the sale.
  alive       (100 − 60 × (1 − (13/24)²)) × 0.5 = 28.80 → 29   (57.60 → 58 without the event)
  price       (300,000 + 300,001 × 11/24) × 75% = 328,125.34 → 328,125
  revenue     29 × 0.23105 × 328,125 = 2,198,585.16 → 2,198,585   (2,198,587 if the price kept its decimals)
*/
test('an event between the vote and the sale still kills crabs, and the liquidation price is rounded', () => {
  expect(
    run({ survivalPct: 40, sellPrice: 600_001, ...event(0.4, 0.5) }, { rules: { liquidateAtPct: 70 } }),
  ).toMatchObject({ liquidated: true, alive: 29, daysUsed: 11, revenue: 2_198_585 });
});

test('labour and equipment are rounded one by one', () => {
  // One crab for one day at 0.5 đ each: 1 + 1, not round(1).
  expect(run({ days: 1 }, { crabs: 1, labourPerCrabDay: 0.5, equipmentPerCrabDay: 0.5 }).extraCost).toBe(2);
});

test('percentages close to 100 keep exact halves', () => {
  expect(run({ survivalPct: 0.85 }, { crabs: 1_000 }).alive).toBe(9); // 8.5
  // 1,250 × 0.6% = 7.5 → 8 đ/kg for one crab of 1 kg, all of it surplus.
  const surplus = { survivalPct: 100, grade2Pct: 0, sellThroughPct: 0, startWeightG: 1_000, gainPerDayG: 0, sellPrice: 1_250 };
  expect(run({ ...surplus, surplusDiscountPct: 99.4 }, { crabs: 1, preorderPct: 0 }).revenue).toBe(8);
});

test('a reused outcome keeps nothing from the batch before', () => {
  const s = roe({ rules: { liquidateAtPct: 50 } });
  const typical = modeInputs(s);
  const kinds: Partial<BatchInputs>[] = [{}, event(0.4, 0.5), event(0.4, 0), {}, event(0.4, 0), event(0.4, 0.5), {}];
  const next = makeEvaluator(s);
  const out = emptyOutcome();
  const seen = kinds.map((kind) => {
    const x = { ...typical, ...kind };
    next(x, out);
    expect(out).toEqual(evaluate(s, x));
    return out.liquidated ? 'liquidated' : out.depleted ? 'dead' : 'harvested';
  });
  expect(new Set(seen).size).toBe(3);
});

test('liquidation too close to harvest is ignored', () => {
  const edit: ScenarioEdit = { rules: { liquidateAtPct: 50 } };
  // t_c = 1 − √(1 − 50/51) = 0.86, day 20.64 → 21, + 3 = 24 of 24.
  expect(run({ survivalPct: 49 }, edit)).toEqual(run({ survivalPct: 49 }));
  // The same day for an event at 0.86; one at 0.83 is day 19.92 → 20, + 3 = 23, in time.
  expect(run(event(0.86, 0.5), edit)).toMatchObject({ liquidated: false, daysUsed: 24 });
  expect(run(event(0.83, 0.5), edit)).toMatchObject({ liquidated: true, daysUsed: 23 });
  // The herd reaches the mark only at harvest: t_c must be below 1.
  expect(run({ survivalPct: 50 }, edit).liquidated).toBe(false);
});

test('a trigger that falls exactly on a day is not pushed to the next day', () => {
  // 1 − √(1 − 50/78.125) = 0.4 of 25 days is day 10.
  expect(run({ survivalPct: 21.875, days: 25 }, { rules: { liquidateAtPct: 50 } }).daysUsed).toBe(13);
  // 0.28 × 25 = 7.000000000000001 in floating point.
  expect(run({ ...event(0.28, 0.4), days: 25 }, { rules: { liquidateAtPct: 70 } }).daysUsed).toBe(10);
});

/*
Survival 37.5, liquidate at 50: t_c = 1 − √(1 − 50/62.5) = 0.553, day 13.3 → 14, dL = 17, so the second instalment was paid.
  alive       100 × (1 − 0.625 × (1 − (7/24)²)) = 42.82 → 43, below a 45% mark that the herd still met at t_c (50%)
  price       (300,000 + 300,000 × 17/24) × 75% = 384,375;  w = 234.35 g
  revenue     43 × 0.23435 × 384,375 = 3,873,366.09 → 3,873,366;  fee 77,467
  feed        700 × 100 × (17 − 0.625 × (17²/24 − 17³/1,728)) = 787,565.83 → 787,566;  utilities 500 × 1,700 = 850,000
  labour      100 × 1,700 = 170,000;  equipment 50 × 1,700 = 85,000
  deductible  max(8,808,000, 8,387,566) = 8,808,000;  pool −5,012,101
  farmer      2,058,000 − 787,566 − 850,000 − 255,000 = 165,434
*/
test('liquidated costs, labour and survival tier run to the sale day dL; the second instalment is decided at t_c', () => {
  const edit: ScenarioEdit = {
    labourPerCrabDay: 100,
    equipmentPerCrabDay: 50,
    rules: { liquidateAtPct: 50, lowTierPct: 45 },
  };
  expect(run({ survivalPct: 37.5 }, edit)).toMatchObject({
    liquidated: true,
    daysUsed: 17,
    alive: 43,
    survivalPct: 43,
    remunerationPct: 0,
    revenue: 3_873_366,
    fee: 77_467,
    disbursed: 8_808_000,
    deductible: 8_808_000,
    investor: -5_012_101,
    feedCost: 787_566,
    utilCost: 850_000,
    extraCost: 255_000,
    farmer: 165_434,
  });
});

// Event at 0.1 leaves 80%: (1 − 0.4 × 0.19) × 0.8 = 73.9% is still above 70. The herd then falls to 70% when
// 0.4 g = 0.125, t = 1 − √0.6875 = 0.171, day 4.1 → 5, sale on day 8. Alive (1 − 0.4 × (1 − (2/3)²)) × 0.8 = 62.2%.
test('a herd that stays above the mark at the event can reach it later', () => {
  expect(run({ ...event(0.1, 0.8), survivalPct: 60 }, { rules: { liquidateAtPct: 70 } })).toMatchObject({
    liquidated: true,
    daysUsed: 8,
    alive: 62,
  });
});

// The liquidation above, with crabs bought heavier than planned. Feed and utilities stay 1,393,234.
test('an early stop deducts what was really paid for crabs, up to the capital', () => {
  const edit: ScenarioEdit = { rules: { liquidateAtPct: 50 } };
  // 230 g: 6,900,000 + 1,393,234 = 8,293,234. Farmer 1,029,000 + 514,234 − 150,000 − 1,393,234 = 0.
  expect(run({ ...event(0.4, 0.5), startWeightG: 230 }, edit)).toMatchObject({
    disbursed: 7_779_000,
    deductible: 8_293_234,
    topUp: 514_234,
    overage: 150_000,
    farmer: 0,
  });
  // 250 g: 7,500,000 + 1,393,234 passes the capital. Farmer 2 × 1,029,000 − 750,000 − 1,393,234 = −85,234.
  expect(run({ ...event(0.4, 0.5), startWeightG: 250 }, edit)).toMatchObject({
    disbursed: 7_779_000,
    deductible: 8_808_000,
    topUp: 1_029_000,
    overage: 750_000,
    farmer: -85_234,
  });
});

// One crab: 35,000 + 351 × 31 = 45,881, so the first instalment is 22,940 and 67,500 + 22,940 is paid out.
test('the first instalment drops the odd đồng', () => {
  expect(run(event(0.3, 0), { crabs: 1, rules: { utilPerCrabDay: 351 } }).disbursed).toBe(90_440);
});

// 600,002 × 85% = 510,001.7 → 510,002; × 75% = 382,501.5 → 382,502. Unrounded it would be 382,501.
test('the surplus discount applies to the rounded grade price', () => {
  const price = steps({ sellPrice: 600_002 }).find((step) => step.label === 'Giá bán xả cua loại 2');
  expect(price?.value).toBe(382_502);
});

describe('liquidation with nobody left alive counts as all dead', () => {
  // Event at 0.2 leaves 1%: 10 × 0.946 × 1% < 0.5 at once, so farming stops on day 4.8.
  test('the event kills everybody', () => {
    expect(run(event(0.2, 0.01), { crabs: 10, rules: { liquidateAtPct: 50 } })).toMatchObject({
      liquidated: false,
      depleted: true,
      alive: 0,
      survivalPct: 0,
      revenue: 0,
      shortageCrabs: 3,
      daysUsed: expect.closeTo(4.8, 9),
    });
  });

  /*
  One crab, survival 0, 10 days, liquidate at 70: the vote opens at 1 − √0.7 = 0.163 (day 2) and the sale would be on
  day 5, where 1 × 0.25 rounds to 0. The last crab died at f(t) = 0.5, t = 1 − √0.5 = 0.293, before the second instalment.
    seedBudget 67,500; feedKg 0.137 → 1.0 → 35,000; utilities 350 × 17 = 5,950; capital 108,450; instalments 20,475 twice
    feed 700 × 10 × (1 − √0.5³) / 3 = 1,508.4 → 1,508; utilities 500 × 2.929 = 1,464.5 → 1,464
    deductible = disbursed = 67,500 + 20,475 = 87,975; farmer 20,475 − 1,508 − 1,464 = 17,503
  */
  test('the stop time moves from the vote to the death of the last crab', () => {
    expect(run({ survivalPct: 0, days: 10 }, { crabs: 1, rules: { liquidateAtPct: 70 } })).toMatchObject({
      capital: 108_450,
      liquidated: false,
      depleted: true,
      daysUsed: expect.closeTo(2.928932, 6),
      disbursed: 87_975,
      deductible: 87_975,
      feedCost: 1_508,
      utilCost: 1_464,
      investor: -87_975,
      farmer: 17_503,
    });
  });
});

test('shortage is the whole pre-order in liquidation and all-dead batches, 0 when the buyer defaults', () => {
  const edit: ScenarioEdit = { rules: { liquidateAtPct: 50 } };
  for (const buyerDefaults of [false, true]) {
    expect(run({ ...event(0.4, 0.5), buyerDefaults }, edit)).toMatchObject({ liquidated: true, shortageCrabs: 30 });
    expect(run({ ...event(0.4, 0), buyerDefaults }, edit)).toMatchObject({ depleted: true, shortageCrabs: 30 });
    expect(run({ survivalPct: 0, buyerDefaults })).toMatchObject({ depleted: true, shortageCrabs: 30 });
  }
  // A refunded deposit is not revenue.
  expect(run({ ...event(0.4, 0.5), buyerDefaults: true }, edit).revenue).toBe(3_543_189);
  expect(run({ survivalPct: 20, buyerDefaults: true }).shortageCrabs).toBe(0);
});

test('feed kilos round to 0.1 with halves up, checked with whole-number arithmetic, minimum 1 kg', () => {
  const feedKg = (crabs: number, days: number, feedPctPerDay: number) =>
    steps({ days }, { crabs, rules: { feedPctPerDay } })[2].value / 1000;
  expect(feedKg(100, 24, 4.5)).toBe(27.8);
  expect(feedKg(1, 24, 4.5)).toBe(1);
  // At 4% a 22.5 kg herd always lands on a half: 0.9 × 28.5 = 25.65, 0.9 × 30.5 = 27.45, 0.9 × 32.5 = 29.25.
  expect(feedKg(100, 25, 4)).toBe(25.7);
  expect(feedKg(100, 27, 4)).toBe(27.5);
  expect(feedKg(100, 29, 4)).toBe(29.3);
});

test('capital equals whole-number arithmetic for any size, price, days and feed rate with four decimals', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 1, max: 10_000 }),
      fc.integer({ min: 1_000, max: 5_000_000 }),
      fc.integer({ min: 1, max: 120 }),
      fc.oneof(fc.integer({ min: 0, max: 150_000 }), fc.integer({ min: 0, max: 30 }).map((x) => x * 5_000)),
      (crabs, buyPrice, days, rate) => {
        const n = BigInt(crabs);
        const seed = (n * 225n * BigInt(buyPrice) + 500n) / 1000n;
        const tenths = (n * 225n * BigInt(rate) * BigInt(2 * days + 7) + 100_000_000n) / 200_000_000n;
        const feed = (tenths < 10n ? 10n : tenths) * 3500n;
        const total = seed + feed + n * 350n * BigInt(days + 7);
        const expected = Number(((total + n - 1n) / n) * n);
        return run({ buyPrice, days }, { crabs, rules: { feedPctPerDay: rate / 10_000 } }).capital === expected;
      },
    ),
    { numRuns: 5_000 },
  );
});

// One crab of 200.2 g grows to 213.4 g: 213.4 × 382.5 = 81,625.5 → 81,626, but doubles give 81,625.49999999999.
// Every 2 g more adds 765 đ, so each of these is an exact half.
test('an exact half goes up although the weight has no exact double', () => {
  for (let k = 0; k < 25; k++) {
    const o = run(
      { survivalPct: 100, grade2Pct: 0, sellThroughPct: 100, startWeightG: (2002 + 20 * k) / 10, sellPrice: 382_500 },
      { crabs: 1, preorderPct: 0 },
    );
    expect([k, o.revenue]).toEqual([k, 81_626 + 765 * k]);
  }
});

test('crab money rounds halves up for decimal weights, checked with whole-number arithmetic', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 1, max: 10_000 }),
      fc.integer({ min: 500, max: 10_000 }),
      fc.integer({ min: 0, max: 1_000 }),
      fc.integer({ min: 1, max: 120 }),
      fc.integer({ min: 10, max: 50_000 }),
      (crabs, startTenths, gainHundredths, days, hundreds) => {
        const price = hundreds * 100;
        const o = run(
          { survivalPct: 100, grade2Pct: 0, sellThroughPct: 100, startWeightG: startTenths / 10, gainPerDayG: gainHundredths / 100, days, sellPrice: price },
          { crabs, preorderPct: 0 },
        );
        const weight = BigInt(startTenths * 10 + gainHundredths * days); // hundredths of a gram
        const revenue = Number((BigInt(crabs) * weight * BigInt(price) + 50_000n) / 100_000n);
        return o.revenue === revenue && o.fee === Number((BigInt(revenue) * 2n + 50n) / 100n);
      },
    ),
    { numRuns: 5_000 },
  );
});

// Event at 0.3 leaves nobody: day 7.2. Crab-days 100 × (7.2 − 0.15 × (7.2²/24 − 7.2³/1,728)) = 690.84.
// Feed 483,588, utilities 360,000, below the 1,029,000 received, so the cost is what was disbursed.
test('all dead: no crab revenue, unspent second instalment returns to the investor', () => {
  const o = run(event(0.3, 0));
  expect(o).toMatchObject({
    depleted: true,
    liquidated: false,
    alive: 0,
    survivalPct: 0,
    revenue: 0,
    fee: 0,
    disbursed: 7_779_000,
    deductible: 7_779_000,
    remuneration: 0,
    topUp: 0,
    feedCost: 483_588,
    utilCost: 360_000,
    investor: -7_779_000,
    farmer: 185_412,
    platform: 0,
    shortageCrabs: 30,
    daysUsed: expect.closeTo(7.2, 9),
  });
  expect(o.capital + o.investor).toBe(1_029_000);
});

test('the applied rate is the farmer share times the middle factor, up to four decimals', () => {
  const o = run({ survivalPct: 80 }, { rules: { baseSharePct: 12.5, midTierFactorPct: 33.3 } });
  expect(o.remunerationPct).toBe(4.1625);
});

test('CrabShare pays its own cost per batch', () => {
  expect(run({}, { platformCostPerBatch: 300_000 })).toMatchObject({ fee: 233_496, platform: -66_504 });
});

// Random valid scenarios. Limits are drawn often, because that is where divisions by zero hide.
const within = ({ min, max }: { min: number; max: number }) =>
  fc.oneof(
    { weight: 1, arbitrary: fc.constant(min) },
    { weight: 1, arbitrary: fc.constant(max) },
    { weight: 4, arbitrary: fc.double({ min, max, noNaN: true }) },
  );
const range3 = (key: UncertainKey) =>
  fc
    .tuple(within(INPUT_META.meat[key]), within(INPUT_META.meat[key]), within(INPUT_META.meat[key]))
    .map((values) => values.sort((a, b) => a - b))
    .map(([low, mode, high]) => ({ low, mode, high }));
const optional = (key: keyof typeof PARAM_META) => fc.option(within(PARAM_META[key]), { nil: null });

const anyScenario: fc.Arbitrary<Scenario> = fc.record({
  product: fc.constantFrom('meat' as const, 'roe' as const),
  inputs: fc.record(Object.fromEntries(UNCERTAIN_KEYS.map((key) => [key, range3(key)])) as Record<UncertainKey, ReturnType<typeof range3>>),
  rules: fc.record({
    platformFeePct: within(RULE_META.platformFeePct),
    baseSharePct: within(RULE_META.baseSharePct),
    survivalThresholdPct: within(RULE_META.survivalThresholdPct),
    lowTierPct: within(RULE_META.lowTierPct),
    midTierFactorPct: within(RULE_META.midTierFactorPct),
    grade2DiscountPct: within(RULE_META.grade2DiscountPct),
    depositPct: within(RULE_META.depositPct),
    feedPctPerDay: within(RULE_META.feedPctPerDay),
    feedPricePerKg: within(RULE_META.feedPricePerKg),
    utilPerCrabDay: within(RULE_META.utilPerCrabDay),
    liquidateAtPct: fc.constantFrom(0 as const, 30 as const, 50 as const, 70 as const),
  }).map((rules) => ({ ...rules, lowTierPct: Math.min(rules.lowTierPct, rules.survivalThresholdPct) })),
  crabs: fc.oneof(fc.constantFrom(1, 2, 3), fc.integer({ min: 1, max: 10_000 })),
  preorderPct: within(PARAM_META.preorderPct),
  massDeathPct: within(PARAM_META.massDeathPct),
  massDeathMaxSurvivalPct: within(PARAM_META.massDeathMaxSurvivalPct),
  buyerDefaultPct: within(PARAM_META.buyerDefaultPct),
  corrBuySell: within(PARAM_META.corrBuySell),
  corrMarketDiscount: within(PARAM_META.corrMarketDiscount),
  labourPerCrabDay: optional('labourPerCrabDay'),
  equipmentPerCrabDay: optional('equipmentPerCrabDay'),
  platformCostPerBatch: optional('platformCostPerBatch'),
  shape: fc.constantFrom('pert' as const, 'triangular' as const),
});

const unit = fc.double({ min: 0, max: 1, noNaN: true });
const open = fc.integer({ min: 0, max: 0xffffffff }).map((k) => (k + 0.5) / 4294967296);

// Any batch the scenario allows, without building quantile tables 5,000 times.
const anyBatch = anyScenario.chain((s) =>
  fc.record({
    s: fc.constant(s),
    x: fc.tuple(fc.array(unit, { minLength: 11, maxLength: 11 }), open, open, open, open).map(([u, death, at, left, buyer]) => {
      const x = modeInputs(s);
      UNCERTAIN_KEYS.forEach((key, i) => {
        const { low, high } = s.inputs[key];
        x[key] = Math.min(high, low + u[i] * (high - low));
      });
      for (const key of ['buyPrice', 'sellPrice', 'days'] as const) x[key] = Math.round(x[key]);
      x.massDeath = death < s.massDeathPct / 100;
      x.massDeathAt = at;
      x.massDeathSurvival = (left * s.massDeathMaxSurvivalPct) / 100;
      x.buyerDefaults = buyer < s.buyerDefaultPct / 100;
      return x;
    }),
  }),
);

const expectSound = (s: Scenario, x: BatchInputs, o: BatchOutcome) => {
  for (const [key, value] of Object.entries(o)) {
    if (typeof value === 'number' && !Number.isFinite(value)) throw new Error(`${key} is ${value}`);
  }
  const money = ['capital', 'revenue', 'fee', 'deductible', 'disbursed', 'remuneration', 'topUp', 'overage', 'investor', 'farmer', 'platform', 'feedCost', 'utilCost', 'extraCost'] as const;
  for (const key of money) if (!Number.isSafeInteger(o[key])) throw new Error(`${key} is ${o[key]}`);
  expect(o.capital + o.revenue).toBe(o.capital + o.investor + o.remuneration + o.fee + o.disbursed + o.topUp);
  // Whatever the rules, the parties share what the crabs brought in minus what was really spent.
  const seedPayable = roundHalfAway((s.crabs * x.startWeightG * x.buyPrice * (1 + 8 * Number.EPSILON)) / 1000);
  expect(o.investor + o.farmer + o.fee).toBe(o.revenue - seedPayable - o.feedCost - o.utilCost - o.extraCost);
  expect(o.investor).toBeGreaterThanOrEqual(-o.capital);
  expect(Number.isInteger(o.alive) && o.alive >= 0 && o.alive <= s.crabs).toBe(true);
  expect(o.shortageCrabs).toBeGreaterThanOrEqual(0);
  expect(o.depleted).toBe(o.alive === 0);
  expect(o.depleted && o.liquidated).toBe(false);
  if (o.depleted) expect(o.revenue).toBe(0);
};

test('money balances and every number is sound in 5,000 random valid batches, limits included', () => {
  let depleted = 0;
  let liquidated = 0;
  fc.assert(
    fc.property(anyBatch, ({ s, x }) => {
      expect(validateScenario(s)).toEqual([]);
      const o = evaluate(s, x);
      expectSound(s, x, o);
      if (o.depleted) depleted++;
      if (o.liquidated) liquidated++;
    }),
    { numRuns: 5_000 },
  );
  // The property would be hollow if the rare paths never ran.
  expect(depleted).toBeGreaterThan(100);
  expect(liquidated).toBeGreaterThan(100);
});

const randomBatches = function* (s: Scenario, seed: number, n: number) {
  const rng = Rng.forBlock(seed, 0);
  const draws = new Float64Array(DRAW.COUNT);
  const sample = makeSampler(s);
  const x = modeInputs(s);
  for (let i = 0; i < n; i++) {
    drawBatch(rng, draws);
    sample(draws, x);
    yield x;
  }
};

test('evaluate agrees with settle() on pool, remuneration and distributable for 2,000 random batches', () => {
  const scenarios = [
    sampleScenario('meat'),
    roe({ massDeathPct: 40, rules: { liquidateAtPct: 50 } }),
    roe({ crabs: 37, rules: { platformFeePct: 2.35, baseSharePct: 17.5, midTierFactorPct: 33.3 } }),
    roe({ massDeathPct: 100, massDeathMaxSurvivalPct: 100, rules: { liquidateAtPct: 70, lowTierPct: 0 } }),
  ];
  scenarios.forEach((s, k) => {
    for (const x of randomBatches(s, 100 + k, 500)) {
      const o = evaluate(s, x);
      expectSound(s, x, o);
      const r = settle({
        actualRevenue: o.revenue,
        lockedStandardCost: o.deductible,
        operatorSharePct: o.remunerationPct,
        taxWithholdingPct: 0,
        platformFee: o.fee,
        shares: [{ investorId: 1, capital: o.capital }],
      });
      expect(r.revenuePool).toBe(o.revenue - o.fee - o.deductible);
      expect(o.remuneration).toBe(r.operatorRemuneration);
      expect(o.investor).toBe(r.lines[0].profitShare);
      expect(o.investor).toBe(Math.max(r.distributable, -o.capital));
    }
  });
});

test('trace ends with the same investor, farmer and platform values as evaluate', () => {
  const order = ['von', 'nuoi', 'ban', 'quyet-toan', 'moi-ben'];
  fc.assert(
    fc.property(anyBatch, ({ s, x }) => {
      const o = evaluate(s, x);
      const t = trace(s, x);
      expect(t.slice(-3).map((step) => step.value)).toEqual([o.investor, o.farmer, o.platform]);
      const groups = t.map((step) => order.indexOf(step.group));
      expect(groups).toEqual([...groups].sort((a, b) => a - b));
      expect(new Set(groups).size).toBe(5);
      expect(t.every((step) => step.label && step.formula && Number.isFinite(step.value))).toBe(true);
    }),
    { numRuns: 1_000 },
  );
});

// Reads a printed formula back and works it out. Formulas in words return null.
const workOut = (formula: string): number | null => {
  const text = formula.replace(/\b(con|kg|g|ngày)\b|đ/g, '').replaceAll('.', '').replaceAll(',', '.');
  if (/[^\d\s.+−×/%()]/.test(text)) return null;
  const js = text.replace(/([\d.]+)%/g, '($1/100)').replaceAll('−', '-').replaceAll('×', '*');
  return Number(new Function(`return ${js}`)());
};

test('every printed formula, worked out by hand, gives the printed value', () => {
  const cases: [Partial<BatchInputs>, ScenarioEdit][] = [
    [{}, { labourPerCrabDay: 100, equipmentPerCrabDay: 50, platformCostPerBatch: 1_000 }],
    [{ startWeightG: 230, buyerDefaults: true }, {}],
    [{ startWeightG: 210, survivalPct: 75 }, {}],
    [{ survivalPct: 20 }, {}],
    [event(0.7, 0.4), {}],
    [event(0.4, 0.5), { rules: { liquidateAtPct: 50 } }],
    [{ survivalPct: 50 }, { rules: { liquidateAtPct: 70 }, labourPerCrabDay: 100 }],
    [event(0.3, 0), {}],
    [event(0.6, 0), {}],
  ];
  let checked = 0;
  for (const [inputs, edit] of cases) {
    for (const { label, formula, value, unit: u } of steps(inputs, edit)) {
      const worked = workOut(formula);
      if (worked === null) continue;
      checked++;
      // Printed values are rounded: feed to 0.1 kg, money and crabs to whole numbers, days up.
      const tolerance = label.startsWith('Thức ăn dự toán') ? 50 : u === '%' ? 0.01 : 1;
      const shown = u === '%' ? worked * 100 : worked;
      expect(Math.abs(shown - value), `${label}: ${formula} = ${value}`).toBeLessThanOrEqual(tolerance);
    }
  }
  expect(checked).toBeGreaterThan(200);
});

test('no label or formula uses words the project avoids', () => {
  const text = steps().map((x) => `${x.label} ${x.formula}`).join(' ');
  expect(text).not.toMatch(/\bROI\b|lợi suất|cam kết|kỳ vọng/i);
});
