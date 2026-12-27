// Whether the verdict on each party survives other random batches and other ways of drawing the numbers.
import type { LotResult } from '../../engine/analysis';
import { MAX_SEED, PARTIES, type Party } from '../../engine/simulate';
import type { PartySummary } from '../../engine/stats';
import type { Scenario } from '../../engine/types';
import { verdictOf, verdicts, type Verdict } from '../../engine/viability';
import { PARTY_NAME, VERDICT_NAME } from '../shared';

/** The three parties, and their sum: what the batch earns before anybody divides it. */
export type Judged = Party | 'total';
export const JUDGED: Judged[] = [...PARTIES, 'total'];
export const JUDGED_NAME: Record<Judged, string> = { ...PARTY_NAME, total: 'Cả ba bên cộng lại' };

export interface Variant {
  key: string;
  label: string;
  term: string;
  scenario: Scenario;
  seed: number;
}

const OTHER_SEEDS = [1, 2, 3, 4, 5];

export function variantsOf(s: Scenario, seed: number): Variant[] {
  const wider = s.shape === 'pert';
  const list: Variant[] = OTHER_SEEDS.map((step) => {
    const other = (seed + step) % (MAX_SEED + 1);
    return { key: `seed${step}`, label: `Loạt lô ngẫu nhiên khác, lần ${step}`, term: `seed ${other}`, scenario: s, seed: other };
  });
  list.push({
    key: 'shape',
    label: wider ? 'Số ngẫu nhiên rải rộng hơn' : 'Số ngẫu nhiên dồn về giữa',
    term: wider ? 'phân phối tam giác' : 'phân phối PERT',
    scenario: { ...s, shape: wider ? 'triangular' : 'pert' },
    seed,
  });
  if (s.corrBuySell !== 0 || s.corrMarketDiscount !== 0) {
    list.push({
      key: 'independent',
      label: 'Các số không đi theo nhau',
      term: 'hệ số liên hệ bằng 0',
      scenario: { ...s, corrBuySell: 0, corrMarketDiscount: 0 },
      seed,
    });
  }
  return list;
}

export interface Conclusion {
  verdict: Record<Judged, Verdict>;
  summary: Record<Judged, Pick<PartySummary, 'mean' | 'loss'>>;
}

export const conclude = (s: Scenario, lot: LotResult): Conclusion => ({
  verdict: { ...verdicts(s, lot), total: verdictOf(lot.total) },
  summary: { ...lot.parties, total: lot.total },
});

export interface Change {
  variant: Variant;
  who: Judged;
  from: Verdict;
  to: Verdict;
}

export type Rerun = { variant: Variant } & Conclusion;

export const changesOf = (base: Conclusion, reruns: Rerun[]): Change[] =>
  reruns.flatMap(({ variant, verdict }) =>
    JUDGED.filter((who) => verdict[who] !== base.verdict[who]).map((who) => ({ variant, who, from: base.verdict[who], to: verdict[who] })),
  );

/** "Không đổi ở cả 7 lần chạy lại", "Có đổi ở 1 trên 7 lần chạy lại". */
export function changeCount(changes: Change[], reruns: number): string {
  const changed = new Set(changes.map(({ variant }) => variant.key)).size;
  return changed === 0 ? `Không đổi ở cả ${reruns} lần chạy lại` : `Có đổi ở ${changed} trên ${reruns} lần chạy lại`;
}

/** The first change in short, "cả ba bên cộng lại từ “Ổn” sang “Không ổn”"; the table names all of them. */
export function changeDetail(changes: Change[]): string {
  if (changes.length === 0) return 'kết luận về từng bên giữ nguyên';
  const [{ who, from, to }] = changes;
  const name = who === 'platform' ? JUDGED_NAME[who] : JUDGED_NAME[who].toLocaleLowerCase('vi');
  return `${name} từ “${VERDICT_NAME[from]}” sang “${VERDICT_NAME[to]}”`;
}

/** The lowest and the highest mean over all runs. */
export function meanRange(who: Judged, runs: Conclusion[]): [number, number] {
  const means = runs.map(({ summary }) => summary[who].mean);
  return [Math.min(...means), Math.max(...means)];
}
