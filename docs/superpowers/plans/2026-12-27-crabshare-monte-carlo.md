# CrabShare Monte Carlo Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A local web app that simulates many random CrabShare crab batches under the platform's real money rules and shows who gains, who loses and why.

**Architecture:** A pure TypeScript engine (`src/engine`) with no DOM access; a Web Worker pool that runs fixed 10,000-batch blocks; a React UI that renders results. Correctness is proven from outside: a C# harness generates known answers from CrabShare's own settlement engine, and an independent Python program re-implements the model from the spec.

**Tech Stack:** TypeScript 7, React 19, Vite 8, Tailwind CSS 4, d3-scale, Vitest 5, Playwright, .NET 10 (parity tool only), Python 3.12 standard library (independent check only).

**Spec:** `docs/superpowers/specs/2026-12-27-crabshare-monte-carlo-design.md` (Vietnamese). Section 3 is the binding definition of the model; section numbers below refer to it.

## Global Constraints

- Money is integer đồng. `round` = half away from zero. Weights are grams.
- Every formula comes from spec section 3. If a formula seems wrong, stop and report; do not change it.
- `src/engine` and `src/worker` never import from React, `src/ui`, `src/charts`, `src/pages` or `src/state`.
- The tool tests whether the model holds up; it never argues for success (spec section 1). Show the rules in force first, name bad results plainly, then causes and options. Never tune a default or a yardstick to a result.
- No network calls at runtime. No analytics. Fonts are bundled from npm packages.
- Same scenario and seed give the same result for any worker count.
- Every random number of a batch is drawn in the fixed order of `DRAW`, used or not.
- UI copy is plain Vietnamese, sentence case, short. The everyday phrase is the label ("5 lô xấu nhất trong 100"), the technical term is small secondary text ("CVaR 5%"). P5 and P95 appear only in tables, because P5 sits on the edge of the 5% mass-death event. Never use the words "ROI", "lợi suất", "cam kết lợi nhuận".
- Every results page shows: "Kết quả đúng theo giả định đã nhập, không phải dự báo."
- Look and wording follow `docs/ui-direction.md`; every UI task reads it first. Loss `#dc4a1c`, gain `#1d8a5a`. Loss and gain are always named in words too. Parties are told apart by label and position, not colour. Flat: hairline borders, no gradients, no large shadows. Light theme only.
- Font: Be Vietnam Pro. Icons: `@phosphor-icons/react`. No emoji.
- Money is shown as `1,25 triệu` from one million up, else `12.300 đ`; negative with `−`; decimal comma.
- Code comments and identifiers in English; test names in English.
- Commit after each green step with a conventional message ending in the line `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`. Never push, never add a remote.

## Review Focus

1. A number typed half way ("", "-", "1.", "abc", pasted "350.000") — the field explains the problem beside itself, the last valid result stays, nothing shows NaN. (Task 6, Task 7)
2. All inputs fixed (low = mode = high), so every batch is identical and rank correlation is undefined — drivers show no effect, no NaN, boxes stack in one column. (Task 4, Task 7)
3. Extreme but allowed scenarios: survival 0, one crab, event chance 100, discount 100 — money still balances, nothing divides by zero. (Task 3)
4. Dragging a slider fast — an older run must never overwrite a newer one. (Task 5)
5. A saved or uploaded scenario from an older or damaged file — rejected with a message, current scenario kept, app still opens. (Task 6)

## File Structure

```
src/engine/rng.ts         xoshiro128++ stream, jump, uniform, normal
src/engine/dist.ts        normal quantile, PERT and triangular quantile tables
src/engine/settlement.ts  exact port of the C# settlement engine
src/engine/types.ts       all shared engine types
src/engine/defaults.ts    rules in force, product presets, input metadata, sources
src/engine/validate.ts    bounds and ordering checks for a scenario
src/engine/draws.ts       draw order, turning draws into batch inputs
src/engine/batch.ts       one batch from inputs to each party's money, plus trace
src/engine/simulate.ts    one block of batches into typed arrays
src/engine/stats.ts       summaries, quantiles, Spearman, dots, convergence
src/engine/analysis.ts    drivers, break-even, rule comparison, sweep
src/engine/platform.ts    many batches over months, portfolio of batches
src/worker/               protocol.ts, worker.ts, pool.ts
src/state/                scenario store, persistence, import and export
src/ui/                   shared controls, formatting, layout shell
src/charts/               SVG chart components and PNG export
src/pages/lot|rules|platform|assumptions|trust/
tools/parity/             C# known-answer generator
tools/python-check/       independent Python model
fixtures/                 settlement-golden.json, python-check.json
e2e/                      Playwright tests
```

## Work split

Order: 1, 2, 3, 4, 12, 5, 6, then 7, 8, 9, 10 and 13 side by side, then 14, then 11. Tasks 1–5 and 12 are a chain (engine). Task P runs beside them because it may not read the TypeScript. Task 6 builds the shell and shared parts every page uses. Tasks 7–10 are one page each, in separate folders, so they run at the same time in separate git worktrees. Task 11 joins everything.

---

### Task 1: Project scaffold, random numbers and distributions

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.tsx` (renders "CrabShare Monte Carlo" only), `.gitattributes` (`* text=auto eol=lf`)
- Create: `src/engine/rng.ts`, `src/engine/dist.ts`
- Test: `tests/engine/rng.test.ts`, `tests/engine/dist.test.ts`

**Interfaces:**
- Produces:
```ts
// rng.ts
export class Rng {
  static forBlock(seed: number, block: number): Rng; // seed → 4 words by splitmix32, then jump() `block` times
  nextU32(): number;
  uniform(): number; // (u32 + 0.5) / 2^32, never 0 or 1
  normal(): number;  // normalQuantile(uniform()), exactly one u32 per normal
}
// dist.ts
export function normalQuantile(p: number): number; // Φ⁻¹ by Wichura AS241 (PPND16); 0 → -Infinity, 1 → Infinity
export function normalCdf(z: number): number;      // |error| < 1e-9
export type Shape = 'pert' | 'triangular';
export function makeQuantile(low: number, mode: number, high: number, shape: Shape): (z: number) => number;
```
- `makeQuantile` maps a standard normal z to the value at probability Φ(z): a table over z in [−6, 6] with linear interpolation, clamped outside; constant when `low === high`.

- [ ] **Step 1:** Scaffold with exact versions: react and react-dom 19.3.1, vite 8.4.6, @vitejs/plugin-react 6.4.0, typescript 7.1.2, tailwindcss and @tailwindcss/vite 4.3.5, vitest 5.1.2, fast-check 5.0.1, d3-scale 4.0.3, @phosphor-icons/react 2.1.10, @fontsource/be-vietnam-pro 6.0.1, plus their `@types`. Scripts: `dev`, `build` (`tsc --noEmit && vite build`), `typecheck`, `test` (`vitest run`). `strict` and `noUncheckedIndexedAccess` stay readable: set `strict: true`, `noUncheckedIndexedAccess: false`. `vite.config.ts` sets `base: './'`.
- [ ] **Step 2: Write failing tests**
```ts
// rng.test.ts
test('matches the reference xoshiro128++ sequence for state 1,2,3,4', ...)
  // first outputs: 641, 1573767, 3222811527, 3517856514, 836907274, 4247214768, 3867114732, 1355841295
