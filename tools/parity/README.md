# Parity tool

Generates `fixtures/settlement-golden.json`: 3,000 random settlements with the answers of CrabShare's own C# engine. `tests/engine/settlement.test.ts` checks that `src/engine/settlement.ts` gives the same answer to the đồng.

Tests only read the JSON file, so they need neither .NET nor CrabShare. Run the tool again when the settlement rules in CrabShare change:

```
dotnet run --project tools/parity
npm test
```

It needs the .NET 10 SDK and the CrabShare repository at `C:\CODE\crabshare`. The project compiles CrabShare's source files from there and builds here, so nothing in that folder is written.

The random seed is fixed: running the tool again on unchanged rules changes only `generatedAt` and `crabshareCommit`. The cases, in order:

| Count | Kind |
|---|---|
| 1,500 | Ordinary batches: capital is a number of crabs times one cost per crab |
| 500 | Losses around and past total capital, half of them with up to 500 million đ per investor |
| 500 | Amounts of 1 to 999 đ, which leave đồng over to hand out |
| 500 | Rates with two or four decimals, with tax |

One rule is easy to miss: C# compares remainders as `decimal`, rounded at the 28th digit. Two investors whose remainders are equal in exact arithmetic can therefore be ordered by that rounding instead of by capital. The port reproduces this (`decimalRemainder`). Without it, 8 of the 3,000 cases give 1 đ to the wrong investor.
