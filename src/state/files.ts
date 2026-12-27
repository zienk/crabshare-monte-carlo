import { DEFAULT_RULES, INPUT_META, PARAM_META, RULE_META } from '../engine/defaults';
import { validatePlan } from '../engine/platform';
import type { ProductId } from '../engine/types';
import { validateScenario, type Issue } from '../engine/validate';
import { PLAN_META } from './plan';
import { defaultState, RUNS, validateRuleSet, validateSeed, type AppState } from './state';

const APP = 'crabshare-monte-carlo';
const VERSION = 1;

export const PRODUCT_NAME: Record<ProductId, string> = { meat: 'cua thịt', roe: 'cua gạch' };

export function exportScenario(s: AppState): string {
  return JSON.stringify({ app: APP, version: VERSION, state: s }, null, 2);
}

/** Carries the message for the reader out of the nested checks. */
class Refusal extends Error {}

const isGroup = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const labels: Record<string, { label: string }> = { ...INPUT_META.roe, ...RULE_META, ...PARAM_META, ...PLAN_META };
const OTHER_LABELS: Record<string, string> = {
  scenarios: 'Kịch bản',
  inputs: 'Các số đầu vào',
  rules: 'Quy tắc',
  ruleB: 'Bộ quy tắc B',
  plan: 'Cả nền tảng',
  active: 'Loại cua đang xem',
  product: 'Loại cua',
  shape: 'Cách rải số ngẫu nhiên',
  liquidateAtPct: 'Dừng nuôi sớm',
  seed: 'Số khởi đầu',
  runs: 'Số lô mỗi lần chạy',
};

/** "scenarios.roe.inputs.sellPrice.low" → "“Giá bán chào” của cua gạch" */
function nameOf(path: string): string {
  if (!path) return 'phần kịch bản';
  const parts = path.split('.');
  const key = parts.findLast((part) => Object.hasOwn(labels, part) || Object.hasOwn(OTHER_LABELS, part));
  const name = key ? `“${labels[key]?.label ?? OTHER_LABELS[key]}”` : `phần “${path}”`;
  if (parts[0] === 'scenarios' && parts[1] in PRODUCT_NAME) return `${name} của ${PRODUCT_NAME[parts[1] as ProductId]}`;
  return parts[0] === 'ruleB' && parts.length > 1 ? `${name} của bộ quy tắc B` : name;
}

const MAY_BE_EMPTY = ['labourPerCrabDay', 'equipmentPerCrabDay', 'platformCostPerBatch'];

/** Copies `value` when it has every key of `like` with the same kind of content. Keys that `like` lacks are left out. */
function copyLike(like: unknown, value: unknown, path: string): unknown {
  if (isGroup(like)) {
    if (!isGroup(value)) throw new Refusal(`Tệp thiếu ${nameOf(path)}.`);
    return Object.fromEntries(
      Object.entries(like).map(([key, part]) => [key, copyLike(part, value[key], path ? `${path}.${key}` : key)]),
    );
  }
  const emptyAllowed = MAY_BE_EMPTY.some((key) => path.endsWith(`.${key}`));
  if (emptyAllowed && value === null) return null;
  if (typeof value !== (emptyAllowed ? 'number' : typeof like)) {
    throw new Refusal(`Tệp thiếu ${nameOf(path)}, hoặc phần này không đọc được.`);
  }
  return value;
}

const refuseUnless = (ok: boolean, path: string) => {
  if (!ok) throw new Refusal(`Tệp có giá trị lạ ở ${nameOf(path)}.`);
};

function readState(value: unknown): AppState {
  // Shape first: the checks of the engine expect every part to be there.
  const state = copyLike(defaultState(), value, '') as AppState;
  refuseUnless(Object.hasOwn(state.scenarios, state.active), 'active');
  refuseUnless(RUNS.includes(state.runs), 'runs');
  for (const id of Object.keys(state.scenarios) as ProductId[]) {
    const { product, shape } = state.scenarios[id];
    refuseUnless(product === id, `scenarios.${id}.product`);
    refuseUnless(shape === 'pert' || shape === 'triangular', `scenarios.${id}.shape`);
    // The rules in force are CrabShare's. No page edits them, so a file does not either.
    state.scenarios[id].rules = { ...DEFAULT_RULES };
  }

  const at = (prefix: string, issues: Issue[]) => issues.map(({ path, message }) => ({ path: prefix + path, message }));
  const [first] = [
    ...at('scenarios.meat.', validateScenario(state.scenarios.meat)),
    ...at('scenarios.roe.', validateScenario(state.scenarios.roe)),
    ...at('ruleB.', validateRuleSet(state.ruleB)),
    ...validatePlan(state.plan),
    ...validateSeed(state.seed),
  ];
  if (first) throw new Refusal(`Tệp có số chưa đúng ở ${nameOf(first.path)}. ${first.message}`);
  return state;
}

/** Reads a file made by `exportScenario`. Nothing is taken over unless all of it is right. */
export function importScenario(text: string): { ok: true; state: AppState } | { ok: false; message: string } {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    file = null;
  }
  if (!isGroup(file) || file.app !== APP) {
    return { ok: false, message: 'Tệp này không phải kịch bản của công cụ. Hãy chọn tệp .json đã lưu bằng nút “Tải kịch bản”.' };
  }
  if (file.version !== VERSION) {
    return { ok: false, message: 'Tệp này được lưu từ một phiên bản khác của công cụ, nên không mở được.' };
  }
  try {
    return { ok: true, state: readState(file.state) };
  } catch (error) {
    if (error instanceof Refusal) return { ok: false, message: error.message };
    throw error;
  }
}

function cell(value: string | number): string {
  if (typeof value === 'number') return Number.isFinite(value) ? String(value).replace('.', ',') : '';
  return /[;"\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

/** A table that Excel in Vietnamese opens as it is: UTF-8 with a byte order mark, semicolons, decimal commas. */
export function toCsv(rows: (string | number)[][]): string {
  return '\uFEFF' + rows.map((row) => `${row.map(cell).join(';')}\r\n`).join('');
}

/** Saves a file to the reader's download folder. `name` includes the ending, e.g. "ket-qua.csv". */
export function download(name: string, content: Blob | string): void {
  const url = URL.createObjectURL(typeof content === 'string' ? new Blob([content]) : content);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}
