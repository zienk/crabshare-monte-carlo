// Port of CrabShare's SettlementCalculator.cs and LargestRemainderAllocator.cs, exact to the đồng.
// fixtures/settlement-golden.json holds the C# engine's own answers.

export interface SettlementInput {
  actualRevenue: number;
  lockedStandardCost: number;
  operatorSharePct: number;
  taxWithholdingPct: number;
  platformFee: number;
  shares: { investorId: number; capital: number }[];
}

export interface SettlementLine {
  investorId: number;
  capital: number;
  profitShare: number;
  taxWithheld: number;
  netPayout: number;
}

export interface SettlementResult {
  revenuePool: number;
  operatorRemuneration: number;
  distributable: number;
  uncoveredLoss: number;
  taxTotal: number;
  lines: SettlementLine[];
}

type Share = SettlementInput['shares'][number];

// floor(amount × pct / 100) for amount ≥ 0 and pct with up to 4 decimals.
export function floorPct(amount: number, pct: number): number {
  const tenThousandths = Math.round(pct * 10_000);
  const product = amount * tenThousandths;
  if (product <= Number.MAX_SAFE_INTEGER) return Math.floor(product / 1_000_000);
  return Number((BigInt(amount) * BigInt(tenThousandths)) / 1_000_000n);
}

// Adding 0 turns -0 into 0.
export function roundHalfAway(x: number): number {
  return (x < 0 ? -Math.round(-x) : Math.round(x)) + 0;
}

export function settle(input: SettlementInput): SettlementResult {
  const { shares, operatorSharePct, taxWithholdingPct, platformFee } = input;
  if (shares.length === 0) throw new RangeError('A batch needs at least one investor.');
  if (shares.some((s) => !(s.capital > 0))) throw new RangeError('Capital must be positive.');
  if (new Set(shares.map((s) => s.investorId)).size !== shares.length) {
    throw new RangeError('Each investor has one line of capital.');
  }
  if (!isPct(operatorSharePct) || !isPct(taxWithholdingPct)) throw new RangeError('Rates must be from 0 to 100%.');
  if (!(platformFee >= 0)) throw new RangeError('The platform fee cannot be negative.');
  const amounts = [input.actualRevenue, input.lockedStandardCost, platformFee];
  if (!amounts.every(Number.isSafeInteger) || !shares.every((s) => Number.isSafeInteger(s.capital))) {
    throw new RangeError('Money must be in whole đồng.');
  }

  const revenuePool = input.actualRevenue - platformFee - input.lockedStandardCost;
  const operatorRemuneration = revenuePool > 0 ? floorPct(revenuePool, operatorSharePct) : 0;
  const distributable = revenuePool - operatorRemuneration;

  // 0 - x rather than -x, so that nobody's share is -0.
  const profits =
    distributable >= 0 ? allocate(distributable, shares) : allocateLoss(-distributable, shares).map((x) => 0 - x);
  const uncoveredLoss = distributable < 0 ? sum(profits) - distributable : 0;

  const lines = shares.map(({ investorId, capital }, i) => {
    const profitShare = profits[i];
    const taxWithheld = profitShare > 0 ? floorPct(profitShare, taxWithholdingPct) : 0;
    return { investorId, capital, profitShare, taxWithheld, netPayout: capital + profitShare - taxWithheld };
  });
  const taxTotal = sum(lines.map((l) => l.taxWithheld));
  return { revenuePool, operatorRemuneration, distributable, uncoveredLoss, taxTotal, lines };
}

const isPct = (pct: number) => pct >= 0 && pct <= 100;
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

// Splits total ≥ 0 by capital, rounding down, then gives the leftover đồng one each to the largest
// remainders. Ties go to the larger capital, then to the smaller id.
function allocate(total: number, shares: Share[]): number[] {
  const capitalSum = sum(shares.map((s) => s.capital));
  const parts = shares.map(({ investorId, capital }, index) => {
    const product = total * capital;
    if (product <= Number.MAX_SAFE_INTEGER) {
      const remainder = product % capitalSum;
      return { index, investorId, capital, floor: (product - remainder) / capitalSum, remainder };
    }
    const exact = BigInt(total) * BigInt(capital);
    const divisor = BigInt(capitalSum);
    return { index, investorId, capital, floor: Number(exact / divisor), remainder: Number(exact % divisor) };
  });

  const amounts = parts.map((p) => p.floor);
  const leftover = total - sum(amounts);
  if (leftover === 0) return amounts;

  parts.sort((a, b) => {
    if (a.remainder !== b.remainder) return b.remainder - a.remainder;
    if (a.capital === b.capital) return a.investorId - b.investorId;
    const inA = decimalRemainder(total, a.capital, capitalSum);
    const inB = decimalRemainder(total, b.capital, capitalSum);
    return inA === inB ? b.capital - a.capital : inA < inB ? 1 : -1;
  });
  for (const { index } of parts.slice(0, leftover)) amounts[index] += 1;
  return amounts;
}

// The fraction of total × capital / capitalSum as a C# decimal holds it, in units of 1e-28.
// A decimal keeps 96 bits and at most 28 places, rounded half to even. Equal fractions such as 1/3
// are therefore cut at different places when their whole parts differ in length, and C# does not
// see them as a tie.
function decimalRemainder(total: number, capital: number, capitalSum: number): bigint {
  const product = BigInt(total) * BigInt(capital);
  const divisor = BigInt(capitalSum);
  for (let places = 28n; ; places--) {
    const scale = 10n ** places;
    let quotient = (product * scale) / divisor;
    const twiceRest = 2n * ((product * scale) % divisor);
    if (twiceRest > divisor || (twiceRest === divisor && quotient % 2n === 1n)) quotient++;
    if (quotient < 2n ** 96n) return (quotient % scale) * 10n ** (28n - places);
  }
}

// Splits a loss by capital with nobody losing more than their capital. What a capped investor
// cannot take goes round again among the others.
function allocateLoss(loss: number, shares: Share[]): number[] {
  if (loss >= sum(shares.map((s) => s.capital))) return shares.map((s) => s.capital);

  const losses = shares.map(() => 0);
  let active = shares.map((_, i) => i);
  let remaining = loss;
  while (remaining > 0 && active.length > 0) {
    const amounts = allocate(remaining, active.map((i) => shares[i]));
    remaining = 0;
    active = active.filter((i, k) => {
      const room = shares[i].capital - losses[i];
      if (amounts[k] < room) {
        losses[i] += amounts[k];
        return true;
      }
      losses[i] = shares[i].capital;
      remaining += amounts[k] - room;
      return false;
    });
  }
  return losses;
}
