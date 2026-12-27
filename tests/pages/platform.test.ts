import { describe, expect, test } from 'vitest';
import {
  bandNote,
  costNote,
  missingCosts,
  mixSentence,
  neededLead,
  neededSentence,
  planSentence,
  spreadReasons,
  spreadSentence,
  type Spread,
} from '../../src/pages/platform/words';

describe('the headline', () => {
  test('a number of batches is tied to the numbers typed in', () => {
    expect(neededSentence({ neededBatches: 68, meanPerBatch: 158_507 })).toBe('Với số đã nhập, cần ít nhất 68 lô mỗi tháng');
  });

  test('more than 100 batches', () => {
    expect(neededSentence({ neededBatches: null, meanPerBatch: 58_507 })).toBe('Với số đã nhập, 100 lô mỗi tháng vẫn chưa đủ');
  });

  test.each([
    [-41_493, 'Tính trung bình, mỗi lô thu không đủ bù chi phí, nên mở thêm lô cũng không giúp được'],
    [0, 'Mỗi lô không để lại đồng nào cho CrabShare, nên mở thêm lô cũng không giúp được'],
  ])('a batch that leaves CrabShare %d đ: more batches never help', (meanPerBatch, sentence) => {
    expect(neededSentence({ neededBatches: null, meanPerBatch })).toBe(sentence);
  });

  test('without any cost one batch is enough, also when it brings nothing', () => {
    expect(neededSentence({ neededBatches: 1, meanPerBatch: 0 })).toBe('Với số đã nhập, cần ít nhất 1 lô mỗi tháng');
  });
});

describe('the lines under the headline', () => {
  const RULE = 'Đủ nghĩa là sau 12 tháng, tiền CrabShare thu được bù hết chi phí trong 90 trên 100 kịch bản.';

  test.each([68, null])('say what enough means, and that the fixed cost is an example (needed: %s)', (neededBatches) => {
    expect(neededLead({ neededBatches, meanPerBatch: 158_507 }, 10_000_000, [])).toBe(
      `${RULE} Chi phí cố định 10 triệu mỗi tháng chỉ là số ví dụ, chưa phải chi phí thật.`,
    );
  });

  test('a fixed cost of one’s own is not called an example', () => {
    expect(neededLead({ neededBatches: 14, meanPerBatch: 158_507 }, 2_000_000, [])).toBe(`${RULE} Chi phí cố định đang nhập là 2 triệu mỗi tháng.`);
  });

  test('a cost per batch that is not entered makes the count too low, and that is said', () => {
    expect(neededLead({ neededBatches: 14, meanPerBatch: 158_507 }, 2_000_000, ['meat', 'roe'])).toMatch(
      / Chưa tính chi phí mỗi lô, nên có thể cần nhiều lô hơn\.$/,
    );
    expect(neededLead({ neededBatches: 14, meanPerBatch: 158_507 }, 2_000_000, ['roe'])).toMatch(
      / Chưa tính chi phí mỗi lô cua gạch, nên có thể cần nhiều lô hơn\.$/,
    );
  });

  test('when more batches never help, they say what would', () => {
    expect(neededLead({ neededBatches: null, meanPerBatch: -41_493 }, 10_000_000, ['roe'])).toBe(
      'Muốn mở thêm lô có ích thì trung bình mỗi lô phải để lại tiền cho CrabShare: ' +
        'giảm chi phí mỗi lô, tăng phí nền tảng, hoặc mở nhiều hơn loại cua để lại nhiều tiền hơn.',
    );
    expect(neededLead({ neededBatches: null, meanPerBatch: 0 }, 10_000_000, [])).toBe(
      'Muốn mở thêm lô có ích thì trung bình mỗi lô phải để lại tiền cho CrabShare.',
    );
  });
});

test.each([
  [10, 0, 'Mở 10 lô mỗi tháng: không kịch bản nào đủ bù chi phí'],
  [60, 0.0005, 'Mở 60 lô mỗi tháng: chưa tới 1 trên 100 kịch bản đủ bù chi phí'],
  [67, 0.8995, 'Mở 67 lô mỗi tháng: 89 trên 100 kịch bản đủ bù chi phí'], // 90 would mean enough
  [68, 0.9, 'Mở 68 lô mỗi tháng: 90 trên 100 kịch bản đủ bù chi phí'],
  [68, 0.9215, 'Mở 68 lô mỗi tháng: 92 trên 100 kịch bản đủ bù chi phí'],
  [75, 0.9995, 'Mở 75 lô mỗi tháng: hơn 99 trên 100 kịch bản đủ bù chi phí'],
  [100, 1, 'Mở 100 lô mỗi tháng: kịch bản nào cũng đủ bù chi phí'],
])('the chosen plan of %d batches with a share of %d reads "%s"', (batches, share, sentence) => {
  expect(planSentence(batches, share)).toBe(sentence);
});

describe('the note about the bands of the fan', () => {
  const HIDDEN = 'Hai dải màu gần như trùng với đường giữa, vì các kịch bản chênh nhau ít so với số tiền trên hình.';
  // Month 1 has only the fixed cost, so every future is the same there.
  const fan = (p5: number, p50: number, p95: number) => [
    { p5: -10e6, p50: -10e6, p95: -10e6 },
    { p5, p50, p95 },
  ];

  test('says why they can hardly be seen', () => {
    expect(bandNote(fan(-102.9e6, -101.3e6, -99.8e6))).toBe(HIDDEN);
  });

  test('says what they hold when they can be seen', () => {
    expect(bandNote(fan(-1.1e6, 6.7e6, 15e6))).toBe('Dải đậm là nơi 50 trên 100 kịch bản rơi vào, dải nhạt là 90 trên 100.');
  });

  test('holds when no balance varies, or all are 0', () => {
    expect(bandNote(fan(-120e6, -120e6, -120e6))).toBe(HIDDEN);
    expect(bandNote([{ p5: 0, p50: 0, p95: 0 }])).toBe(HIDDEN);
  });
});

