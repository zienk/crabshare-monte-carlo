// The questions a page can ask. Work is split into jobs whose sizes do not depend on the number of
// workers, and joined in the order the jobs were asked for, so the same question has one answer.
import {
  DRIVER_RUNS,
  driverScenario,
  sweepValues,
  type CompareResult,
  type LotResult,
  type SweepKey,
  type SweepPoint,
} from '../engine/analysis';
import { FUTURES_PER_CHUNK, type PlatformPlan, type PlatformResult } from '../engine/platform';
import { BLOCK, MAX_SEED } from '../engine/simulate';
import type { TimelineResult } from '../engine/timeline';
import { UNCERTAIN_KEYS, type Scenario } from '../engine/types';
import {
  assembleIncentive,
  fairestCell,
  gridRules,
  INCENTIVE_LEVELS,
  incentiveVerdict,
  measureFirst,
  type FlipRow,
  type GridCell,
  type GridRules,
  type Incentive,
  type IncentiveVerdict,
  type Need,
  type NeedKey,
  type StressCell,
  type StressId,
} from '../engine/viability';
import { Pool } from './pool';

export interface GridResult {
  current: GridCell; // the rules in force
  cells: GridCell[]; // the grid without the cells whose allowance does not cover the feed
  fairest: GridCell; // one of the above, so it may be the rules in force
  recheck: GridCell; // the fairest rules on other and more batches
}

export interface NeedsResult {
  needs: Need[];
  priceCushion: number | null;
}

export interface FlipsResult {
  rows: FlipRow[]; // the one that moves the result most first
  first: FlipRow | null; // the number to ask about first
}

export type StressResult = Record<StressId | 'base', { a: StressCell; b: StressCell }>;

export interface Client {
  lot(s: Scenario, seed: number, runs: number, signal?: AbortSignal): Promise<LotResult>;
  compare(a: Scenario, b: Scenario, seed: number, runs: number, signal?: AbortSignal): Promise<CompareResult>;
  sweep(s: Scenario, key: SweepKey, seed: number, signal?: AbortSignal): Promise<SweepPoint[]>;
  platform(meat: Scenario, roe: Scenario, plan: PlatformPlan, seed: number, signal?: AbortSignal): Promise<PlatformResult>;
  timeline(s: Scenario, seed: number, signal?: AbortSignal): Promise<TimelineResult>;
  grid(s: Scenario, seed: number, signal?: AbortSignal): Promise<GridResult>;
  needs(s: Scenario, seed: number, signal?: AbortSignal): Promise<NeedsResult>;
  flips(s: Scenario, seed: number, signal?: AbortSignal): Promise<FlipsResult>;
  incentive(s: Scenario, seed: number, signal?: AbortSignal): Promise<Incentive & { verdict: IncentiveVerdict }>;
  stress(a: Scenario, b: Scenario, seed: number, signal?: AbortSignal): Promise<StressResult>;
}

const URGENT = true; // answers a number the user is changing now
const BACKGROUND = false;

const SWEEP_RUNS = 20_000;
const FUTURES = 2_000;
const GRID_RUNS = 10_000;
const NEED_RUNS = 20_000; // one level takes over twenty runs of this size
const FLIP_RUNS = 20_000;
const DETAIL_RUNS = 100_000; // for the few numbers that are read closely

const NEED_KEYS: NeedKey[] = ['sellPrice', 'buyPrice', 'survivalPct', 'runningCost'];
const FLIP_KEYS: FlipRow['key'][] = [...UNCERTAIN_KEYS, 'labourPerCrabDay', 'equipmentPerCrabDay'];
const STRESS_IDS = ['base', 'price', 'disease', 'cost', 'all'] as const;

const width = (row: FlipRow) => Math.abs(row.meanHigh - row.meanLow);

// One job for every `size` of `total`; the last one takes what is left.
function split<T>(total: number, size: number, job: (index: number, n: number) => Promise<T>): Promise<T[]> {
  return Promise.all(Array.from({ length: Math.ceil(total / size) }, (_, i) => job(i, Math.min(size, total - i * size))));
}

