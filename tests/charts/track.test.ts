import { describe, expect, test } from 'vitest';
import { boxesOn, endBoxes, placeNames, type BoxState } from '../../src/charts/trackLayout';
import { defaultScenario } from '../../src/engine/defaults';
import { modeInputs } from '../../src/engine/draws';
import { trackOf } from '../../src/engine/timeline';

const count = (boxes: BoxState[], state: BoxState) => boxes.filter((b) => b === state).length;
const track = (crabs: number) => {
  const s = { ...defaultScenario('roe'), crabs };
  return trackOf(s, modeInputs(s));
};

describe('boxes of the farm', () => {
  test('one box per crab, in the numbers of that day', () => {
    const t = track(100);
    for (let day = 0; day <= t.endDay; day++) {
      const boxes = boxesOn(t, day);
      expect(boxes).toHaveLength(100);
      for (const state of ['growing', 'waiting', 'sold', 'dead'] as const) expect(count(boxes, state)).toBe(t[state][day]);
    }
  });

  test('a dead or sold crab never comes back', () => {
    for (const crabs of [7, 61, 100, 122, 5_000]) {
      const t = track(crabs);
      let before = boxesOn(t, 0);
      for (let day = 1; day <= t.endDay; day++) {
        const now = boxesOn(t, day);
        before.forEach((state, i) => {
          if (state === 'dead' || state === 'sold') expect(now[i]).toBe(state);
        });
        before = now;
      }
      expect(before).toHaveLength(Math.min(100, crabs));
      expect(count(before, 'growing') + count(before, 'waiting')).toBe(0);
    }
  });
});

test('equal results stand side by side at the height of their amount', () => {
  const { boxes, width } = endBoxes([0, 0, 100], (v) => 200 - v, 10);
  expect(boxes[0].y).toBe(boxes[1].y);
  expect(boxes[1].x - boxes[0].x).toBe(12);
  expect(Math.abs(boxes[2].y + 5 - 100)).toBeLessThanOrEqual(6);
  expect(width).toBe(22);
});

test('names that would touch are left out, the first ones stay', () => {
  const names = [{ x: 100, width: 60, id: 'a' }, { x: 130, width: 60, id: 'b' }, { x: 0, width: 40, id: 'c' }];
  expect(placeNames(names, 0, 300).map(({ id }) => id)).toEqual(['a', 'c']);
  expect(placeNames(names, 0, 300)[1].from).toBe(0);
});
