import { scaleLinear, scalePoint } from 'd3-scale';
import { formatNumber } from '../ui/format';
import { HaloText, LineKey, ReferenceLine, TooltipRows, XAxis, YAxis, type Plot } from './axes';
import { ChartBox } from './ChartBox';
import { onPoint, textWidth, useCursor, useFonts, useWidth, type ChartScale } from './hooks';
import { GREY, INK, TEXT } from './theme';

export interface LinePoint {
  x: number | string;
  y: number;
  /** Ends of the band at this point, e.g. the margin of error. Give both or none. */
  low?: number;
  high?: number;
}

export interface LineSeries {
  key: string;
  /** Written at the end of the line when there are two series. */
  label: string;
  points: LinePoint[];
  /** "grey" for set A, "ink" (default) for set B and for parties. */
  tone?: 'ink' | 'grey';
  /** Defaults to solid for the investor or a single line; use "long" for the farmer. */
  dash?: 'solid' | 'long';
}

export interface LineChartProps extends ChartScale {
  /** One or two series over the same x values. */
  series: LineSeries[];
  xLabel: string;
  yLabel: string;
  formatX?(x: number | string): string;
  /** Numbers on the axis and in the tooltip. */
  formatY?(y: number): string;
  /** Numbers in the tooltip only, when they need more detail or a unit. */
  formatValue?(y: number): string;
  /** Fixed ends of the y axis; without it the axis fits the data. */
  yDomain?: [number, number];
  /**
   * A named line, e.g. { axis: 'x', value: 2, label: 'Đang dùng', valueText: '2%' }. The name is
   * followed by `valueText`, or by the value in the format of its axis.
   */
  reference?: { axis: 'x' | 'y'; value: number | string; label: string; valueText?: string };
}

const LONG_DASH = '10 5';
/** Room for the short line in front of a name, needed when both lines end at the same place. */
const KEY = 22;
const plain = (value: number | string) => (typeof value === 'number' ? formatNumber(value, 2) : value);

