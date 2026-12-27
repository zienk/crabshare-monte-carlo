import { scaleLinear } from 'd3-scale';
import { useLayoutEffect, useMemo, useRef, type KeyboardEvent } from 'react';
import { formatMoney } from '../ui/format';
import { ChartBox, type TooltipAt } from './ChartBox';
import { onPoint, pointIn, textWidth, useCursor, useFonts, useWidth, type ChartScale } from './hooks';
import { formatMoneyRange, formatTick, moneyUnit } from './money';
import { BOX_GAP, layoutRack, type RackBin, type RackLayout } from './rackLayout';
import { FOCUS, GAIN, HOVER, INK, LOSS, MUTED, TEXT } from './theme';

export interface RackPlotProps extends ChartScale {
  /** Up to 100 results in đồng, sorted from worst to best; one box each. */
  values: number[];
  /** Says what one box is. */
  unitLabel?: string;
  /** The amount the reader compares with, in đồng. Leave out for no marker. */
  marker?: number | null;
  /** Called with a round amount while the marker is dragged or moved with the arrow keys. */
  onMarker?(value: number): void;
  /** Accessible name of the marker. */
  markerLabel?: string;
}

const MARKER_ROW = 34;
const NAME_ROW = 24;
const AXIS_ROWS = 52;
const MOVE_MS = 220;

export function RackPlot({
  values,
  unitLabel = 'Mỗi hộp là 1 lô',
  marker = null,
  onMarker,
  markerLabel = 'Mốc so sánh',
  scale = 1,
}: RackPlotProps) {
  const [boxRef, width] = useWidth<HTMLDivElement>(scale);
  useFonts();
  const rack = useMemo(() => layoutRack(values, width), [values, width]);
  const filled = rack.bins.filter((bin) => bin.count > 0);
  const cursor = useCursor(filled.length);
  const boxes = useMovingBoxes(rack, values);

  const top = (marker === null ? 0 : MARKER_ROW) + NAME_ROW;
  const floor = top + rack.height;
  const height = floor + AXIS_ROWS + (rack.clampedLow || rack.clampedHigh ? 20 : 0);
  const unit = moneyUnit(Math.max(Math.abs(rack.min), Math.abs(rack.max)));
  const plotWidth = rack.bins.length * rack.pitch;
  const isEmpty = rack.boxes.length === 0;
  const ticks = isEmpty ? [] : scaleLinear([rack.min, rack.max], [0, plotWidth]).ticks(Math.max(2, Math.floor(width / 56)));

  const losses = values.filter((v) => v < 0).length;
  const summary = isEmpty
    ? 'Chưa có kết quả'
    : `${values.length} lô xếp theo lời lỗ: ${losses} lô lỗ. Thấp nhất ${formatMoney(values[0])}, ` +
        `ở giữa ${formatMoney(values[Math.floor(values.length / 2)])}, cao nhất ${formatMoney(values[values.length - 1])}.`;

  const bin = cursor.index === null ? undefined : filled[cursor.index];
  const tooltip = bin && describeBin(rack, bin, floor);

  return (
    <ChartBox
      boxRef={boxRef}
      scale={scale}
      width={width}
      height={height}
      label={summary}
      tooltip={tooltip}
      keys={cursor.keys}
      onLeave={() => cursor.setIndex(null)}
    >
      {bin && <rect data-screen-only x={bin.x} y={top} width={rack.pitch} height={rack.height} fill={HOVER} />}
      <g ref={boxes} transform={`translate(0 ${top})`}>
        {rack.boxes.map((box, i) => (
          <rect key={i} x={box.x} y={box.y} width={rack.box} height={rack.box} rx={3} fill={box.value < 0 ? LOSS : GAIN} />
        ))}
      </g>
      <line x1={0} x2={width} y1={floor + 0.5} y2={floor + 0.5} stroke={INK} strokeOpacity={0.35} />
      {ticks.map((tick) => {
        const x = Math.round(rack.toX(tick));
        return (
          <g key={tick}>
            <line x1={x + 0.5} x2={x + 0.5} y1={floor} y2={floor + 5} stroke={INK} strokeOpacity={0.35} />
            <text x={x} y={floor + 20} textAnchor="middle" fontSize={TEXT} fill={MUTED}>
              {formatTick(tick, unit)}
            </text>
          </g>
        );
      })}
      <text x={0} y={floor + 43} fontSize={TEXT} fill={MUTED}>
        {unitLabel}
      </text>
      <text x={width} y={floor + 43} textAnchor="end" fontSize={TEXT} fill={MUTED}>
        {`Lời lỗ mỗi lô, ${unit.name}`}
      </text>
      {(rack.clampedLow || rack.clampedHigh) && (
        <text x={0} y={floor + 63} fontSize={TEXT} fill={MUTED}>
          Cột ngoài cùng gộp cả các lô vượt khỏi trục.
        </text>
      )}

      {isEmpty ? (
        <text x={width / 2} y={top + rack.height / 2} textAnchor="middle" fontSize={15} fill={MUTED}>
          Chưa có kết quả
        </text>
      ) : (
        <g fontSize={TEXT} fontWeight={500} fill={INK}>
          <line x1={rack.zeroX} x2={rack.zeroX} y1={top - NAME_ROW + 4} y2={floor + 5} stroke={INK} strokeWidth={1.5} />
          <text x={rack.zeroX - 7} y={top - 7} textAnchor="end">
            Lỗ
          </text>
          <text x={rack.zeroX + 7} y={top - 7}>
            Lời
          </text>
        </g>
      )}

      <rect
        data-screen-only
        x={0}
        y={top - NAME_ROW}
        width={width}
        height={rack.height + NAME_ROW}
        fill="transparent"
        {...onPoint((x) => {
          const index = filled.indexOf(rack.bins[Math.floor(x / rack.pitch)]);
          cursor.setIndex(index < 0 ? null : index);
        })}
      />
      {marker !== null && !isEmpty && (
        <Marker
          rack={rack}
          value={marker}
          width={width}
          floor={floor}
          label={markerLabel}
          below={values.filter((v) => v < marker).length}
          onChange={onMarker}
          onStart={() => cursor.setIndex(null)}
        />
      )}
    </ChartBox>
  );
}

