import { ChartFrame, LineChart } from '../../charts';
import type { LotResult } from '../../engine/analysis';
import { DataTable, formatNumber } from '../../ui';
import { PRODUCT_NAME } from '../shared';
import type { ProductId } from '../../engine/types';

const Z95 = 1.96;
const count = (x: number) => formatNumber(x, 1, { fixed: true });

/** The margin of error of the last point, in batches per 100. */
export const marginOf = ({ parties }: LotResult): string => `±${count(100 * Z95 * parties.investor.se)}`;

/** The investor's loss count as batches are added, with its margin of error. */
export function Convergence({ product, lot, busy }: { product: ProductId; lot: LotResult; busy: boolean }) {
  const { convergence, parties } = lot;
  const crab = PRODUCT_NAME[product].toLocaleLowerCase('vi');
  const rows = convergence.map(({ n, loss, se }) => ({
    n,
    loss: 100 * loss,
    low: Math.max(0, 100 * (loss - Z95 * se)),
    high: Math.min(100, 100 * (loss + Z95 * se)),
  }));
  // The numbers of batches grow tenfold, not by steps, so the axis holds their logarithm.
  const exact = new Map(rows.map(({ n }) => [Math.log10(n), n]));
  const batches = (at: number | string) => {
    const x = Number(at);
    if (exact.has(x)) return formatNumber(exact.get(x)!);
    // Marks between two powers of ten stay without a number. Each needs a text of its own, here one without width.
    return Number.isInteger(x) ? formatNumber(10 ** x) : '\u200b'.repeat(Math.round(10 * x));
  };
  const final = 100 * parties.investor.loss;
  // A result that never varies has no band to give the axis a height.
  const flat = rows.every(({ low, high }) => high - low < 1);
  return (
    <ChartFrame
      title={`Kết quả ổn định dần (nhà đầu tư, ${crab})`}
      titleHidden
      fileName={`on-dinh-dan-${product}`}
      busy={busy}
      table={
        <DataTable
          caption="Số lô lỗ của nhà đầu tư trên 100 lô, sau từng số lô đã chạy"
          maxHeight={320}
          columns={[
            { key: 'n', label: 'Số lô đã chạy', render: ({ n }) => formatNumber(n) },
            { key: 'loss', label: 'Lô lỗ trên 100', numeric: true, render: ({ loss }) => count(loss) },
            { key: 'low', label: 'Từ', numeric: true, render: ({ low }) => count(low) },
            { key: 'high', label: 'Đến', numeric: true, render: ({ high }) => count(high) },
          ]}
          rows={rows}
        />
      }
    >
      <LineChart
        series={[{ key: 'loss', label: 'Số lô lỗ', points: rows.map(({ n, loss, low, high }) => ({ x: Math.log10(n), y: loss, low, high })) }]}
        xLabel="Số lô đã chạy, mỗi số ghi gấp 10 lần số trước"
        yLabel="Số lô lỗ trên 100 lô"
        formatX={batches}
        formatY={(y) => formatNumber(y, 1)}
        formatValue={count}
        yDomain={flat ? [Math.max(0, Math.floor(final) - 5), Math.min(100, Math.ceil(final) + 5)] : undefined}
        reference={{ axis: 'y', value: final, label: `Sau ${formatNumber(lot.runs)} lô`, valueText: count(final) }}
      />
    </ChartFrame>
  );
}
