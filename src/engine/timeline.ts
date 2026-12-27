// One batch day by day, and many batches together (spec 12.2). Every amount on the last day is the one
// that settleBatch worked out, so this page and the others can never tell two stories.
import { emptyDetail, emptyOutcome, herdPct, herdTime, prepare, settleBatch, SURPLUS_DAYS } from './batch';
import { DRAW, drawBatch, makeSampler, modeInputs } from './draws';
import { Rng } from './rng';
import { roundHalfAway } from './settlement';
import { quantile, shareBelow } from './stats';
import type { BatchInputs, Scenario } from './types';

export const SALE_WINDOW = SURPLUS_DAYS;
export const TIMELINE_LOTS = 20;
// The most that CrabShare lets an admin set (OpsM1SharePct, CapitalDisbursementRuleBuilder.Build); it uses 50 now.
export const FIRST_PAY_MOST = 0.8;

/** Whose running balance: the whole batch, the farmer or the investors together. */
export const VIEWS = ['total', 'farmer', 'investor'] as const;
export type View = (typeof VIEWS)[number];

// One place per day, from day 0, when the crabs go into their boxes, to the day of settlement.
interface Series extends Record<View, Float64Array> {
  growing: Float64Array; // crabs; the four add up to the whole batch
  waiting: Float64Array; // harvested, not sold yet
  sold: Float64Array;
  dead: Float64Array;
  spent: Float64Array; // on crabs, feed, power and water, labour and equipment, up to this day
  received: Float64Array; // from buyers, up to this day
  farmerCash: Float64Array; // `farmer` without labour and equipment, which are not paid out day by day
}

export interface Track extends Series {
  runningBudget: number; // both payments for feed, power and water
  firstPay: number;
  harvestDay: number | null; // null when the batch was sold early or died out
  midPayDay: number | null; // when CrabShare sends the second half of the running costs
  endDay: number;
}

const newSeries = (length: number): Series => {
  const column = () => new Float64Array(length);
  return {
    total: column(),
    farmer: column(),
    investor: column(),
    growing: column(),
    waiting: column(),
    sold: column(),
    dead: column(),
    spent: column(),
    received: column(),
    farmerCash: column(),
  };
};