export function LineChart({
  series,
  xLabel,
  yLabel,
  formatX = plain,
  formatY = plain,
  formatValue = formatY,
  yDomain,
  reference,
  scale = 1,
}: LineChartProps) {
  const [boxRef, width] = useWidth<HTMLDivElement>(scale);
  useFonts();
  const xs = series[0]?.points.map((point) => point.x) ?? [];
  const cursor = useCursor(xs.length);

  const narrow = width < 480;
  const height = narrow ? 280 : 320;
  const named = series.length > 1;

  const y = scaleLinear();
  if (yDomain) y.domain(yDomain);
  else {
    const all = series.flatMap(({ points }) => points.flatMap((point) => [point.y, point.low ?? point.y, point.high ?? point.y]));
    if (reference?.axis === 'y') all.push(Number(reference.value));
    const finite = all.filter(Number.isFinite);
    const [low, high] = finite.length ? [Math.min(...finite), Math.max(...finite)] : [0, 1];
    const room = high > low ? 0 : Math.abs(high) * 0.1 || 1;
    y.domain([low - room, high + room]).nice(5);
  }
  const yTicks = y.ticks(5);
  const nameWidth = Math.ceil(Math.max(0, ...series.map((s) => textWidth(s.label, 500)))) + KEY;
  const plot: Plot = {
    left: Math.ceil(Math.max(0, ...yTicks.map((tick) => textWidth(formatY(tick))))) + 10,
    right: width - (named && !narrow ? nameWidth + 14 : Math.max(10, Math.ceil(textWidth(formatX(xs.at(-1) ?? '')) / 2) - 6)),
    top: reference ? 54 : 34,
    bottom: height - 48,
  };
  y.range([plot.bottom, plot.top]);

  const numeric = xs.every((x) => typeof x === 'number');
  const linear = scaleLinear([Math.min(...(xs as number[])), Math.max(...(xs as number[]))], [plot.left + 8, plot.right - 8]);
  const steps = scalePoint(xs.map(String), [plot.left + 16, plot.right - 16]);
  const x = (value: number | string) => (numeric ? linear(Number(value)) : (steps(String(value)) ?? plot.left));
  const xTicks = (numeric ? linear.ticks(Math.max(2, Math.min(xs.length <= 12 ? xs.length : 8, Math.floor((plot.right - plot.left) / 56)))) : xs).map((value) => ({
    x: x(value),
    text: formatX(value),
  }));

  const drawn = series.map((s, i) => ({
    ...s,
    stroke: s.tone === 'grey' ? GREY : INK,
    dash: (s.dash ?? (i === 1 && s.tone === series[0].tone ? 'long' : 'solid')) === 'long' ? LONG_DASH : undefined,
    path: s.points.map((point, k) => `${k ? 'L' : 'M'}${x(point.x)} ${y(point.y)}`).join(''),
  }));
  const at = cursor.index;
  const nameY = endNames(
    drawn.map((s) => s.points.map((point) => ({ x: x(point.x), y: y(point.y) }))),
    narrow ? plot.right - nameWidth - 6 : null,
    plot,
  );

  const referenceText =
    reference &&
    `${reference.label}: ${reference.valueText ?? (reference.axis === 'x' ? formatX(reference.value) : formatY(Number(reference.value)))}`;
  const summary =
    `${yLabel} theo ${xLabel.toLocaleLowerCase('vi')}. ` +
    series
      .filter((s) => s.points.length > 0)
      .map((s) => {
        const [first, last] = [s.points[0], s.points.at(-1)!];
        return `${s.label}: ${formatValue(first.y)} tại ${formatX(first.x)}, ${formatValue(last.y)} tại ${formatX(last.x)}.`;
      })
      .join(' ') +
    (referenceText ? ` ${referenceText}.` : '');

  return (
    <ChartBox
      boxRef={boxRef}
      scale={scale}
      width={width}
      height={height}
      empty={xs.length === 0}
      label={summary}
      keys={cursor.keys}
      onLeave={() => cursor.setIndex(null)}
      tooltip={
        at === null
          ? undefined
          : {
              x: x(xs[at]),
              y: plot.top,
              spoken: `${xLabel} ${formatX(xs[at])}: ` + series.map((s) => `${s.label} ${formatValue(s.points[at].y)}`).join(', '),
              content: (
                <TooltipRows
                  title={`${xLabel}: ${formatX(xs[at])}`}
                  rows={drawn.map((s) => {
                    const { y: value, low, high } = s.points[at];
                    const detail = low !== undefined && high !== undefined ? `từ ${formatValue(low)} đến ${formatValue(high)}` : undefined;
                    return { key: s.key, mark: <LineKey stroke={s.stroke} dash={s.dash} />, value: formatValue(value), name: s.label, detail };
                  })}
                />
              ),
            }
      }
    >
      <YAxis plot={plot} label={yLabel} ticks={yTicks} y={y} format={formatY} />
      <XAxis plot={plot} label={xLabel} ticks={xTicks} />
      {y.domain()[0] < 0 && y.domain()[1] > 0 && <line x1={plot.left} x2={plot.right} y1={y(0)} y2={y(0)} stroke={INK} />}
      {drawn.map((s) => {
        const band = s.points.filter((point) => point.low !== undefined && point.high !== undefined);
        if (band.length < 2) return null;
        const edge = [...band.map((p) => `${x(p.x)} ${y(p.high!)}`), ...band.toReversed().map((p) => `${x(p.x)} ${y(p.low!)}`)];
        return <path key={s.key} d={`M${edge.join('L')}Z`} fill={s.stroke} fillOpacity={0.12} />;
      })}
      {reference && (
        <ReferenceLine
          plot={plot}
          axis={reference.axis}
          at={reference.axis === 'x' ? x(reference.value) : y(Number(reference.value))}
          text={referenceText!}
        />
      )}
      {at !== null && <line data-screen-only x1={x(xs[at])} x2={x(xs[at])} y1={plot.top} y2={plot.bottom} stroke={INK} strokeOpacity={0.35} />}
      {drawn.map((s) => (
        <path key={s.key} d={s.path} fill="none" stroke={s.stroke} strokeWidth={2} strokeLinejoin="round" strokeLinecap={s.dash ? 'butt' : 'round'} strokeDasharray={s.dash} />
      ))}
      {drawn.map((s) =>
        s.points.map((point, k) =>
          xs.length <= 12 || k === at ? (
            <circle key={s.key + k} cx={x(point.x)} cy={y(point.y)} r={k === at ? 6 : 5} fill={s.stroke} stroke="#fff" strokeWidth={2} />
          ) : null,
        ),
      )}
      {named &&
        drawn.map((s, i) => {
          const x0 = narrow ? plot.right - nameWidth : plot.right + 6;
          return (
            <g key={s.key}>
              <line x1={x0} x2={x0 + KEY - 6} y1={nameY[i] - 4.5} y2={nameY[i] - 4.5} stroke={s.stroke} strokeWidth={2} strokeDasharray={s.dash && '6 3'} />
              <HaloText x={x0 + KEY} y={nameY[i]} weight={500}>
                {s.label}
              </HaloText>
            </g>
          );
        })}
      <rect
        data-screen-only
        x={plot.left}
        y={plot.top}
        width={Math.max(0, plot.right - plot.left)}
        height={plot.bottom - plot.top}
        fill="transparent"
        {...onPoint((target) => {
          const near = xs.reduce<number>((best, value, k) => (Math.abs(x(value) - target) < Math.abs(x(xs[best]) - target) ? k : best), 0);
          cursor.setIndex(xs.length ? near : null);
        })}
      />
    </ChartBox>
  );
}

