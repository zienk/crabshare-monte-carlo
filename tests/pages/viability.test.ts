// The sentences that conclude something on the page "Có ổn không", for every outcome, also those the
// default numbers never reach.
import { describe, expect, test } from 'vitest';
import { perParty, runParties } from '../../src/engine/analysis';
import type { Party } from '../../src/engine/simulate';
import { summarize, type PartySummary } from '../../src/engine/stats';
import type { Scenario } from '../../src/engine/types';
import { gridCell, gridRules, stressCell, withRules } from '../../src/engine/viability';
import type { FlipRow, GridCell, Need, StressCell, Verdict } from '../../src/engine/viability';
import {
  askFirstSentence,
  averageSentence,
  asJudged,
  bothSidesSentences,
  costsNote,
  cushionSentence,
  deathSentence,
  fairestSentences,
  flipsSentences,
  incentiveReasons,
  incentiveSentence,
  movedMoneySentences,
  neededText,
  quarterSentences,
  needsSentence,
  rowFlips,
  rulesText,
  sourcedSentence,
  stillSentences,
  stillWord,
  stressSentences,
  totalSentence,
  verdictLine,
} from '../../src/pages/viability/conclusions';
import { sampleScenario } from '../engine/sample';

const all = (investor: Verdict, farmer: Verdict, platform: Verdict = 'missing') => ({ investor, farmer, platform });
const means = (investor: number, farmer: number, platform = 124_000) => ({ investor, farmer, platform });

const summary = (mean: number, loss: number, seMean = 5_000): PartySummary => ({
  mean, loss, seMean, se: 0, p5: 0, p25: 0, p50: 0, p75: 0, p95: 0, cvar5: 0,
});

function cell(allowance: number, sharePct: number, mean: GridCell['mean'], verdict: GridCell['verdict'] = all('bad', 'bad')): GridCell {
  return { allowance, sharePct, mean, verdict, median: mean, loss: { investor: 0.5, farmer: 0.5, platform: 0 }, worst: 0.5 };
}

test('the rules in force carry the verdict of the larger run, not that of their cell in the grid', () => {
  const lot = { parties: { investor: summary(-16_500, 0.48), farmer: summary(-800_000, 0.9), platform: summary(124_000, 0) } };
  const small = cell(704, 20, means(-250, -790_000), all('unclear', 'bad'));
  expect(asJudged(small, sampleScenario('meat'), lot)).toEqual({ ...small, verdict: all('shaky', 'bad') });
});

describe('the verdict in one line', () => {
  test.each([
    [all('bad', 'bad'), 'Không ổn cho cả nhà đầu tư và người nuôi'],
    [all('ok', 'ok'), 'Ổn cho cả nhà đầu tư và người nuôi'],
    [all('ok', 'bad'), 'Không ổn cho người nuôi, ổn cho nhà đầu tư'],
    [all('shaky', 'ok'), 'Bấp bênh cho nhà đầu tư, ổn cho người nuôi'],
    [all('unclear', 'shaky'), 'Bấp bênh cho người nuôi, chưa đủ rõ cho nhà đầu tư'],
    [all('ok', 'ok', 'bad'), 'Không ổn cho CrabShare, ổn cho nhà đầu tư và người nuôi'],
    [all('bad', 'bad', 'bad'), 'Không ổn cho cả ba bên'],
    [all('ok', 'shaky', 'bad'), 'Không ổn cho CrabShare, bấp bênh cho người nuôi, ổn cho nhà đầu tư'],
  ])('the worst comes first, and a party that cannot be judged is left out: %o', (verdicts, line) => {
    expect(verdictLine(verdicts)).toBe(line);
  });
});

test.each([
  [summary(-288_000, 0.54), 'Trung bình lỗ 288.000 đ mỗi lô'],
  [summary(1_528_000, 0.15), 'Trung bình lời 1,53 triệu mỗi lô'],
  [summary(3_000, 0.5), 'Trung bình lời 3.000 đ mỗi lô, quá gần 0 nên chưa nói chắc được'],
  [summary(0, 0, 0), 'Trung bình hòa vốn, quá gần 0 nên chưa nói chắc được'],
])('the average of a party', (party, sentence) => {
  expect(averageSentence(party)).toBe(sentence);
});

