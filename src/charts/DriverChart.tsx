import { useEffect, useRef } from 'react';
import { formatPer100 } from '../ui/format';
import { HaloText, layoutLegend, Legend, ReferenceLine, TooltipRows, type LegendItem } from './axes';
import { ChartBox } from './ChartBox';
import { onPoint, textWidth, useCursor, useFonts, useWidth, type ChartScale } from './hooks';
import { GREY, GRID, HOVER, INK, MUTED, TEXT } from './theme';

/** Matches the engine's `Driver`; shares are between 0 and 1. */
export interface DriverRow {
  key: string;
  /** Loss share in the tenth of batches where this number is lowest (or the event did not happen). */
  lossLow: number;
  /** Loss share in the tenth where it is highest (or the event happened). */
  lossHigh: number;
  /** The number never changes, so it cannot be judged. */
  constant: boolean;
}

export interface DriverLabel {
  name: string;
  /** What the hollow dot means for this row. Default "10% lô thấp nhất"; for an event "không xảy ra". */
  low?: string;
  /** What the filled dot means. Default "10% lô cao nhất"; for an event "có xảy ra". */
  high?: string;
}

export interface DriverChartProps extends ChartScale {
  /** In the order to show them, strongest first. */
  drivers: DriverRow[];
  labels: Record<string, DriverLabel>;
  /** Loss share over all batches, 0 to 1. */
  overall: number;
  /** The row under the pointer or the keyboard cursor; null when there is none any more. */
  onHover?(key: string | null): void;
}

const legendItems = (withEvents: boolean): LegendItem[] => [
  { text: withEvents ? 'Khi thấp nhất, hoặc không xảy ra' : 'Khi yếu tố ở mức thấp nhất', swatch: <circle cx={11} cy={6} r={5} fill="#fff" stroke={INK} strokeWidth={2} /> },
  { text: withEvents ? 'Khi cao nhất, hoặc có xảy ra' : 'Khi yếu tố ở mức cao nhất', swatch: <circle cx={11} cy={6} r={6} fill={INK} /> },
];

/** Room for a number outside the outermost dot. */
const NUMBER_ROOM = 34;

