<div align="center">

<img src="docs/images/banner-en.png" alt="CrabShare simulator: try 100,000 crab batches before spending real money" width="100%">

[Tiếng Việt](README.md) · **English**

<h3>Does a batch of box-farmed crabs make money, and who pays when it doesn't?</h3>

[**Open it on the web: zienk.github.io/crabshare-monte-carlo**](https://zienk.github.io/crabshare-monte-carlo/)

<p>
  <img src="https://img.shields.io/badge/TypeScript-7-092924?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript 7">
  <img src="https://img.shields.io/badge/React-19-092924?style=flat-square&logo=react&logoColor=white" alt="React 19">
  <img src="https://img.shields.io/badge/Vite-8-092924?style=flat-square&logo=vite&logoColor=white" alt="Vite 8">
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-MIT-092924?style=flat-square" alt="MIT licence"></a>
  <img src="https://img.shields.io/badge/server-not%20needed-dc4a1c?style=flat-square" alt="No server needed">
</p>

[**Results**](#results) · [**Pages**](#pages) · [**How it works**](#how-it-works) · [**Quick start**](#quick-start) · [**Docs**](#docs)

</div>

<img src="docs/images/tung-ngay.gif" alt="The day-by-day page playing: the money of one roe crab batch goes from negative to positive over 49 days while 100 boxes of crabs turn from growing to sold or dead" width="100%">

<p align="center"><sub>The day-by-day page: one batch of roe crab from stocking to settlement. The bold line is the batch on view, the 100 boxes are its 100 crabs. The app itself is in Vietnamese.</sub></p>

[CrabShare](https://github.com/thienhoibai/crabshare) lets investors fund a batch of box-farmed crabs. A farmer raises them, buyers pay, and the money is shared. No real batch has run yet, so nobody knows whether that split works.

This tool draws random prices, survival rates and costs for **100,000 batches** (the Monte Carlo method), shares the money by CrabShare's own rules, and counts how many batches each party loses on.

> [!IMPORTANT]
> The tool **tests the model**. It is not there to prove that the project makes money. The arithmetic has been checked. The forecast has not, because there is no real batch to compare it with.

## Results

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/results-dark-en.png">
  <img src="docs/images/results-light-en.png" alt="Batches that lose money, out of 100. Meat crab: investor 68, farmer more than 99, all three parties together 95. Roe crab: investor 10, farmer 98, all three parties together 32." width="100%">
</picture>

<p align="center"><sub>Each box is 1 of 100 batches, orange for a loss and green for a gain. The farmer's figures include their labour and equipment.</sub></p>

- **Meat crab does not work yet.** A batch loses money before anything is shared, so no split can save it. No quarter of the past two years had a high enough selling price.
- **Roe crab could work, on conditions.** The batch as a whole gains, but the farmer carries a loss. Paying them about 1,400 đ per crab per day instead of 704 đ gives both sides an average gain in the simulation.
- **The buying price of roe crab is the weakest number.** Only two observations were found. At an average of about 265,000 đ/kg or more, the gain is gone.
- **When you sell matters.** At the prices of the cheapest quarter, Q4 2025, 72 in 100 roe crab batches lose, all parties combined.

<details>
<summary>Show the numbers</summary>

| Average per batch of 100 crabs | Meat crab | Roe crab |
|---|---|---|
| Investor | loses 0.76 million đ, 68 in 100 batches lose | gains 2.27 million đ, 10 in 100 lose |
| Farmer, labour and equipment included | loses 2.66 million đ, more than 99 in 100 lose | loses 1.39 million đ, 98 in 100 lose |
| CrabShare, before its running costs | takes 0.10 million đ | takes 0.18 million đ |
| All three together | loses 3.32 million đ, 95 in 100 lose | gains 1.06 million đ, 32 in 100 lose |

</details>

## Pages

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/images/mot-lo-cua.png" alt="One batch page">
      <p><b>One batch</b><br>Change a number, see what each party gains or loses and which number matters most.</p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/images/co-on-khong.png" alt="Is it viable page">
      <p><b>Is it viable?</b><br>A verdict for each party, the reasons, what could improve it, and which quarter to sell in.</p>
    </td>
  </tr>
  <tr>
    <td valign="top">
      <img src="docs/images/so-sanh-quy-tac.png" alt="Compare rules page">
      <p><b>Compare rules</b><br>Change one rule for sharing money and see who wins and who pays, on the same batches.</p>
    </td>
    <td valign="top">
      <img src="docs/images/ca-nen-tang.png" alt="Whole platform page">
      <p><b>Whole platform</b><br>How many batches CrabShare has to open each month to cover its costs.</p>
    </td>
  </tr>
  <tr>
    <td valign="top">
      <img src="docs/images/gia-dinh-va-nguon.png" alt="Assumptions and sources page">
      <p><b>Assumptions and sources</b><br>Where every number comes from, real prices by month, each study, and the weak spots.</p>
    </td>
    <td valign="top">
      <img src="docs/images/trinh-bay.png" alt="Presenter screen">
      <p><b>Presenter</b><br>Nine large-type screens, one idea each, for showing the work to an audience.</p>
    </td>
  </tr>
</table>

Two more: **Day by day**, at the top of this README, and **How far to trust it**, which works through one batch step by step so that anyone can check it.

## How it works

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/steps-dark-en.png">
  <img src="docs/images/steps-light-en.png" alt="Five steps: take the inputs from news, studies and assumptions; then, 100,000 times, draw prices, survival and costs at random, raise and sell one batch, and share the money by CrabShare's rules; last, count each party's losing batches" width="100%">
</picture>

- **Draws stay realistic.** Every number has a low, a usual and a high level. Draws land near the usual level most of the time, and at a bad one now and then.
- **Things go wrong.** Mass deaths, buyers who walk away from a deposit, crabs that have to be cleared at a discount.
- **Fair comparisons.** Two sets of rules run on the same batches, so a difference comes from the rules and not from luck.
- **All in the browser.** 100,000 batches take about half a second on the team's machine, and no data leaves it.

## Where the numbers come from

- **Crab prices:** 53 pages from 16 publishers, January 2025 to December 2026.
- **Survival:** six studies and projects in Cà Mau, Kiên Giang, Nghệ An, Cần Thơ, Hà Tĩnh and Phú Yên.
- **The rules for choosing numbers** were written before the run, so that nobody could tune them for a nicer result.

Of the 18 inputs, 4 are well sourced, 5 partly sourced and 9 are still assumptions. Every source is listed in [the reference numbers](docs/so-lieu-tham-khao.md) (Vietnamese).

## How it was checked

| Check | Result |
|---|---|
| Sharing the money, against CrabShare's own C# code | 3,000 cases, not one đồng apart. The steps before it are checked by hand-worked cases |
| The whole model, against a separate Python version written from the same design | 84 figures, all within the allowed random error |
| The sales formula, against [a crab study in Cà Mau](docs/so-lieu-tham-khao.md) | at most 935 đ/kg apart, with selling prices inferred from the study's own table |
| Automated tests | `npm test`, and `npm run e2e` in the Edge browser |

## Quick start

Use it on the web, with nothing to install: <https://zienk.github.io/crabshare-monte-carlo/>

To run it on your own machine you need [Node.js](https://nodejs.org) 22.12 or later.

```sh
git clone https://github.com/zienk/crabshare-monte-carlo.git
cd crabshare-monte-carlo
npm install
npm run dev
```

Then open <http://localhost:5173>. For a presentation, run the faster packaged version at <http://localhost:4173>:

```sh
npm run build
npm run preview
```

<details>
<summary>What is in the source</summary>

| Folder | Holds |
|---|---|
| `src/engine` | The model and its arithmetic, free of any interface code |
| `src/worker` | Spreads the work over several threads |
| `src/data` | The crab prices and studies collected, with sources |
| `src/charts`, `src/pages` | Charts and pages |
| `tools` | Checks against C# and Python, and the pictures of this README |

</details>

## Limits

- The results are only as good as the assumptions.
- The inputs changed twice after results had been seen. The second time, on 28 December 2026, the rules for choosing numbers were written first, the numbers entered once and only then run: meat crab got worse, roe crab got better. Before and after are in [how the numbers were chosen](docs/cach-chon-so.md) (Vietnamese).
- Nobody has published daily crab deaths in Vietnam. The simulation puts most deaths early, following four studies from other countries.
- Two pairs of inputs move together. The others are treated as independent.
- A whole batch shares one price and one average weight.
- Edited numbers are kept in the browser. With two tabs open, the later edit overwrites the earlier one.

## Docs

The documents are in Vietnamese.

| Read | For |
|---|---|
| [Reference numbers](docs/so-lieu-tham-khao.md) | The source of every number |
| [How the numbers were chosen](docs/cach-chon-so.md) | Rules written before the run, results before and after |
| [Design](docs/superpowers/specs/2026-12-27-crabshare-monte-carlo-design.md) | Formulas and rules |
| [Defence guide](docs/bao-ve.md) | A five-minute script and likely questions |
| [C# check](tools/parity/README.md), [Python check](tools/python-check/README.md) | How to rebuild the test data (English) |

## Licence

The code is under the [MIT licence](LICENSE): use it, change it and share it, as long as the copyright notice stays. The articles and studies cited belong to their publishers. The Be Vietnam Pro font is under the OFL.
