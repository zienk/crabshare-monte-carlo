// Batches whose answer is known beforehand, worked out by the engine while the page is open.
import { evaluate } from '../../engine/batch';
import { modeInputs } from '../../engine/draws';
import type { BatchInputs, BatchOutcome, Scenario } from '../../engine/types';

export interface Extreme {
  name: string;
  expected: string;
  outcome: BatchOutcome;
  ok: boolean;
}

/** All money that comes in goes out again (spec 3.7), and nobody loses more than was put in. */
const sound = (o: BatchOutcome) =>
  o.capital + o.revenue === o.capital + o.investor + o.remuneration + o.fee + o.disbursed + o.topUp && o.investor >= -o.capital;

/** The typical batch of the scenario, with one thing pushed to its end. */
export function extremes(s: Scenario): Extreme[] {
  const run = (name: string, expected: string, change: Partial<BatchInputs>, holds: (o: BatchOutcome) => boolean, scenario = s): Extreme => {
    const outcome = evaluate(scenario, { ...modeInputs(scenario), ...change });
    return { name, expected, outcome, ok: holds(outcome) && sound(outcome) };
  };
  return [
    run('Giá bán bằng 0', 'Không có doanh thu, không ai được chia lời', { sellPrice: 0 }, (o) => o.revenue === 0 && o.fee === 0 && o.remuneration === 0),
    run('Không con nào sống', 'Không có doanh thu, không ai được chia lời', { survivalPct: 0 }, (o) => o.alive === 0 && o.revenue === 0 && o.remuneration === 0),
    run('Con nào cũng sống', 'Đủ số cua đã thả', { survivalPct: 100 }, (o) => o.alive === s.crabs && o.survivalPct === 100),
    run('Phí nền tảng bằng 0', 'CrabShare không thu đồng nào', {}, (o) => o.fee === 0, { ...s, rules: { ...s.rules, platformFeePct: 0 } }),
  ];
}
