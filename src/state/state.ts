import { DEFAULT_RULES, defaultScenario } from '../engine/defaults';
import { vi } from '../engine/format';
import type { PlatformPlan } from '../engine/platform';
import type { ProductId, Rules, Scenario } from '../engine/types';
import { validateScenario, type Issue } from '../engine/validate';

export const RUNS = [10_000, 100_000, 1_000_000] as const;
export type Runs = (typeof RUNS)[number];

/** A set of rules with the pre-order share, the one choice of a batch that is compared together with them. */
export interface RuleSet {
  rules: Rules;
  preorderPct: number;
}

export interface AppState {
  active: ProductId;
  scenarios: Record<ProductId, Scenario>;
  ruleB: RuleSet;
  plan: PlatformPlan;
  seed: number;
  runs: Runs;
}

/** Fresh objects on every call. */
export function defaultState(): AppState {
  const roe = defaultScenario('roe');
  return {
    active: 'roe',
    scenarios: { meat: defaultScenario('meat'), roe },
    ruleB: { rules: { ...DEFAULT_RULES }, preorderPct: roe.preorderPct },
    plan: { batchesPerMonth: 10, roeShare: 0.5, fixedCostPerMonth: 10_000_000, marketShare: 0.5, diseaseShare: 0.3 },
    seed: 1,
    runs: 100_000,
  };
}

/** Checks a rule set on its own. Paths are those of a scenario: "rules.platformFeePct", "preorderPct". */
export function validateRuleSet({ rules, preorderPct }: RuleSet): Issue[] {
  return validateScenario({ ...defaultScenario('roe'), rules, preorderPct });
}

/** The random stream uses 32 bits, so larger seeds would repeat smaller ones. */
export const MAX_SEED = 2_147_483_647;

export function validateSeed(seed: number): Issue[] {
  if (Number.isInteger(seed) && seed >= 0 && seed <= MAX_SEED) return [];
  return [{ path: 'seed', message: `Hãy nhập số nguyên từ 0 đến ${vi(MAX_SEED)}.` }];
}
