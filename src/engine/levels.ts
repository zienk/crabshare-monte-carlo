// The three levels of a number, worked out from what was found, by the rules of docs/cach-chon-so.md.
// Those rules were written before the search. A test holds the defaults to the result.
import type { Range3 } from './types';

/** One price in one article. */
export interface PriceRow {
  place: string;
  month: string; // "2026-03"
  low: number;
  high: number;
  url: string;
}

/** One place in one month, whoever wrote about it. */
export interface PricePoint {
  place: string;
  month: string;
  low: number;
  high: number;
  articles: number;
}

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

export function median(values: number[]): number {
  const sorted = values.toSorted((a, b) => a - b);
  const half = sorted.length >> 1;
  return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
}

function groupBy<T>(items: T[], keyOf: (item: T) => string): T[][] {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return [...groups.values()];
}

/** Grades within one article make one range; several articles on one place and month are averaged. */
export function pricePoints(rows: PriceRow[]): PricePoint[] {
  return groupBy(rows, ({ place, month }) => `${month} ${place}`)
    .map((group) => {
      const articles = groupBy(group, ({ url }) => url).map((grades) => ({
        low: Math.min(...grades.map(({ low }) => low)),
        high: Math.max(...grades.map(({ high }) => high)),
      }));
      const { place, month } = group[0];
      return { place, month, low: mean(articles.map(({ low }) => low)), high: mean(articles.map(({ high }) => high)), articles: articles.length };
    })
    .sort((a, b) => a.month.localeCompare(b.month) || a.place.localeCompare(b.place, 'vi'));
}

export const quarterOf = (month: string): string => `${month.slice(0, 4)}-${Math.ceil(Number(month.slice(5)) / 3)}`;

const middle = ({ low, high }: { low: number; high: number }) => (low + high) / 2;
// The nudge keeps an exact half such as 0.525 going up although it has no exact double.
const roundTo = (value: number, step: number) => Math.round(value / step + 1e-9) * step;

const levels = (all: { low: number; high: number }[], typical: number, step: number): Range3 => ({
  low: roundTo(Math.min(...all.map(({ low }) => low)), step),
  mode: roundTo(typical, step),
  high: roundTo(Math.max(...all.map(({ high }) => high)), step),
});

/** Every quarter weighs the same, because newspapers write most when prices jump. */
export function priceLevels(points: PricePoint[], step = 10_000): Range3 {
  const quarters = groupBy(points, ({ month }) => quarterOf(month));
  return levels(points, median(quarters.map((quarter) => median(quarter.map(middle)))), step);
}

export interface QuarterPrice {
  quarter: string; // "4/2025"
  range: Range3;
}

/** The three levels of each quarter alone, oldest first. */
export const priceByQuarter = (points: PricePoint[], step = 10_000): QuarterPrice[] =>
  groupBy(points, ({ month }) => quarterOf(month)).map((quarter) => {
    const [year, number] = quarterOf(quarter[0].month).split('-');
    return { quarter: `${number}/${year}`, range: levels(quarter, median(quarter.map(middle)), step) };
  });

/** One study or one farm is one observation, however many groups it had. */
export const studyLevels = (studies: { low: number; high: number }[], step: number): Range3 => levels(studies, median(studies.map(middle)), step);
