// Statistics of spec section 4. Functions that take `sorted` expect ascending order, which also makes
// their answers independent of the order in which the batches were run.

export interface PartySummary {
  loss: number; // share of batches below 0 đ, from 0 to 1
  se: number; // standard error of `loss`
  mean: number;
  seMean: number;
  p5: number;
  p25: number;
  p50: number;
  p75: number;
  p95: number;
  cvar5: number; // mean of the lowest ceil(n / 20) values
}

export interface ConvergencePoint {
  n: number;
  loss: number;
  se: number;
}

// How many values lie below x, or at or below x with `orEqual`.
function countBelow(sorted: Float64Array, x: number, orEqual = false): number {
  let low = 0;
  let high = sorted.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (sorted[middle] < x || (orEqual && sorted[middle] === x)) low = middle + 1;
    else high = middle;
  }
  return low;
}

export function shareBelow(sorted: Float64Array, x: number): number {
  return countBelow(sorted, x) / sorted.length;
}

export const shareError = (share: number, n: number): number => Math.sqrt((share * (1 - share)) / n);

// Type 7: linear interpolation at position (n − 1)·p.
export function quantile(sorted: Float64Array, p: number): number {
  const position = (sorted.length - 1) * p;
  const i = Math.floor(position);
  const value = sorted[i];
  return i + 1 < sorted.length ? value + (position - i) * (sorted[i + 1] - value) : value;
}

function meanOfFirst(values: Float64Array, count: number): number {
  let sum = 0;
  for (let i = 0; i < count; i++) sum += values[i];
  return sum / count;
}

export function summarize(sorted: Float64Array): PartySummary {
  const n = sorted.length;
  const loss = shareBelow(sorted, 0);
  const mean = meanOfFirst(sorted, n);
  let squares = 0;
  for (let i = 0; i < n; i++) squares += (sorted[i] - mean) ** 2;
  return {
    loss,
    se: shareError(loss, n),
    mean,
    seMean: n > 1 ? Math.sqrt(squares / (n - 1) / n) : 0,
    p5: quantile(sorted, 0.05),
    p25: quantile(sorted, 0.25),
    p50: quantile(sorted, 0.5),
    p75: quantile(sorted, 0.75),
    p95: quantile(sorted, 0.95),
    cvar5: meanOfFirst(sorted, Math.ceil(n / 20)),
  };
}

// The quantile at (i + 0.5) / count for each dot. Each dot stands for one batch, so it takes a result
// that occurred instead of a value between two. The number of dots below 0 is then always the loss
// share × count, rounded, which interpolated quantiles miss now and then.
export const quantileDots = (sorted: Float64Array, count: number): number[] => dotRanks(sorted.length, count).map((rank) => sorted[rank]);

/** The places of those dots in `n` sorted results, from 0. */
export const dotRanks = (n: number, count: number): number[] =>
  Array.from({ length: count }, (_, i) => Math.ceil((n * (2 * i + 1)) / (2 * count)) - 1);

// Ranks from 1 to n; equal values share their average rank.
export function ranks(values: ArrayLike<number>): Float64Array {
  const sorted = Float64Array.from(values).sort();
  const out = new Float64Array(values.length);
  for (let i = 0; i < out.length; i++) {
    const below = countBelow(sorted, values[i]);
    const tied = sorted[below + 1] === values[i];
    out[i] = tied ? (below + 1 + countBelow(sorted, values[i], true)) / 2 : below + 1;
  }
  return out;
}

// Spearman's coefficient from two sets of ranks; 0 when either side is constant.
export function rankCorrelation(a: Float64Array, b: Float64Array): number {
  const mean = (a.length + 1) / 2;
  let ab = 0;
  let aa = 0;
  let bb = 0;
  for (let i = 0; i < a.length; i++) {
    const da = a[i] - mean;
    const db = b[i] - mean;
    ab += da * db;
    aa += da * da;
    bb += db * db;
  }
  return aa === 0 || bb === 0 ? 0 : ab / Math.sqrt(aa * bb);
}

export function spearman(a: ArrayLike<number>, b: ArrayLike<number>): number {
  return rankCorrelation(ranks(a), ranks(b));
}