test.each([
  [330, 200, null],
  [0, 0, null],
  [null, null, 'Chưa tính công và máy móc, thực tế sẽ thấp hơn'],
  [null, 200, 'Chưa tính công, thực tế sẽ thấp hơn'],
  [330, null, 'Chưa tính máy móc, thực tế sẽ thấp hơn'],
])('labour %s and equipment %s', (labourPerCrabDay, equipmentPerCrabDay, note) => {
  expect(costsNote({ labourPerCrabDay, equipmentPerCrabDay })).toBe(note);
});

test.each([
  [summary(-2_258_000, 0.953), 'Gộp cả ba bên, mỗi lô lỗ trung bình 2,26 triệu. Chia kiểu nào thì về lâu dài cũng có ít nhất một bên lỗ.'],
  [summary(141_000, 0.443), 'Gộp cả ba bên, mỗi lô lời trung bình 141.000 đ, nhưng 44 trên 100 lô vẫn bị lỗ.'],
  [summary(141_000, 0), 'Gộp cả ba bên, mỗi lô lời trung bình 141.000 đ và không lô nào bị lỗ.'],
  [summary(-9_000, 0.5), 'Gộp cả ba bên, mỗi lô gần như hòa vốn: trung bình lỗ 9.000 đ, quá gần 0 nên chưa nói chắc được.'],
  [summary(0, 0, 0), 'Gộp cả ba bên, mỗi lô hòa vốn.'],
])('the whole batch', (total, sentence) => {
  expect(totalSentence(total)).toBe(sentence);
});

describe('the same batch in each quarter', () => {
  const quarter = (name: string, mean: number) => ({ quarter: name, total: summary(mean, 0.5) });
  test('some quarters pay and some do not', () => {
    expect(quarterSentences([quarter('1/2025', 3_000_000), quarter('2/2025', -400_000), quarter('4/2025', -1_500_000), quarter('3/2025', 4_000)])).toEqual([
      'Cả lô có lời trung bình ở 1 trên 4 quý có giá.', // 4,000 đ is too near 0 to count
      'Cao nhất là quý 1/2025, lời 3 triệu. Thấp nhất là quý 4/2025, lỗ 1,5 triệu.',
      'Vì vậy nên tính ngày thả cua để thu hoạch đúng lúc giá cao, và chốt giá với người mua từ trước.',
    ]);
  });
  test('no advice on timing when every quarter ends the same way', () => {
    expect(quarterSentences([quarter('1/2025', -300_000), quarter('2/2025', -400_000)])).toHaveLength(2);
    expect(quarterSentences([quarter('1/2025', -300_000)])[0]).toBe('Theo giá của quý nào thì cả lô cũng không có lời trung bình.');
    expect(quarterSentences([quarter('1/2025', 300_000), quarter('2/2025', 400_000)])[0]).toBe('Theo giá của cả 2 quý, cả lô đều có lời trung bình.');
  });
});

describe('does the farmer gain from keeping more crabs alive', () => {
  const line = (first: number, last: number) => [
    { survivalPct: 55, farmer: first, investor: 0 },
    { survivalPct: 95, farmer: last, investor: 0 },
  ];
  test.each([
    [{ kind: 'no' as const }, line(-1_810_000, -2_129_000), 'Chưa: cua sống nhiều hơn mà người nuôi lại được ít hơn.'],
    [{ kind: 'no' as const }, line(50_000, 50_000), 'Chưa: cua sống nhiều hơn mà người nuôi không được thêm.'],
    [
      { kind: 'partly' as const, fromPct: 85 },
      line(-1_614_000, -1_347_000),
      'Một phần: cua phải sống từ khoảng 85% thì người nuôi mới được nhiều hơn mức sống 55%.',
    ],
    [{ kind: 'yes' as const }, line(0, 400_000), 'Có: cua sống nhiều hơn thì người nuôi được nhiều hơn.'],
  ])('%o', (verdict, points, sentence) => {
    expect(incentiveSentence(verdict, points)).toBe(sentence);
  });
});

