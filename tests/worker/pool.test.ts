import { describe, expect, test, vi } from 'vitest';
import {
  assembleCompare,
  assembleLot,
  compareBlock,
  DRIVER_RUNS,
  driverScenario,
  sweepPoint,
  sweepValues,
} from '../../src/engine/analysis';
import { defaultScenario } from '../../src/engine/defaults';
import type { PlatformPlan } from '../../src/engine/platform';
import { BLOCK, runBlock } from '../../src/engine/simulate';
import type { Scenario } from '../../src/engine/types';
import { createClient, poolSize, type Client } from '../../src/worker/client';
import { Pool, WorkerFailure, type WorkerPort } from '../../src/worker/pool';
import { buffersOf, type jobs } from '../../src/worker/protocol';
import { FakeWorkers } from './fakeWorker';

const meat = defaultScenario('meat');
const roe = defaultScenario('roe');
const dearer: Scenario = { ...roe, rules: { ...roe.rules, platformFeePct: 5 } };
const plan: PlatformPlan = { batchesPerMonth: 20, roeShare: 0.5, fixedCostPerMonth: 1e7, marketShare: 0.5, diseaseShare: 0.3 };

const setUp = (size: number, workers = new FakeWorkers()) => ({
  workers,
  client: createClient(new Pool(workers.spawn, size)),
});
const failure = (promise: Promise<unknown>): Promise<Error> =>
  promise.then(
    () => Promise.reject(new Error('expected a rejection')),
    (error: Error) => error,
  );

const RUNS = 25_000; // two full blocks and a half
const sizes = [BLOCK, BLOCK, BLOCK / 2];

describe('results', () => {
  const direct = {
    lot: assembleLot(
      roe,
      7,
      sizes.map((n, block) => runBlock(roe, 7, block, n, false)),
      Array.from({ length: DRIVER_RUNS / BLOCK }, (_, block) => runBlock(driverScenario(roe), 7, block, BLOCK, true)),
    ),
    compare: assembleCompare(sizes.map((n, block) => compareBlock(roe, dearer, 7, block, n))),
    sweep: sweepValues(roe, 'platformFeePct').map((x) => sweepPoint(roe, 'platformFeePct', x, 7, 20_000)),
  };

  test.each([1, 4, 9])('%i workers give what the engine gives when called directly', async (size) => {
    const { client, workers } = setUp(size);
    const [lot, compare, sweep] = await Promise.all([
      client.lot(roe, 7, RUNS),
      client.compare(roe, dearer, 7, RUNS),
      client.sweep(roe, 'platformFeePct', 7),
    ]);
    expect(lot).toEqual(direct.lot);
    expect(compare).toEqual(direct.compare);
    expect(sweep).toEqual(direct.sweep);
    expect(workers.started).toBe(size);
    expect(workers.mostRunning).toBe(size);
  });

  test('the platform run cuts 2,000 futures into 20 chunks of 100, for any number of workers, and joins them in order', async () => {
    let seen: number[][] = [];
    const workers = (size: number) => setUp(
      size,
      new FakeWorkers({
        runPlatformChunk: (...[, , , seed, chunk, futures]) => ({ seed, chunk, futures }) as never,
        assemblePlatform: (_, chunks) => {
          seen = (chunks as unknown as { seed: number; chunk: number; futures: number }[]).map((c) => [c.seed, c.chunk, c.futures]);
          return 'assembled' as never;
        },
      }),
    );
    for (const size of [1, 4, 9]) {
      expect(await workers(size).client.platform(meat, roe, plan, 7)).toBe('assembled');
      expect(seen).toEqual(Array.from({ length: 20 }, (_, chunk) => [7, chunk, 100]));
    }
  });

  test('assembly runs in a worker', async () => {
    const { client, workers } = setUp(2);
    await client.lot(roe, 7, BLOCK);
    expect(workers.names()).toEqual(['runBlock', 'runBlock', 'runBlock', 'assembleLot']);
    // Three blocks of eight arrays, and eleven draws in each of the two driver blocks: moved, not copied.
    expect(workers.moved).toEqual([0, 0, 0, 3 * 8 + 2 * 11]);
  });
});

