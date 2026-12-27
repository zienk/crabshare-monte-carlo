import { formatMoney } from '../ui/format';
import { formatMoneyRange } from './money';

/** Gap between two boxes, in pixels. */
export const BOX_GAP = 2;
/** Least room on each side of the zero line, so "Lỗ" and "Lời" fit beside it. */
const SIDE_ROOM = 36;
/** A value further than this many quartile ranges from the middle half goes to an end column. */
const FENCE = 5;
/** Share of the axis that may stay empty beyond the results before a wider money scale is a waste. */
const SPARE = 0.2;
/** Fewer bins than this over the results hide their shape. */
const ENOUGH_BINS = 12;
/** Most pixels a bin gets on top of its boxes. */
const MOST_EXTRA = 4;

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
  /** Width of one bin. */
  pitch: number;
  /** Boxes side by side in one bin: as many as fit. */
  perRow: number;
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

/** Bin widths that meet round amounts like 1 or 2 million at a bin edge, where axis numbers and the marker stand. */
const EVEN_DIGITS = [1, 2, 2.5, 5];
const DIGITS = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8];

function* roundSteps(least: number, most: number): Generator<{ step: number; isEven: boolean }> {
  for (let size = 10 ** Math.floor(Math.log10(least)); size <= 10 * most; size *= 10)
    for (const digit of DIGITS) if (digit * size >= least) yield { step: digit * size, isEven: EVEN_DIGITS.includes(digit) };
}

/**
 * The column of each box in one bin, for amounts given as shares of the bin width in rising order.
 * Columns fill from left to right, so a box further right is worth more. Too few boxes for a row
 * stand near their own amount; the extra boxes of a last row go to the side of the taller neighbour.
 */
function fillBin(shares: number[], perRow: number, extrasRight: boolean): number[] {
  const rows = Math.floor(shares.length / perRow);
  const extras = shares.length % perRow;
  if (rows > 0)
    return Array.from({ length: perRow }, (_, column) => {
      const hasExtra = extrasRight ? column >= perRow - extras : column < extras;
      return new Array<number>(rows + (hasExtra ? 1 : 0)).fill(column);
    }).flat();
  let next = 0;
  return shares.map((share, i) => {
    const wanted = Math.floor(share * perRow);
    const column = Math.min(perRow - (shares.length - i), Math.max(next, wanted));
    next = column + 1;
    return column;
  });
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

interface Bins {
  step: number;
  /** The first and last bin in steps from zero; bin 0 starts at zero. */
  first: number;
  last: number;
  perRow: number;
}

/**
 * Stacks up to 100 boxes in bins over a money axis, like crab boxes on a rack: a bin holds as
 * many boxes side by side as fit it, so neighbouring bins nearly touch. Bin edges are round
 * amounts and zero is always an edge, so no bin mixes loss and gain.
 */
export function layoutRack(input: number[], containerWidth: number): RackLayout {
  const width = Math.max(160, containerWidth);
  const values = input.filter(Number.isFinite);
  const box = width < 480 ? 12 : 16;
  const cell = box + BOX_GAP;
  const cells = Math.floor(width / cell);
  // The fewer boxes fit side by side, the taller the rack has to be. Depends on the width only.
  const maxLevels = Math.min(22, Math.max(9, Math.ceil(420 / cells)));
  const [low, high] = axisExtent(values);
  const span = Math.max(high, 0) - Math.min(low, 0) || 1_000_000;

  let best: (Bins & { score: number }) | undefined;
  for (const { step, isEven } of roundSteps(span / cells, Math.max(high, -low, span / 2) * 1.01)) {
    const from = Math.min(-1, Math.floor(low / step));
    const to = Math.max(0, Math.floor(high / step));
    const needed = to - from + 1;
    const counts = new Array<number>(needed).fill(0);
    for (const v of values) counts[Math.min(to, Math.max(from, Math.floor(v / step))) - from]++;
    const tallest = Math.max(1, ...counts);
    const coarse = Math.max(0, ENOUGH_BINS - (Math.floor(high / step) - Math.floor(low / step) + 1));
    for (let perRow = Math.ceil(tallest / maxLevels); perRow <= cells / needed; perRow++) {
      // Empty bins fill the axis: first where a name beside the zero line lacks room, then on both ends in turn.
      const leastBins = Math.ceil(SIDE_ROOM / (perRow * cell));
      let [first, last] = [from, to];
      for (let spare = Math.floor(cells / perRow) - needed; spare > 0; spare--)
        if (-first < leastBins || (last + 1 >= leastBins && spare % 2 === 0)) first--;
        else last++;
      if (-first < leastBins || last + 1 < leastBins) continue;
      const waste = Math.max(0, 1 - (needed * perRow) / cells - SPARE);
      // A tall rack that uses its width, shows the shape and has round bin edges.
      const score = Math.ceil(tallest / perRow) / maxLevels - 2 * waste - 0.08 * coarse - (isEven ? 0 : 0.15);
      if (!best || score > best.score) best = { step, first, last, perRow, score };
    }
  }

  const { step, first, last, perRow } = best!;
  // Pixels left over widen the gap between bins a little, never so much that the rack falls apart.
  const pitch = Math.min(Math.floor(width / (last - first + 1)), perRow * cell + MOST_EXTRA);
  const height = maxLevels * cell;
  const inset = Math.floor((pitch - (perRow * cell - BOX_GAP)) / 2);
  const bins: RackBin[] = Array.from({ length: last - first + 1 }, (_, i) => ({
    from: (first + i) * step,
    to: (first + i + 1) * step,
    count: 0,
    x: i * pitch,
  }));
  const binOf = (value: number) => Math.min(last, Math.max(first, Math.floor(value / step))) - first;
  for (const value of values) bins[binOf(value)].count++;
  const columns = bins.map((bin, i) =>
    fillBin(
      values.filter((value) => binOf(value) === i).map((value) => (value - bin.from) / step),
      perRow,
      (bins[i + 1]?.count ?? 0) > (bins[i - 1]?.count ?? 0),
    ),
  );
  const stacked = new Map<number, number>();
  const boxes = values.map((value) => {
    const bin = binOf(value);
    const x = bins[bin].x + inset + columns[bin].shift()! * cell;
    const level = (stacked.get(x) ?? 0) + 1;
    stacked.set(x, level);
    return { value, bin, x, y: height - level * cell };
  });
  const min = first * step;
  const max = (last + 1) * step;
  return {
    box,
    height,
    pitch,
    perRow,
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

/** What the boxes of a bin have in common: "lỗ 2 đến 3 triệu". */
export function describeBin(rack: RackLayout, bin: RackBin): string {
  const isLoss = bin.to <= 0;
  const [near, far] = isLoss ? [bin.to, bin.from] : [bin.from, bin.to];
  const word = isLoss ? 'lỗ' : 'lời';
  if ((bin === rack.bins[0] && rack.clampedLow) || (bin === rack.bins.at(-1) && rack.clampedHigh))
    return `${word} ${formatMoney(Math.abs(near))} trở lên`;
  if (near !== 0) return `${word} ${formatMoneyRange(near, far)}`;
  const inBin = rack.boxes.filter((box) => rack.bins[box.bin] === bin);
  if (!isLoss && inBin.every((box) => box.value === 0)) return 'hòa vốn';
  const start = inBin.some((box) => box.value === 0) ? 'hòa vốn hoặc ' : '';
  return `${start}${word} dưới ${formatMoney(Math.abs(far))}`;
}