describe('why the farmer gains or not from more crabs alive', () => {
  const PAID = 'Tiền thức ăn và điện nước được trả cố định theo số cua lúc thả, còn cua chết thì không ăn';
  const PULL = `Có hai điều kéo ngược nhau. ${PAID}: cua chết thì người nuôi bớt tốn mà vẫn nhận đủ khoản này.`;
  const { rules } = sampleScenario('roe');

  test('not at all', () => {
    expect(incentiveReasons({ kind: 'no' }, rules)).toEqual([`${PAID}, nên cua chết thì người nuôi bớt tốn mà vẫn nhận đủ khoản này.`]);
  });
  test('the share of the profit pulls the other way', () => {
    expect(incentiveReasons({ kind: 'partly', fromPct: 85 }, rules)).toEqual([
      PULL,
      'Nhưng khi lô có lời, người nuôi chỉ được chia một phần khi cua sống từ 70%, và được chia đủ từ 85%: cua chết nhiều thì mất phần lời đó.',
    ]);
  });
  test.each([{ midTierFactorPct: 0 }, { lowTierPct: 85 }])('without a middle step there is one mark only: %o', (change) => {
    expect(incentiveReasons({ kind: 'yes' }, { ...rules, ...change })).toEqual([
      PULL,
      'Nhưng khi lô có lời, người nuôi chỉ được chia khi cua sống từ 85%: cua chết nhiều thì mất phần lời đó.',
    ]);
  });
});

describe('can other rules help both sides', () => {
  const current = cell(704.375, 20, means(-288_000, -2_094_000));
  const cells = [cell(500, 20, means(1, -1)), cell(600, 20, means(-1, 1))];
  const costs = { labourPerCrabDay: 330, equipmentPerCrabDay: 200 };
  const says = (mean: number, platform: number, more: Partial<{ current: GridCell; cells: GridCell[]; seMean: number }> = {}, own: Parameters<typeof costsNote>[0] = costs) =>
    bothSidesSentences({ total: { mean, seMean: more.seMean ?? 5_000 }, platform, current: more.current ?? current, cells: more.cells ?? cells }, own);
  const good = cell(900, 20, means(500_000, 300_000), all('ok', 'shaky'));
  const NO = 'Không mức trả hay phần chia nào giúp cả hai bên cùng có lời về lâu dài.';
  const SOME = 'Đổi quy tắc giúp được cả hai bên: 1 trong 3 bộ đã thử cho cả nhà đầu tư và người nuôi có lời trung bình.';

  test('no, and the whole batch loses', () => {
    expect(says(-2_258_000, 124_000)).toEqual([NO, 'Phải đổi chính các con số của lô, như giá bán, chi phí hay tỷ lệ sống.']);
  });
  test('no, although a little is left over', () => {
    expect(says(141_000, 216_000)).toEqual([NO, 'Cả lô vẫn dư một ít, nhưng phần dư nhỏ hơn phí CrabShare thu.']);
  });
  test('some of the rules tried do', () => {
    const near = cell(1_000, 20, means(790_000, 9_000), all('ok', 'unclear')); // too near 0 to count
    expect(says(1_000_000, 200_000, { cells: [...cells, good, near] })).toEqual([SOME.replace('trong 3', 'trong 4')]);
  });
  test('the rules in force already do', () => {
    const working = cell(900, 20, means(500_000, 300_000), all('ok', 'ok'));
    expect(says(1_000_000, 200_000, { current: working })).toEqual(['Quy tắc đang dùng đã cho cả nhà đầu tư và người nuôi có lời trung bình.']);
  });
  test('there is enough money, but no rules tried manage it', () => {
    expect(says(230_000, 200_000)).toEqual(['Phần còn lại cho hai bên đủ để cả hai cùng có lời, nhưng chưa bộ nào đã thử làm được rõ ràng.']);
  });
  test.each([-3_739, 0, 3_739])('no claim when what is left over is %d đ, within the noise', (rest) => {
    expect(says(200_000 + rest, 200_000)).toEqual([
      'Chưa nói chắc được có cách chia nào giúp cả hai bên cùng có lời hay không.',
      'Phần còn lại cho hai bên, sau khi trừ phần của CrabShare, đang quá gần 0.',
    ]);
  });
  test('nothing left over in identical batches is no noise', () => {
    expect(says(200_000, 200_000, { seMean: 0 })[0]).toBe(NO);
  });
  test('when CrabShare pays for the gain of both sides, that is said', () => {
    expect(says(-236_000, -284_000, { cells: [...cells, good] })).toEqual([
      SOME,
      'Nhưng khi đó CrabShare chịu lỗ, trung bình 284.000 đ mỗi lô, vì phí thu không đủ bù chi phí.',
    ]);
  });
  test('costs of the farmer that are not entered are told here too', () => {
    expect(says(1_000_000, 200_000, { cells: [...cells, good] }, { labourPerCrabDay: null, equipmentPerCrabDay: null })).toEqual([
      SOME,
      'Phần này chưa tính công và máy móc, nên thực tế người nuôi sẽ được ít hơn.',
    ]);
  });
});

