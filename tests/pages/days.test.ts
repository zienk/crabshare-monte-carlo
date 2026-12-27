import { describe, expect, test } from 'vitest';
import { defaultScenario } from '../../src/engine/defaults';
import { modeInputs } from '../../src/engine/draws';
import { runTimeline, trackOf } from '../../src/engine/timeline';
import type { BatchInputs } from '../../src/engine/types';
import { datesOf, dayStory, deathDay, headline } from '../../src/pages/days/words';

const s = { ...defaultScenario('roe') };
s.inputs = { ...s.inputs, days: { low: 24, mode: 24, high: 24 }, survivalPct: { low: 85, mode: 85, high: 85 } };
const batch = (edit: Partial<BatchInputs> = {}, scenario = s) => {
  const inputs = { ...modeInputs(scenario), ...edit };
  return { inputs, track: trackOf(scenario, inputs) };
};
const story = (at: number, edit: Partial<BatchInputs> = {}) => {
  const { inputs, track } = batch(edit);
  return dayStory(track, inputs, at);
};

describe('what happens on a day', () => {
  test('from stocking to settlement', () => {
    expect(story(0)).toMatch(/^Thả 100 con, trả .* tiền cua\./);
    expect(story(5)).toBe('Đang nuôi: còn 97 con, đã chết 3 con.');
    expect(story(12)).toBe('Giữa vụ: người nuôi nhận đợt 2. Còn 93 con.');
    expect(story(24)).toMatch(/^Thu hoạch 85 con, giao 30 con cho người đặt trước và thu /);
    expect(story(30)).toMatch(/^Đang bán: còn \d+ con trong hộp/);
    expect(story(38)).toMatch(/^Bán xong và quyết toán\. Bán được 85 con, cả lô (lỗ|lời) /);
    expect(story(45)).toMatch(/^Lô này xong từ ngày 38\./);
  });

  test('a buyer who breaks the order leaves every crab in its box', () => {
    expect(story(24, { buyerDefaults: true })).toBe('Thu hoạch 85 con, chưa bán được con nào.');
  });

  test('a mass death is told on its day', () => {
    const edit = { massDeath: true, massDeathAt: 0.4, massDeathSurvival: 0.5 };
    const { inputs, track } = batch(edit);
    expect(deathDay(track, inputs)).toBe(10); // 0.4 × 24 = 9.6
    expect(story(10, edit)).toMatch(/^Chết hàng loạt: chỉ trong ngày này mất \d+ con, còn 47 con\.$/);
    expect(story(9, edit)).toMatch(/^Đang nuôi/);
  });

  test('a batch without survivors', () => {
    const edit = { massDeath: true, massDeathAt: 0.3, massDeathSurvival: 0 };
    expect(story(8, edit)).toMatch(/^Cua đã chết hết\. Bán được 0 con, cả lô lỗ /);
    expect(datesOf(batch(edit).track)).toEqual([{ day: 8, name: 'Chết hết' }]);
  });

  test('a sale before harvest', () => {
    const early = { ...s, rules: { ...s.rules, liquidateAtPct: 70 as const } };
    const { track } = batch({ massDeath: true, massDeathAt: 0.25, massDeathSurvival: 0.5 }, early);
    expect(datesOf(track)[0].name).toBe('Bán sớm');
  });
});

describe('the large line', () => {
  const result = runTimeline(defaultScenario('roe'), 1, 1_000);
  test('says the money, the farmer and the time', () => {
    expect(headline('total', result).title).toMatch(/^Một lô phải bỏ ra [\d,.]+ triệu trước khi có tiền bán cua$/);
    expect(headline('investor', result).title).toMatch(/^Vốn của nhà đầu tư nằm trong lô khoảng \d+ ngày$/);
    expect(headline('farmer', result).lead).toMatch(/80% ngay ở đợt 1 thay vì 50%, còn .*trên 100 lô\.$/);
  });
  test('does not claim a shortage that is not there, nor a sale that never came', () => {
    const farmerShort = { share: 0, day: null, beforeMidPay: 0, withLargerFirst: 0 };
    const facts = { ...result.facts, farmerShort, firstMoneyDay: null };
    expect(headline('farmer', { runs: 1_000, facts }).title).toBe('Người nuôi đủ tiền mặt cho tới khi nhận đợt 2');
    expect(headline('total', { runs: 1_000, facts }).lead).toContain('Không lô nào bán được cua');
  });
});
