import type { Track } from '../engine/timeline';

/** What is in one box of the farm. */
export type BoxState = 'growing' | 'waiting' | 'sold' | 'dead';

const MOST_BOXES = 100;
// Has no factor in common with 100 or any smaller count that matters, so steps of this size visit every box once.
const STEP = 61;

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

/** The order in which boxes change, spread over the rack because deaths do not go row by row. */
function scattered(count: number): number[] {
  let step = STEP % count || 1;
  while (gcd(step, count) !== 1) step++;
  return Array.from({ length: count }, (_, i) => (i * step + 17) % count);
}

/**
 * The boxes of one batch on one day, one box per crab up to 100 boxes. Deaths take boxes from one end
 * of the order and sales from the other, so a box never changes back.
 */
export function boxesOn(track: Pick<Track, 'growing' | 'waiting' | 'sold' | 'dead'>, day: number): BoxState[] {
  const crabs = track.growing[day] + track.waiting[day] + track.sold[day] + track.dead[day];
  const count = Math.min(MOST_BOXES, crabs);
  const boxesFor = (of: number) => Math.round((of * count) / crabs);
  const dead = boxesFor(track.dead[day]);
  const sold = boxesFor(track.dead[day] + track.sold[day]) - dead;
  const out: BoxState[] = Array.from({ length: count }, () => (track.growing[day] > 0 ? 'growing' : 'waiting'));
  const order = scattered(count);
  for (let i = 0; i < dead; i++) out[order[i]] = 'dead';
  for (let i = 0; i < sold; i++) out[order[count - 1 - i]] = 'sold';
  return out;
}

export interface EndBox {
  x: number;
  y: number;
  value: number;
}

/** Final results as boxes beside the plot, at the height of their amount and stacked to the right. */
export function endBoxes(values: number[], y: (value: number) => number, box: number, gap = 2): { boxes: EndBox[]; width: number } {
  const pitch = box + gap;
  const rows = new Map<number, number>();
  let widest = 0;
  const boxes = values.map((value) => {
    const row = Math.round(y(value) / pitch);
    const before = rows.get(row) ?? 0;
    rows.set(row, before + 1);
    widest = Math.max(widest, before + 1);
    return { x: before * pitch, y: row * pitch - box / 2, value };
  });
  return { boxes, width: Math.max(0, widest * pitch - gap) };
}

/** Names over the plot that fit beside each other; the first ones given win. */
export function placeNames<T extends { x: number; width: number }>(names: T[], left: number, right: number, room = 10): (T & { from: number })[] {
  const placed: (T & { from: number })[] = [];
  for (const name of names) {
    const from = Math.min(right - name.width, Math.max(left, name.x - name.width / 2));
    if (placed.every((other) => from >= other.from + other.width + room || from + name.width + room <= other.from)) placed.push({ ...name, from });
  }
  return placed;
}
