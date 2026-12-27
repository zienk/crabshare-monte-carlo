// The sentences of this page. Each follows from the numbers of the run, good or bad.
import { ENOUGH, type PlatformResult } from '../../engine/platform';
import type { ProductId } from '../../engine/types';
import { defaultState } from '../../state/state';
import { toPercent } from '../../state/plan';
import { formatMoney, formatNumber } from '../../ui';
import { countInWords, PRODUCT_NAME } from '../shared';

type Needed = Pick<PlatformResult, 'neededBatches' | 'meanPerBatch'>;
export type Spread = Pick<PlatformResult['portfolio'][number], 'batches' | 'loss' | 'p5'>;

const EXAMPLE = defaultState().plan;
export const isExampleCost = (cost: number): boolean => cost === EXAMPLE.fixedCostPerMonth;
export const isExampleCount = (batches: number): boolean => batches === EXAMPLE.batchesPerMonth;

/** On average a batch does not pay for itself, though many a batch may: more of them never help. */
const neverEnough = ({ neededBatches, meanPerBatch }: Needed) => neededBatches === null && meanPerBatch <= 0;

export function neededSentence(result: Needed): string {
  if (neverEnough(result) && result.meanPerBatch === 0) return 'Mỗi lô không để lại đồng nào cho CrabShare, nên mở thêm lô cũng không giúp được';
  if (neverEnough(result)) return 'Tính trung bình, mỗi lô thu không đủ bù chi phí, nên mở thêm lô cũng không giúp được';
  // Batches of a month share the price, so with a thin margin no number of them may be enough.
  if (result.neededBatches === null) return 'Với số đã nhập, 100 lô mỗi tháng vẫn chưa đủ';
  return `Với số đã nhập, cần ít nhất ${result.neededBatches} lô mỗi tháng`;
}

/** `missing`: the crab types whose cost per batch is not entered. */
export function neededLead(result: Needed, fixedCost: number, missing: readonly ProductId[]): string {
  if (neverEnough(result)) {
    const ways = result.meanPerBatch < 0 ? ': giảm chi phí mỗi lô, tăng phí nền tảng, hoặc mở nhiều hơn loại cua để lại nhiều tiền hơn' : '';
    return `Muốn mở thêm lô có ích thì trung bình mỗi lô phải để lại tiền cho CrabShare${ways}.`;
  }
  const cost = isExampleCost(fixedCost)
    ? `Chi phí cố định ${formatMoney(fixedCost)} mỗi tháng chỉ là số ví dụ, chưa phải chi phí thật.`
    : `Chi phí cố định đang nhập là ${formatMoney(fixedCost)} mỗi tháng.`;
  const low = missing.length > 0 ? ` Chưa tính chi phí mỗi lô${missing.length === 1 ? ` ${crab(missing[0])}` : ''}, nên có thể cần nhiều lô hơn.` : '';
  return `Đủ nghĩa là sau 12 tháng, tiền CrabShare thu được bù hết chi phí trong 90 trên 100 kịch bản. ${cost}${low}`;
}

/** How the chosen number of batches ends the year. `endsPositive` runs from 0 to 1. */
export function planSentence(batches: number, endsPositive: number): string {
  const plan = `Mở ${batches} lô mỗi tháng`;
  if (endsPositive === 0) return `${plan}: không kịch bản nào đủ bù chi phí`;
  if (endsPositive === 1) return `${plan}: kịch bản nào cũng đủ bù chi phí`;
  // Just short of enough must not be rounded up to the number that means enough.
  const share = endsPositive < ENOUGH ? Math.min(endsPositive, ENOUGH - 0.01) : endsPositive;
  return `${plan}: ${per100(share)} trên 100 kịch bản đủ bù chi phí`;
}

const VISIBLE = 0.06;

/** What the bands of the fan hold, or why they can hardly be seen. */
export function bandNote(fan: Pick<PlatformResult['fan'][number], 'p5' | 'p50' | 'p95'>[]): string {
  const last = fan[fan.length - 1];
  const band = last.p95 - last.p5;
  const height = Math.max(0, ...fan.map(({ p95 }) => p95)) - Math.min(0, ...fan.map(({ p5 }) => p5));
  if (band > VISIBLE * height) return 'Dải đậm là nơi 50 trên 100 kịch bản rơi vào, dải nhạt là 90 trên 100.';
  return 'Hai dải màu gần như trùng với đường giữa, vì các kịch bản chênh nhau ít so với số tiền trên hình.';
}

