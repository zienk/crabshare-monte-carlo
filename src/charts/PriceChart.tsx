import { scaleLinear } from 'd3-scale';
import { useMemo } from 'react';
import type { PricePoint } from '../engine/levels';
import type { Range3 } from '../engine/types';
import { formatMoney } from '../ui/format';
import { layoutLegend, Legend, TooltipRows, XAxis, YAxis, type LegendItem, type Plot } from './axes';
import { ChartBox } from './ChartBox';
import { onPoint, textWidth, useCursor, useFonts, useWidth, type ChartScale } from './hooks';
import { formatMoneyRange, formatTick, moneyUnit } from './money';
import { FAN_OUTER, GREY, INK } from './theme';

export interface PriceChartProps extends ChartScale {
  points: PricePoint[];
  /** The three levels the simulation uses. */
  levels: Range3;
  /** First and last month on the axis, "2025-01". */
  from: string;
  to: string;
  yLabel: string;
}

const LEGEND: LegendItem[] = [
  { text: 'Một nơi trong một tháng, từ giá thấp tới giá cao', swatch: <path d="M11 0V12" stroke={GREY} strokeWidth={2} /> },
  { text: 'Điểm giữa', swatch: <circle cx={11} cy={6} r={4.5} fill={INK} /> },
  { text: 'Khoảng đang dùng', swatch: <rect width={22} height={12} rx={2} fill={FAN_OUTER} /> },
  { text: 'Mức thường gặp đang dùng', swatch: <rect y={5} width={22} height={2} fill={INK} /> },
];

const monthNumber = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5)) - 1;
const monthName = (n: number) => `${(n % 12) + 1}/${Math.floor(n / 12)}`;

function byMonth(points: PricePoint[]): [number, PricePoint[]][] {
  const months = new Map<number, PricePoint[]>();
  for (const point of points) {
    const month = monthNumber(point.month);
    months.set(month, [...(months.get(month) ?? []), point]);
  }
  return [...months].sort(([a], [b]) => a - b);
}

const span = ({ low, high }: PricePoint) => (low === high ? formatMoney(low) : formatMoneyRange(low, high));

/** Prices that were really paid, month by month, over the range the simulation draws from. Empty months are months without a source. */
export function PriceChart({ points, levels, from, to, yLabel, scale = 1 }: PriceChartProps) {
  const [boxRef, width] = useWidth<HTMLDivElement>(scale);
  useFonts();
  const months = useMemo(() => byMonth(points), [points]);
  const cursor = useCursor(months.length);
  const legend = layoutLegend(LEGEND, width);
  const height = (width < 480 ? 280 : 320) + legend.height + 8;

  const y = scaleLinear([0, Math.max(levels.high, ...points.map(({ high }) => high))], [0, 0]).nice(5);
  const unit = moneyUnit(y.domain()[1]);
  const yTicks = y.ticks(5);
  const plot: Plot = {
    left: Math.ceil(Math.max(...yTicks.map((tick) => textWidth(formatTick(tick, unit))))) + 10,
    right: width - 4,
    top: 34,
    bottom: height - legend.height - 8 - 48,
  };
  y.range([plot.bottom, plot.top]);
  const [first, last] = [monthNumber(from), monthNumber(to)];
  const x = scaleLinear([first - 0.5, last + 0.5], [plot.left, plot.right]);
  const slot = x(1) - x(0);
  const at = cursor.index === null ? undefined : months[cursor.index];

  return (
    <ChartBox
      boxRef={boxRef}
      scale={scale}
      width={width}
      height={height}
      empty={points.length === 0}
      label={`${yLabel} từ ${monthName(first)} đến ${monthName(last)}: ${points.length} lần ghi nhận trong ${months.length} tháng. Đang dùng thấp ${formatMoney(levels.low)}, thường gặp ${formatMoney(levels.mode)}, cao ${formatMoney(levels.high)}.`}
      keys={cursor.keys}
      onLeave={() => cursor.setIndex(null)}
      tooltip={
        at && {
          x: x(at[0]),
          y: plot.top,
          spoken: `Tháng ${monthName(at[0])}: ${at[1].map((point) => `${point.place} ${span(point)}`).join(', ')}`,
          content: <TooltipRows title={`Tháng ${monthName(at[0])}`} rows={at[1].map((point) => ({ key: point.place, value: span(point), name: point.place }))} />,
        }
      }
    >
      <rect x={plot.left} width={Math.max(0, plot.right - plot.left)} y={y(levels.high)} height={y(levels.low) - y(levels.high)} fill={FAN_OUTER} />
      <YAxis plot={plot} label={`${yLabel}, ${unit.name}`} ticks={yTicks} y={y} format={(tick) => formatTick(tick, unit)} />
      <line x1={plot.left} x2={plot.right} y1={y(levels.mode)} y2={y(levels.mode)} stroke={INK} strokeWidth={2} />
      <XAxis plot={plot} label="Tháng" ticks={Array.from({ length: last - first + 1 }, (_, i) => ({ x: x(first + i), text: monthName(first + i) }))} />
      {at && <rect data-screen-only x={x(at[0]) - slot / 2} width={slot} y={plot.top} height={plot.bottom - plot.top} fill={INK} fillOpacity={0.07} />}
      {months.map(([month, places]) => {
        const step = Math.min(9, (slot - 4) / places.length);
        return places.map((point, i) => {
          const cx = x(month) + (i - (places.length - 1) / 2) * step;
          return (
            <g key={`${month} ${point.place}`}>
              {point.low < point.high && <line x1={cx} x2={cx} y1={y(point.low)} y2={y(point.high)} stroke={GREY} strokeWidth={2} strokeLinecap="round" />}
              <circle cx={cx} cy={y((point.low + point.high) / 2)} r={4} fill={INK} stroke="#fff" strokeWidth={1.5} />
            </g>
          );
        });
      })}
      <g transform={`translate(0 ${height - legend.height})`}>
        <Legend items={legend.placed} />
      </g>
      <rect
        data-screen-only
        x={plot.left}
        y={plot.top}
        width={Math.max(0, plot.right - plot.left)}
        height={plot.bottom - plot.top}
        fill="transparent"
        {...onPoint((target) => {
          const near = months.reduce((best, [month], k) => (Math.abs(x(month) - target) < Math.abs(x(months[best][0]) - target) ? k : best), 0);
          cursor.setIndex(months.length ? near : null);
        })}
      />
    </ChartBox>
  );
}
