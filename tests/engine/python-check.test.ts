// The model against an independent Python program that was written from the spec alone (spec section 8).
import { describe, expect, test } from 'vitest';
import fixture from '../../fixtures/python-check.json';
import { defaultScenario } from '../../src/engine/defaults';
import { BLOCK, FLAG, PARTIES, runBlock } from '../../src/engine/simulate';
import { shareBelow, summarize } from '../../src/engine/stats';
import type { Scenario } from '../../src/engine/types';

const RUNS = 200_000;
const SEED = 1;
const LIMIT = 4; // combined standard errors

const roe = defaultScenario('roe');
const scenarios: Record<keyof typeof fixture.scenarios, Scenario> = {
  'meat-default': defaultScenario('meat'),
  'roe-default': roe,
  'roe-liquidate50': { ...roe, rules: { ...roe.rules, liquidateAtPct: 50 } },
  'meat-triangular': { ...defaultScenario('meat'), shape: 'triangular' },
};

// Both sides ran the same number of batches, so the difference has √2 times the error of one side.
// `rounding` is 1 đ for money and 0 for shares.
function expectClose(ours: number, python: number, se: number, rounding: number): void {
  if (se === 0) expect(ours).toBe(python);
  else expect(Math.abs(ours - python)).toBeLessThanOrEqual(LIMIT * Math.SQRT2 * se + rounding);
}

// Quantiles are compared as a share of batches, not in money: the 5% of batches with a mass death leave
// a gap at P5, where a small difference in share is a large one in đồng.
function expectQuantile(sorted: Float64Array, q: number, p: number): void {
  const below = shareBelow(sorted, q);
  const upTo = sorted.filter((x) => x <= q).length / RUNS;
  if (below <= p && p <= upTo) return; // q sits on a value that several batches share
  expect(Math.abs(below - p)).toBeLessThanOrEqual(LIMIT * Math.sqrt((2 * p * (1 - p)) / RUNS));
}

test('the fixture has the same number of batches as this test', () => {
  expect(fixture.runs).toBe(RUNS);
});

describe.each(Object.keys(scenarios) as (keyof typeof scenarios)[])('%s agrees with Python', (name) => {
  const python = fixture.scenarios[name];
  const blocks = Array.from({ length: RUNS / BLOCK }, (_, block) => runBlock(scenarios[name], SEED, block, BLOCK, false));

  test.each(PARTIES)('%s', (party) => {
    const sorted = new Float64Array(RUNS);
    blocks.forEach((block, i) => sorted.set(block[party], i * BLOCK));
    sorted.sort();
    const ours = summarize(sorted);
    const theirs = python[party];
    expectClose(ours.loss, theirs.loss, theirs.lossSe, 0);
    expectClose(ours.mean, theirs.mean, theirs.meanSe, 1);
    expectClose(ours.cvar5, theirs.cvar5, theirs.cvar5Se, 1);
    expectQuantile(sorted, theirs.p5, 0.05);
    expectQuantile(sorted, theirs.p50, 0.5);
    expectQuantile(sorted, theirs.p95, 0.95);
  });

  test.each([
    ['massDeath', FLAG.MASS_DEATH],
    ['liquidated', FLAG.LIQUIDATED],
    ['shortage', FLAG.SHORTAGE],
  ] as const)('share of batches: %s', (key, flag) => {
    const count = blocks.reduce((sum, block) => sum + block.flags.reduce((n, f) => (f & flag ? n + 1 : n), 0), 0);
    expectClose(count / RUNS, python[key], python[`${key}Se`], 0);
  });
});
