"""Independent CrabShare batch model, written from sections 3 and 4 of the design spec.

It exists to check the TypeScript simulator, so it shares no code, no fixtures and no
random numbers with it. Python 3.12 standard library only.

    python model.py --selftest   check the model against hand-worked and closed-form answers
    python model.py --write      run every scenario and write fixtures/python-check.json
"""

import argparse
import json
import math
import random
import statistics
import sys
import time
from array import array
from bisect import bisect_right
from dataclasses import dataclass, field, replace
from datetime import datetime, timezone
from fractions import Fraction
from functools import lru_cache
from multiprocessing import Pool
from pathlib import Path
from typing import NamedTuple

RUNS = 200_000
GROUPS = 100
GROUP_SIZE = RUNS // GROUPS
MAX_PROCESSES = 12
SEED = "crabshare-python-check-1"
OUTPUT = Path(__file__).resolve().parents[2] / "fixtures" / "python-check.json"
PARTIES = ("investor", "farmer", "platform")


# --- Section 3.1 and 3.2: inputs -------------------------------------------------------

# The batch of the hand-worked cases. New source data never moves it.
SAMPLE = {
    "survivalPct": (55, 85, 96),
    "buyPrice": (130_000, 180_000, 230_000),
    "sellPrice": (230_000, 330_000, 500_000),
    "days": (20, 25, 45),
    "startWeightG": (200, 225, 250),
    "gainPerDayG": (0.50, 0.55, 0.60),
    "feedActual": (40, 350, 1_000),
    "utilActual": (350, 500, 1_000),
    "grade2Pct": (0, 10, 30),
    "sellThroughPct": (60, 85, 100),
    "surplusDiscountPct": (10, 25, 50),
}
MEAT = {
    "survivalPct": (54, 84, 100),
    "buyPrice": (120_000, 150_000, 150_000),
    "sellPrice": (160_000, 270_000, 550_000),
    "days": (7, 30, 60),
    "startWeightG": (150, 200, 250),
    "gainPerDayG": (0.38, 0.53, 0.61),
    "feedActual": (30, 250, 1_000),
    "utilActual": (350, 500, 1_000),
    "grade2Pct": (0, 10, 30),
    "sellThroughPct": (60, 85, 100),
    "surplusDiscountPct": (10, 25, 50),
}
ROE = MEAT | {
    "buyPrice": (180_000, 210_000, 250_000),
    "sellPrice": (280_000, 550_000, 900_000),
    "days": (10, 20, 35),
}


@dataclass(frozen=True)
class Scenario:
    inputs: dict = field(default_factory=lambda: SAMPLE)
    triangular: bool = False
    rho_price: float = 0.6
    rho_surplus: float = -0.5
    mass_death_prob: float = 0.05
    mass_death_left_max: float = 0.5
    default_prob: float = 0.05
    crabs: int = 100
    # Percentages are Fractions so that money rounding can be exact.
    preorder_pct: Fraction = Fraction(30)
    labour_per_crab_day: float = 0
    depreciation_per_crab_day: float = 0
    platform_cost_per_batch: int = 0
    platform_fee_pct: Fraction = Fraction(2)
    base_share_pct: Fraction = Fraction(20)
    survival_threshold_pct: Fraction = Fraction(85)
    low_tier_pct: Fraction = Fraction(70)
    mid_tier_factor_pct: Fraction = Fraction(50)
    grade2_discount_pct: Fraction = Fraction(15)
    deposit_pct: Fraction = Fraction(20)
    feed_pct_per_day: Fraction = Fraction("4.5")
    feed_price_per_kg: int = 35_000
    util_per_crab_day: int = 350
    liquidate_at_pct: float | None = None


# The defaults of the app: spec 3.1, with labour and equipment counted.
FARM = {"labour_per_crab_day": 400, "depreciation_per_crab_day": 320}
SCENARIOS = {
    "meat-default": Scenario(MEAT, **FARM),
    "roe-default": Scenario(ROE, **FARM),
    "roe-liquidate50": Scenario(ROE, liquidate_at_pct=50, **FARM),
    "meat-triangular": Scenario(MEAT, triangular=True, **FARM),
}


# --- Rounding --------------------------------------------------------------------------

def round_half_away(x):
    return math.floor(x + 0.5) if x >= 0 else -math.floor(-x + 0.5)


def round_ratio(num, den):
    """num / den to the nearest integer, halves away from zero, in exact integer arithmetic."""
    q = (2 * abs(num) + den) // (2 * den)
    return q if num >= 0 else -q


def percent_round(amount, pct):
    return round_ratio(amount * pct.numerator, 100 * pct.denominator)


