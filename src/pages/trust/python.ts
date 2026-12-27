// The results of the independent Python program against ours, with the limits of tests/engine/python-check.test.ts.
import fixture from '../../../fixtures/python-check.json';
import type { LotResult } from '../../engine/analysis';
import { defaultScenario } from '../../engine/defaults';
import { PARTIES, type Party } from '../../engine/simulate';
import { shareBelow } from '../../engine/stats';
import type { Scenario } from '../../engine/types';

export const PYTHON_RUNS = fixture.runs;
export const PYTHON_SEED = 1;
export const PYTHON_DATE = new Date(fixture.generatedAt).toLocaleDateString('vi-VN');
export type PythonCase = keyof typeof fixture.scenarios;

const roe = defaultScenario('roe');
const meat = defaultScenario('meat');

/** Always the default numbers: the Python results were worked out with those. */
export const PYTHON_CASES: { key: PythonCase; name: string; term?: string; scenario: Scenario }[] = [
  { key: 'meat-default', name: 'Cua thịt', scenario: meat },
  { key: 'roe-default', name: 'Cua gạch', scenario: roe },
  { key: 'roe-liquidate50', name: 'Cua gạch, dừng nuôi khi còn 50%', scenario: { ...roe, rules: { ...roe.rules, liquidateAtPct: 50 } } },
  { key: 'meat-triangular', name: 'Cua thịt, số rải rộng hơn', term: 'phân phối tam giác', scenario: { ...meat, shape: 'triangular' } },
];

export interface CheckRow {
  group: Party | 'events';
  label: string;
  term?: string;
  unit: 'đ' | 'per100';
  ours: number;
  python: number;
  limit: number;
  ok: boolean;
}

const WIDTH = 4; // standard errors
const EVENTS = [
  ['massDeath', 'Lô chết hàng loạt'],
  ['liquidated', 'Lô dừng nuôi sớm'],
  ['shortage', 'Lô thiếu cua cho người đặt trước'],
] as const;

export function checkRows(name: PythonCase, lot: LotResult): CheckRow[] {
  const python = fixture.scenarios[name];
  // Both sides ran the same number of batches, so the difference has √2 times the error of one side.
  const row = (group: CheckRow['group'], label: string, unit: CheckRow['unit'], ours: number, theirs: number, se: number, term?: string): CheckRow => {
    const limit = se === 0 ? 0 : WIDTH * Math.SQRT2 * se + (unit === 'đ' ? 1 : 0);
    return { group, label, term, unit, ours, python: theirs, limit, ok: Math.abs(ours - theirs) <= limit };
  };
  // In money, P5 jumps with every seed because the 5% of batches with a mass death end there. So quantiles are
  // compared as a share: how many of our batches lie below Python's quantile.
  const quantile = (party: Party, level: 5 | 50 | 95): CheckRow => {
    const theirs = python[party][`p${level}`];
    const below = 100 * shareBelow(lot.sorted[party], theirs);
    const upTo = 100 * shareBelow(lot.sorted[party], Math.floor(theirs) + 1); // results are whole đồng
    const limit = 100 * WIDTH * Math.sqrt((2 * (level / 100) * (1 - level / 100)) / PYTHON_RUNS);
    const ok = (below <= level && level <= upTo) || Math.abs(below - level) <= limit;
    return { group: party, label: `Lô thấp hơn mức P${level} của Python`, unit: 'per100', ours: below, python: level, limit, ok };
  };
  return [
    ...PARTIES.flatMap((party) => {
      const ours = lot.parties[party];
      const theirs = python[party];
      return [
        row(party, 'Lô bị lỗ', 'per100', 100 * ours.loss, 100 * theirs.loss, 100 * theirs.lossSe),
        row(party, 'Trung bình mỗi lô', 'đ', ours.mean, theirs.mean, theirs.meanSe),
        row(party, '5 lô xấu nhất trong 100', 'đ', ours.cvar5, theirs.cvar5, theirs.cvar5Se, 'CVaR 5%'),
        quantile(party, 5),
        quantile(party, 50),
        quantile(party, 95),
      ];
    }),
    ...EVENTS.map(([key, label]) => row('events', label, 'per100', lot.per100[key], 100 * python[key], 100 * python[`${key}Se`])),
  ];
}

/** The largest difference as a share of its limit. */
export const closest = (rows: CheckRow[]): number =>
  Math.max(...rows.map(({ ours, python, limit, ok }) => (limit > 0 ? Math.abs(ours - python) / limit : ok ? 0 : Infinity)));