function describeBin(rack: RackLayout, bin: RackBin, floor: number): TooltipAt {
  const isLoss = bin.to <= 0;
  const beyond = (bin === rack.bins[0] && rack.clampedLow) || (bin === rack.bins.at(-1) && rack.clampedHigh);
  const near = isLoss ? bin.to : bin.from;
  const far = isLoss ? bin.from : bin.to;
  const amount = beyond
    ? `${formatMoney(Math.abs(near))} trở lên`
    : near === 0
      ? `dưới ${formatMoney(Math.abs(far))}`
      : formatMoneyRange(near, far);
  const text = `${isLoss ? 'lỗ' : 'lời'} ${amount}`;
  const levels = bin.count / Math.max(1, Math.floor(rack.pitch / (rack.box + BOX_GAP)));
  return {
    x: bin.x + rack.pitch / 2 + rack.pitch / 4,
    y: Math.max(0, floor - Math.max(levels, 3) * (rack.box + BOX_GAP) - 44),
    spoken: `${bin.count} lô ${text}`,
    content: (
      <>
        <span className="font-semibold">{bin.count} lô</span> <span className="text-muted">{text}</span>
      </>
    ),
  };
}

/** Slides boxes from where they were to where new results put them. A change of width moves them at once. */
function useMovingBoxes(rack: RackLayout, values: number[]) {
  const group = useRef<SVGGElement>(null);
  const before = useRef<{ rack: RackLayout; values: number[] } | null>(null);
  useLayoutEffect(() => {
    const last = before.current;
    before.current = { rack, values };
    if (!group.current || !last || last.values === values || last.rack.boxes.length !== rack.boxes.length) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    rack.boxes.forEach((box, i) => {
      const element = group.current!.children[i];
      const old = last.rack.boxes[i];
      let dx = old.x - box.x;
      let dy = old.y - box.y;
      for (const running of element.getAnimations()) {
        const { e, f } = new DOMMatrix(getComputedStyle(element).transform);
        dx += e;
        dy += f;
        running.cancel();
      }
      if (dx || dy)
        element.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], {
          duration: MOVE_MS,
          easing: 'cubic-bezier(0.2, 0, 0, 1)',
        });
    });
  }, [rack, values]);
  return group;
}

