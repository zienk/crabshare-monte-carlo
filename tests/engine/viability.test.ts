import { describe, expect, test } from 'vitest';
import check from '../../fixtures/python-check.json';
import { defaultScenario } from '../../src/engine/defaults';
import { BLOCK, PARTIES, runBlock, type Party } from '../../src/engine/simulate';
import { summarize, type PartySummary } from '../../src/engine/stats';
import type { Scenario } from '../../src/engine/types';
import { verdictOf, verdicts, type Verdict } from '../../src/engine/viability';

const meat = defaultScenario('meat');
const roe = defaultScenario('roe');

// The first n batches of a seed, from runBlock alone.
function batches(s: Scenario, seed: number, n: number): Record<Party, number[]> {
  const out: Record<Party, number[]> = { investor: [], farmer: [], platform: [] };
  for (let block = 0; block * BLOCK < n; block++) {
    const r = runBlock(s, seed, block, Math.min(BLOCK, n - block * BLOCK), false);
    for (const party of PARTIES) out[party].push(...r[party]);
  }
  return out;
}

function summaries(s: Scenario, seed: number, n: number): Record<Party, PartySummary> {
  const r = batches(s, seed, n);
  const of = (party: Party) => summarize(Float64Array.from(r[party]).sort());
  return { investor: of('investor'), farmer: of('farmer'), platform: of('platform') };
}

describe('verdict', () => {
  const summary = (mean: number, loss: number, seMean = 1): PartySummary => ({
    mean, loss, seMean, se: 0, p5: 0, p25: 0, p50: 0, p75: 0, p95: 0, cvar5: 0,
  });

  test.each<[string, number, number, number, Verdict]>([
    ['gains on average, fewer than half lose', 1000, 0.4999, 100, 'ok'],
    ['gains on average, exactly half lose', 1000, 0.5, 100, 'shaky'],
    ['gains on average, most lose', 1000, 0.8, 100, 'shaky'],
    ['loses on average, fewer than half lose', -1000, 0.4999, 100, 'shaky'],
    ['loses on average, exactly half lose', -1000, 0.5, 100, 'bad'],
    ['loses on average, most lose', -1000, 0.8, 100, 'bad'],
    ['mean within two standard errors above 0', 1000, 0.1, 600, 'unclear'],
    ['mean within two standard errors below 0', -1000, 0.9, 600, 'unclear'],
    ['mean exactly two standard errors from 0', 1000, 0.1, 500, 'unclear'],
    ['mean just over two standard errors from 0', 1000, 0.1, 499, 'ok'],
    ['every batch gives exactly 0', 0, 0, 0, 'unclear'],
    ['every batch gives the same gain', 1, 0, 0, 'ok'],
  ])('%s', (_, mean, loss, seMean, expected) => {
    expect(verdictOf(summary(mean, loss, seMean))).toBe(expected);
  });

  test('CrabShare has no verdict until its cost is entered; 0 counts as entered', () => {
    const parties = { investor: summary(5, 0.1), farmer: summary(-5, 0.9), platform: summary(5, 0) };
    expect(verdicts(roe, { parties })).toEqual({ investor: 'ok', farmer: 'bad', platform: 'missing' });
    expect(verdicts({ ...roe, platformCostPerBatch: 0 }, { parties }).platform).toBe('ok');
  });

  test.each([
    ['roe', roe, 'ok', check.scenarios['roe-default']],
    ['meat', meat, 'bad', check.scenarios['meat-default']],
  ] as const)('the default %s scenario agrees with the independent Python model', (_, s, investor, python) => {
    const result = verdicts(s, { parties: summaries(s, 1, 100_000) });
    // The rule of spec 10.1 on Python's numbers, written out rather than taken from verdictOf.
    const { mean, meanSe, loss } = python.farmer;
    expect(Math.abs(mean)).toBeGreaterThan(2 * meanSe);
    const farmer = mean > 0 ? (loss < 0.5 ? 'ok' : 'shaky') : loss < 0.5 ? 'shaky' : 'bad';
    expect(result).toEqual({ investor, farmer, platform: 'missing' });
  });
});
