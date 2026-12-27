import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { formatPer100 } from '../ui/format';
import { layoutLegend, Legend, TooltipRows, type LegendItem } from './axes';
import { ChartTooltip } from './ChartBox';
import { heatColour, inkOn, nextCell, type CellPlace } from './heat';
import { textWidth, useFonts, useWidth, wrapText, type ChartScale } from './hooks';
import { FOCUS, GRID, INK, MUTED, TEXT } from './theme';

export interface HeatAxis {
  /** Name of the axis, e.g. "Phần người nuôi". */
  name: string;
  items: { key: string; label: string }[];
}

/** A cell by the keys of its row and column. */
export interface HeatKey {
  row: string;
  column: string;
}

export interface HeatCell extends HeatKey {
  /** Gives the shade: larger is darker. */
  value: number;
  /** The two numbers shown side by side, already formatted and short: "16", "<1". */
  numbers: [string, string];
  /** Which of the two gives the shade; it is drawn bolder. */
  lead?: 0 | 1;
}

export interface HeatGridProps extends ChartScale {
  rows: HeatAxis;
  columns: HeatAxis;
  /** In any order. Combinations left out show "–", which the key explains, and are skipped by the arrow keys. */
  cells: HeatCell[];
  /** What a combination that is left out is. Default "mức không dùng được". */
  gapName?: string;
  /** What the left and the right number are, e.g. ["nhà đầu tư", "người nuôi"]. */
  numberNames: [string, string];
  /** What the shade shows, e.g. "Số lô lỗ trên 100 của bên thiệt hơn". */
  valueName: string;
  /** Numbers at the ends of the shade key. Default: a share as a count out of 100. */
  formatValue?(value: number): string;
  /**
   * Values for the palest and the darkest shade. Give [0, 1] for loss shares: the default, the
   * smallest and largest value present, would paint the least bad cell as pale as a safe one.
   */
  domain?: [number, number];
  /** The cell in force: solid outline and "đang dùng". */
  current?: HeatKey;
  /** The cell the reader opened: dashed outline and "đang xem". */
  selected?: HeatKey | null;
  /** Called on click, Enter and Space. */
  onSelect?(cell: HeatKey): void;
}

const CELL_HEIGHT = 44;
const MOST_WIDTH = 140;
const GAP = 5;
const SHADES = 6;
/** From the dividing line to the number on each side. */
const DIVIDE = 6;

const same = (a: HeatKey | null | undefined, b: HeatKey) => a?.row === b.row && a.column === b.column;

