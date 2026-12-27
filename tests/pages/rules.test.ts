import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { assembleCompare, compareBlock, sweepPoint, sweepValues, type CompareResult, type PairedParty, type SweepKey, type SweepPoint } from '../../src/engine/analysis';
import { INPUT_META, RULE_META } from '../../src/engine/defaults';
import type { Party } from '../../src/engine/simulate';
import type { Rules, Scenario } from '../../src/engine/types';
import { allowancePerCrabDay, averageOf, neededLevel } from '../../src/engine/viability';
import { QUICK_SETS, realNorm, ruleSetOf, sameRuleSet, withRuleSet } from '../../src/pages/rules/quickSets';
import { changeOf, compareSummary } from '../../src/pages/rules/summary';
import { sweepText } from '../../src/pages/rules/sweepText';
import { validateRuleSet } from '../../src/state/state';
import { sampleScenario } from '../engine/sample';

const meat = sampleScenario('meat');
const roe = sampleScenario('roe');
const withRules = (s: Scenario, rules: Partial<Rules>): Scenario => ({ ...s, rules: { ...s.rules, ...rules } });
const quick = (s: Scenario, id: string) => withRuleSet(s, QUICK_SETS.find((set) => set.id === id)!.of(s));

const summaryOf = (loss: number) => ({ loss, se: 0, mean: 0, seMean: 0, p5: 0, p25: 0, p50: 0, p75: 0, p95: 0, cvar5: 0 });
const paired = (meanDiff: number, { seDiff = 100, loss = 0.2, touched = 0.4 } = {}): PairedParty => ({
  a: summaryOf(0.2),
  b: summaryOf(loss),
  meanDiff,
  seDiff,
  better: meanDiff > 0 ? touched : 0,
  worse: meanDiff < 0 ? touched : 0,
});
const NONE = paired(0, { seDiff: 0 });
function resultOf(parties: Partial<Record<Party, PairedParty>>, total = { meanDiff: 0, seDiff: 0 }): CompareResult {
  return { runs: 100_000, parties: { investor: NONE, farmer: NONE, platform: NONE, ...parties }, total, shortageA: 0.04, shortageB: 0.04 };
}
const fee5 = withRules(meat, { platformFeePct: 5 });
const share30 = withRules(meat, { baseSharePct: 30 });

