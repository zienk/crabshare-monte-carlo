import { describe, expect, test } from 'vitest';
import { exportScenario } from '../../src/state/files';
import { isSaveUnreadable, loadState, saveState, STORAGE_KEY } from '../../src/state/persist';
import { defaultState } from '../../src/state/state';
import { memoryStorage } from './memoryStorage';

const edited = { ...defaultState(), seed: 9 };

describe('saved state', () => {
  test('comes back as it was', () => {
    const storage = memoryStorage();
    saveState(storage, edited);
    expect(loadState(storage)).toEqual(edited);
  });

  test('is the default when nothing was saved', () => {
    expect(loadState(memoryStorage())).toEqual(defaultState());
  });

  test.each(['', '{"app"', 'null', exportScenario(edited).replace('"version": 1', '"version": 99'), exportScenario(edited).replace('"plan"', '"plam"')])(
    'falls back to the default when it is damaged (%#)',
    (text) => {
      expect(loadState(memoryStorage({ [STORAGE_KEY]: text }))).toEqual(defaultState());
    },
  );

  test('is called unreadable only when there was something to read', () => {
    expect(isSaveUnreadable(memoryStorage({ [STORAGE_KEY]: '{"app"' }))).toBe(true);
    expect(isSaveUnreadable(memoryStorage({ [STORAGE_KEY]: exportScenario(edited) }))).toBe(false);
    expect(isSaveUnreadable(memoryStorage())).toBe(false);
    expect(isSaveUnreadable(null)).toBe(false);
  });

  test('the app works without storage', () => {
    expect(loadState(null)).toEqual(defaultState());
    expect(() => saveState(null, edited)).not.toThrow();
  });

  test('the app works when storage is blocked or full', () => {
    const refuse = () => {
      throw new Error('QuotaExceededError');
    };
    const broken = { getItem: refuse, setItem: refuse };
    expect(loadState(broken)).toEqual(defaultState());
    expect(() => saveState(broken, edited)).not.toThrow();
  });
});
