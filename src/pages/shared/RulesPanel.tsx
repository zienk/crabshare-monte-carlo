import { DEFAULT_RULES, defaultScenario, PARAM_META, RULE_META } from '../../engine/defaults';
import type { Rules } from '../../engine/types';
import type { Issue } from '../../engine/validate';
import type { RuleSet } from '../../state/state';
import { formatNumber, NumberField, type SourceNoteProps } from '../../ui';
import { ChoiceField } from './ChoiceField';
import { FieldGroup } from './FieldGroup';

type RuleKey = keyof typeof RULE_META | 'preorderPct' | 'liquidateAtPct';

const GROUPS: { title: string; fields: RuleKey[] }[] = [
  { title: 'Chia tiền', fields: ['platformFeePct', 'baseSharePct', 'survivalThresholdPct', 'lowTierPct', 'midTierFactorPct'] },
  { title: 'Dự toán chi phí nuôi', fields: ['feedPctPerDay', 'feedPricePerKg', 'utilPerCrabDay'] },
  { title: 'Bán hàng', fields: ['preorderPct', 'depositPct', 'grade2DiscountPct'] },
  { title: 'Dừng nuôi sớm', fields: ['liquidateAtPct'] },
];

const META = { ...RULE_META, preorderPct: PARAM_META.preorderPct };
const LIQUIDATION_META: SourceNoteProps['meta'] = {
  label: 'Dừng khi cua sống chỉ còn',
  help: 'Số cua còn sống xuống tới mức này thì nhà đầu tư biểu quyết bán sớm. Chọn “Không” là luôn nuôi tới cuối vụ.',
  provenance: 'assumption',
  note: 'Đây là cách mô phỏng quyết định của nhà đầu tư, không mô phỏng từng phiếu bầu.',
  sources: [],
};
const LIQUIDATION: { value: Rules['liquidateAtPct']; label: string }[] = [
  { value: 0, label: 'Không' },
  { value: 70, label: '70%' },
  { value: 50, label: '50%' },
  { value: 30, label: '30%' },
];

const IN_FORCE: RuleSet = { rules: DEFAULT_RULES, preorderPct: defaultScenario('roe').preorderPct };

const valueOf = ({ rules, preorderPct }: RuleSet, key: RuleKey): number => (key === 'preorderPct' ? preorderPct : rules[key]);
const pathOf = (key: RuleKey) => (key === 'preorderPct' ? key : `rules.${key}`);

function written(key: RuleKey, value: number): string {
  if (key === 'liquidateAtPct') return LIQUIDATION.find((mark) => mark.value === value)?.label.toLocaleLowerCase('vi') ?? '';
  // The full unit stands beside the name of the field. The fixed space keeps the amount in one piece.
  return `${formatNumber(value, 2)}${META[key].unit.startsWith('%') ? '%' : '\u00a0đ'}`;
}

export interface RulesPanelProps extends RuleSet {
  /** Gets the whole set with the change in it. */
  onChange(next: RuleSet): void;
  /** With paths such as "rules.platformFeePct" and "preorderPct": `ruleBIssues` or `issues` of `useApp()`. */
  issues: Issue[];
  /** The set in force, e.g. the active scenario. A rule that differs from it is marked and shows "Đang dùng: …". */
  compareWith?: RuleSet;
}

/** Every rule of one set, with the pre-order share. Without `compareWith`, "Đã sửa" means: not CrabShare's own rule. */
export function RulesPanel({ rules, preorderPct, onChange, issues, compareWith }: RulesPanelProps) {
  const set = { rules, preorderPct };
  const usual = compareWith ?? IN_FORCE;
  const isEdited = (key: RuleKey) => valueOf(set, key) !== valueOf(usual, key);

  const field = (key: RuleKey) => {
    const edited = isEdited(key);
    const hint = compareWith && edited ? `Đang dùng: ${written(key, valueOf(usual, key))}` : undefined;
    if (key === 'liquidateAtPct') {
      return (
        <ChoiceField
          key={key}
          meta={LIQUIDATION_META}
          edited={edited}
          hint={hint}
          value={rules.liquidateAtPct}
          onChange={(value) => onChange({ rules: { ...rules, liquidateAtPct: value }, preorderPct })}
          options={LIQUIDATION}
        />
      );
    }
    return (
      <NumberField
        key={key}
        meta={META[key]}
        path={pathOf(key)}
        issues={issues}
        edited={edited}
        hint={hint}
        value={valueOf(set, key)}
        onChange={(value) => onChange(key === 'preorderPct' ? { rules, preorderPct: value } : { rules: { ...rules, [key]: value }, preorderPct })}
      />
    );
  };

  return (
    <div className="divide-y divide-hairline border-b border-hairline">
      {GROUPS.map(({ title, fields }) => (
        <FieldGroup
          key={title}
          title={title}
          edited={fields.filter(isEdited).length}
          wrong={fields.filter((key) => issues.some((issue) => issue.path === pathOf(key))).length}
        >
          {fields.map(field)}
        </FieldGroup>
      ))}
    </div>
  );
}
