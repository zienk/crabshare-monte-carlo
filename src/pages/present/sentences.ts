// Every sentence of the screens that concludes something, as pure functions of the results, so that
// other defaults cannot leave a false sentence on the wall. Few words: the students say the rest.
import type { Shape } from '../../engine/dist';
import type { Party } from '../../engine/simulate';
import type { PartySummary } from '../../engine/stats';
import type { ProductId } from '../../engine/types';
import { verdictOf, type Verdict } from '../../engine/viability';
import { formatMoney, formatNumber } from '../../ui';
import { about, countInWords, inList, PRODUCT_NAME, roughly, VERDICT_NAME } from '../shared/words';
import { roughNumber, SIDES, verdictLine } from '../viability/conclusions';
import type { Check, Checks } from './checks';
import type { AskFirst, ByProduct, Division, Lot, Price, TypicalBatch } from './results';

const PRODUCTS: ProductId[] = ['meat', 'roe'];
const lower = (text: string) => text.charAt(0).toLocaleLowerCase('vi') + text.slice(1);

/** An amount with three digits: the rest is noise. */
export const money = (amount: number): string => formatMoney(about(amount));

/** -1, 0 or 1; 0 when the mean is too near 0 to tell. */
const signOf = (summary: PartySummary): number => (verdictOf(summary) === 'unclear' ? 0 : Math.sign(summary.mean));

// 1. The question
export const rackMeaning = (runs: number): string =>
  `Mỗi hộp là 1 lô cua. Cho máy thử ${formatNumber(runs)} lô, rồi đếm xem cứ 100 lô thì mấy lô lỗ.`;

// 2. How a batch turns into money
export function leftOver({ revenue, fee, capital, investor }: TypicalBatch): { kind: 'gain' | 'even' | 'short'; amount: number; text: string } {
  const left = revenue - fee - capital;
  if (left > 0) return { kind: 'gain', amount: left, text: `Lời ${money(left)}, chia cho hai bên` };
  if (left === 0) return { kind: 'even', amount: 0, text: 'Vừa đủ trả lại vốn, không có lời để chia' };
  return { kind: 'short', amount: -left, text: `Không có lời để chia. Nhà đầu tư ${roughly(investor)}` };
}

// 3. Where the numbers come from
export function sourcesTitle(counts: Record<'source' | 'partial' | 'assumption', number>): string {
  const all = counts.source + counts.partial + counts.assumption;
  if (counts.source === all) return `Cả ${all} số đều có nguồn`;
  return `${counts.source * 2 < all ? 'Chỉ ' : ''}${counts.source} trong ${all} số có nguồn đầy đủ`;
}

const ROLE_NOTE: Record<keyof AskFirst, string> = {
  widest: 'làm kết quả đổi nhiều nhất',
  first: 'đổi nhiều nhất trong các số chưa có nguồn chắc',
  weakest: 'yếu nhất: không có nguồn mà vẫn làm kết quả đổi nhiều',
};

/** What to say beside a number in the lists of sources, or null for most of them. A number gets the note that says most. */
export function numberNote(key: string, ask: ByProduct<AskFirst>): string | null {
  for (const role of ['widest', 'first', 'weakest'] as const) {
    const where = PRODUCTS.filter((product) => ask[product][role] === key);
    if (where.length > 0) return `${ROLE_NOTE[role]}${where.length === 1 ? `, với ${lower(PRODUCT_NAME[where[0]])}` : ''}`;
  }
  return null;
}

// 4 and 5. The results now
export const lotTitle = (product: ProductId, verdict: Record<Party, Verdict>): string =>
  `${PRODUCT_NAME[product]}: ${lower(verdictLine({ ...verdict, platform: 'missing' }))}`;

export function average(summary: PartySummary): string {
  if (signOf(summary) === 0) return 'Trung bình quanh mức hòa vốn';
  return `Trung bình ${roughly(summary.mean)} mỗi lô`;
}

