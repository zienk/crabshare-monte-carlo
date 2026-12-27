// What the nine screens show. Everything comes from the engine with the numbers the app starts with,
// never from what the user typed. The same code runs in the page and in tools/demo-fixture.mjs.
import { evaluate } from '../../engine/batch';
import { cheapestQuarter } from '../../data/prices';
import { INPUT_META, PARAM_META, type FieldMeta, type Provenance } from '../../engine/defaults';
import type { Shape } from '../../engine/dist';
import { modeInputs } from '../../engine/draws';
import type { Party } from '../../engine/simulate';
import type { PartySummary } from '../../engine/stats';
import { UNCERTAIN_KEYS, type ProductId, type Scenario } from '../../engine/types';
import { allowancePerCrabDay, averageOf, type FlipRow, type GridCell } from '../../engine/viability';
import { defaultState } from '../../state/state';
import type { Client, FlipsResult, GridResult } from '../../worker/client';

export const CHEAPEST_ROE = cheapestQuarter('roe');

export const { scenarios: SCENARIOS, seed: SEED, runs: RUNS } = defaultState();

export type ByProduct<T> = Record<ProductId, T>;

export interface Lot {
  parties: Record<Party, PartySummary>;
  total: PartySummary; // the three parties of a batch added up
  cash: PartySummary; // the farmer before labour and equipment
}

/** The rules that share the risk most evenly, judged by the check on other batches. */
export interface Division extends Pick<GridCell, 'allowance' | 'sharePct' | 'loss' | 'mean' | 'verdict'> {
  tried: number;
  isCurrent: boolean;
}

export interface Price {
  average: number;
  needed: number | null; // from which the whole batch breaks even
}

/** The number that moves the result most: of all, of those without a full source, and of those with no source at all. */
export interface AskFirst {
  widest: FlipRow['key'];
  first: FlipRow['key'] | null;
  weakest: FlipRow['key'] | null;
}

export interface Results {
  lots: ByProduct<Lot>;
  /** Roe crab sold at the prices of the cheapest quarter found, everything else the same. */
  cheapest: Lot;
  ask: ByProduct<AskFirst>;
  /** The whole roe batch with the same three levels spread in two ways. */
  spread: Record<Shape, PartySummary>;
  division: ByProduct<Division>;
  price: ByProduct<Price>;
}

const dividedBy = ({ current, cells, fairest, recheck }: GridResult): Division => ({
  tried: cells.length,
  isCurrent: fairest.allowance === current.allowance && fairest.sharePct === current.sharePct,
  allowance: recheck.allowance,
  sharePct: recheck.sharePct,
  loss: recheck.loss,
  mean: recheck.mean,
  verdict: recheck.verdict,
});

// The rows come widest first.
const askedFirst = ({ rows, first }: FlipsResult): AskFirst => ({
  widest: rows[0].key,
  first: first?.key ?? null,
  weakest: rows.find((row) => row.provenance === 'assumption')?.key ?? null,
});

/** Asks every question of the screens. `publish` gets each answer as soon as it is there, in the order of the screens. */
export async function askAll(client: Client, publish: (part: Partial<Results>) => void, signal?: AbortSignal): Promise<void> {
  const both = async <T>(ask: (s: Scenario) => Promise<T>): Promise<ByProduct<T>> => {
    const [meat, roe] = await Promise.all([ask(SCENARIOS.meat), ask(SCENARIOS.roe)]);
    return { meat, roe };
  };
  const lot = async (s: Scenario): Promise<Lot> => {
    const { parties, total, beforeExtra } = await client.lot(s, SEED, RUNS, signal);
    return { parties, total, cash: beforeExtra.farmer };
  };
  const wholeRoe = async (shape: Shape) => (await lot({ ...SCENARIOS.roe, shape })).total;

  const { roe } = SCENARIOS;
  publish({ lots: await both(lot) });
  publish({ cheapest: await lot({ ...roe, inputs: { ...roe.inputs, sellPrice: CHEAPEST_ROE.range } }) });
  await Promise.all([
    both(async (s) => askedFirst(await client.flips(s, SEED, signal))).then((ask) => publish({ ask })),
    Promise.all([wholeRoe('pert'), wholeRoe('triangular')]).then(([pert, triangular]) => publish({ spread: { pert, triangular } })),
    both(async (s) => dividedBy(await client.grid(s, SEED, signal))).then((division) => publish({ division })),
    both(async (s): Promise<Price> => {
      const { needs } = await client.needs(s, SEED, signal);
      const { average, needed } = needs.find(({ key }) => key === 'sellPrice')!;
      return { average, needed };
    }).then((price) => publish({ price })),
  ]);
}

