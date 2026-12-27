import type { QuarterPrice } from '../../engine/levels';
import type { LotResult } from '../../engine/analysis';
import { formatMoney, formatNumber } from '../../ui';
import { about, countInWords } from '../shared';
import { quarterSentences } from './conclusions';
import { lineOf } from './marks';
import { Words } from './Part';

export interface QuarterResult extends QuarterPrice {
  total: LotResult['total'];
}

const COLUMNS = '@min-[720px]:grid-cols-[96px_216px_minmax(0,1fr)_110px_156px]';

/** The same batch sold at the prices of each quarter that was found. */
export function Quarters({ results }: { results: QuarterResult[] }) {
  const at = lineOf([0, ...results.map(({ total }) => total.mean)]);
  return (
    <>
      <Words sentences={quarterSentences(results)} />
      <div className={`mt-4 hidden gap-x-6 border-b border-edge pb-2 text-small font-medium text-muted @min-[720px]:grid ${COLUMNS}`} aria-hidden>
        <span>Bán vào quý</span>
        <span>Giá thường gặp, đ/kg</span>
        <span>Cả lô trung bình</span>
        <span />
        <span className="text-right">Lô bị lỗ</span>
      </div>
      <ul className="mt-4 divide-y divide-hairline border-b border-hairline tabular-nums @min-[720px]:mt-0">
        {results.map(({ quarter, range, total }) => {
          const [from, to] = [at(Math.min(0, total.mean)), at(Math.max(0, total.mean))];
          return (
            <li key={quarter} className={`grid grid-cols-[auto_1fr] items-center gap-x-6 gap-y-1 py-2.5 ${COLUMNS}`}>
              <h4 className="font-medium whitespace-nowrap">Quý {quarter}</h4>
              <p className="text-right whitespace-nowrap @min-[720px]:text-left">
                {formatNumber(range.mode)}{' '}
                <span className="text-small text-muted">
                  ({formatNumber(range.low / 1000)}–{formatNumber(range.high / 1000)} nghìn)
                </span>
              </p>
              <div className="relative col-span-2 h-4 @min-[720px]:col-span-1" aria-hidden>
                <div className={`absolute top-0 h-4 rounded-box ${total.mean < 0 ? 'bg-loss' : 'bg-gain'}`} style={{ left: `${from}%`, width: `${to - from}%` }} />
                <div className="absolute -top-1 h-6 w-px bg-ink" style={{ left: `${at(0)}%` }} />
              </div>
              <p className="font-semibold @min-[720px]:text-right">{formatMoney(about(total.mean), { sign: true })}</p>
              <p className="text-right whitespace-nowrap">{countInWords(total.loss)}</p>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 max-w-[92ch] text-small text-muted">
        Chỉ đổi giá bán, mọi số khác giữ nguyên. Giá mua cua cũng giữ nguyên vì chưa tìm đủ giá mua theo quý. Ngoài đời giá mua dịp Tết thường tăng
        theo, nên quý đắt có thể không lời nhiều như ở đây. Mỗi quý chỉ có từ một đến sáu lần ghi nhận giá.
      </p>
    </>
  );
}
