import { useId } from 'react';
import { BOX_GAP } from './rackLayout';
import { useWidth, type ChartScale } from './hooks';
import { INK } from './theme';
import type { BoxState } from './trackLayout';

export const BOX_LOOK: Record<BoxState, { name: string; fill: string; edge: string }> = {
  growing: { name: 'Đang nuôi', fill: '#f4f1ea', edge: '#d8d2c4' },
  waiting: { name: 'Chờ bán', fill: '#f8e6c0', edge: '#e3c582' },
  sold: { name: 'Đã bán', fill: '#dbe8e4', edge: '#a9c8bf' },
  dead: { name: 'Đã chết', fill: '#ffffff', edge: '#d8d2c4' },
};

const MOST_SIDE = 36;

export interface CrabRackProps extends ChartScale {
  /** One per box of the farm, in the order of the rack. */
  boxes: BoxState[];
  /** What the picture shows, in words. */
  label: string;
}

/** The boxes of one batch as they stand in the farm. A box here is a crab; in RackPlot it is a batch. */
export function CrabRack({ boxes, label, scale = 1 }: CrabRackProps) {
  const [boxRef, width] = useWidth<HTMLDivElement>(scale);
  const id = useId().replace(/\W/g, '');
  const across = Math.min(boxes.length || 1, width >= 20 * 24 ? 20 : 10);
  const side = Math.min(MOST_SIDE, Math.floor((width + BOX_GAP) / across) - BOX_GAP - 1);
  const pitch = side + BOX_GAP + 1;
  const height = Math.ceil(boxes.length / across) * pitch;
  return (
    <div ref={boxRef} role="img" aria-label={label} style={{ minHeight: height * scale }}>
      {width > 0 && side > 0 && (
        <svg width={across * pitch * scale} height={height * scale} viewBox={`0 0 ${across * pitch} ${height}`} aria-hidden className="block">
          <symbol id={`crab${id}`} viewBox="0 0 20 20">
            <g fill="none" stroke={INK} strokeWidth={1.3} strokeLinecap="round">
              <path d="M6.4 9.6C4.2 8.8 3.2 7.2 3.6 5.4M13.6 9.6c2.2-.8 3.2-2.4 2.8-4.2M5.2 12l-2.8.6M5.6 13.8l-2.2 1.9M14.8 12l2.8.6M14.4 13.8l2.2 1.9" />
            </g>
            <g fill={INK}>
              <ellipse cx={10} cy={11.8} rx={5} ry={3.7} />
              <path d="M2.2 5.9C1.8 3.9 3 2.6 4.6 2.7L4.1 4.4l1.6-.5c.3 1.6-1 2.6-3.5 2zM17.8 5.9c.4-2-.8-3.3-2.4-3.2l.5 1.7-1.6-.5c-.3 1.6 1 2.6 3.5 2z" />
            </g>
          </symbol>
          {boxes.map((state, i) => {
            const { fill, edge } = BOX_LOOK[state];
            const [x, y] = [(i % across) * pitch, Math.floor(i / across) * pitch];
            return (
              <g key={i} transform={`translate(${x} ${y})`}>
                <rect x={0.5} y={0.5} width={side - 1} height={side - 1} rx={3} fill={fill} stroke={edge} />
                {(state === 'growing' || state === 'waiting') && <use href={`#crab${id}`} x={side * 0.1} y={side * 0.1} width={side * 0.8} height={side * 0.8} />}
                {state === 'dead' && <path d={cross(side)} stroke="#a89f8f" strokeWidth={1.5} strokeLinecap="round" />}
                {state === 'sold' && <path d={tick(side)} fill="none" stroke="#2f6b5e" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />}
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}

const cross = (side: number) => {
  const [a, b] = [side * 0.36, side * 0.64];
  return `M${a} ${a}L${b} ${b}M${b} ${a}L${a} ${b}`;
};
const tick = (side: number) => `M${side * 0.32} ${side * 0.52}L${side * 0.45} ${side * 0.65}L${side * 0.69} ${side * 0.37}`;
