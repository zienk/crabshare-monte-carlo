// CrabShare's own answers against ours, case by case (spec section 8).
import { evaluate } from '../../engine/batch';
import { defaultScenario } from '../../engine/defaults';
import { drawBatch, DRAW, makeSampler, modeInputs } from '../../engine/draws';
import { Rng } from '../../engine/rng';
import { settle, type SettlementInput, type SettlementResult } from '../../engine/settlement';
import type { BatchOutcome, Scenario } from '../../engine/types';

export interface ParityFile {
  crabshareCommit: string;
  generatedAt: string;
  cases: { input: SettlementInput; result: SettlementResult }[];
}

export interface ParityResult {
  commit: string;
  generatedAt: string;
  cases: number;
  numbers: number; // how many numbers were compared
  losses: number; // cases that end in a loss
  capped: number; // cases in which the loss passes the capital
  mismatches: number;
  firstMismatches: number[]; // places in the file, counted from 1
  /** The simulation has its own short form of the same steps: random batches worked out both ways. */
  batches: number;
  batchMismatches: number;
}

type Settled = Pick<BatchOutcome, 'revenue' | 'deductible' | 'remunerationPct' | 'fee' | 'capital' | 'remuneration' | 'investor'>;

/** Whether settle(), which is compared with the C# code, divides this batch as the simulation did. */
export function sameAsSettle(o: Settled): boolean {
  const r = settle({
    actualRevenue: o.revenue,
    lockedStandardCost: o.deductible,
    operatorSharePct: o.remunerationPct,
    taxWithholdingPct: 0,
    platformFee: o.fee,
    shares: [{ investorId: 1, capital: o.capital }],
  });
  return o.remuneration === r.operatorRemuneration && o.investor === r.lines[0].profitShare;
}

const BATCHES = 1_000; // of each scenario

/** Both crab types, and one with many deaths and an early sale, for the paths that are rare. */
function compareBatches(): Pick<ParityResult, 'batches' | 'batchMismatches'> {
  const roe = defaultScenario('roe');
  const scenarios: Scenario[] = [defaultScenario('meat'), roe, { ...roe, massDeathPct: 40, rules: { ...roe.rules, liquidateAtPct: 50 } }];
  let batchMismatches = 0;
  for (const s of scenarios) {
    const rng = Rng.forBlock(1, 0);
    const draws = new Float64Array(DRAW.COUNT);
    const sample = makeSampler(s);
    const inputs = modeInputs(s);
    for (let i = 0; i < BATCHES; i++) {
      drawBatch(rng, draws);
      sample(draws, inputs);
      if (!sameAsSettle(evaluate(s, inputs))) batchMismatches++;
    }
  }
  return { batches: BATCHES * scenarios.length, batchMismatches };
}

const numbersOf = (r: SettlementResult) => [
  r.revenuePool,
  r.operatorRemuneration,
  r.distributable,
  r.uncoveredLoss,
  r.taxTotal,
  ...r.lines.flatMap((l) => [l.investorId, l.capital, l.profitShare, l.taxWithheld, l.netPayout]),
];

export function compareCases({ crabshareCommit, generatedAt, cases }: ParityFile): ParityResult {
  const wrong: number[] = [];
  let numbers = 0;
  cases.forEach(({ input, result }, i) => {
    const ours = numbersOf(settle(input));
    const theirs = numbersOf(result);
    numbers += theirs.length;
    if (ours.length !== theirs.length || !ours.every((x, k) => Object.is(x, theirs[k]))) wrong.push(i + 1);
  });
  return {
    commit: crabshareCommit,
    generatedAt,
    cases: cases.length,
    numbers,
    losses: cases.filter(({ result }) => result.distributable < 0).length,
    capped: cases.filter(({ result }) => result.uncoveredLoss > 0).length,
    mismatches: wrong.length,
    firstMismatches: wrong.slice(0, 5),
    ...compareBatches(),
  };
}

const FAILED = 'Không đọc được tệp đáp án của code C#. Hãy bấm “Thử lại”.';

/** Reads the file of 6 MB and compares it on a thread of its own, so the page stays smooth. */
export function runParity(signal: AbortSignal): Promise<ParityResult> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./parityWorker.ts', import.meta.url), { type: 'module' });
    const end = (settleWith: () => void) => {
      worker.terminate();
      settleWith();
    };
    signal.addEventListener('abort', () => end(() => reject(signal.reason)), { once: true });
    worker.onmessage = ({ data }: MessageEvent<ParityResult | null>) => end(() => (data ? resolve(data) : reject(new Error(FAILED))));
    worker.onerror = (event) => {
      event.preventDefault();
      end(() => reject(new Error(FAILED)));
    };
  });
}
