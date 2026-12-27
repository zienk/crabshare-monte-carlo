import type { DayEvent } from '../../charts';
import { FIRST_PAY_MOST, type TimelineResult, type Track, type View } from '../../engine/timeline';
import type { BatchInputs, Scenario } from '../../engine/types';
import { formatMoney, formatNumber } from '../../ui';
import { about, countInWords, roughly, uncountedNote } from '../shared';

export const VIEW_NAME: Record<View, string> = { total: 'Cả lô', farmer: 'Người nuôi', investor: 'Nhà đầu tư' };

export const AXIS_NAME: Record<View, string> = {
  total: 'Tiền đã thu trừ tiền đã chi của cả lô',
  farmer: 'Tiền đã nhận trừ chi phí của người nuôi',
  investor: 'Tiền của nhà đầu tư trong lô',
};

const capital = (text: string) => text.charAt(0).toLocaleUpperCase('vi') + text.slice(1);
const day = (value: number) => formatNumber(Math.round(value));

/** What the balances on the chart count, where the large line counts something else or leaves a cost out. */
export function chartNote(view: View, scenario: Scenario): string {
  const uncounted = uncountedNote(scenario);
  const own = scenario.labourPerCrabDay !== null || scenario.equipmentPerCrabDay !== null;
  const counts =
    view === 'investor'
      ? 'Vốn góp được trừ ngay từ ngày đầu và chỉ trở lại lúc quyết toán.'
      : !own
        ? ''
        : view === 'farmer'
          ? 'Các đường đã trừ cả công và máy móc. Câu lớn phía trên chỉ tính tiền mặt.'
          : 'Tiền đã chi gồm cả công và máy móc của người nuôi.';
  return [counts, uncounted].filter(Boolean).join(' ');
}

/** The one large line for each party, and what stands under it. */
export function headline(view: View, { facts, runs }: Pick<TimelineResult, 'facts' | 'runs'>): { title: string; lead: string } {
  const { deepest, firstMoneyDay, lockedDays, farmerShort } = facts;
  if (view === 'total') {
    const title = `Một lô phải bỏ ra ${formatMoney(about(-deepest.p50))} trước khi có tiền bán cua`;
    const base = `Mức giữa của ${formatNumber(runs)} lô.`;
    if (!firstMoneyDay) return { title, lead: `${base} Không lô nào bán được cua.` };
    return {
      title,
      lead: `${base} Trong các lô bán được cua, tiền đầu tiên về vào khoảng ngày ${day(firstMoneyDay.p50)}. 90 trên 100 lô có tiền về từ ngày ${day(firstMoneyDay.p5)} đến ngày ${day(firstMoneyDay.p95)}.`,
    };
  }
  if (view === 'investor')
    return {
      title: `Vốn của nhà đầu tư nằm trong lô khoảng ${day(lockedDays.p50)} ngày`,
      lead: `Tính từ ngày thả cua tới ngày quyết toán. 90 trên 100 lô mất từ ${day(lockedDays.p5)} đến ${day(lockedDays.p95)} ngày. Chưa tính 7 đến 14 ngày góp vốn trước đó và 7 đến 14 ngày chờ người mua phản hồi trước khi quyết toán.`,
    };
  const counted = 'Chỉ tính tiền mặt: thức ăn, điện nước và phần mua cua vượt dự toán, chưa tính công và máy móc.';
  if (farmerShort.day === null || farmerShort.share < 0.005)
    return { title: 'Người nuôi đủ tiền mặt cho tới ngày quyết toán', lead: counted };
  const most = `${formatNumber(100 * FIRST_PAY_MOST)}%`;
  return {
    title: `${capital(countInWords(farmerShort.share))}, người nuôi hết tiền mặt trước ngày quyết toán`,
    lead: [
      counted,
      `Thường hết từ khoảng ngày ${day(farmerShort.day)}, và ${countInWords(farmerShort.beforeMidPay)} hết ngay cả trước khi nhận đợt 2.`,
      // The two payments together stay the same, so a larger first one mostly moves the shortage to a later day.
      `Chuyển ${most} ngay ở đợt 1 thay vì 50% thì tính cả vụ vẫn còn ${countInWords(farmerShort.withLargerFirst)}: tổng tiền trả không đổi, chỉ trả sớm hơn.`,
    ].join(' '),
  };
}