export function createClient(pool: Pool): Client {
  return {
    lot: (s, seed, runs, signal) =>
      pool.call(URGENT, signal, async (run) => {
        const [blocks, driverBlocks] = await Promise.all([
          split(runs, BLOCK, (block, n) => run('runBlock', s, seed, block, n, false)),
          split(DRIVER_RUNS, BLOCK, (block, n) => run('runBlock', driverScenario(s), seed, block, n, true)),
        ]);
        return run('assembleLot', s, seed, blocks, driverBlocks);
      }),

    compare: (a, b, seed, runs, signal) =>
      pool.call(URGENT, signal, async (run) =>
        run('assembleCompare', await split(runs, BLOCK, (block, n) => run('compareBlock', a, b, seed, block, n))),
      ),

    sweep: (s, key, seed, signal) =>
      pool.call(BACKGROUND, signal, (run) =>
        Promise.all(sweepValues(s, key).map((x) => run('sweepPoint', s, key, x, seed, SWEEP_RUNS))),
      ),

    platform: (meat, roe, plan, seed, signal) =>
      pool.call(BACKGROUND, signal, async (run) => {
        const chunks = await split(FUTURES, FUTURES_PER_CHUNK, (chunk, futures) =>
          run('runPlatformChunk', meat, roe, plan, seed, chunk, futures),
        );
        return run('assemblePlatform', plan, chunks);
      }),

    timeline: (s, seed, signal) => pool.call(URGENT, signal, (run) => run('runTimeline', s, seed, BLOCK)),

    grid: (s, seed, signal) =>
      pool.call(BACKGROUND, signal, async (run) => {
        const cell = ({ allowance, sharePct }: GridRules, cellSeed: number, n: number) =>
          run('gridCell', s, allowance, sharePct, cellSeed, n);
        const [inForce, ...others] = await Promise.all(gridRules(s).map((rules) => cell(rules, seed, GRID_RUNS)));
        const current = inForce!; // only changed rules can fail to cover the feed
        const cells = others.filter((c) => c !== null);
        const fairest = fairestCell(s, [current, ...cells])!;
        const recheck = (await cell(fairest, seed === MAX_SEED ? 0 : seed + 1, DETAIL_RUNS))!;
        return { current, cells, fairest, recheck };
      }),

    needs: (s, seed, signal) =>
      pool.call(BACKGROUND, signal, async (run) => {
        const [priceCushion, ...needs] = await Promise.all([
          run('investorPriceCushion', s, seed, NEED_RUNS),
          ...NEED_KEYS.map((key) => run('neededLevel', s, key, seed, NEED_RUNS)),
        ]);
        return { needs, priceCushion };
      }),

    flips: (s, seed, signal) =>
      pool.call(BACKGROUND, signal, async (run) => {
        const rows = await Promise.all(FLIP_KEYS.map((key) => run('flipRow', s, key, seed, FLIP_RUNS)));
        return { rows: rows.toSorted((a, b) => width(b) - width(a)), first: measureFirst(rows) };
      }),

    incentive: (s, seed, signal) =>
      pool.call(BACKGROUND, signal, async (run) => {
        const points = await Promise.all(INCENTIVE_LEVELS.map((level) => run('incentivePoint', s, level, seed, DETAIL_RUNS)));
        return { ...assembleIncentive(points), verdict: incentiveVerdict(points) };
      }),

    stress: (a, b, seed, signal) =>
      pool.call(BACKGROUND, signal, async (run) => {
        const cases = STRESS_IDS.map(async (id) => {
          const [ofA, ofB] = await Promise.all([a, b].map((s) => run('stressCell', s, id, seed, DETAIL_RUNS)));
          return [id, { a: ofA, b: ofB }];
        });
        return Object.fromEntries(await Promise.all(cases)) as StressResult;
      }),
  };
}

// One core stays free for the page itself.
export const poolSize = (cores: number | undefined): number => Math.min(Math.max((cores ?? 1) - 1, 1), 12);

let client: Client | undefined;

// One set of workers for the whole page.
export function getClient(): Client {
  client ??= createClient(
    new Pool(() => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }), poolSize(navigator.hardwareConcurrency)),
  );
  return client;
}