# --- Section 3.1: distributions --------------------------------------------------------

def normal_cdf(z):
    return 0.5 * math.erfc(-z / math.sqrt(2))


def pert_shape(low, mode, high):
    return 1 + 4 * (mode - low) / (high - low), 1 + 4 * (high - mode) / (high - low)


def beta_cumulative(alpha, beta, cells=10_000):
    """Nodes theta, integral from below, integral from above, for Beta(alpha, beta).

    Uses x = sin(theta)^2, which removes the end-point kinks of the density, and Simpson's
    rule in each cell. Both tails are accumulated from their own end to keep them accurate.
    """
    h = math.pi / 2 / cells

    def density(theta):
        return 2 * math.sin(theta) ** (2 * alpha - 1) * max(0.0, math.cos(theta)) ** (2 * beta - 1)

    ends = [density(i * h) for i in range(cells + 1)]
    areas = [(ends[i] + 4 * density((i + 0.5) * h) + ends[i + 1]) * h / 6 for i in range(cells)]
    total = math.fsum(areas)
    below, above = [0.0], [0.0]
    for area in areas:
        below.append(below[-1] + area / total)
    for area in reversed(areas):
        above.append(above[-1] + area / total)
    return h, below, above, total


Z_LIMIT = 8
Z_STEPS = 256  # table nodes per unit of z


@lru_cache(maxsize=None)
def pert_quantile_table(low, mode, high):
    """PERT value at evenly spaced z, where the probability is the normal CDF of z."""
    alpha, beta = pert_shape(low, mode, high)
    h, below, above, _ = beta_cumulative(alpha, beta)
    cells = len(below) - 1

    def node(cumulative, p):
        i = min(max(bisect_right(cumulative, p) - 1, 0), cells - 1)
        width = cumulative[i + 1] - cumulative[i]
        return (i + min(1.0, (p - cumulative[i]) / width if width else 0.0)) * h

    table = []
    for k in range(-Z_LIMIT * Z_STEPS, Z_LIMIT * Z_STEPS + 1):
        z = k / Z_STEPS
        if z <= 0:
            x = math.sin(node(below, normal_cdf(z))) ** 2
            table.append(low + (high - low) * x)
        else:
            x = math.sin(node(above, normal_cdf(-z))) ** 2
            table.append(high - (high - low) * x)
    return table


def pert_quantile(z, table):
    position = (min(max(z, -Z_LIMIT), Z_LIMIT) + Z_LIMIT) * Z_STEPS
    i = min(int(position), len(table) - 2)
    return table[i] + (position - i) * (table[i + 1] - table[i])


def triangular_quantile(z, low, mode, high):
    below, above = normal_cdf(z), normal_cdf(-z)
    if below * (high - low) <= mode - low:
        return low + math.sqrt(below * (high - low) * (mode - low))
    return high - math.sqrt(above * (high - low) * (high - mode))


def independent_sampler(rng, levels, triangular):
    low, mode, high = levels
    if low == high:
        return lambda: low
    if triangular:
        return lambda: rng.triangular(low, high, mode)
    alpha, beta = pert_shape(low, mode, high)
    return lambda: low + (high - low) * rng.betavariate(alpha, beta)


def copula_mapper(levels, triangular):
    low, mode, high = levels
    if low == high:
        return lambda z: low
    if triangular:
        return lambda z: triangular_quantile(z, low, mode, high)
    table = pert_quantile_table(low, mode, high)
    return lambda z: pert_quantile(z, table)


class Draw(NamedTuple):
    """The random numbers of one batch. Percentages are already fractions of 1."""
    survival: float
    buy_price: int
    sell_price: int
    days: int
    start_weight_g: float
    gain_per_day_g: float
    feed_actual: float
    util_actual: float
    grade2: float
    sell_through: float
    surplus_discount: float
    mass_death: bool = False
    death_time: float = 0.5
    death_left: float = 0.25
    buyer_defaults: bool = False


