// The client calls behind the page "Có ổn không", against the engine called directly. Both sides use a
// twentieth of the batches that the client asks for, which keeps this quick; the full numbers are
// checked on their own.
import { describe, expect, test } from 'vitest';
import { defaultScenario } from '../../src/engine/defaults';
import type { PlatformPlan } from '../../src/engine/platform';
import { MAX_SEED } from '../../src/engine/simulate';
import { UNCERTAIN_KEYS } from '../../src/engine/types';
import {
  allowancePerCrabDay,
  assembleIncentive,
  fairestCell,
  flipRow,
  gridCell,
  gridRules,
  INCENTIVE_LEVELS,
  incentivePoint,
  incentiveVerdict,
  investorPriceCushion,
  measureFirst,
  neededLevel,
  stressCell,
  withRules,
} from '../../src/engine/viability';
import { createClient, type Client } from '../../src/worker/client';
import { Pool } from '../../src/worker/pool';
import { FakeWorkers } from './fakeWorker';

const roe = defaultScenario('roe');
const meat = defaultScenario('meat');
const fairer = withRules(roe, 1_000, 25)!;
const SEED = 7;
const LESS = 20;

function setUp(size: number) {
  const workers = new FakeWorkers({
    gridCell: (s, allowance, sharePct, seed, n) => gridCell(s, allowance, sharePct, seed, n / LESS),
    neededLevel: (s, key, seed, n) => neededLevel(s, key, seed, n / LESS),
    investorPriceCushion: (s, seed, n) => investorPriceCushion(s, seed, n / LESS),
    flipRow: (s, key, seed, n) => flipRow(s, key, seed, n / LESS),
    incentivePoint: (s, survivalPct, seed, n) => incentivePoint(s, survivalPct, seed, n / LESS),
    stressCell: (s, id, seed, n) => stressCell(s, id, seed, n / LESS),
  });
  return { workers, client: createClient(new Pool(workers.spawn, size)) };
}
const batches = (workers: FakeWorkers) => [...new Set(workers.posted.map(({ args }) => args.at(-1)))];

describe.each([1, 4])('with %i workers', (size) => {
  test('grid tries the rules in force and the whole grid, then runs the fairest again on other batches', async () => {
    const { client, workers } = setUp(size);
    // At 60,000 đ per kg of feed the lowest allowances do not cover the feed, so some cells do not exist.
    const s = { ...roe, rules: { ...roe.rules, feedPricePerKg: 60_000 } };
    const [current, ...cells] = gridRules(s).map((r) => gridCell(s, r.allowance, r.sharePct, SEED, 10_000 / LESS));
    const found = cells.filter((cell) => cell !== null);
    expect(found.length).toBeLessThan(cells.length);
    const fairest = fairestCell(s, [current!, ...found])!;
    const recheck = gridCell(s, fairest.allowance, fairest.sharePct, SEED + 1, 100_000 / LESS);

    expect(await client.grid(s, SEED)).toEqual({ current, cells: found, fairest, recheck });
    expect(batches(workers)).toEqual([10_000, 100_000]);
  });

  test('needs asks for the four levels and the price cushion', async () => {
    const { client, workers } = setUp(size);
    expect(await client.needs(roe, SEED)).toEqual({
      needs: (['sellPrice', 'buyPrice', 'survivalPct', 'runningCost'] as const).map((key) => neededLevel(roe, key, SEED, 1_000)),
      priceCushion: investorPriceCushion(roe, SEED, 1_000),
    });
    expect(batches(workers)).toEqual([20_000]);
  });

  test('flips lists thirteen numbers, the one that moves the result most first', async () => {
    const { client, workers } = setUp(size);
    const { rows, first } = await client.flips(roe, SEED);
    const keys = [...UNCERTAIN_KEYS, 'labourPerCrabDay', 'equipmentPerCrabDay'] as const;
    const direct = keys.map((key) => flipRow(roe, key, SEED, 1_000));
    expect(rows).toHaveLength(13);
    for (const row of direct) expect(rows).toContainEqual(row);
    const widths = rows.map((row) => Math.abs(row.meanHigh - row.meanLow));
    expect(widths).toEqual(widths.toSorted((a, b) => b - a));
    expect(first).toEqual(measureFirst(direct));
    expect(batches(workers)).toEqual([20_000]);
  });

  test('incentive gives the line over survival with its verdict', async () => {
    const { client, workers } = setUp(size);
    const points = INCENTIVE_LEVELS.map((level) => incentivePoint(roe, level, SEED, 5_000));
    expect(await client.incentive(roe, SEED)).toEqual({ ...assembleIncentive(points), verdict: incentiveVerdict(points) });
    expect(batches(workers)).toEqual([100_000]);
  });

  test('stress puts both scenarios through the same five cases', async () => {
    const { client, workers } = setUp(size);
    const cell = (id: Parameters<typeof stressCell>[1]) => ({
      a: stressCell(roe, id, SEED, 5_000),
      b: stressCell(fairer, id, SEED, 5_000),
    });
    expect(await client.stress(roe, fairer, SEED)).toEqual({
      base: cell('base'),
      price: cell('price'),
      disease: cell('disease'),
      cost: cell('cost'),
      all: cell('all'),
    });
    expect(batches(workers)).toEqual([100_000]);
  });
});

test('the rules in force can be the fairest', async () => {
  const inForce = allowancePerCrabDay(roe);
  const workers = new FakeWorkers({
    gridCell: (_, allowance, sharePct, seed, n) => ({ allowance, sharePct, seed, n, worst: allowance === inForce ? 0.1 : 0.2 }) as never,
  });
  const { current, fairest, recheck } = await createClient(new Pool(workers.spawn, 4)).grid(roe, SEED);
  expect(fairest).toEqual(current);
  expect(recheck).toMatchObject({ allowance: inForce, sharePct: 20, seed: SEED + 1, n: 100_000 });
});

test('the check of the fairest rules after the last seed uses seed 0', async () => {
  const { client, workers } = setUp(4);
  await client.grid(roe, MAX_SEED);
  expect(workers.posted.at(-1)!.args.at(-2)).toBe(0);
});

const plan: PlatformPlan = { batchesPerMonth: 20, roeShare: 0.5, fixedCostPerMonth: 1e7, marketShare: 0.5, diseaseShare: 0.3 };
const background: [string, (client: Client, signal: AbortSignal) => Promise<unknown>][] = [
  ['sweep', (c, signal) => c.sweep(roe, 'sellPrice', SEED, signal)],
  ['platform', (c, signal) => c.platform(meat, roe, plan, SEED, signal)],
  ['grid', (c, signal) => c.grid(roe, SEED, signal)],
  ['needs', (c, signal) => c.needs(roe, SEED, signal)],
  ['flips', (c, signal) => c.flips(roe, SEED, signal)],
  ['incentive', (c, signal) => c.incentive(roe, SEED, signal)],
  ['stress', (c, signal) => c.stress(roe, fairer, SEED, signal)],
];

test.each(background)('%s leaves a worker free for a lot run and stops when told', async (_, ask) => {
  const { client, workers } = setUp(3);
  const stop = new AbortController();
  const stopped = ask(client, stop.signal).catch((error: Error) => error.name);
  expect(workers.posted.length).toBe(2);
  const lot = client.lot(roe, SEED, 10_000);
  expect(workers.names()[2]).toBe('runBlock');
  stop.abort();
  expect(await stopped).toBe('AbortError');
  await lot;
  expect(workers.names().slice(2)).toEqual(['runBlock', 'runBlock', 'runBlock', 'assembleLot']);
});