export function HeatGrid({
  rows,
  columns,
  cells,
  gapName = 'mức không dùng được',
  numberNames,
  valueName,
  formatValue = formatPer100,
  domain,
  current,
  selected,
  onSelect,
  scale = 1,
}: HeatGridProps) {
  const [frameRef, width] = useWidth<HTMLDivElement>(scale);
  useFonts();
  const scroller = useRef<HTMLDivElement>(null);
  const grid = useRef<SVGSVGElement>(null);
  const [focus, setFocus] = useState<CellPlace | null>(null);
  const [shown, setShown] = useState<CellPlace | null>(null);
  const [scrolled, setScrolled] = useState(0);

  const byPlace = rows.items.map((row) =>
    columns.items.map((column) => cells.find((cell) => cell.row === row.key && cell.column === column.key)),
  );
  const cellAt = (place: CellPlace | null) => (place ? byPlace[place.row]?.[place.column] : undefined);
  const placeOf = (key: HeatKey | null | undefined): CellPlace | undefined => {
    if (!key) return undefined;
    const place = {
      row: rows.items.findIndex((row) => row.key === key.row),
      column: columns.items.findIndex((column) => column.key === key.column),
    };
    return cellAt(place) && place;
  };

  const present = cells.map((cell) => cell.value).filter(Number.isFinite);
  const [low, high] = domain ?? (present.length ? [Math.min(...present), Math.max(...present)] : [0, 1]);
  const shade = (value: number) => heatColour(high > low ? (value - low) / (high - low) : 0);

  // The first column holds the row labels. Its heading may take a few lines, so it does not widen the column.
  const labelWidth = Math.ceil(Math.max(64, ...rows.items.map((row) => textWidth(row.label)))) + 14;
  const heading = wrapText(rows.name, labelWidth - 10);
  const columnHeading = wrapText(columns.name, width - labelWidth - 4);
  const room = (width - labelWidth - GAP / 2) / Math.max(1, columns.items.length) - GAP;
  const numberSize = room < 76 ? 14 : 15;
  const numberWidths = (cell: HeatCell) => cell.numbers.map((text, i) => textWidth(text, cell.lead === i ? 600 : 400, numberSize));
  const cellWidth = Math.min(
    MOST_WIDTH,
    Math.max(
      room,
      ...columns.items.map((column) => textWidth(column.label) + 8),
      ...cells.map((cell) => numberWidths(cell)[0] + numberWidths(cell)[1] + 2 * DIVIDE + 8),
    ),
  );
  const top = Math.max(columnHeading.length + 1, heading.length) * 18 + 10;
  const contentWidth = Math.ceil(labelWidth + columns.items.length * (cellWidth + GAP) + GAP / 2);
  const gridBottom = top + rows.items.length * (CELL_HEIGHT + GAP);
  const cellX = (column: number) => labelWidth + column * (cellWidth + GAP);
  const cellY = (row: number) => top + row * (CELL_HEIGHT + GAP);

  const legend: LegendItem[] = [
    ...(current ? [{ text: 'Đang dùng', swatch: <Outline x={3} y={1} width={16} height={10} /> }] : []),
    ...(selected ? [{ text: 'Đang xem', swatch: <Outline x={3} y={1} width={16} height={10} dashed /> }] : []),
  ];
  const hasGaps = cells.length > 0 && byPlace.some((row) => row.includes(undefined));
  const key = wrapText(
    `Mỗi ô có hai số: bên trái là ${numberNames[0]}, bên phải là ${numberNames[1]}.` + (hasGaps ? ` Dấu – là ${gapName}.` : ''),
    width,
  );
  const keyTitle = wrapText(`${valueName}, càng nhiều càng đậm`, width);
  const marks = layoutLegend(legend, width);
  const shadesTop = gridBottom + 12 + key.length * 20 + keyTitle.length * 20;
  const marksTop = shadesTop + 30;
  const height = marksTop + (legend.length ? marks.height : 0);
  const drawnWidth = Math.max(width, contentWidth);

  const firstPlace = byPlace.flatMap((row, r) => row.flatMap((cell, c) => (cell ? [{ row: r, column: c }] : [])))[0];
  const tabStop = (cellAt(focus) && focus) || placeOf(selected) || placeOf(current) || firstPlace;

  const describe = (cell: HeatCell, place: CellPlace) =>
    `${rows.name} ${rows.items[place.row].label}, ${columns.name.toLocaleLowerCase('vi')} ${columns.items[place.column].label}: ` +
    `${numberNames[0]} ${cell.numbers[0]}, ${numberNames[1]} ${cell.numbers[1]}` +
    (same(current, cell) ? ', đang dùng' : '') +
    (same(selected, cell) ? ', đang xem' : '');

  const moveTo = (place: CellPlace) => {
    setFocus(place);
    setShown(place);
    const target = grid.current?.querySelector<SVGGElement>(`[data-place="${place.row}-${place.column}"]`);
    target?.focus();
    // The row labels stay on top of the left edge, so the browser alone would leave the cell under them.
    const frame = scroller.current;
    if (!frame) return;
    const left = (cellX(place.column) - labelWidth - GAP) * scale;
    const right = (cellX(place.column) + cellWidth + GAP) * scale - frame.clientWidth;
    if (frame.scrollLeft > left) frame.scrollLeft = left;
    else if (frame.scrollLeft < right) frame.scrollLeft = right;
  };
  const onKeyDown = (event: KeyboardEvent, cell: HeatCell, place: CellPlace) => {
    if (event.key === 'Escape') setShown(null);
    else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onSelect?.({ row: cell.row, column: cell.column });
    } else {
      const next = nextCell(place, event.key, columns.items.length, (row, column) => Boolean(byPlace[row]?.[column]));
      if (!next) return;
      event.preventDefault();
      moveTo(next);
    }
  };

  const outlined = (cell: HeatKey | null | undefined, dashed: boolean) => {
    const place = placeOf(cell);
    return place && <Outline x={cellX(place.column) - 2} y={cellY(place.row) - 2} width={cellWidth + 4} height={CELL_HEIGHT + 4} dashed={dashed} />;
  };
  const shownCell = cellAt(shown);
  const shownX = shown ? cellX(shown.column) + cellWidth / 2 - scrolled / scale : 0;
  const currentCell = cellAt(placeOf(current) ?? null);
  const pinned = `translate(${scrolled / scale} 0)`;

  return (
    <>
      {width > 0 && contentWidth > width && <p className="mb-2 text-small text-muted">Vuốt ngang để xem hết các cột.</p>}
      <div ref={frameRef} className="relative" onPointerLeave={(event) => event.pointerType !== 'touch' && setShown(null)}>
        <div
          ref={scroller}
          className="heat"
          style={{ minHeight: height * scale }}
          onScroll={(event) => setScrolled(event.currentTarget.scrollLeft)}
        >
          {width > 0 && (
            <svg
              ref={grid}
              data-chart={cells.length > 0 ? true : undefined}
              role="grid"
              aria-label={
                `${valueName}, theo ${rows.name.toLocaleLowerCase('vi')} và ${columns.name.toLocaleLowerCase('vi')}.` +
                (present.length ? ` Từ ${formatValue(Math.min(...present))} đến ${formatValue(Math.max(...present))}.` : ' Chưa có kết quả.') +
                (currentCell ? ` Đang dùng: ${numberNames[0]} ${currentCell.numbers[0]}, ${numberNames[1]} ${currentCell.numbers[1]}.` : '')
              }
              aria-rowcount={rows.items.length + 1}
              aria-colcount={columns.items.length + 1}
              width={drawnWidth * scale}
              height={height * scale}
              viewBox={`0 0 ${drawnWidth} ${height}`}
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {byPlace.map((row, r) => (
                <g key={rows.items[r].key} role="row" aria-label={`${rows.name} ${rows.items[r].label}`}>
                  {row.map((cell, c) => {
                    if (!cell)
                      return (
                        <g key={columns.items[c].key} role="gridcell" aria-label={`${columns.items[c].label}: ${gapName}`}>
                          <rect x={cellX(c) + 0.5} y={cellY(r) + 0.5} width={cellWidth - 1} height={CELL_HEIGHT - 1} rx={3} fill="none" stroke={GRID} />
                          {hasGaps && (
                            <text x={cellX(c) + cellWidth / 2} y={cellY(r) + CELL_HEIGHT / 2 + 5} textAnchor="middle" fontSize={numberSize} fill={MUTED}>
                              –
                            </text>
                          )}
                        </g>
                      );
                    const place = { row: r, column: c };
                    const fill = shade(cell.value);
                    const ink = inkOn(fill);
                    const [x, y] = [cellX(c), cellY(r)];
                    const word = same(current, cell) ? 'đang dùng' : same(selected, cell) ? 'đang xem' : '';
                    const hasWord = word !== '' && textWidth(word) + 8 <= cellWidth;
                    const middle = x + cellWidth / 2;
                    const base = y + (hasWord ? 19 : CELL_HEIGHT / 2 + 5);
                    // The line stands in the middle, unless a long number needs it to step aside.
                    const [left, right] = numberWidths(cell);
                    const spare = cellWidth / 2 - DIVIDE - 4;
                    const line = middle + Math.max(0, left - spare) - Math.max(0, right - spare);
                    return (
                      <g
                        key={cell.column}
                        role="gridcell"
                        className={`heat__cell ${onSelect ? 'heat__cell--open' : ''}`}
                        data-place={`${r}-${c}`}
                        tabIndex={tabStop?.row === r && tabStop.column === c ? 0 : -1}
                        aria-label={describe(cell, place)}
                        aria-selected={onSelect ? same(selected, cell) : undefined}
                        onKeyDown={(event) => onKeyDown(event, cell, place)}
                        onFocus={(event) => {
                          setFocus(place);
                          if (event.currentTarget.matches(':focus-visible')) setShown(place);
                        }}
                        onBlur={() => setShown(null)}
                        onPointerEnter={() => setShown(place)}
                        onClick={() => onSelect?.({ row: cell.row, column: cell.column })}
                      >
                        <rect x={x} y={y} width={cellWidth} height={CELL_HEIGHT} rx={3} fill={fill} />
                        <g fontSize={numberSize} fill={ink}>
                          <text x={line - DIVIDE} y={base} textAnchor="end" fontWeight={cell.lead === 0 ? 600 : 400}>
                            {cell.numbers[0]}
                          </text>
                          <line x1={line} x2={line} y1={base - 12} y2={base + 2} stroke={ink} strokeOpacity={0.45} />
                          <text x={line + DIVIDE} y={base} fontWeight={cell.lead === 1 ? 600 : 400}>
                            {cell.numbers[1]}
                          </text>
                        </g>
                        {hasWord && (
                          <text x={middle} y={y + 36} textAnchor="middle" fontSize={TEXT} fill={ink}>
                            {word}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </g>
              ))}
              {outlined(selected, true)}
              {outlined(current, false)}
              {focus && cellAt(focus) && (
                <rect
                  data-screen-only
                  className="heat__ring"
                  x={cellX(focus.column) - 3}
                  y={cellY(focus.row) - 3}
                  width={cellWidth + 6}
                  height={CELL_HEIGHT + 6}
                  rx={6}
                  fill="none"
                  stroke={FOCUS}
                  strokeWidth={2.5}
                />
              )}
              <g role="row" fontSize={TEXT} fill={INK}>
                {columns.items.map((column, c) => (
                  <text key={column.key} role="columnheader" x={cellX(c) + cellWidth / 2} y={top - 9} textAnchor="middle">
                    {column.label}
                  </text>
                ))}
              </g>
              <g data-pinned transform={pinned}>
                <rect x={-1} y={0} width={labelWidth - 3} height={gridBottom} fill="#fff" />
                <g fontSize={TEXT} fill={MUTED} aria-hidden>
                  {heading.map((line, i) => (
                    <text key={line} x={0} y={top - 9 - (heading.length - 1 - i) * 17}>
                      {line}
                    </text>
                  ))}
                  {columnHeading.map((line, i) => (
                    <text key={line} x={labelWidth} y={top - 9 - (columnHeading.length - i) * 18}>
                      {line}
                    </text>
                  ))}
                </g>
                <g fontSize={TEXT} fill={INK}>
                  {rows.items.map((row, r) => (
                    <text key={row.key} role="rowheader" x={0} y={cellY(r) + CELL_HEIGHT / 2 + 4.5}>
                      {row.label}
                    </text>
                  ))}
                </g>
              </g>
              <g data-pinned transform={pinned} aria-hidden>
                <TextLines lines={key} top={gridBottom + 12} />
                <TextLines lines={keyTitle} top={gridBottom + 12 + key.length * 20} />
                <g transform={`translate(0 ${shadesTop})`} fontSize={TEXT} fill={INK}>
                  <text x={0} y={15}>
                    {formatValue(low)}
                  </text>
                  <g transform={`translate(${textWidth(formatValue(low)) + 8} 4)`}>
                    {Array.from({ length: SHADES }, (_, i) => (
                      <rect key={i} x={i * 24} width={22} height={14} rx={3} fill={heatColour(i / (SHADES - 1))} />
                    ))}
                    <text x={SHADES * 24 + 6} y={11}>
                      {formatValue(high)}
                    </text>
                  </g>
                </g>
                <g transform={`translate(0 ${marksTop})`}>
                  <Legend items={marks.placed} />
                </g>
              </g>
            </svg>
          )}
        </div>
        {shown && shownCell && shownX > labelWidth && shownX < width && (
          <ChartTooltip
            x={shownX}
            y={cellY(shown.row) + CELL_HEIGHT + 8}
            width={width}
            scale={scale}
            content={
              <TooltipRows
                title={
                  <>
                    <Line name={rows.name} value={rows.items[shown.row].label} />
                    <Line name={columns.name} value={columns.items[shown.column].label} />
                  </>
                }
                rows={shownCell.numbers.map((value, i) => ({ key: String(i), value, name: numberNames[i] }))}
              />
            }
          />
        )}
      </div>
    </>
  );
}

const Line = ({ name, value }: { name: string; value: ReactNode }) => (
  <div>
    {name}: {value}
  </div>
);

function TextLines({ lines, top }: { lines: string[]; top: number }) {
  return (
    <g fontSize={TEXT} fill={MUTED}>
      {lines.map((line, i) => (
        <text key={line} x={0} y={top + 14 + i * 20}>
          {line}
        </text>
      ))}
    </g>
  );
}

function Outline({ dashed = false, ...box }: { x: number; y: number; width: number; height: number; dashed?: boolean }) {
  return <rect {...box} rx={4} fill="none" stroke={INK} strokeWidth={2} strokeDasharray={dashed ? '4 3' : undefined} pointerEvents="none" />;
}
