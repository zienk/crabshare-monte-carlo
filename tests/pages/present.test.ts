// The presenter screens: the saved results against a fresh run, and every sentence that concludes
// something, also for outcomes the default numbers never reach.
import { describe, expect, test } from 'vitest';
import saved from '../../fixtures/demo-results.json';
import python from '../../fixtures/python-check.json';
import golden from '../../fixtures/settlement-golden.json?raw';
import { defaultScenario } from '../../src/engine/defaults';
import type { Party } from '../../src/engine/simulate';
import type { PartySummary } from '../../src/engine/stats';
import type { Verdict } from '../../src/engine/viability';
import { farmerPay, MOVED, nameOfNumber, numbersBySource, typicalBatch, type AskFirst, type Division, type Lot, type Results } from '../../src/pages/present/results';
import { makeSaved } from '../../src/pages/present/saved';
import {
  afterChange,
  average,
  beforeTitle,
  cashLine,
  changedCount,
  checkedTitle,
  csharpLine,
  divisionLine,
  divisionTitle,
  exactly,
  farmerNote,
  cheapestLine,
  leftOver,
  lotTitle,
  nextSteps,
  numberNote,
  payTitle,
  priceLine,
  pythonLine,
  rackMeaning,
  sourcesNote,
  sourcesTitle,
  triedLine,
  spreadTitle,
} from '../../src/pages/present/sentences';
import { clockText, placeFrom, screenAfter } from '../../src/pages/present/steps';

/** Amounts carry a space that does not break. */
const plain = (text: string | null) => text?.replaceAll('\u00a0', ' ');

const summary = (mean: number, loss = mean < 0 ? 0.6 : 0.4, seMean = 5_000): PartySummary => ({
  mean, loss, seMean, se: 0, p5: 0, p25: 0, p50: 0, p75: 0, p95: 0, cvar5: 0,
});
const lot = (total: number, investorLoss = 0.5, farmerLoss = 0.99): Lot => ({
  total: summary(total),
  cash: summary(-1, 0.82),
  parties: { investor: summary(-1, investorLoss), farmer: summary(-1, farmerLoss), platform: summary(100_000, 0) },
});
const verdicts = (investor: Verdict, farmer: Verdict): Record<Party, Verdict> => ({ investor, farmer, platform: 'missing' });
const division = (change: Partial<Division> = {}): Division => ({
  tried: 65, isCurrent: false, allowance: 1_100, sharePct: 20,
  loss: { investor: 0.9, farmer: 0.88, platform: 0 }, mean: { investor: -1_600_000, farmer: -784_000, platform: 124_000 }, verdict: verdicts('bad', 'bad'), ...change,
});
const twice = <T>(value: T) => ({ meat: value, roe: value });
const asked = (first: AskFirst['first'], weakest: AskFirst['weakest']): AskFirst => ({ widest: 'sellPrice', first, weakest });

const CHEAPEST = { quarter: '4/2025', range: { low: 280_000, mode: 450_000, high: 550_000 } };

describe('saved results', () => {
  test('are those of a fresh run; when this fails, run `npm run demo-fixture` and read the screens again', async () => {
    expect(await makeSaved(JSON.parse(golden), python)).toEqual(saved);
  }, 240_000);

  test('are small', () => {
    expect(JSON.stringify(saved).length).toBeLessThan(10_000);
  });
});

describe('the question', () => {
  test('says what a box is and how many batches are tried', () => {
    expect(rackMeaning(100_000)).toBe('Mỗi ô là 1 lô cua. Cho máy thử 100.000 lô, rồi đếm xem cứ 100 lô thì mấy lô lỗ.');
  });
});

