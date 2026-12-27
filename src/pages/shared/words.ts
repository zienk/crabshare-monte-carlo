// The words every page uses for the same thing.
import type { DriverLabel } from '../../charts';
import { INPUT_META } from '../../engine/defaults';
import type { Party } from '../../engine/simulate';
import { UNCERTAIN_KEYS, type ProductId, type Scenario } from '../../engine/types';
import type { Verdict } from '../../engine/viability';
import { formatMoney, formatPer100 } from '../../ui';

export const PARTY_NAME: Record<Party, string> = { investor: 'Nhà đầu tư', farmer: 'Người nuôi', platform: 'CrabShare' };

export const PRODUCT_NAME: Record<ProductId, string> = { meat: 'Cua thịt', roe: 'Cua gạch' };

export const VERDICT_NAME: Record<Verdict, string> = {
  ok: 'Ổn',
  shaky: 'Bấp bênh',
  bad: 'Không ổn',
  unclear: 'Chưa đủ rõ',
  missing: 'Chưa đủ số để kết luận',
};

/** The main line of a result: "54 trên 100 lô bị lỗ". `share` runs from 0 to 1. */
export function lossSentence(share: number): string {
  const count = formatPer100(share).replace('>', 'Hơn ').replace('<', 'Chưa tới ');
  return `${count} trên 100 lô bị lỗ`;
}

/** The same count inside a sentence: "hơn 99 trên 100 lô". */
export const countInWords = (share: number): string =>
  `${formatPer100(share).replace('>', 'hơn ').replace('<', 'chưa tới ')} trên 100 lô`;

/** An amount with loss or gain said in words: "lỗ 5,96 triệu". */
export function amountInWords(amount: number): string {
  const whole = Math.round(amount);
  if (whole === 0) return 'hòa vốn';
  return `${whole < 0 ? 'lỗ' : 'lời'} ${formatMoney(Math.abs(whole))}`;
}

/** Three digits, as `formatMoney` already does from a million up: the rest is noise of the random runs. */
export const about = (amount: number): number => Number(amount.toPrecision(3));

/** A result in words with three digits. */
export const roughly = (amount: number): string => amountInWords(about(amount));

export const toneOf = (amount: number): 'loss' | 'gain' | undefined => (amount < 0 ? 'loss' : amount > 0 ? 'gain' : undefined);

/** "a, b và c" */
export const inList = (items: string[]): string => (items.length < 2 ? items.join() : `${items.slice(0, -1).join(', ')} và ${items.at(-1)}`);

/** Costs that are left blank make a party look better than it is, so every page of results names them. Null when all are counted. */
export function uncountedNote(s: Pick<Scenario, 'platformCostPerBatch' | 'labourPerCrabDay' | 'equipmentPerCrabDay'>): string | null {
  const blank = [];
  if (s.platformCostPerBatch === null) blank.push('chi phí vận hành của CrabShare');
  if (s.labourPerCrabDay === null) blank.push('tiền công của người nuôi');
  if (s.equipmentPerCrabDay === null) blank.push('tiền máy móc của người nuôi');
  return blank.length > 0 ? `Chưa trừ ${inList(blank)}.` : null;
}

/** Names for DriverChart. */
export function driverLabels(product: ProductId): Record<string, DriverLabel> {
  const event = { low: 'không xảy ra', high: 'có xảy ra' };
  return {
    ...Object.fromEntries(UNCERTAIN_KEYS.map((key) => [key, { name: INPUT_META[product][key].label }])),
    massDeath: { name: 'Chết hàng loạt', ...event },
    buyerDefault: { name: 'Người đặt trước bỏ cọc', ...event },
  };
}
