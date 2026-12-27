import { scaleLinear } from 'd3-scale';
import { memo, useId, useMemo, useRef, type KeyboardEvent } from 'react';
import type { Band } from '../engine/timeline';
import { formatMoney } from '../ui/format';
import { layoutLegend, Legend, TooltipRows, XAxis, YAxis, type LegendItem, type Plot } from './axes';
import { ChartBox } from './ChartBox';
import { pointIn, textWidth, useCursor, useFonts, useWidth, type ChartScale } from './hooks';
import { formatSpan, formatTick, moneyUnit } from './money';
import { FAN_INNER, FAN_OUTER, GAIN, INK, LOSS, MUTED, PATH, REFERENCE_DASH, TEXT } from './theme';
import { endBoxes, placeNames } from './trackLayout';

export interface DayEvent {
  day: number;
  name: string;
}

export interface TrackChartProps extends ChartScale {
  /** One per day from day 0, amounts in đồng. */
  bands: Band[];
  /** Running balances of single batches by day, from the worst end to the best. Each may stop earlier than the bands. */
  lines: ArrayLike<number>[];
  /** What each line stands for, e.g. "5 lô". */
  lineMeans: string;
  selected: number;
  onSelect?(line: number): void;
  /** May lie between two whole days while the chart is playing. */
  day: number;
  onDay?(day: number): void;
  /** Dates of the selected batch, the most important first: on a narrow screen the others lose their name. */
  events: DayEvent[];
  yLabel: string;
}

const NEAR = 14; // pixels between a click and the line it chooses
const STILL = 4; // pixels a pointer may slip and still be a click
const TOP = 58;

const legendOf = (lineMeans: string): LegendItem[] => [
  { text: 'Lô đang xem', swatch: <rect y={4.5} width={22} height={3} fill={INK} /> },
  { text: `Mỗi đường là ${lineMeans}`, swatch: <rect y={5.25} width={22} height={1.5} fill={PATH} /> },
  { text: '50 trên 100 lô', swatch: <rect width={22} height={12} rx={2} fill={FAN_INNER} /> },
  { text: '90 trên 100 lô', swatch: <rect width={22} height={12} rx={2} fill={FAN_OUTER} /> },
];

/** The value on a day that may lie between two whole days. */
const valueAt = (line: ArrayLike<number>, day: number): number => {
  const from = Math.min(line.length - 1, Math.floor(day));
  const to = Math.min(line.length - 1, from + 1);
  return line[from] + (line[to] - line[from]) * (day - Math.floor(day));
};

