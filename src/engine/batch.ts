// One batch from planning to each party's money (spec 3.3 to 3.7).
// Named C# files are CrabShare's, under backend/src/CrabShare.Api/Features, at commit 2a0dd2bf.
import { vi } from './format';
import { floorPct, roundHalfAway } from './settlement';
import type { BatchInputs, BatchOutcome, Scenario } from './types';

export interface TraceStep {
  group: 'von' | 'nuoi' | 'ban' | 'quyet-toan' | 'moi-ben';
  label: string;
  formula: string;
  value: number;
  unit: 'đ' | 'con' | 'g' | '%' | 'ngày';
}

const VOTE_DAYS = 3; // SurvivalPolicy.VotingHours is 72 (Settlement/SurvivalThresholds.cs)
const SALE_DAYS = 7; // funded and paid for on top of the season; half of them count for feed
export const SURPLUS_DAYS = 14;

// Rounds an amount ≥ 0 that was just multiplied out, halves up. Inputs such as 238.2 g have no exact
// double, so a true half can arrive a few units in the last place low. The nudge covers that error
// and is far below one đồng.
const round = (x: number) => roundHalfAway(x * (1 + 8 * Number.EPSILON));

// round(amount × pct / 100) with whole-number arithmetic: floor((2x + 1) / 2) of the exact product.
const roundPct = (amount: number, pct: number) => Math.floor((floorPct(2 * amount, pct) + 1) / 2);

// 100 − pct. Doubles give 0.5999999999999943 for 100 − 99.4, which would turn halves down.
const rest = (pct: number) => Math.round((100 - pct) * 1e10) / 1e10;

// InputWeightBrackets: the representative weight that the budget uses, in grams.
export function budgetWeightG(typicalG: number): number {
  if (typicalG < 125) return 113;
  if (typicalG < 150) return 138;
  if (typicalG < 200) return 175;
  if (typicalG < 250) return 225;
  if (typicalG < 300) return 275;
  if (typicalG < 350) return 325;
  return 375;
}

// Kilos of feed × 10. CostNormEvaluator.FeedKg uses decimals; whole numbers give the same halves:
// kg × 10 = N × budgetG × (pct × 10,000) × (2 × days + 7) / 200,000,000.
function feedTenths(crabs: number, budgetG: number, pctTenThousandths: number, days: number): number {
  const product = crabs * budgetG * pctTenThousandths * (2 * days + SALE_DAYS);
  return Math.max(10, Math.floor((product + 100_000_000) / 200_000_000));
}

// g(t) = 1 − (1 − t)²: the share of the season's steady deaths that has happened by time t, from 0 to 1
// of the season. Most crabs die soon after stocking (docs/cach-chon-so.md, section 8).
export const diedBy = (t: number): number => t * (2 - t);

// f(t) of spec 3.4 in percent: the herd alive at time t. Percent rather than a fraction keeps typed
// numbers such as 85 exact.
export function herdPct(x: BatchInputs, t: number): number {
  const steady = rest(rest(x.survivalPct) * diedBy(t));
  return x.massDeath && t >= x.massDeathAt ? steady * x.massDeathSurvival : steady;
}

// ∫₀ᵗ f, as a share of the season. ∫₀ᵗ g = t² − t³/3.
export function herdTime(x: BatchInputs, t: number): number {
  const loss = rest(x.survivalPct) / 100;
  const steady = (u: number) => u - loss * u * u * (1 - u / 3);
  if (!x.massDeath || t <= x.massDeathAt) return steady(t);
  const before = steady(x.massDeathAt);
  return before + x.massDeathSurvival * (steady(t) - before);
}

// When g reaches `share`; 1 or more when that is not before harvest.
const timeOfDeaths = (share: number): number => (share < 1 ? 1 - Math.sqrt(1 - share) : share);

// The earliest t at which f(t) is down to `pct`; 1 or more when that is not before harvest.
function timeDownTo(x: BatchInputs, pct: number): number {
  const loss = rest(x.survivalPct);
  const steady = timeOfDeaths((100 - pct) / loss);
  if (!x.massDeath || steady <= x.massDeathAt) return steady;
  if (herdPct(x, x.massDeathAt) <= pct) return x.massDeathAt;
  return timeOfDeaths((100 - pct / x.massDeathSurvival) / loss);
}