// 6. Why
export function beforeTitle(lots: ByProduct<Lot>): string {
  const losing = PRODUCTS.filter((product) => signOf(lots[product].total) < 0);
  if (losing.length === 0) return 'Trước khi chia tiền, chưa thấy loại cua nào lỗ trung bình';
  return `${losing.length === 2 ? 'Cả hai loại cua' : PRODUCT_NAME[losing[0]]} lỗ từ trước khi chia tiền`;
}

export const payTitle = ({ paid, spent }: { paid: number; spent: number }): string =>
  Math.round(paid) < Math.round(spent) ? 'Người nuôi được trả ít hơn chi phí thật' : 'Người nuôi được trả đủ chi phí thật';

// 7. What would help
type Moved = 'same' | 'both' | 'toFarmer' | 'toInvestor' | 'other';

function moved(before: Lot, division: Division): Moved {
  if (division.isCurrent) return 'same';
  if (SIDES.every((side) => division.verdict[side] === 'ok')) return 'both';
  const [investor, farmer] = SIDES.map((side) => Math.sign(division.loss[side] - before.parties[side].loss));
  if (farmer < 0 && investor > 0) return 'toFarmer';
  if (farmer > 0 && investor < 0) return 'toInvestor';
  return 'other';
}

export function divisionTitle(lots: ByProduct<Lot>, division: ByProduct<Division>): string {
  const [meat, roe] = PRODUCTS.map((product) => moved(lots[product], division[product]));
  if (meat !== roe || meat === 'other') return 'Đổi cách chia: mỗi loại cua ra một kết quả khác';
  if (meat === 'same') return 'Không cách chia nào đều hơn cách đang dùng';
  if (meat === 'both') return 'Có cách chia ổn cho cả nhà đầu tư và người nuôi';
  return meat === 'toFarmer' ? 'Người nuôi đỡ lỗ thì nhà đầu tư lỗ thêm' : 'Nhà đầu tư đỡ lỗ thì người nuôi lỗ thêm';
}

export const triedLine = ({ meat, roe }: ByProduct<Division>): string =>
  `Cách chia đều rủi ro nhất trong ${formatNumber(Math.max(meat.tried, roe.tried))} cách đã thử`;

export function divisionLine(division: Division, inForce: { allowance: number; sharePct: number }): string {
  if (division.isCurrent) return 'giữ cách đang dùng';
  const share = division.sharePct === inForce.sharePct ? '' : `, chia ${formatNumber(division.sharePct)}% phần lời`;
  return `trả người nuôi ${formatNumber(division.allowance)} đ thay cho ${formatNumber(inForce.allowance)} đ mỗi con mỗi ngày${share}`;
}

/** What the mean of a side becomes and what its verdict turns into, so the side that pays for the change is seen. */
export const afterChange = (before: Verdict, after: Verdict, mean: number): string =>
  `Trung bình ${roughly(mean)}, ${before === after ? 'vẫn' : 'thành'} ${lower(VERDICT_NAME[after])}`;

const count = (share: number) => countInWords(share).replace(' trên 100 lô', '');

export const changedCount = (before: number, after: number): string =>
  count(before) === count(after) ? `vẫn ${count(after)} trên 100 lô lỗ` : `${count(after)} trên 100 lô lỗ, trước là ${count(before)}`;

/** The selling price at which the whole batch breaks even, beside the one assumed now. */
export function priceLine(total: PartySummary, { average, needed }: Price): string {
  if (needed === null) return total.mean < 0 ? 'giá nào cũng chưa đủ' : 'giá nào cũng không lỗ';
  return `từ khoảng ${roughNumber(needed)} đ/kg, đang giả định trung bình ${roughNumber(average)}`;
}

// 8. What is checked and what is not
export const checkedTitle = ({ csharp, python }: Checks): string =>
  csharp.off + python.off === 0 ? 'Phép tính đã kiểm, dự báo thì chưa' : 'Phép tính chưa khớp hết, dự báo thì chưa kiểm được';

