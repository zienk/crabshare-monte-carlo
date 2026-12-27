// Every number the simulation uses, with where it comes from: the rows of the page and of the saved file.
import { DEFAULT_RULES, defaultScenario, INPUT_META, PARAM_META, RULE_META, type FieldMeta } from '../../engine/defaults';
import { type Range3, type Rules, type Scenario, type UncertainKey } from '../../engine/types';
import { PLAN_META, toPercent } from '../../state/plan';
import { defaultState, type AppState } from '../../state/state';
import { BADGE_TEXT, formatNumber, type BadgeKind } from '../../ui';
import { PRODUCT_NAME } from '../shared';

type Meta = Omit<FieldMeta, 'key' | 'min' | 'max' | 'step'>;
/** Three levels, one number, a choice in words, or null for an empty box. */
type Value = Range3 | number | string | null;

export interface AssumptionRow {
  key: string;
  meta: Meta;
  value: Value;
  usual: Value;
  /** A changed number no longer has the source of its default, so it is a kind of its own. */
  kind: BadgeKind;
}

export interface AssumptionGroup {
  key: string;
  title: string;
  note: string;
  rows: AssumptionRow[];
}

const PER_BATCH: UncertainKey[] = [
  'survivalPct',
  'days',
  'startWeightG',
  'gainPerDayG',
  'buyPrice',
  'sellPrice',
  'feedActual',
  'utilActual',
  'grade2Pct',
  'sellThroughPct',
  'surplusDiscountPct',
];
const SAME_FOR_ALL = [
  'crabs',
  'preorderPct',
  'labourPerCrabDay',
  'equipmentPerCrabDay',
  'platformCostPerBatch',
  'corrBuySell',
  'corrMarketDiscount',
] as const;
const EVENTS = ['massDeathPct', 'massDeathMaxSurvivalPct', 'buyerDefaultPct'] as const;

// These two have no entry in the metadata of the engine. The words are those of the input panels.
const SHAPE_META: Meta = {
  label: 'Cách rải số ngẫu nhiên',
  unit: '',
  help: 'Từ ba mức thấp, thường gặp và cao, số của mỗi lô rơi gần mức thường gặp nhiều hay ít.',
  provenance: 'assumption',
  note: 'Dồn về giữa là phân phối PERT, rải rộng hơn là phân phối tam giác. Nhóm chọn PERT.',
  sources: [],
};
const STOP_META: Meta = {
  label: 'Dừng khi cua sống chỉ còn',
  unit: '',
  help: 'Số cua còn sống xuống tới mức này thì nhà đầu tư biểu quyết bán sớm.',
  provenance: 'assumption',
  note: 'Đây là cách mô phỏng quyết định của nhà đầu tư, không mô phỏng từng phiếu bầu.',
  sources: [],
};
const shapeName = (shape: Scenario['shape']) => (shape === 'pert' ? 'dồn về giữa' : 'rải rộng hơn');
const stopName = (mark: Rules['liquidateAtPct']) => (mark === 0 ? 'không dừng sớm' : `${mark}%`);

const isRange = (value: Value): value is Range3 => typeof value === 'object' && value !== null;
export const levelsOf = (value: Value): Range3 | null => (isRange(value) ? value : null);

const same = (a: Value, b: Value) =>
  isRange(a) && isRange(b) ? a.low === b.low && a.mode === b.mode && a.high === b.high : a === b;

const row = (key: string, meta: Meta, value: Value, usual: Value): AssumptionRow => ({
  key,
  meta,
  value,
  usual,
  kind: same(value, usual) ? meta.provenance : 'edited',
});

/** The state of CrabShare's code from which the engine took the rules; its metadata names it. */
export const RULES_COMMIT = RULE_META.platformFeePct.note.match(/commit (\w+)/)?.[1] ?? '';

const keysOf = <K extends string>(record: Record<K, unknown>) => Object.keys(record) as K[];