export function DriverChart({ drivers, labels, overall, onHover, scale = 1 }: DriverChartProps) {
  const [boxRef, width] = useWidth<HTMLDivElement>(scale);
  useFonts();
  const rows = drivers.filter((driver) => !driver.constant);
  const fixed = drivers.filter((driver) => driver.constant);
  const cursor = useCursor(rows.length);
  const active = cursor.index === null ? null : rows[cursor.index].key;
  // Reports a change of row only, not a new handler on every render of the page.
  const report = useRef(onHover);
  useEffect(() => {
    report.current = onHover;
  });
  useEffect(() => {
    report.current?.(active);
  }, [active]);
  useEffect(
    () => () => {
      report.current?.(null);
    },
    [],
  );

  const nameOf = (key: string) => labels[key]?.name ?? key;
  const nameWidth = Math.ceil(Math.max(0, ...rows.map((row) => textWidth(nameOf(row.key), 400, 15))));
  const stacked = width < 560;
  const rowHeight = stacked ? 54 : 38;
  const legend = layoutLegend(legendItems(rows.some((row) => labels[row.key]?.low)), width);
  const top = legend.height + 32;
  const bottom = top + rows.length * rowHeight;
  const height = bottom + 48;
  const left = (stacked ? 0 : nameWidth + 16) + NUMBER_ROOM;
  const right = width - NUMBER_ROOM;
  const x = (share: number) => left + Math.min(1, Math.max(0, share)) * (right - left);

  if (rows.length === 0)
    return <p style={{ fontSize: 15 * scale }}>Mọi số đều cố định nên không có yếu tố nào để so sánh.</p>;

  const strongest = rows
    .slice(0, 3)
    .map((row) => `${nameOf(row.key)}: ${formatPer100(row.lossLow)} khi thấp nhất, ${formatPer100(row.lossHigh)} khi cao nhất`)
    .join('; ');
  const at = cursor.index === null ? undefined : rows[cursor.index];

  return (
    <div>
      <ChartBox
        boxRef={boxRef}
        scale={scale}
        width={width}
        height={height}
        label={`Số lô lỗ trên 100 lô theo từng yếu tố. Tính chung ${formatPer100(overall)}. ${strongest}.`}
        keys={cursor.keys}
        onLeave={() => cursor.setIndex(null)}
        tooltip={
          at && {
            x: Math.max(x(at.lossLow), x(at.lossHigh)) + 20,
            y: top + cursor.index! * rowHeight + (stacked ? 48 : 34),
            spoken: `${nameOf(at.key)}: ${formatPer100(at.lossLow)} trên 100 lô lỗ, ${labels[at.key]?.low ?? 'khi thấp nhất'}; ${formatPer100(at.lossHigh)}, ${labels[at.key]?.high ?? 'khi cao nhất'}`,
            content: (
              <TooltipRows
                title={`${nameOf(at.key)}, số lô lỗ trên 100`}
                rows={[
                  { key: 'low', value: formatPer100(at.lossLow), name: labels[at.key]?.low ?? '10% lô thấp nhất' },
                  { key: 'high', value: formatPer100(at.lossHigh), name: labels[at.key]?.high ?? '10% lô cao nhất' },
                ]}
              />
            ),
          }
        }
      >
        <Legend items={legend.placed} />
        {at && <rect data-screen-only x={0} y={top + cursor.index! * rowHeight} width={width} height={rowHeight} fill={HOVER} />}
        {[0, 25, 50, 75, 100].map((tick) => (
          <g key={tick}>
            <line x1={x(tick / 100)} x2={x(tick / 100)} y1={top} y2={bottom} stroke={GRID} />
            <text x={x(tick / 100)} y={bottom + 19} textAnchor="middle" fontSize={TEXT} fill={MUTED}>
              {tick}
            </text>
          </g>
        ))}
        <ReferenceLine plot={{ left, right, top, bottom }} axis="x" at={x(overall)} text={`Tính chung: ${formatPer100(overall)}`} />
        {rows.map((row, i) => {
          const rowTop = top + i * rowHeight;
          const y = rowTop + (stacked ? 38 : rowHeight / 2);
          const [low, high] = [x(row.lossLow), x(row.lossHigh)];
          const lowIsLeft = row.lossLow <= row.lossHigh;
          const lowText = formatPer100(row.lossLow);
          const highText = formatPer100(row.lossHigh);
          return (
            <g key={row.key} fontSize={TEXT} fill={INK}>
              <HaloText x={0} y={stacked ? rowTop + 19 : y + 5} size={15} halo={row === at ? HOVER : undefined}>
                {nameOf(row.key)}
              </HaloText>
              <line x1={low} x2={high} y1={y} y2={y} stroke={GREY} strokeWidth={2} />
              {lowText === highText ? (
                // One dot would hide the other, so the hollow one becomes a ring around the filled one.
                <>
                  <circle cx={(low + high) / 2} cy={y} r={9.5} fill="#fff" />
                  <circle cx={(low + high) / 2} cy={y} r={7.5} fill="#fff" stroke={INK} strokeWidth={2} />
                  <circle cx={(low + high) / 2} cy={y} r={3.5} fill={INK} />
                </>
              ) : (
                <>
                  <circle cx={low} cy={y} r={7} fill="#fff" />
                  <circle cx={low} cy={y} r={5} fill="#fff" stroke={INK} strokeWidth={2} />
                  <circle cx={high} cy={y} r={6} fill={INK} stroke="#fff" strokeWidth={2} />
                </>
              )}
              {lowText !== highText && (
                <text x={low + (lowIsLeft ? -11 : 11)} y={y + 4.5} textAnchor={lowIsLeft ? 'end' : 'start'}>
                  {lowText}
                </text>
              )}
              <text x={high + (lowIsLeft ? 11 : -11)} y={y + 4.5} textAnchor={lowIsLeft ? 'start' : 'end'}>
                {highText}
              </text>
            </g>
          );
        })}
        <text x={right} y={bottom + 42} textAnchor="end" fontSize={TEXT} fill={MUTED}>
          Số lô lỗ trên 100 lô
        </text>
        <rect
          data-screen-only
          x={0}
          y={top}
          width={width}
          height={bottom - top}
          fill="transparent"
          {...onPoint((_, py) => cursor.setIndex(Math.min(rows.length - 1, Math.max(0, Math.floor((py - top) / rowHeight)))))}
        />
      </ChartBox>
      {fixed.length > 0 && (
        <p className="mt-3 text-muted" style={{ fontSize: TEXT * scale }}>
          Không đổi nên không xét: {fixed.map((driver) => nameOf(driver.key)).join(', ')}.
        </p>
      )}
    </div>
  );
}
