import { describe, expect, test } from 'vitest';
import { PRICES, pointsOf } from '../../src/data/prices';
import { levelsFromStudies, STUDIES, usedStudies, type Measure } from '../../src/data/studies';
import { defaultScenario, INPUT_META, PARAM_META } from '../../src/engine/defaults';
import { priceLevels } from '../../src/engine/levels';

// docs/cach-chon-so.md: nobody types a level that the sources do not give.
describe('the numbers the app starts with follow from the stored sources', () => {
  const studied = levelsFromStudies();

  test.each(['meat', 'roe'] as const)('%s', (product) => {
    const { inputs, labourPerCrabDay, equipmentPerCrabDay } = defaultScenario(product);
    const { daysMeat, daysRoe, labourPerCrabDay: labour, equipmentPerCrabDay: equipment, ...same } = studied;
    const close = ({ low, mode, high }: { low: number; mode: number; high: number }) => ({
      low: expect.closeTo(low, 9),
      mode: expect.closeTo(mode, 9),
      high: expect.closeTo(high, 9),
    });
    for (const [key, levels] of Object.entries(same)) expect([key, inputs[key as keyof typeof same]]).toEqual([key, close(levels)]);
    expect(inputs.days).toEqual(product === 'meat' ? daysMeat : daysRoe);
    expect(inputs.sellPrice).toEqual(priceLevels(pointsOf(product, 'sell')));
    expect(inputs.buyPrice).toEqual(priceLevels(pointsOf(product, 'buy')));
    expect([labourPerCrabDay, equipmentPerCrabDay]).toEqual([labour, equipment]);
  });

  test('a number is called sourced from three independent observations on', () => {
    const enough = (count: number) => (count >= 3 ? 'source' : 'partial');
    for (const product of ['meat', 'roe'] as const) {
      const meta = INPUT_META[product];
      const measures: [keyof typeof meta, Measure][] = [
        ['survivalPct', 'survival'],
        ['days', product === 'meat' ? 'daysMeat' : 'daysRoe'],
        ['startWeightG', 'startWeight'],
        ['gainPerDayG', 'gain'],
      ];
      for (const [key, measure] of measures) expect([key, meta[key].provenance]).toEqual([key, enough(usedStudies(measure).length)]);
      expect(meta.sellPrice.provenance).toBe(enough(pointsOf(product, 'sell').length));
      expect(meta.buyPrice.provenance).toBe(enough(pointsOf(product, 'buy').length));
      expect(meta.feedActual.provenance).toBe('partial'); // two farms and a figure worked out from others
    }
    expect([PARAM_META.labourPerCrabDay.provenance, PARAM_META.equipmentPerCrabDay.provenance]).toEqual(['partial', 'partial']);
  });

  test('the notes on prices count what is stored, and their links are prices in use', () => {
    const used = new Set(PRICES.filter(({ skip }) => !skip).map(({ url }) => url));
    for (const product of ['meat', 'roe'] as const) {
      const { sellPrice, buyPrice } = INPUT_META[product];
      const points = pointsOf(product, 'sell');
      expect(sellPrice.note).toContain(`${points.length} lần ghi nhận`);
      expect(sellPrice.note).toContain(`ở ${new Set(points.map(({ place }) => place)).size} tỉnh`);
      for (const { url } of [...sellPrice.sources, ...buyPrice.sources]) expect(used).toContain(url);
    }
  });
});

describe('the studies and farms that were found', () => {
  test('every line names its place, year and page', () => {
    for (const { place, year, url, publisher, low, high } of STUDIES) {
      expect(place).not.toBe('');
      expect(publisher).not.toBe('');
      expect(url).toMatch(/^https:\/\//);
      expect(year).toBeGreaterThanOrEqual(2010);
      expect(low).toBeGreaterThan(0);
      expect(high).toBeGreaterThanOrEqual(low);
    }
  });

  test('only studies set survival, only Vietnam sets a level, and only what is recent sets a cost', () => {
    expect(usedStudies('survival').every((study) => study.class === 'A')).toBe(true);
    const foreign = /Indonesia|Trung Quốc|Campuchia|Malaysia|Philippines|Bangladesh/;
    expect(STUDIES.filter(({ measure, skip }) => measure !== 'deathTime' && !skip).filter(({ place }) => foreign.test(place))).toEqual([]);
    for (const measure of ['feedPrice', 'feedCost', 'labour', 'boxPrice'] as const) {
      expect(usedStudies(measure).every(({ year }) => year >= 2021)).toBe(true);
    }
  });

  test('crabs die at 33% of the season on average, near the middle of what studies saw', () => {
    // The mean of 1 − (1 − t)² is 1/3.
    const seen = usedStudies('deathTime').map(({ low }) => low).sort((a, b) => a - b);
    expect(seen).toEqual([17, 25, 46, 50]);
    expect((seen[1] + seen[2]) / 2).toBeCloseTo(35.5);
  });
});