/**
 * One batch with every number at its typical level, from the capital to what is left to divide. The capital is what
 * the batch used: crabs that are lighter than the budget allows for cost less, and the rest goes back to the investor.
 */
export function typicalBatch(s: Scenario) {
  const inputs = modeInputs(s);
  const { deductible: capital, revenue, fee, remuneration, investor, farmer } = evaluate(s, inputs);
  // The same batch when the rules pay nothing for feed, power and water: what is left of the capital buys the crabs.
  const crabsOnly = evaluate({ ...s, rules: { ...s.rules, feedPricePerKg: 0, utilPerCrabDay: 0 } }, inputs).deductible;
  return { crabs: crabsOnly, running: capital - crabsOnly, capital, revenue, fee, remuneration, investor, farmer };
}
export type TypicalBatch = ReturnType<typeof typicalBatch>;

export interface Cost {
  name: string;
  amount: number;
}

/** What the rules pay the farmer for one crab and one day, and what it costs on average. A cost that is not entered is left out. */
export function farmerPay(s: Scenario): { paid: number; costs: Cost[]; spent: number } {
  const costs = [
    { name: 'thức ăn', amount: averageOf(s.inputs.feedActual, s.shape) },
    { name: 'điện nước', amount: averageOf(s.inputs.utilActual, s.shape) },
    { name: 'công', amount: s.labourPerCrabDay },
    { name: 'máy móc', amount: s.equipmentPerCrabDay },
  ].filter((cost): cost is Cost => cost.amount !== null);
  return { paid: allowancePerCrabDay(s), costs, spent: costs.reduce((sum, { amount }) => sum + amount, 0) };
}

const COST_KEYS = ['labourPerCrabDay', 'equipmentPerCrabDay'] as const;
const EVENT_KEYS = ['massDeathPct', 'massDeathMaxSurvivalPct', 'buyerDefaultPct', 'corrBuySell', 'corrMarketDiscount'] as const;

/** How many numbers the ranking moves one by one; the events and the two links are not among them. */
export const MOVED = UNCERTAIN_KEYS.length + COST_KEYS.length;

const WEAKEST: Provenance[] = ['assumption', 'partial', 'source'];
// A number that has fewer sources for one of the crabs is listed by that crab.
/** Whether too few sources were found for the price at which the crabs are bought. */
export const THIN_BUY_PRICE: ByProduct<boolean> = {
  meat: INPUT_META.meat.buyPrice.provenance !== 'source',
  roe: INPUT_META.roe.buyPrice.provenance !== 'source',
};

const weaker = (a: FieldMeta, b: FieldMeta) => (WEAKEST.indexOf(b.provenance) < WEAKEST.indexOf(a.provenance) ? b : a);

/** Every number that describes the real world, by where it comes from. Sizes that the team chose, such as crabs per batch, are not among them. */
export function numbersBySource(): Record<Exclude<Provenance, 'system'>, FieldMeta[]> {
  const all = [...UNCERTAIN_KEYS.map((key) => weaker(INPUT_META.meat[key], INPUT_META.roe[key])), ...[...COST_KEYS, ...EVENT_KEYS].map((key) => PARAM_META[key])];
  const from = (provenance: Provenance) => all.filter((meta) => meta.provenance === provenance);
  return { source: from('source'), partial: from('partial'), assumption: from('assumption') };
}

export const nameOfNumber = (key: FlipRow['key']): string =>
  (key === 'labourPerCrabDay' || key === 'equipmentPerCrabDay' ? PARAM_META[key] : INPUT_META.meat[key]).label;