def batch_sampler(scenario, rng):
    """Returns a function that draws one batch."""
    levels, triangular = scenario.inputs, scenario.triangular
    alone = {key: independent_sampler(rng, levels[key], triangular) for key in (
        "survivalPct", "days", "startWeightG", "gainPerDayG", "feedActual", "utilActual", "grade2Pct")}
    linked = {key: copula_mapper(levels[key], triangular) for key in (
        "sellPrice", "buyPrice", "sellThroughPct", "surplusDiscountPct")}
    rho_price, rho_surplus = scenario.rho_price, scenario.rho_surplus
    rest_price = math.sqrt(1 - rho_price ** 2)
    rest_surplus = math.sqrt(1 - rho_surplus ** 2)
    gauss, uniform = rng.gauss, rng.random

    def draw():
        z_sell = gauss(0, 1)
        z_buy = rho_price * z_sell + rest_price * gauss(0, 1)
        z_through = gauss(0, 1)
        z_discount = rho_surplus * z_through + rest_surplus * gauss(0, 1)
        return Draw(
            survival=alone["survivalPct"]() / 100,
            buy_price=round_half_away(linked["buyPrice"](z_buy)),
            sell_price=round_half_away(linked["sellPrice"](z_sell)),
            days=round_half_away(alone["days"]()),
            start_weight_g=alone["startWeightG"](),
            gain_per_day_g=alone["gainPerDayG"](),
            feed_actual=alone["feedActual"](),
            util_actual=alone["utilActual"](),
            grade2=alone["grade2Pct"]() / 100,
            sell_through=linked["sellThroughPct"](z_through) / 100,
            surplus_discount=linked["surplusDiscountPct"](z_discount) / 100,
            mass_death=uniform() < scenario.mass_death_prob,
            death_time=uniform(),
            death_left=scenario.mass_death_left_max * uniform(),
            buyer_defaults=uniform() < scenario.default_prob,
        )

    return draw


# --- Section 3.3: capital locked when the batch opens ----------------------------------

WEIGHT_BANDS = ((100, 125, 113), (125, 150, 138), (150, 200, 175),
                (200, 250, 225), (250, 300, 275), (300, 350, 325), (350, 400, 375))


def budget_weight_g(typical_weight_g):
    for low, high, budget in WEIGHT_BANDS:
        if low <= typical_weight_g < high:
            return budget
    return WEIGHT_BANDS[0][2] if typical_weight_g < WEIGHT_BANDS[0][0] else WEIGHT_BANDS[-1][2]


class Budget(NamedTuple):
    seed: int
    feed_tenths_kg: int
    feed: int
    util: int
    capital: int
    ops: int
    ops_first: int
    ops_second: int


