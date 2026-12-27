import { describe, expect, test } from 'vitest';
import check from '../../fixtures/python-check.json';
import { defaultScenario } from '../../src/engine/defaults';
import type { ProductId } from '../../src/engine/types';
import { assumptionCsv, assumptionGroups, countKinds, RULES_COMMIT, valueText } from '../../src/pages/assumptions/rows';
import { FARMER_LOSS } from '../../src/pages/assumptions/WeakPoints';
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
    expect(count).toEqual({ source: 5, partial: 4, assumption: 19, system: 10, edited: 0 });
  });

  test('the loss of the farmer that the page writes is that of the present defaults', () => {
    const written = Number(FARMER_LOSS[product][1].replace(',', '.'));
    expect(-check.scenarios[`${product}-default`].farmer.mean / 1e6).toBeCloseTo(written, 2);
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
  s.inputs.sellPrice.high = 510_000;
  s.massDeathPct = 7;
  s.labourPerCrabDay = null;
  s.shape = 'triangular';
  const groups = assumptionGroups(s, { ...plan, roeShare: 0.55 });
  const edited = groups.flatMap(({ rows }) => rows).filter(({ kind }) => kind === 'edited');
  expect(edited.map(({ key, value, usual }) => [key, valueText(value), valueText(usual)])).toEqual([
    ['sellPrice', '230.000 / 330.000 / 510.000', '230.000 / 330.000 / 500.000'],
    ['labourPerCrabDay', 'chưa tính', '330'],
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
  expect(price.slice(2, 9)).toEqual(['đ/kg', 350_000, 500_000, 850_000, 'Đã sửa', '350.000 / 600.000 / 850.000', 'Có nguồn']);
  expect(price.at(-1)).toContain('https://thanhnien.vn/');
  expect(body.find(([, name]) => name === 'Chi phí CrabShare cho mỗi lô')!.slice(3, 6)).toEqual(['', 'chưa tính', '']);
});