export const csharpLine = ({ compared, off }: Check): string =>
  off === 0
    ? `Khớp từng đồng với code của CrabShare trên ${formatNumber(compared)} ca chia tiền`
    : `Lệch ${formatNumber(off)} trên ${formatNumber(compared)} ca chia tiền so với code của CrabShare`;

export const pythonLine = ({ compared, off }: Check): string =>
  off === 0
    ? 'Một bản viết riêng bằng Python ra cùng kết quả, trong mức may rủi'
    : `Một bản viết riêng bằng Python lệch ở ${off} trên ${compared} số`;

export const SPREAD_NAME: Record<Shape, string> = { pert: 'Dồn quanh mức thường gặp', triangular: 'Rải ra hai đầu nhiều hơn' };

export function spreadTitle(spread: Record<Shape, PartySummary>): string {
  const [pert, triangular] = [spread.pert, spread.triangular].map(signOf);
  if (pert === triangular && pert !== 0) return `Cua gạch: rải số cách nào cả lô cũng ${pert < 0 ? 'lỗ' : 'lời'} trung bình`;
  if (pert * triangular < 0) return 'Cua gạch: đổi cách rải số là cả lô đổi giữa lời và lỗ';
  return 'Cua gạch: cả lô quanh mức hòa vốn, chưa nói chắc được';
}

// 9. What next
export interface Step {
  /** The picture of an earlier screen that this follows from. */
  from: 'total' | 'pay' | 'spread';
  action: string;
  because: string;
}

export function nextSteps(r: {
  lots: ByProduct<Lot>;
  pay: { paid: number; spent: number };
  ask: ByProduct<AskFirst>;
  spread: Record<Shape, PartySummary>;
  nameOf(key: NonNullable<AskFirst['first']>): string;
}): Step[] {
  const losing = PRODUCTS.filter((product) => signOf(r.lots[product].total) < 0);
  const names = inList(losing.map((product) => lower(PRODUCT_NAME[product])));
  const short = Math.round(r.pay.paid) < Math.round(r.pay.spent);
  const paidAndSpent = `Mỗi con mỗi ngày đang trả ${formatMoney(r.pay.paid)}, tốn khoảng ${formatMoney(r.pay.spent)}`;
  const first = [...new Set(PRODUCTS.flatMap((product) => r.ask[product].first ?? []))].map((key) => lower(r.nameOf(key)).replace(' thực tế', ''));
  // A batch that loses under both ways of drawing the numbers is no candidate for a trial.
  const trial = losing.includes('roe') ? (losing.includes('meat') ? null : 'cua thịt') : 'cua gạch';
  const shaky = signOf(r.spread.pert) !== signOf(r.spread.triangular) || signOf(r.spread.pert) === 0;
  return [
    {
      from: 'total',
      action: losing.length > 0 ? `Chưa mở lô ${names} với giá và chi phí hiện tại` : 'Giữ lô nhỏ cho tới khi có số thật',
      because:
        losing.length > 0
          ? `Chưa chia tiền, ${losing.map((product) => `mỗi lô ${lower(PRODUCT_NAME[product])} đã lỗ trung bình ${money(-r.lots[product].total.mean)}`).join(', ')}`
          : 'Cả lô chưa lỗ trung bình, nhưng đó là theo giả định',
    },
    {
      from: 'pay',
      action: short ? 'Tính lại mức trả người nuôi trước khi ký với trại' : 'Giữ mức trả người nuôi, đo lại chi phí tại trại',
      because: short ? `${paidAndSpent}. Trả thêm thì nhà đầu tư chịu` : paidAndSpent,
    },
    {
      from: 'spread',
      action: `${first.length > 0 ? `Hỏi trại thật ${inList(first)}` : 'Xin số thật từ trại'}${trial ? `, rồi thử một lô ${trial} nhỏ` : ' trước khi thử lô nào'}`,
      because: shaky ? 'Cua gạch đang quanh mức hòa vốn, cần số thật mới biết lời hay lỗ' : 'Chưa có lô thật nào để so với mô phỏng',
    },
  ];
}
