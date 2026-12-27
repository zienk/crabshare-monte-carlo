import type { Shape } from './dist';

export type ProductId = 'meat' | 'roe';

export const UNCERTAIN_KEYS = [
  'survivalPct',
  'buyPrice',
  'sellPrice',
  'days',
  'startWeightG',
  'gainPerDayG',
  'feedActual',
  'utilActual',
  'grade2Pct',
  'sellThroughPct',
  'surplusDiscountPct',
] as const;
export type UncertainKey = (typeof UNCERTAIN_KEYS)[number];

export interface Range3 {
  low: number;
  mode: number;
  high: number;
}

export interface Rules {
  platformFeePct: number;
  baseSharePct: number;
  survivalThresholdPct: number;
  lowTierPct: number;
  midTierFactorPct: number;
  grade2DiscountPct: number;
  depositPct: number;
  feedPctPerDay: number;
  feedPricePerKg: number;
  utilPerCrabDay: number;
  liquidateAtPct: 0 | 30 | 50 | 70; // 0 = never
}

export interface Scenario {
  product: ProductId;
  inputs: Record<UncertainKey, Range3>;
  rules: Rules;
  crabs: number;
  preorderPct: number;
  massDeathPct: number;
  massDeathMaxSurvivalPct: number;
  buyerDefaultPct: number;
  corrBuySell: number;
  corrMarketDiscount: number;
  // null = not counted yet: costs 0 and the screen says so.
  labourPerCrabDay: number | null;
  equipmentPerCrabDay: number | null;
  platformCostPerBatch: number | null;
  shape: Shape;
}

// The random numbers of one batch. Prices are whole đồng and days a whole number.
export interface BatchInputs extends Record<UncertainKey, number> {
  massDeath: boolean;
  massDeathAt: number; // 0 to 1 of the season
  massDeathSurvival: number; // share of the herd left after it, 0 to 1
  buyerDefaults: boolean;
}

export interface BatchOutcome {
  capital: number;
  revenue: number;
  fee: number;
  deductible: number;
  disbursed: number;
  remuneration: number;
  topUp: number;
  overage: number;
  investor: number;
  farmer: number;
  platform: number;
  survivalPct: number;
  remunerationPct: number;
  alive: number;
  shortageCrabs: number;
  liquidated: boolean;
  depleted: boolean;
  daysUsed: number; // tEnd × days, not rounded
  feedCost: number;
  utilCost: number;
  extraCost: number; // labour and equipment
}