describe('a typical batch', () => {
  test.each(['meat', 'roe'] as const)('%s: the parts add up', (product) => {
    const batch = typicalBatch(defaultScenario(product));
    expect(batch.crabs + batch.running).toBe(batch.capital);
    // 200 g of crab where the rules budget 225 g: the price of the other 25 g is not spent.
    expect(batch.crabs).toBe(100 * 0.2 * defaultScenario(product).inputs.buyPrice.mode);
    expect(leftOver(batch).amount).toBe(Math.abs(batch.investor + batch.remuneration));
  });

  const batch = { crabs: 4_000_000, running: 2_000_000, capital: 6_000_000, revenue: 6_400_000, fee: 128_000, remuneration: 54_400, investor: 217_600, farmer: -1_600_000 };
  test('a gain, nothing and a loss each have their sentence', () => {
    expect(leftOver(batch)).toMatchObject({ kind: 'gain', amount: 272_000 });
    expect(plain(leftOver(batch).text)).toBe('Còn 272.000 đ, chia cho hai bên');
    expect(leftOver({ ...batch, revenue: 6_128_000 })).toMatchObject({ kind: 'even', amount: 0 });
    const short = leftOver({ ...batch, revenue: 5_128_000, investor: -1_000_000, remuneration: 0 });
    expect(short).toMatchObject({ kind: 'short', amount: 1_000_000 });
    expect(plain(short.text)).toBe('Không có lời để chia. Nhà đầu tư lỗ 1 triệu');
  });

  test('the amounts are written to the đồng, so they add up on the screen', () => {
    expect(plain(exactly(6_435_938))).toBe('6.435.938 đ');
    for (const amount of Object.values(typicalBatch(defaultScenario('meat')))) expect(Number.isInteger(amount)).toBe(true);
  });

  test('the share of the farmer is not called a gain', () => {
    expect(plain(farmerNote(typicalBatch(defaultScenario('meat')).farmer))).toBe(
      'Người nuôi chưa có lời: tính cả chi phí nuôi, công và máy móc thì lô này lỗ 2,17 triệu.',
    );
    expect(plain(farmerNote(50_000))).toBe('Với người nuôi, tính cả chi phí nuôi, công và máy móc thì lô này lời 50.000 đ.');
  });
});

describe('sources', () => {
  test('every number is in one list', () => {
    const { source, partial, assumption } = numbersBySource();
    expect([source.length, partial.length, assumption.length]).toEqual([4, 5, 9]);
  });

  test.each([
    [{ source: 4, partial: 5, assumption: 9 }, 'Chỉ 4 trong 18 số có nguồn'],
    [{ source: 10, partial: 4, assumption: 4 }, '10 trong 18 số có nguồn'],
    [{ source: 18, partial: 0, assumption: 0 }, 'Cả 18 số đều có nguồn'],
  ])('%o', (counts, title) => expect(sourcesTitle(counts)).toBe(title));

  test('the ranking says how many numbers it covers', () => {
    const { source, partial, assumption } = numbersBySource();
    expect(MOVED).toBe(source.length + partial.length + assumption.length - 5);
    expect(sourcesNote(MOVED)).toContain('so 13 số đã thử dời, chưa gồm chết hàng loạt, bỏ cọc và hai mức liên hệ');
  });

  test('the notes stand beside the right numbers, and name the crab when it holds for one only', () => {
    const same = twice(asked('feedActual', 'utilActual'));
    expect(numberNote('sellPrice', same)).toBe('làm kết quả đổi nhiều nhất');
    expect(numberNote('feedActual', same)).toBe('đổi nhiều nhất trong các số chưa có nguồn chắc');
    expect(numberNote('utilActual', same)).toBe('chưa có nguồn nào, đổi nhiều nhất trong nhóm này');
    expect(numberNote('buyPrice', same)).toBeNull();
    const apart = { meat: asked('feedActual', 'utilActual'), roe: asked('buyPrice', 'utilActual') };
    expect(numberNote('buyPrice', apart)).toBe('đổi nhiều nhất trong các số chưa có nguồn chắc, với cua gạch');
    // The number with the largest effect of all is not called second best.
    expect(numberNote('utilActual', twice({ widest: 'utilActual', first: 'utilActual', weakest: 'utilActual' }))).toBe('làm kết quả đổi nhiều nhất');
    expect(numberNote('utilActual', twice(asked(null, null)))).toBeNull();
  });
});

describe('results now', () => {
  test('the title is the verdict of the page "Có ổn không"', () => {
    expect(lotTitle('meat', verdicts('bad', 'bad'))).toBe('Cua thịt: không ổn cho cả nhà đầu tư và người nuôi');
    expect(lotTitle('roe', verdicts('ok', 'bad'))).toBe('Cua gạch: không ổn cho người nuôi, ổn cho nhà đầu tư');
  });

  test('an average near 0 is not called a gain or a loss', () => {
    expect(plain(average(summary(-287_560)))).toBe('Trung bình lỗ 288.000 đ mỗi lô');
    expect(plain(average(summary(1_528_500)))).toBe('Trung bình lời 1,53 triệu mỗi lô');
    expect(average(summary(9_000))).toBe('Trung bình quanh mức hòa vốn');
  });
});

