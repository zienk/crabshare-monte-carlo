// Φ⁻¹ by Wichura, algorithm AS241 (PPND16), Applied Statistics 37 (1988).
export function normalQuantile(p: number): number {
  if (p <= 0) return p === 0 ? -Infinity : NaN;
  if (p >= 1) return p === 1 ? Infinity : NaN;

  const q = p - 0.5;
  if (Math.abs(q) <= 0.425) {
    const r = 0.180625 - q * q;
    return (
      (q *
        (((((((2.5090809287301226727e3 * r + 3.3430575583588128105e4) * r + 6.7265770927008700853e4) * r +
          4.5921953931549871457e4) * r + 1.3731693765509461125e4) * r + 1.9715909503065514427e3) * r +
          1.3314166789178437745e2) * r + 3.387132872796366608)) /
      (((((((5.2264952788528545610e3 * r + 2.8729085735721942674e4) * r + 3.9307895800092710610e4) * r +
        2.1213794301586595867e4) * r + 5.3941960214247511077e3) * r + 6.8718700749205790830e2) * r +
        4.2313330701600911252e1) * r + 1)
    );
  }

  let r = Math.sqrt(-Math.log(q < 0 ? p : 1 - p));
  let x: number;
  if (r <= 5) {
    r -= 1.6;
    x =
      (((((((7.7454501427834140764e-4 * r + 2.27238449892691845833e-2) * r + 2.4178072517745061177e-1) * r +
        1.27045825245236838258) * r + 3.64784832476320460504) * r + 5.7694972214606914055) * r +
        4.6303378461565452959) * r + 1.42343711074968357734) /
      (((((((1.05075007164441684324e-9 * r + 5.475938084995344946e-4) * r + 1.51986665636164571966e-2) * r +
        1.4810397642748007459e-1) * r + 6.8976733498510000455e-1) * r + 1.6763848301838038494) * r +
        2.05319162663775882187) * r + 1);
  } else {
    r -= 5;
    x =
      (((((((2.01033439929228813265e-7 * r + 2.71155556874348757815e-5) * r + 1.2426609473880784386e-3) * r +
        2.6532189526576123093e-2) * r + 2.9656057182850489123e-1) * r + 1.7848265399172913358) * r +
        5.4637849111641143699) * r + 6.6579046435011037772) /
      (((((((2.04426310338993978564e-15 * r + 1.4215117583164458887e-7) * r + 1.8463183175100546818e-5) * r +
        7.868691311456132591e-4) * r + 1.4875361290850614999e-2) * r + 1.3692988092273580531e-1) * r +
        5.9983220655588793769e-1) * r + 1);
  }
  return q < 0 ? -x : x;
}

// Φ by Hart's double precision approximation, as given by West, "Better approximations to
// cumulative normal functions" (2005). The lower tail has relative error below 1e-8 to z = -10.
export function normalCdf(z: number): number {
  const a = Math.abs(z);
  let tail = 0;
  if (a < 7.07106781186547) {
    const numerator =
      (((((3.52624965998911e-2 * a + 0.700383064443688) * a + 6.37396220353165) * a + 33.912866078383) * a +
        112.079291497871) * a + 221.213596169931) * a + 220.206867912376;
    const denominator =
      ((((((8.83883476483184e-2 * a + 1.75566716318264) * a + 16.064177579207) * a + 86.7807322029461) * a +
        296.564248779674) * a + 637.333633378831) * a + 793.826512519948) * a + 440.413735824752;
    tail = (Math.exp((-a * a) / 2) * numerator) / denominator;
  } else if (!(a > 37)) {
    const fraction = a + 1 / (a + 2 / (a + 3 / (a + 4 / (a + 0.65))));
    tail = Math.exp((-a * a) / 2) / fraction / 2.506628274631;
  }
  return z > 0 ? 1 - tail : tail;
}

export type Shape = 'pert' | 'triangular';

const Z_LIMIT = 6;
const Z_STEPS = 2400;
const X_CELLS = 4000;

// Inverse on [0, 1]: `lower` is P(X ≤ x) and `upper` is P(X > x). The caller passes both
// probabilities because 1 - p loses the digits of a small upper tail.
type Inverse = (p: number, q: number) => number;

function triangularInverse(mode: number): Inverse {
  return (p, q) => (p < mode ? Math.sqrt(p * mode) : 1 - Math.sqrt(q * (1 - mode)));
}

// Beta(alpha, beta) with alpha, beta ≥ 1, so the density is bounded on [0, 1]. Each cell is
// integrated by Simpson's rule and the running mass is inverted linearly.
function betaInverse(alpha: number, beta: number): Inverse {
  const density = (x: number) => x ** (alpha - 1) * (1 - x) ** (beta - 1);
  const cells = new Float64Array(X_CELLS);
  for (let i = 0; i < X_CELLS; i++) {
    cells[i] = density(i / X_CELLS) + 4 * density((i + 0.5) / X_CELLS) + density((i + 1) / X_CELLS);
  }
  const below = new Float64Array(X_CELLS + 1); // mass left of node i
  const above = new Float64Array(X_CELLS + 1); // mass right of node i, summed from the right
  for (let i = 0; i < X_CELLS; i++) below[i + 1] = below[i] + cells[i];
  for (let i = X_CELLS - 1; i >= 0; i--) above[i] = above[i + 1] + cells[i];
  const total = below[X_CELLS];

  return (p, q) => {
    const fromLeft = p <= q;
    const target = (fromLeft ? p : q) * total;
    let low = 0;
    let high = X_CELLS;
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (fromLeft ? below[middle] <= target : above[middle] >= target) low = middle;
      else high = middle;
    }
    const passed = fromLeft ? target - below[low] : above[low] - target;
    return (low + passed / cells[low]) / X_CELLS;
  };
}

type Quantile = (z: number) => number;

// A table takes about 1 ms to build and every block of batches needs eleven. Runs that change one
// input keep the other tables. The most recently used ones stay; the first key is the oldest.
const KEPT_TABLES = 64;
const tables = new Map<string, Quantile>();

// Maps a standard normal z to the value at probability Φ(z), which lets correlated normals
// drive PERT or triangular inputs.
export function makeQuantile(low: number, mode: number, high: number, shape: Shape): Quantile {
  if (low === high) return () => low;

  const key = `${low} ${mode} ${high} ${shape}`;
  const quantile = tables.get(key) ?? buildQuantile(low, mode, high, shape);
  tables.delete(key);
  tables.set(key, quantile);
  if (tables.size > KEPT_TABLES) tables.delete(tables.keys().next().value!);
  return quantile;
}

function buildQuantile(low: number, mode: number, high: number, shape: Shape): Quantile {
  const range = high - low;
  const peak = (mode - low) / range;
  const inverse = shape === 'pert' ? betaInverse(1 + 4 * peak, 1 + 4 * (1 - peak)) : triangularInverse(peak);

  const table = new Float64Array(Z_STEPS + 1);
  for (let i = 0; i <= Z_STEPS; i++) {
    const z = -Z_LIMIT + (2 * Z_LIMIT * i) / Z_STEPS;
    table[i] = low + range * inverse(normalCdf(z), normalCdf(-z));
  }

  const perZ = Z_STEPS / (2 * Z_LIMIT);
  return (z) => {
    const t = (z + Z_LIMIT) * perZ;
    if (t <= 0) return table[0];
    if (t >= Z_STEPS) return table[Z_STEPS];
    const i = t | 0;
    return table[i] + (t - i) * (table[i + 1] - table[i]);
  };
}