/** The largest of 1, 2, 5, 10, … that still gives at least a hundred stops along the axis. */
function markerStep({ min, max }: RackLayout): number {
  const most = (max - min) / 100;
  const size = 10 ** Math.floor(Math.log10(most));
  return Math.max(1, size * (most / size >= 5 ? 5 : most / size >= 2 ? 2 : 1));
}

interface MarkerProps {
  rack: RackLayout;
  value: number;
  width: number;
  floor: number;
  label: string;
  /** Number of boxes below the marker. */
  below: number;
  onChange?(value: number): void;
  onStart(): void;
}

/** Stops the page from scrolling under a finger that drags the marker. Browsers ignore touch-action inside an SVG. */
function keepPageStill(element: SVGGElement) {
  const stop = (event: TouchEvent) => event.preventDefault();
  element.addEventListener('touchmove', stop, { passive: false });
  return () => element.removeEventListener('touchmove', stop);
}

function Marker({ rack, value, width, floor, label, below, onChange, onStart }: MarkerProps) {
  const grab = useRef<number | null>(null);
  const step = markerStep(rack);
  const text = formatMoney(value);
  const outside = value < rack.min || value > rack.max;
  const x = Math.min(rack.toX(rack.max), Math.max(0, rack.toX(value)));
  const flag = Math.ceil(textWidth(text, 600)) + 40;
  const flagX = Math.min(width - flag, Math.max(0, x - flag / 2));

  const move = (wanted: number) => {
    const next = Math.min(rack.max, Math.max(rack.min, Math.round(wanted / step) * step));
    if (next !== value) onChange?.(next);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const change: Record<string, number> = {
      ArrowLeft: value - step,
      ArrowDown: value - step,
      ArrowRight: value + step,
      ArrowUp: value + step,
      PageDown: value - 10 * step,
      PageUp: value + 10 * step,
      Home: rack.min,
      End: rack.max,
    };
    if (!(event.key in change)) return;
    event.preventDefault();
    event.stopPropagation();
    move(change[event.key]);
  };

  return (
    <g
      className="chart__marker"
      ref={keepPageStill}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-orientation="horizontal"
      aria-valuemin={rack.min}
      aria-valuemax={rack.max}
      aria-valuenow={value}
      aria-valuetext={`${text}, ${below} trên 100 lô thấp hơn mức này`}
      onKeyDown={onKeyDown}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        grab.current = pointIn(event).x - x;
        onStart();
      }}
      onPointerMove={(event) => {
        if (grab.current !== null) move(rack.toValue(pointIn(event).x - grab.current));
      }}
      onPointerUp={() => (grab.current = null)}
      onPointerCancel={() => (grab.current = null)}
    >
      <rect data-screen-only x={x - 12} y={0} width={24} height={floor} fill="transparent" />
      {!outside && <line x1={x} x2={x} y1={20} y2={floor} stroke={INK} strokeWidth={2} />}
      <rect
        data-screen-only
        className="marker-ring"
        x={flagX - 4}
        y={-3}
        width={flag + 8}
        height={34}
        rx={9}
        fill="none"
        stroke={FOCUS}
        strokeWidth={2}
      />
      <rect x={flagX} y={1} width={flag} height={26} rx={6} fill={INK} />
      <path
        d={`M${flagX + 11} 10l-4 4l4 4M${flagX + flag - 11} 10l4 4l-4 4`}
        fill="none"
        stroke="#fff"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <text x={flagX + flag / 2} y={18.5} textAnchor="middle" fontSize={TEXT} fontWeight={600} fill="#fff">
        {text}
      </text>
    </g>
  );
}