export function TrackChart({ bands, lines, lineMeans, selected, onSelect, day, onDay, events, yLabel, scale = 1 }: TrackChartProps) {
  const [boxRef, width] = useWidth<HTMLDivElement>(scale);
  useFonts();
  const cursor = useCursor(bands.length);
  const clip = `past${useId().replace(/\W/g, '')}`;
  const dragging = useRef(false);
  const press = useRef<{ x: number; y: number; moved: boolean } | null>(null);

  const lastDay = bands.length - 1;
  const narrow = width < 520;
  const legend = layoutLegend(legendOf(lineMeans), width);
  const height = (narrow ? 330 : 400) + legend.height + 8;
  const ends = useMemo(() => lines.map((line) => line[line.length - 1]), [lines]);

  const domain = useMemo(() => {
    let [low, high] = [0, 0];
    for (const { p5, p95 } of bands) [low, high] = [Math.min(low, p5), Math.max(high, p95)];
    for (const line of lines) for (let i = 0; i < line.length; i++) [low, high] = [Math.min(low, line[i]), Math.max(high, line[i])];
    return high > low ? [low, high] : [low, low + 1_000_000];
  }, [bands, lines]);
  const y = scaleLinear(domain, [0, 0]).nice(6);
  const unit = moneyUnit(Math.max(...y.domain().map(Math.abs)));
  const yTicks = y.ticks(6);
  const bottom = height - legend.height - 8 - 48;
  y.range([bottom, TOP]);
  const box = narrow ? 7 : 10;
  const column = endBoxes(ends, y, box);
  const plot: Plot = {
    left: Math.ceil(Math.max(...yTicks.map((tick) => textWidth(formatTick(tick, unit))))) + 10,
    right: width - Math.max(column.width, textWidth('Cuối cùng')) - 16,
    top: TOP,
    bottom,
  };
  const x = scaleLinear([0, Math.max(1, lastDay)], [plot.left + 4, plot.right]);
  const xTicks = x.ticks(Math.min(lastDay, 12)).filter(Number.isInteger);

  const now = Math.min(lastDay, Math.max(0, day));
  const own = lines[selected];
  const flag = `Ngày ${Math.floor(now)}`;
  const flagWidth = textWidth(flag, 600) + 16;
  const flagX = Math.min(width - flagWidth, Math.max(0, x(now) - flagWidth / 2));
  const names = placeNames(
    events.map((event) => ({ ...event, x: x(event.day), width: textWidth(event.name) })),
    plot.left,
    plot.right + 10,
  );

  const shown = cursor.index;
  const losses = ends.filter((end) => end < 0).length;
  const deepest = bands.reduce((low, band, i) => (band.p50 < bands[low].p50 ? i : low), 0);
  const summary =
    bands.length === 0
      ? 'Chưa có kết quả'
      : `${yLabel} theo từng ngày. Mức giữa thấp nhất là ${formatMoney(bands[deepest].p50)} vào ngày ${deepest}. ` +
        `Cuối cùng mức giữa là ${formatMoney(bands[lastDay].p50)}, ${losses} trên ${ends.length} lô được vẽ bị lỗ.`;

  const nearestLine = (px: number, py: number): number | null => {
    const at = x.invert(px);
    let best: number | null = null;
    let distance = NEAR;
    lines.forEach((line, i) => {
      if (at > line.length - 1 + 0.5) return;
      const away = Math.abs(y(valueAt(line, Math.max(0, at))) - py);
      if (away < distance) [best, distance] = [i, away];
    });
    return best;
  };
  // Left and right walk through the days, up and down through the batches, which lie from the worst to the best.
  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowUp: 1, ArrowDown: -1 }[event.key];
    if (!step || !onSelect) return cursor.keys.onKeyDown(event);
    event.preventDefault();
    onSelect(Math.min(lines.length - 1, Math.max(0, selected + step)));
  };
  const dayAt = (px: number) => Math.min(lastDay, Math.max(0, Math.round(x.invert(px))));

  return (
    <ChartBox
      boxRef={boxRef}
      scale={scale}
      width={width}
      height={height}
      empty={bands.length === 0}
      label={summary}
      keys={{ ...cursor.keys, onKeyDown }}
      onLeave={() => cursor.setIndex(null)}
      tooltip={
        shown === null || dragging.current
          ? undefined
          : {
              x: x(shown),
              y: plot.top,
              spoken: `Ngày ${shown}: mức giữa ${formatMoney(bands[shown].p50)}, lô đang xem ${formatMoney(valueAt(own, shown))}`,
              content: (
                <TooltipRows
                  title={`Ngày ${shown}`}
                  rows={[
                    { key: 'own', value: formatMoney(valueAt(own, shown)), name: shown >= own.length ? 'lô đang xem, đã xong' : 'lô đang xem' },
                    { key: 'p50', value: formatMoney(bands[shown].p50), name: 'mức giữa' },
                    { key: 'half', value: formatSpan(bands[shown].p25, bands[shown].p75, unit), name: '50 trên 100 lô' },
                    { key: 'most', value: formatSpan(bands[shown].p5, bands[shown].p95, unit), name: '90 trên 100 lô' },
                  ]}
                />
              ),
            }
      }
    >
      <YAxis plot={plot} label={`${yLabel}, ${unit.name}`} ticks={yTicks} y={y} format={(tick) => formatTick(tick, unit)} />
      <Backdrop bands={bands} x={x} y={y} />
      <XAxis plot={plot} label="Số ngày từ lúc thả cua" ticks={xTicks.map((tick) => ({ x: x(tick), text: String(tick) }))} />

      {events.map(({ day: at, name }) => (
        <line key={name} x1={x(at)} x2={x(at)} y1={plot.top - 8} y2={plot.bottom} stroke={MUTED} strokeOpacity={0.55} strokeDasharray={REFERENCE_DASH} />
      ))}
      {names.map(({ name, from }) => (
        <text key={name} x={from} y={plot.top - 14} fontSize={TEXT} fill={MUTED}>
          {name}
        </text>
      ))}

      <clipPath id={clip}>
        <rect x={0} y={0} width={Math.max(0, x(now))} height={height} />
      </clipPath>
      <Lines lines={lines} selected={selected} x={x} y={y} opacity={0.22} />
      <g clipPath={`url(#${clip})`}>
        <Lines lines={lines} selected={selected} x={x} y={y} opacity={0.75} />
      </g>
      <line x1={plot.left} x2={plot.right} y1={y(0)} y2={y(0)} stroke={INK} />

      {own && (
        <g fill="none" stroke={INK} strokeLinejoin="round" strokeLinecap="round">
          <path d={pathOf(own, x, y)} strokeWidth={1.5} strokeOpacity={0.3} />
          <path d={pathOf(own, x, y)} strokeWidth={5} stroke="#fff" clipPath={`url(#${clip})`} />
          <path d={pathOf(own, x, y)} strokeWidth={2.75} clipPath={`url(#${clip})`} />
        </g>
      )}

      {shown !== null && !dragging.current && (
        <line data-screen-only x1={x(shown)} x2={x(shown)} y1={plot.top} y2={plot.bottom} stroke={INK} strokeOpacity={0.35} />
      )}
      <line x1={x(now)} x2={x(now)} y1={plot.top} y2={plot.bottom + 5} stroke={INK} strokeWidth={1.5} />
      {own && <circle cx={x(Math.min(now, own.length - 1))} cy={y(valueAt(own, now))} r={5.5} fill={INK} stroke="#fff" strokeWidth={2} />}
      <rect x={flagX} y={plot.bottom + 5} width={flagWidth} height={22} rx={5} fill={INK} />
      <text x={flagX + flagWidth / 2} y={plot.bottom + 20.5} textAnchor="middle" fontSize={TEXT} fontWeight={600} fill="#fff">
        {flag}
      </text>

      {/* The results where each line stops, side by side at the height of their amount. */}
      <text x={plot.right + 14} y={plot.top - 14} fontSize={TEXT} fill={MUTED}>
        Cuối cùng
      </text>
      <g transform={`translate(${plot.right + 14} 0)`}>
        {column.boxes.map((end, i) => (
          <rect
            key={i}
            x={end.x}
            y={end.y}
            width={box}
            height={box}
            rx={2.5}
            fill={end.value < 0 ? LOSS : GAIN}
            opacity={now >= lines[i].length - 1 ? 1 : 0.22}
            stroke={i === selected ? INK : 'none'}
            strokeWidth={2}
            paintOrder="stroke"
          />
        ))}
      </g>

      <g transform={`translate(0 ${height - legend.height})`}>
        <Legend items={legend.placed} />
      </g>
      <rect
        data-screen-only
        x={plot.left}
        y={plot.top}
        width={Math.max(0, plot.right - plot.left)}
        height={plot.bottom - plot.top + 28}
        fill="transparent"
        style={{ cursor: onDay ? 'ew-resize' : undefined, touchAction: 'pan-y' }}
        onPointerDown={(event) => {
          const at = pointIn(event);
          press.current = { ...at, moved: false };
          event.currentTarget.setPointerCapture(event.pointerId);
          // A finger may be about to scroll the page: wait until it moves sideways or lets go.
          if (!onDay || event.pointerType === 'touch') return;
          dragging.current = true;
          cursor.setIndex(null);
          onDay(dayAt(at.x));
        }}
        onPointerMove={(event) => {
          const at = pointIn(event);
          const from = press.current;
          if (from) {
            const [across, down] = [Math.abs(at.x - from.x), Math.abs(at.y - from.y)];
            if (Math.max(across, down) > STILL) from.moved = true;
            if (onDay && from.moved && across > down) dragging.current = true;
          }
          if (dragging.current) onDay?.(dayAt(at.x));
          else if (bands.length > 0 && !from) cursor.setIndex(dayAt(at.x));
        }}
        onPointerUp={(event) => {
          // Only a click chooses a batch: dragging through the days keeps the one on show.
          if (press.current && !press.current.moved) {
            const at = pointIn(event);
            const line = nearestLine(at.x, at.y);
            if (line !== null) onSelect?.(line);
            onDay?.(dayAt(at.x));
          }
          press.current = null;
          dragging.current = false;
        }}
        onPointerCancel={() => {
          press.current = null;
          dragging.current = false;
        }}
      />
    </ChartBox>
  );
}

