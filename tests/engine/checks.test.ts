import { expect, test } from 'vitest';
import { studyCheck } from '../../src/engine/checks';

// Nguyễn Việt Bắc et al. (2024), tables 2, 3 and 6: docs/so-lieu-tham-khao.md, section 2.
test('one sale price reproduces the profit of all four salinities of the Cà Mau study', () => {
  const rows = studyCheck();
  expect(rows.map(({ salinity, survivalPct, costPerKg, reported }) => [salinity, survivalPct, costPerKg, reported])).toEqual([
    ['5‰', 54.3, 200_662, -16_376],
    ['15‰', 66.8, 203_129, 20_116],
    ['25‰', 95.8, 206_460, 133_675],
    ['35‰', 91.5, 206_526, 115_735],
  ]);
  for (const { predicted, reported } of rows) expect(Math.abs(predicted - reported)).toBeLessThan(1_500);
});

test('the prediction is survival × harvest weight / start weight × price − cost', () => {
  // 66.8% × 305 / 309 × 300,000 − 203,129 = −5,323.3
  expect(studyCheck(300_000)[1].predicted).toBe(-5_323);
  // Without a price only the cost is left.
  expect(studyCheck(0).map((row) => row.predicted)).toEqual([-200_662, -203_129, -206_460, -206_526]);
});
