import type { SavePlace } from '../../src/state/persist';

export function memoryStorage(items: Record<string, string> = {}): SavePlace {
  const map = new Map(Object.entries(items));
  return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => void map.set(key, value) };
}