describe('stopping a call', () => {
  test('rejects with AbortError at once, hands out nothing more, and later calls still run', async () => {
    const { client, workers } = setUp(2);
    const stop = new AbortController();
    const stopped = failure(client.lot(roe, 7, 1_000_000, stop.signal));
    await vi.waitFor(() => expect(workers.posted.length).toBeGreaterThan(5));
    const handedOut = workers.posted.length;
    stop.abort();
    expect((await stopped).name).toBe('AbortError');
    expect(workers.posted.length).toBe(handedOut);

    const next = await client.lot(roe, 7, BLOCK);
    expect(next.runs).toBe(BLOCK);
    expect(workers.posted.length).toBe(handedOut + 4);
    expect(workers.started).toBe(2);
  });

  test('a call whose signal is already stopped starts no work', async () => {
    const { client, workers } = setUp(2);
    expect((await failure(client.lot(roe, 7, BLOCK, AbortSignal.abort()))).name).toBe('AbortError');
    expect(workers.posted).toEqual([]);
  });

  test('stopping one call leaves another one alone', async () => {
    const { client } = setUp(2);
    const stop = new AbortController();
    const stopped = failure(client.sweep(roe, 'sellPrice', 7, stop.signal));
    const kept = client.lot(roe, 7, BLOCK);
    stop.abort();
    expect((await stopped).name).toBe('AbortError');
    expect((await kept).runs).toBe(BLOCK);
  });
});

describe('priority', () => {
  const idle = { runPlatformChunk: () => 0 as never, assemblePlatform: () => 0 as never };

  test('a lot run goes ahead of the waiting jobs of a background call', async () => {
    const { client, workers } = setUp(1, new FakeWorkers(idle));
    const background = client.platform(meat, roe, plan, 7);
    await vi.waitFor(() => expect(workers.posted.length).toBeGreaterThan(2));
    const before = workers.posted.length;
    await client.lot(roe, 7, BLOCK);
    // One job may already be running when the lot arrives, and one may start while its assembly is asked for.
    const between = workers.names().slice(before).filter((name) => name === 'runPlatformChunk');
    expect(between.length).toBeLessThanOrEqual(2);
    await background;
  });

  test('background calls leave one worker free, so a lot run starts at once', async () => {
    const { client, workers } = setUp(3, new FakeWorkers(idle));
    const background = client.platform(meat, roe, plan, 7);
    expect(workers.posted.length).toBe(2);
    const lot = client.lot(roe, 7, BLOCK);
    expect(workers.names()).toEqual(['runPlatformChunk', 'runPlatformChunk', 'runBlock']);
    await Promise.all([background, lot]);
  });
});

