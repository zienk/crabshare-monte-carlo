// One batch, step by step: which batch, what each step does in words, and the split between three sample investors.
import type { TraceStep } from '../../engine/batch';
import { DRAW, drawBatch, makeSampler, modeInputs } from '../../engine/draws';
import { vi } from '../../engine/format';
import { Rng } from '../../engine/rng';
import { settle, type SettlementLine } from '../../engine/settlement';
import { BLOCK } from '../../engine/simulate';
import type { BatchInputs, BatchOutcome, Scenario } from '../../engine/types';

/** The numbers of batch `k` of a run, counted from 1: the same ones the simulation met as its k-th batch. */
export function randomBatch(s: Scenario, seed: number, k: number): BatchInputs {
  const index = k - 1;
  const rng = Rng.forBlock(seed, Math.floor(index / BLOCK));
  const draws = new Float64Array(DRAW.COUNT);
  for (let i = 0; i <= index % BLOCK; i++) drawBatch(rng, draws);
  const inputs = modeInputs(s);
  makeSampler(s)(draws, inputs);
  return inputs;
}

export const GROUPS: { key: TraceStep['group']; title: string; /** The step that sums the group up. */ result: string }[] = [
  { key: 'von', title: 'Vốn', result: 'Vốn của lô' },
  { key: 'nuoi', title: 'Nuôi', result: 'Tỷ lệ sống' },
  { key: 'ban', title: 'Bán cua', result: 'Doanh thu' },
  { key: 'quyet-toan', title: 'Quyết toán', result: 'Tiền lời của lô, âm là lỗ' },
  { key: 'moi-ben', title: 'Tiền của mỗi bên', result: 'Nhà đầu tư' },
];

const SALE = 'số cua × khối lượng mỗi con × giá';
const REST = 'cua chưa có người đặt − cua đã bán trong 14 ngày';

// By the label of the step. Null: the step has no sum, and its own text already says where the number comes from.
const WORDS: Record<string, string | null> = {
  'Khối lượng dự toán mỗi con': 'cân nặng đại diện của cỡ cua, theo bảng cỡ của CrabShare',
  'Tiền mua cua dự toán': 'số cua thả × khối lượng dự toán × giá mua',
  'Thức ăn dự toán, làm tròn tới 0,1 kg': 'số cua thả × khối lượng dự toán × mức ăn mỗi ngày × (ngày nuôi + 3,5 ngày chờ bán)',
  'Tiền thức ăn dự toán': 'số kg thức ăn × giá thức ăn dự toán',
  'Tiền điện nước dự toán': 'số cua thả × tiền điện nước dự toán × (ngày nuôi + 7 ngày chờ bán)',
  'Vốn mỗi con, làm tròn lên': '(tiền mua cua + thức ăn + điện nước dự toán) / số cua thả',
  'Vốn của lô': 'vốn mỗi con × số cua thả',
  'Tiền nuôi chuyển đợt 1': 'một nửa tiền thức ăn và điện nước dự toán',
  'Tiền nuôi chuyển đợt 2': 'tiền thức ăn và điện nước dự toán − đợt 1',

  'Tiền mua cua thực tế': 'số cua thả × khối lượng lúc thả × giá mua',
  'Mua cua vượt dự toán, người nuôi chịu': 'tiền mua thực tế − tiền mua dự toán',
  'Mua cua còn dư so với dự toán': 'tiền mua dự toán − tiền mua thực tế',
  'Ngày chết hàng loạt': 'số ngày nuôi × thời điểm ngẫu nhiên trong vụ',
  'Phần cua còn lại sau đợt chết': null,
  'Ngày mở bỏ phiếu dừng nuôi': 'số ngày nuôi × lúc cua sống xuống tới mốc dừng',
  'Ngày bán thanh lý': 'ngày bỏ phiếu, làm tròn lên + 3 ngày bỏ phiếu',
  'Số cua còn sống lúc bán thanh lý': 'số cua thả × phần còn sống tới ngày bán',
  'Ngày cua chết hết': 'số ngày nuôi × lúc con cuối cùng chết',
  'Số cua còn sống': null,
  'Số cua còn sống lúc thu hoạch': 'số cua thả × tỷ lệ sống khi không có sự cố',
  'Tỷ lệ sống': 'số cua còn sống / số cua thả',
  'Khối lượng mỗi con lúc bán': 'khối lượng lúc thả + tăng trọng mỗi ngày × số ngày nuôi',
  'Số ngày ăn của cả đàn trong vụ': 'số cua thả × số ngày nuôi × phần đàn còn ăn, tính trung bình cả vụ',

  'Cua loại 2': 'số cua còn sống × phần bị xếp loại 2',
  'Cua đạt chuẩn': 'số cua còn sống − cua loại 2',
  'Số cua được đặt trước': 'số cua thả × phần đặt trước, bỏ phần lẻ',
  'Giao cho người đặt trước': null,
  'Số con giao thiếu': 'số cua được đặt trước − số cua đã giao',
  'Cua đạt chuẩn bán trong 14 ngày': 'cua đạt chuẩn chưa có người đặt × phần bán hết trong 14 ngày',
  'Cua loại 2 bán trong 14 ngày': 'cua loại 2 × phần bán hết trong 14 ngày',
  'Cua đạt chuẩn còn dư, bán xả': REST,
  'Cua loại 2 còn dư, bán xả': 'cua loại 2 − cua loại 2 đã bán trong 14 ngày',
  'Giá cua loại 2': 'giá bán chào × (100% − mức giảm của cua loại 2)',
  'Giá bán xả cua đạt chuẩn': 'giá bán chào × (100% − mức giảm khi bán xả)',
  'Giá bán xả cua loại 2': 'giá cua loại 2 × (100% − mức giảm khi bán xả)',
  'Tiền từ người đặt trước': SALE,
  'Tiền bán cua đạt chuẩn trong 14 ngày': SALE,
  'Tiền bán cua loại 2 trong 14 ngày': SALE,
  'Tiền bán xả cua đạt chuẩn': SALE,
  'Tiền bán xả cua loại 2': SALE,
  'Tiền cọc người mua bỏ': 'mức cọc × số cua được đặt trước × khối lượng dự kiến × giá bán chào',
  'Giá thanh lý': '(giá mua + phần chênh tới giá bán theo số ngày đã nuôi) × (100% − mức giảm khi bán xả)',
  'Doanh thu': 'cộng mọi khoản tiền bán cua',

  'Vốn đã chuyển ra': 'tiền mua cua, không quá dự toán + tiền nuôi đã chuyển',
  'Chi phí được trừ': 'vốn của lô − tiền mua cua còn dư',
  'Phí nền tảng': 'doanh thu × mức phí',
  'Tiền lời của lô, âm là lỗ': 'doanh thu − phí nền tảng − chi phí được trừ',
  'Phần lời người nuôi được chia': 'theo tỷ lệ sống so với hai mốc của quy tắc',
  'Thù lao người nuôi, bỏ phần lẻ': 'tiền lời của lô × phần người nuôi được chia',
  'Trả bù cho người nuôi': 'chi phí được trừ − vốn đã chuyển ra, thấp nhất là 0',

  'Thức ăn thực tế': 'tiền thức ăn thực tế mỗi con mỗi ngày × số ngày ăn, cả lúc chờ bán',
  'Điện nước thực tế': 'tiền điện nước thực tế mỗi hộp mỗi ngày × số ngày chạy, cả lúc chờ bán',
  'Tiền công chăm sóc': 'tiền công mỗi con mỗi ngày × số cua thả × số ngày nuôi',
  'Hao mòn máy móc': 'hao mòn mỗi con mỗi ngày × số cua thả × số ngày nuôi',
  'Nhà đầu tư': 'tiền lời của lô − thù lao người nuôi',
  'Người nuôi': 'tiền nuôi đã nhận + trả bù + thù lao − mua cua vượt dự toán − thức ăn − điện nước − công và máy móc',
  CrabShare: 'phí nền tảng − chi phí vận hành của lô',
};

