// Says in words who gains and who pays when set A is replaced by set B.
import type { CompareResult, MeanDiff, PairedParty } from '../../engine/analysis';
import { PARAM_META, RULE_META } from '../../engine/defaults';
import { PARTIES, type Party } from '../../engine/simulate';
import type { Rules, Scenario } from '../../engine/types';
import { allowancePerCrabDay } from '../../engine/viability';
import { formatMoney, formatNumber, formatPer100 } from '../../ui';
import { about, inList, PARTY_NAME } from '../shared';
import { averageRunningCost, ruleSetOf, sameRuleSet } from './quickSets';

export type Change = 'gain' | 'lose' | 'same' | 'unclear';

// Two standard errors, as in the verdicts of spec 10.1.
const isClear = ({ meanDiff, seDiff }: MeanDiff) => Math.abs(meanDiff) > 2 * seDiff && Math.round(Math.abs(meanDiff)) > 0;

export function changeOf(party: PairedParty): Change {
  if (party.better === 0 && party.worse === 0) return 'same';
  if (!isClear(party)) return 'unclear';
  return party.meanDiff > 0 ? 'gain' : 'lose';
}

const lowerFirst = (text: string) => text[0].toLocaleLowerCase('vi') + text.slice(1);
const upperFirst = (text: string) => text[0].toLocaleUpperCase('vi') + text.slice(1);

/** The name inside a sentence. */
export const partyInText = (party: Party): string => (party === 'platform' ? PARTY_NAME.platform : lowerFirst(PARTY_NAME[party]));

/** A share as a count out of 100 for running text: "98", "hơn 99", "chưa tới 1". */
export const countInText = (share: number): string => formatPer100(share).replace('>', 'hơn ').replace('<', 'chưa tới ');

/** Keeps an amount with its unit, and the name of a party, on one line. */
export const unbroken = (text: string): string =>
  text.replace(/(\d) (đ|triệu)/g, '$1\u00a0$2').replace(/nhà đầu tư|người nuôi/gi, (name) => name.replaceAll(' ', '\u00a0'));

const CHANCE = 'quá nhỏ, chưa phân biệt được với may rủi';

/** "được thêm trung bình 1,2 triệu" */
const amountOf = ({ meanDiff }: MeanDiff) => `${meanDiff > 0 ? 'được thêm' : 'mất'} trung bình ${formatMoney(about(Math.abs(meanDiff)))}`;

type RuleKey = keyof Rules | 'preorderPct';

/** "phí nền tảng từ 2% thành 5%", for every rule that differs. */
function changedRules(a: Scenario, b: Scenario): { key: RuleKey; name: string; text: string }[] {
  const plain = (Object.keys(RULE_META) as (keyof typeof RULE_META)[]).map((key) => ({ key, meta: RULE_META[key], from: a.rules[key], to: b.rules[key] }));
  const stop = (pct: number) => (pct === 0 ? 'không có' : `${pct}%`);
  const rows = [
    ...plain.map((row) => {
      const written = (value: number) => `${formatNumber(value, 2)}${row.meta.unit.startsWith('%') ? '%' : ' đ'}`;
      return { ...row, name: lowerFirst(row.meta.label), written };
    }),
    { key: 'liquidateAtPct' as const, name: 'mốc dừng nuôi sớm', from: a.rules.liquidateAtPct, to: b.rules.liquidateAtPct, written: stop },
    { key: 'preorderPct' as const, name: lowerFirst(PARAM_META.preorderPct.label), from: a.preorderPct, to: b.preorderPct, written: (x: number) => `${formatNumber(x, 2)}%` },
  ];
  return rows
    .filter(({ from, to }) => from !== to)
    .map(({ key, name, from, to, written }) => ({ key, name, text: `${name} từ ${written(from)} thành ${written(to)}` }));
}

// The other rules only divide what a batch earns; these also change what it earns or costs.
const MOVES_TOTAL: RuleKey[] = ['preorderPct', 'depositPct', 'grade2DiscountPct', 'liquidateAtPct'];

