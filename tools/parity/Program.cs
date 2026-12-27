// Writes fixtures/settlement-golden.json: random settlements with the answers of CrabShare's own engine.
using System.Diagnostics;
using System.Runtime.CompilerServices;
using System.Text.Json;
using CrabShare.SettlementEngine;

const string CrabShareRepo = @"C:\CODE\crabshare";
var random = new Random(20261227);
var json = new JsonSerializerOptions(JsonSerializerDefaults.Web);

var cases = new List<SettlementInput>();
for (var i = 0; i < 1500; i++) cases.Add(Ordinary());
for (var i = 0; i < 500; i++) cases.Add(LossAroundCapital());
for (var i = 0; i < 500; i++) cases.Add(Tiny());
for (var i = 0; i < 500; i++) cases.Add(FractionalRates());

var target = Path.GetFullPath(Path.Combine(SourceFolder(), "..", "..", "fixtures", "settlement-golden.json"));
using (var file = new StreamWriter(target) { NewLine = "\n" })
{
    file.WriteLine("{");
    file.WriteLine($"\"crabshareCommit\": {JsonSerializer.Serialize(CrabShareCommit())},");
    file.WriteLine($"\"generatedAt\": {JsonSerializer.Serialize(DateTime.UtcNow.ToString("yyyy-MM-ddTHH:mm:ssZ"))},");
    file.WriteLine("\"cases\": [");
    for (var i = 0; i < cases.Count; i++) file.WriteLine(Line(cases[i]) + (i < cases.Count - 1 ? "," : ""));
    file.WriteLine("]");
    file.WriteLine("}");
}
Console.WriteLine($"{cases.Count} cases written to {target}");

// A batch as CrabShare sells it: capital is a number of crabs times one cost per crab.
SettlementInput Ordinary()
{
    var costPerCrab = random.Next(50_000, 400_001);
    var revenue = random.NextInt64(0, 60_000_001);
    return new(
        revenue,
        random.NextInt64(1_000_000, 40_000_001),
        random.Next(5, 11),
        random.Next(2) * 5,
        Shares(random.Next(1, 41), () => (long)random.Next(1, 21) * costPerCrab),
        revenue * random.Next(0, 11) / 100);
}

// Losses from half of the capital to twice the capital, a third of them within 50 đ of it.
// Half of the cases use capital up to 500 million each, where amount × capital can pass 2^53.
SettlementInput LossAroundCapital()
{
    var unit = random.Next(2) == 0 ? 1_000 : 100_000;
    var shares = Shares(random.Next(1, 13), () => random.NextInt64(1, 5_001) * unit + random.Next(2) * random.Next(unit));
    var capital = shares.Sum(s => s.Capital);
    var loss = random.Next(3) == 0
        ? Math.Max(1, capital + random.Next(-50, 51))
        : random.NextInt64(capital / 2, capital * 2 + 1);
    var revenue = random.NextInt64(0, capital + 1);
    var fee = random.NextInt64(0, Math.Min(loss, revenue / 10) + 1);
    return new(revenue, revenue - fee + loss, random.Next(5, 11), 5, shares, fee);
}

SettlementInput Tiny() => new(
    random.Next(1, 1_000),
    random.Next(1, 1_000),
    random.Next(5, 11),
    random.Next(2) * 5,
    Shares(random.Next(2, 13), () => random.Next(1, 1_000)));

// Rates with two or four decimals. One case in four is 5,000 times larger, where amount × rate can pass 2^53.
SettlementInput FractionalRates()
{
    var scale = random.Next(4) == 0 ? 5_000 : 1;
    var cost = random.NextInt64(1_000_000, 40_000_001);
    return new(
        (cost + random.NextInt64(1, 60_000_001)) * scale + random.Next(scale),
        cost * scale,
        Rate(),
        Rate(),
        Shares(random.Next(1, 13), () => random.NextInt64(1, 5_000_001)),
        random.Next(0, 2_000_001));
}

decimal Rate() => random.Next(2) == 0 ? random.Next(1, 2_001) / 100m : random.Next(1, 200_001) / 10_000m;

// Ids are shuffled so that input order and id order differ.
(long InvestorId, long Capital)[] Shares(int count, Func<long> capital)
{
    var ids = Enumerable.Range(1, count).Select(i => (long)i).ToArray();
    random.Shuffle(ids);
    return ids.Select(id => (id, capital())).ToArray();
}

string Line(SettlementInput input) => JsonSerializer.Serialize(new
{
    input = new
    {
        input.ActualRevenue,
        input.LockedStandardCost,
        input.OperatorSharePct,
        input.TaxWithholdingPct,
        input.PlatformFee,
        shares = input.Shares.Select(s => new { s.InvestorId, s.Capital }),
    },
    result = SettlementCalculator.Calculate(input),
}, json);

static string CrabShareCommit()
{
    using var git = Process.Start(new ProcessStartInfo("git", ["-C", CrabShareRepo, "rev-parse", "--short", "HEAD"])
    {
        RedirectStandardOutput = true,
    })!;
    var commit = git.StandardOutput.ReadToEnd().Trim();
    git.WaitForExit();
    return git.ExitCode == 0 ? commit : throw new InvalidOperationException($"No commit found in {CrabShareRepo}.");
}

static string SourceFolder([CallerFilePath] string path = "") => Path.GetDirectoryName(path)!;
