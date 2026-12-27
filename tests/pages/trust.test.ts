import { describe, expect, test } from 'vitest';
import golden from '../../fixtures/settlement-golden.json?raw';
import { assembleLot, type LotResult } from '../../src/engine/analysis';
import { evaluate, trace } from '../../src/engine/batch';
import { defaultScenario } from '../../src/engine/defaults';
import { driverScenario } from '../../src/engine/analysis';
import { modeInputs } from '../../src/engine/draws';
import { BLOCK, MAX_SEED, runBlock } from '../../src/engine/simulate';
import type { BatchInputs, Scenario } from '../../src/engine/types';
import { changeCount, changeDetail, changesOf, conclude, meanRange, variantsOf, type Conclusion, type Rerun } from '../../src/pages/trust/conclusion';
import { extremes } from '../../src/pages/trust/extremes';
import { headline } from '../../src/pages/trust/Overview';
import { compareCases, sameAsSettle, type ParityFile } from '../../src/pages/trust/parity';
import { checkRows, closest, PYTHON_CASES, PYTHON_RUNS } from '../../src/pages/trust/python';
import { GROUPS, randomBatch, resultText, sampleInvestors, wordsOf } from '../../src/pages/trust/worked';

const meat = defaultScenario('meat');
const roe = defaultScenario('roe');

function lotOf(s: Scenario, seed: number, runs: number): LotResult {
  const blocks = Array.from({ length: Math.ceil(runs / BLOCK) }, (_, k) => runBlock(s, seed, k, Math.min(BLOCK, runs - k * BLOCK), false));
  return assembleLot(s, seed, blocks, [runBlock(driverScenario(s), seed, 0, 1_000, true)]);
}

describe('comparison with the C# answers', () => {
  const file = JSON.parse(golden) as ParityFile;

  test('all 3,000 cases are the same', () => {
    const result = compareCases(file);
    expect(result).toMatchObject({ cases: 3000, mismatches: 0, firstMismatches: [], commit: file.crabshareCommit });
    expect(result.numbers).toBeGreaterThan(5 * 3000);
    expect(result.losses).toBeGreaterThan(500);
    expect(result.capped).toBeGreaterThan(100);
    expect(result.capped).toBeLessThan(result.losses);
    // The short form inside the simulation is compared too, with batches of its own.
    expect(result).toMatchObject({ batches: 3000, batchMismatches: 0 });
  });

  test('a batch the simulation divides differently by one đồng is noticed', () => {
    const o = evaluate(roe, modeInputs(roe));
    expect(o.remuneration).toBeGreaterThan(0);
    expect(sameAsSettle(o)).toBe(true);
    expect(sameAsSettle({ ...o, remuneration: o.remuneration - 1 })).toBe(false);
    expect(sameAsSettle({ ...o, investor: o.investor + 1 })).toBe(false);
  });

  test('one đồng in one answer is found, and its place is named', () => {
    const cases = file.cases.slice(0, 20).map((c) => structuredClone(c));
    cases[6].result.lines[0].profitShare += 1;
    expect(compareCases({ ...file, cases })).toMatchObject({ cases: 20, mismatches: 1, firstMismatches: [7] });
  });
});

test('the headline claims the checks only once all of them passed', () => {
  const [yes, no, open] = [{ passed: true }, { passed: false }, { passed: undefined }];
  expect(headline([yes, yes], false)).toBe('Phép tính đã được kiểm, dự báo thì chưa');
  expect(headline([yes, open], false)).toContain('Đang kiểm');
  expect(headline([yes, open], true)).toContain('Chưa kiểm xong');
  for (const others of [yes, open]) expect(headline([others, no], true)).toContain('không đạt');
});