/** The crab types that are opened but whose cost per batch is not entered. */
export function missingCosts(roeShare: number, meat: number | null, roe: number | null): ProductId[] {
  const missing: ProductId[] = [];
  if (meat === null && roeShare < 1) missing.push('meat');
  if (roe === null && roeShare > 0) missing.push('roe');
  return missing;
}

/** What is taken off the money of a batch, and what not. */
export function costNote(missing: readonly ProductId[]): string {
  if (missing.length === 0) return 'Trung bình, đã trừ chi phí mỗi lô';
  return `Trung bình, chưa trừ chi phí ${missing.length === 1 ? `của lô ${crab(missing[0])}` : 'mỗi lô'}`;
}

export function mixSentence(roeShare: number): string {
  if (roeShare === 0 || roeShare === 1) return `Tiền chia đều cho các lô ${crab(roeShare === 0 ? 'meat' : 'roe')} mở cùng một tháng.`;
  return `Tiền chia đều cho các lô mở cùng một tháng, trung bình ${formatNumber(toPercent(roeShare), 1)} trên 100 lô là cua gạch.`;
}

/** Smaller changes, one in a hundred, are within the noise of the random runs. */
const NOTICEABLE = 0.01;
const ends = (portfolio: Spread[]) => ({ one: portfolio[0], most: portfolio[portfolio.length - 1] });

/** What spreading money from one batch to the most batches does to the chance of a loss. */
export function spreadSentence(portfolio: Spread[]): string {
  const { one, most } = ends(portfolio);
  const topic = 'Chia vốn ra nhiều lô';
  const change = most.loss - one.loss;
  if (Math.abs(change) < NOTICEABLE) return `${topic}: khả năng lỗ gần như không đổi, khoảng ${per100(one.loss)} trên 100`;
  if (change < 0) return `${topic}: khả năng lỗ giảm từ ${per100(one.loss)} xuống ${per100(most.loss)} trên 100`;
  return `${topic}: dễ lỗ hơn, từ ${per100(one.loss)} lên ${per100(most.loss)} trên 100`;
}

/** Why it comes out that way, and what spreading cannot do. */
export function spreadReasons(portfolio: Spread[], marketShare: number): string[] {
  const { one, most } = ends(portfolio);
  const change = most.loss - one.loss;
  const worse = change >= NOTICEABLE;
  const mostLose = one.loss > 0.5;
  const reasons: string[] = [];
  if (worse && mostLose) reasons.push('Phần lớn lô bị lỗ, nên góp vào càng nhiều lô thì càng chắc lỗ.');
  else if (worse) reasons.push('Lô lỗ ít hơn lô lời nhưng lỗ nặng hơn, nên góp vào nhiều lô lại dễ lỗ hơn.');
  else if (mostLose && change > -NOTICEABLE) reasons.push('Phần lớn lô bị lỗ, nên chia ra cũng không tránh được.');
  if (one.p5 < 0 && most.p5 - one.p5 >= NOTICEABLE) reasons.push(worse ? 'Đổi lại, những lần lỗ nặng thì mất ít hơn.' : 'Những lần lỗ nặng cũng mất ít hơn.');
  if (marketShare === 0) reasons.push('Ô “Giá bán lên xuống cùng nhau” đang là 0%, nên hình này chưa tính lúc giá cả tháng cùng giảm.');
  else if (most.loss >= NOTICEABLE) {
    reasons.push('Khi giá cả tháng cùng giảm thì các lô thường cùng bị ảnh hưởng, nên chia bao nhiêu lô cũng không tránh hết được.');
  }
  return reasons;
}

const per100 = (share: number) => countInWords(share).replace(' trên 100 lô', '');
const crab = (product: ProductId) => PRODUCT_NAME[product].toLocaleLowerCase('vi');
