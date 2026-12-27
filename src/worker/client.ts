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
import { BLOCK } from '../engine/simulate';
import type { Scenario } from '../engine/types';
import { Pool } from './pool';

export interface Client {
  lot(s: Scenario, seed: number, runs: number, signal?: AbortSignal): Promise<LotResult>;
  compare(a: Scenario, b: Scenario, seed: number, runs: number, signal?: AbortSignal): Promise<CompareResult>;
  sweep(s: Scenario, key: SweepKey, seed: number, signal?: AbortSignal): Promise<SweepPoint[]>;
  platform(meat: Scenario, roe: Scenario, plan: PlatformPlan, seed: number, signal?: AbortSignal): Promise<PlatformResult>;
}

const URGENT = true; // answers a number the user is changing now
const BACKGROUND = false;

const SWEEP_RUNS = 20_000;
const FUTURES = 2_000;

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
