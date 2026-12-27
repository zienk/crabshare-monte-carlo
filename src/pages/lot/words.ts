// The sentences of this page, and the rules for when they may stand.
import type { Driver } from '../../engine/analysis';
import type { Scenario } from '../../engine/types';
import { formatMoney, formatNumber } from '../../ui';
import { about, countInWords } from '../shared';

export const asSentence = (text: string): string => text.replace(/^./, (first) => first.toLocaleUpperCase('vi'));

/** Three digits, rounded up: a break-even amount that is shown must itself be enough. */
export function enough(amount: number): number {
  if (amount <= 0) return 0;
  const step = 10 ** (Math.floor(Math.log10(amount)) - 2);
  return about(Math.ceil(amount / step - 1e-9) * step);
}

/** Which of the farmer's own two costs are in the result and which are not filled in yet, by name. */
export function ownCosts({ labourPerCrabDay, equipmentPerCrabDay }: Pick<Scenario, 'labourPerCrabDay' | 'equipmentPerCrabDay'>) {
  const names = (counted: boolean): string | null => {
    const parts = [];
    if ((labourPerCrabDay !== null) === counted) parts.push('công');
    if ((equipmentPerCrabDay !== null) === counted) parts.push('máy móc');
    return parts.length > 0 ? `tiền ${parts.join(' và ')}` : null;
  };
  return { counted: names(true), missing: names(false) };
}

export const shortageNote = (crabs: number): string => `khi thiếu, trung bình thiếu ${formatNumber(crabs)} con`;

const USUAL_MARKER = -2_000_000;

/** `values` are the 100 boxes of the rack, from worst to best. */
export function defaultMarker(values: number[]): number {
  if (values[0] <= USUAL_MARKER && USUAL_MARKER <= values[values.length - 1]) return USUAL_MARKER;
  return Number(values[Math.floor(values.length / 10)].toPrecision(1));
}

export function markerSentence(marker: number): string {
  if (marker === 0) return 'Khả năng bị lỗ';
  return marker < 0 ? `Khả năng mất hơn ${formatMoney(-marker)}` : `Khả năng nhận dưới ${formatMoney(marker)}`;
}

const RARE_PCT = 10;
const NEARLY_ALWAYS = 0.95;

/** Why a rare event can stand low among the `drivers` of a chart although it ruins a batch. Null when this run does not show that. */
export function driverNote(drivers: Driver[], massDeathPct: number): string | null {
  const place = drivers.findIndex(({ key }) => key === 'massDeath');
  if (place <= 0) return null;
  const { constant, lossLow, lossHigh } = drivers[place];
  if (constant || massDeathPct > RARE_PCT || lossHigh < NEARLY_ALWAYS || lossLow >= NEARLY_ALWAYS) return null;
  return 'Chết hàng loạt hiếm khi xảy ra nên có thể đứng thấp, nhưng đã xảy ra thì gần như chắc chắn lỗ.';
}

const NEARLY_ALL = 0.9;

/**
 * Nearly every batch loses, or nearly none does, at every level of every input: all dots of a chart of loss counts would
 * lie on one another. Says what holds at each level; null when a chart has something to show.
 */
export function sameForAll(drivers: Driver[]): string | null {
  const shares = drivers.flatMap(({ constant, lossLow, lossHigh }) => (constant ? [] : [lossLow, lossHigh]));
  if (shares.length === 0) return null;
  const least = Math.min(...shares);
  const most = Math.max(...shares);
  if (most === 0) return 'Dù từng yếu tố cao hay thấp, không lô nào lỗ.';
  if (most <= 1 - NEARLY_ALL) return `Dù từng yếu tố cao hay thấp, nhiều nhất ${countInWords(most)} lỗ.`;
  if (least >= NEARLY_ALL) return `Dù từng yếu tố cao hay thấp, ít nhất ${countInWords(least)} vẫn lỗ.`;
  return null;
}

const EVENTS: Driver['key'][] = ['massDeath', 'buyerDefault'];

/** Which way a number moves the party's money. */
export function direction({ key, rho }: Driver): string {
  const way = rho < 0 ? 'giảm' : 'tăng';
  return EVENTS.includes(key) ? `xảy ra thì ${way}` : `càng cao càng ${way}`;
}