type Scale = (value: number) => number;

const pathOf = (line: ArrayLike<number>, x: Scale, y: Scale): string =>
  Array.from(line, (value, day) => `${day ? 'L' : 'M'}${x(day).toFixed(1)} ${y(value).toFixed(1)}`).join('');

function Backdrop({ bands, x, y }: { bands: Band[]; x: Scale; y: Scale }) {
  const area = (top: keyof Band, bottom: keyof Band) => {
    const point = (key: keyof Band) => (band: Band, day: number) => `${x(day).toFixed(1)} ${y(band[key]).toFixed(1)}`;
    return bands.length < 2 ? '' : `M${[...bands.map(point(top)), ...bands.map(point(bottom)).toReversed()].join('L')}Z`;
  };
  return (
    <>
      <path d={area('p95', 'p5')} fill={FAN_OUTER} />
      <path d={area('p75', 'p25')} fill={FAN_INNER} />
    </>
  );
}

const Lines = memo(function Lines({ lines, selected, x, y, opacity }: { lines: ArrayLike<number>[]; selected: number; x: Scale; y: Scale; opacity: number }) {
  return (
    <g fill="none" stroke={PATH} strokeWidth={1.25} strokeLinejoin="round" opacity={opacity}>
      {lines.map((line, i) => i !== selected && <path key={i} d={pathOf(line, x, y)} />)}
    </g>
  );
});