type Place = { x: number; y: number };

/**
 * Baselines of the names at the line ends. With room at the right they stand beside the
 * ends. On narrow screens they start at `from` and stand clear above the upper line and below the lower one.
 */
function endNames(lines: Place[][], from: number | null, plot: Plot): number[] {
  if (lines.length < 2 || lines.some((line) => line.length === 0)) return lines.map((line) => line.at(-1)?.y ?? 0);
  const ends = lines.map((line) => line[line.length - 1].y);
  // Lines that end together keep the order they had before they met.
  const parted = lines[0].findLastIndex((point, i) => Math.abs(point.y - lines[1][i].y) > 0.5);
  const upper = parted >= 0 && lines[0][parted].y > lines[1][parted].y ? 1 : 0;
  const lower = 1 - upper;
  const at = [...ends];

  if (from === null) {
    const missing = Math.max(0, 18 - (ends[lower] - ends[upper])) / 2;
    const shift = Math.min(0, plot.bottom - (ends[lower] + missing));
    at[upper] = ends[upper] - missing + shift + 4.5;
    at[lower] = ends[lower] + missing + shift + 4.5;
    return at;
  }

  const reach = (line: Place[]) => {
    const inside = line.filter((point) => point.x >= from).map((point) => point.y);
    const next = line.findIndex((point) => point.x >= from);
    if (next > 0) {
      const [a, b] = [line[next - 1], line[next]];
      inside.push(a.y + ((b.y - a.y) * (from - a.x)) / (b.x - a.x));
    }
    return { top: Math.min(...inside), bottom: Math.max(...inside) };
  };
  const [above, below] = [reach(lines[upper]), reach(lines[lower])];
  at[upper] = above.top - 12;
  if (below.bottom + 22 < plot.bottom - 4) at[lower] = below.bottom + 22;
  else if (below.top - above.bottom > 44) at[lower] = below.top - 12;
  else {
    at[lower] = above.top - 12;
    at[upper] = above.top - 30;
  }
  return at;
}