describe('the rules that share the risk most evenly', () => {
  const current = cell(704.375, 20, means(-288_000, -2_094_000));
  test('other rules, judged by the second check', () => {
    const fairest = cell(1_100, 20, means(-1_583_000, -794_000));
    const cells = [cell(500, 20, means(0, 0)), fairest];
    expect(fairestSentences({ current, cells, fairest, recheck: fairest })).toEqual([
      'Bộ chia đều rủi ro nhất là trả người nuôi 1.100 đ mỗi con mỗi ngày và chia 20% phần lời.',
      'Nhưng bộ này vẫn không ổn cho cả nhà đầu tư và người nuôi.',
    ]);
    const recheck = cell(1_100, 20, means(-1, 1), all('shaky', 'ok'));
    expect(fairestSentences({ current, cells, fairest, recheck })[1]).toBe('Bộ này bấp bênh cho nhà đầu tư, ổn cho người nuôi.');
  });
  test('a side that the rules would harm is named, and "still" is kept for what was already so', () => {
    const now = { ...current, verdict: all('ok', 'bad') };
    const fairest = cell(1_300, 20, means(0, 0));
    const after = (investor: Verdict, farmer: Verdict) =>
      fairestSentences({ current: now, cells: [fairest], fairest, recheck: { ...fairest, verdict: all(investor, farmer) } }).slice(1);
    expect(after('bad', 'shaky')).toEqual([
      'Bộ này không ổn cho nhà đầu tư, bấp bênh cho người nuôi.',
      'So với quy tắc đang dùng, nhà đầu tư từ ổn thành không ổn.',
    ]);
    expect(after('shaky', 'bad')).toEqual([
      'Nhưng bộ này vẫn không ổn cho người nuôi, bấp bênh cho nhà đầu tư.',
      'So với quy tắc đang dùng, nhà đầu tư từ ổn thành bấp bênh.',
    ]);
    expect(after('ok', 'shaky')).toEqual(['Bộ này bấp bênh cho người nuôi, ổn cho nhà đầu tư.']);
  });
  test('the rules in force, also when the grid holds the same rules', () => {
    const sentence = ['Không bộ nào trong số đã thử chia rủi ro đều hơn quy tắc đang dùng.'];
    const onGrid = cell(900, 20, means(0, 0));
    expect(fairestSentences({ current: onGrid, cells: [{ ...onGrid }], fairest: { ...onGrid }, recheck: onGrid })).toEqual(sentence);
    expect(fairestSentences({ current, cells: [onGrid], fairest: current, recheck: current })).toEqual(sentence);
  });
  test('nothing could be tried', () => {
    const none = 'Không thử được bộ nào: riêng tiền thức ăn trong quy tắc đang dùng đã cao hơn mọi mức trả đem thử.';
    expect(fairestSentences({ current, cells: [], fairest: current, recheck: current })).toEqual([none]);
    expect(fairestSentences({ current, cells: [], fairest: null, recheck: null })).toEqual([none]);
  });
});

