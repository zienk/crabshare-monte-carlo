import { scaleLinear } from 'd3-scale';
import { formatMoney } from '../ui/format';
import { HaloText, layoutLegend, Legend, TooltipRows, XAxis, YAxis, type LegendItem, type Plot } from './axes';
import { ChartBox } from './ChartBox';
import { onPoint, textWidth, useCursor, useFonts, useWidth, type ChartScale } from './hooks';
import { formatTick, moneyUnit } from './money';
import { FAN_INNER, FAN_OUTER, INK } from './theme';

export interface FanPoint {
  month: number;
  p5: number;
  p25: number;
  p50: number;
  p75: number;
  p95: number;
}

export interface FanChartProps extends ChartScale {
  /** One point per month, amounts in đồng. */
  points: FanPoint[];
  xLabel?: string;
  /** What the amount is; the unit is added. */
  yLabel?: string;
  /** Name of the zero line. */
  zeroLabel?: string;
}

const LEGEND: LegendItem[] = [
  { text: 'Mức giữa', swatch: <rect y={5} width={22} height={2} fill={INK} /> },
  { text: '50 trên 100 kịch bản', swatch: <rect width={22} height={12} rx={2} fill={FAN_INNER} /> },
  { text: '90 trên 100 kịch bản', swatch: <rect width={22} height={12} rx={2} fill={FAN_OUTER} /> },
];

export function FanChart({ points, xLabel = 'Tháng', yLabel = 'Số dư', zeroLabel = 'Hòa vốn', scale = 1 }: FanChartProps) {
  const [boxRef, width] = useWidth<HTMLDivElement>(scale);
  useFonts();
  const cursor = useCursor(points.length);
  const narrow = width < 480;
  const legend = layoutLegend(LEGEND, width);
  const height = (narrow ? 280 : 320) + legend.height + 8;

  const all = points.flatMap((point) => [point.p5, point.p95]).filter(Number.isFinite);
  const [low, high] = [Math.min(0, ...all), Math.max(0, ...all)];
  const y = scaleLinear([low, high === low ? 1_000_000 : high], [0, 0]).nice(5);
  const unit = moneyUnit(Math.max(...y.domain().map(Math.abs)));
  const yTicks = y.ticks(5);
  const plot: Plot = {
    left: Math.ceil(Math.max(...yTicks.map((tick) => textWidth(formatTick(tick, unit))))) + 10,
    right: width - 4,
    top: 34,
    bottom: height - legend.height - 8 - 48,
  };
  y.range([plot.bottom, plot.top]);
  const months = points.map((point) => point.month);
  const x = scaleLinear(months.length > 1 ? [months[0], months[months.length - 1]] : [(months[0] ?? 1) - 1, (months[0] ?? 1) + 1], [plot.left + 8, plot.right - 8]);

  const band = (top: keyof FanPoint, bottom: keyof FanPoint) =>
    points.length < 2
      ? ''
      : `M${[...points.map((p) => `${x(p.month)} ${y(p[top])}`), ...points.toReversed().map((p) => `${x(p.month)} ${y(p[bottom])}`)].join('L')}Z`;
  const middle = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.month)} ${y(p.p50)}`).join('');

  const last = points.at(-1);
  const summary = last
    ? `${yLabel} theo ${xLabel.toLocaleLowerCase('vi')}. Đến ${xLabel.toLocaleLowerCase('vi')} ${last.month}: mức giữa ${formatMoney(last.p50)}, ` +
      `90 trên 100 kịch bản nằm từ ${formatMoney(last.p5)} đến ${formatMoney(last.p95)}.`
    : 'Chưa có kết quả';
  const at = cursor.index === null ? undefined : points[cursor.index];

  return (
    <ChartBox
      boxRef={boxRef}
      scale={scale}
      width={width}
      height={height}
      label={summary}
      keys={cursor.keys}
      onLeave={() => cursor.setIndex(null)}
      tooltip={
        at && {
          x: x(at.month),
          y: plot.top,
          spoken: `${xLabel} ${at.month}: mức giữa ${formatMoney(at.p50)}, 90 trên 100 kịch bản từ ${formatMoney(at.p5)} đến ${formatMoney(at.p95)}`,
          content: (
            <TooltipRows
              title={`${xLabel} ${at.month}`}
              rows={[
                { key: 'p95', value: formatMoney(at.p95), name: '5% tốt nhất' },
                { key: 'p75', value: formatMoney(at.p75), name: '25% tốt nhất' },
                { key: 'p50', value: formatMoney(at.p50), name: 'mức giữa' },
                { key: 'p25', value: formatMoney(at.p25), name: '25% xấu nhất' },
                { key: 'p5', value: formatMoney(at.p5), name: '5% xấu nhất' },
              ]}
            />
          ),
        }
      }
    >
      <YAxis plot={plot} label={`${yLabel}, ${unit.name}`} ticks={yTicks} y={y} format={(tick) => formatTick(tick, unit)} />
      <path d={band('p95', 'p5')} fill={FAN_OUTER} />
      <path d={band('p75', 'p25')} fill={FAN_INNER} />
      <XAxis plot={plot} label={xLabel} ticks={months.map((month) => ({ x: x(month), text: String(month) }))} />
      <line x1={plot.left} x2={plot.right} y1={y(0)} y2={y(0)} stroke={INK} />
      <HaloText x={plot.left + 6} y={y(0) - 7}>
        {zeroLabel}
      </HaloText>
      {at && <line data-screen-only x1={x(at.month)} x2={x(at.month)} y1={plot.top} y2={plot.bottom} stroke={INK} strokeOpacity={0.35} />}
      <path d={middle} fill="none" stroke={INK} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      {points.map((p) => (
        <circle key={p.month} cx={x(p.month)} cy={y(p.p50)} r={p === at ? 6 : 5} fill={INK} stroke="#fff" strokeWidth={2} />
      ))}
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
          const near = months.reduce((best, month, k) => (Math.abs(x(month) - target) < Math.abs(x(months[best]) - target) ? k : best), 0);
          cursor.setIndex(months.length ? near : null);
        })}
      />
    </ChartBox>
  );
}
