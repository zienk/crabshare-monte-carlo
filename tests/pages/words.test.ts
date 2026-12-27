import { describe, expect, test } from 'vitest';
import { INPUT_META } from '../../src/engine/defaults';
import { UNCERTAIN_KEYS } from '../../src/engine/types';
import { about, amountInWords, countInWords, driverLabels, lossSentence, uncountedNote } from '../../src/pages/shared/words';

test.each([
  [0.543, '54 trên 100 lô bị lỗ'],
  [0.9998, 'Hơn 99 trên 100 lô bị lỗ'],
  [0.0004, 'Chưa tới 1 trên 100 lô bị lỗ'],
  [0, '0 trên 100 lô bị lỗ'],
  [1, '100 trên 100 lô bị lỗ'],
])('a loss share of %d reads "%s"', (share, sentence) => {
  expect(lossSentence(share)).toBe(sentence);
});

test.each([
  [-5_960_000, 'lỗ 5,96 triệu'],
  [285_000, 'lời 285.000 đ'],
  [0, 'hòa vốn'],
  [-0.4, 'hòa vốn'],
])('an amount of %d reads "%s"', (amount, words) => {
  expect(amountInWords(amount)).toBe(words);
});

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
  [null, 330, 200, 'Chưa trừ chi phí vận hành của CrabShare.'],
  [null, null, null, 'Chưa trừ chi phí vận hành của CrabShare, tiền công của người nuôi và tiền máy móc của người nuôi.'],
  [0, 330, 200, null],
])('costs left blank are named (%s, %s, %s)', (platformCostPerBatch, labourPerCrabDay, equipmentPerCrabDay, note) => {
  expect(uncountedNote({ platformCostPerBatch, labourPerCrabDay, equipmentPerCrabDay })).toBe(note);
});

describe('driver labels', () => {
  test.each(['meat', 'roe'] as const)('every driver of %s has a name, and events say what the dots mean', (product) => {
    const labels = driverLabels(product);
    for (const key of UNCERTAIN_KEYS) expect(labels[key]).toEqual({ name: INPUT_META[product][key].label });
    for (const key of ['massDeath', 'buyerDefault']) expect(labels[key]).toMatchObject({ low: 'không xảy ra', high: 'có xảy ra' });
  });
});
