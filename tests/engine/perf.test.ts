import { expect, test } from 'vitest';
import { assembleLot, DRIVER_RUNS, driverScenario } from '../../src/engine/analysis';
import { defaultScenario } from '../../src/engine/defaults';
import { BLOCK, runBlock } from '../../src/engine/simulate';

const LIMIT_MS = 1500;

// About 0.5 s on the machine this was written on. Other programs can slow one try down, so the
// best of up to three counts.
test('100,000 batches with their drivers and assembly take under 1.5 s on one thread', () => {
  const s = defaultScenario('roe');
  const blocks = (scenario: typeof s, runs: number, keepDraws: boolean) =>
    Array.from({ length: runs / BLOCK }, (_, block) => runBlock(scenario, 1, block, BLOCK, keepDraws));
  let best = Infinity;
  for (let tries = 0; tries < 3 && best >= LIMIT_MS; tries++) {
    const start = performance.now();
    const lot = assembleLot(s, 1, blocks(s, 100_000, false), blocks(driverScenario(s), DRIVER_RUNS, true));
    best = Math.min(best, performance.now() - start);
    expect(lot.runs).toBe(100_000);
  }
  console.log(`100,000 batches: ${Math.round(best)} ms`);
  expect(best).toBeLessThan(LIMIT_MS);
}, 60_000);