describe('who gains and who pays', () => {
  test.each([
    [
      means(-288_000, -2_094_000),
      means(-1_583_000, -794_000),
      ['Người nuôi được thêm: trung bình từ lỗ 2,09 triệu thành lỗ 794.000 đ mỗi lô.', 'Nhà đầu tư chịu thiệt: từ lỗ 288.000 đ thành lỗ 1,58 triệu.'],
    ],
    [
      means(100_000, 50_000),
      means(250_000, -100_000),
      ['Nhà đầu tư được thêm: trung bình từ lời 100.000 đ thành lời 250.000 đ mỗi lô.', 'Người nuôi chịu thiệt: từ lời 50.000 đ thành lỗ 100.000 đ.'],
    ],
    [means(1, 2), means(1.2, 1.9), ['Đổi sang bộ này không bên nào được thêm hay mất đi.']],
  ])('%o to %o', (from, to, sentences) => {
    expect(movedMoneySentences(from, to)).toEqual(sentences);
  });
});

describe('needed levels', () => {
  const need = (key: Need['key'], needed: number | null): Need => ({ key, current: 1, average: 1, needed });
  test.each([
    [need('sellPrice', 466_198), -1, 'từ khoảng 466.000 trở lên'],
    [need('buyPrice', 79_638), -1, 'từ khoảng 79.600 trở xuống'],
    [need('survivalPct', 80.5), 1, 'từ khoảng 80,5 trở lên'],
    [need('runningCost', 1_016.27), 1, 'từ khoảng 1.020 trở xuống'],
    [need('runningCost', 0), -1, 'phải bằng 0'],
    [need('survivalPct', null), -1, 'không đủ nếu chỉ đổi số này'],
    [need('buyPrice', null), 1, 'mức nào trong ô nhập cũng đủ'],
  ])('%o', (value, total, text) => {
    expect(neededText(value, total)).toBe(text);
  });

  test.each([
    [summary(-2_258_000, 0.95), 'Cả lô đang lỗ trung bình. Muốn hòa vốn mà chỉ sửa một số thì số đó phải tới cột “Cần đạt”.'],
    [summary(141_000, 0.44), 'Cả lô đang lời trung bình. Cột “Cần đạt” là mức mỗi số phải giữ được để cả lô không quay sang lỗ.'],
    [summary(9_000, 0.5), 'Cả lô đang quanh mức hòa vốn. Cột “Cần đạt” là mức mỗi số phải giữ được để không lỗ.'],
  ])('how to read them', (total, sentence) => {
    expect(needsSentence(total)).toBe(sentence);
  });
});

test.each([
  [16.415, 'Giá bán giảm khoảng 16% là nhà đầu tư chỉ còn hòa vốn trung bình.'],
  [0.004, 'Giá bán chỉ cần giảm chưa tới 1% là nhà đầu tư chỉ còn hòa vốn trung bình.'],
  [null, 'Nhà đầu tư đã lỗ trung bình ngay ở giá đang nhập, nên giá không còn khoảng nào để giảm.'],
])('price cushion %s', (cushion, sentence) => {
  expect(cushionSentence(cushion)).toBe(sentence);
});

