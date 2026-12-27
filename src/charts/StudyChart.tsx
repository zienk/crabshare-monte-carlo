import { scaleLinear } from 'd3-scale';
import { useMemo } from 'react';
import type { Range3 } from '../engine/types';
import { layoutLegend, Legend, TooltipRows, XAxis, type LegendItem, type Plot } from './axes';
import { ChartBox } from './ChartBox';
import { onPoint, textWidth, useCursor, useFonts, useWidth, type ChartScale } from './hooks';
import { FAN_OUTER, GREY, INK, MUTED, TEXT } from './theme';

export interface StudyRow {
  name: string;
  how: string;
  low: number;
  high: number;
  /** False for one that is only there to compare with. */
  used: boolean;
}

export interface StudyChartProps extends ChartScale {
  rows: StudyRow[];
  levels: Range3;
  /** What the levels are, when they are not those of the simulation. */
  levelName?: string;
  xLabel: string;
  format(value: number): string;
}

const ROW = 26;
const STACKED = 42; // the name above its line, on a narrow screen
const HEADING = 34;
const RIM = { stroke: FAN_OUTER, strokeWidth: 4, strokeLinejoin: 'round', paintOrder: 'stroke' } as const; // over the line of the typical level

const legendOf = (levelName: string): LegendItem[] => [
  { text: 'Từ nhóm thấp nhất tới cao nhất', swatch: <path d="M0 6H22" stroke={GREY} strokeWidth={2} /> },
  { text: 'Điểm giữa', swatch: <circle cx={11} cy={6} r={4.5} fill={INK} /> },
  { text: `Khoảng ${levelName}`, swatch: <rect width={22} height={12} rx={2} fill={FAN_OUTER} /> },
  { text: `Mức thường gặp ${levelName}`, swatch: <rect x={10} width={2} height={12} fill={INK} /> },
];

/** What each study or farm reported, one line each, over the range the simulation draws from. */
export function StudyChart({ rows, levels, levelName = 'đang dùng', xLabel, format, scale = 1 }: StudyChartProps) {
  const [boxRef, width] = useWidth<HTMLDivElement>(scale);
  useFonts();
  const sorted = useMemo(() => [...rows.filter(({ used }) => used), ...rows.filter(({ used }) => !used)], [rows]);
  const cursor = useCursor(sorted.length);
  const legend = layoutLegend(legendOf(levelName), width);

  const narrow = width < 560;
  const row = narrow ? STACKED : ROW;
  const used = sorted.filter((study) => study.used).length;
  const top = (i: number) => 12 + i * row + (i >= used && used < sorted.length ? HEADING : 0);
  const bottom = top(sorted.length - 1) + row + 6;
  const height = bottom + 48 + 8 + legend.height;
  const plot: Plot = {
    left: narrow ? 6 : Math.ceil(Math.max(0, ...sorted.map(({ name }) => textWidth(name)))) + 16,
    right: width - 24, // half of the last number on the axis
    top: 4,
    bottom,
  };
  const x = scaleLinear([Math.min(levels.low, ...sorted.map(({ low }) => low)), Math.max(levels.high, ...sorted.map(({ high }) => high))], [plot.left, plot.right]).nice(6);
  const lineY = (i: number) => top(i) + (narrow ? 30 : row / 2);
  const span = ({ low, high }: StudyRow) => (low === high ? format(low) : `${format(low)}–${format(high)}`);
  const at = cursor.index === null ? undefined : sorted[cursor.index];

  return (
    <ChartBox
      boxRef={boxRef}
      scale={scale}
      width={width}
      height={height}
      empty={rows.length === 0}
      label={`${xLabel}: ${used} nguồn được dùng, ${sorted.length - used} nguồn chỉ để đối chiếu. Mức ${levelName}: thấp ${format(levels.low)}, thường gặp ${format(levels.mode)}, cao ${format(levels.high)}.`}
      keys={cursor.keys}
      onLeave={() => cursor.setIndex(null)}
      tooltip={
        at && {
          x: x((at.low + at.high) / 2),
          y: lineY(cursor.index!) - 8,
          spoken: `${at.name}: ${span(at)}. ${at.how}`,
          content: <TooltipRows title={at.name} rows={[{ key: 'span', value: span(at), name: at.how }]} />,
        }
      }
    >
      <rect x={x(levels.low)} width={x(levels.high) - x(levels.low)} y={plot.top} height={bottom - plot.top} fill={FAN_OUTER} />
      <line x1={x(levels.mode)} x2={x(levels.mode)} y1={plot.top} y2={bottom} stroke={INK} strokeWidth={2} />
      <XAxis plot={plot} label={xLabel} ticks={x.ticks(narrow ? 5 : 8).map((tick) => ({ x: x(tick), text: format(tick) }))} />
      {used < sorted.length && (
        <text x={0} y={top(used) - 12} fontSize={TEXT} fontWeight={600} fill={MUTED} {...(narrow && RIM)}>
          Không dùng để đặt mức, chỉ để đối chiếu
        </text>
      )}
      {sorted.map((study, i) => {
        const y = lineY(i);
        const isAt = cursor.index === i;
        return (
          <g key={`${study.name} ${study.how}`}>
            {isAt && <rect data-screen-only x={0} width={width} y={top(i)} height={row} fill={INK} fillOpacity={0.07} />}
            <text x={0} y={narrow ? top(i) + 15 : y + 4.5} fontSize={TEXT} fill={study.used ? INK : MUTED} {...(narrow && RIM)}>
              {study.name}
            </text>
            {study.low < study.high && <line x1={x(study.low)} x2={x(study.high)} y1={y} y2={y} stroke={GREY} strokeWidth={2} strokeLinecap="round" />}
            <circle cx={x((study.low + study.high) / 2)} cy={y} r={4.5} fill={study.used ? INK : '#fff'} stroke={study.used ? '#fff' : MUTED} strokeWidth={1.5} />
          </g>
        );
      })}
      <g transform={`translate(0 ${height - legend.height})`}>
        <Legend items={legend.placed} />
      </g>
      <rect
        data-screen-only
        x={0}
        y={0}
        width={width}
        height={bottom}
        fill="transparent"
        {...onPoint((_, y) => cursor.setIndex(sorted.length ? sorted.reduce((best, __, i) => (Math.abs(lineY(i) - y) < Math.abs(lineY(best) - y) ? i : best), 0) : null))}
      />
    </ChartBox>
  );
}
