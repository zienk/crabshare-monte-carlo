// The two checks of the calculation that a screen names. They take seconds and a file of 6 MB, so
// tools/demo-fixture.mjs runs them and a unit test repeats them; the page only reads the outcome.
import { runParties } from '../../engine/analysis';
import { settle, type SettlementInput, type SettlementResult } from '../../engine/settlement';
import { PARTIES, type Party } from '../../engine/simulate';
import { summarize } from '../../engine/stats';
import { SCENARIOS, SEED } from './results';

export interface Check {
  compared: number;
  off: number;
}
export interface Checks {
  csharp: Check; // settlements worked out by CrabShare's own code
  python: Check; // figures of the independent program
}

export interface GoldenFile {
  cases: { input: SettlementInput; result: SettlementResult }[];
}
type Figure = 'loss' | 'mean' | 'cvar5';
type PythonParty = Record<Figure | `${Figure}Se`, number>;
export interface PythonFile {
  runs: number;
  scenarios: Record<'meat-default' | 'roe-default', Record<Party, PythonParty>>;
}

const FIGURES: Figure[] = ['loss', 'mean', 'cvar5'];
const WIDTH = 4 * Math.SQRT2; // four standard errors of a difference between two runs of the same size (spec 8)

const count = (matches: boolean[]): Check => ({ compared: matches.length, off: matches.filter((ok) => !ok).length });

export function runChecks(golden: GoldenFile, python: PythonFile): Checks {
  const csharp = golden.cases.map(({ input, result }) => JSON.stringify(settle(input)) === JSON.stringify(result));
  const figures = (['meat', 'roe'] as const).flatMap((product) => {
    const ours = runParties(SCENARIOS[product], SEED, python.runs);
    return PARTIES.flatMap((party) => {
      const summary = summarize(ours[party].sort());
      const theirs = python.scenarios[`${product}-default`][party];
      return FIGURES.map((key) => {
        const rounding = key === 'loss' || theirs[`${key}Se`] === 0 ? 0 : 1;
        return Math.abs(summary[key] - theirs[key]) <= WIDTH * theirs[`${key}Se`] + rounding;
      });
    });
  });
  return { csharp: count(csharp), python: count(figures) };
}
