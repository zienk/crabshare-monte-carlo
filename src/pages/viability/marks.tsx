// Small drawings that stand beside their number in words, so they carry no text of their own.
import type { Verdict } from '../../engine/viability';
import { VERDICT_NAME } from '../shared';

const COLUMNS = 20;
const ROWS = 5;
const STEP = 14;

/** 100 batches as on the rack: loss from the left, gain on the right. Hollow boxes when nothing can be said. */
export function HundredBoxes({ loss }: { loss: number | null }) {
  // Rounds as `formatPer100` does.
  const lost = loss === null ? 0 : Math.round(loss * 100 + 1e-9);
  return (
    <svg viewBox={`0 0 ${COLUMNS * STEP - 2} ${ROWS * STEP - 2}`} className="block w-full max-w-[278px]" aria-hidden>
      {Array.from({ length: COLUMNS * ROWS }, (_, i) => {
        const place = { x: Math.floor(i / ROWS) * STEP, y: (ROWS - 1 - (i % ROWS)) * STEP };
        return loss === null ? (
          <rect key={i} x={place.x + 0.5} y={place.y + 0.5} width={11} height={11} rx={2.5} fill="none" className="stroke-edge" />
        ) : (
          <rect key={i} {...place} width={12} height={12} rx={3} className={i < lost ? 'fill-loss' : 'fill-gain'} />
        );
      })}
    </svg>
  );
}

/** The verdict with a box in its colour: half and half for "Bấp bênh", hollow when there is none. */
export function VerdictWord({ verdict }: { verdict: Verdict }) {
  return (
    <span className="inline-flex items-baseline gap-[0.45em]">
      <svg viewBox="0 0 12 12" className="size-[0.67em] flex-none" aria-hidden>
        {verdict === 'unclear' || verdict === 'missing' ? (
          <rect x={0.75} y={0.75} width={10.5} height={10.5} rx={2.5} fill="none" strokeWidth={1.5} className="stroke-muted" />
        ) : (
          <>
            <rect width={12} height={12} rx={3} className={verdict === 'ok' ? 'fill-gain' : 'fill-loss'} />
            {verdict === 'shaky' && <path d="M6 0h3a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H6z" className="fill-gain" />}
          </>
        )}
      </svg>
      {VERDICT_NAME[verdict]}
    </span>
  );
}

/** A line of numbers from `from` to `to`; places on it are percents of its width. */
export function lineOf(values: number[]) {
  const [from, to] = [Math.min(...values), Math.max(...values)];
  return (value: number) => (to > from ? ((value - from) / (to - from)) * 100 : 50);
}
