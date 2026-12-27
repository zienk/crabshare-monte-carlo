import { describe, expect, test } from 'vitest';
import { exportScenario, importScenario, toCsv } from '../../src/state/files';
import { defaultState, type AppState } from '../../src/state/state';

/** The exported default state with one change made in the file itself. */
function tampered(edit: (file: any) => void): string {
  const file = JSON.parse(exportScenario(defaultState()));
  edit(file);
  return JSON.stringify(file);
}
const refusal = (text: string) => {
  const result = importScenario(text);
  expect(result.ok).toBe(false);
  return result.ok ? '' : result.message;
};

describe('export and import', () => {
  test('gives an equal state back', () => {
    const base = defaultState();
    const edited: AppState = {
      ...base,
      active: 'meat',
      scenarios: {
        ...base.scenarios,
        meat: {
          ...base.scenarios.meat,
          inputs: { ...base.scenarios.meat.inputs, sellPrice: { low: 240_000, mode: 350_000, high: 510_000 } },
          labourPerCrabDay: null,
          platformCostPerBatch: 120_000,
          corrMarketDiscount: -0.35,
          shape: 'triangular',
        },
      },
      ruleB: { rules: { ...base.ruleB.rules, liquidateAtPct: 50, baseSharePct: 30 }, preorderPct: 45 },
      plan: { ...base.plan, roeShare: 0.25 },
      seed: 7,
      runs: 1_000_000,
    };
    expect(importScenario(exportScenario(edited))).toEqual({ ok: true, state: edited });
  });

  test('drops keys it does not know', () => {
    const result = importScenario(tampered((file) => {
      file.state.note = 'x';
      file.state.scenarios.roe.rules.extra = 1;
    }));
    expect(result).toEqual({ ok: true, state: defaultState() });
  });
});

test('the rules in force are those of the app, whatever a file says', () => {
  const result = importScenario(tampered((file) => (file.state.scenarios.meat.rules.platformFeePct = 9)));
  expect(result).toEqual({ ok: true, state: defaultState() });
});

describe('import refuses, with a reason in Vietnamese,', () => {
  test.each(['', 'abc', '{"app":', '[]', 'null', '5', '{}', '{"app":"other","version":1,"state":{}}'])('a file that is not a scenario: %s', (text) => {
    expect(refusal(text)).toMatch(/không phải.*kịch bản/i);
  });

  test.each([0, 2, '1', null])('version %s', (version) => {
    expect(refusal(tampered((file) => (file.version = version)))).toMatch(/phiên bản/);
  });

  test('a missing field, named in words', () => {
    const message = refusal(tampered((file) => delete file.state.scenarios.roe.inputs.sellPrice));
    expect(message).toContain('Giá bán chào');
    expect(message).toContain('cua gạch');
  });

  test.each<[string, (file: any) => void, string]>([
    ['the state', (f) => delete f.state, 'Tệp thiếu phần kịch bản.'],
    ['the scenarios', (f) => delete f.state.scenarios, 'Tệp thiếu “Kịch bản”.'],
    ['one crab type', (f) => delete f.state.scenarios.roe, 'Tệp thiếu “Kịch bản” của cua gạch.'],
    ['rule set B', (f) => delete f.state.ruleB, 'Tệp thiếu “Bộ quy tắc B”.'],
    ['the rules of B', (f) => delete f.state.ruleB.rules, 'Tệp thiếu “Quy tắc” của bộ quy tắc B.'],
    ['the plan', (f) => delete f.state.plan, 'Tệp thiếu “Cả nền tảng”.'],
  ])('a file without %s', (_, edit, message) => {
    expect(refusal(tampered(edit))).toBe(message);
  });

  test.each<[string, (state: any) => void]>([
    ['a missing level', (s) => delete s.scenarios.meat.inputs.days.mode],
    ['text in place of a number', (s) => (s.scenarios.meat.crabs = '100')],
    ['null where a number is needed', (s) => (s.scenarios.meat.crabs = null)],
    ['text where a number or null is allowed', (s) => (s.scenarios.meat.labourPerCrabDay = 'x')],
    ['a list in place of a group', (s) => (s.scenarios.meat.rules = [])],
    ['no scenarios', (s) => delete s.scenarios],
    ['no rule set B', (s) => delete s.ruleB],
    ['no plan', (s) => (s.plan = null)],
    ['a product that does not exist', (s) => (s.scenarios.roe.product = 'soft')],
    ['a product in the wrong place', (s) => (s.scenarios.roe.product = 'meat')],
    ['an active product that does not exist', (s) => (s.active = 'soft')],
    ['an active product from the prototype', (s) => (s.active = 'toString')],
    ['a shape that does not exist', (s) => (s.scenarios.roe.shape = 'normal')],
    ['a liquidation mark that does not exist', (s) => (s.ruleB.rules.liquidateAtPct = 40)],
    ['a price out of range', (s) => (s.scenarios.roe.inputs.sellPrice.high = 9e9)],
    ['levels in the wrong order', (s) => (s.scenarios.roe.inputs.sellPrice.low = 700_000)],
    ['a rule of B out of range', (s) => (s.ruleB.rules.platformFeePct = 90)],
    ['a pre-order share of B out of range', (s) => (s.ruleB.preorderPct = 101)],
    ['no batches a month', (s) => (s.plan.batchesPerMonth = 0)],
    ['half a batch a month', (s) => (s.plan.batchesPerMonth = 2.5)],
    ['a share above 1', (s) => (s.plan.roeShare = 50)],
    ['a negative seed', (s) => (s.seed = -1)],
    ['a seed that is not whole', (s) => (s.seed = 1.5)],
    ['a number of runs that is not offered', (s) => (s.runs = 5)],
  ])('%s', (_, edit) => {
    const message = refusal(tampered((file) => edit(file.state)));
    expect(message).toMatch(/^Tệp/);
    expect(message).not.toMatch(/undefined|NaN|null|\[object/);
  });

  test('the message names the field and the limits', () => {
    const message = refusal(tampered((file) => (file.state.scenarios.meat.inputs.survivalPct.high = 150)));
    expect(message).toContain('Tỷ lệ sống');
    expect(message).toContain('cua thịt');
    expect(message).toContain('từ 0 đến 100');
  });
});

describe('toCsv', () => {
  test('is separated by semicolons, with decimal commas and a byte order mark', () => {
    expect(toCsv([['Tên', 'Mức'], ['Phí', 2.5], ['Lỗ', -1_050_000]])).toBe('\uFEFFTên;Mức\r\nPhí;2,5\r\nLỗ;-1050000\r\n');
  });

  test('quotes text that holds a separator, a quote or a new line', () => {
    expect(toCsv([['a;b', 'nói "có"', 'x\ny', 'a, b']])).toBe('\uFEFF"a;b";"nói ""có""";"x\ny";a, b\r\n');
  });

  test('leaves the cell empty for a number that does not exist', () => {
    expect(toCsv([['x', Number.NaN, Infinity]])).toBe('\uFEFFx;;\r\n');
  });
});