// What the trace shows besides the outcome.
export const emptyDetail = () => ({
  seedBudget: 0,
  feedTenths: 0,
  feedBudget: 0,
  utilBudget: 0,
  opsM1: 0,
  opsM2: 0,
  seedPayable: 0,
  voteAt: 0,
  weightG: 0,
  grade2: 0,
  good: 0,
  delivered: 0,
  windowGood: 0,
  windowGrade2: 0,
  surplusGood: 0,
  surplusGrade2: 0,
  grade2Price: 0,
  surplusGoodPrice: 0,
  surplusGrade2Price: 0,
  liquidationPrice: 0,
  forfeited: 0,
  preorderSales: 0,
  windowGoodSales: 0,
  windowGrade2Sales: 0,
  surplusGoodSales: 0,
  surplusGrade2Sales: 0,
  crabDays: 0,
  labourCost: 0,
  equipmentCost: 0,
});

export const emptyOutcome = (): BatchOutcome => ({
  capital: 0,
  revenue: 0,
  fee: 0,
  deductible: 0,
  disbursed: 0,
  remuneration: 0,
  topUp: 0,
  overage: 0,
  investor: 0,
  farmer: 0,
  platform: 0,
  survivalPct: 0,
  remunerationPct: 0,
  alive: 0,
  shortageCrabs: 0,
  liquidated: false,
  depleted: false,
  daysUsed: 0,
  feedCost: 0,
  utilCost: 0,
  extraCost: 0,
});

// Everything that depends on the scenario alone is worked out here, once.
export function prepare(s: Scenario) {
  const { rules, inputs, crabs } = s;
  return {
    crabs,
    rules,
    budgetG: budgetWeightG(inputs.startWeightG.mode),
    feedPct: Math.round(rules.feedPctPerDay * 10_000),
    preorder: floorPct(crabs, s.preorderPct),
    planWeightG: inputs.startWeightG.mode + inputs.gainPerDayG.mode * inputs.days.mode,
    // Four decimals, which is what floorPct applies.
    middleRate: Math.round(rules.baseSharePct * rules.midTierFactorPct * 100) / 10_000,
    labour: s.labourPerCrabDay ?? 0,
    equipment: s.equipmentPerCrabDay ?? 0,
    platformCost: roundHalfAway(s.platformCostPerBatch ?? 0),
  };
}