// Returns a function that writes one batch into `out`, whose arrays must reach the last possible day.
function makeTracker(s: Scenario): (x: BatchInputs, out: Track) => void {
  const p = prepare(s);
  const o = emptyOutcome();
  const d = emptyDetail();
  const { crabs } = p;

  return (x, out) => {
    settleBatch(p, x, o, d);
    const { days } = x;
    const harvested = !o.liquidated && !o.depleted;
    const stop = o.daysUsed; // a whole number unless the batch died out
    const end = harvested ? days + SALE_WINDOW : Math.ceil(stop);
    const hasMidPay = harvested || d.voteAt >= 0.5; // as in settleBatch

    out.harvestDay = harvested ? days : null;
    out.midPayDay = hasMidPay ? Math.ceil(days / 2) : null; // HoldingStartPolicy.ComputeMidCycleEligibleAt
    out.endDay = end;
    out.runningBudget = d.opsM1 + d.opsM2;
    out.firstPay = d.opsM1;

    const windowCrabs = d.windowGood + d.windowGrade2;
    const surplusCrabs = d.surplusGood + d.surplusGrade2;
    const windowSales = d.windowGoodSales + d.windowGrade2Sales;

    for (let day = 0; day <= end; day++) {
      const farmed = Math.min(day, stop);
      const t = farmed / days;
      // Sold evenly over two weeks, so after u days u²/28 crab-days per crab are saved.
      const u = Math.max(0, day - stop);
      const waited = harvested ? (u - (u * u) / (2 * SALE_WINDOW)) * windowCrabs + u * surplusCrabs : 0;
      const crabDays = crabs * days * herdTime(x, t) + waited;
      const boxDays = crabs * farmed + waited;
      const running = roundHalfAway(x.feedActual * crabDays) + roundHalfAway(x.utilActual * boxDays);
      const extra = roundHalfAway(p.labour * crabs * farmed) + roundHalfAway(p.equipment * crabs * farmed);
      const isOver = day === end;

      const alive = day < stop ? roundHalfAway((crabs * herdPct(x, t)) / 100) : o.alive;
      out.dead[day] = crabs - alive;
      out.growing[day] = day < stop ? alive : 0;
      let sold = 0;
      let received = 0;
      if (day >= stop && o.liquidated) {
        sold = alive;
        received = o.revenue;
      } else if (day >= stop && harvested) {
        sold = d.delivered + (isOver ? windowCrabs + surplusCrabs : roundHalfAway((windowCrabs * u) / SALE_WINDOW));
        received = isOver ? o.revenue : d.forfeited + d.preorderSales + roundHalfAway((windowSales * u) / SALE_WINDOW);
      }
      out.sold[day] = sold;
      out.waiting[day] = day < stop ? 0 : alive - sold;
      out.received[day] = received;

      // On the last day the costs of the settlement itself, which a rounding of another product could miss by 1 đ.
      const farmingCost = isOver ? o.feedCost + o.utilCost : running;
      const ownCost = isOver ? o.extraCost : extra;
      out.spent[day] = d.seedPayable + farmingCost + ownCost;
      out.total[day] = received - out.spent[day] - (isOver ? p.platformCost : 0);
      const advances = d.opsM1 + (hasMidPay && day >= days / 2 ? d.opsM2 : 0);
      out.farmerCash[day] = advances - o.overage - farmingCost + (isOver ? o.topUp + o.remuneration : 0);
      out.farmer[day] = out.farmerCash[day] - ownCost;
      out.investor[day] = isOver ? o.investor : -o.capital;
    }
  };
}

const newTrack = (length: number): Track => ({ ...newSeries(length), runningBudget: 0, firstPay: 0, harvestDay: null, midPayDay: null, endDay: 0 });

export function trackOf(s: Scenario, x: BatchInputs): Track {
  const track = newTrack(x.days + SALE_WINDOW + 1);
  makeTracker(s)(x, track);
  for (const key of Object.keys(track) as (keyof Track)[]) {
    const value = track[key];
    if (value instanceof Float64Array) (track[key] as Float64Array) = value.slice(0, track.endDay + 1);
  }
  return track;
}

export interface Band {
  p5: number;
  p25: number;
  p50: number;
  p75: number;
  p95: number;
}

export interface TimelineLot {
  batch: number; // its place in the run, from 0
  inputs: BatchInputs;
  track: Track;
}

export interface TimelineView {
  bands: Band[]; // by day; a settled batch keeps its result
  lots: TimelineLot[]; // from the worst result to the best, each for the same share of all batches
  loss: number; // share of batches that end below 0
}

export interface TimelineResult {
  runs: number;
  lastDay: number;
  views: Record<View, TimelineView>;
  facts: {
    deepest: Band; // the lowest running balance of the whole batch
    deepestDay: number; // the middle one of the days on which it is reached
    firstMoneyDay: Band | null; // batches that sell nothing are left out; null when none sells
    lockedDays: Band; // from stocking to settlement
    // The farmer's own cash is needed before settlement: share of batches, and the middle first day.
    // `beforeMidPay`: the part that runs out before the second payment; `withLargerFirst`: the same if the
    // first payment were FIRST_PAY_MOST of the running costs instead of half.
    farmerShort: { share: number; day: number | null; beforeMidPay: number; withLargerFirst: number };
  };
}

const bandOf = (sorted: Float64Array): Band => ({
  p5: quantile(sorted, 0.05),
  p25: quantile(sorted, 0.25),
  p50: quantile(sorted, 0.5),
  p75: quantile(sorted, 0.75),
  p95: quantile(sorted, 0.95),
});