test('same seed and block repeat; different blocks and seeds differ', ...)
test('forBlock(seed, 3) equals block 0 stream jumped three times', ...)
test('uniform mean 0.5±0.002 and variance 1/12±0.002 over 200k; normal mean 0±0.01, sd 1±0.01', ...)
// dist.test.ts
test('normalQuantile known points', ...) // 0.5→0, 0.975→1.959963985, 0.05→-1.644853627, each within 1e-8
test('normalCdf inverts normalQuantile within 1e-9', ...)
test('PERT mean is (a+4b+c)/6 within 0.2% for 55/85/96, 350/600/850, 0/10/30, 60/85/100', ...)
test('PERT with mode at an end (0,0,10) and (0,10,10) stays inside the range and is increasing', ...)
test('PERT 55/85/96 quantiles at 0.05, 0.5, 0.95 match numeric integration of the Beta density within 0.01', ...)
test('triangular quantile matches the closed form within 0.1% of the range', ...)
test('low === high returns the constant', ...)
```
- [ ] **Step 3:** Expose the raw-state constructor needed by the reference test as `Rng.fromState(a,b,c,d)`. If the listed reference outputs do not match a careful implementation of the published algorithm (https://prng.di.unimi.it/xoshiro128plusplus.c), recompute them by hand from the C source and say so in the report.
- [ ] **Step 4:** Run `npm test` and `npm run build`. Expected: all pass, no warnings.
- [ ] **Step 5:** Commit `feat: scaffold project with seeded random numbers and distributions`.

### Task 2: Settlement port proven against the C# engine

**Files:**
- Create: `src/engine/settlement.ts`, `tools/parity/Parity.csproj`, `tools/parity/Program.cs`, `tools/parity/README.md`, `fixtures/settlement-golden.json`
- Test: `tests/engine/settlement.test.ts`

**Interfaces:**
- Produces:
```ts
export interface SettlementInput { actualRevenue: number; lockedStandardCost: number; operatorSharePct: number; taxWithholdingPct: number; platformFee: number; shares: { investorId: number; capital: number }[] }
export interface SettlementLine { investorId: number; capital: number; profitShare: number; taxWithheld: number; netPayout: number }
export interface SettlementResult { revenuePool: number; operatorRemuneration: number; distributable: number; uncoveredLoss: number; taxTotal: number; lines: SettlementLine[] }
export function settle(input: SettlementInput): SettlementResult; // exact, BigInt where a product can pass 2^53
export function floorPct(amount: number, pct: number): number;    // floor(amount × pct / 100) exact, pct up to 4 decimals, amount ≥ 0
export function roundHalfAway(x: number): number;
```

- [ ] **Step 1:** `Parity.csproj` targets net10.0 and compiles CrabShare's source directly, so nothing is written into the CrabShare folder: `<Compile Include="..\..\..\crabshare\backend\src\CrabShare.SettlementEngine\*.cs" Link="Engine\%(Filename)%(Extension)" />`. Only read from `C:\CODE\crabshare`; never edit it.
- [ ] **Step 2:** `Program.cs` writes `fixtures/settlement-golden.json`: `{ crabshareCommit, generatedAt, cases: [{ input, result }] }` with seeded `System.Random(20261227)`, 3,000 cases: 1,500 ordinary (revenue 0–60M, cost 1–40M, 1–40 investors whose capital is a multiple of a per-crab cost), 500 losses near and past total capital, 500 with tiny and odd amounts (1–999 đ) that force leftover đồng, 500 with fractional rates (e.g. 7.25, 12.5) and tax. Take the commit from `git -C C:\CODE\crabshare rev-parse --short HEAD`. One case per line to keep the diff readable.
- [ ] **Step 3: Write failing tests:** the five hand-worked cases in `C:\CODE\crabshare\backend\tests\CrabShare.SettlementEngine.Tests\SettlementCalculatorTests.cs` (150M/100M/7% gives pool 50,000,000, remuneration 3,500,000, lines 13,950,000 / 23,250,000 / 9,300,000; the 2,000,001 case gives 310,001 / 310,000 / 310,000; the loss case; the loss-past-capital case with uncovered 20,000,000; the 5% tax case), and `every golden case matches to the đồng` which reports the count of mismatches and the first three.
- [ ] **Step 4:** Implement `settle` as a faithful port, including the tie order (larger remainder, then larger capital, then smaller id) and the repeated loss split with per-investor cap. If the only mismatches are remainder ties between different capitals caused by C# `decimal` rounding at the 28th digit, do not hide them: reproduce the C# order if it is simple, otherwise report them.
- [ ] **Step 5:** `npm test` passes with 3,000 of 3,000 golden cases equal. Commit `feat: port settlement rules and prove parity with the C# engine`.

### Task 3: One batch from planning to each party's money

**Files:**
- Create: `src/engine/types.ts`, `src/engine/defaults.ts`, `src/engine/validate.ts`, `src/engine/draws.ts`, `src/engine/batch.ts`
- Test: `tests/engine/batch.test.ts`, `tests/engine/draws.test.ts`, `tests/engine/validate.test.ts`

