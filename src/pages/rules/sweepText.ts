// Names, units and the sentence of "Thử từng mức".
import type { SweepKey, SweepPoint } from '../../engine/analysis';
import { INPUT_META, PARAM_META, RULE_META, type FieldMeta } from '../../engine/defaults';
import type { Scenario } from '../../engine/types';
import { formatMoney, formatNumber } from '../../ui';
import { about } from '../shared';
import { countInText } from './summary';

export const SWEEP_GROUPS: { title: string; keys: SweepKey[] }[] = [
  { title: 'Quy tắc', keys: ['platformFeePct', 'baseSharePct', 'survivalThresholdPct', 'preorderPct'] },
  { title: 'Giá và cua', keys: ['sellPrice', 'buyPrice', 'survivalPct'] },
];

type InputKey = 'sellPrice' | 'buyPrice' | 'survivalPct';
export const isInput = (key: SweepKey): key is InputKey => key === 'sellPrice' || key === 'buyPrice' || key === 'survivalPct';

export const metaOf = (s: Scenario, key: SweepKey): FieldMeta =>
  isInput(key) ? INPUT_META[s.product][key] : key === 'preorderPct' ? PARAM_META[key] : RULE_META[key];

/** "2%", "330.000 đ/kg" */
export const levelText = (s: Scenario, key: SweepKey, x: number): string => {
  const { unit } = metaOf(s, key);
  return unit === '%' ? `${formatNumber(x, 1)}%` : `${formatNumber(x)} ${unit}`;
};

/** The value in force, or for an input its typical value. */
export const currentLevel = (s: Scenario, key: SweepKey): number =>
  isInput(key) ? s.inputs[key].mode : key === 'preorderPct' ? s.preorderPct : s.rules[key];

const allEqual = (values: number[]) => values.every((value) => value === values[0]);

/** `fixed`: the input has one value only, so there is nothing to draw. */
export function sweepText(s: Scenario, key: SweepKey, points: SweepPoint[]): { fixed: boolean; text: string } {
  const [first, last] = [points[0], points[points.length - 1]];
  const { label } = metaOf(s, key);
  if (first.x === last.x) return { fixed: true, text: `${label} đang cố định ở ${levelText(s, key, first.x)}, nên không có mức nào khác để thử.` };

  const range = `${label} từ ${levelText(s, key, first.x)} tới ${levelText(s, key, last.x)}:`;
  const sameLoss = allEqual(points.map((p) => p.loss.investor));
  const sameMedians = allEqual(points.map((p) => p.median.investor)) && allEqual(points.map((p) => p.median.farmer));
  if (sameLoss && sameMedians) return { fixed: false, text: `${range} kết quả của nhà đầu tư và người nuôi như nhau ở cả ${points.length} mức.` };

  // Only a batch with a profit has a farmer's share, so the share cannot make the investor lose.
  const why = key === 'baseSharePct' || key === 'survivalThresholdPct' ? ', vì quy tắc này chỉ chia phần lời' : '';
  const loss = sameLoss
    ? `nhà đầu tư lỗ ở ${countInText(first.loss.investor)} trên 100 lô ở cả ${points.length} mức${why}.`
    : `số lô lỗ của nhà đầu tư đi từ ${countInText(first.loss.investor)} tới ${countInText(last.loss.investor)} trên 100.`;
  const between = (party: 'investor' | 'farmer') => {
    const [from, to] = [first, last].map((point) => formatMoney(about(point.median[party]), { sign: true }));
    return allEqual(points.map((p) => p.median[party])) ? `giữ ở ${from}` : `đi từ ${from} tới ${to}`;
  };
  const medians =
    `Mức giữa của nhà đầu tư ${between('investor')}, của người nuôi ${between('farmer')}.`;
  return { fixed: false, text: `${range} ${loss} ${medians}` };
}