export function settleBatch(p: ReturnType<typeof prepare>, x: BatchInputs, o: BatchOutcome, d: ReturnType<typeof emptyDetail>): void {
  const { crabs, rules } = p;
  const { days, buyPrice, sellPrice } = x;

  // 3.3 Capital locked when the batch opens.
  const seedBudget = round((crabs * p.budgetG * buyPrice) / 1000); // InputWeightBrackets.ComputeBudgetVnd
  const tenths = feedTenths(crabs, p.budgetG, p.feedPct, days);
  const feedBudget = round((tenths * rules.feedPricePerKg) / 10); // BatchService.Amount
  const utilBudget = round(crabs * rules.utilPerCrabDay * (days + SALE_DAYS)); // CostNormEvaluator.FundedDays
  const opsBudget = feedBudget + utilBudget;
  const capital = Math.ceil((seedBudget + opsBudget) / crabs) * crabs; // BatchService.CostPerCrab
  const opsM1 = Math.trunc(opsBudget / 2); // CapitalDisbursementRuleBuilder.Build
  const opsM2 = opsBudget - opsM1;

  // 3.4 Farming. MortalityVoteService opens a vote when the herd is down to the mark; the sale
  // starts when it closes, unless harvest comes first.
  let stopDay = days;
  let voteAt = 1; // t_c, or 1 when farming runs to harvest
  let liquidated = false;
  if (rules.liquidateAtPct > 0) {
    const t = timeDownTo(x, rules.liquidateAtPct);
    if (t < 1) {
      // Without the tolerance a vote on day 7.000000000000001 would open on day 8.
      const saleDay = Math.ceil(t * days - 1e-12) + VOTE_DAYS;
      if (saleDay < days) {
        liquidated = true;
        stopDay = saleDay;
        voteAt = t;
      }
    }
  }
  const alive = round((crabs * herdPct(x, stopDay / days)) / 100);
  const depleted = alive === 0; // StockDepletion: nothing to sell, so it is not a liquidation
  if (depleted) {
    liquidated = false;
    voteAt = timeDownTo(x, 50 / crabs); // N × f(t) = 0.5
    stopDay = voteAt * days;
  }
  const harvested = !liquidated && !depleted;

  const seedPayable = round((crabs * x.startWeightG * buyPrice) / 1000);
  const seedPaid = Math.min(seedBudget, seedPayable);
  const savings = seedBudget - seedPaid;
  const overage = seedPayable - seedPaid;
  const weightG = x.startWeightG + x.gainPerDayG * stopDay;

  // 3.5 Selling.
  const { preorder } = p;
  const surplusPct = rest(x.surplusDiscountPct); // of the price that is left
  let revenue = 0;
  let shortageCrabs = preorder;
  let windowCrabs = 0;
  let surplusCrabs = 0;
  if (harvested) {
    const grade2 = round((alive * x.grade2Pct) / 100);
    const good = alive - grade2;
    const delivered = x.buyerDefaults ? 0 : Math.min(preorder, good);
    shortageCrabs = x.buyerDefaults ? 0 : preorder - delivered;
    const windowGood = round(((good - delivered) * x.sellThroughPct) / 100);
    const windowGrade2 = round((grade2 * x.sellThroughPct) / 100);
    const surplusGood = good - delivered - windowGood;
    const surplusGrade2 = grade2 - windowGrade2;
    windowCrabs = windowGood + windowGrade2;
    surplusCrabs = surplusGood + surplusGrade2;

    const grade2Price = round((sellPrice * rest(rules.grade2DiscountPct)) / 100);
    const surplusGoodPrice = round((sellPrice * surplusPct) / 100);
    const surplusGrade2Price = round((grade2Price * surplusPct) / 100);

    const forfeited = x.buyerDefaults ? round((rules.depositPct * preorder * p.planWeightG * sellPrice) / 100_000) : 0;
    const preorderSales = round((delivered * weightG * sellPrice) / 1000);
    const windowGoodSales = round((windowGood * weightG * sellPrice) / 1000);
    const windowGrade2Sales = round((windowGrade2 * weightG * grade2Price) / 1000);
    const surplusGoodSales = round((surplusGood * weightG * surplusGoodPrice) / 1000);
    const surplusGrade2Sales = round((surplusGrade2 * weightG * surplusGrade2Price) / 1000);
    revenue = forfeited + preorderSales + windowGoodSales + windowGrade2Sales + surplusGoodSales + surplusGrade2Sales;

    d.grade2 = grade2;
    d.good = good;
    d.delivered = delivered;
    d.windowGood = windowGood;
    d.windowGrade2 = windowGrade2;
    d.surplusGood = surplusGood;
    d.surplusGrade2 = surplusGrade2;
    d.grade2Price = grade2Price;
    d.surplusGoodPrice = surplusGoodPrice;
    d.surplusGrade2Price = surplusGrade2Price;
    d.forfeited = forfeited;
    d.preorderSales = preorderSales;
    d.windowGoodSales = windowGoodSales;
    d.windowGrade2Sales = windowGrade2Sales;
    d.surplusGoodSales = surplusGoodSales;
    d.surplusGrade2Sales = surplusGrade2Sales;
  } else if (liquidated) {
    const fullPrice = buyPrice + ((sellPrice - buyPrice) * stopDay) / days;
    const liquidationPrice = round((fullPrice * surplusPct) / 100);
    revenue = round((alive * weightG * liquidationPrice) / 1000);
    d.liquidationPrice = liquidationPrice;
  }

  // What the farmer really spends (3.7). An empty box keeps its water running.
  const crabDays = crabs * days * herdTime(x, stopDay / days) + SALE_DAYS * windowCrabs + SURPLUS_DAYS * surplusCrabs;
  const boxDays = crabs * stopDay + SALE_DAYS * windowCrabs + SURPLUS_DAYS * surplusCrabs;
  const feedCost = round(x.feedActual * crabDays);
  const utilCost = round(x.utilActual * boxDays);
  const labourCost = round(p.labour * crabs * stopDay);
  const equipmentCost = round(p.equipment * crabs * stopDay);
  const extraCost = labourCost + equipmentCost;

  // 3.6 Settlement: SettlementService.FiguresAsync gives the cost and the survival tier.
  const opsReceived = harvested || voteAt >= 0.5 ? opsBudget : opsM1;
  const disbursed = seedPaid + opsReceived;
  const deductible = harvested
    ? Math.max(0, capital - savings)
    : Math.min(capital, Math.max(disbursed, seedPayable + feedCost + utilCost));
  const fee = roundPct(revenue, rules.platformFeePct); // SettlementService.Money
  const pool = revenue - fee - deductible;

  // Cut to two decimals; whole numbers keep 84.99 and 85 apart.
  const survivalPct = Math.floor((alive * 10_000) / crabs) / 100;
  const remunerationPct =
    survivalPct < rules.lowTierPct ? 0 : survivalPct < rules.survivalThresholdPct ? p.middleRate : rules.baseSharePct;

  // settle() of settlement.ts for a batch as a whole, without its per-investor lines.
  const remuneration = pool > 0 ? floorPct(pool, remunerationPct) : 0;
  const distributable = pool - remuneration;
  const investor = Math.max(distributable, -capital);
  // Always 0 under the allowed rules: the fee never passes the revenue and the cost never passes the
  // capital. Kept because the C# engine has the cap.
  const uncovered = investor - distributable;
  const topUp = Math.max(0, deductible - disbursed - uncovered);

  o.capital = capital;
  o.revenue = revenue;
  o.fee = fee;
  o.deductible = deductible;
  o.disbursed = disbursed;
  o.remuneration = remuneration;
  o.topUp = topUp;
  o.overage = overage;
  o.investor = investor;
  o.farmer = opsReceived + topUp + remuneration - overage - feedCost - utilCost - extraCost;
  o.platform = fee - p.platformCost;
  o.survivalPct = survivalPct;
  o.remunerationPct = remunerationPct;
  o.alive = alive;
  o.shortageCrabs = shortageCrabs;
  o.liquidated = liquidated;
  o.depleted = depleted;
  o.daysUsed = stopDay;
  o.feedCost = feedCost;
  o.utilCost = utilCost;
  o.extraCost = extraCost;

  d.seedBudget = seedBudget;
  d.feedTenths = tenths;
  d.feedBudget = feedBudget;
  d.utilBudget = utilBudget;
  d.opsM1 = opsM1;
  d.opsM2 = opsM2;
  d.seedPayable = seedPayable;
  d.voteAt = voteAt;
  d.weightG = weightG;
  d.crabDays = crabDays;
  d.labourCost = labourCost;
  d.equipmentCost = equipmentCost;
}