describe('beside the results', () => {
  test('the farmer without labour and equipment', () => {
    expect(cashLine(summary(-1, 0.82))).toBe('Chỉ trừ tiền mặt: 82 trên 100 lô lỗ');
  });

  test('the cheapest quarter stands beside the assumed price', () => {
    const cheapest = { ...lot(1), total: summary(-924_000, 0.717) };
    expect(plain(cheapestLine(600_000, cheapest, CHEAPEST))).toBe(
      'Đang giả định giá bán trung bình 600.000 đ/kg. Quý rẻ nhất trong hai năm, quý 4/2025, thường chỉ khoảng 450.000. Với giá quý đó, tính gộp ba bên thì 72 trên 100 lô lỗ, trung bình lỗ 924.000 đ.',
    );
  });
});

describe('why', () => {
  test.each([
    [-2_000_000, 140_000, 'Cua thịt lỗ từ trước khi chia tiền'],
    [140_000, -2_000_000, 'Cua gạch lỗ từ trước khi chia tiền'],
    [-2_000_000, -600_000, 'Cả hai loại cua lỗ từ trước khi chia tiền'],
    [9_000, 140_000, 'Trước khi chia tiền, chưa thấy loại cua nào lỗ trung bình'],
  ])('totals of %i and %i', (meat, roe, title) => expect(beforeTitle({ meat: lot(meat), roe: lot(roe) })).toBe(title));

  test('what the farmer is paid is only called too little when it is', () => {
    expect(payTitle({ paid: 704, spent: 1_495 })).toBe('Người nuôi được trả ít hơn chi phí nuôi');
    expect(payTitle({ paid: 1_495.2, spent: 1_495 })).toBe('Người nuôi được trả đủ chi phí nuôi');
  });

  test('a cost that is not entered is left out of the bar', () => {
    const { costs, spent } = farmerPay({ ...defaultScenario('meat'), labourPerCrabDay: null });
    expect(costs.map(({ name }) => name)).toEqual(['thức ăn', 'điện nước', 'máy móc']);
    expect(spent).toBeCloseTo(338.333333 + 558.333333 + 320, 3);
  });
});

describe('what would help', () => {
  const now = twice(lot(-1, 0.5, 0.99));
  const title = (meat: Division, roe = meat) => divisionTitle(now, { meat, roe });
  test('the title says who gains and who pays', () => {
    expect(title(division())).toBe('Người nuôi đỡ lỗ thì nhà đầu tư chịu thiệt');
    expect(divisionTitle(twice(lot(-1, 0.95, 0.5)), twice(division()))).toBe('Nhà đầu tư đỡ lỗ thì người nuôi chịu thiệt');
    expect(title(division({ isCurrent: true }))).toBe('Không cách chia nào đều hơn cách đang dùng');
    expect(title(division({ verdict: verdicts('ok', 'ok') }))).toBe('Có cách chia ổn cho cả nhà đầu tư và người nuôi');
    expect(title(division(), division({ isCurrent: true }))).toBe('Đổi cách chia: mỗi loại cua ra một kết quả khác');
    expect(title(division({ loss: { investor: 0.4, farmer: 0.9, platform: 0 } }))).toBe('Đổi cách chia: mỗi loại cua ra một kết quả khác');
  });

  test('the number of ways tried is the one that ran', () => {
    expect(triedLine(twice(division()))).toBe('Cách chia đều rủi ro nhất trong 65 cách đã thử');
  });

  test('the rules are named only as far as they change', () => {
    const inForce = { allowance: 704.4, sharePct: 20 };
    expect(divisionLine(division(), inForce)).toBe('trả người nuôi 1.100 đ thay cho 704 đ mỗi con mỗi ngày');
    expect(divisionLine(division({ sharePct: 30 }), inForce)).toBe('trả người nuôi 1.100 đ thay cho 704 đ mỗi con mỗi ngày, chia 30% phần lời');
    expect(divisionLine(division({ isCurrent: true }), inForce)).toBe('giữ cách đang dùng');
  });

  test('counts before and after', () => {
    expect(changedCount(0.543, 0.9)).toBe('90 trên 100 lô lỗ, trước là 54');
    expect(changedCount(0.9997, 0.877)).toBe('88 trên 100 lô lỗ, trước là hơn 99');
    expect(changedCount(0.5, 0.501)).toBe('vẫn 50 trên 100 lô lỗ');
  });

  test('a side that the fairest rules harm is named with what it loses', () => {
    expect(plain(afterChange('ok', 'shaky', -133_870))).toBe('Trung bình lỗ 134.000 đ, thành bấp bênh');
    expect(plain(afterChange('bad', 'ok', 56_264))).toBe('Trung bình lời 56.300 đ, thành ổn');
    expect(plain(afterChange('bad', 'bad', -1_600_300))).toBe('Trung bình lỗ 1,6 triệu, vẫn không ổn');
  });

  test('the price that is needed, above and below the present one, and when no price will do', () => {
    expect(priceLine(summary(-1), { average: 341_667, needed: 465_314 })).toBe('từ khoảng 465.000 đ/kg, đang giả định trung bình 342.000');
    expect(priceLine(summary(1), { average: 600_000, needed: 590_721 })).toBe('từ khoảng 591.000 đ/kg, đang giả định trung bình 600.000');
    expect(priceLine(summary(-1), { average: 1, needed: null })).toBe('giá nào cũng chưa đủ');
    expect(priceLine(summary(1), { average: 1, needed: null })).toBe('giá nào cũng không lỗ');
  });
});

