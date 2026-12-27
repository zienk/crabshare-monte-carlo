import { ArrowCounterClockwise } from '@phosphor-icons/react';
import { defaultScenario, INPUT_META, PARAM_META } from '../../engine/defaults';
import type { Range3, Scenario, UncertainKey } from '../../engine/types';
import { PRODUCT_NAME } from '../../state/files';
import { store, useApp } from '../../state/store';
import { Button, NumberField, Range3Field, type SourceNoteProps } from '../../ui';
import { ChoiceField } from './ChoiceField';
import { FieldGroup } from './FieldGroup';
import { ProductSwitch } from './ProductSwitch';

type FieldKey = UncertainKey | keyof typeof PARAM_META | 'shape';

const GROUPS: { title: string; closed?: boolean; fields: FieldKey[] }[] = [
  { title: 'Nuôi', fields: ['survivalPct', 'days', 'startWeightG', 'gainPerDayG'] },
  {
    title: 'Giá và chi phí',
    fields: ['buyPrice', 'sellPrice', 'feedActual', 'utilActual', 'labourPerCrabDay', 'equipmentPerCrabDay'],
  },
  { title: 'Bán hàng', fields: ['preorderPct', 'grade2Pct', 'sellThroughPct', 'surplusDiscountPct'] },
  { title: 'Rủi ro', fields: ['massDeathPct', 'massDeathMaxSurvivalPct', 'buyerDefaultPct'] },
  { title: 'Nâng cao', closed: true, fields: ['crabs', 'platformCostPerBatch', 'corrBuySell', 'corrMarketDiscount', 'shape'] },
];

const DEFAULTS = { meat: defaultScenario('meat'), roe: defaultScenario('roe') };

const SHAPE_META: SourceNoteProps['meta'] = {
  label: 'Cách rải số ngẫu nhiên',
  help: 'Từ ba mức thấp, thường gặp và cao, số của mỗi lô rơi gần mức thường gặp nhiều hay ít.',
  provenance: 'assumption',
  note: 'Dồn về giữa là phân phối PERT, rải rộng hơn là phân phối tam giác. Nhóm chọn PERT.',
  sources: [],
};

const isUncertain = (key: FieldKey): key is UncertainKey => key in INPUT_META.roe;
const sameRange = (a: Range3, b: Range3) => a.low === b.low && a.mode === b.mode && a.high === b.high;

function isEdited(scenario: Scenario, key: FieldKey): boolean {
  const usual = DEFAULTS[scenario.product];
  return isUncertain(key) ? !sameRange(scenario.inputs[key], usual.inputs[key]) : scenario[key] !== usual[key];
}

const edit = (patch: Partial<Scenario>) =>
  store.update((s) => ({ ...s, scenarios: { ...s.scenarios, [s.active]: { ...s.scenarios[s.active], ...patch } } }));

const reset = () => store.replace((s) => ({ ...s, scenarios: { ...s.scenarios, [s.active]: defaultScenario(s.active) } }));

/** Every input of the active scenario. Goes into the `panel` of `TwoZone`. */
export function ScenarioPanel() {
  const { scenario, issues, invalid } = useApp();
  const { product, inputs } = scenario;

  const field = (key: FieldKey) => {
    const common = { issues, edited: isEdited(scenario, key) };
    if (isUncertain(key)) {
      return (
        <Range3Field
          key={key}
          {...common}
          meta={INPUT_META[product][key]}
          path={`inputs.${key}`}
          value={inputs[key]}
          onChange={(value) => edit({ inputs: { ...inputs, [key]: value } })}
        />
      );
    }
    switch (key) {
      case 'shape':
        return (
          <ChoiceField
            key={key}
            meta={SHAPE_META}
            edited={common.edited}
            value={scenario.shape}
            onChange={(shape) => edit({ shape })}
            options={[
              { value: 'pert', label: 'Dồn về giữa' },
              { value: 'triangular', label: 'Rải rộng hơn' },
            ]}
          />
        );
      case 'labourPerCrabDay':
      case 'equipmentPerCrabDay':
      case 'platformCostPerBatch':
        return (
          <NumberField
            key={key}
            {...common}
            meta={PARAM_META[key]}
            optional
            emptyText="chưa tính"
            value={scenario[key]}
            onChange={(value) => edit({ [key]: value })}
          />
        );
      default:
        return (
          <NumberField key={key} {...common} meta={PARAM_META[key]} value={scenario[key]} onChange={(value) => edit({ [key]: value })} />
        );
    }
  };

  const isWrong = (key: FieldKey) => issues.some(({ path }) => path === key || path.startsWith(`inputs.${key}.`));
  const nothingToReset = !invalid && JSON.stringify(scenario) === JSON.stringify(DEFAULTS[product]);

  return (
    <>
      <ProductSwitch />
      <div className="mt-2 divide-y divide-hairline border-b border-hairline">
        {GROUPS.map(({ title, closed, fields }) => (
          <FieldGroup
            key={title}
            title={title}
            defaultOpen={!closed}
            edited={fields.filter((key) => isEdited(scenario, key)).length}
            wrong={fields.filter(isWrong).length}
          >
            {fields.map(field)}
          </FieldGroup>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1">
        {/* Not `disabled`: that would take the focus away from the button that was just pressed. */}
        <Button icon={ArrowCounterClockwise} aria-disabled={nothingToReset} onClick={() => !nothingToReset && reset()}>
          Đặt lại mặc định
        </Button>
        <span className="text-small text-muted">Chỉ các số của {PRODUCT_NAME[product]}</span>
      </div>
    </>
  );
}
