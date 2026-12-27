// The ready-made rule sets. Each is the rules in force with one thing changed.
import { RULE_META, type FieldMeta } from '../../engine/defaults';
import type { Rules, Scenario } from '../../engine/types';
import { allowancePerCrabDay, averageOf } from '../../engine/viability';
import type { RuleSet } from '../../state/state';

export const ruleSetOf = ({ rules, preorderPct }: Scenario): RuleSet => ({ rules, preorderPct });

export const withRuleSet = (s: Scenario, { rules, preorderPct }: RuleSet): Scenario => ({ ...s, rules, preorderPct });

export const sameRuleSet = (a: RuleSet, b: RuleSet): boolean =>
  a.preorderPct === b.preorderPct && (Object.keys(a.rules) as (keyof Rules)[]).every((key) => a.rules[key] === b.rules[key]);

/** What the farmer really spends on feed, power and water: the average, in đồng per crab and day. */
export const averageRunningCost = ({ inputs, shape }: Scenario): number => averageOf(inputs.feedActual, shape) + averageOf(inputs.utilActual, shape);

/** `value` in whole steps, inside the limits of the field. */
const allowed = (value: number, { min, max }: FieldMeta, step: number) => Math.min(max, Math.max(min, Math.round(value / step) * step));

/**
 * The feed price and utility norm with which the farmer is paid the average real cost. The feed price
 * goes to the nearest 1,000 đ/kg and utilities take what is left, so with the defaults each norm also
 * meets its own cost: 405 of 407 đ for feed, 560 of 558 đ for utilities.
 */
export function realNorm(s: Scenario): Pick<Rules, 'feedPricePerKg' | 'utilPerCrabDay'> {
  const { feedPricePerKg: price, utilPerCrabDay: util } = RULE_META;
  const paidForFeed = (feedPricePerKg: number) => allowancePerCrabDay({ ...s, rules: { ...s.rules, feedPricePerKg, utilPerCrabDay: 0 } });
  const cost = averageRunningCost(s);
  const forFeed = cost - allowed(averageOf(s.inputs.utilActual, s.shape), util, 1);
  const perDong = paidForFeed(1); // 0 when the norm has no feed at all: then its price does not matter
  const feedPricePerKg = perDong > 0 ? allowed(forFeed / perDong, price, price.step) : s.rules.feedPricePerKg;
  return { feedPricePerKg, utilPerCrabDay: allowed(cost - paidForFeed(feedPricePerKg), util, 1) };
}

export interface QuickSet {
  id: 'norm' | 'share' | 'fee' | 'stop' | 'noPreorder';
  label: string;
  of(inForce: Scenario): RuleSet;
}

const change =
  (rules: (s: Scenario) => Partial<Rules>): QuickSet['of'] =>
  (s) => ({ rules: { ...s.rules, ...rules(s) }, preorderPct: s.preorderPct });

export const QUICK_SETS: QuickSet[] = [
  { id: 'norm', label: 'Định mức sát thực tế', of: change(realNorm) },
  { id: 'share', label: 'Người nuôi 30%', of: change(() => ({ baseSharePct: 30 })) },
  { id: 'fee', label: 'Phí nền tảng 5%', of: change(() => ({ platformFeePct: 5 })) },
  { id: 'stop', label: 'Dừng nuôi khi còn 50%', of: change(() => ({ liquidateAtPct: 50 })) },
  { id: 'noPreorder', label: 'Không nhận đặt trước', of: ({ rules }) => ({ rules, preorderPct: 0 }) },
];