describe('what is checked', () => {
  const good = { compared: 3_000, off: 0 };
  const bad = { compared: 18, off: 2 };
  test('a check that fails is never called a success', () => {
    expect(checkedTitle({ csharp: good, python: good })).toBe('Phép tính đã kiểm, dự báo thì chưa');
    expect(checkedTitle({ csharp: good, python: bad })).toBe('Phép tính chưa khớp hết, dự báo thì chưa kiểm được');
    expect(csharpLine(good)).toBe('Khớp từng đồng với phần chia tiền của CrabShare trên 3.000 lần thử');
    expect(csharpLine(bad)).toBe('Lệch 2 trên 18 lần thử so với phần chia tiền của CrabShare');
    expect(pythonLine(good)).toBe('Một bản viết riêng bằng Python ra cùng kết quả, trong mức may rủi');
    expect(pythonLine(bad)).toBe('Một bản viết riêng bằng Python lệch ở 2 trên 18 số');
  });

  test.each([
    [141_000, -619_000, 'Cua gạch: đổi cách bốc số là cả lô đổi giữa lời và lỗ'],
    [-619_000, 141_000, 'Cua gạch: đổi cách bốc số là cả lô đổi giữa lời và lỗ'],
    [-141_000, -619_000, 'Cua gạch: bốc số cách nào cũng lỗ, nhưng lỗ bao nhiêu thì khác'],
    [141_000, 619_000, 'Cua gạch: bốc số cách nào cũng lời, nhưng lời bao nhiêu thì khác'],
    [9_000, -619_000, 'Cua gạch: cả lô quanh mức hòa vốn, chưa nói chắc được'],
    [9_000, 9_000, 'Cua gạch: cả lô quanh mức hòa vốn, chưa nói chắc được'],
  ])('the roe batch at %i and %i', (pert, triangular, title) =>
    expect(spreadTitle({ pert: summary(pert), triangular: summary(triangular) })).toBe(title));
});