test.each([
  [0.5, null, null, ['meat', 'roe'], 'Trung bình, chưa trừ chi phí mỗi lô'],
  [0.5, 50_000, 0, [], 'Trung bình, đã trừ chi phí mỗi lô'],
  [0.5, 50_000, null, ['roe'], 'Trung bình, chưa trừ chi phí của lô cua gạch'],
  [0.5, null, 50_000, ['meat'], 'Trung bình, chưa trừ chi phí của lô cua thịt'],
  // A crab type that is not opened needs no cost.
  [0, 50_000, null, [], 'Trung bình, đã trừ chi phí mỗi lô'],
  [1, 50_000, null, ['roe'], 'Trung bình, chưa trừ chi phí của lô cua gạch'],
] as const)('roe share %d, costs per batch of %s and %s: missing %j', (roeShare, meat, roe, missing, note) => {
  expect(missingCosts(roeShare, meat, roe)).toEqual(missing);
  expect(costNote(missing)).toBe(note);
});

test.each([
  [0, 'Tiền chia đều cho các lô cua thịt mở cùng một tháng.'],
  [1, 'Tiền chia đều cho các lô cua gạch mở cùng một tháng.'],
  [0.5, 'Tiền chia đều cho các lô mở cùng một tháng, trung bình 50 trên 100 lô là cua gạch.'],
])('a roe share of %d reads "%s"', (share, sentence) => {
  expect(mixSentence(share)).toBe(sentence);
});

describe('spreading money', () => {
  // Only the ends count; the middle is there to show that it is not read.
  const spread = (one: number, fifty: number, p5: [number, number] = [-0.37, -0.11]): Spread[] => [
    { batches: 1, loss: one, p5: p5[0] },
    { batches: 5, loss: 0.99, p5: -0.9 },
    { batches: 50, loss: fifty, p5: p5[1] },
  ];
  const LIMIT = 'Khi giá cả tháng cùng giảm thì các lô thường cùng bị ảnh hưởng, nên chia bao nhiêu lô cũng không tránh hết được.';

  test('helps', () => {
    expect(spreadSentence(spread(0.352, 0.262))).toBe('Chia vốn ra nhiều lô: khả năng lỗ giảm từ 35 xuống 26 trên 100');
    expect(spreadReasons(spread(0.352, 0.262), 0.5)).toEqual(['Những lần lỗ nặng cũng mất ít hơn.', LIMIT]);
  });

  test('helps from nearly certain to rare', () => {
    expect(spreadSentence(spread(0.9999, 0.0001))).toBe('Chia vốn ra nhiều lô: khả năng lỗ giảm từ hơn 99 xuống chưa tới 1 trên 100');
  });

  test('makes a loss more certain when most batches lose', () => {
    expect(spreadSentence(spread(0.543, 0.692))).toBe('Chia vốn ra nhiều lô: dễ lỗ hơn, từ 54 lên 69 trên 100');
    expect(spreadReasons(spread(0.543, 0.692), 0.5)).toEqual([
      'Phần lớn lô bị lỗ, nên góp vào càng nhiều lô thì càng chắc lỗ.',
      'Đổi lại, những lần lỗ nặng thì mất ít hơn.',
      LIMIT,
    ]);
  });

  test('makes a loss more likely although fewer than half of the batches lose', () => {
    expect(spreadReasons(spread(0.45, 0.6), 0.5)[0]).toBe('Lô lỗ ít hơn lô lời nhưng lỗ nặng hơn, nên góp vào nhiều lô lại dễ lỗ hơn.');
  });

  test.each([
    [0.352, 0.346, '35'],
    [0.352, 0.361, '35'],
    [0, 0, '0'],
    [1, 1, '100'],
  ])('changes nearly nothing from %d to %d', (one, fifty, count) => {
    expect(spreadSentence(spread(one, fifty))).toBe(`Chia vốn ra nhiều lô: khả năng lỗ gần như không đổi, khoảng ${count} trên 100`);
  });

  test('says so when most batches lose and spreading changes nothing', () => {
    expect(spreadReasons(spread(0.98, 0.985, [-0.4, -0.4]), 0.5)).toEqual(['Phần lớn lô bị lỗ, nên chia ra cũng không tránh được.', LIMIT]);
  });

  test('does not claim smaller heavy losses when they stay the same', () => {
    expect(spreadReasons(spread(0.352, 0.262, [-0.37, -0.365]), 0.5)).toEqual([LIMIT]);
  });

  test('speaks of no losses where there are none', () => {
    expect(spreadReasons(spread(0, 0, [0.02, 0.1]), 0.5)).toEqual([]);
    expect(spreadReasons(spread(0.03, 0.004, [0.02, 0.1]), 0.5)).toEqual([]);
  });

  test('with prices of their own for all batches, says what the picture leaves out', () => {
    expect(spreadReasons(spread(0.352, 0.05), 0).at(-1)).toBe(
      'Ô “Giá bán lên xuống cùng nhau” đang là 0%, nên hình này chưa tính lúc giá cả tháng cùng giảm.',
    );
  });
});