describe('stress', () => {
  const stressed = (investor: Verdict, farmer: Verdict, totalLoss: number, farmerMean = 0): StressCell => ({
    loss: { investor: 0, farmer: 0, platform: 0 },
    mean: means(0, farmerMean),
    verdict: all(investor, farmer),
    totalLoss,
  });
  const bad = (totalLoss: number) => stressed('bad', 'bad', totalLoss);

  test('both sides were not fine before', () => {
    expect(stressSentences({ base: bad(0.953), price: bad(0.99), disease: bad(0.96), cost: bad(0.98), all: bad(1) })).toEqual([
      'Chưa gặp chuyện xấu thì cả nhà đầu tư và người nuôi đã không ổn.',
      'Gặp cả ba chuyện cùng lúc thì 100 trên 100 lô bị lỗ khi tính gộp mọi bên, lúc chưa gặp là 95.',
    ]);
  });
  test('one case changes a verdict', () => {
    const base = stressed('ok', 'bad', 0.443);
    expect(stressSentences({ base, price: bad(0.86), disease: stressed('ok', 'bad', 0.53), cost: stressed('ok', 'shaky', 0.58), all: bad(0.945) })).toEqual([
      'Giá bán giảm 20%: nhà đầu tư từ ổn thành không ổn.',
      'Tiền thức ăn và điện nước tăng 30%: người nuôi từ không ổn thành bấp bênh.',
      'Gặp cả ba chuyện cùng lúc thì 95 trên 100 lô bị lỗ khi tính gộp mọi bên, lúc chưa gặp là 44.',
    ]);
  });
  test('nearly all and nearly none are written out', () => {
    const base = stressed('bad', 'bad', 0.9996);
    expect(stressSentences({ base, price: base, disease: base, cost: base, all: bad(1) }).at(-1)).toBe(
      'Gặp cả ba chuyện cùng lúc thì 100 trên 100 lô bị lỗ khi tính gộp mọi bên, lúc chưa gặp là hơn 99.',
    );
  });
  test('only all three together change it, or nothing does', () => {
    const fine = stressed('ok', 'ok', 0.1);
    expect(stressSentences({ base: fine, price: fine, disease: fine, cost: fine, all: stressed('shaky', 'ok', 0.4) })[0]).toBe(
      'Từng chuyện xấu một thì chưa làm đổi kết luận. Gặp cả ba chuyện cùng lúc: nhà đầu tư từ ổn thành bấp bênh.',
    );
    expect(stressSentences({ base: fine, price: fine, disease: fine, cost: fine, all: fine })).toEqual([
      'Không tình huống nào ở đây làm đổi kết luận của hai bên.',
      'Gặp cả ba chuyện cùng lúc thì vẫn 10 trên 100 lô bị lỗ khi tính gộp mọi bên.',
    ]);
  });

  const reason = 'Cua chết không ăn, trong khi tiền thức ăn vẫn được trả theo số cua lúc thả.';
  const pair = (before: number, after: number) => ({ base: stressed('bad', 'bad', 0, before), disease: stressed('bad', 'bad', 0, after) });
  test.each([
    [pair(-2_094_000, -1_989_000), pair(-783_000, -670_000), `Chết nhiều hơn mà người nuôi lại khá hơn: trung bình từ lỗ 2,09 triệu thành lỗ 1,99 triệu với quy tắc đang dùng, từ lỗ 783.000 đ thành lỗ 670.000 đ với bộ chia đều hơn. ${reason}`],
    [pair(-1_000, -2_000), pair(57_000, 140_000), `Chết nhiều hơn mà người nuôi lại khá hơn: trung bình từ lời 57.000 đ thành lời 140.000 đ với bộ chia đều hơn. ${reason}`],
    [pair(-2_000_000, -1_900_000), null, `Chết nhiều hơn mà người nuôi lại khá hơn: trung bình từ lỗ 2 triệu thành lỗ 1,9 triệu với quy tắc đang dùng. ${reason}`],
    [pair(-1_000, -2_000), pair(5_000, 5_000), null],
  ])('why more deaths can help the farmer', (a, b, sentence) => {
    expect(deathSentence(a, b)).toBe(sentence);
  });
});

describe('which number to ask about first', () => {
  const row = (key: FlipRow['key'], flips: FlipRow['flips'] = []): FlipRow => ({
    key, flips, meanLow: 0, meanBase: 0, meanHigh: 1, provenance: 'partial',
  });
  const name = (key: FlipRow['key']) => ({ sellPrice: 'Giá bán chào', buyPrice: 'Giá mua cua', days: 'Thời gian nuôi' })[key as string] ?? key;

  test('which verdicts depend on one number', () => {
    expect(flipsSentences([row('sellPrice', ['investor']), row('days'), row('buyPrice', ['investor'])], name)).toEqual([
      'Kết luận của nhà đầu tư đổi khi dời giá bán chào hoặc giá mua cua.',
      'Với mức dời trong bảng, kết luận của người nuôi chưa đổi.',
    ]);
    expect(flipsSentences([row('sellPrice', ['farmer', 'platform']), row('days', ['farmer']), row('buyPrice', ['farmer'])], name)).toEqual([
      'Với mức dời trong bảng, kết luận của nhà đầu tư chưa đổi.',
      'Kết luận của người nuôi đổi khi dời giá bán chào, thời gian nuôi hoặc giá mua cua.',
      'Kết luận của CrabShare đổi khi dời giá bán chào.',
    ]);
    expect(flipsSentences([row('sellPrice'), row('days')], name)).toEqual(['Với mức dời trong bảng, chưa số nào làm đổi kết luận của bên nào.']);
  });

  test('beside a number', () => {
    expect(rowFlips(row('days', ['investor']))).toBe('Đổi kết luận của nhà đầu tư');
    expect(rowFlips(row('days', ['investor', 'farmer', 'platform']))).toBe('Đổi kết luận của nhà đầu tư, người nuôi và CrabShare');
  });

  test('the number to ask about', () => {
    expect(askFirstSentence(row('buyPrice'), name)).toBe(
      'Nên hỏi “giá mua cua” trước: trong các số chưa có nguồn chắc, số này làm kết quả đổi nhiều nhất.',
    );
    expect(askFirstSentence(null, name)).toBe('Dời các số chưa có nguồn chắc không làm kết quả đổi, nên chưa có số nào cần hỏi trước.');
  });
});

