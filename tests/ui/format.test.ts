import { describe, expect, test } from 'vitest';
import { formatMoney, formatNumber, formatPer100 } from '../../src/ui/format';

describe('formatMoney', () => {
  test.each([
    [1_250_000, '1,25 triệu'],
    [12_345_678, '12,3 triệu'],
    [123_456_789, '123 triệu'],
    [1_234_567_890, '1.235 triệu'],
    [2_000_000, '2 triệu'],
    [-1_780_000, '−1,78 triệu'],
    [-680_000, '−680.000 đ'],
    [12_300, '12.300 đ'],
    [0, '0 đ'],
  ])('%d is shown as %s', (value, text) => {
    expect(formatMoney(value)).toBe(text);
  });

  test('sign adds a plus to gains only', () => {
    expect(formatMoney(1_250_000, { sign: true })).toBe('+1,25 triệu');
    expect(formatMoney(-1_250_000, { sign: true })).toBe('−1,25 triệu');
    expect(formatMoney(0, { sign: true })).toBe('0 đ');
  });

  test('rounding up to the next size changes the unit or the digits with it', () => {
    expect(formatMoney(999_999.7)).toBe('1 triệu');
    expect(formatMoney(9_996_000)).toBe('10 triệu');
    expect(formatMoney(99_960_000)).toBe('100 triệu');
  });

  test('less than half a đồng is zero without a sign', () => {
    expect(formatMoney(-0.3)).toBe('0 đ');
    expect(formatMoney(0.3, { sign: true })).toBe('0 đ');
  });

  test('a missing number is a dash, never NaN', () => {
    expect(formatMoney(NaN)).toBe('–');
    expect(formatMoney(Infinity)).toBe('–');
  });
});

describe('formatPer100', () => {
  test.each([
    [0.368, '37'],
    [0.001, '<1'],
    [0, '0'],
    [0.998, '>99'],
    [1, '100'],
    [0.005, '1'],
    [0.994, '99'],
    [0.145, '15'],
  ])('%d is shown as %s', (share, text) => {
    expect(formatPer100(share)).toBe(text);
  });

  test('a missing share is a dash', () => {
    expect(formatPer100(NaN)).toBe('–');
  });
});

describe('formatNumber', () => {
  test('groups with dots and uses a decimal comma', () => {
    expect(formatNumber(350_000)).toBe('350.000');
    expect(formatNumber(1_234_567.5, 1)).toBe('1.234.567,5');
    expect(formatNumber(0.55, 2)).toBe('0,55');
  });

  test('drops trailing zeros unless fixed', () => {
    expect(formatNumber(2, 2)).toBe('2');
    expect(formatNumber(2, 2, { fixed: true })).toBe('2,00');
  });

  test('uses a true minus and never shows minus zero', () => {
    expect(formatNumber(-1.5, 1)).toBe('−1,5');
    expect(formatNumber(-0.001, 0)).toBe('0');
  });

  test('sign adds a plus to positive numbers', () => {
    expect(formatNumber(4, 0, { sign: true })).toBe('+4');
    expect(formatNumber(0, 0, { sign: true })).toBe('0');
  });

  test('a missing number is a dash', () => {
    expect(formatNumber(NaN, 2)).toBe('–');
  });
});
