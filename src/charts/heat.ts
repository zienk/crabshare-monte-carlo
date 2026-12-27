/** One hue, that of a loss, from pale to dark. */
const RAMP = ['#fdefe8', '#ea8e6b', '#982d0a'];
/** Not the usual ink: on the middle shades only full black reaches a contrast of 4.5. */
const DARK_TEXT = '#000000';

const channels = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));

/** The shade for a share between 0 (palest) and 1 (darkest). */
export function heatColour(share: number): string {
  const at = Math.min(1, Math.max(0, share || 0)) * (RAMP.length - 1);
  const start = Math.min(RAMP.length - 2, Math.floor(at));
  const [from, to] = [channels(RAMP[start]), channels(RAMP[start + 1])];
  return '#' + from.map((c, i) => Math.round(c + (to[i] - c) * (at - start)).toString(16).padStart(2, '0')).join('');
}

function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((c) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio of two hex colours. */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** Black or white, whichever reads better on this shade. */
export const inkOn = (fill: string) => (contrast(fill, DARK_TEXT) >= contrast(fill, '#ffffff') ? DARK_TEXT : '#ffffff');

export interface CellPlace {
  row: number;
  column: number;
}

const MOVES: Record<string, [rows: number, columns: number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};
/** More than any grid has on one side, so a run of missing cells is always crossed. */
const FAR = 100;

/** Where a key takes the focus. Missing cells are jumped over; null when the key does nothing in a grid. */
export function nextCell(
  from: CellPlace,
  key: string,
  columnCount: number,
  exists: (row: number, column: number) => boolean,
): CellPlace | null {
  if (key === 'Home' || key === 'End') {
    const columns = Array.from({ length: columnCount }, (_, i) => i).filter((column) => exists(from.row, column));
    return { row: from.row, column: (key === 'Home' ? columns[0] : columns.at(-1)) ?? from.column };
  }
  const move = MOVES[key];
  if (!move) return null;
  for (let i = 1; i <= FAR; i++) {
    const [row, column] = [from.row + move[0] * i, from.column + move[1] * i];
    if (exists(row, column)) return { row, column };
  }
  return from;
}