describe('who gains and who pays', () => {
  test('a difference counts only beyond two standard errors', () => {
    expect(changeOf(paired(201))).toBe('gain');
    expect(changeOf(paired(-201))).toBe('lose');
    expect(changeOf(paired(200))).toBe('unclear');
    expect(changeOf(paired(-200))).toBe('unclear');
    expect(changeOf(NONE)).toBe('same');
  });

  test('batches that differ with a mean of 0 are unclear, not equal', () => {
    expect(changeOf({ ...paired(0), better: 0.1, worse: 0.1 })).toBe('unclear');
  });

  test('equal sets say so and explain what to do', () => {
    const { title, sentence, notes } = compareSummary(meat, structuredClone(meat), resultOf({}));
    expect(title).toBe('Hai bộ quy tắc đang giống nhau');
    expect(sentence).toMatch(/^Chọn một cách thử nhanh/);
    expect(notes).toEqual([]);
  });

  test('different rules with the same results are not called equal rules', () => {
    const { title, sentence, changes } = compareSummary(meat, fee5, resultOf({}));
    expect(title).toBe('Hai bộ cho kết quả như nhau');
    expect(sentence).toBe('Quy tắc vừa đổi không làm lô nào ra kết quả khác.');
    expect(changes).toBe('Bộ B đổi phí nền tảng từ 2% thành 5%.');
  });

  test('a gain for one side names the side that pays', () => {
    const r = resultOf({ investor: paired(-1_100_000), farmer: paired(1_200_000) });
    const { title, sentence } = compareSummary(meat, share30, r);
    expect(title).toBe('Người nuôi được lợi, nhà đầu tư chịu thiệt');
    expect(sentence).toBe('Đổi sang B: người nuôi được thêm trung bình 1,2 triệu mỗi lô, nhà đầu tư mất trung bình 1,1 triệu, CrabShare không đổi.');
  });

  test('a gain for CrabShare that both others pay for', () => {
    const r = resultOf({ investor: paired(-170_704), farmer: paired(-14_902), platform: paired(185_605) });
    const { title, sentence } = compareSummary(meat, fee5, r);
    expect(title).toBe('CrabShare được lợi, nhà đầu tư và người nuôi chịu thiệt');
    expect(sentence).toBe('Đổi sang B: CrabShare được thêm trung bình 186.000 đ mỗi lô, nhà đầu tư mất trung bình 171.000 đ, người nuôi mất trung bình 14.900 đ.');
  });

  test('a gain for both', () => {
    const { title } = compareSummary(meat, fee5, resultOf({ investor: paired(5_000), farmer: paired(9_000) }));
    expect(title).toBe('Nhà đầu tư và người nuôi cùng được lợi');
  });

  test('a loss for both, and for all three', () => {
    const both = { investor: paired(-5_000), farmer: paired(-9_000) };
    expect(compareSummary(meat, fee5, resultOf(both)).title).toBe('Nhà đầu tư và người nuôi cùng chịu thiệt');
    expect(compareSummary(meat, fee5, resultOf({ ...both, platform: paired(-700) })).title).toBe('Cả ba bên cùng chịu thiệt');
  });

  test('one side alone', () => {
    expect(compareSummary(meat, fee5, resultOf({ farmer: paired(9_000) })).title).toBe('Người nuôi được lợi');
    expect(compareSummary(meat, fee5, resultOf({ farmer: paired(-9_000) })).title).toBe('Người nuôi chịu thiệt');
  });

  test('differences too small to tell from chance', () => {
    const small = compareSummary(meat, fee5, resultOf({ investor: paired(-90), farmer: paired(120), platform: paired(3) }));
    expect(small.title).toBe('Chưa thấy khác biệt rõ');
    expect(small.sentence).toBe('Đổi sang B: chênh lệch của cả ba bên quá nhỏ, chưa phân biệt được với may rủi.');

    const one = compareSummary(meat, fee5, resultOf({ investor: paired(-90), farmer: paired(35_655) }));
    expect(one.title).toBe('Người nuôi được lợi');
    expect(one.sentence).toBe(
      'Đổi sang B: người nuôi được thêm trung bình 35.700 đ mỗi lô, CrabShare không đổi. Chênh lệch của nhà đầu tư quá nhỏ, chưa phân biệt được với may rủi.',
    );
  });

  test('a side that gains but still loses in most batches is not shown as safe', () => {
    const r = resultOf({ investor: paired(-838_185, { loss: 0.81 }), farmer: paired(838_185, { loss: 0.983 }) });
    expect(compareSummary(meat, fee5, r).sentence).toMatch(/CrabShare không đổi\. Dù được thêm, người nuôi vẫn lỗ ở 98 trên 100 lô\.$/);
    const two = resultOf({ investor: paired(1_000, { loss: 0.54 }), farmer: paired(1_000, { loss: 0.999 }) });
    expect(compareSummary(meat, fee5, two).sentence).toMatch(/Dù được thêm, nhà đầu tư vẫn lỗ ở 54 trên 100 lô và người nuôi vẫn lỗ ở hơn 99 trên 100 lô\.$/);
  });

  test('says which rules B changes', () => {
    const b = { ...withRules(meat, { feedPricePerKg: 40_000, liquidateAtPct: 50 }), preorderPct: 0 };
    const { changes } = compareSummary(meat, b, resultOf({ farmer: paired(9_000) }));
    expect(changes).toBe('Bộ B đổi giá thức ăn dự toán từ 35.000 đ thành 40.000 đ, mốc dừng nuôi sớm từ không có thành 50% và phần đặt trước từ 30% thành 0%.');
  });

  test('compares what the farmer is paid with what the farmer spends, when that rule changes', () => {
    const r = resultOf({ farmer: paired(9_000) });
    expect(compareSummary(meat, quick(meat, 'norm'), r).notes).toContain(
      'Mỗi con mỗi ngày, hệ thống trả 704 đ tiền thức ăn và điện nước ở bộ A, 965 đ ở bộ B. Thực tế hai khoản này tốn trung bình 965 đ.',
    );
    expect(compareSummary(meat, fee5, r).notes.join()).not.toContain('Thực tế');
  });

  test('pre-order buyers who get fewer crabs are mentioned when that changes', () => {
    const r = { ...resultOf({ farmer: paired(9_000) }), shortageB: 0.004 };
    expect(compareSummary(meat, fee5, r).notes).toContain('Lô thiếu cua giao cho người đặt trước: 4 trên 100 ở bộ A, chưa tới 1 trên 100 ở bộ B.');
    expect(compareSummary(meat, fee5, { ...r, shortageB: 0.04 }).notes.join()).not.toContain('đặt trước');
  });

  describe('the three parties added up', () => {
    const farmer = { farmer: paired(9_000) };

    test('money that only changes hands', () => {
      expect(compareSummary(meat, fee5, resultOf(farmer)).notes).toContain('Cộng cả ba bên thì không đổi: tiền chỉ chuyển từ bên này sang bên kia.');
    });

    test('a rule that changes what the batch earns or costs', () => {
      const r = resultOf(farmer, { meanDiff: -352_705, seDiff: 900 });
      expect(compareSummary(meat, { ...meat, preorderPct: 0 }, r).notes).toContain(
        'Cộng cả ba bên thì mỗi lô mất trung bình 353.000 đ, vì đổi phần đặt trước làm đổi cả tiền thu và chi của lô.',
      );
      const up = resultOf(farmer, { meanDiff: 34_162, seDiff: 900 });
      expect(compareSummary(meat, withRules(meat, { liquidateAtPct: 50, platformFeePct: 5 }), up).notes).toContain(
        'Cộng cả ba bên thì mỗi lô được thêm trung bình 34.200 đ, vì đổi mốc dừng nuôi sớm làm đổi cả tiền thu và chi của lô.',
      );
    });

    test('several rules that can change the total are not all blamed for it', () => {
      const b = { ...withRules(meat, { depositPct: 60, liquidateAtPct: 50 }), preorderPct: 0 };
      const r = resultOf(farmer, { meanDiff: -352_705, seDiff: 900 });
      expect(compareSummary(meat, b, r).notes.at(-1)).toMatch(/, vì trong các thay đổi có .+ và .+, là những quy tắc có thể làm đổi cả tiền thu và chi của lô\.$/);
    });

    test('a total that is too small to tell from chance', () => {
      const r = resultOf(farmer, { meanDiff: -100, seDiff: 90 });
      expect(compareSummary(meat, withRules(meat, { liquidateAtPct: 30 }), r).notes).toContain(
        'Cộng cả ba bên thì chênh lệch quá nhỏ, chưa phân biệt được với may rủi.',
      );
    });
  });

  test('real runs: every rule that changes the total is named as the cause', () => {
    const changes: [Partial<Rules> | 'preorder', boolean][] = [
      [{ platformFeePct: 5 }, false],
      [{ baseSharePct: 30 }, false],
      [{ survivalThresholdPct: 75 }, false],
      [{ lowTierPct: 60 }, false],
      [{ midTierFactorPct: 80 }, false],
      [{ feedPctPerDay: 6 }, false],
      [{ feedPricePerKg: 50_000 }, false],
      [{ utilPerCrabDay: 900 }, false],
      [{ grade2DiscountPct: 30 }, true],
      [{ depositPct: 60 }, true],
      [{ liquidateAtPct: 70 }, true],
      ['preorder', true],
    ];
    for (const [change, moves] of changes) {
      const b = change === 'preorder' ? { ...roe, preorderPct: 0 } : withRules(roe, change);
      const r = assembleCompare([compareBlock(roe, b, 1, 0, 10_000)]);
      expect([change, r.total.meanDiff !== 0]).toEqual([change, moves]);
      const last = compareSummary(roe, b, r).notes.find((note) => note.startsWith('Cộng cả ba bên'))!;
      expect([change, /không đổi/.test(last)]).toEqual([change, !moves]);
      expect(last).not.toMatch(/đổi\s+làm/);
    }
  });
});

