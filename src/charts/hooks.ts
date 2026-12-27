import { useCallback, useEffect, useState, type FocusEvent, type KeyboardEvent, type PointerEvent, type RefCallback } from 'react';
import { FONT, TEXT } from './theme';

export interface ChartScale {
  /**
   * Enlarges text and marks together; the chart still fills its container. 1 (default) gives
   * 13 px text, 1.85 gives 24 px for the presenter screens. The chart needs a container
   * of about 320 × scale pixels.
   */
  scale?: number;
}

/**
 * Width of an element in chart units, which are pixels at scale 1; 0 until it is on the page.
 * Put the returned ref on the element.
 */
export function useWidth<T extends HTMLElement>(scale = 1): [RefCallback<T>, number] {
  const [width, setWidth] = useState(0);
  const ref = useCallback((element: T | null) => {
    if (!element) return;
    const measure = () => setWidth(Math.floor(element.clientWidth / scale));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [scale]);
  return [ref, width];
}

let pen: CanvasRenderingContext2D | null = null;

/** Width of a chart label. Before the font has loaded this is a close guess; `useFonts` draws again afterwards. */
export function textWidth(text: string, weight = 400, size = TEXT): number {
  pen ??= document.createElement('canvas').getContext('2d')!;
  pen.font = `${weight} ${size}px ${FONT}, sans-serif`;
  return pen.measureText(text).width;
}

/** Breaks a text into lines no wider than `width`. */
export function wrapText(text: string, width: number, weight = 400, size = TEXT): string[] {
  const lines: string[] = [];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const longer = lines.length ? `${lines[lines.length - 1]} ${word}` : word;
    if (lines.length && textWidth(longer, weight, size) <= width) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}

/** Draws the chart once more when the font is ready, so measured labels are right. */
export function useFonts() {
  const [, setReady] = useState(document.fonts.status === 'loaded');
  useEffect(() => {
    let live = true;
    void Promise.all([400, 500, 600].map((weight) => document.fonts.load(`${weight} ${TEXT}px ${FONT}`, 'Lỗ aă')))
      .then(() => live && setReady((ready) => !ready))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
}

/**
 * Which point, column or row the reader looks at. The pointer sets it by position,
 * arrow keys walk through it, Escape and leaving the chart clear it.
 */
export function useCursor(count: number) {
  const [index, setIndex] = useState<number | null>(null);
  const current = index !== null && index < count ? index : null;
  return {
    index: current,
    setIndex,
    keys: {
      onKeyDown: (event: KeyboardEvent) => {
        const from = current ?? -1;
        const next: Record<string, number | null> = {
          ArrowRight: Math.min(count - 1, from + 1),
          ArrowDown: Math.min(count - 1, from + 1),
          ArrowLeft: Math.max(0, (current ?? count) - 1),
          ArrowUp: Math.max(0, (current ?? count) - 1),
          Home: 0,
          End: count - 1,
          Escape: null,
        };
        if (!(event.key in next) || count === 0) return;
        event.preventDefault();
        setIndex(next[event.key]);
      },
      onBlur: (event: FocusEvent) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIndex(null);
      },
    },
  };
}

/** Where the pointer is, in chart units from the top left corner of the drawing. */
export function pointIn(event: PointerEvent<SVGGraphicsElement>): { x: number; y: number } {
  const svg = event.currentTarget.ownerSVGElement!;
  const box = svg.getBoundingClientRect();
  const unit = box.width / svg.viewBox.baseVal.width;
  return { x: (event.clientX - box.left) / unit, y: (event.clientY - box.top) / unit };
}

/** Handlers for the see-through rectangle over a plot: report where the pointer is or a finger taps. */
export function onPoint(report: (x: number, y: number) => void) {
  const handle = (event: PointerEvent<SVGGraphicsElement>) => {
    const { x, y } = pointIn(event);
    report(x, y);
  };
  return { onPointerMove: handle, onPointerDown: handle };
}