describe('numbers that could not be moved', () => {
  const s = sampleScenario('roe');
  const rows = (['sellPrice', 'days', 'labourPerCrabDay', 'equipmentPerCrabDay'] as const).map(
    (key): FlipRow => ({ key, flips: [], meanLow: 0, meanBase: 0, meanHigh: 0, provenance: 'assumption' }),
  );
  const name = (key: FlipRow['key']) => ({ sellPrice: 'Giá bán chào', days: 'Thời gian nuôi', labourPerCrabDay: 'Tiền công' })[key as string] ?? 'Hao mòn';
  const flat = { low: 5, mode: 5, high: 5 };

  test('are told apart from numbers without effect', () => {
    expect(stillSentences(s, rows, name)).toEqual([]);
    const blank = { ...s, labourPerCrabDay: null, equipmentPerCrabDay: null, inputs: { ...s.inputs, sellPrice: flat } };
    expect(rows.map((row) => stillWord(blank, row.key))).toEqual(['nhập cố định', null, 'chưa nhập', 'chưa nhập']);
    expect(stillSentences(blank, rows, name)).toEqual([
      'Chưa xét được tiền công và hao mòn vì chưa nhập.',
      'Không dời được giá bán chào vì đang nhập cố định.',
    ]);
  });
  test('are counted when there are many', () => {
    const fixed = { ...s, labourPerCrabDay: 0, equipmentPerCrabDay: 0, inputs: { ...s.inputs, sellPrice: flat, days: flat } };
    expect(stillSentences(fixed, rows, name)).toEqual(['Không dời được 4 số vì đang nhập cố định.']);
  });
});

test('numbers with a source that move the result more than the one to ask about', () => {
  const row = (key: FlipRow['key'], meanHigh: number, provenance: FlipRow['provenance']): FlipRow => ({ key, flips: [], meanLow: 0, meanBase: 0, meanHigh, provenance });
  const name = (key: FlipRow['key']) => ({ sellPrice: 'Giá bán chào', days: 'Thời gian nuôi' })[key as string] ?? key;
  const [price, feed, days] = [row('sellPrice', 9, 'source'), row('feedActual', 5, 'partial'), row('days', -7, 'source')];
  expect(sourcedSentence([price, days, feed], feed, name)).toBe(
    'Giá bán chào và thời gian nuôi làm kết quả đổi nhiều hơn nữa, nhưng đã có nguồn tham khảo. Khi có số thật của mình thì nên thay vào.',
  );
  expect(sourcedSentence([price], null, name)).toBe(
    'Giá bán chào làm kết quả đổi nhiều nhất, và đã có nguồn tham khảo. Khi có số thật của mình thì nên thay vào.',
  );
  expect(sourcedSentence([feed, row('days', 2, 'source')], feed, name)).toBeNull();
});

test('the rules in words', () => {
  expect(rulesText({ allowance: 704.375, sharePct: 20 })).toBe('trả người nuôi 704 đ mỗi con mỗi ngày và chia 20% phần lời');
  expect(rulesText({ allowance: 1_100, sharePct: 12.5 })).toBe('trả người nuôi 1.100 đ mỗi con mỗi ngày và chia 12,5% phần lời');
});

