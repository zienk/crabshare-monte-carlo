import { describe, expect, test } from 'vitest';
import { BOX_GAP, describeBin, layoutRack, type RackLayout } from '../../src/charts/rackLayout';
import { FARMER, INVESTOR, PLATFORM } from '../../src/dev/sampleData';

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
  investor: INVESTOR,
  farmer: FARMER,
  platform: PLATFORM,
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

  test('every box fits at any width a chart can have', () => {
    for (const values of Object.values(cases))
      for (let width = 160; width <= 1100; width += 7) {
        const { boxes, box, height } = layoutRack(values, width);
        const outside = boxes.filter(({ x, y }) => !(x >= 0 && x + box <= width && y >= 0 && y + box <= height));
        expect(outside, `at ${width}`).toEqual([]);
        expect(new Set(boxes.map(({ x, y }) => `${x},${y}`)).size).toBe(values.length);
      }
  });

  test('neighbouring bins nearly touch', () => {
    for (const values of Object.values(cases))
      for (const width of WIDTHS) {
        const { pitch, perRow, box } = layoutRack(values, width);
        const between = pitch - (perRow * (box + BOX_GAP) - BOX_GAP);
        expect(between).toBeGreaterThanOrEqual(BOX_GAP);
        expect(between).toBeLessThanOrEqual(box / 2);
      }
  });

  test('a comparison at −2 million stands on a bin edge on a computer screen', () => {
    for (const width of [958, 1040]) {
      const { pitch, toX } = layoutRack(INVESTOR, width);
      expect(toX(-2_000_000) % pitch).toBeCloseTo(0);
    }
  });

  test('inside a bin, boxes further right are worth more', () => {
    for (const width of WIDTHS) {
      const { boxes } = layoutRack(INVESTOR, width);
      for (let i = 1; i < boxes.length; i++) expect(boxes[i].x).toBeGreaterThanOrEqual(boxes[i - 1].x);
    }
  });

  test('a lone box stands within one box of its own amount', () => {
    const rack = layoutRack(INVESTOR, 958);
    const first = rack.boxes[0];
    expect(Math.abs(first.x + rack.box / 2 - rack.toX(first.value))).toBeLessThanOrEqual(rack.box + BOX_GAP);
  });

  test('every stack stands on the floor without holes', () => {
    for (const values of Object.values(cases)) {
      const { boxes, box, height } = layoutRack(values, 958);
      const taken = new Set(boxes.map(({ x, y }) => `${x},${y}`));
      const cell = box + BOX_GAP;
      for (const { x, y } of boxes) expect(y + cell === height || taken.has(`${x},${y + cell}`)).toBe(true);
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

describe('describeBin', () => {
  const words = (values: number[], width = 700) => {
    const rack = layoutRack(values, width);
    return rack.bins.filter((bin) => bin.count > 0).map((bin) => describeBin(rack, bin));
  };

  test('boxes worth exactly zero break even', () => {
    expect(words(Array(100).fill(0))).toEqual(['hòa vốn']);
  });

  test('a bin with zeros and gains names both', () => {
    expect(words([...Array(50).fill(0), ...Array.from({ length: 50 }, (_, i) => 5_000 * i)])[0]).toMatch(/^hòa vốn hoặc lời dưới /);
  });

  test('other bins name loss or gain with its size', () => {
    const all = words(INVESTOR, 958);
    expect(all[0]).toBe('lỗ 8 đến 9 triệu');
    expect(all).toContain('lời dưới 1 triệu');
    expect(all.at(-1)).toBe('lời 5 đến 6 triệu');
  });

  test('an end bin that also holds values beyond the axis says so', () => {
    const all = words(cases['extreme outliers']);
    expect(all[0]).toMatch(/^lỗ .* trở lên$/);
    expect(all.at(-1)).toMatch(/^lời .* trở lên$/);
  });
});