describe('quick sets', () => {
  test('each changes one thing of the rules in force', () => {
    const own = withRules({ ...meat, preorderPct: 10 }, { grade2DiscountPct: 12 });
    const changed = Object.fromEntries(QUICK_SETS.map((set) => [set.id, set.of(own)]));
    expect(changed.share).toEqual({ rules: { ...own.rules, baseSharePct: 30 }, preorderPct: 10 });
    expect(changed.fee).toEqual({ rules: { ...own.rules, platformFeePct: 5 }, preorderPct: 10 });
    expect(changed.stop).toEqual({ rules: { ...own.rules, liquidateAtPct: 50 }, preorderPct: 10 });
    expect(changed.noPreorder).toEqual({ rules: own.rules, preorderPct: 0 });
    expect(changed.norm).toEqual({ rules: { ...own.rules, feedPricePerKg: 40_000, utilPerCrabDay: 560 }, preorderPct: 10 });
  });

  test('sets are the same only when every rule is', () => {
    expect(sameRuleSet(ruleSetOf(meat), ruleSetOf(roe))).toBe(true);
    for (const key of Object.keys(meat.rules) as (keyof Rules)[]) {
      expect(sameRuleSet(ruleSetOf(meat), ruleSetOf(withRules(meat, { [key]: 30 })))).toBe(false);
    }
    expect(sameRuleSet(ruleSetOf(meat), { ...ruleSetOf(meat), preorderPct: 0 })).toBe(false);
  });

  const averageCost = (s: Scenario) => averageOf(s.inputs.feedActual, s.shape) + averageOf(s.inputs.utilActual, s.shape);

  test('the norm close to reality pays the average cost that the engine reports', () => {
    for (const s of [meat, roe, { ...roe, shape: 'triangular' as const }]) {
      const { average } = neededLevel(s, 'runningCost', 1, 1);
      expect(averageCost(s)).toBe(average);
      expect(allowancePerCrabDay(withRules(s, realNorm(s)))).toBeCloseTo(average, 0);
    }
  });

  test('the norm stays inside the limits of its fields and reaches the cost whenever they allow it', () => {
    const cost = (max: number) => fc.array(fc.integer({ min: 0, max }), { minLength: 3, maxLength: 3 }).map((x) => x.sort((a, b) => a - b));
    const highest = (s: Scenario) => allowancePerCrabDay(withRules(s, { feedPricePerKg: RULE_META.feedPricePerKg.max, utilPerCrabDay: RULE_META.utilPerCrabDay.max }));
    fc.assert(
      fc.property(cost(INPUT_META.meat.feedActual.max), cost(12_000), fc.constantFrom(0, 0.1, 4.5, 15), ([a, b, c], [d, e, f], feedPctPerDay) => {
        const s = withRules({ ...meat, inputs: { ...meat.inputs, feedActual: { low: a, mode: b, high: c }, utilActual: { low: d, mode: e, high: f } } }, { feedPctPerDay });
        const rules = { ...s.rules, ...realNorm(s) };
        expect(validateRuleSet({ rules, preorderPct: 30 })).toEqual([]);
        const target = Math.min(averageCost(s), highest(s));
        // The price moves in steps of 1,000 đ/kg; only where utilities are at their limit can that show.
        const step = allowancePerCrabDay({ ...s, rules: { ...s.rules, feedPricePerKg: 1_000, utilPerCrabDay: 0 } });
        expect(Math.abs(allowancePerCrabDay({ ...s, rules }) - target)).toBeLessThanOrEqual(Math.max(0.5, step) + 1e-6);
      }),
    );
  });
});

