import type { ReactNode } from 'react';
import type { LotResult } from '../../engine/analysis';
import type { Scenario } from '../../engine/types';
import type { Need } from '../../engine/viability';
import { formatNumber } from '../../ui';
import { uncountedNote } from '../shared';
import { needsSentence, neededText, roughNumber } from './conclusions';
import { lineOf } from './marks';
import { Words } from './Part';

/** What each number is, and who gains and who pays when it moves the right way (spec 3.6 and 3.7). */
const NEEDS: Record<Need['key'], { name: string; unit: string; who: string }> = {
  sellPrice: {
    name: 'Giá bán',
    unit: 'đ/kg',
    who: 'Bán giá cao hơn thì người mua trả thêm. Nhà đầu tư được phần lớn, người nuôi và CrabShare được một ít.',
  },
  buyPrice: {
    name: 'Giá mua cua',
    unit: 'đ/kg',
    who: 'Mua rẻ hơn thì người bán cua thu ít đi. Nhà đầu tư được phần lớn, vì bỏ vốn ít hơn.',
  },
  survivalPct: {
    name: 'Tỷ lệ sống',
    unit: '%',
    who: 'Cua sống nhiều hơn thì nhà đầu tư được phần lớn. Người nuôi phải chăm kỹ hơn mà chưa chắc được thêm, xem “Quy tắc có khuyến khích nuôi tốt không?” ở trên.',
  },
  runningCost: {
    name: 'Chi phí nuôi',
    unit: 'đ/con/ngày',
    who: 'Tiền thức ăn và điện nước thực tế. Nuôi đỡ tốn hơn thì người nuôi được gần hết, vì tiền nhận theo quy tắc không đổi.',
  },
};

/** The range that is entered for a number, on which the levels stand. */
function rangeOf(s: Scenario, key: Need['key']): [number, number] {
  if (key !== 'runningCost') return [s.inputs[key].low, s.inputs[key].high];
  const { feedActual, utilActual } = s.inputs;
  return [feedActual.low + utilActual.low, feedActual.high + utilActual.high];
}

const COLUMNS = '@min-[720px]:grid-cols-[180px_80px_90px_minmax(0,1fr)_236px]';
const HEADS = ['Thường gặp', 'Trung bình', 'Cần đạt'] as const;

/** Part 3, second half: how far one number alone must go for the whole batch to break even. */
export function Needs({ scenario, needs, total }: { scenario: Scenario; needs: Need[]; total: LotResult['total'] }) {
  return (
    <>
      <Words sentences={[needsSentence(total)]} />
      <div className={`mt-4 hidden gap-x-6 border-b border-edge pb-2 text-small font-medium text-muted @min-[720px]:grid ${COLUMNS}`} aria-hidden>
        <span>Chỉ đổi một số</span>
        <span className="text-right">{HEADS[0]}</span>
        <span className="text-right">{HEADS[1]}</span>
        <span>Khoảng đang nhập</span>
        <span className="text-right">{HEADS[2]}</span>
      </div>
      <ul className="mt-4 divide-y divide-hairline border-b border-hairline tabular-nums @min-[720px]:mt-0">
        {needs.map((need) => {
          const { name, unit, who } = NEEDS[need.key];
          return (
            <li key={need.key} className="py-4">
              <div className={`grid items-baseline gap-x-6 gap-y-1 ${COLUMNS}`}>
                <h4 className="font-medium">
                  {name} <span className="text-small font-normal text-muted">{unit}</span>
                </h4>
                <Figure name={HEADS[0]}>{formatNumber(need.current, 2)}</Figure>
                <Figure name={HEADS[1]}>{roughNumber(need.average)}</Figure>
                <div className="hidden self-start @min-[720px]:block">
                  <Levels range={rangeOf(scenario, need.key)} average={need.average} needed={need.needed} />
                </div>
                <Figure name={HEADS[2]}>
                  <span className="font-semibold">{neededText(need, total.mean)}</span>
                </Figure>
              </div>
              <p className="mt-1 text-small text-muted">{who}</p>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 max-w-[92ch] text-small text-muted">
        <span className="hidden @min-[720px]:inline">
          Vạch xám là từ mức thấp tới mức cao đang nhập, vòng tròn là mức trung bình, vạch đứng là mức cần đạt.{' '}
        </span>
        Mức trung bình tính trên cả khoảng thấp đến cao, nên có thể khác mức thường gặp. {uncountedNote(scenario)}
      </p>
    </>
  );
}

/** A number with its name beside it, which on wide screens stands at the head of the column instead. */
const Figure = ({ name, children }: { name: string; children: ReactNode }) => (
  <p className="flex justify-between gap-4 text-right @min-[720px]:block">
    <span className="text-muted @min-[720px]:sr-only">{name} </span>
    <span>{children}</span>
  </p>
);

function Levels({ range: [low, high], average, needed }: { range: [number, number]; average: number; needed: number | null }) {
  const at = lineOf([low, high, average, ...(needed === null ? [] : [needed])]);
  return (
    <div className="relative mx-2 h-6" aria-hidden>
      <div className="absolute top-[9px] h-1.5 min-w-1.5 rounded-full bg-hairline" style={{ left: `${at(low)}%`, width: `${at(high) - at(low)}%` }} />
      {needed !== null && <div className="absolute top-0.5 h-5 w-0.5 -translate-x-1/2 bg-ink" style={{ left: `${at(needed)}%` }} />}
      <div className="absolute top-[7px] size-2.5 -translate-x-1/2 rounded-full border-2 border-ink bg-white" style={{ left: `${at(average)}%` }} />
    </div>
  );
}