/** What a step works out, in words; null when its own text says it. Undefined would be a step this page does not know. */
export function wordsOf({ label, formula }: TraceStep): string | null | undefined {
  // A formula without any sum explains itself, such as "Không còn cua để bán".
  if (!/[×−+/]/.test(formula) && WORDS[label] !== undefined && label !== 'Khối lượng dự toán mỗi con' && !formula.startsWith('Tỷ lệ sống')) return null;
  const words = WORDS[label];
  return words && label === 'Số cua còn sống lúc thu hoạch' && formula.split('×').length > 2 ? `${words} × phần còn lại sau đợt chết` : words;
}

/** The result of a step in full, to compare with a calculator. */
export function resultText({ value, unit }: Pick<TraceStep, 'value' | 'unit'>): string {
  if (unit === '%') return `${vi(value)}%`;
  return unit === 'g' && value >= 1_000 ? `${vi(value / 1_000)} kg` : `${vi(value)} ${unit}`;
}

const SAMPLE_PCT = [50, 30, 20];

export interface SampleInvestor extends SettlementLine {
  name: string;
  sharePct: number; // of the capital
}

/**
 * The investors' money split by CrabShare's rule between three people who put in 50, 30 and 20%. Capital is
 * bought by the crab, so with few crabs the shares are only near that, and somebody may have none.
 */
export function sampleInvestors(o: BatchOutcome, crabs: number): SampleInvestor[] {
  const perCrab = o.capital / crabs;
  const first = Math.round((crabs * SAMPLE_PCT[0]) / 100);
  const second = Math.min(crabs - first, Math.round((crabs * SAMPLE_PCT[1]) / 100));
  const shares = [first, second, crabs - first - second]
    .map((count, i) => ({ investorId: i + 1, capital: count * perCrab }))
    .filter(({ capital }) => capital > 0);
  if (shares.length === 0) return [];
  const { lines } = settle({
    actualRevenue: o.revenue,
    lockedStandardCost: o.deductible,
    operatorSharePct: o.remunerationPct,
    taxWithholdingPct: 0,
    platformFee: o.fee,
    shares,
  });
  return lines.map((line) => ({ ...line, name: `Người góp thứ ${['nhất', 'hai', 'ba'][line.investorId - 1]}`, sharePct: (100 * line.capital) / o.capital }));
}