export function assumptionGroups(s: Scenario, plan: AppState['plan']): AssumptionGroup[] {
  const usual = defaultScenario(s.product);
  const usualPlan = defaultState().plan;
  const planValue = (key: keyof typeof plan, from: typeof plan) => (PLAN_META[key].unit === '%' ? toPercent(from[key]) : from[key]);
  return [
    {
      key: 'per-batch',
      title: 'Số thay đổi theo từng lô',
      note: 'Mỗi lô bốc ngẫu nhiên một số nằm giữa mức thấp và mức cao, hay rơi gần mức thường gặp.',
      rows: PER_BATCH.map((key) => row(key, INPUT_META[s.product][key], s.inputs[key], usual.inputs[key])),
    },
    {
      key: 'same',
      title: 'Số giữ nguyên ở mọi lô',
      note: 'Nhóm chọn một mức và dùng cho tất cả các lô.',
      rows: [
        ...SAME_FOR_ALL.map((key) => row(key, PARAM_META[key], s[key], usual[key])),
        row('shape', SHAPE_META, shapeName(s.shape), shapeName(usual.shape)),
      ],
    },
    {
      key: 'events',
      title: 'Sự cố',
      note: 'Phần lớn các lô không gặp. Lô nào gặp là do bốc ngẫu nhiên.',
      rows: EVENTS.map((key) => row(key, PARAM_META[key], s[key], usual[key])),
    },
    {
      key: 'rules',
      title: 'Quy tắc đang dùng',
      note: 'Bộ quy tắc B để thử nằm ở trang So sánh quy tắc, không có trong bảng này.',
      rows: [
        ...keysOf(RULE_META).map((key) => row(key, RULE_META[key], s.rules[key], DEFAULT_RULES[key])),
        row('liquidateAtPct', STOP_META, stopName(s.rules.liquidateAtPct), stopName(DEFAULT_RULES.liquidateAtPct)),
      ],
    },
    {
      key: 'platform',
      title: 'Kế hoạch của cả nền tảng',
      note: 'Chỉ dùng ở trang Cả nền tảng.',
      rows: keysOf(PLAN_META).map((key) => row(key, PLAN_META[key], planValue(key, plan), planValue(key, usualPlan))),
    },
  ];
}

export const KINDS: BadgeKind[] = ['source', 'partial', 'assumption', 'system', 'edited'];

export function countKinds(groups: AssumptionGroup[]): Record<BadgeKind, number> {
  const count = { source: 0, partial: 0, assumption: 0, system: 0, edited: 0 };
  for (const { rows } of groups) for (const { kind } of rows) count[kind]++;
  return count;
}

export const levelText = (value: number) => formatNumber(value, 6);

/** A value on one line, without its unit: "55 / 85 / 96", "100", "chưa tính". */
export function valueText(value: Value): string {
  if (value === null) return 'chưa tính';
  if (typeof value === 'string') return value;
  return isRange(value) ? [value.low, value.mode, value.high].map(levelText).join(' / ') : levelText(value);
}

type Cells = (string | number)[];

/** All rows for a spreadsheet, whatever the page is filtered by. */
export function assumptionCsv(s: Scenario, groups: AssumptionGroup[], runs: number, seed: number): Cells[] {
  return [
    [`Giả định và nguồn, ${PRODUCT_NAME[s.product].toLocaleLowerCase('vi')}`],
    ['Số lô mỗi lần chạy', runs],
    ['Số khởi đầu (seed)', seed],
    [],
    ['Nhóm', 'Số', 'Đơn vị', 'Thấp', 'Thường gặp hoặc mức dùng', 'Cao', 'Loại', 'Mặc định', 'Loại của mức mặc định', 'Ghi chú', 'Nguồn'],
    ...groups.flatMap(({ title, rows }) =>
      rows.map(({ meta, value, usual, kind }): Cells => {
        const levels = levelsOf(value);
        return [
          title,
          meta.label,
          meta.unit,
          levels ? levels.low : '',
          levels ? levels.mode : typeof value === 'number' ? value : valueText(value),
          levels ? levels.high : '',
          BADGE_TEXT[kind],
          valueText(usual),
          BADGE_TEXT[meta.provenance],
          meta.note,
          meta.sources.map((source) => `${source.title}: ${source.url}`).join(' | '),
        ];
      }),
    ),
  ];
}