function totalNote(total: MeanDiff, changed: ReturnType<typeof changedRules>): string {
  const start = 'Cộng cả ba bên thì';
  if (total.meanDiff === 0 && total.seDiff === 0) return `${start} không đổi: tiền chỉ chuyển từ bên này sang bên kia.`;
  if (!isClear(total)) return `${start} chênh lệch ${CHANCE}.`;
  const causes = changed.filter(({ key }) => MOVES_TOTAL.includes(key)).map(({ name }) => name);
  const cause =
    causes.length === 1
      ? `vì đổi ${causes[0]} làm đổi cả tiền thu và chi của lô`
      : `vì trong các thay đổi có ${inList(causes)}, là những quy tắc có thể làm đổi cả tiền thu và chi của lô`;
  return `${start} mỗi lô ${amountOf(total)}, ${cause}.`;
}

export interface Summary {
  title: string;
  sentence: string;
  /** Which rules B changes. */
  changes: string;
  /** What the allowance covers, pre-orders that fall short, and the three parties added up. */
  notes: string[];
}

/** `a` and `b` are the scenarios that gave `result`. */
export function compareSummary(a: Scenario, b: Scenario, { parties, total, shortageA, shortageB }: CompareResult): Summary {
  if (sameRuleSet(ruleSetOf(a), ruleSetOf(b))) {
    return {
      title: 'Hai bộ quy tắc đang giống nhau',
      sentence: 'Chọn một cách thử nhanh hoặc sửa một quy tắc trong phần Bộ quy tắc B để xem ai được lợi, ai chịu thiệt.',
      changes: '',
      notes: [],
    };
  }
  const changed = changedRules(a, b);
  const allChanges = inList(changed.map(({ text }) => text));
  const changes = `Bộ B đổi ${allChanges}.`;
  const which = (change: Change) => PARTIES.filter((party) => changeOf(parties[party]) === change);
  const [gain, lose, same, unclear] = [which('gain'), which('lose'), which('same'), which('unclear')];

  if (same.length === PARTIES.length) {
    return { title: 'Hai bộ cho kết quả như nhau', sentence: 'Quy tắc vừa đổi không làm lô nào ra kết quả khác.', changes, notes: [] };
  }

  const names = (group: Party[]) => (group.length === PARTIES.length ? 'cả ba bên' : inList(group.map(partyInText)));
  const alone = gain.length === 0 || lose.length === 0;
  const verdict = (group: Party[], words: string) => (group.length ? [`${names(group)} ${alone && group.length > 1 ? 'cùng ' : ''}${words}`] : []);
  const title = [...verdict(gain, 'được lợi'), ...verdict(lose, 'chịu thiệt')].join(', ') || 'chưa thấy khác biệt rõ';

  const moved = [...gain, ...lose].map((party, i) => `${partyInText(party)} ${amountOf(parties[party])}${i === 0 ? ' mỗi lô' : ''}`);
  const still = same.length ? [`${names(same)} không đổi`] : [];
  const small = unclear.length ? `chênh lệch của ${names(unclear)} ${CHANCE}` : '';
  const sentences = moved.length ? [`Đổi sang B: ${[...moved, ...still].join(', ')}.`] : [`Đổi sang B: ${[small, ...still].join(', ')}.`];
  if (moved.length && small) sentences.push(`${upperFirst(small)}.`);
  const losing = gain.filter((party) => parties[party].b.loss >= 0.5);
  if (losing.length) {
    sentences.push(`Dù được thêm, ${inList(losing.map((party) => `${partyInText(party)} vẫn lỗ ở ${countInText(parties[party].b.loss)} trên 100 lô`))}.`);
  }

  const notes: string[] = [];
  const [paidA, paidB] = [allowancePerCrabDay(a), allowancePerCrabDay(b)];
  if (paidA !== paidB) {
    notes.push(
      `Mỗi con mỗi ngày, hệ thống trả ${formatMoney(paidA)} tiền thức ăn và điện nước ở bộ A, ${formatMoney(paidB)} ở bộ B. ` +
        `Thực tế hai khoản này tốn trung bình ${formatMoney(averageRunningCost(b))}.`,
    );
  }
  if (shortageA !== shortageB) {
    notes.push(`Lô thiếu cua giao cho người đặt trước: ${countInText(shortageA)} trên 100 ở bộ A, ${countInText(shortageB)} trên 100 ở bộ B.`);
  }
  notes.push(totalNote(total, changed));
  return { title: upperFirst(title), sentence: sentences.join(' '), changes, notes };
}
