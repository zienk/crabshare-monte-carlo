import { expect, test } from 'vitest';
import { formatMoneyRange, formatSpan, moneyUnit } from '../../src/charts/money';

test('a span keeps both signs and names the unit once', () => {
  expect(formatSpan(-803_356, 7_200_000, moneyUnit(20_000_000))).toBe('−0,8 đến 7,2 triệu');
  expect(formatSpan(-300_000, 285_000, moneyUnit(500_000))).toBe('−300 đến 285 nghìn');
  expect(formatSpan(-300, 200, moneyUnit(500))).toBe('−300 đến 200 đồng');
});

test('a range gives sizes without a sign, smaller first', () => {
  expect(formatMoneyRange(-1_500_000, -1_000_000)).toBe('1 đến 1,5 triệu');
  expect(formatMoneyRange(150_000, 200_000)).toBe('150.000 đến 200.000 đ');
});