describe('what next', () => {
  const price = (needed: number | null) => ({ average: 600_000, needed });
  const result = (meat: number, roe: number, needed: number | null, paid = 704, first: AskFirst['first'] = 'feedActual', thin = false) =>
    nextSteps({
      lots: { meat: lot(meat), roe: lot(roe) },
      pay: { paid, spent: 1_495 },
      ask: twice(asked(first, 'utilActual')),
      price: twice(price(needed)),
      cheapest: CHEAPEST,
      thinBuyPrice: { meat: false, roe: thin },
      nameOf: nameOfNumber,
    });
  const steps = (...given: Parameters<typeof result>) => result(...given).map(({ action, because }) => plain(`${action} | ${because}`));

  test('three steps, each from a result', () => {
    expect(steps(-2_258_000, 141_000, 590_721)).toEqual([
      'Chưa mở lô cua thịt với giá và chi phí đang giả định | Chưa chia tiền, mỗi lô cua thịt đã lỗ trung bình 2,26 triệu',
      'Tính lại mức trả người nuôi trước khi ký với trại | Mỗi con mỗi ngày đang trả 704 đ, tốn khoảng 1.495 đ. Trả thêm thì nhà đầu tư chịu',
      'Chỉ thử lô cua gạch khi bán từ khoảng 591.000 đ/kg | Đó là giá để cả lô hòa vốn. Quý 4/2025 giá thường chỉ khoảng 450.000. Hỏi trại thật tiền thức ăn trước',
    ]);
  });

  test('a buying price with few sources is asked for before a trial of that crab', () => {
    expect(steps(-1e6, 1e5, 380_000, 704, 'labourPerCrabDay', true)[2]).toContain('Hỏi trại thật tiền công chăm sóc và giá mua cua trước');
    expect(steps(1e5, -1e6, 380_000, 704, 'labourPerCrabDay', true)[2]).not.toContain('giá mua cua');
  });

  test('no trial of a crab whose whole batch loses', () => {
    expect(steps(-2_258_000, -900_000, 700_000)).toEqual([
      'Chưa mở lô cua thịt và cua gạch với giá và chi phí đang giả định | Chưa chia tiền, mỗi lô cua thịt đã lỗ trung bình 2,26 triệu, mỗi lô cua gạch đã lỗ trung bình 900.000 đ',
      expect.any(String),
      'Hỏi trại thật tiền thức ăn trước khi thử lô nào | Chưa có lô thật nào để so với mô phỏng',
    ]);
    // The papers' price is that of roe crab, so it is not held against the meat crab.
    expect(steps(500_000, -900_000, 465_000)[2]).toBe('Chỉ thử lô cua thịt khi bán từ khoảng 465.000 đ/kg | Đó là giá để cả lô hòa vốn. Hỏi trại thật tiền thức ăn trước');
  });

  test('the pictures are those of the crab each step is about', () => {
    expect(result(-1e6, 1e5, 590_721).map(({ from, product }) => [from, product])).toEqual([['total', 'meat'], ['pay', 'meat'], ['price', 'roe']]);
    expect(result(1e5, -1e6, 590_721).map(({ product }) => product)).toEqual(['roe', 'meat', 'meat']);
  });

  test('a price that is no longer below the needed one is not brought up', () => {
    expect(steps(-1e6, 1e5, 380_000)[2]).not.toContain('Quý');
  });

  test('good results promise nothing', () => {
    expect(steps(500_000, 700_000, null, 1_600, null)).toEqual([
      'Giữ lô nhỏ cho tới khi có số thật | Cả lô chưa lỗ trung bình, nhưng đó là theo giả định',
      'Giữ mức trả người nuôi, đo lại chi phí tại trại | Mỗi con mỗi ngày đang trả 1.600 đ, tốn khoảng 1.495 đ',
      'Xin số thật từ trại, rồi thử một lô cua gạch nhỏ | Chưa có lô thật nào để so với mô phỏng',
    ]);
  });
});

describe('moving between the screens', () => {
  const key = (name: string, screen: number, code = '') => screenAfter({ key: name, code }, screen);
  test('forward, back, jump, and the ends', () => {
    for (const name of ['ArrowRight', ' ', 'PageDown']) expect(key(name, 3)).toBe(4);
    for (const name of ['ArrowLeft', 'PageUp']) expect(key(name, 3)).toBe(2);
    expect(key('7', 3)).toBe(7);
    expect(key('PageDown', 9)).toBe(9);
    expect(key('PageUp', 1)).toBe(1);
    for (const name of ['0', 'a', 'Enter', 'Tab', 'F5']) expect(key(name, 3)).toBeNull();
  });

  test('digits work on a Vietnamese keyboard, whose digit keys write letters', () => {
    expect(key('â', 3, 'Digit3')).toBe(3);
    expect(key('đ', 3, 'Digit0')).toBeNull();
  });

  test('a damaged saved place starts at the first screen', () => {
    const start = { screen: 1, startedAt: null, hidden: false };
    for (const broken of [undefined, null, 'x', {}, { screen: 0 }, { screen: 10 }, { screen: 2.5 }]) expect(placeFrom(broken)).toEqual(start);
    expect(placeFrom({ screen: 4, startedAt: 12, hidden: true })).toEqual({ screen: 4, startedAt: 12, hidden: true });
    expect(placeFrom({ screen: 4, startedAt: 'x' })).toEqual({ screen: 4, startedAt: null, hidden: false });
  });

  test('the clock', () => {
    expect([null, 0, 59_999, 60_000, 754_000, 3_600_000].map(clockText)).toEqual(['00:00', '00:00', '00:59', '01:00', '12:34', '60:00']);
  });
});

// The type of the saved file is checked here, so the page can read it as results.
test('the saved file has every part the screens read', () => {
  const { results } = saved;
  const parts: (keyof Results)[] = ['lots', 'cheapest', 'ask', 'spread', 'division', 'price'];
  expect(Object.keys(results).toSorted()).toEqual(parts.toSorted());
});
