import { useSyncExternalStore } from 'react';
import { validatePlan } from '../engine/platform';
import type { Scenario } from '../engine/types';
import { validateScenario, type Issue } from '../engine/validate';
import { browserStorage, loadState, saveState, type SavePlace } from './persist';
import { defaultState, validateRuleSet, type AppState } from './state';

export { defaultState, type AppState } from './state';

export interface Snapshot {
  /** What the fields show; it may hold mistakes. */
  state: AppState;
  /**
   * The last valid value of every part, for calculating. A part that did not change stays the same
   * object, so it can stand in the dependencies of a run.
   */
  valid: AppState;
  /** Mistakes in the active scenario. */
  issues: Issue[];
  /** Mistakes in rule set B; paths such as "rules.platformFeePct" and "preorderPct". */
  ruleBIssues: Issue[];
  /** Mistakes in the platform plan; paths such as "plan.batchesPerMonth". */
  planIssues: Issue[];
  /** The active scenario has a mistake, or a field on the page holds text that is not a number. */
  invalid: boolean;
  /** Changes when the fields must drop what is typed in them. The shell passes it to `FieldRevision`. */
  revision: number;
}

type Change = (draft: AppState) => AppState;

export function createStore(storage: SavePlace | null) {
  const listeners = new Set<() => void>();
  let unreadable = 0;
  const loaded = loadState(storage);
  let snapshot: Snapshot = {
    state: loaded,
    valid: loaded,
    issues: [],
    ruleBIssues: [],
    planIssues: [],
    invalid: false,
    revision: 0,
  };

  const publish = (next: Snapshot) => {
    snapshot = { ...next, invalid: next.issues.length > 0 || unreadable > 0 };
    listeners.forEach((listener) => listener());
  };

  const set = (state: AppState, revision: number) => {
    const last = snapshot.valid;
    const issues = { meat: validateScenario(state.scenarios.meat), roe: validateScenario(state.scenarios.roe) };
    const ruleBIssues = validateRuleSet(state.ruleB);
    const planIssues = validatePlan(state.plan);
    const valid: AppState = {
      ...state,
      scenarios: {
        meat: issues.meat.length ? last.scenarios.meat : state.scenarios.meat,
        roe: issues.roe.length ? last.scenarios.roe : state.scenarios.roe,
      },
      ruleB: ruleBIssues.length ? last.ruleB : state.ruleB,
      plan: planIssues.length ? last.plan : state.plan,
    };
    saveState(storage, valid);
    publish({ ...snapshot, state, valid, issues: issues[state.active], ruleBIssues, planIssues, revision });
  };

  return {
    get: () => snapshot,

    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },

    /** Return a new state and leave the draft as it is, like with React's `setState`. */
    update(change: Change) {
      const { state, revision } = snapshot;
      const next = change(state);
      if (next !== state) set(next, next.active === state.active ? revision : revision + 1);
    },

    /** Like `update`, and every field shows its value again. For buttons that fill in several fields at once. */
    replace(change: Change) {
      set(change(snapshot.state), snapshot.revision + 1);
    },

    /** Everything back to default, except the crab type in view. */
    reset() {
      set({ ...defaultState(), active: snapshot.state.active }, snapshot.revision + 1);
    },

    /** Counts the fields on the page whose text is not a number: such text never reaches the state. */
    reportUnreadable(change: 1 | -1) {
      unreadable += change;
      publish(snapshot);
    },
  };
}

export const store = createStore(browserStorage());

export interface App extends Snapshot {
  update(change: Change): void;
  replace(change: Change): void;
  reset(): void;
  /** The active scenario as typed, for the fields. */
  scenario: Scenario;
  /** The last valid active scenario, for calculating. */
  validScenario: Scenario;
}

export function useApp(): App {
  const snapshot = useSyncExternalStore(store.subscribe, store.get);
  const { state, valid } = snapshot;
  return {
    ...snapshot,
    update: store.update,
    replace: store.replace,
    reset: store.reset,
    scenario: state.scenarios[state.active],
    validScenario: valid.scenarios[state.active],
  };
}
