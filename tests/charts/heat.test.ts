import { describe, expect, test } from 'vitest';
import { contrast, heatColour, inkOn, nextCell } from '../../src/charts/heat';

describe('heatColour', () => {
  test('gets darker as the value grows', () => {
    const light = Array.from({ length: 21 }, (_, i) => contrast(heatColour(i / 20), '#000000'));
    for (let i = 1; i < light.length; i++) expect(light[i]).toBeLessThan(light[i - 1]);
  });

  test('stays inside its ends for shares out of range or missing', () => {
    expect(heatColour(-1)).toBe(heatColour(0));
    expect(heatColour(2)).toBe(heatColour(1));
    expect(heatColour(NaN)).toBe(heatColour(0));
  });
});

test('the text colour can be read on every shade', () => {
  for (let i = 0; i <= 100; i++) {
    const fill = heatColour(i / 100);
    expect(contrast(fill, inkOn(fill))).toBeGreaterThanOrEqual(4.5);
  }
});

describe('nextCell', () => {
  // Three rows, four columns; the cell at row 1, column 2 is missing.
  const exists = (row: number, column: number) =>
    row >= 0 && row < 3 && column >= 0 && column < 4 && !(row === 1 && column === 2);
  const from = (row: number, column: number, key: string) => nextCell({ row, column }, key, 4, exists);

  test('arrow keys move one cell', () => {
    expect(from(0, 0, 'ArrowRight')).toEqual({ row: 0, column: 1 });
    expect(from(0, 1, 'ArrowDown')).toEqual({ row: 1, column: 1 });
    expect(from(2, 1, 'ArrowUp')).toEqual({ row: 1, column: 1 });
  });

  test('a missing cell is jumped over', () => {
    expect(from(1, 1, 'ArrowRight')).toEqual({ row: 1, column: 3 });
    expect(from(0, 2, 'ArrowDown')).toEqual({ row: 2, column: 2 });
  });

  test('the edge of the grid stops the move', () => {
    expect(from(0, 0, 'ArrowLeft')).toEqual({ row: 0, column: 0 });
    expect(from(2, 3, 'ArrowDown')).toEqual({ row: 2, column: 3 });
  });

  test('Home and End go to the ends of the row', () => {
    expect(from(1, 1, 'End')).toEqual({ row: 1, column: 3 });
    expect(from(1, 3, 'Home')).toEqual({ row: 1, column: 0 });
  });

  test('other keys are not for the grid', () => {
    expect(from(0, 0, 'a')).toBeNull();
  });
});
