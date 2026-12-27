import { expect, test } from 'vitest';
import { validatePlan, type PlatformPlan } from '../../src/engine/platform';
import { PLAN_META, toPercent } from '../../src/state/plan';
import { defaultState } from '../../src/state/state';

test.each(Object.keys(PLAN_META) as (keyof PlatformPlan)[])('the limits shown for %s are those of the engine', (key) => {
  const { min, max, unit } = PLAN_META[key];
  const issues = (shown: number) => validatePlan({ ...defaultState().plan, [key]: unit === '%' ? shown / 100 : shown });
  expect([issues(min), issues(max)]).toEqual([[], []]);
  expect([issues(min - 1), issues(max + 1)].flat().map((issue) => issue.path)).toEqual([`plan.${key}`, `plan.${key}`]);
});

test('a share is shown without a tail of digits', () => {
  for (let percent = 0; percent <= 100; percent++) expect(toPercent(percent / 100)).toBe(percent);
});
