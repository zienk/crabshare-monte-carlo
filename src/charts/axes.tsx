import type { ReactNode } from 'react';
import { textWidth } from './hooks';
import { GRID, INK, MUTED, REFERENCE_DASH, TEXT } from './theme';

export interface Plot {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

interface YAxisProps {
  plot: Plot;
  label: string;
  ticks: number[];
  y(value: number): number;
  format(value: number): string;
}

/** Hairline grid with the numbers at the left and the name of the axis above them. */
export function YAxis({ plot, label, ticks, y, format }: YAxisProps) {
  return (
    <g>
      <text x={0} y={13} fontSize={TEXT} fill={MUTED}>
        {label}
      </text>
      {ticks.map((tick) => (
        <g key={tick}>
          <line x1={plot.left} x2={plot.right} y1={y(tick)} y2={y(tick)} stroke={GRID} />
          <text x={plot.left - 10} y={y(tick) + 4.5} textAnchor="end" fontSize={TEXT} fill={MUTED}>
            {format(tick)}
          </text>
        </g>
      ))}
    </g>
  );
}

interface XAxisProps {
  plot: Plot;
  label: string;
  ticks: { x: number; text: string }[];
}

export function XAxis({ plot, label, ticks }: XAxisProps) {
  return (
    <g fontSize={TEXT} fill={MUTED}>
      <line x1={plot.left} x2={plot.right} y1={plot.bottom + 0.5} y2={plot.bottom + 0.5} stroke={INK} strokeOpacity={0.35} />
      {thinOut(ticks).map(({ x, text }) => (
        <g key={text}>
          <line x1={x} x2={x} y1={plot.bottom} y2={plot.bottom + 5} stroke={INK} strokeOpacity={0.35} />
          <text x={x} y={plot.bottom + 20} textAnchor="middle">
            {text}
          </text>
        </g>
      ))}
      <text x={plot.right} y={plot.bottom + 42} textAnchor="end">
        {label}
      </text>
    </g>
  );
}

/** Keeps every tick, or every second, third, … so that no two labels touch. */
function thinOut(ticks: XAxisProps['ticks']) {
  const widest = Math.max(0, ...ticks.map(({ text }) => textWidth(text))) + 10;
  const gap = ticks.length > 1 ? Math.abs(ticks[1].x - ticks[0].x) : Infinity;
  const every = Math.max(1, Math.ceil(widest / gap));
  return ticks.filter((_, i) => i % every === 0);
}

/** Text over lines: a white rim keeps it readable. */
export function HaloText({ x, y, size = TEXT, weight = 400, halo = '#fff', children }: {
  x: number;
  y: number;
  size?: number;
  weight?: number;
  halo?: string;
  children: ReactNode;
}) {
  return (
    <text x={x} y={y} fontSize={size} fontWeight={weight} fill={INK} stroke={halo} strokeWidth={4} strokeLinejoin="round" paintOrder="stroke">
      {children}
    </text>
  );
}

/**
 * A dashed line with its name and number. An upright line is named at its top end. A level
 * line is named above the plot beside a short dash, because on the line the name would cover data.
 */
export function ReferenceLine({ plot, axis, at, text }: { plot: Plot; axis: 'x' | 'y'; at: number; text: string }) {
  const stroke = { stroke: MUTED, strokeWidth: 1.5, strokeDasharray: REFERENCE_DASH };
  if (axis === 'y')
    return (
      <g>
        <line x1={plot.left} x2={plot.right} y1={at} y2={at} {...stroke} />
        <line x1={plot.left} x2={plot.left + 26} y1={plot.top - 14.5} y2={plot.top - 14.5} {...stroke} />
        <text x={plot.left + 34} y={plot.top - 10} fontSize={TEXT} fill={MUTED}>
          {text}
        </text>
      </g>
    );
  const half = textWidth(text) / 2;
  const x = Math.min(plot.right - half, Math.max(plot.left + half, at));
  return (
    <g>
      <line x1={at} x2={at} y1={plot.top - 4} y2={plot.bottom} {...stroke} />
      <text x={x} y={plot.top - 10} textAnchor="middle" fontSize={TEXT} fill={MUTED}>
        {text}
      </text>
    </g>
  );
}

export interface LegendItem {
  text: string;
  /** Drawn in a 22 × 12 box whose top left corner is 0, 0. */
  swatch: ReactNode;
}

const LEGEND_ROW = 22;

/** Puts legend items on as many rows as the width needs. */
export function layoutLegend(items: LegendItem[], width: number) {
  let x = 0;
  let row = 0;
  const placed = items.map((item) => {
    const size = 30 + textWidth(item.text) + 20;
    if (x > 0 && x + size - 20 > width) {
      x = 0;
      row++;
    }
    const at = { ...item, x, y: row * LEGEND_ROW };
    x += size;
    return at;
  });
  return { placed, height: (row + 1) * LEGEND_ROW };
}

export function Legend({ items }: { items: ReturnType<typeof layoutLegend>['placed'] }) {
  return (
    <g>
      {items.map(({ text, swatch, x, y }) => (
        <g key={text} transform={`translate(${x} ${y})`}>
          <g transform="translate(0 2)">{swatch}</g>
          <text x={30} y={12.5} fontSize={TEXT} fill={INK}>
            {text}
          </text>
        </g>
      ))}
    </g>
  );
}

/** Tooltip rows: the number first, then what it is. */
export function TooltipRows({ title, rows }: { title: ReactNode; rows: { key: string; mark?: ReactNode; value: string; name: string; detail?: string }[] }) {
  return (
    <>
      <div className="text-muted">{title}</div>
      {rows.map((row) => (
        <div key={row.key}>
          <div className="flex flex-wrap items-center gap-x-2">
            {row.mark}
            <span className="font-semibold whitespace-nowrap">{row.value}</span>
            <span className="text-muted">{row.name}</span>
          </div>
          {row.detail && <div className="text-muted">{row.detail}</div>}
        </div>
      ))}
    </>
  );
}

export function LineKey({ stroke, dash }: { stroke: string; dash?: string }) {
  return (
    <svg width={22} height={12} aria-hidden>
      <line x1={0} x2={22} y1={6} y2={6} stroke={stroke} strokeWidth={2} strokeDasharray={dash} />
    </svg>
  );
}
