import { defaultScenario } from '../../src/engine/defaults';
import type { ProductId, Scenario } from '../../src/engine/types';

/**
 * A fixed batch for the cases that are worked out by hand, so that new source data never moves them.
 * These levels are examples, not what the app starts with.
 */
export function sampleScenario(product: ProductId): Scenario {
  const meat = product === 'meat';
  const range = (low: number, mode: number, high: number) => ({ low, mode, high });
  const defaults = defaultScenario(product);
  return {
    ...defaults,
    inputs: {
      ...defaults.inputs,
      survivalPct: range(55, 85, 96),
      buyPrice: meat ? range(130_000, 180_000, 230_000) : range(250_000, 300_000, 350_000),
      sellPrice: meat ? range(230_000, 330_000, 500_000) : range(350_000, 600_000, 850_000),
      days: meat ? range(20, 25, 45) : range(15, 24, 33),
      startWeightG: range(200, 225, 250),
      gainPerDayG: range(0.5, 0.55, 0.6),
      feedActual: range(40, 350, 1_000),
    },
    labourPerCrabDay: 330,
    equipmentPerCrabDay: 200,
  };
}