**Interfaces:**
- Consumes: Task 1 `Rng`, `makeQuantile`, `normalQuantile`; Task 2 `floorPct`, `roundHalfAway`, `settle`.
- Produces:
```ts
// types.ts
export type ProductId = 'meat' | 'roe';
export const UNCERTAIN_KEYS = ['survivalPct','buyPrice','sellPrice','days','startWeightG','gainPerDayG','feedActual','utilActual','grade2Pct','sellThroughPct','surplusDiscountPct'] as const;
export type UncertainKey = typeof UNCERTAIN_KEYS[number];
export interface Range3 { low: number; mode: number; high: number }
export interface Rules { platformFeePct: number; baseSharePct: number; survivalThresholdPct: number; lowTierPct: number; midTierFactorPct: number; grade2DiscountPct: number; depositPct: number; feedPctPerDay: number; feedPricePerKg: number; utilPerCrabDay: number; liquidateAtPct: 0 | 30 | 50 | 70 } // 0 = never
export interface Scenario { product: ProductId; inputs: Record<UncertainKey, Range3>; rules: Rules; crabs: number; preorderPct: number; massDeathPct: number; massDeathMaxSurvivalPct: number; buyerDefaultPct: number; corrBuySell: number; corrMarketDiscount: number; labourPerCrabDay: number | null; equipmentPerCrabDay: number | null; platformCostPerBatch: number | null; shape: Shape }
export interface BatchInputs extends Record<UncertainKey, number> { massDeath: boolean; massDeathAt: number; massDeathSurvival: number; buyerDefaults: boolean }
export interface BatchOutcome { capital: number; revenue: number; fee: number; deductible: number; disbursed: number; remuneration: number; topUp: number; overage: number; investor: number; farmer: number; platform: number; survivalPct: number; remunerationPct: number; alive: number; shortageCrabs: number; liquidated: boolean; depleted: boolean; daysUsed: number /* tEnd × days, not rounded */; feedCost: number; utilCost: number; extraCost: number }
// defaults.ts
export const DEFAULT_RULES: Rules;
export function defaultScenario(product: ProductId): Scenario;
export type Provenance = 'source' | 'partial' | 'assumption' | 'system';
export interface FieldMeta { key: string; label: string; unit: string; help: string; min: number; max: number; step: number; provenance: Provenance; note: string; sources: { title: string; url: string }[] }
export const INPUT_META: Record<ProductId, Record<UncertainKey, FieldMeta>>;
export const RULE_META: Record<Exclude<keyof Rules,'liquidateAtPct'>, FieldMeta>;
export const PARAM_META: Record<'crabs'|'preorderPct'|'massDeathPct'|'massDeathMaxSurvivalPct'|'buyerDefaultPct'|'corrBuySell'|'corrMarketDiscount'|'labourPerCrabDay'|'equipmentPerCrabDay'|'platformCostPerBatch', FieldMeta>;
// validate.ts
export interface Issue { path: string; message: string } // path like 'inputs.sellPrice.low', message in Vietnamese saying how to fix it
export function validateScenario(s: Scenario): Issue[];
// draws.ts
export const DRAW: { SELL:0; BUY:1; SURVIVAL:2; DAYS:3; START_WEIGHT:4; GAIN:5; FEED:6; UTIL:7; GRADE2:8; SELL_THROUGH:9; DISCOUNT:10; MASS_DEATH:11; MASS_DEATH_AT:12; MASS_DEATH_SURVIVAL:13; BUYER_DEFAULT:14; COUNT:15 };
export function drawBatch(rng: Rng, out: Float64Array): void; // slots 0–11 normals, 12–14 uniforms
export function makeSampler(s: Scenario): (draws: Float64Array, out: BatchInputs) => void;
export function modeInputs(s: Scenario): BatchInputs; // every input at its mode, no event, no default
// batch.ts
export function makeEvaluator(s: Scenario): (inputs: BatchInputs, out: BatchOutcome) => void; // no allocation per call
export function evaluate(s: Scenario, inputs: BatchInputs): BatchOutcome;
export interface TraceStep { group: 'von' | 'nuoi' | 'ban' | 'quyet-toan' | 'moi-ben'; label: string; formula: string; value: number; unit: 'đ' | 'con' | 'g' | '%' | 'ngày' }
export function trace(s: Scenario, inputs: BatchInputs): TraceStep[]; // formula shows the numbers put in, in Vietnamese format
```

- [ ] **Step 1: Write failing batch tests** with a hand-worked case. Roe defaults at the modes: N 100, survival 85, buy 300,000, sell 600,000, days 24, start 225 g, gain 0.55, feed 700, util 500, grade 2 10%, sell-through 85%, surplus discount 25%, pre-order 30%, no event. Work every number by hand in the test file as comments and assert: `seedBudget 6,750,000`, `feedKg 27.8`, `feedBudget 973,000`, `utilBudget 1,085,000`, `costPerCrab 88,080`, `capital 8,808,000`, `alive 85`, `w 238.2 g`, `g2 = 9`, delivered 30, window sold 39 good and 8 grade 2, surplus 7 good and 1 grade 2, each revenue line, fee, pool, `remunerationPct 20`, remuneration, investor, farmer, platform.
- [ ] **Step 2: More failing tests**
```ts
test('survival tiers: 84.99 → 10%, 85 → 20%, 69.99 → 0%, 70 → 10%', ...)   // through N = 10,000 crabs
test('start weight 230 g over a 225 g budget: overage hits the farmer, not the investor', ...)
test('start weight 210 g: savings lower the deductible cost', ...)
test('buyer default: deposit is revenue, crabs return to stock', ...)
test('shortage: 20 alive with 30 pre-ordered records the missing crabs', ...)
test('liquidation at 50 after an event at 0.4: day, price, second instalment withheld', ...)
test('liquidation too close to harvest is ignored', ...)
test('liquidated costs, labour and survival tier run to the sale day dL; the second instalment is decided at t_c', ...)
test('liquidation with nobody left alive counts as all dead', ...)
test('shortage is the whole pre-order in liquidation and all-dead batches, 0 when the buyer defaults', ...)
test('feed kilos round to 0.1 with halves up, checked with whole-number arithmetic, minimum 1 kg', ...) // N 100, 225 g, 4.5%, 24 days → 27.8; N 1 → 1.0
test('all dead: no crab revenue, unspent second instalment returns to the investor', ...)
test.prop: for 5,000 random valid scenarios and draws, including extremes (N=1, survival 0 and 100, event 100%, discounts 0 and 100, fee 0 and 20):
  capital + revenue === (capital + investor) + remuneration + fee + disbursed + topUp
  investor >= -capital; every field finite; 0 <= alive <= N
test('evaluate agrees with settle() on pool, remuneration and distributable for 2,000 random batches', ...)
test('trace ends with the same investor, farmer and platform values as evaluate', ...)
```
- [ ] **Step 3: Draw tests:** correlation of ln-rank buy/sell within 0.02 of the target implied by ρ = 0.6 (Spearman = 6/π·asin(ρ/2) = 0.582) over 100k; sell-through/discount for −0.5 (−0.483); event share 5% ± 0.3; `massDeathPct` 0 never and 100 always fires; days are whole numbers; changing rules never changes `BatchInputs` for the same draws.
- [ ] **Step 4: Validation tests:** NaN and Infinity, low > mode, mode > high, outside `min`/`max`, crabs not a whole number of at least 1, unknown `liquidateAtPct`; default scenarios give no issues. Bounds: percentages 0–100 (correlations −0.95 to 0.95), prices 1,000–5,000,000, days 1–120, weights 50–1,000, gain 0–10, crabs 1–10,000.
- [ ] **Step 5:** Implement. Beside each rule taken from CrabShare, a comment names the C# file and method it follows (`CostNormEvaluator.FeedKg`, `BatchService.CostPerCrab`, `SettlementService.FiguresAsync`, `CapitalDisbursementRuleBuilder.Build`, `MortalityVoteService`). Provenance, notes and source links come from `docs/so-lieu-tham-khao.md`; rule notes say "Quy tắc đang chạy trong CrabShare, đọc từ code tại commit 2a0dd2bf".
- [ ] **Step 6:** `npm test`, commit `feat: model one batch under CrabShare rules`.

### Task 4: Simulation, statistics and analyses

**Files:**
- Create: `src/engine/simulate.ts`, `src/engine/stats.ts`, `src/engine/analysis.ts`, `src/engine/platform.ts`
- Test: `tests/engine/simulate.test.ts`, `tests/engine/stats.test.ts`, `tests/engine/analysis.test.ts`, `tests/engine/platform.test.ts`

