import { exportScenario, importScenario } from './files';
import { defaultState, type AppState } from './state';

export const STORAGE_KEY = 'crabshare-monte-carlo';
export type SavePlace = Pick<Storage, 'getItem' | 'setItem'>;

/** Reading `localStorage` throws when the browser blocks it. */
export function browserStorage(): SavePlace | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** The saved state, or the default one when there is none or it is damaged. */
export function loadState(storage: SavePlace | null): AppState {
  try {
    const saved = importScenario(storage?.getItem(STORAGE_KEY) ?? '');
    return saved.ok ? saved.state : defaultState();
  } catch {
    return defaultState();
  }
}

/** Something was saved, but `loadState` could not use it: the reader's numbers are gone and should be told so. */
export function isSaveUnreadable(storage: SavePlace | null): boolean {
  try {
    const text = storage?.getItem(STORAGE_KEY);
    return !!text && !importScenario(text).ok;
  } catch {
    return false;
  }
}

/** Saves in the format of a scenario file. Storage that is blocked or full only means that nothing is remembered. */
export function saveState(storage: SavePlace | null, state: AppState): void {
  try {
    storage?.setItem(STORAGE_KEY, exportScenario(state));
  } catch {
    // The app goes on without it.
  }
}