/** Names over the chart, the most telling date first. */
export function datesOf(track: Track): DayEvent[] {
  const dates: DayEvent[] = [];
  if (track.harvestDay !== null) dates.push({ day: track.harvestDay, name: 'Thu hoạch' });
  dates.push({ day: track.endDay, name: track.harvestDay !== null ? 'Quyết toán' : track.sold[track.endDay] > 0 ? 'Bán sớm' : 'Chết hết' });
  if (track.midPayDay !== null) dates.push({ day: track.midPayDay, name: 'Đợt 2' });
  return dates;
}

/** The day on which a mass death shows for the first time, or null. */
export function deathDay(track: Track, inputs: BatchInputs): number | null {
  if (!inputs.massDeath) return null;
  const at = Math.ceil(inputs.massDeathAt * inputs.days);
  return at <= track.endDay && at < (track.harvestDay ?? Infinity) ? at : null;
}

/** What happens on one day of one batch. */
export function dayStory(track: Track, inputs: BatchInputs, at: number): string {
  const now = Math.min(at, track.endDay);
  const crabs = (n: number) => `${formatNumber(n)} con`;
  const { growing, waiting, sold, dead, received, total } = track;
  const alive = growing[now] + waiting[now] + sold[now];
  if (now === track.endDay) {
    const ended = at > now ? `Lô này xong từ ngày ${now}` : track.harvestDay !== null ? 'Bán xong và quyết toán' : sold[now] > 0 ? 'Bán sớm cả lô' : 'Cua đã chết hết';
    return `${ended}. Bán được ${crabs(sold[now])}, cả lô ${roughly(total[now])}.`;
  }
  if (now === 0) return `Thả ${crabs(alive)}, trả ${formatMoney(track.spent[0])} tiền cua. Người nuôi nhận đợt 1 để lo thức ăn và điện nước.`;
  if (now === deathDay(track, inputs)) return `Chết hàng loạt: chỉ trong ngày này mất ${crabs(dead[now] - dead[now - 1])}, còn ${crabs(alive)}.`;
  if (now === track.harvestDay) {
    // A mass death on the last farming day is only seen at harvest.
    const lost = inputs.massDeath && Math.ceil(inputs.massDeathAt * inputs.days) === now ? `Chết hàng loạt ngay ngày cuối, mất ${crabs(dead[now] - dead[now - 1])}. ` : '';
    if (sold[now] > 0) return `${lost}Thu hoạch ${crabs(alive)}, giao ${crabs(sold[now])} cho người đặt trước và thu ${formatMoney(received[now])}.`;
    return received[now] > 0
      ? `${lost}Thu hoạch ${crabs(alive)}. Người đặt trước bỏ đơn, lô giữ ${formatMoney(received[now])} tiền cọc.`
      : `${lost}Thu hoạch ${crabs(alive)}, chưa bán được con nào.`;
  }
  if (track.harvestDay !== null && now > track.harvestDay && waiting[now] === 0) return `Đã bán hết ${crabs(sold[now])}, chờ quyết toán.`;
  if (waiting[now] > 0) return `Đang bán: còn ${crabs(waiting[now])} trong hộp, vẫn phải cho ăn và chạy nước.`;
  if (now === track.midPayDay) return `Giữa vụ: người nuôi nhận đợt 2. Còn ${crabs(alive)}.`;
  return `Đang nuôi: còn ${crabs(alive)}, đã chết ${crabs(dead[now])}.`;
}
