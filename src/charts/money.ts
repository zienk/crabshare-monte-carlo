import { formatMoney, formatNumber } from '../ui/format';

export interface MoneyUnit {
  size: number;
  /** Written once with the axis, e.g. "triệu đồng". */
  name: string;
}

/** The unit that keeps the numbers on a money axis short. */
export function moneyUnit(largest: number): MoneyUnit {
  if (largest >= 1_000_000) return { size: 1_000_000, name: 'triệu đồng' };
  if (largest >= 1_000) return { size: 1_000, name: 'nghìn đồng' };
  return { size: 1, name: 'đồng' };
}

export const formatTick = (value: number, unit: MoneyUnit) => formatNumber(value / unit.size, 3);

/** Two signed amounts in the unit of an axis: "−0,8 đến 7,2 triệu". */
export const formatSpan = (from: number, to: number, unit: MoneyUnit) =>
  `${formatNumber(from / unit.size, 2)} đến ${formatNumber(to / unit.size, 2)} ${unit.name.replace(/ đồng$/, '')}`;

/** Sizes without their sign: "1 đến 1,5 triệu", or "150.000 đến 200.000 đ" when an end is below one million. */
export function formatMoneyRange(from: number, to: number): string {
  const [a, b] = [Math.abs(from), Math.abs(to)].sort((x, y) => x - y);
  if (b >= 1_000_000) return `${formatNumber(a / 1_000_000, 2)} đến ${formatNumber(b / 1_000_000, 2)} triệu`;
  return `${formatNumber(a)} đến ${formatMoney(b)}`;
}