// The returned function allocates nothing, so it can run hundreds of thousands of times a second.
export function makeEvaluator(s: Scenario): (inputs: BatchInputs, out: BatchOutcome) => void {
  const prepared = prepare(s);
  const detail = emptyDetail();
  return (inputs, out) => settleBatch(prepared, inputs, out, detail);
}

export function evaluate(s: Scenario, inputs: BatchInputs): BatchOutcome {
  const out = emptyOutcome();
  makeEvaluator(s)(inputs, out);
  return out;
}

const money = (x: number) => `${vi(x)} đ`;
const crabsText = (x: number) => `${vi(x)} con`;
const daysText = (x: number) => `${vi(x)} ngày`;
const pctText = (x: number) => `${vi(x)}%`;
const kilos = (grams: number) => `${vi(grams / 1000)} kg`;

// The same batch step by step. Every value is one that settleBatch worked out, never a second calculation.
export function trace(s: Scenario, x: BatchInputs): TraceStep[] {
  const p = prepare(s);
  const o = emptyOutcome();
  const d = emptyDetail();
  settleBatch(p, x, o, d);

  const { rules, crabs, preorder } = p;
  const { days, buyPrice, sellPrice } = x;
  const harvested = !o.liquidated && !o.depleted;
  const herd = crabsText(crabs);
  const weight = kilos(d.weightG);
  const seedPaid = Math.min(d.seedBudget, d.seedPayable);
  const opsReceived = o.disbursed - seedPaid;
  const pool = o.revenue - o.fee - o.deductible;

  const steps: TraceStep[] = [];
  const add = (group: TraceStep['group'], label: string, value: number, unit: TraceStep['unit'], formula: string) => {
    steps.push({ group, label, formula, value, unit });
  };

  add('von', 'Khối lượng dự toán mỗi con', p.budgetG, 'g', `Theo cỡ cua thả thường gặp ${vi(s.inputs.startWeightG.mode)} g`);
  add('von', 'Tiền mua cua dự toán', d.seedBudget, 'đ', `${herd} × ${kilos(p.budgetG)} × ${money(buyPrice)}`);
  add(
    'von',
    'Thức ăn dự toán, làm tròn tới 0,1 kg',
    d.feedTenths * 100,
    'g',
    d.feedTenths === 10
      ? 'Lấy mức thấp nhất là 1 kg'
      : `${herd} × ${vi(p.budgetG)} g × ${pctText(p.feedPct / 10_000)} × ${daysText(days + SALE_DAYS / 2)}`,
  );
  add('von', 'Tiền thức ăn dự toán', d.feedBudget, 'đ', `${vi(d.feedTenths / 10)} kg × ${money(rules.feedPricePerKg)}`);
  add('von', 'Tiền điện nước dự toán', d.utilBudget, 'đ', `${herd} × ${money(rules.utilPerCrabDay)} × ${daysText(days + SALE_DAYS)}`);
  add(
    'von',
    'Vốn mỗi con, làm tròn lên',
    o.capital / crabs,
    'đ',
    `(${money(d.seedBudget)} + ${money(d.feedBudget)} + ${money(d.utilBudget)}) / ${herd}`,
  );
  add('von', 'Vốn của lô', o.capital, 'đ', `${money(o.capital / crabs)} × ${herd}`);
  add('von', 'Tiền nuôi chuyển đợt 1', d.opsM1, 'đ', `(${money(d.feedBudget)} + ${money(d.utilBudget)}) × 50%`);
  add('von', 'Tiền nuôi chuyển đợt 2', d.opsM2, 'đ', `${money(d.opsM1 + d.opsM2)} − ${money(d.opsM1)}`);

  add('nuoi', 'Tiền mua cua thực tế', d.seedPayable, 'đ', `${herd} × ${kilos(x.startWeightG)} × ${money(buyPrice)}`);
  if (o.overage > 0) {
    add('nuoi', 'Mua cua vượt dự toán, người nuôi chịu', o.overage, 'đ', `${money(d.seedPayable)} − ${money(d.seedBudget)}`);
  } else if (d.seedPayable < d.seedBudget) {
    add('nuoi', 'Mua cua còn dư so với dự toán', d.seedBudget - d.seedPayable, 'đ', `${money(d.seedBudget)} − ${money(d.seedPayable)}`);
  }
  const eventSeen = x.massDeath && x.massDeathAt * days <= o.daysUsed;
  if (eventSeen) {
    add('nuoi', 'Ngày chết hàng loạt', x.massDeathAt * days, 'ngày', `${daysText(days)} × ${pctText(x.massDeathAt * 100)}`);
    add('nuoi', 'Phần cua còn lại sau đợt chết', x.massDeathSurvival * 100, '%', 'Lấy ngẫu nhiên cho lô này');
  }
  if (o.liquidated) {
    add('nuoi', 'Ngày mở bỏ phiếu dừng nuôi', d.voteAt * days, 'ngày', `${daysText(days)} × ${pctText(d.voteAt * 100)}`);
    add('nuoi', 'Ngày bán thanh lý', o.daysUsed, 'ngày', `${daysText(o.daysUsed - VOTE_DAYS)} + ${daysText(VOTE_DAYS)}`);
    const lost = pctText(100 - x.survivalPct);
    const left = eventSeen ? ` × ${pctText(x.massDeathSurvival * 100)}` : '';
    add(
      'nuoi',
      'Số cua còn sống lúc bán thanh lý',
      o.alive,
      'con',
      `${herd} × (100% − ${lost} × ${pctText(diedBy(o.daysUsed / days) * 100)})${left}`,
    );
  } else if (o.depleted) {
    add('nuoi', 'Ngày cua chết hết', o.daysUsed, 'ngày', `${daysText(days)} × ${pctText(d.voteAt * 100)}`);
    add('nuoi', 'Số cua còn sống', 0, 'con', 'Cả lô đã chết');
  } else {
    const left = eventSeen ? ` × ${pctText(x.massDeathSurvival * 100)}` : '';
    add('nuoi', 'Số cua còn sống lúc thu hoạch', o.alive, 'con', `${herd} × ${pctText(x.survivalPct)}${left}`);
  }
  add('nuoi', 'Tỷ lệ sống', o.survivalPct, '%', `${crabsText(o.alive)} / ${herd}`);
  if (!o.depleted) {
    add('nuoi', 'Khối lượng mỗi con lúc bán', d.weightG, 'g', `${vi(x.startWeightG)} g + ${vi(x.gainPerDayG)} g × ${daysText(o.daysUsed)}`);
  }
  const windowCrabs = d.windowGood + d.windowGrade2;
  const surplusCrabs = d.surplusGood + d.surplusGrade2;
  const seasonCrabDays = d.crabDays - SALE_DAYS * windowCrabs - SURPLUS_DAYS * surplusCrabs;
  add(
    'nuoi',
    'Số ngày ăn của cả đàn trong vụ',
    seasonCrabDays,
    'ngày',
    `${herd} × ${daysText(o.daysUsed)} × ${pctText((100 * seasonCrabDays) / (crabs * o.daysUsed))}`,
  );

  if (harvested) {
    const free = d.good - d.delivered;
    add('ban', 'Cua loại 2', d.grade2, 'con', `${crabsText(o.alive)} × ${pctText(x.grade2Pct)}`);
    add('ban', 'Cua đạt chuẩn', d.good, 'con', `${crabsText(o.alive)} − ${crabsText(d.grade2)}`);
    add('ban', 'Số cua được đặt trước', preorder, 'con', `${herd} × ${pctText(s.preorderPct)}`);
    add(
      'ban',
      'Giao cho người đặt trước',
      d.delivered,
      'con',
      x.buyerDefaults
        ? 'Người đặt trước bỏ cọc nên không giao'
        : `Số nhỏ hơn giữa ${crabsText(preorder)} đặt trước và ${crabsText(d.good)} đạt chuẩn`,
    );
    if (o.shortageCrabs > 0) add('ban', 'Số con giao thiếu', o.shortageCrabs, 'con', `${crabsText(preorder)} − ${crabsText(d.delivered)}`);
    const soon = pctText(x.sellThroughPct);
    const cut = `(100% − ${pctText(x.surplusDiscountPct)})`;
    add('ban', 'Cua đạt chuẩn bán trong 14 ngày', d.windowGood, 'con', `${crabsText(free)} × ${soon}`);
    add('ban', 'Cua loại 2 bán trong 14 ngày', d.windowGrade2, 'con', `${crabsText(d.grade2)} × ${soon}`);
    add('ban', 'Cua đạt chuẩn còn dư, bán xả', d.surplusGood, 'con', `${crabsText(free)} − ${crabsText(d.windowGood)}`);
    add('ban', 'Cua loại 2 còn dư, bán xả', d.surplusGrade2, 'con', `${crabsText(d.grade2)} − ${crabsText(d.windowGrade2)}`);
    add('ban', 'Giá cua loại 2', d.grade2Price, 'đ', `${money(sellPrice)} × (100% − ${pctText(rules.grade2DiscountPct)})`);
    add('ban', 'Giá bán xả cua đạt chuẩn', d.surplusGoodPrice, 'đ', `${money(sellPrice)} × ${cut}`);
    add('ban', 'Giá bán xả cua loại 2', d.surplusGrade2Price, 'đ', `${money(d.grade2Price)} × ${cut}`);

    const sales: [string, number, number, number][] = [
      ['Tiền từ người đặt trước', d.preorderSales, d.delivered, sellPrice],
      ['Tiền bán cua đạt chuẩn trong 14 ngày', d.windowGoodSales, d.windowGood, sellPrice],
      ['Tiền bán cua loại 2 trong 14 ngày', d.windowGrade2Sales, d.windowGrade2, d.grade2Price],
      ['Tiền bán xả cua đạt chuẩn', d.surplusGoodSales, d.surplusGood, d.surplusGoodPrice],
      ['Tiền bán xả cua loại 2', d.surplusGrade2Sales, d.surplusGrade2, d.surplusGrade2Price],
    ];
    for (const [label, value, count, price] of sales) {
      add('ban', label, value, 'đ', `${crabsText(count)} × ${weight} × ${money(price)}`);
    }
    const parts = sales.map(([, value]) => money(value));
    if (x.buyerDefaults) {
      add(
        'ban',
        'Tiền cọc người mua bỏ',
        d.forfeited,
        'đ',
        `${pctText(rules.depositPct)} × ${crabsText(preorder)} × ${kilos(p.planWeightG)} × ${money(sellPrice)}`,
      );
      parts.push(money(d.forfeited));
    }
    add('ban', 'Doanh thu', o.revenue, 'đ', parts.join(' + '));
  } else {
    if (preorder > 0) add('ban', 'Số con giao thiếu', preorder, 'con', `Trả lại cọc cho cả ${crabsText(preorder)} đặt trước`);
    if (o.liquidated) {
      const reached = `(${money(sellPrice)} − ${money(buyPrice)}) × ${daysText(o.daysUsed)} / ${daysText(days)}`;
      add('ban', 'Giá thanh lý', d.liquidationPrice, 'đ', `(${money(buyPrice)} + ${reached}) × (100% − ${pctText(x.surplusDiscountPct)})`);
      add('ban', 'Doanh thu', o.revenue, 'đ', `${crabsText(o.alive)} × ${weight} × ${money(d.liquidationPrice)}`);
    } else {
      add('ban', 'Doanh thu', 0, 'đ', 'Không còn cua để bán');
    }
  }

  add('quyet-toan', 'Vốn đã chuyển ra', o.disbursed, 'đ', `${money(seedPaid)} + ${money(opsReceived)}`);
  add(
    'quyet-toan',
    'Chi phí được trừ',
    o.deductible,
    'đ',
    harvested
      ? `${money(o.capital)} − ${money(d.seedBudget - seedPaid)}`
      : `Số lớn hơn giữa ${money(o.disbursed)} đã chuyển và ${money(d.seedPayable + o.feedCost + o.utilCost)} đã chi, không quá vốn ${money(o.capital)}`,
  );
  add('quyet-toan', 'Phí nền tảng', o.fee, 'đ', `${money(o.revenue)} × ${pctText(rules.platformFeePct)}`);
  add('quyet-toan', 'Tiền lời của lô, âm là lỗ', pool, 'đ', `${money(o.revenue)} − ${money(o.fee)} − ${money(o.deductible)}`);
  const survival = `Tỷ lệ sống ${pctText(o.survivalPct)}`;
  add(
    'quyet-toan',
    'Phần lời người nuôi được chia',
    o.remunerationPct,
    '%',
    o.survivalPct < rules.lowTierPct
      ? `${survival} thấp hơn mốc ${pctText(rules.lowTierPct)}`
      : o.survivalPct < rules.survivalThresholdPct
        ? `${survival} chưa tới mốc ${pctText(rules.survivalThresholdPct)}, nên lấy ${pctText(rules.baseSharePct)} × ${pctText(rules.midTierFactorPct)}`
        : `${survival} đạt mốc ${pctText(rules.survivalThresholdPct)}`,
  );
  add(
    'quyet-toan',
    'Thù lao người nuôi, bỏ phần lẻ',
    o.remuneration,
    'đ',
    pool > 0 ? `${money(pool)} × ${pctText(o.remunerationPct)}` : 'Lô không có lời nên không có thù lao',
  );
  add('quyet-toan', 'Trả bù cho người nuôi', o.topUp, 'đ', `${money(o.deductible)} − ${money(o.disbursed)}`);

  const untilSold = (season: string) =>
    harvested
      ? `(${season} + ${daysText(SALE_DAYS)} × ${crabsText(windowCrabs)} + ${daysText(SURPLUS_DAYS)} × ${crabsText(surplusCrabs)})`
      : season;
  add('moi-ben', 'Thức ăn thực tế', o.feedCost, 'đ', `${money(x.feedActual)} × ${untilSold(daysText(seasonCrabDays))}`);
  add('moi-ben', 'Điện nước thực tế', o.utilCost, 'đ', `${money(x.utilActual)} × ${untilSold(`${herd} × ${daysText(o.daysUsed)}`)}`);
  if (s.labourPerCrabDay !== null) {
    add('moi-ben', 'Tiền công chăm sóc', d.labourCost, 'đ', `${money(p.labour)} × ${herd} × ${daysText(o.daysUsed)}`);
  }
  if (s.equipmentPerCrabDay !== null) {
    add('moi-ben', 'Hao mòn máy móc', d.equipmentCost, 'đ', `${money(p.equipment)} × ${herd} × ${daysText(o.daysUsed)}`);
  }
  add('moi-ben', 'Nhà đầu tư', o.investor, 'đ', `${money(pool)} − ${money(o.remuneration)}`);
  add(
    'moi-ben',
    'Người nuôi',
    o.farmer,
    'đ',
    `${money(opsReceived)} + ${money(o.topUp)} + ${money(o.remuneration)} − ${money(o.overage)} − ${money(o.feedCost)} − ${money(o.utilCost)} − ${money(o.extraCost)}`,
  );
  add('moi-ben', 'CrabShare', o.platform, 'đ', `${money(o.fee)} − ${money(p.platformCost)}`);
  return steps;
}
