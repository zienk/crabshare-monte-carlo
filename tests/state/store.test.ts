import { describe, expect, test, vi } from 'vitest';
import { DEFAULT_RULES, defaultScenario } from '../../src/engine/defaults';
import { loadState } from '../../src/state/persist';
import { createStore } from '../../src/state/store';
import { defaultState, type AppState } from '../../src/state/state';
import { memoryStorage } from './memoryStorage';

const survival = (mode: number) => (s: AppState): AppState => ({
  ...s,
  scenarios: {
    ...s.scenarios,
    [s.active]: { ...s.scenarios[s.active], inputs: { ...s.scenarios[s.active].inputs, survivalPct: { low: 55, mode, high: 96 } } },
  },
});
const switchTo = (active: AppState['active']) => (s: AppState): AppState => ({ ...s, active });
const setFee = (platformFeePct: number) => (s: AppState): AppState => ({
  ...s,
  ruleB: { ...s.ruleB, rules: { ...s.ruleB.rules, platformFeePct } },
});

describe('defaultState', () => {
  test('starts from the default scenarios, the rules in force and the plan of the brief', () => {
    expect(defaultState()).toMatchObject({
      scenarios: { meat: defaultScenario('meat'), roe: defaultScenario('roe') },
      ruleB: { rules: DEFAULT_RULES, preorderPct: 30 },
      plan: { batchesPerMonth: 10, roeShare: 0.5, fixedCostPerMonth: 10_000_000, marketShare: 0.5, diseaseShare: 0.3 },
      seed: 1,
      runs: 100_000,
    });
  });

  test('shares nothing between two calls', () => {
    const first = defaultState();
    first.ruleB.rules.platformFeePct = 9;
    first.scenarios.roe.inputs.sellPrice.low = 1;
    expect(defaultState().ruleB.rules.platformFeePct).toBe(2);
    expect(defaultState().scenarios.roe.rules.platformFeePct).toBe(2);
    expect(defaultState().scenarios.roe.inputs.sellPrice.low).toBe(350_000);
  });
});

describe('store', () => {
  test('tells listeners about a change and saves it', () => {
    const storage = memoryStorage();
    const store = createStore(storage);
    const listener = vi.fn();
    const stop = store.subscribe(listener);
    store.update(survival(80));
    expect(listener).toHaveBeenCalledTimes(1);
    expect(loadState(storage)).toEqual(store.get().state);
    stop();
    store.update(survival(81));
    expect(listener).toHaveBeenCalledTimes(1);
  });

  test('gives the same snapshot until something changes', () => {
    const store = createStore(null);
    const before = store.get();
    store.update((s) => s);
    expect(store.get()).toBe(before);
  });

  test('keeps the last valid scenario while the active one has a mistake', () => {
    const storage = memoryStorage();
    const store = createStore(storage);
    store.update(survival(80));
    const good = store.get().state.scenarios.roe;
    store.update(survival(99));
    const { state, valid, issues, invalid } = store.get();
    expect(state.scenarios.roe.inputs.survivalPct.mode).toBe(99);
    expect(valid.scenarios.roe).toBe(good);
    expect(issues.map((issue) => issue.path)).toEqual(['inputs.survivalPct.mode']);
    expect(invalid).toBe(true);
    expect(loadState(storage).scenarios.roe).toEqual(good);

    store.update(survival(90));
    expect(store.get().invalid).toBe(false);
    expect(store.get().valid.scenarios.roe).toBe(store.get().state.scenarios.roe);
  });

  test('a mistake in one crab type does not touch the other', () => {
    const store = createStore(null);
    store.update(survival(99));
    store.update(switchTo('meat'));
    expect(store.get()).toMatchObject({ invalid: false, issues: [] });
    expect(store.get().valid.active).toBe('meat');
    store.update(switchTo('roe'));
    expect(store.get().invalid).toBe(true);
    expect(store.get().valid.scenarios.roe.inputs.survivalPct.mode).toBe(85);
  });

  test('rule set B and the plan keep their own mistakes and last valid values', () => {
    const store = createStore(null);
    store.update(setFee(5));
    store.update(setFee(50));
    store.update((s) => ({ ...s, plan: { ...s.plan, batchesPerMonth: 0, roeShare: 1.2 } }));
    const { valid, ruleBIssues, planIssues, invalid } = store.get();
    expect(ruleBIssues.map((issue) => issue.path)).toEqual(['rules.platformFeePct']);
    expect(planIssues.map((issue) => issue.path)).toEqual(['plan.batchesPerMonth', 'plan.roeShare']);
    expect(planIssues[1].message).toBe('Hãy nhập số từ 0 đến 100.');
    expect(valid.ruleB.rules.platformFeePct).toBe(5);
    expect(valid.plan.batchesPerMonth).toBe(10);
    expect(invalid).toBe(false);
  });

  test('parts that did not change stay the same objects, so pages do not run again', () => {
    const store = createStore(null);
    const before = store.get().valid;
    store.update((s) => ({ ...s, plan: { ...s.plan, batchesPerMonth: 20 } }));
    expect(store.get().valid.scenarios.roe).toBe(before.scenarios.roe);
    expect(store.get().valid.ruleB).toBe(before.ruleB);
    expect(store.get().valid.plan).not.toBe(before.plan);
  });

  test('the revision changes on product switch, replace and reset, not on an edit', () => {
    const store = createStore(null);
    const revisions = [store.get().revision];
    const note = () => revisions.push(store.get().revision);
    store.update(survival(80));
    note();
    store.update(switchTo('meat'));
    note();
    store.replace(() => defaultState());
    note();
    store.reset();
    note();
    expect(revisions[1]).toBe(revisions[0]);
    expect(new Set(revisions).size).toBe(4);
  });

  test('reset puts everything back but stays on the crab type in view', () => {
    const store = createStore(null);
    store.update(switchTo('meat'));
    store.update(survival(80));
    store.update(setFee(5));
    store.update((s) => ({ ...s, seed: 5, runs: 10_000 }));
    store.reset();
    expect(store.get().state).toEqual({ ...defaultState(), active: 'meat' });
  });

  test('a box with text that is not a number makes the page invalid until it is gone', () => {
    const store = createStore(null);
    store.reportUnreadable(1);
    store.reportUnreadable(1);
    store.reportUnreadable(-1);
    expect(store.get().invalid).toBe(true);
    expect(store.get().issues).toEqual([]);
    store.reportUnreadable(-1);
    expect(store.get().invalid).toBe(false);
  });
});
