// The pictures of the screens. They hold no text of their own: what they show stands beside them in words.
import type { ReactNode } from 'react';
import { makeQuantile, normalQuantile, type Shape } from '../../engine/dist';
import type { Range3 } from '../../engine/types';

const SIZE = 12;
const STEP = 14;
const COLUMNS = 20;
const ROWS = 5;
const WIDTH = COLUMNS * STEP - (STEP - SIZE);
const HEIGHT = ROWS * STEP - (STEP - SIZE);

/** Rounds as the counts in words do, so the boxes and the words agree. */
const boxesOf = (loss: number) => Math.round(loss * 100 + 1e-9);

/** Boxes fill a column from the bottom and the rack from the left, as on the money axis: loss left, gain right. */
const placeOf = (i: number) => ({ x: Math.floor(i / ROWS) * STEP, y: (ROWS - 1 - (i % ROWS)) * STEP });

/** The edge between the first `count` boxes and the rest. */
function edgeAfter(count: number): string {
  const gap = (STEP - SIZE) / 2;
  const x = Math.floor(count / ROWS) * STEP - gap;
  const rest = count % ROWS;
  if (rest === 0) return `M${x} -3V${HEIGHT + 3}`;
  const y = (ROWS - rest) * STEP - gap;
  return `M${x} -3V${y}H${x + STEP}V${HEIGHT + 3}`;
}

export interface RackProps {
  /** Share of batches with a loss, 0 to 1. Null while it is not known: the boxes stay empty. */
  loss: number | null;
  /** The same share before a change, drawn as a line through the rack. */
  before?: number;
  /** The boxes drop into their places one after the other. */
  filling?: boolean;
  className?: string;
}

/** The rack of the whole app: 100 boxes, one box one batch, orange lost, green gained, empty not known. */
export function Rack({ loss, before, filling = false, className = '' }: RackProps) {
  const lost = loss === null ? 0 : boxesOf(loss);
  return (
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className={`present__rack ${filling ? 'is-filling' : ''} ${className}`} data-lost={loss === null ? undefined : lost} aria-hidden>
      {Array.from({ length: COLUMNS * ROWS }, (_, i) => {
        const { x, y } = placeOf(i);
        return <rect key={i} x={x + 0.4} y={y + 0.4} width={SIZE - 0.8} height={SIZE - 0.8} rx={2.6} className="present__empty" />;
      })}
      {loss !== null &&
        Array.from({ length: COLUMNS * ROWS }, (_, i) => (
          <rect
            key={i}
            {...placeOf(i)}
            width={SIZE}
            height={SIZE}
            rx={3}
            className={`present__box ${i < lost ? 'fill-loss' : 'fill-gain'}`}
            style={filling ? { animationDelay: `${i * 14}ms` } : undefined}
          />
        ))}
      {before !== undefined && loss !== null && boxesOf(before) !== lost && <path d={edgeAfter(boxesOf(before))} className="present__before" />}
    </svg>
  );
}

const BINS = 18;

/** 100 batches over one number between its low and high level, as one way of drawing puts them. Empty boxes: no result is meant. */
export function SpreadRack({ range, shape, className = '' }: { range: Range3; shape: Shape; className?: string }) {
  const bins = stacks(range, shape);
  const levels = Math.max(...stacks(range, 'pert'), ...stacks(range, 'triangular')); // one height for both, to compare
  return (
    <svg viewBox={`0 0 ${BINS * STEP - 2} ${levels * STEP}`} className={`present__rack ${className}`} aria-hidden>
      {bins.flatMap((count, bin) =>
        Array.from({ length: count }, (_, level) => (
          <rect key={`${bin}-${level}`} x={bin * STEP + 0.5} y={(levels - level - 1) * STEP + 0.5} width={SIZE - 1} height={SIZE - 1} rx={2.5} className="present__drawn" />
        )),
      )}
    </svg>
  );
}

/** How many of 100 evenly spread draws fall in each part of the range. */
function stacks(range: Range3, shape: Shape): number[] {
  const quantile = makeQuantile(range.low, range.mode, range.high, shape);
  const bins = new Array<number>(BINS).fill(0);
  for (let i = 0; i < 100; i++) {
    const share = (quantile(normalQuantile((i + 0.5) / 100)) - range.low) / (range.high - range.low || 1);
    bins[Math.min(BINS - 1, Math.max(0, Math.floor(share * BINS)))]++;
  }
  return bins;
}

export interface BarPart {
  key: string;
  /** Length, in the unit of the whole bar. */
  size: number;
  tone: 'capital' | 'running' | 'fee' | 'gain' | 'loss' | 'paid' | 'cost';
  children?: ReactNode;
}

/** Amounts laid end to end. `full` is the amount that takes the whole width, so bars under each other share a scale. */
export function Bar({ parts, full, label, className = '' }: { parts: BarPart[]; full: number; label?: string; className?: string }) {
  return (
    <div className={`present__bar ${className}`} role={label ? 'img' : undefined} aria-label={label}>
      {parts.map(({ key, size, tone, children }) => (
        <div key={key} className={`present__part is-${tone}`} style={{ width: `${(100 * size) / full}%` }}>
          {children}
        </div>
      ))}
    </div>
  );
}