// Sentences that are always on the page must hold for the model itself, not only for one result.
describe.each(['meat', 'roe'] as const)('fixed sentences, against the engine, for %s', (product) => {
  const base = sampleScenario(product);
  const RUNS = 5_000;
  const meansOf = (s: Scenario) => {
    const r = runParties(s, 1, RUNS);
    return perParty((party) => r[party].reduce((sum, x) => sum + x, 0) / RUNS);
  };
  const scaled = (key: 'sellPrice' | 'buyPrice' | 'feedActual', by: number): Scenario => {
    const { low, mode, high } = base.inputs[key];
    return { ...base, inputs: { ...base.inputs, [key]: { low: low * by, mode: mode * by, high: high * by } } };
  };
  const lot = (s: Scenario, runs: number) => {
    const r = runParties(s, 1, runs);
    const total = summarize(r.investor.map((x, i) => x + r.farmer[i] + r.platform[i]).sort());
    return { total, platform: r.platform.reduce((sum, x) => sum + x, 0) / runs };
  };
  const before = meansOf(base);
  const gain = (s: Scenario): Record<Party, number> => {
    const after = meansOf(s);
    return perParty((party) => after[party] - before[party]);
  };

  test('a higher sale price goes mostly to the investor, and a little to the other two', () => {
    const { investor, farmer, platform } = gain(scaled('sellPrice', 1.1));
    expect(Math.min(farmer, platform)).toBeGreaterThan(0);
    expect(investor).toBeGreaterThan(farmer + platform);
  });
  test('a lower purchase price goes mostly to the investor', () => {
    const { investor, farmer } = gain(scaled('buyPrice', 0.9));
    expect(investor).toBeGreaterThan(Math.abs(farmer));
  });
  test('more crabs alive help mostly the investor, and not always the farmer', () => {
    const { investor, farmer } = gain({ ...base, inputs: { ...base.inputs, survivalPct: { low: 65, mode: 90, high: 98 } } });
    expect(investor).toBeGreaterThan(Math.abs(farmer));
    if (product === 'meat') expect(farmer).toBeLessThan(0);
  });
  test('a lower running cost goes almost wholly to the farmer', () => {
    const { investor, farmer, platform } = gain(scaled('feedActual', 0.8));
    expect(farmer).toBeGreaterThan(0);
    expect(Math.abs(investor) + Math.abs(platform)).toBeLessThan(farmer / 50);
  });

  test('"no rules help both sides" agrees with every set of rules tried', () => {
    const cells = gridRules(base).map(({ allowance, sharePct }) => gridCell(base, allowance, sharePct, 1, RUNS)!);
    const { total, platform } = lot(base, 50_000); // roe leaves so little over that a small run cannot tell
    expect(bothSidesSentences({ total, platform, current: cells[0], cells }, base)[0]).toMatch(/^Không mức trả hay phần chia nào/);
    expect(cells.filter((cell) => cell.mean.investor > 0 && cell.mean.farmer > 0)).toEqual([]);
  });

  // Rules tried on other batches may well show a small gain for both, so the page must not rule it out.
  test('a sale price that leaves the two sides nearly nothing gives no certain answer', () => {
    const atPrice = (by: number) => scaled('sellPrice', by);
    const rest = (by: number) => {
      const { investor, farmer } = meansOf(atPrice(by));
      return investor + farmer;
    };
    let [low, high] = [1, 2];
    for (let i = 0; i < 12; i++) {
      const middle = (low + high) / 2;
      if (rest(middle) < 0) low = middle;
      else high = middle;
    }
    const s = atPrice(low);
    const cells = gridRules(s).slice(0, 5).map(({ allowance, sharePct }) => gridCell(s, allowance, sharePct, 1, RUNS)!);
    expect(bothSidesSentences({ ...lot(s, RUNS), current: cells[0], cells }, s)[0]).toMatch(/^Chưa nói chắc được/);
  });

  test.each([0, 50] as const)('two sets of rules share one total, also when farming stops at %s%% alive', (liquidateAtPct) => {
    const s = { ...base, rules: { ...base.rules, liquidateAtPct } };
    const other = withRules(s, 1_300, 30)!;
    for (const id of ['base', 'price', 'disease', 'cost', 'all'] as const) {
      expect(stressCell(other, id, 1, RUNS).totalLoss).toBe(stressCell(s, id, 1, RUNS).totalLoss);
    }
  });
});