describe('comparison with the Python program', () => {
  const { key, scenario } = PYTHON_CASES[0];
  const lot = lotOf(scenario, 1, PYTHON_RUNS);

  test('84 numbers are compared, and those of the first case are inside their limits', () => {
    const rows = checkRows(key, lot);
    expect(rows).toHaveLength(21);
    expect(rows.length * PYTHON_CASES.length).toBe(84);
    expect(rows.filter(({ ok }) => !ok)).toEqual([]);
    expect(closest(rows)).toBeGreaterThan(0);
    expect(closest(rows)).toBeLessThan(1);
  });

  test('another scenario does not pass as this one', () => {
    const wrong = checkRows('roe-default', lot);
    expect(wrong.filter(({ ok }) => !ok).length).toBeGreaterThan(10);
    expect(closest(wrong)).toBeGreaterThan(1);
  });

  test('a number that cannot vary has to be equal', () => {
    const row = checkRows(key, lot).find(({ label }) => label === 'Lô dừng nuôi sớm')!;
    expect(row).toMatchObject({ limit: 0, ours: 0, python: 0, ok: true });
  });
});

describe('does the conclusion change', () => {
  const lot = lotOf(meat, 1, 10_000);

  test('five other seeds, the other shape and no correlations are tried', () => {
    const variants = variantsOf(meat, 1);
    expect(variants.map(({ seed }) => seed)).toEqual([2, 3, 4, 5, 6, 1, 1]);
    expect(variants[5].scenario.shape).toBe('triangular');
    expect(variants[6].scenario).toMatchObject({ corrBuySell: 0, corrMarketDiscount: 0, shape: 'pert' });
    expect(variantsOf(meat, MAX_SEED).map(({ seed }) => seed).slice(0, 2)).toEqual([0, 1]);
    expect(variantsOf({ ...meat, shape: 'triangular' }, 1)[5].scenario.shape).toBe('pert');
    // Without correlations there is nothing to take away.
    expect(variantsOf(driverScenario(meat), 1)).toHaveLength(6);
  });

  test('a verdict that differs is named with the party and both verdicts', () => {
    const base = conclude(meat, lot);
    expect(base.verdict).toMatchObject({ farmer: 'bad', platform: 'missing' });
    const [a, b, c] = variantsOf(meat, 1);
    const flipped: Conclusion = { ...base, verdict: { ...base.verdict, total: 'ok', farmer: 'shaky' } };
    const reruns: Rerun[] = [{ variant: a, ...base }, { variant: b, ...flipped }, { variant: c, ...base }];
    const changes = changesOf(base, reruns);
    expect(changes.map(({ variant, who, from, to }) => [variant.key, who, from, to])).toEqual([
      ['seed2', 'farmer', 'bad', 'shaky'],
      ['seed2', 'total', base.verdict.total, 'ok'],
    ]);
    expect(changeCount(changes, 3)).toBe('Có đổi ở 1 trên 3 lần chạy lại');
    expect(changeCount([], 3)).toBe('Không đổi ở cả 3 lần chạy lại');
    expect(changeDetail([])).toBe('kết luận về từng bên giữ nguyên');
    expect(changeDetail(changes)).toBe('người nuôi từ “Không ổn” sang “Bấp bênh”');
    expect(meanRange('investor', [base, flipped])).toEqual([lot.parties.investor.mean, lot.parties.investor.mean]);
  });
});

