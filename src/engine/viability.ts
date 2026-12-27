// Does the model hold up, why, and what would help (spec section 10). The yardsticks here are fixed by
// the spec and never adjusted to a result.
import { trace } from './batch';
import { modeInputs } from './draws';
import { BLOCK, PARTIES, runBlock, type Party } from './simulate';
import { summarize, type PartySummary } from './stats';
import type { Scenario } from './types';

export type Verdict = 'ok' | 'shaky' | 'bad' | 'unclear' | 'missing';

const byParty = <T>(of: (party: Party) => T) => Object.fromEntries(PARTIES.map((party) => [party, of(party)])) as Record<Party, T>;

// The first n batches of a seed: block 0, then 1, and so on. Every variant of a scenario is run on the
// same batches, so a difference between two of them comes from the change and not from chance.
function run(s: Scenario, seed: number, n: number): Record<Party, Float64Array> {
  const out = byParty(() => new Float64Array(n));
  for (let start = 0; start < n; start += BLOCK) {
    const block = runBlock(s, seed, start / BLOCK, Math.min(BLOCK, n - start), false);
    for (const party of PARTIES) out[party].set(block[party], start);
  }
  return out;
}

const summaries = (r: Record<Party, Float64Array>) => byParty((party) => summarize(r[party].toSorted()));

// Spec 10.1. A mean within two standard errors of 0 says nothing yet, whatever the loss share.
export function verdictOf({ mean, seMean, loss }: PartySummary): Verdict {
  if (Math.abs(mean) <= 2 * seMean) return 'unclear';
  const mostGain = loss < 0.5;
  if (mean > 0) return mostGain ? 'ok' : 'shaky';
  return mostGain ? 'shaky' : 'bad';
}

// The fee is never negative, so without its running cost CrabShare would always look fine.
export function verdicts(s: Scenario, r: { parties: Record<Party, PartySummary> }): Record<Party, Verdict> {
  return byParty((party) =>
    party === 'platform' && s.platformCostPerBatch === null ? 'missing' : verdictOf(r.parties[party]),
  );
}

// The budget weight and the feed percent as batch.ts applies them: the first step of a trace, and four
// decimals. One division at the end keeps round amounts such as 900 đ exact.
function feedAllowance(s: Scenario): number {
  const budgetG = trace(s, modeInputs(s))[0].value;
  return (budgetG * Math.round(s.rules.feedPctPerDay * 10_000) * s.rules.feedPricePerKg) / 1e9;
}

// What the rules pay the farmer per crab and day for feed, power and water (spec 10.3).
export function allowancePerCrabDay(s: Scenario): number {
  return feedAllowance(s) + s.rules.utilPerCrabDay;
}

// The same scenario with another allowance and farmer's share, or null when the feed norm alone is
// already more than the allowance.
export function withRules(s: Scenario, allowance: number, sharePct: number): Scenario | null {
  const utilPerCrabDay = allowance - feedAllowance(s);
  return utilPerCrabDay < 0 ? null : { ...s, rules: { ...s.rules, utilPerCrabDay, baseSharePct: sharePct } };
}

export const GRID_ALLOWANCES: number[] = Array.from({ length: 13 }, (_, i) => 500 + 100 * i);
export const GRID_SHARES: number[] = [10, 15, 20, 25, 30];

export interface GridCell {
  allowance: number;
  sharePct: number;
  loss: Record<Party, number>;
  median: Record<Party, number>;
  mean: Record<Party, number>;
  worst: number; // the larger loss share of investor and farmer
}

export function gridCell(s: Scenario, allowance: number, sharePct: number, seed: number, n: number): GridCell | null {
  const changed = withRules(s, allowance, sharePct);
  if (!changed) return null;
  const parties = summaries(run(changed, seed, n));
  return {
    allowance,
    sharePct,
    loss: byParty((party) => parties[party].loss),
    median: byParty((party) => parties[party].p50),
    mean: byParty((party) => parties[party].mean),
    worst: Math.max(parties.investor.loss, parties.farmer.loss),
  };
}

// The cell whose worse-off party loses least often; ties go to the rules nearest the current ones. The
// last two keys only settle cells that are equally near, so that the order of `cells`, which depends on
// the workers, never matters. Needs at least one cell.
export function fairestCell(s: Scenario, cells: GridCell[]): GridCell {
  const current = allowancePerCrabDay(s);
  const allowanceGap = (c: GridCell) => Math.abs(c.allowance - current);
  const shareGap = (c: GridCell) => Math.abs(c.sharePct - s.rules.baseSharePct);
  return cells.toSorted(
    (a, b) =>
      a.worst - b.worst ||
      allowanceGap(a) - allowanceGap(b) ||
      shareGap(a) - shareGap(b) ||
      a.allowance - b.allowance ||
      a.sharePct - b.sharePct,
  )[0];
}
