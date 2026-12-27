// Does the model hold up, why, and what would help (spec section 10). The yardsticks here are fixed by
// the spec and never adjusted to a result.
import { PARTIES, type Party } from './simulate';
import type { PartySummary } from './stats';
import type { Scenario } from './types';

export type Verdict = 'ok' | 'shaky' | 'bad' | 'unclear' | 'missing';

const byParty = <T>(of: (party: Party) => T) => Object.fromEntries(PARTIES.map((party) => [party, of(party)])) as Record<Party, T>;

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