**Interfaces:**
- Consumes: Task 3.
- Produces:
```ts
// simulate.ts
export const BLOCK = 10_000;
export const PARTIES = ['investor','farmer','platform'] as const; export type Party = typeof PARTIES[number];
export interface BlockResult { block: number; n: number; investor: Float64Array; farmer: Float64Array; platform: Float64Array; capital: Float64Array; survivalPct: Float64Array; shortage: Float64Array; extra: Float64Array /* labour + equipment */; flags: Uint8Array; draws?: Float64Array[] /* slots 0–10, one array per UNCERTAIN_KEYS in DRAW order, only when asked */ }
export const FLAG = { MASS_DEATH: 1, LIQUIDATED: 2, DEPLETED: 4, SHORTAGE: 8, BUYER_DEFAULT: 16 };
export function runBlock(s: Scenario, seed: number, block: number, n: number, keepDraws: boolean): BlockResult;
// stats.ts
export interface PartySummary { loss: number; se: number; mean: number; seMean: number /* sample standard deviation / √n */; p5: number; p25: number; p50: number; p75: number; p95: number; cvar5: number }
export function summarize(sorted: Float64Array): PartySummary; // quantiles by linear interpolation (type 7); cvar5 = mean of the lowest ceil(5%) values
export function shareBelow(sorted: Float64Array, x: number): number; // strictly below
export function quantileDots(sorted: Float64Array, count: number): number[]; // quantiles at (i+0.5)/count
export function spearman(a: ArrayLike<number>, b: ArrayLike<number>): number; // average ranks for ties; 0 when either is constant
export interface ConvergencePoint { n: number; loss: number; se: number }
// analysis.ts
export const DRIVER_RUNS = 20_000;
export function driverScenario(s: Scenario): Scenario; // same scenario with both correlations 0 (spec section 4)
export interface Driver { key: UncertainKey | 'massDeath' | 'buyerDefault'; rho: number; lossLow: number; lossHigh: number; constant: boolean } // for the two events: Low = did not happen, High = happened; constant when it never or always happens
export function computeDrivers(s: Scenario, blocks: BlockResult[]): Record<Party, Driver[]>; // ranks on the normal draws, which order like the unrounded values; sorted by |rho|
export interface LotResult { runs: number; seed: number; parties: Record<Party, PartySummary>; sorted: Record<Party, Float64Array>; total: PartySummary /* investor + farmer + platform of each batch, spec 10.2 */; totalSorted: Float64Array; beforeExtra: { farmer: PartySummary; total: PartySummary } /* the same batches with labour and equipment added back, spec 10.1 and 10.2 */; medianCapital: number; per100: { massDeath: number; liquidated: number; depleted: number; shortage: number }; meanShortageWhenShort: number; tiers: { none: number; half: number; full: number }; drivers: Record<Party, Driver[]>; convergence: ConvergencePoint[]; breakEven: BreakEven }
export function assembleLot(s: Scenario, seed: number, blocks: BlockResult[], driverBlocks: BlockResult[]): LotResult; // blocks in any order; driverBlocks from driverScenario(s), same seed, blocks 0 and 1
export interface BreakEven { sellPrice: number | null; survivalPct: number | null } // null when no value inside the bounds breaks even
export function breakEven(s: Scenario): BreakEven;
export interface PairedParty { a: PartySummary; b: PartySummary; meanDiff: number; better: number; worse: number }
export interface CompareResult { runs: number; parties: Record<Party, PairedParty>; shortageA: number; shortageB: number }
export function compareBlock(a: Scenario, b: Scenario, seed: number, block: number, n: number): { a: BlockResult; b: BlockResult };
export function assembleCompare(pairs: { a: BlockResult; b: BlockResult }[]): CompareResult;
export type SweepKey = 'sellPrice'|'buyPrice'|'survivalPct'|'preorderPct'|'platformFeePct'|'baseSharePct'|'survivalThresholdPct';
export interface SweepPoint { x: number; loss: Record<Party, number>; median: Record<Party, number>; mean: Record<Party, number> }
export function sweepValues(s: Scenario, key: SweepKey): number[]; // 11 even steps; inputs from low to high; fee 0–10, pre-order 0–50, farmer share 10–30, threshold 75–95
export function sweepPoint(s: Scenario, key: SweepKey, x: number, seed: number, n: number): SweepPoint; // an input is fixed at x (low = mode = high = x)
// platform.ts
export interface PlatformPlan { batchesPerMonth: number; roeShare: number; fixedCostPerMonth: number; marketShare: number; diseaseShare: number }
export interface PlatformChunk { futures: number; feeByMonth: Float64Array /* futures × 12 opening months × 101 prefix sums of platform money for 0..100 batches */; portfolio: Record<number, Float64Array> /* return per đồng invested */ }
export function runPlatformChunk(meat: Scenario, roe: Scenario, plan: PlatformPlan, seed: number, chunk: number, futures: number): PlatformChunk;
export const PORTFOLIO_SIZES = [1,2,3,5,10,20,50] as const;
export interface PlatformResult { futures: number; neededBatches: number | null /* null = more than 100 */; fan: { month: number; p5: number; p25: number; p50: number; p75: number; p95: number }[]; endsPositive: number; portfolio: { batches: number; loss: number; p5: number; p50: number }[]; meanPerBatch: number }
export function assemblePlatform(plan: PlatformPlan, chunks: PlatformChunk[]): PlatformResult;
```

- [ ] **Step 1: Failing tests, simulation:** two calls give identical arrays; blocks 0–9 assembled in order and in reverse give identical `LotResult`; default loss shares at 100k runs, seed 1, fall in investor meat 0.52–0.58 and roe 0.14–0.18 (the independent Python model gives 0.542 and 0.157; the running costs do not touch the investor without liquidation).
- [ ] **Step 2: Failing tests, stats:** `summarize` of 1..100 gives p5 5.95, p50 50.5, p95 95.05, cvar5 3; loss counts strictly below 0; `spearman` is 1, −1 and 0 on known vectors, handles ties, returns 0 for constants; 100 quantile dots of a sorted list never decrease, and the number below 0 equals the loss share × 100 rounded.
- [ ] **Step 3: Failing tests, analyses:** with every input fixed all drivers are `constant` with `rho` 0; `sellPrice` is the strongest driver for the investor in the default roe scenario; `buyPrice` raises the investor's loss (rho < 0, `lossHigh > lossLow`) in both default scenarios even though the main run correlates it with the sale price; `massDeath` compares batches without and with the event; at `breakEven.sellPrice` the mode batch's investor result is within 1% of capital of zero, and is negative 5% below it; impossible break-even returns null; comparing a scenario with itself gives zero difference, `better` 0, `worse` 0; raising `baseSharePct` never helps the investor and never hurts the farmer in any single batch; sweep has 11 increasing x values and investor loss does not rise with sell price.
- [ ] **Step 4: Failing tests, platform:** the marginal event share stays 5% ± 0.5 with `diseaseShare` 0.3; the correlation of sell-price z between two batches of one month is 0.5 ± 0.03, between months 0 ± 0.03; needed batches rise with fixed cost; zero fixed cost needs 1 batch; a huge cost gives null; the balance after month 1 is exactly minus the fixed cost, because a batch's fee arrives the month after it opens; the loss share of a 50-batch portfolio is below that of 1 batch for roe; the same plan and seed repeat exactly for any chunk order.
- [ ] **Step 5:** Implement. Platform draws use a seed offset so they never reuse a lot stream; each month draws two shared normals (market, disease), then each batch draws its product by one uniform and its 15 slots, with `z = √share·shared + √(1−share)·own` for slots SELL and MASS_DEATH. A portfolio of k batches takes the first k batches of a month with equal money in each. A portfolio's return is the mean of `investor / capital` over its batches. The balance after month m is the fees of batches opened in months 1 to m−1 minus m fixed costs.
- [ ] **Step 5b:** `settle()` throws when revenue, cost, fee or a capital is not a safe integer (test: 10.5 and NaN), so a missed rounding cannot pass unnoticed. Test that `total` uses the three results of the same batch: with rules `platformFeePct` 5 and `baseSharePct` 30, `totalSorted` equals the one under default rules, element by element.
- [ ] **Step 6:** `npm test`; add `tests/engine/perf.test.ts` asserting 100,000 lot runs plus assembly under 1,500 ms on one thread. Commit `feat: simulate batches and analyse risk per party`.