describe('one number step by step', () => {
  const sweep = (s: Scenario, key: SweepKey): SweepPoint[] => sweepValues(s, key).map((x) => sweepPoint(s, key, x, 1, 2_000));
  const point = (x: number, loss: number, investor: number, farmer: number): SweepPoint => ({
    x,
    loss: { investor: loss, farmer: 1, platform: 0 },
    median: { investor, farmer, platform: 0 },
    mean: { investor, farmer, platform: 0 },
  });

  test('tells the loss count and both medians at the ends', () => {
    const points = [point(0, 0.495, 10_000, -2_015_000), point(5, 0.61, 0, 0), point(10, 0.73, -615_000, -2_061_000)];
    expect(sweepText(meat, 'platformFeePct', points)).toEqual({
      fixed: false,
      text: 'Phí nền tảng từ 0% tới 10%: số lô lỗ của nhà đầu tư đi từ 50 tới 73 trên 100. Mức giữa của nhà đầu tư đi từ +10.000 đ tới −615.000 đ, của người nuôi đi từ −2,02 triệu tới −2,06 triệu.',
    });
  });

  test('a median that stays put is not said to move', () => {
    const points = [point(0, 0.5, -112_594, -1), point(5, 0.5, -112_594, -2_000), point(10, 0.5, -112_594, -3_000)];
    expect(sweepText(meat, 'baseSharePct', points).text).toContain('Mức giữa của nhà đầu tư giữ ở −113.000 đ, của người nuôi đi từ −1 đ tới −3.000 đ.');
  });

  test('a fixed input is explained instead of drawn', () => {
    const s = { ...meat, inputs: { ...meat.inputs, sellPrice: { low: 330_000, mode: 330_000, high: 330_000 } } };
    const { fixed, text } = sweepText(s, 'sellPrice', sweep(s, 'sellPrice'));
    expect(fixed).toBe(true);
    expect(text).toBe('Giá bán chào đang cố định ở 330.000 đ/kg, nên không có mức nào khác để thử.');
  });

  test.each([['baseSharePct'], ['survivalThresholdPct']] as [SweepKey][])('%s never turns a gain into a loss, and the text says why', (key) => {
    for (const s of [meat, roe]) {
      const points = sweep(s, key);
      expect(new Set(points.map((p) => p.loss.investor)).size).toBe(1);
      expect(sweepText(s, key, points).text).toMatch(/nhà đầu tư lỗ ở \d+ trên 100 lô ở cả 11 mức, vì quy tắc này chỉ chia phần lời\. Mức giữa/);
    }
  });

  test('a rule that changes nothing at all', () => {
    // One crab: no share of it can be reserved, so the pre-order share is without effect.
    const s = { ...meat, crabs: 1 };
    const { fixed, text } = sweepText(s, 'preorderPct', sweep(s, 'preorderPct'));
    expect(fixed).toBe(false);
    expect(text).toBe('Phần đặt trước từ 0% tới 50%: kết quả của nhà đầu tư và người nuôi như nhau ở cả 11 mức.');
  });
});
