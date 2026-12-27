// The saved results: made here by `npm run demo-fixture`, and made again by a unit test that compares.
import { createClient } from '../../worker/client';
import { Pool, type WorkerPort } from '../../worker/pool';
import { answer } from '../../worker/protocol';
import { runChecks, type Checks, type GoldenFile, type PythonFile } from './checks';
import { askAll, RUNS, SEED, type Results } from './results';

export interface Saved {
  seed: number;
  runs: number;
  results: Results;
  checks: Checks;
}

/** Answers in the same thread, for a place without workers. */
function inline(): WorkerPort {
  const port: WorkerPort = {
    onmessage: null,
    onerror: null,
    onmessageerror: null,
    terminate() {},
    postMessage: (request) => queueMicrotask(() => port.onmessage?.({ data: answer(request) } as MessageEvent)),
  };
  return port;
}

export async function makeSaved(golden: GoldenFile, python: PythonFile): Promise<Saved> {
  const results: Partial<Results> = {};
  await askAll(createClient(new Pool(inline, 1)), (part) => Object.assign(results, part));
  return { seed: SEED, runs: RUNS, results: results as Results, checks: runChecks(golden, python) };
}