describe('the worked batch', () => {
  test.each([1, 2, 7, 500])('batch %d is the one the simulation met', (k) => {
    const block = runBlock(meat, 3, 0, k, false);
    const outcome = evaluate(meat, randomBatch(meat, 3, k));
    expect([outcome.investor, outcome.farmer, outcome.platform]).toEqual([block.investor[k - 1], block.farmer[k - 1], block.platform[k - 1]]);
  });

  test('also in a later block', () => {
    const block = runBlock(roe, 1, 4, 12, false);
    expect(evaluate(roe, randomBatch(roe, 1, 4 * BLOCK + 12)).investor).toBe(block.investor[11]);
  });

  const cases: [string, Partial<BatchInputs>, Partial<Scenario>][] = [
    ['typical', {}, {}],
    ['buyer defaults, crabs over budget', { buyerDefaults: true, startWeightG: 230 }, {}],
    ['short of pre-orders, crabs under budget', { survivalPct: 20, startWeightG: 210 }, {}],
    ['mass death', { massDeath: true, massDeathAt: 0.4, massDeathSurvival: 0.4 }, {}],
    ['early sale', { massDeath: true, massDeathAt: 0.4, massDeathSurvival: 0.4 }, { rules: { ...roe.rules, liquidateAtPct: 50 } }],
    ['all dead', { survivalPct: 0 }, {}],
    ['one crab', {}, { crabs: 1 }],
  ];

  test.each(cases)('%s: every step is known to the page and every group has its result', (_, change, edit) => {
    const s = { ...roe, ...edit };
    const steps = trace(s, { ...modeInputs(s), ...change });
    for (const step of steps) expect(wordsOf(step), step.label).not.toBeUndefined();
    for (const { key, result } of GROUPS) expect(steps.some(({ group, label }) => group === key && label === result), result).toBe(true);
  });

  test('a formula in words has as many parts as the numbers under it', () => {
    const parts = (text: string) => text.split(/[×/]/).length;
    for (const step of trace(roe, modeInputs(roe))) {
      const words = wordsOf(step);
      if (words && ['Tiền mua cua dự toán', 'Phí nền tảng', 'Tiền từ người đặt trước', 'Tỷ lệ sống'].includes(step.label)) {
        expect(parts(words), step.label).toBe(parts(step.formula));
      }
    }
  });

  test('results are written in full', () => {
    expect(resultText({ value: 1_234_567, unit: 'đ' })).toBe('1.234.567 đ');
    expect(resultText({ value: -680_000, unit: 'đ' })).toBe('−680.000 đ');
    expect(resultText({ value: 28_900, unit: 'g' })).toBe('28,9 kg');
    expect(resultText({ value: 238.75, unit: 'g' })).toBe('238,75 g');
    expect(resultText({ value: 85, unit: '%' })).toBe('85%');
  });

  test('the three sample investors together get what the engine gives the investors', () => {
    for (const s of [meat, roe, { ...meat, crabs: 37 }, { ...roe, crabs: 1 }, { ...meat, crabs: 2 }]) {
      for (let k = 1; k <= 200; k++) {
        const outcome = evaluate(s, randomBatch(s, 1, k));
        const lines = sampleInvestors(outcome, s.crabs);
        expect(lines.reduce((sum, { profitShare }) => sum + profitShare, 0)).toBe(outcome.investor);
        expect(lines.reduce((sum, { capital }) => sum + capital, 0)).toBe(outcome.capital);
      }
    }
    expect(sampleInvestors(evaluate(meat, modeInputs(meat)), 100).map(({ sharePct }) => sharePct)).toEqual([50, 30, 20]);
  });
});

test('the extreme batches end as expected for both crab types, one crab and many', () => {
  for (const s of [meat, roe, { ...meat, crabs: 1 }, { ...roe, crabs: 10_000, platformCostPerBatch: 50_000 }]) {
    const cases = extremes(s);
    expect(cases).toHaveLength(4);
    expect(cases.filter(({ ok }) => !ok)).toEqual([]);
  }
});

test('a calculator with the printed numbers misses by a few đồng in a million at most, whatever the batch size', () => {
  const product = (formula: string) =>
    formula.split(' × ').reduce((all, part) => all * Number(part.replace(/ (con|kg|đ)$/, '').replaceAll('.', '').replace(',', '.')), 1);
  let worst = 0;
  for (const s of [meat, roe, { ...roe, crabs: 10_000 }]) {
    for (let k = 1; k <= 300; k++) {
      for (const step of trace(s, randomBatch(s, 1, k))) {
        if (step.unit !== 'đ' || !/^[\d.]+ con × [\d.,]+ kg × [\d.]+ đ$/.test(step.formula)) continue;
        // Half a đồng of every result is its own rounding.
        worst = Math.max(worst, (Math.abs(product(step.formula) - step.value) - 0.5) / (step.value / 1e6));
      }
    }
  }
  expect(worst).toBeGreaterThan(1);
  expect(worst).toBeLessThan(4);
});