/** The first `n` batches of the seed, up to one block, so they are the first of a single-lot run too. */
export function runTimeline(s: Scenario, seed: number, n: number): TimelineResult {
  const lastDay = Math.ceil(s.inputs.days.high) + SALE_WINDOW;
  const rng = Rng.forBlock(seed, 0);
  const sample = makeSampler(s);
  const follow = makeTracker(s);
  const z = new Float64Array(DRAW.COUNT);
  const inputs = modeInputs(s);
  const track = newTrack(lastDay + 1);

  const balances = Object.fromEntries(
    VIEWS.map((view) => [view, Array.from({ length: lastDay + 1 }, () => new Float64Array(n))]),
  ) as Record<View, Float64Array[]>;
  const draws: Float64Array[] = [];
  const deepest = new Float64Array(n);
  const deepestDay = new Float64Array(n);
  const lockedDays = new Float64Array(n);
  const firstMoney: number[] = [];
  const shortDays: number[] = [];
  let beforeMidPay = 0;
  let withLargerFirst = 0;

  for (let i = 0; i < n; i++) {
    drawBatch(rng, z);
    draws.push(z.slice());
    sample(z, inputs);
    follow(inputs, track);
    const { endDay } = track;
    for (const view of VIEWS) {
      const days = balances[view];
      for (let day = 0; day <= lastDay; day++) days[day][i] = track[view][Math.min(day, endDay)];
    }
    let lowest = 0;
    for (let day = 1; day <= endDay; day++) if (track.total[day] < track.total[lowest]) lowest = day;
    deepest[i] = track.total[lowest];
    deepestDay[i] = lowest;
    lockedDays[i] = endDay;
    const sale = track.received.findIndex((money, day) => day <= endDay && money > 0);
    if (sale >= 0) firstMoney.push(sale);
    const short = track.farmerCash.findIndex((cash, day) => day < endDay && cash < 0);
    if (short >= 0) {
      shortDays.push(short);
      if (track.midPayDay !== null && short < track.midPayDay) {
        beforeMidPay++;
        // Until the second payment only the first one matters, and cash never rises before it.
        const more = Math.trunc(FIRST_PAY_MOST * track.runningBudget) - track.firstPay;
        if (track.farmerCash[track.midPayDay - 1] + more < 0) withLargerFirst++;
      }
    }
  }

  const lotAt = (batch: number): TimelineLot => {
    const own = modeInputs(s);
    sample(draws[batch], own);
    return { batch, inputs: own, track: trackOf(s, own) };
  };
  const views = Object.fromEntries(
    VIEWS.map((view): [View, TimelineView] => {
      const ends = balances[view][lastDay].slice();
      const order = Array.from(ends, (_, i) => i).sort((a, b) => ends[a] - ends[b] || a - b);
      const lots = Array.from({ length: TIMELINE_LOTS }, (_, k) => lotAt(order[Math.ceil((n * (2 * k + 1)) / (2 * TIMELINE_LOTS)) - 1]));
      const bands = balances[view].map((values) => bandOf(values.sort()));
      return [view, { bands, lots, loss: shareBelow(balances[view][lastDay], 0) }];
    }),
  ) as Record<View, TimelineView>;

  const middle = (values: number[]) => (values.length > 0 ? Math.round(quantile(Float64Array.from(values).sort(), 0.5)) : null);
  return {
    runs: n,
    lastDay,
    views,
    facts: {
      deepest: bandOf(deepest.sort()),
      deepestDay: Math.round(quantile(deepestDay.sort(), 0.5)),
      firstMoneyDay: firstMoney.length > 0 ? bandOf(Float64Array.from(firstMoney).sort()) : null,
      lockedDays: bandOf(lockedDays.sort()),
      farmerShort: { share: shortDays.length / n, day: middle(shortDays), beforeMidPay: beforeMidPay / n, withLargerFirst: withLargerFirst / n },
    },
  };
}
