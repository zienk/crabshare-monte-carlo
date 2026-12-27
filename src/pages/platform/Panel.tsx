import { ArrowCounterClockwise } from '@phosphor-icons/react';
import { PARAM_META } from '../../engine/defaults';
import type { PlatformPlan } from '../../engine/platform';
import type { ProductId } from '../../engine/types';
import type { Issue } from '../../engine/validate';
import { openPage } from '../../shell/routes';
import { PLAN_META, toPercent } from '../../state/plan';
import { defaultState } from '../../state/state';
import { store, useApp } from '../../state/store';
import { Button, formatMoney, NumberField } from '../../ui';
import { FieldGroup, PRODUCT_NAME } from '../shared';
import { isExampleCost } from './words';

const USUAL = defaultState();
const PRODUCTS: ProductId[] = ['meat', 'roe'];
const COST = 'platformCostPerBatch';

const editCost = (product: ProductId, cost: number | null) =>
  store.update((s) => ({ ...s, scenarios: { ...s.scenarios, [product]: { ...s.scenarios[product], [COST]: cost } } }));

const reset = () =>
  store.replace((s) => ({
    ...s,
    plan: defaultState().plan,
    scenarios: { meat: { ...s.scenarios.meat, [COST]: USUAL.scenarios.meat[COST] }, roe: { ...s.scenarios.roe, [COST]: USUAL.scenarios.roe[COST] } },
  }));

/** The plan of CrabShare, and what a batch of each crab type costs it. `issues` are those of both scenarios. */
export function Panel({ issues }: { issues: Record<ProductId, Issue[]> }) {
  const { state, planIssues, invalid } = useApp();
  const { plan, scenarios } = state;

  const field = (key: keyof PlatformPlan) => {
    const meta = PLAN_META[key];
    const isShare = meta.unit === '%';
    return (
      <NumberField
        key={key}
        meta={meta}
        path={`plan.${key}`}
        issues={planIssues}
        edited={plan[key] !== USUAL.plan[key]}
        value={isShare ? toPercent(plan[key]) : plan[key]}
        onChange={(value) => store.update((s) => ({ ...s, plan: { ...s.plan, [key]: isShare ? value / 100 : value } }))}
      />
    );
  };

  const advanced = ['marketShare', 'diseaseShare'] as const;
  const wrongElsewhere = PRODUCTS.filter((product) => issues[product].some(({ path }) => path !== COST));
  const nothingToReset =
    !invalid && JSON.stringify(plan) === JSON.stringify(USUAL.plan) && PRODUCTS.every((product) => scenarios[product][COST] === USUAL.scenarios[product][COST]);

  return (
    // Amounts of eleven digits must fit into the boxes, which are made for one of three levels elsewhere.
    <div className="[&_.field-boxes]:grid-cols-[9.5rem_1fr_1fr]">
      <div className="space-y-5 pb-5">
        {field('batchesPerMonth')}
        {field('roeShare')}
        <div>
          {field('fixedCostPerMonth')}
          {/* Always one line, so the fields below stay in place while a cost is typed. */}
          <p className="mt-1.5 text-small text-muted">
            {isExampleCost(plan.fixedCostPerMonth) ? PLAN_META.fixedCostPerMonth.note : `Số ví dụ ban đầu: ${formatMoney(USUAL.plan.fixedCostPerMonth)}.`}
          </p>
        </div>
        {PRODUCTS.map((product) => (
          <NumberField
            key={product}
            meta={{ ...PARAM_META[COST], label: `Chi phí mỗi lô ${PRODUCT_NAME[product].toLocaleLowerCase('vi')}` }}
            issues={issues[product]}
            edited={scenarios[product][COST] !== USUAL.scenarios[product][COST]}
            optional
            emptyText="chưa tính"
            value={scenarios[product][COST]}
            onChange={(cost) => editCost(product, cost)}
          />
        ))}
      </div>
      <div className="border-y border-hairline">
        <FieldGroup
          title="Nâng cao"
          defaultOpen={false}
          edited={advanced.filter((key) => plan[key] !== USUAL.plan[key]).length}
          wrong={advanced.filter((key) => planIssues.some(({ path }) => path === `plan.${key}`)).length}
        >
          {advanced.map(field)}
        </FieldGroup>
      </div>
      <p className="mt-4 text-small text-muted">
        Giá, tỷ lệ sống và các số khác của mỗi lô lấy từ trang{' '}
        <button type="button" className="link" onClick={() => openPage('#/lo')}>
          Một lô cua
        </button>
        .
      </p>
      {wrongElsewhere.length > 0 && (
        <p className="mt-1 text-small text-error">
          Trang đó đang có ô nhập sai ở {wrongElsewhere.map((product) => PRODUCT_NAME[product].toLocaleLowerCase('vi')).join(' và ')}.
        </p>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1">
        {/* Not `disabled`: that would take the focus away from the button that was just pressed. */}
        <Button icon={ArrowCounterClockwise} aria-disabled={nothingToReset} onClick={() => !nothingToReset && reset()}>
          Đặt lại mặc định
        </Button>
        <span className="text-small text-muted">Chỉ các số ở trang này</span>
      </div>
    </div>
  );
}