def open_batch(scenario, buy_price, days):
    n = scenario.crabs
    grams = n * budget_weight_g(scenario.inputs["startWeightG"][1])
    seed = round_ratio(grams * buy_price, 1000)
    # grams * pct/100 * (days + 3.5) / 100 g, in steps of 0.1 kg; the 2 clears the half day.
    pct = scenario.feed_pct_per_day
    tenths = round_ratio(grams * pct.numerator * (2 * days + 7), 2 * 100 * 100 * pct.denominator)
    tenths = max(10, tenths)
    feed = round_ratio(tenths * scenario.feed_price_per_kg, 10)
    util = n * scenario.util_per_crab_day * (days + 7)
    cost_per_crab = -(-(seed + feed + util) // n)
    ops = feed + util
    return Budget(seed, tenths, feed, util, cost_per_crab * n, ops, ops // 2, ops - ops // 2)


# --- Section 3.4: growing --------------------------------------------------------------

def living_share(d, t):
    # Deaths come fastest right after stocking and fade out by harvest.
    share = d.survival + (1 - d.survival) * (1 - t) ** 2
    return share * d.death_left if d.mass_death and t >= d.death_time else share


def living_share_integral(d, t):
    def steady(u):
        return d.survival * u + (1 - d.survival) * (1 - (1 - u) ** 3) / 3

    if d.mass_death and t > d.death_time:
        before = steady(d.death_time)
        return before + d.death_left * (steady(t) - before)
    return steady(t)


def first_time_at_or_below(d, level):
    """Earliest t in [0, 1) at which living_share(t) has fallen to `level`, or None."""
    def steady_time(target):
        # survival + (1 - survival) * (1 - t)^2 = target
        if target >= 1:
            return 0.0
        if target <= d.survival:
            return None
        return 1 - math.sqrt((target - d.survival) / (1 - d.survival))

    t = steady_time(level)
    if t is not None and t < (d.death_time if d.mass_death else 1):
        return t
    if d.mass_death:
        if living_share(d, d.death_time) <= level:
            return d.death_time
        if d.death_left > 0:
            return steady_time(level / d.death_left)
    return None


# --- Sections 3.4 to 3.7: one batch ----------------------------------------------------

class Outcome(NamedTuple):
    investor: int
    farmer: int
    platform: int
    liquidated: bool
    wiped_out: bool
    short_crabs: int
    capital: int
    revenue: int
    fee: int
    remuneration: int
    disbursed: int
    top_up: int
    deductible: int
    uncovered: int
    alive: int
    end_time: float


def run_batch(scenario, d):
    n, days = scenario.crabs, d.days
    budget = open_batch(scenario, d.buy_price, days)

    def alive_at(t):
        return round_half_away(n * living_share(d, t))

    # Which of the three endings happens, and when.
    liquidated, sale_day, end, stop = False, days, 1.0, None
    if scenario.liquidate_at_pct is not None:
        stop = first_time_at_or_below(d, scenario.liquidate_at_pct / 100)
        if stop is not None:
            vote_done = math.ceil(stop * days) + 3
            if vote_done < days:
                liquidated, sale_day, end = True, vote_done, vote_done / days
    alive = alive_at(end)
    wiped_out = alive == 0
    if wiped_out:
        liquidated = False
        stop = first_time_at_or_below(d, 0.5 / n)
        end = 1.0 if stop is None else stop  # None only if the share reaches 0.5/n exactly at t = 1
        stop = end
    cut_short = liquidated or wiped_out

    # Section 3.5: sales.
    reserved = n * scenario.preorder_pct.numerator // (100 * scenario.preorder_pct.denominator)
    revenue = sold_in_window = sold_off = 0
    short_crabs = reserved
    if liquidated:
        kg = (d.start_weight_g + d.gain_per_day_g * sale_day) / 1000
        blend = d.buy_price + (d.sell_price - d.buy_price) * sale_day / days
        revenue = round_half_away(alive * kg * round_half_away(blend * (1 - d.surplus_discount)))
    elif not wiped_out:
        kg = (d.start_weight_g + d.gain_per_day_g * days) / 1000
        second_grade = round_half_away(alive * d.grade2)
        first_grade = alive - second_grade
        if d.buyer_defaults:
            delivered = short_crabs = 0
            plan_kg = (scenario.inputs["startWeightG"][1]
                       + scenario.inputs["gainPerDayG"][1] * scenario.inputs["days"][1]) / 1000
            revenue += round_half_away(
                float(scenario.deposit_pct) / 100 * reserved * plan_kg * d.sell_price)
        else:
            delivered = min(reserved, first_grade)
            short_crabs = reserved - delivered
            revenue += round_half_away(delivered * kg * d.sell_price)
        second_price = percent_round(d.sell_price, 100 - scenario.grade2_discount_pct)
        for count, price in ((first_grade - delivered, d.sell_price), (second_grade, second_price)):
            in_window = round_half_away(count * d.sell_through)
            left = count - in_window
            clearance_price = round_half_away(price * (1 - d.surplus_discount))
            revenue += round_half_away(in_window * kg * price)
            revenue += round_half_away(left * kg * clearance_price)
            sold_in_window += in_window
            sold_off += left

    # What the farmer really spends (sections 3.4 and 3.7).
    seed_payable = round_half_away(n * d.start_weight_g / 1000 * d.buy_price)
    seed_paid = min(budget.seed, seed_payable)
    savings = max(0, budget.seed - seed_payable)
    overage = max(0, seed_payable - budget.seed)
    after_harvest = 7 * sold_in_window + 14 * sold_off
    crab_days = n * days * living_share_integral(d, end)
    box_days = n * end * days
    feed_spent = round_half_away(d.feed_actual * (crab_days + after_harvest))
    util_spent = round_half_away(d.util_actual * (box_days + after_harvest))
    labour = round_half_away(scenario.labour_per_crab_day * box_days)
    depreciation = round_half_away(scenario.depreciation_per_crab_day * box_days)

    # Section 3.6: settlement.
    ops_received = budget.ops
    if cut_short and stop < 0.5:
        ops_received = budget.ops_first
    disbursed = seed_paid + ops_received
    if cut_short:
        deductible = min(budget.capital, max(disbursed, seed_payable + feed_spent + util_spent))
    else:
        deductible = max(0, budget.capital - savings)
    fee = percent_round(revenue, scenario.platform_fee_pct)
    pool = revenue - fee - deductible
    hundredths = 10_000 * alive // n  # survival percentage cut to two decimals, times 100
    if hundredths < 100 * scenario.low_tier_pct:
        share = Fraction(0)
    elif hundredths < 100 * scenario.survival_threshold_pct:
        share = scenario.base_share_pct * scenario.mid_tier_factor_pct / 10_000
    else:
        share = scenario.base_share_pct / 100
    remuneration = max(0, pool) * share.numerator // share.denominator
    distributable = pool - remuneration
    investor = max(distributable, -budget.capital)
    uncovered = investor - distributable
    top_up = max(0, deductible - disbursed - uncovered)

    # Section 3.7: every đồng that came in went somewhere, with nothing left unspent.
    if budget.capital + revenue != (budget.capital + investor) + remuneration + fee + disbursed + top_up:
        raise ArithmeticError(f"money not conserved: {scenario} {d}")

    return Outcome(
        investor=investor,
        farmer=ops_received + top_up + remuneration - overage - feed_spent - util_spent
        - labour - depreciation,
        platform=fee - scenario.platform_cost_per_batch,
        liquidated=liquidated, wiped_out=wiped_out, short_crabs=short_crabs,
        capital=budget.capital, revenue=revenue, fee=fee, remuneration=remuneration,
        disbursed=disbursed, top_up=top_up, deductible=deductible, uncovered=uncovered,
        alive=alive, end_time=end,
    )


# --- Section 4: statistics -------------------------------------------------------------

def quantile(ordered, p):
    """Linear interpolation between order statistics (type 7)."""
    position = (len(ordered) - 1) * p
    i = math.floor(position)
    j = min(i + 1, len(ordered) - 1)
    return ordered[i] + (position - i) * (ordered[j] - ordered[i])


def party_metrics(values):
    ordered = sorted(values)
    worst = -(-len(ordered) // 20)  # ceil(5% of n)
    return {
        "loss": sum(v < 0 for v in ordered) / len(ordered),
        "mean": sum(ordered) / len(ordered),
        "p5": quantile(ordered, 0.05),
        "p50": quantile(ordered, 0.50),
        "p95": quantile(ordered, 0.95),
        "cvar5": sum(ordered[:worst]) / worst,
    }


def with_errors(whole, groups):
    """Adds the standard error of each metric: its spread over the groups / sqrt(groups)."""
    result = {}
    for key, value in whole.items():
        result[key] = value
        result[key + "Se"] = statistics.stdev(g[key] for g in groups) / math.sqrt(len(groups))
    return result


def run_group(task):
    name, group = task
    scenario = SCENARIOS[name]
    # Seeding per scenario and group makes the output independent of the process count.
    draw = batch_sampler(scenario, random.Random(f"{SEED}/{name}/{group}"))
    values = {party: array("q") for party in PARTIES}
    mass_death = liquidated = shortage = 0
    for _ in range(GROUP_SIZE):
        d = draw()
        o = run_batch(scenario, d)
        values["investor"].append(o.investor)
        values["farmer"].append(o.farmer)
        values["platform"].append(o.platform)
        mass_death += d.mass_death
        liquidated += o.liquidated
        shortage += o.short_crabs > 0
    rates = {"massDeath": mass_death / GROUP_SIZE, "liquidated": liquidated / GROUP_SIZE,
             "shortage": shortage / GROUP_SIZE}
    return name, values, {party: party_metrics(values[party]) for party in PARTIES}, rates


def run_all():
    tasks = [(name, group) for name in SCENARIOS for group in range(GROUPS)]
    collected = {name: [] for name in SCENARIOS}
    with Pool(MAX_PROCESSES) as pool:
        for name, *rest in pool.imap(run_group, tasks, chunksize=4):
            collected[name].append(rest)
    report = {}
    for name, groups in collected.items():
        entry = {}
        for party in PARTIES:
            everything = array("q")
            for values, _, _ in groups:
                everything.extend(values[party])
            entry[party] = with_errors(party_metrics(everything), [m[party] for _, m, _ in groups])
        rates = [r for _, _, r in groups]
        entry |= with_errors({key: statistics.fmean(r[key] for r in rates) for key in rates[0]}, rates)
        report[name] = entry
    return report


def print_headlines(report):
    for name, entry in report.items():
        print(f"\n{name}: mass death {entry['massDeath']:.4f}, liquidated {entry['liquidated']:.4f}, "
              f"shortage {entry['shortage']:.4f} (se {entry['shortageSe']:.4f})")
        print(f"  {'':9}{'loss':>16}{'mean':>20}{'p5':>13}{'p50':>13}{'p95':>13}{'cvar5':>13}")
        for party in PARTIES:
            m = entry[party]
            print(f"  {party:9}{m['loss']:>9.4f}±{m['lossSe']:.4f}{m['mean']:>13,.0f}±{m['meanSe']:<6,.0f}"
                  f"{m['p5']:>13,.0f}{m['p50']:>13,.0f}{m['p95']:>13,.0f}{m['cvar5']:>13,.0f}")


# --- Self-test -------------------------------------------------------------------------

class Checks:
    def __init__(self):
        self.failed = 0
        self.passed = 0

    def ok(self, label, condition, detail=""):
        self.passed += bool(condition)
        self.failed += not condition
        print(f"{'ok  ' if condition else 'FAIL'} {label}{'  ' + detail if detail else ''}")

    def equal(self, label, actual, expected):
        self.ok(label, actual == expected, "" if actual == expected else f"{actual} != {expected}")

    def near(self, label, actual, expected, tolerance):
        self.ok(label, abs(actual - expected) <= tolerance,
                f"{actual:.6g} vs {expected:.6g} (tolerance {tolerance:.2g})")


def ranks(values):
    order = sorted(range(len(values)), key=values.__getitem__)
    result = [0] * len(values)
    for rank, i in enumerate(order):
        result[i] = rank
    return result


def selftest():
    c = Checks()
    rng = random.Random("selftest")

    print("Rounding and budget")
    c.equal("round is half away from zero",
            [round_half_away(x) for x in (0.5, 1.5, -0.5, -2.5, 2.4)], [1, 2, -1, -3, 2])
    c.equal("weight bands include the lower end only",
            [budget_weight_g(g) for g in (90, 100, 125, 199, 200, 225, 250, 349, 350, 400)],
            [113, 113, 138, 175, 225, 225, 275, 325, 375, 375])
    # 22.5 kg x 4.5% x 28.5 days = 28.856 kg -> 28.9 kg x 35,000.
    c.equal("budget of a 25-day meat batch", open_batch(Scenario(), 180_000, 25),
            Budget(4_050_000, 289, 1_011_500, 1_120_000, 6_181_500, 2_131_500, 1_065_750, 1_065_750))
    # A norm of 100/21 % over 7 + 3.5 days is 50%: 22.5 kg x 50% = 11.25 kg exactly.
    c.equal("feed budget rounds an exact half up",
            open_batch(Scenario(feed_pct_per_day=Fraction(100, 21)), 180_000, 7).feed_tenths_kg, 113)

    print("\nHand-worked batches")
    base = Draw(survival=0.9, buy_price=180_000, sell_price=330_000, days=25, start_weight_g=225,
                gain_per_day_g=0.55, feed_actual=700, util_actual=500, grade2=0.10,
                sell_through=0.78, surplus_discount=0.25)
    # 90 alive, 9 second grade, 30 delivered; 40 + 7 sold in the window, 11 + 2 cleared.
    # Lines: 2,363,625 + 3,151,500 + 649,997 + 468,786 + 100,454.
    o = run_batch(Scenario(), base)
    c.equal("harvest: revenue, fee, pay", (o.revenue, o.fee, o.remuneration), (6_734_362, 134_687, 83_635))
    c.equal("harvest: investor, farmer, platform", o[:3], (334_540, -1_281_398, 134_687))
    # Forfeited deposit 20% x 30 x 0.23875 kg x 330,000 = 472,725, then all 80 + 9 living crabs sell.
    o = run_batch(Scenario(), base._replace(survival=0.89, buyer_defaults=True, sell_through=1.0))
    c.equal("buyer defaults: deposit plus full sale, no shortage", (o.revenue, o.short_crabs),
            (472_725 + 6_303_000 + 602_724, 0))
    # Heavier crabs cost 4,320,000 against a budget of 4,050,000.
    heavy = run_batch(Scenario(), base._replace(start_weight_g=240))
    light = run_batch(Scenario(), base._replace(start_weight_g=210))
    c.equal("heavy seed: capital fully deducted", (heavy.deductible, heavy.disbursed), (6_181_500, 6_181_500))
    c.equal("light seed: saving of 270,000 lowers the deduction", (light.deductible, light.disbursed),
            (5_911_500, 5_911_500))
    sick = base._replace(mass_death=True, death_time=0.4, death_left=0.4)
    # t_c 0.4, vote ends day 13, (1 - 0.1 x 0.7696) x 0.4 = 36.9 -> 37 alive at 232.15 g, price 193,500.
    # Crab-days 100 x (9.65333 + 0.4 x (12.44117 - 9.65333)) = 1,076.85, so feed 753,793 and utilities 650,000.
    o = run_batch(Scenario(liquidate_at_pct=50), sick)
    c.equal("liquidation: flags, alive, shortage", (o.liquidated, o.alive, o.short_crabs), (True, 37, 30))
    c.equal("liquidation: revenue, deductible, top-up", (o.revenue, o.deductible, o.top_up),
            (1_662_078, 5_453_793, 338_043))
    c.equal("liquidation: investor, farmer, platform", o[:3], (-3_824_957, 0, 33_242))
    late = sick._replace(death_time=0.9)
    c.equal("liquidation too late becomes a harvest",
            run_batch(Scenario(liquidate_at_pct=50), late), run_batch(Scenario(), late))
    # Everything dies at t = 0.6, after the second payment.
    o = run_batch(Scenario(), base._replace(mass_death=True, death_time=0.6, death_left=0.002))
    c.equal("wipe-out: ending", (o.wiped_out, o.liquidated, o.end_time, o.revenue, o.short_crabs),
            (True, False, 0.6, 0, 30))
    c.equal("wipe-out: investor, farmer, platform", o[:3], (-6_181_500, 381_900, 0))
    rich = base._replace(sell_price=600_000)
    rates = []
    for alive in (69, 70, 84, 85):
        o = run_batch(Scenario(), rich._replace(survival=alive / 100))
        rates.append(o.remuneration / (o.remuneration + o.investor))
    c.ok("pay tiers at 69, 70, 84, 85 crabs of 100",
         all(abs(a - b) < 1e-5 for a, b in zip(rates, (0, 0.1, 0.1, 0.2))), str([round(r, 4) for r in rates]))

    print("\nGrowing, against brute force")
    worst_area = worst_time = 0.0
    steps = 4_000
    for _ in range(150):
        d = base._replace(survival=rng.random(), mass_death=rng.random() < 0.7,
                          death_time=rng.random(), death_left=rng.random() / 2)
        t = rng.random()
        area = sum(living_share(d, (i + 0.5) * t / steps) for i in range(steps)) * t / steps
        worst_area = max(worst_area, abs(area - living_share_integral(d, t)))
        level = rng.choice((0.7, 0.5, 0.3, 0.005))
        scan = next((i / steps for i in range(steps) if living_share(d, i / steps) <= level), None)
        found = first_time_at_or_below(d, level)
        if scan is None:
            worst_time = max(worst_time, 0 if found is None else 1 - found)
        else:
            worst_time = max(worst_time, 1 if found is None else abs(scan - found))
    c.near("integral of the living share", worst_area, 0, 2 / steps)
    c.near("first time below a level", worst_time, 0, 1.01 / steps)

    print("\nDistributions")
    # Beta(1, 5) has the closed-form quantile 1 - (1 - p)^(1/5).
    table = pert_quantile_table(0, 0, 1)
    error = max(abs(pert_quantile(z / 10, table) - (1 - normal_cdf(-z / 10) ** 0.2)) for z in range(-40, 41))
    c.near("quantile table against a closed form", error, 0, 1e-5)
    alpha, beta = pert_shape(*MEAT["sellPrice"])
    exact = math.exp(math.lgamma(alpha) + math.lgamma(beta) - math.lgamma(alpha + beta))
    c.near("beta function by integration", beta_cumulative(alpha, beta)[3] / exact, 1, 1e-9)

    size = 100_000
    for label, scenario in (("meat", Scenario(MEAT)), ("roe", Scenario(ROE)),
                            ("triangular", Scenario(MEAT, triangular=True))):
        for key, (low, mode, high) in scenario.inputs.items():
            if label == "roe" and MEAT[key] == ROE[key]:
                continue
            if scenario.triangular:
                mean = (low + mode + high) / 3
                sd = math.sqrt((low**2 + mode**2 + high**2 - low*mode - low*high - mode*high) / 18)
            else:
                alpha, beta = pert_shape(low, mode, high)
                mean = (low + 4 * mode + high) / 6
                sd = (high - low) * math.sqrt(alpha * beta / 7) / 6
            alone = independent_sampler(rng, (low, mode, high), scenario.triangular)
            through_z = copula_mapper((low, mode, high), scenario.triangular)
            for method, sample in (("direct", [alone() for _ in range(size)]),
                                   ("copula", [through_z(rng.gauss(0, 1)) for _ in range(size)])):
                got_mean, got_sd = statistics.fmean(sample), statistics.pstdev(sample)
                c.ok(f"{label} {key} {method}: mean and spread",
                     abs(got_mean - mean) < 4.5 * sd / math.sqrt(size) and abs(got_sd / sd - 1) < 0.015
                     and low <= min(sample) and max(sample) <= high,
                     f"mean {got_mean:.6g} vs {mean:.6g}, sd {got_sd:.4g} vs {sd:.4g}")

    print("\nCorrelations (Spearman, exact value for a Gaussian copula is 6/pi asin(rho/2))")
    for label, scenario in (("PERT", Scenario()), ("triangular", Scenario(triangular=True))):
        draw = batch_sampler(scenario, rng)
        sample = [draw() for _ in range(size)]
        column = {name: ranks([getattr(d, name) for d in sample]) for name in (
            "sell_price", "buy_price", "sell_through", "surplus_discount", "survival", "days")}
        for a, b, rho in (("sell_price", "buy_price", 0.6), ("sell_through", "surplus_discount", -0.5),
                          ("sell_price", "sell_through", 0), ("buy_price", "surplus_discount", 0),
                          ("survival", "sell_price", 0), ("days", "survival", 0)):
            c.near(f"{label} {a} / {b}", statistics.correlation(column[a], column[b]),
                   6 / math.pi * math.asin(rho / 2), 0.014)
        c.near(f"{label} mass death rate", sum(d.mass_death for d in sample) / size, 0.05, 0.0031)
        c.near(f"{label} buyer default rate", sum(d.buyer_defaults for d in sample) / size, 0.05, 0.0031)
        c.near(f"{label} share left after mass death", statistics.fmean(d.death_left for d in sample), 0.25, 0.0021)

    print("\nInvariants over random batches and random rules (run_batch raises if money leaks)")
    batches = endings = leaks = bounds = 0
    kinds = set()
    for _ in range(400):
        low_tier = rng.randint(0, 90)
        base_inputs = rng.choice((MEAT, ROE))
        scenario = Scenario(
            inputs=base_inputs | {"survivalPct": rng.choice(((0, 40, 90), (55, 85, 96), (0, 1, 3)))},
            triangular=rng.random() < 0.3, mass_death_prob=rng.choice((0.05, 0.6)),
            default_prob=rng.choice((0.05, 0.5)), crabs=rng.choice((1, 7, 37, 100, 333)),
            preorder_pct=Fraction(rng.randint(0, 50)), platform_fee_pct=Fraction(rng.randint(0, 40), 2),
            base_share_pct=Fraction(rng.randint(0, 50)), low_tier_pct=Fraction(low_tier),
            survival_threshold_pct=Fraction(rng.randint(max(70, low_tier), 100)),
            mid_tier_factor_pct=Fraction(rng.randint(0, 100)), deposit_pct=Fraction(rng.randint(0, 100)),
            grade2_discount_pct=Fraction(rng.randint(0, 50)), feed_pct_per_day=Fraction(rng.randint(0, 150), 10),
            feed_price_per_kg=rng.randint(0, 200_000), util_per_crab_day=rng.randint(0, 5_000),
            liquidate_at_pct=rng.choice((None, 70, 50, 30)))
        draw = batch_sampler(scenario, rng)
        for _ in range(100):
            d = draw()
            try:
                o = run_batch(scenario, d)
            except ArithmeticError:
                leaks += 1
                continue
            batches += 1
            kinds.add((o.liquidated, o.wiped_out))
            endings += o.wiped_out and (o.revenue != 0 or o.alive != 0 or o.liquidated)
            bounds += not (o.investor >= -o.capital and o.uncovered == 0 and o.remuneration >= 0
                           and o.top_up >= 0 and o.revenue >= 0 and o.disbursed <= o.capital
                           and o.disbursed + o.top_up == o.deductible)
    c.equal(f"money conserved in all {batches} batches", leaks, 0)
    c.equal("all three endings were exercised", len(kinds), 3)
    c.equal("wiped-out batches earn nothing", endings, 0)
    c.equal("investor loss capped, nothing uncovered, top-up closes the gap", bounds, 0)

    dead = Scenario(MEAT | {"survivalPct": (0, 0, 0)})
    draw = batch_sampler(dead, rng)
    outcomes = [run_batch(dead, draw()) for _ in range(5_000)]
    c.ok("survival 0 gives no crab revenue",
         all(o.revenue == 0 and o.fee == 0 and o.investor == -o.deductible for o in outcomes))

    print("\nStatistics")
    c.equal("type 7 quantiles", [quantile([1, 2, 3, 4], p) for p in (0, 0.25, 0.5, 1)], [1, 1.75, 2.5, 4])
    m = party_metrics([-3, -1, 0, 5] + [10] * 17)  # n = 21, so the worst 5% is 2 batches
    c.equal("CVaR takes ceil(5% n) batches; zero is not a loss", (m["cvar5"], m["loss"]), (-2, 2 / 21))

    print(f"\n{c.passed} passed, {c.failed} failed")
    return c.failed == 0


def write():
    started = time.perf_counter()
    report = run_all()
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    payload = {"generatedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
               "runs": RUNS, "scenarios": report}
    OUTPUT.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8", newline="\n")
    print_headlines(report)
    print(f"\nWrote {OUTPUT} in {time.perf_counter() - started:.0f} s")


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--selftest", action="store_true")
    mode.add_argument("--write", action="store_true")
    if parser.parse_args().selftest:
        sys.exit(0 if selftest() else 1)
    write()


if __name__ == "__main__":
    main()
