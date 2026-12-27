import { describe, expect, test } from 'vitest';
import { layoutRack, type RackLayout } from '../../src/charts/rackLayout';

const WIDTHS = [320, 358, 480, 700, 1040];
const spread = Array.from({ length: 100 }, (_, i) => Math.round(-2_000_000 + 60_000 * i));

function expectSound(rack: RackLayout, count: number, width: number) {
  expect(rack.boxes).toHaveLength(count);
  expect(rack.box).toBeGreaterThanOrEqual(12);
  expect(rack.box).toBeLessThanOrEqual(16);
  const seen = new Set<string>();
  for (const { x, y } of rack.boxes) {
    expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
    expect(x).toBeGreaterThanOrEqual(0);
    expect(x + rack.box).toBeLessThanOrEqual(width + 0.01);
    expect(y).toBeGreaterThanOrEqual(0);
    expect(y + rack.box).toBeLessThanOrEqual(rack.height + 0.01);
    seen.add(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  expect(seen.size).toBe(count);
}

const cases: Record<string, number[]> = {
  'a normal spread': spread,
  'all values equal': Array(100).fill(-1_050_000),
  'all values zero': Array(100).fill(0),
  'all losses': spread.map((v) => v - 9_000_000),
  'all gains': spread.map((v) => v + 3_000_000),
  'small fees': Array.from({ length: 100 }, (_, i) => 150_000 + i * 2_500),
  'extreme outliers': [-900_000_000, ...spread.slice(1, 99), 700_000_000],
  'one far value beside equal ones': [...Array(99).fill(100_000), 40_000_000],
};

describe('layoutRack', () => {
  for (const [name, values] of Object.entries(cases))
    test.each(WIDTHS)(`${name}: every box is kept and none overlap at %d px`, (width) => {
      expectSound(layoutRack(values, width), values.length, width);
    });

  test.each(WIDTHS)('losses sit left of the zero line and gains right at %d px', (width) => {
    const rack = layoutRack(spread, width);
    for (const box of rack.boxes)
      if (box.value < 0) expect(box.x + rack.box).toBeLessThanOrEqual(rack.zeroX);
      else expect(box.x).toBeGreaterThanOrEqual(rack.zeroX);
  });

  test('the zero line leaves room for its two names on both sides', () => {
    for (const values of Object.values(cases))
      for (const width of WIDTHS) {
        const { zeroX } = layoutRack(values, width);
        expect(zeroX).toBeGreaterThanOrEqual(32);
        expect(width - zeroX).toBeGreaterThanOrEqual(32);
      }
  });

  test('equal values share one column', () => {
    const rack = layoutRack(cases['all values equal'], 1040);
    expect(rack.bins.filter((bin) => bin.count > 0)).toHaveLength(1);
  });

  test('extreme outliers land in the end columns without stretching the axis', () => {
    const rack = layoutRack(cases['extreme outliers'], 1040);
    expect(rack.bins[0].count).toBeGreaterThan(0);
    expect(rack.bins.at(-1)!.count).toBeGreaterThan(0);
    expect(rack.clampedLow && rack.clampedHigh).toBe(true);
    expect(rack.max - rack.min).toBeLessThan(60_000_000);
  });

  test('an ordinary long tail is not clamped', () => {
    const rack = layoutRack([-8_400_000, -7_100_000, ...spread.slice(2)], 1040);
    expect(rack.clampedLow).toBe(false);
    expect(rack.min).toBeLessThanOrEqual(-8_400_000);
  });

  test('positions and money convert both ways', () => {
    const rack = layoutRack(spread, 700);
    expect(rack.toX(0)).toBeCloseTo(rack.zeroX);
    expect(rack.toValue(rack.toX(1_300_000))).toBeCloseTo(1_300_000);
  });

  test('the height depends on the width only, so new data does not move the page', () => {
    for (const width of WIDTHS)
      expect(new Set(Object.values(cases).map((values) => layoutRack(values, width).height)).size).toBe(1);
  });

  test('no values give an empty rack', () => {
    const rack = layoutRack([], 700);
    expect(rack.boxes).toEqual([]);
    expect(Number.isFinite(rack.zeroX)).toBe(true);
  });
});
