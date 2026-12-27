/** Gap between two boxes, in pixels. */
export const BOX_GAP = 2;
/** Least room on each side of the zero line, so "Lỗ" and "Lời" fit beside it. */
const SIDE_ROOM = 36;
/** A value further than this many quartile ranges from the middle half goes to an end column. */
const FENCE = 5;
/** Columns thinner than this share of their slot look like loose sticks, not a rack. */
const LEAST_FILL = 0.4;

export interface RackBox {
  value: number;
  x: number;
  y: number;
  bin: number;
}

export interface RackBin {
  from: number;
  to: number;
  count: number;
  x: number;
}

export interface RackLayout {
  /** Side of one box. */
  box: number;
  /** Height of the stacking area; depends on the width only. */
  height: number;
  /** Width of one column slot. */
  pitch: number;
  min: number;
  max: number;
  zeroX: number;
  /** In the order of the values given. */
  boxes: RackBox[];
  bins: RackBin[];
  /** True when the end column also holds values beyond the axis. */
  clampedLow: boolean;
  clampedHigh: boolean;
  toX(value: number): number;
  toValue(x: number): number;
}

/** Column widths that meet round amounts like 1 or 2 million at a column edge, where axis numbers and the marker stand. */
const EVEN_STEPS = [1, 2, 2.5, 4, 5];
/** More choices for when none of those gives a good shape. */
const ALL_STEPS = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8];

function* roundSteps(least: number, digits: number[]): Generator<number> {
  for (let size = 10 ** Math.floor(Math.log10(least)); ; size *= 10)
    for (const digit of digits) if (digit * size >= least) yield digit * size;
}

/** The part of the values the axis has to show: all of them unless some are extremely far out. */
function axisExtent(values: number[]): [number, number] {
  if (values.length === 0) return [0, 0];
  const sorted = [...values].sort((a, b) => a - b);
  const q1 = sorted[Math.floor((sorted.length - 1) * 0.25)];
  const q3 = sorted[Math.ceil((sorted.length - 1) * 0.75)];
  const reach = (q3 - q1) * FENCE;
  const kept = reach > 0 ? sorted.filter((v) => v >= q1 - reach && v <= q3 + reach) : sorted;
  return [kept[0], kept[kept.length - 1]];
}

interface Columns {
  step: number;
  first: number;
  last: number;
  pitch: number;
  perRow: number;
  levels: number;
}

/**
 * Stacks up to 100 boxes in columns over a money axis. Column edges are round
 * amounts and zero is always an edge, so no column mixes loss and gain. It takes the
 * finest round column width whose stacks fit the height and fill at least half of it.
 */
export function layoutRack(input: number[], containerWidth: number): RackLayout {
  const width = Math.max(160, containerWidth);
  const values = input.filter(Number.isFinite);
  const box = width < 480 ? 12 : 16;
  const cell = box + BOX_GAP;
  // Narrow racks need to be taller to hold the same boxes.
  const maxLevels = Math.min(22, Math.max(12, Math.round((500 * cell) / width)));
  const [low, high] = axisExtent(values);
  const span = Math.max(high, 0) - Math.min(low, 0) || 1_000_000;

  /** Columns for one step, or undefined when the boxes would not fit side by side. */
  const columnsFor = (step: number): Columns | undefined => {
    let first = Math.min(-1, Math.floor(low / step));
    let last = Math.max(0, Math.floor(high / step));
    let pitch = Math.floor(width / (last - first + 1));
    while (pitch >= cell && Math.min(-first, last + 1) * pitch < SIDE_ROOM) {
      if (-first < last + 1) first--;
      else last++;
      pitch = Math.floor(width / (last - first + 1));
    }
    if (pitch < cell) return undefined;
    const counts = new Array<number>(last - first + 1).fill(0);
    for (const v of values) counts[Math.min(last, Math.max(first, Math.floor(v / step))) - first]++;
    const tallest = Math.max(1, ...counts);
    const perRow = Math.min(
      Math.floor(pitch / cell),
      Math.max(Math.ceil(tallest / maxLevels), Math.ceil((LEAST_FILL * pitch) / cell)),
    );
    return { step, first, last, pitch, perRow, levels: Math.ceil(tallest / perRow) };
  };

  let best: Columns | undefined;
  const least = span / (width / cell);
  for (const step of roundSteps(least, EVEN_STEPS)) {
    const columns = columnsFor(step);
    if (!columns) continue;
    if (columns.perRow > 1 || columns.levels > maxLevels) break;
    if (columns.levels >= maxLevels / 2) {
      best = columns;
      break;
    }
  }
  if (!best)
    for (const step of roundSteps(least, ALL_STEPS)) {
      const columns = columnsFor(step);
      if (!columns) continue;
      const fits = columns.levels <= maxLevels;
      if (!best || (fits && (best.levels > maxLevels || columns.levels > best.levels * 1.3))) best = columns;
      if ((fits && columns.levels >= maxLevels / 2) || columns.last - columns.first <= 2) break;
    }

  const { step, first, last, pitch, perRow } = best!;
  const height = maxLevels * cell;
  const inset = (pitch - (perRow * cell - BOX_GAP)) / 2;
  const bins: RackBin[] = Array.from({ length: last - first + 1 }, (_, i) => ({
    from: (first + i) * step,
    to: (first + i + 1) * step,
    count: 0,
    x: i * pitch,
  }));
  const boxes = values.map((value) => {
    const bin = Math.min(last, Math.max(first, Math.floor(value / step))) - first;
    const place = bins[bin].count++;
    return {
      value,
      bin,
      x: Math.round(bins[bin].x + inset) + (place % perRow) * cell,
      y: height - (Math.floor(place / perRow) + 1) * cell,
    };
  });
  const min = first * step;
  const max = (last + 1) * step;
  return {
    box,
    height,
    pitch,
    min,
    max,
    zeroX: -first * pitch,
    boxes,
    bins,
    clampedLow: values.some((v) => v < min),
    clampedHigh: values.some((v) => v >= max),
    toX: (value) => ((value - min) / step) * pitch,
    toValue: (x) => min + (x / pitch) * step,
  };
}
