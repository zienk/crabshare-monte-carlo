import { describe, expect, test } from 'vitest';
import { modeInputs } from '../../src/engine/draws';
import { runTimeline, trackOf } from '../../src/engine/timeline';
import type { BatchInputs } from '../../src/engine/types';
import { datesOf, dayStory, deathDay, headline } from '../../src/pages/days/words';
import { sampleScenario } from '../engine/sample';

const s = { ...sampleScenario('roe') };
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
    expect(story(5)).toBe('Đang nuôi: còn 94 con, đã chết 6 con.');
    expect(story(12)).toBe('Giữa vụ: người nuôi nhận đợt 2. Còn 89 con.');
    expect(story(24)).toMatch(/^Thu hoạch 85 con, giao 30 con cho người đặt trước và thu /);
    expect(story(30)).toMatch(/^Đang bán: còn \d+ con trong hộp/);
    expect(story(38)).toMatch(/^Bán xong và quyết toán\. Bán được 85 con, cả lô (lỗ|lời) /);
    expect(story(45)).toMatch(/^Lô này xong từ ngày 38\./);
  });

  test('a buyer who breaks the order leaves every crab in its box', () => {
    expect(story(24, { buyerDefaults: true })).toMatch(/^Thu hoạch 85 con\. Người đặt trước bỏ đơn, lô giữ [\d.]+.đ tiền cọc\.$/);
    const noOrders = { ...s, preorderPct: 0 };
    const { inputs, track } = batch({}, noOrders);
    expect(dayStory(track, inputs, 24)).toBe('Thu hoạch 85 con, chưa bán được con nào.');
  });

  test('a mass death is told on its day', () => {
    const edit = { massDeath: true, massDeathAt: 0.4, massDeathSurvival: 0.5 };
    const { inputs, track } = batch(edit);
    expect(deathDay(track, inputs)).toBe(10); // 0.4 × 24 = 9.6
    expect(story(10, edit)).toMatch(/^Chết hàng loạt: chỉ trong ngày này mất \d+ con, còn 45 con\.$/);
    expect(story(9, edit)).toMatch(/^Đang nuôi/);
  });

  test('a mass death on the last farming day is told at harvest', () => {
    expect(story(24, { massDeath: true, massDeathAt: 0.99, massDeathSurvival: 0.5 })).toMatch(/^Chết hàng loạt ngay ngày cuối, mất \d+ con\. Thu hoạch 43 con, giao 30 con/);
  });

  test('when every crab is sold the batch waits for its settlement', () => {
    const { inputs, track } = batch({ survivalPct: 20, grade2Pct: 0 });
    expect(track.waiting[25]).toBe(0);
    expect(dayStory(track, inputs, 25)).toBe('Đã bán hết 20 con, chờ quyết toán.');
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
  const result = runTimeline(sampleScenario('roe'), 1, 1_000);
  test('says the money, the farmer and the time', () => {
    expect(headline('total', result).title).toMatch(/^Một lô phải bỏ ra [\d,.]+ triệu trước khi có tiền bán cua$/);
    expect(headline('investor', result).title).toMatch(/^Vốn của nhà đầu tư nằm trong lô khoảng \d+ ngày$/);
    const farmer = headline('farmer', result);
    expect(farmer.title).toMatch(/^\d+ trên 100 lô, người nuôi hết tiền mặt trước ngày quyết toán$/);
    expect(farmer.lead).toMatch(/Chuyển 80% ngay ở đợt 1 thay vì 50% thì tính cả vụ vẫn còn \d+ trên 100 lô/);
  });
  test('does not claim a shortage that is not there, nor a sale that never came', () => {
    const farmerShort = { share: 0, day: null, beforeMidPay: 0, withLargerFirst: 0 };
    const facts = { ...result.facts, farmerShort, firstMoneyDay: null };
    expect(headline('farmer', { runs: 1_000, facts }).title).toBe('Người nuôi đủ tiền mặt cho tới ngày quyết toán');
    expect(headline('total', { runs: 1_000, facts }).lead).toContain('Không lô nào bán được cua');
  });
});