describe('failures', () => {
  test('an error in the work rejects with its message, drops the rest of the call and spares the worker', async () => {
    const workers = new FakeWorkers({
      sweepPoint: () => {
        throw new RangeError('broken on purpose');
      },
    });
    const { client } = setUp(2, workers);
    expect((await failure(client.sweep(roe, 'sellPrice', 7))).message).toBe('broken on purpose');
    expect((await client.lot(roe, 7, BLOCK)).runs).toBe(BLOCK);
    expect(workers.names().filter((name) => name === 'sweepPoint').length).toBeLessThanOrEqual(3);
    expect(workers.terminated).toBe(0);
  });

  // The failing job is the last one of its call here, so no other job can carry the error out.
  const broken = () => {
    throw new RangeError('broken on purpose');
  };
  test.each<[string, Partial<typeof jobs>, (client: Client) => Promise<unknown>]>([
    ['joining a lot', { assembleLot: broken }, (client) => client.lot(roe, 7, BLOCK)],
    ['joining a comparison', { assembleCompare: broken }, (client) => client.compare(roe, dearer, 7, BLOCK)],
    ['the only block of a comparison', { compareBlock: broken }, (client) => client.compare(roe, dearer, 7, BLOCK)],
    ['joining a platform year', { assemblePlatform: broken }, (client) => client.platform(meat, roe, plan, 7)],
  ])('an error in %s rejects too, and the pool goes on', async (_, table, ask) => {
    const { client } = setUp(2, new FakeWorkers(table));
    expect((await failure(ask(client))).message).toBe('broken on purpose');
    expect(await client.sweep(roe, 'platformFeePct', 7)).toHaveLength(11);
  });

  test('a call of a single job rejects when the browser refuses to create a worker', async () => {
    const client = createClient(new Pool(() => { throw new DOMException('blocked', 'SecurityError'); }, 2));
    expect((await failure(client.compare(roe, dearer, 7, BLOCK))).message).toMatch(/Không khởi động được/);
  });

  test('a worker that fails while it is handed a job rejects the call', async () => {
    const workers = new FakeWorkers();
    let failing = true;
    const spawn = (): WorkerPort => {
      const worker = workers.spawn();
      const send = worker.postMessage;
      worker.postMessage = (...message) =>
        failing ? worker.onerror?.({ preventDefault() {} } as ErrorEvent) : send(...message);
      return worker;
    };
    const client = createClient(new Pool(spawn, 2));
    expect(await failure(client.lot(roe, 7, BLOCK))).toBeInstanceOf(WorkerFailure);
    failing = false;
    expect((await client.lot(roe, 7, BLOCK)).runs).toBe(BLOCK);
  });

  test('a request that cannot be sent rejects and does not cost a worker', async () => {
    const { client, workers } = setUp(1);
    const odd = { ...roe, extra: () => 0 } as Scenario;
    expect((await failure(client.compare(odd, roe, 7, BLOCK))).message).toMatch(/clone/i);
    expect((await client.lot(roe, 7, BLOCK)).runs).toBe(BLOCK);
    expect(workers.started).toBe(1);
  });

  test('a platform plan outside its limits rejects with the message of the engine', async () => {
    const { client } = setUp(2);
    const { message } = await failure(client.platform(meat, roe, { ...plan, batchesPerMonth: 0 }, 7));
    expect(message).toBe('plan.batchesPerMonth: Nhập số nguyên từ 1 đến 100.');
  });

  test('a crash says in Vietnamese what to do, and a new worker takes over', async () => {
    let crashes = 1;
    const workers = new FakeWorkers({}, (request, worker) => {
      if (request.name !== 'assembleLot' || crashes-- <= 0) return false;
      worker.onerror?.({ message: 'out of memory', preventDefault() {} } as ErrorEvent);
      return true;
    });
    const { client } = setUp(2, workers);
    const { message } = await failure(client.lot(roe, 7, BLOCK));
    expect(message).toMatch(/dừng đột ngột/);
    expect(message).toMatch(/Thử lại/);
    expect(workers.terminated).toBe(1);

    expect((await client.lot(roe, 7, BLOCK)).runs).toBe(BLOCK);
    expect(workers.started).toBe(3);
  });

  test('a worker script that does not load says so, and the next call starts new workers', async () => {
    let offline = true;
    const workers = new FakeWorkers({}, (_, worker) => {
      if (offline) worker.onerror?.({ preventDefault() {} } as ErrorEvent);
      return offline;
    });
    const { client } = setUp(4, workers);
    expect((await failure(client.lot(roe, 7, BLOCK))).message).toMatch(/Không khởi động được.*tải lại trang/i);
    offline = false;
    expect((await client.lot(roe, 7, BLOCK)).runs).toBe(BLOCK);
  });

  test('a browser that refuses to create a worker says so, and the next call tries again', async () => {
    const workers = new FakeWorkers();
    let refused = 0;
    const spawn = (): WorkerPort => {
      if (refused++ === 0) throw new DOMException('blocked', 'SecurityError');
      return workers.spawn();
    };
    const client = createClient(new Pool(spawn, 2));
    expect((await failure(client.lot(roe, 7, BLOCK))).message).toMatch(/Không khởi động được/);
    expect(refused).toBe(1);
    expect((await client.lot(roe, 7, BLOCK)).runs).toBe(BLOCK);
  });
});

test('buffersOf finds every array of a message once', () => {
  const a = new Float64Array(2);
  const b = new Uint8Array(3);
  expect([...buffersOf({ list: [{ a }, null, 'text', 5], b, again: a, view: new Float64Array(a.buffer) })]).toEqual([a.buffer, b.buffer]);
});

test.each([
  [undefined, 1],
  [1, 1],
  [2, 1],
  [8, 7],
  [16, 12],
])('a machine that reports %s cores gets %i workers', (cores, size) => {
  expect(poolSize(cores)).toBe(size);
});
