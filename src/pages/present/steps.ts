// Which screen is open, and how keys move between them. No browser needed, so all of it can be tested.
export const LAST = 9;

export interface Place {
  screen: number; // 1 to 9
  startedAt: number | null; // time of the first move forward, in ms
  hidden: boolean; // the counter and the clock
}

/** Reads the place that was kept in the browser history, whatever was written there. */
export function placeFrom(value: unknown): Place {
  const { screen, startedAt, hidden } = (typeof value === 'object' && value !== null ? value : {}) as Partial<Record<keyof Place, unknown>>;
  if (typeof screen !== 'number' || !Number.isInteger(screen) || screen < 1 || screen > LAST) {
    return { screen: 1, startedAt: null, hidden: false };
  }
  return { screen, startedAt: typeof startedAt === 'number' ? startedAt : null, hidden: hidden === true };
}

export const clamp = (screen: number): number => Math.min(LAST, Math.max(1, screen));

const FORWARD = ['ArrowRight', ' ', 'PageDown'];
const BACK = ['ArrowLeft', 'PageUp'];

/** The screen a key leads to, or null for a key that means nothing here. */
export function screenAfter({ key, code }: Pick<KeyboardEvent, 'key' | 'code'>, screen: number): number | null {
  if (FORWARD.includes(key)) return clamp(screen + 1);
  if (BACK.includes(key)) return clamp(screen - 1);
  // The row of digits writes ă, â, ê on the Vietnamese keyboard of Windows, so its place counts too.
  const digit = /^[1-9]$/.test(key) ? key : /^Digit([1-9])$/.exec(code)?.[1];
  return digit ? Number(digit) : null;
}

export function clockText(elapsed: number | null): string {
  const seconds = Math.max(0, Math.floor((elapsed ?? 0) / 1000));
  return [Math.floor(seconds / 60), seconds % 60].map((part) => String(part).padStart(2, '0')).join(':');
}
