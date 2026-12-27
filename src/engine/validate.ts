import { INPUT_META, PARAM_META, RULE_META, type FieldMeta } from './defaults';
import { vi } from './format';
import { UNCERTAIN_KEYS, type Scenario } from './types';

export interface Issue {
  path: string; // such as 'inputs.sellPrice.low'
  message: string; // Vietnamese, says how to fix it
}

const LIQUIDATION_MARKS = [0, 30, 50, 70];

const keysOf = <K extends string>(meta: Record<K, FieldMeta>) => Object.keys(meta) as K[];

export function validateScenario(s: Scenario): Issue[] {
  const issues: Issue[] = [];

  const check = (path: string, value: number, { min, max }: FieldMeta, whole = false): boolean => {
    let message = '';
    if (!Number.isFinite(value)) message = 'Hãy nhập một số.';
    else if (value < min || value > max || (whole && !Number.isInteger(value))) {
      message = `Hãy nhập số${whole ? ' nguyên' : ''} từ ${vi(min)} đến ${vi(max)}.`;
    }
    if (message) issues.push({ path, message });
    return message === '';
  };

  for (const key of UNCERTAIN_KEYS) {
    const { low, mode, high } = s.inputs[key];
    const meta = INPUT_META[s.product][key];
    const path = `inputs.${key}`;
    const lowOk = check(`${path}.low`, low, meta);
    const modeOk = check(`${path}.mode`, mode, meta);
    const highOk = check(`${path}.high`, high, meta);
    if (lowOk && modeOk && highOk && (low > mode || mode > high)) {
      issues.push({ path: `${path}.mode`, message: 'Mức thường gặp phải nằm giữa mức thấp và mức cao.' });
    }
  }

  for (const key of keysOf(RULE_META)) check(`rules.${key}`, s.rules[key], RULE_META[key]);
  // CrabShare never puts the lower mark above the upper one (BatchService.cs), and then the share between
  // the two would never apply.
  if (s.rules.lowTierPct > s.rules.survivalThresholdPct) {
    issues.push({ path: 'rules.lowTierPct', message: 'Mốc này không được cao hơn mốc sống để nhận đủ.' });
  }
  if (!LIQUIDATION_MARKS.includes(s.rules.liquidateAtPct)) {
    issues.push({ path: 'rules.liquidateAtPct', message: 'Hãy chọn không thanh lý, hoặc thanh lý khi còn 70%, 50% hay 30%.' });
  }

  for (const key of keysOf(PARAM_META)) {
    const value = s[key];
    // Labour, equipment and platform cost may be left empty; the others may not.
    const empty = key === 'labourPerCrabDay' || key === 'equipmentPerCrabDay' || key === 'platformCostPerBatch';
    if (value === null && empty) continue;
    check(key, value as number, PARAM_META[key], key === 'crabs');
  }
  return issues;
}