### Task P: Independent Python model (runs beside Tasks 1–4)

**Files:**
- Create: `tools/python-check/model.py`, `tools/python-check/README.md`, `fixtures/python-check.json`

**Rules:** Write from the spec sections 3 and 4 only. Do not open anything under `src/`, `tests/` or this plan's other tasks. Python 3.12 standard library only.

- [ ] **Step 1:** Implement section 3 with `random.Random` and your own PERT sampling (`random.betavariate` gives the marginals when a variable is independent; correlated pairs need a quantile function, computed by numeric integration).
- [ ] **Step 2:** Self-checks in `python model.py --selftest`: money conservation in every batch, PERT means, correlations, survival 0 gives no crab revenue.
- [ ] **Step 3:** `python model.py --write` runs 200,000 batches (use `multiprocessing`, aim for under a minute) for each of `meat-default`, `roe-default`, `roe-liquidate50`, `meat-triangular` and writes `{ generatedAt, runs, scenarios: { [name]: { [party]: { loss, lossSe, mean, meanSe, p5, p5Se, p50, p50Se, p95, p95Se, cvar5, cvar5Se }, massDeath, massDeathSe, liquidated, liquidatedSe, shortage, shortageSe } } }`. Every standard error is the spread of the metric over 100 groups of 2,000 batches, divided by 10. JSON keys for parties: `investor`, `farmer`, `platform`.
- [ ] **Step 4:** Report every place where the spec could be read two ways, and which reading you took.

### Task 5: Worker pool and React access

**Files:**
- Create: `src/worker/protocol.ts`, `src/worker/worker.ts`, `src/worker/pool.ts`, `src/worker/client.ts`, `src/state/useSimulation.ts`, `src/engine/checks.ts`
- Test: `tests/worker/pool.test.ts`, `tests/engine/python-check.test.ts`

**Interfaces:**
- Consumes: Tasks 4 and 12, `fixtures/python-check.json`.
- Produces:
```ts
export interface Client {
  lot(s: Scenario, seed: number, runs: number, signal?: AbortSignal): Promise<LotResult>;
  compare(a: Scenario, b: Scenario, seed: number, runs: number, signal?: AbortSignal): Promise<CompareResult>;
  sweep(s: Scenario, key: SweepKey, seed: number, signal?: AbortSignal): Promise<SweepPoint[]>; // 11 points × 20,000
  platform(meat: Scenario, roe: Scenario, plan: PlatformPlan, seed: number, signal?: AbortSignal): Promise<PlatformResult>; // 2,000 futures
  grid(s: Scenario, seed: number, signal?: AbortSignal): Promise<GridCell[]>;            // every allowed cell, 10,000 batches each
  needs(s: Scenario, seed: number, signal?: AbortSignal): Promise<{ needs: Need[]; priceCushion: number | null }>; // 20,000 batches
  incentive(s: Scenario, seed: number, signal?: AbortSignal): Promise<Incentive>;       // 9 levels, 20,000 batches each
  flips(s: Scenario, seed: number, signal?: AbortSignal): Promise<FlipRow[]>;            // 13 rows, 20,000 batches per run, widest first
  stress(a: Scenario, b: Scenario, seed: number, signal?: AbortSignal): Promise<Record<StressId | 'base', { a: StressCell; b: StressCell }>>; // 20,000 batches
}
export interface StressCell { loss: Record<Party, number>; totalLoss: number }
export function getClient(): Client; // one pool per page, size = min(hardwareConcurrency − 1, 12), at least 1
export type Async<T> = { data: T | null; status: 'idle' | 'running' | 'done' | 'error'; error: string | null; retry(): void };
export function useSimulation<T>(run: ((c: Client, signal: AbortSignal) => Promise<T>) | null, deps: readonly unknown[]): Async<T>;
// null run keeps the last data; 80 ms debounce; a superseded run never sets state; old data stays while running
// checks.ts, used by the trust page
export interface StudyRow { salinity: string; survivalPct: number; costPerKg: number; reported: number; predicted: number }
export function studyCheck(pricePerKg?: number): StudyRow[]; // price defaults to 340,000
```
- Final assembly (merging and sorting) runs inside a worker, not on the main thread. Arrays move by transfer.

