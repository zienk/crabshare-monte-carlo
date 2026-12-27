import { useLayoutEffect, useRef, type KeyboardEvent, type FocusEvent, type ReactNode, type RefCallback } from 'react';
import { TEXT } from './theme';

export interface TooltipAt {
  /** The point it belongs to, in chart units. */
  x: number;
  y: number;
  content: ReactNode;
  /** The same in one sentence, read out when the arrow keys move the cursor. */
  spoken: string;
}

interface ChartBoxProps {
  boxRef: RefCallback<HTMLDivElement>;
  scale: number;
  /** Size of the drawing in chart units. */
  width: number;
  height: number;
  /** There are no results in it, so there is nothing to save as a picture. */
  empty?: boolean;
  /** The key numbers of the chart in words. */
  label: string;
  tooltip?: TooltipAt;
  keys: { onKeyDown(event: KeyboardEvent): void; onBlur(event: FocusEvent): void };
  /** The mouse left the chart. A finger lifting does not count, so a tapped tooltip stays. */
  onLeave(): void;
  children: ReactNode;
}

/** The focusable box around a chart: drawing, tooltip, and the spoken text for screen readers. */
export function ChartBox({ boxRef, scale, width, height, empty = false, label, tooltip, keys, onLeave, children }: ChartBoxProps) {
  return (
    <div
      ref={boxRef}
      className="chart"
      role="group"
      aria-roledescription="biểu đồ"
      aria-label={label}
      tabIndex={0}
      style={{ minHeight: height * scale }}
      onPointerLeave={(event) => event.pointerType !== 'touch' && onLeave()}
      {...keys}
    >
      {width > 0 && (
        <svg
          data-chart={empty ? undefined : true}
          width={width * scale}
          height={height * scale}
          viewBox={`0 0 ${width} ${height}`}
          style={{ fontVariantNumeric: 'tabular-nums' }}
        >
          {children}
        </svg>
      )}
      {tooltip && <ChartTooltip {...tooltip} width={width} scale={scale} />}
      <div className="sr-only" aria-live="polite">
        {tooltip?.spoken}
      </div>
    </div>
  );
}

const AWAY = 14;

export function ChartTooltip({ x, y, content, width, scale }: Omit<TooltipAt, 'spoken'> & { width: number; scale: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = ref.current!;
    const fitsRight = x * scale + AWAY + box.offsetWidth <= width * scale;
    const left = fitsRight ? x * scale + AWAY : Math.max(0, x * scale - AWAY - box.offsetWidth);
    const covers = !fitsRight && x * scale - AWAY - box.offsetWidth < 0;
    const top = covers ? y * scale - box.offsetHeight - AWAY : y * scale;
    box.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
  });
  return (
    <div ref={ref} className="chart__tooltip" style={{ fontSize: TEXT * scale }} aria-hidden>
      {content}
    </div>
  );
}
