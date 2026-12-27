import { describe, expect, test } from 'vitest';
import check from '../../fixtures/python-check.json';
import { defaultScenario } from '../../src/engine/defaults';
import type { ProductId } from '../../src/engine/types';
import { neededLevel } from '../../src/engine/viability';
import { assumptionCsv, assumptionGroups, countKinds, RULES_COMMIT, valueText } from '../../src/pages/assumptions/rows';
import { CHANGE, ROE_BUY_LIMIT } from '../../src/pages/assumptions/WeakPoints';
import { defaultState } from '../../src/state/state';

const { plan } = defaultState();
const rowsOf = (...args: Parameters<typeof assumptionGroups>) => assumptionGroups(...args).flatMap(({ rows }) => rows);

describe.each<ProductId>(['meat', 'roe'])('%s', (product) => {
  const usual = defaultScenario(product);

  test('every number of the scenario and of the plan has exactly one row', () => {
    const { product: _, inputs, rules, ...single } = usual;
    const expected = [inputs, rules, single, plan].flatMap(Object.keys);
    expect(rowsOf(usual, plan).map(({ key }) => key).toSorted()).toEqual(expected.toSorted());
  });

  test('the defaults are not marked as changed, and the kinds add up to all rows', () => {
    const count = countKinds(assumptionGroups(usual, plan));
    const source = product === 'meat' ? 5 : 4;
    expect(count).toEqual({ source, partial: 9 - source, assumption: 19, system: 10, edited: 0 });
  });

  test('the results that the page writes are those of the present defaults', () => {
    for (const party of ['investor', 'farmer'] as const) {
      const off = check.scenarios[`${product}-default`][party].mean / 1e6 - CHANGE[product][party][1];
      expect(Math.abs(off)).toBeLessThan(0.015);
    }
  });

  test('rows called sourced have a link, and all links are web addresses', () => {
    for (const { key, meta } of rowsOf(usual, plan)) {
      if (meta.provenance === 'source' || meta.provenance === 'partial') expect(meta.sources.length, key).toBeGreaterThan(0);
      for (const { url } of meta.sources) expect(url).toMatch(/^https:\/\//);
    }
  });
});

test('a changed number is "edited" and is no longer counted with its source', () => {
  const s = defaultScenario('meat');
  s.inputs.sellPrice.high = 560_000;
  s.massDeathPct = 7;
  s.labourPerCrabDay = null;
  s.shape = 'triangular';
  const groups = assumptionGroups(s, { ...plan, roeShare: 0.55 });
  const edited = groups.flatMap(({ rows }) => rows).filter(({ kind }) => kind === 'edited');
  expect(edited.map(({ key, value, usual }) => [key, valueText(value), valueText(usual)])).toEqual([
    ['sellPrice', '160.000 / 270.000 / 560.000', '160.000 / 270.000 / 550.000'],
    ['labourPerCrabDay', 'chưa tính', '400'],
    ['shape', 'rải rộng hơn', 'dồn về giữa'],
    ['massDeathPct', '7', '5'],
    ['roeShare', '55', '50'],
  ]);
  expect(countKinds(groups)).toEqual({ source: 4, partial: 3, assumption: 16, system: 10, edited: 5 });
});

test('the commit of the rules is read from the engine', () => {
  expect(RULES_COMMIT).toMatch(/^[0-9a-f]{8}$/);
});

test('the file holds every row with its three levels, its default and its sources', () => {
  const s = defaultScenario('roe');
  s.inputs.sellPrice.mode = 500_000;
  const cells = assumptionCsv(s, assumptionGroups(s, plan), 100_000, 1);
  const header = cells.findIndex(([first]) => first === 'Nhóm');
  const body = cells.slice(header + 1);
  expect(body).toHaveLength(38);
  expect(body.every((row) => row.length === cells[header].length)).toBe(true);
  const price = body.find(([, name]) => name === 'Giá bán chào')!;
  expect(price.slice(2, 9)).toEqual(['đ/kg', 280_000, 500_000, 900_000, 'Đã sửa', '280.000 / 550.000 / 900.000', 'Có nguồn']);
  expect(price.at(-1)).toContain('https://tuoitre.vn/');
  expect(body.find(([, name]) => name === 'Chi phí CrabShare cho mỗi lô')!.slice(3, 6)).toEqual(['', 'chưa tính', '']);
});

test('the buying price at which roe crab stops paying is the one the page writes', () => {
  const { needed } = neededLevel(defaultScenario('roe'), 'buyPrice', 1, 20_000);
  expect(Math.abs(needed! - ROE_BUY_LIMIT)).toBeLessThan(2_500);
});
