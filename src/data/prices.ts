// Every crab price the team found, used or not, with where it was read. The rules are in docs/cach-chon-so.md.
import { priceByQuarter, pricePoints, type PricePoint, type QuarterPrice } from '../engine/levels';
import type { ProductId } from '../engine/types';
import all from './prices.json' with { type: 'json' };

export interface Price {
  product: ProductId;
  kind: 'sell' | 'buy';
  type: string;
  size: string | null;
  place: string;
  month: string;
  low: number;
  high: number;
  class: string;
  publisher: string;
  published: string;
  url: string;
  /** Why the rules leave it out. */
  skip?: string;
}

export const PRICES = all as Price[];

/** First and last month the rules take prices from. */
export const PRICE_WINDOW = { from: '2025-01', to: '2026-12' };

export const pricesOf = (product: ProductId, kind: Price['kind']): Price[] => PRICES.filter((price) => price.product === product && price.kind === kind);

export const usedPrices = (product: ProductId, kind: Price['kind']): Price[] => pricesOf(product, kind).filter(({ skip }) => !skip);

export const pointsOf = (product: ProductId, kind: Price['kind']): PricePoint[] => pricePoints(usedPrices(product, kind));

/** The quarter in which this crab sold for the least: the hard test of the assumed price. */
export const cheapestQuarter = (product: ProductId): QuarterPrice =>
  priceByQuarter(pointsOf(product, 'sell')).reduce((low, next) => (next.range.mode < low.range.mode ? next : low));
