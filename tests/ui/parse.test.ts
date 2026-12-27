import { describe, expect, test } from 'vitest';
import { formatInput, parseNumber, stepNumber } from '../../src/ui/number';

describe('parseNumber', () => {
  test.each([
    ['350.000', 350_000],
    ['350000', 350_000],
    ['0,55', 0.55],
    ['0.55', 0.55],
    ['1.234.567,5', 1_234_567.5],
    ['1.234.567', 1_234_567],
    ['1234,5', 1234.5],
    ['12.5', 12.5],
    ['-0,5', -0.5],
    ['−0,5', -0.5],
    ['  85 ', 85],
    ['350.0', 350],
    ['0', 0],
  ])('reads %s', (text, value) => {
    expect(parseNumber(text)).toBe(value);
  });

  test('a leading zero cannot start a thousands group, so the dot is a decimal', () => {
    expect(parseNumber('0.550')).toBe(0.55);
  });

  test.each(['', ' ', '-', 'abc', '1,2,3', '1.', '1,', ',', '.', '1.23.456', '1234.567', '1.234,', '1,234.5', '1e5', 'NaN', 'Infinity', '12a', '--1'])(
    'rejects "%s"',
    (text) => {
      expect(parseNumber(text)).toBeNull();
    },
  );
});

describe('formatInput', () => {
  test.each([0.55, 350_000, -0.5, 1_234_567.5, 0, 0.125, 5_000_000, 12.5])('%d reads back as itself', (value) => {
    expect(parseNumber(formatInput(value))).toBe(value);
  });

  test('an empty optional value is empty text', () => {
    expect(formatInput(null)).toBe('');
  });
});

describe('stepNumber', () => {
  const field = { min: 0, max: 100, step: 0.1 };

  test('adds and removes one step without binary drift', () => {
    expect(stepNumber(0.2, 1, field)).toBe(0.3);
    expect(stepNumber(0.3, -1, field)).toBe(0.2);
  });

  test('keeps decimals finer than the step', () => {
    expect(stepNumber(0.55, 1, field)).toBe(0.65);
  });

  test('stops at the limits', () => {
    expect(stepNumber(100, 1, field)).toBe(100);
    expect(stepNumber(0, -1, field)).toBe(0);
  });
});
