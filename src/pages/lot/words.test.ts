import { describe, expect, test } from 'vitest';
import type { Driver } from '../../engine/analysis';
import { about, countInWords, defaultMarker, direction, driverNote, markerSentence, sameForAll } from './words';

const hundred = (from: number, to: number) => Array.from({ length: 100 }, (_, i) => from + ((to - from) * i) / 99);

test.each([
  [-116_818, -117_000],
  [323_422, 323_000],
  [34_465, 34_500],
  [-2_024_751, -2_020_000],
  [704.375, 704],
  [0, 0],
])('%d is shown with three digits as %d', (amount, shown) => {
  expect(about(amount)).toBe(shown);
});

test.each([
  [0.231, '23 trên 100 lô'],
  [0.0004, 'chưa tới 1 trên 100 lô'],
  [0.9999, 'hơn 99 trên 100 lô'],
  [0, '0 trên 100 lô'],
])('a share of %d reads "%s" inside a sentence', (share, words) => {
  expect(countInWords(share)).toBe(words);
});

test.each([
  [-2_000_000, 'Khả năng mất hơn 2 triệu'],
  [0, 'Khả năng bị lỗ'],
  [90_000, 'Khả năng nhận dưới 90.000 đ'],
])('the marker at %d reads "%s"', (marker, words) => {
  expect(markerSentence(marker)).toBe(words);
});

describe('the marker starts', () => {
  test('at a loss of two million where results reach that far', () => {
    expect(defaultMarker(hundred(-5_000_000, 1_000_000))).toBe(-2_000_000);
  });
  test('at a round amount among the lower results elsewhere', () => {
    expect(defaultMarker(hundred(30_000, 290_000))).toBe(60_000);
    expect(defaultMarker(hundred(-20_000, 5_000))).toBe(-20_000);
  });
});

const driver = (key: Driver['key'], lossLow: number, lossHigh: number, constant = false): Driver => ({ key, rho: 0.3, lossLow, lossHigh, constant });
const price = driver('sellPrice', 0.9, 0.1);

describe('the note on mass death', () => {
  const event = driver('massDeath', 0.52, 0.99);
  test('stands when the event is rare, not the strongest, and nearly always ends in a loss', () => {
    expect(driverNote([price, event], 5)).toContain('gần như chắc chắn lỗ');
  });
  test.each([
    ['it is the strongest', [event, price], 5],
    ['it is common', [price, event], 40],
    ['many batches with it still gain', [price, driver('massDeath', 0.1, 0.7)], 5],
    ['nearly every batch loses without it too', [price, driver('massDeath', 0.99, 1)], 5],
    ['it never happens', [price, driver('massDeath', 0.96, 0.96, true)], 0],
  ])('is left out when %s', (_, drivers, percent) => {
    expect(driverNote(drivers, percent)).toBeNull();
  });
});

describe('when the loss count hardly moves, a sentence says so', () => {
  test.each([
    ['nobody loses', [driver('sellPrice', 0, 0)], 'không lô nào lỗ'],
    ['few lose', [driver('sellPrice', 0.03, 0.0001)], 'nhiều nhất 3 trên 100 lô lỗ'],
    ['nearly all lose', [driver('sellPrice', 1, 0.96), driver('days', 0.97, 1)], 'ít nhất 96 trên 100 lô vẫn lỗ'],
  ])('%s', (_, drivers, words) => {
    expect(sameForAll(drivers)).toContain(words);
  });
  test('not when one number moves it, or nothing varies', () => {
    expect(sameForAll([driver('days', 1, 1), price])).toBeNull();
    expect(sameForAll([driver('sellPrice', 0, 0, true)])).toBeNull();
  });
});

test('the direction of a driver follows the sign of its effect', () => {
  expect(direction({ ...price, rho: -0.6 })).toBe('càng cao, tiền càng giảm');
  expect(direction({ ...price, rho: 0.6 })).toBe('càng cao, tiền càng tăng');
  expect(direction({ ...driver('massDeath', 0, 0), rho: -0.3 })).toBe('xảy ra thì tiền giảm');
});