- [ ] **Step 1: Failing tests** with a fake in-process worker factory: results equal `assembleLot` called directly; pool sizes 1, 4 and 9 give identical results; aborting rejects with `AbortError` and later tasks still run; a worker error rejects with its message and the pool recovers; starting run B after run A never delivers A's result to the hook (test the hook's ordering logic as a plain function).
- [ ] **Step 2: Python comparison test:** for all four scenarios and three parties, TypeScript at 200,000 runs agrees with the Python values within 4 combined standard errors (√2 × the fixture's standard error, plus 1 đ for rounding) for loss, mean and cvar5, and for the mass-death, liquidation and shortage shares. For p5, p50 and p95 compare in probability, not in money: the share of TypeScript batches below the Python quantile q is within 4·√(2·p(1−p)/200,000) of p, because the 5% mass-death event puts a gap at P5 where a money error is meaningless. A farmer or platform quantile that sits on a tied value passes when the shares below and at-or-below q enclose p. When a fixture standard error is 0 the values must be equal. If one fails, do not widen the limit: report which metric and by how much.
- [ ] **Step 3: Study check test:** stocked-crab cost 200,662 / 203,129 / 206,460 / 206,526 đ/kg, survival 54.3 / 66.8 / 95.8 / 91.5%, start weight 306 / 309 / 305 / 325 g, harvest weight 306 / 305 / 319 / 337 g, reported profit −16,376 / 20,116 / 133,675 / 115,735 đ/kg; predicted = survival × harvest/start × price − cost; each is within 1,500 of the reported value.
- [ ] **Step 4:** Implement, `npm test`, `npm run build`. Commit `feat: run simulations on all CPU cores and check them against Python`.

### Task 6: App shell, shared controls and charts

**Files:**
- Create: `src/styles.css`, `src/App.tsx`, `src/state/store.ts`, `src/state/persist.ts`, `src/state/files.ts`, `src/ui/*`, `src/charts/*`, `src/pages/*/index.tsx` (one placeholder heading each)
- Modify: `src/main.tsx`
- Test: `tests/ui/format.test.ts`, `tests/ui/parse.test.ts`, `tests/state/persist.test.ts`

**Interfaces:**
- Consumes: Tasks 3–5.
- Produces:
```ts
// state/store.ts
export interface AppState { active: ProductId; scenarios: Record<ProductId, Scenario>; ruleB: { rules: Rules; preorderPct: number }; plan: PlatformPlan; seed: number; runs: 10_000 | 100_000 | 1_000_000 }
export function useApp(): { state: AppState; update(fn: (draft: AppState) => AppState): void; reset(): void; scenario: Scenario /* active */; issues: Issue[]; validScenario: Scenario /* last valid active scenario */ };
export function defaultState(): AppState;
// state/files.ts
export function exportScenario(s: AppState): string; export function importScenario(text: string): { ok: true; state: AppState } | { ok: false; message: string };
export function toCsv(rows: (string | number)[][]): string; // UTF-8 BOM, semicolon separated, so Excel in Vietnamese opens it
export function download(name: string, content: Blob | string): void;
// ui
formatMoney(v: number, opts?: { sign?: boolean }): string; formatPer100(p: number): string /* '37', and '<1' for 0 < p < 0.005 */; formatNumber(v, digits); parseNumber(text: string): number | null // accepts '350.000', '350000', '0,55', '0.55'
<PageHeader title lead actions/> <Card title? action?/> <Segmented label options value onChange/> <Range3Field meta value onChange issues/> <NumberField meta value onChange issue/> <Badge kind: Provenance | 'edited'/> <Stat label value note tone?/> <Disclosure title/> <Button kind='primary'|'plain' icon?/> <Notice kind='info'|'error'/> <Tooltip/> <Disclaimer/> <DataTable columns rows caption/>
// charts (SVG, width follows the container, hover and keyboard tooltip, aria-label with the key numbers)
<RackPlot values={number[]} unitLabel marker={number|null} onMarker(v)/>  // 100 boxes, one per batch, zero line, draggable and arrow-key marker
<DriverChart drivers labels onHover?/>  // one row per driver, two joined dots: loss in the lowest and highest tenth
<LineChart series xLabel yLabel band? reference?/>  <FanChart points/>  <ChartFrame title note fileName> // adds the "Tải hình" PNG button and a "Xem bảng số" toggle
```

- [ ] **Step 1: Failing tests:** `formatMoney` gives `1,25 triệu`, `12,3 triệu`, `−680.000 đ`, `0 đ`, and `+1,25 triệu` with `sign`; `formatPer100(0.368)` is `37`, `(0.001)` is `<1`, `(0)` is `0`, `(0.998)` is `>99`; `parseNumber` accepts `350.000`, `350000`, `0,55`, `0.55`, `1.234.567,5` and rejects ``, `-`, `abc`, `1,2,3`; export then import gives an equal state; import rejects broken JSON, a wrong version, a missing field and out-of-range numbers with a Vietnamese message; corrupted saved state falls back to defaults.
- [ ] **Step 2:** Build the shell: top bar with the name "Mô phỏng CrabShare", five tabs ("Một lô cua", "So sánh quy tắc", "Cả nền tảng", "Giả định và nguồn", "Độ tin cậy") at `#/lo`, `#/quy-tac`, `#/nen-tang`, `#/gia-dinh`, `#/tin-cay`; unknown hashes go to `#/lo`. A menu holds number of runs, seed, "Tải kịch bản", "Mở kịch bản", "Đặt lại mặc định".
- [ ] **Step 3:** Build the shared controls and charts. A number field keeps what was typed while it is invalid, shows the message under the field and does not touch the last valid scenario. Fields have labels, visible focus and `aria-invalid`.
- [ ] **Step 4:** Add `src/dev/Gallery.tsx` at `#/mau` (development only) showing every control and chart with fixed data, open it in a browser at 1366 and 390 px and fix what looks wrong.
- [ ] **Step 5:** Add `@playwright/test` 1.66.1, `playwright.config.ts` (`channel: 'msedge'`, no browser download, port from `PORT` with default 5180, `npm run preview` after a build as the web server, screenshots only on failure) and `e2e/shell.spec.ts`: the five tabs switch, an unknown hash opens the first tab, no console errors, no horizontal scroll at 390 px. Script `e2e` runs `playwright test`.
- [ ] **Step 6:** `npm test`, `npm run build`, `npm run e2e`. Commit `feat: add app shell, controls and charts`.

### Task 7: Page "Một lô cua" (spec 5.1)

> **For every page task (7, 8, 9, 10, 13):** work in your own worktree and only in your own page folder and e2e file; report a fault in shared code instead of editing it. Read `task-6a-report.md`, `task-6b-report.md` and `task-5-report.md` first: they say how to use the controls, the state and the worker client. All shares from the engine run from 0 to 1. The bad case is "5 lô xấu nhất trong 100: trung bình lỗ …" (CVaR 5%); P5 and P95 appear only in tables. Results are shown as they come out, good or bad, without words that sell or excuse. Use the names and sentences of `src/pages/shared/words.ts`. The app opens on meat crab. This machine has 8 GB of memory: at most one preview server and one test run at a time per task.

**Files:** Create `src/pages/lot/*`. Test: `e2e/lot.spec.ts`.

- [ ] **Step 1:** Left panel: product switch, then groups "Nuôi" (survival, days, start weight, gain), "Giá" (buy, sell), "Bán hàng" (pre-order share, grade 2, sell-through, surplus discount, buyer default), "Sự cố" (mass death chance, share left after it), "Chi phí người nuôi" (feed, utilities, labour, equipment), "Nâng cao" (crabs, two correlations, platform cost). First three open, the rest collapsed.
- [ ] **Step 2:** Results: headline "X trên 100 lô bị lỗ" for the chosen party; the rack with "Mỗi hộp là 1 lô"; marker sentence "Khả năng mất hơn 2 triệu: 14 trên 100 lô"; three party cards that act as the switch for headline, rack and drivers, each with median, 5% worst and loss count; a fourth line for pre-order buyers (batches short of crabs per 100, mean crabs missing). The farmer card adds "Hệ thống trả … đ/con/ngày, thực tế khoảng … đ" comparing the locked feed and utility allowance with the typical actual cost, because this gap decides the farmer's result.
- [ ] **Step 3:** "Yếu tố nào quyết định lời lỗ?" with `DriverChart`; break-even sentence; events per 100; "Tải số liệu" exports summary, drivers and assumptions as CSV. Take the headline from `lossSentence(loss)` in `src/pages/shared`; its rounding matches the number of boxes below zero, which `Math.round(100 * loss)` does not always do. Under the driver chart say: "Xếp theo mức ảnh hưởng tính trên mọi lô. Chết hàng loạt hiếm khi xảy ra nên có thể đứng thấp, nhưng đã xảy ra thì gần như chắc chắn lỗ." Write that last part only when the numbers of the current run support it.
- [ ] **Step 4:** Tests: the headline appears and matches the investor card; choosing "Người nuôi" changes the headline; typing `abc` in a price shows a message and keeps the old headline; fixing all three sell prices to 900.000 lowers the loss count; arrow keys move the marker; CSV downloads; reload keeps an edited value; no horizontal scroll at 390 px; no console errors.
- [ ] **Step 5:** Look at the page at 1366×768, 1920×1080 and 390×844, compare with spec 5.1 and section 6, fix, commit `feat: add single batch page`.

### Task 8: Page "So sánh quy tắc" (spec 5.2)

**Files:** Create `src/pages/rules/*`. Test: `e2e/rules.spec.ts`.

- [ ] **Step 1:** Left panel edits set B, each rule showing the value in force beside it and "Đang dùng" or "Đã đổi". Quick sets: "Định mức sát thực tế" (feed price and utilities raised so the allowance equals the typical actual cost), "Người nuôi 30%", "Phí nền tảng 5%", "Dừng nuôi khi còn 50%", "Không nhận đặt trước". A button returns B to A.
- [ ] **Step 2:** One summary sentence, e.g. "Đổi sang B: người nuôi được thêm trung bình 1,2 triệu mỗi lô, nhà đầu tư mất trung bình 1,1 triệu." When A equals B: "Hai bộ quy tắc đang giống nhau." Then a table per party: median, 5% worst and loss per 100 for A and B, mean difference, better and worse per 100. For the farmer lead with median and mean difference, because the loss share is close to its ceiling. State that both sets run on the same random batches.
- [ ] **Step 3:** "Thử từng mức": choose a key; two charts over the 11 steps: the investor's loss per 100, and the median result of investor and farmer; a line at the value in force (for an input, its typical value); value table.
- [ ] **Step 4:** Tests: identical sets say so; "Người nuôi 30%" helps the farmer and costs the investor; an invalid rule value shows a message and keeps the old table; the sweep redraws when the key changes; 390 px has no horizontal page scroll. Look at the three sizes, fix, commit `feat: add rule comparison page`.

### Task 9: Page "Cả nền tảng" (spec 5.3)

**Files:** Create `src/pages/platform/*`. Test: `e2e/platform.spec.ts`.

- [ ] **Step 1:** Inputs: batches per month, share of roe batches, fixed cost per month (10,000,000 with the note "Số ví dụ, hãy thay bằng chi phí thật"), cost per batch, and under "Nâng cao" the two shared-shock percentages.
- [ ] **Step 2:** Results: "Cần ít nhất X lô mỗi tháng" (or "Cần hơn 100 lô mỗi tháng") with the rule "đủ bù chi phí sau 12 tháng trong 90 trên 100 kịch bản"; the fee CrabShare keeps per batch; the fan chart for the chosen count with a zero line; "Chia vốn ra nhiều lô" as loss per 100 against 1, 2, 3, 5, 10, 20, 50 batches, with the limit that a shared price drop still hits every batch. `neededBatches` is null in two cases: when `meanPerBatch` is 0 or less, say "Tính trung bình, mỗi lô thu không đủ bù chi phí, nên mở thêm lô cũng không giúp được"; otherwise "Cần hơn 100 lô mỗi tháng". State under the chart that each batch's fee and running cost are counted in the month after it opens, so the batches of month 12 are not in yet. Check the plan with `validatePlan`.
- [ ] **Step 3:** Tests: raising the fixed cost raises the needed count; a huge cost shows "hơn 100 lô"; an invalid value keeps the old result; 390 px. Look at the three sizes, fix, commit `feat: add platform page`.

### Task 10: Pages "Giả định và nguồn" and "Độ tin cậy" (spec 5.4, 5.5)

**Files:** Create `src/pages/assumptions/*`, `src/pages/trust/*`. Test: `e2e/assumptions.spec.ts`, `e2e/trust.spec.ts`.

- [ ] **Step 1:** Assumptions: one table per group (inputs of the active product, events, rules, platform), columns name, values, kind of source, note, links; "Đã sửa" on anything changed from default; filter by kind of source; counts per kind at the top; CSV export.
- [ ] **Step 2:** Trust, in this order: convergence chart with its band; "Kết luận có đổi không?" table for 5 other seeds, triangular shape and zero correlations; C# parity (cases, mismatches, commit, computed live from the fixture in the browser) with its scope stated: fee, farmer share, loss cap and investor split, the other rules being covered by hand-worked cases; Python comparison table read from the fixture and compared with a live 200,000-run result; the Cà Mau study check with the sentence "Giá 340.000 đ/kg do nhóm suy ra từ bảng, bài không nêu"; "Giải một lô từng bước" with a choice between the typical batch and random batch number k, grouped trace steps, and the split between three sample investors at 50, 30 and 20%; the simplifications of spec 3.8.
- [ ] **Step 3:** Tests: an edited input shows "Đã sửa"; the parity line shows 0 mismatches; the worked batch's investor value equals the engine's; choosing batch 7 twice gives the same numbers; 390 px. Look at the three sizes, fix, commit `feat: add assumptions and trust pages`.

### Task 11: Whole-app check and README

**Files:** Create `README.md`, `e2e/app.spec.ts`. Modify whatever the checks show.

- [ ] **Step 1:** `e2e/app.spec.ts`: all five tabs load without console errors; a scenario exported and opened again restores an edit; a broken file shows a message and keeps the scenario; editing survival quickly five times ends on the result of the last value.
- [ ] **Step 2:** Measure in the browser: changing one input at 100,000 runs shows the new result within 500 ms on this machine; 1,000,000 runs keep the page responsive.
- [ ] **Step 3:** README in Vietnamese, short: what it answers, one screenshot, how to run (`npm install`, `npm run dev`), how it was checked, limits. Regenerating fixtures goes in `tools/*/README.md`.
- [ ] **Step 4:** `npm test`, `npm run build`, `npm run e2e` all pass. Commit `docs: add README and whole-app checks`.

---

### Task 12: Viability analysis (spec 10; runs after Task 4 and before Task 5)

**Files:**
- Create: `src/engine/viability.ts`
- Test: `tests/engine/viability.test.ts`

**Interfaces:**
- Consumes: `runBlock`, `summarize`, `PartySummary`, `Party`, `Scenario`, `makeEvaluator`, `INPUT_META`.
- Produces:

```ts
export type Verdict = 'ok' | 'shaky' | 'bad' | 'unclear' | 'missing';
export function verdictOf(p: PartySummary): Verdict;                       // spec 10.1; 'unclear' first: |mean| ≤ 2·seMean
export function verdicts(s: Scenario, r: { parties: Record<Party, PartySummary> }): Record<Party, Verdict>; // platform is 'missing' while platformCostPerBatch is null
export function allowancePerCrabDay(s: Scenario): number;                  // budgetG/1000 × feedPctPerDay% × feedPricePerKg + utilPerCrabDay
export function withRules(s: Scenario, allowance: number, sharePct: number): Scenario | null; // changes utilPerCrabDay and baseSharePct only; null when utilPerCrabDay would be negative
export const GRID_ALLOWANCES: number[]; // 500..1700 step 100
export const GRID_SHARES: number[];     // 10,15,20,25,30
export interface GridCell { allowance: number; sharePct: number; loss: Record<Party, number>; median: Record<Party, number>; mean: Record<Party, number>; worst: number /* max of investor and farmer loss */ }
export function gridCell(s: Scenario, allowance: number, sharePct: number, seed: number, n: number): GridCell | null;
export function fairestCell(s: Scenario, cells: GridCell[]): GridCell;     // lowest worst; ties: smallest |allowance − current|, then smallest |share − current|
export const INCENTIVE_LEVELS: number[]; // 55, 60, … 95
export interface Incentive { points: { survivalPct: number; farmer: number; investor: number }[] /* means */; gap: number /* farmer mean at 95 minus at 55 */ }
export function incentivePoint(s: Scenario, survivalPct: number, seed: number, n: number): Incentive['points'][number];
export function assembleIncentive(points: Incentive['points']): Incentive;
export type NeedKey = 'sellPrice' | 'buyPrice' | 'survivalPct' | 'runningCost';
export interface Need { key: NeedKey; current: number /* typical value */; needed: number | null; }
export function neededLevel(s: Scenario, key: NeedKey, seed: number, n: number): Need; // mean total = 0, bisection on common random numbers
export function investorPriceCushion(s: Scenario, seed: number, n: number): number | null; // % fall of all three sale prices that brings the investor's mean to 0; null when it is not positive now
export interface FlipRow { key: UncertainKey | 'labourPerCrabDay' | 'equipmentPerCrabDay'; meanLow: number; meanBase: number; meanHigh: number /* mean of investor + farmer */; flips: Party[] /* parties whose verdict changes in either direction */; provenance: Provenance }
export function flipRow(s: Scenario, key: FlipRow['key'], seed: number, n: number): FlipRow; // spec 10.5: typical value halfway to low, then halfway to high; labour and equipment × 0.5 and × 1.5
export function measureFirst(rows: FlipRow[]): FlipRow | null; // widest |meanHigh − meanLow| among provenance 'assumption' or 'partial'
export type StressId = 'price' | 'disease' | 'cost' | 'all';
export function stressScenario(s: Scenario, id: StressId): Scenario;
```

- [ ] **Step 1: Failing tests, verdict:** table of hand-made summaries for each row of spec 10.1, including exactly 0.5 loss, and mean 1,000 with seMean 600 → 'unclear'. Default scenarios with 100k runs: roe investor 'ok' and meat investor 'bad' (the independent Python model gives means of +1.5 and −0.29 million and losses of 16% and 54%); the farmer's verdict must agree with the rule of spec 10.1 applied to `fixtures/python-check.json`.
- [ ] **Step 2: Failing tests, conservation:** for fee, share, threshold, low tier, middle factor, feed percent, feed price and utility norm, each changed alone with no liquidation, `investor + farmer + platform` of every harvested batch among 5,000 common draws is unchanged to the đồng. Include batches whose loss passes the capital (sell price 1,000 đ/kg).
- [ ] **Step 3: Failing tests, grid:** `allowancePerCrabDay` of both default scenarios is 704.375; `withRules(s, 300, 20)` is null; the investor's loss never falls and the farmer's never rises as the allowance goes up; `fairestCell` picks by the stated ties; the cell for the current rules equals a plain run of the same batches.
- [ ] **Step 4: Failing tests, needs and stress:** at the needed sell price the mean total is within 1,000 đ of 0, and 5% below it is negative; an unreachable need is null; `runningCost` splits the level over feed and utilities in the ratio of their typical values; stress scales all three price values by 0.8, sets mass death to 20, scales both running costs by 1.3, and 'all' does all three; results stay inside `validateScenario`. The incentive gap of the default meat scenario is negative (a sketch gave −0.33 million at 95% against 55%), the investor's points rise with survival. `flipRow` for `sellPrice` has meanLow < meanBase < meanHigh; for `feedActual` the reverse; an input with low = mode = high has equal means and no flips; `investorPriceCushion` applied to the prices gives an investor mean within 1,000 đ of 0.
- [ ] **Step 5:** Implement. A level fixes low = mode = high. `npm test`, `npm run build`. Commit `feat: judge viability and search for fairer rules`.

### Task 13: Page "Có ổn không" (spec 10)

**Files:** Create `src/pages/viability/*`. Modify: tab list in the shell (one line). Test: `e2e/viability.spec.ts`.

**Interfaces:** Consumes the client calls of Task 5 for viability, `ChartFrame`, `DataTable`, controls of Task 6.

- [ ] **Step 1: Failing browser tests:** the page shows the verdict for the rules in force before any suggestion; the farmer's verdict equals the one the engine gives for the default roe scenario; CrabShare shows "Chưa đủ số để kết luận"; changing the farmer share leaves the total-money figure unchanged; the grid marks the rules in force; the recheck with another seed is shown beside the first figure; "So sánh với quy tắc đang dùng" opens the comparison page with that rule set as B.
- [ ] **Step 2:** Build the three parts in order: "Hiện tại có ổn không", "Vì sao", "Cải thiện được gì", then "Thử tình huống xấu", then "Nên đi hỏi con số nào trước". The grid is a heat map with one hue, both loss numbers in each cell, keyboard focus per cell and a table view. The current numbers stay in view while a suggestion is open.
- [ ] **Step 3:** Screenshots at 1366, 1920 and 390 wide, look, fix. `npm test`, `npm run build`, `npm run e2e`. Commit `feat: add viability page`.

### Task 14: Presenter mode (spec 11) and defence guide

**Files:** Create `src/pages/present/*`, `fixtures/demo-results.json`, `tools/demo-fixture` script. Check and adapt `docs/bao-ve.md` (written). Test: `e2e/present.spec.ts`.

- [ ] **Step 1: Failing browser tests:** ArrowRight, Space and PageDown go forward, ArrowLeft and PageUp back, digits jump, Esc leaves to the last page; edits in the saved scenario do not change any figure here; the figures equal those of a default run on the page "Một lô cua"; with the worker blocked the page shows the saved results and says "Kết quả đã lưu"; text is at least 24 px at 1366 × 768 and nothing scrolls at 1366 × 768 or 1920 × 1080.
- [ ] **Step 2:** The nine screens of spec 11 in order, one idea each, every figure from the engine. Conclusions in words are pure functions with tests, so a change of the defaults cannot leave a false sentence behind. The only animation is boxes filling the rack on the results screen, off with reduced motion.
- [ ] **Step 3:** Screenshots of every screen at 1366 × 768 and 1920 × 1080, look, fix. Commit `feat: add presenter mode`.
