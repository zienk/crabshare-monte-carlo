// Every sentence of the page that concludes something. They are pure functions of what the engine
// returned, so that each outcome can be tested, also those the default numbers never reach. No amount
// is worked out here: figures are only compared and written down.
import type { LotResult } from '../../engine/analysis';
import { PARTIES, type Party } from '../../engine/simulate';
import type { PartySummary } from '../../engine/stats';
import type { Rules, Scenario } from '../../engine/types';
import {
  verdictOf,
  verdicts,
  type FlipRow,
  type GridCell,
  type GridRules,
  type Incentive,
  type IncentiveVerdict,
  type Need,
  type StressCell,
  type StressId,
  type Verdict,
} from '../../engine/viability';
import { formatMoney, formatNumber, formatPer100 } from '../../ui';
import { about, countInWords, lossSentence, PARTY_NAME, roughly, VERDICT_NAME } from '../shared/words';

/** The two sides between which the rules divide the money. */
export const SIDES = ['investor', 'farmer'] as const;
type Side = (typeof SIDES)[number];
type Means = Record<Party, number>;

const lower = (text: string) => text.charAt(0).toLocaleLowerCase('vi') + text.slice(1);
const upper = (text: string) => text.charAt(0).toLocaleUpperCase('vi') + text.slice(1);
/** The name of a party inside a sentence. */
const nameOf = (party: Party) => (party === 'platform' ? PARTY_NAME.platform : lower(PARTY_NAME[party]));
const verdictWord = (verdict: Verdict) => lower(VERDICT_NAME[verdict]);
const listed = (words: string[], joint: string) =>
  words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} ${joint} ${words.at(-1)}`;

const TOO_CLOSE = 'quá gần 0 nên chưa nói chắc được';

const WORST_FIRST: Verdict[] = ['bad', 'shaky', 'unclear', 'ok'];

/** "Không ổn cho người nuôi, ổn cho nhà đầu tư". A party that cannot be judged is left out. */
export function verdictLine(verdicts: Record<Party, Verdict>): string {
  const judged = PARTIES.filter((party) => verdicts[party] !== 'missing');
  const parts = WORST_FIRST.flatMap((verdict) => {
    const parties = judged.filter((party) => verdicts[party] === verdict);
    if (parties.length === 0) return [];
    if (parties.length === 3) return [`${verdictWord(verdict)} cho cả ba bên`];
    const everyone = parties.length === judged.length && parties.length > 1;
    return [`${verdictWord(verdict)} cho ${everyone ? 'cả ' : ''}${listed(parties.map(nameOf), 'và')}`];
  });
  return upper(parts.join(', '));
}

export function averageSentence(party: PartySummary): string {
  const amount = roughly(party.mean);
  const sentence = `Trung bình ${amount}${amount === 'hòa vốn' ? '' : ' mỗi lô'}`;
  return verdictOf(party) === 'unclear' ? `${sentence}, ${TOO_CLOSE}` : sentence;
}

type OwnCosts = Pick<Scenario, 'labourPerCrabDay' | 'equipmentPerCrabDay'>;
const missingCosts = (s: OwnCosts) =>
  [s.labourPerCrabDay === null && 'công', s.equipmentPerCrabDay === null && 'máy móc'].filter((word) => word !== false);

/** What the farmer's result leaves out, or null when both costs are entered. */
export function costsNote(s: OwnCosts): string | null {
  const missing = missingCosts(s);
  return missing.length ? `Chưa tính ${listed(missing, 'và')}, thực tế sẽ thấp hơn` : null;
}

export function totalSentence(total: PartySummary): string {
  const amount = roughly(total.mean);
  if (amount === 'hòa vốn') return 'Gộp cả ba bên, mỗi lô hòa vốn.';
  if (verdictOf(total) === 'unclear') return `Gộp cả ba bên, mỗi lô gần như hòa vốn: trung bình ${amount}, ${TOO_CLOSE}.`;
  const [word, ...money] = amount.split(' ');
  const start = `Gộp cả ba bên, mỗi lô ${word} trung bình ${money.join(' ')}`;
  if (total.mean < 0) return `${start}. Chia kiểu nào thì về lâu dài cũng có ít nhất một bên lỗ.`;
  if (total.loss === 0) return `${start} và không lô nào bị lỗ.`;
  return `${start}, nhưng ${lower(lossSentence(total.loss)).replace(' bị lỗ', ' vẫn bị lỗ')}.`;
}

/** The same batch at the prices of each quarter: when it pays to sell. */
export function quarterSentences(results: { quarter: string; total: PartySummary }[]): string[] {
  const sorted = results.toSorted((a, b) => b.total.mean - a.total.mean);
  const [best, worst] = [sorted[0], sorted.at(-1)!];
  const gains = results.filter(({ total }) => verdictOf(total) !== 'unclear' && total.mean > 0).length;
  const count =
    gains === 0
      ? `Theo giá của quý nào thì cả lô cũng không có lời trung bình.`
      : gains === results.length
        ? `Theo giá của cả ${results.length} quý, cả lô đều có lời trung bình.`
        : `Cả lô có lời trung bình ở ${gains} trên ${results.length} quý có giá.`;
  return [
    count,
    `Cao nhất là quý ${best.quarter}, ${roughly(best.total.mean)}. Thấp nhất là quý ${worst.quarter}, ${roughly(worst.total.mean)}.`,
    ...(gains > 0 && gains < results.length ? ['Vì vậy nên tính ngày thả cua để thu hoạch đúng lúc giá cao, và chốt giá với người mua từ trước.'] : []),
  ];
}

export function incentiveSentence(verdict: IncentiveVerdict, points: Incentive['points']): string {
  const [first, last] = [points[0], points.at(-1)!];
  if (verdict.kind === 'yes') return 'Có: cua sống nhiều hơn thì người nuôi được nhiều hơn.';
  if (verdict.kind === 'partly') {
    return `Một phần: cua phải sống từ khoảng ${verdict.fromPct}% thì người nuôi mới được nhiều hơn mức sống ${first.survivalPct}%.`;
  }
  return `Chưa: cua sống nhiều hơn mà người nuôi ${last.farmer < first.farmer ? 'lại được ít hơn' : 'không được thêm'}.`;
}

/** Why the farmer's line runs as it does: what a dead crab saves the farmer, and what it costs. */
export function incentiveReasons({ kind }: IncentiveVerdict, rules: Pick<Rules, 'lowTierPct' | 'midTierFactorPct' | 'survivalThresholdPct'>): string[] {
  const paid = 'Tiền thức ăn và điện nước được trả cố định theo số cua lúc thả, còn cua chết thì không ăn';
  if (kind === 'no') return [`${paid}, nên cua chết thì người nuôi bớt tốn mà vẫn nhận đủ khoản này.`];
  const [some, full] = [rules.lowTierPct, rules.survivalThresholdPct].map((pct) => formatNumber(pct, 2));
  const share =
    rules.midTierFactorPct > 0 && rules.lowTierPct < rules.survivalThresholdPct
      ? `chỉ được chia một phần khi cua sống từ ${some}%, và được chia đủ từ ${full}%`
      : `chỉ được chia khi cua sống từ ${full}%`;
  return [
    `Có hai điều kéo ngược nhau. ${paid}: cua chết thì người nuôi bớt tốn mà vẫn nhận đủ khoản này.`,
    `Nhưng khi lô có lời, người nuôi ${share}: cua chết nhiều thì mất phần lời đó.`,
  ];
}

/** "trả người nuôi 1.100 đ mỗi con mỗi ngày và chia 20% phần lời" */
export const rulesText = ({ allowance, sharePct }: GridRules): string =>
  `trả người nuôi ${formatNumber(allowance)} đ mỗi con mỗi ngày và chia ${formatNumber(sharePct, 2)}% phần lời`;

export const sameRules = (a: GridRules, b: GridRules): boolean => a.allowance === b.allowance && a.sharePct === b.sharePct;

/**
 * The rules in force as the top of the page judges them. The grid gives each set fewer batches, too few
 * near break-even for the same verdict, and one page must not give two.
 */
export const asJudged = (cell: GridCell, s: Scenario, lot: Pick<LotResult, 'parties'>): GridCell => ({ ...cell, verdict: verdicts(s, lot) });

const bothGain = ({ mean, verdict }: GridCell) => SIDES.every((side) => mean[side] > 0 && verdict[side] !== 'unclear');

interface BothSides {
  total: Pick<PartySummary, 'mean' | 'seMean'>;
  /** The mean of CrabShare. */
  platform: number;
  current: GridCell;
  cells: GridCell[];
}

/**
 * Whether the two rules tried can leave both sides with a gain (spec 10.3). Together the two sides get
 * the total less what CrabShare keeps, whatever these rules say. What CrabShare keeps varies little, so
 * the error of the total stands for that of the rest.
 */
export function bothSidesSentences({ total, platform, current, cells }: BothSides, s: OwnCosts): string[] {
  const missing = missingCosts(s);
  const note = missing.length ? [`Phần này chưa tính ${listed(missing, 'và')}, nên thực tế người nuôi sẽ được ít hơn.`] : [];
  const rest = total.mean - platform;
  if (rest + 2 * total.seMean <= 0) {
    return [
      'Không mức trả hay phần chia nào giúp cả hai bên cùng có lời về lâu dài.',
      total.mean <= 0
        ? 'Phải đổi chính các con số của lô, như giá bán, chi phí hay tỷ lệ sống.'
        : 'Cả lô vẫn dư một ít, nhưng phần dư nhỏ hơn phí CrabShare thu.',
      ...note,
    ];
  }
  if (rest <= 2 * total.seMean) {
    return [
      'Chưa nói chắc được có cách chia nào giúp cả hai bên cùng có lời hay không.',
      'Phần còn lại cho hai bên, sau khi trừ phần của CrabShare, đang quá gần 0.',
      ...note,
    ];
  }
  const good = cells.filter(bothGain).length;
  return [
    bothGain(current)
      ? 'Quy tắc đang dùng đã cho cả nhà đầu tư và người nuôi có lời trung bình.'
      : good > 0
        ? `Đổi quy tắc giúp được cả hai bên: ${good} trong ${cells.length} bộ đã thử cho cả nhà đầu tư và người nuôi có lời trung bình.`
        : 'Phần còn lại cho hai bên đủ để cả hai cùng có lời, nhưng chưa bộ nào đã thử làm được rõ ràng.',
    ...(platform < 0 ? [`Nhưng khi đó CrabShare chịu lỗ, trung bình ${roughly(platform).replace('lỗ ', '')} mỗi lô, vì phí thu không đủ bù chi phí.`] : []),
    ...note,
  ];
}

const RANK: Record<Verdict, number> = { bad: 0, shaky: 1, unclear: 1, ok: 2, missing: 2 };

/** The rules that share the risk most evenly, judged by the check on other batches. */
export function fairestSentences(r: { current: GridCell; cells: GridCell[]; fairest: GridCell | null; recheck: GridCell | null }): string[] {
  if (r.cells.length === 0 || !r.fairest || !r.recheck) {
    return ['Không thử được bộ nào: riêng tiền thức ăn trong quy tắc đang dùng đã cao hơn mọi mức trả đem thử.'];
  }
  if (sameRules(r.fairest, r.current)) return ['Không bộ nào trong số đã thử chia rủi ro đều hơn quy tắc đang dùng.'];
  const [now, then] = [r.current.verdict, r.recheck.verdict];
  const verdict = lower(verdictLine({ ...then, platform: 'missing' }));
  const bad = SIDES.filter((side) => then[side] === 'bad');
  const worse = SIDES.filter((side) => RANK[then[side]] < RANK[now[side]]);
  // "Still" only for what was already so: rules that spread the risk may be what harms a side.
  const still = bad.length > 0 && bad.every((side) => now[side] === 'bad');
  return [
    `Bộ chia đều rủi ro nhất là ${rulesText(r.fairest)}.`,
    still ? `Nhưng bộ này vẫn ${verdict}.` : `Bộ này ${verdict}.`,
    ...(worse.length
      ? [`So với quy tắc đang dùng, ${listed(worse.map((side) => `${nameOf(side)} từ ${verdictWord(now[side])} thành ${verdictWord(then[side])}`), 'và')}.`]
      : []),
  ];
}

/** Who gains and who pays when the rules change. */
export function movedMoneySentences(from: Means, to: Means): string[] {
  const change = (side: Side) => Math.sign(Math.round(to[side]) - Math.round(from[side]));
  const words = (side: Side) => `từ ${roughly(from[side])} thành ${roughly(to[side])}`;
  const sentences = [
    ...SIDES.filter((side) => change(side) > 0).map((side) => `${PARTY_NAME[side]} được thêm: trung bình ${words(side)} mỗi lô.`),
    ...SIDES.filter((side) => change(side) < 0).map((side) => `${PARTY_NAME[side]} chịu thiệt: ${words(side)}.`),
  ];
  return sentences.length ? sentences : ['Đổi sang bộ này không bên nào được thêm hay mất đi.'];
}

/** Three digits: with other batches the needed levels move by up to about one in a hundred. */
export function roughNumber(value: number): string {
  const places = value === 0 ? 0 : 2 - Math.floor(Math.log10(Math.abs(value)));
  const unit = 10 ** -Math.min(places, 1);
  return formatNumber(Math.round(value / unit) * unit, value < 100 ? 1 : 0);
}

const HIGH_IS_GOOD: Need['key'][] = ['sellPrice', 'survivalPct'];

/** The level at which the whole batch breaks even. `total` is its mean now, which tells the two empty answers apart. */
export function neededText({ key, needed }: Need, total: number): string {
  if (needed === null) return total > 0 ? 'mức nào trong ô nhập cũng đủ' : 'không đủ nếu chỉ đổi số này';
  if (needed === 0) return 'phải bằng 0';
  return `từ khoảng ${roughNumber(needed)} trở ${HIGH_IS_GOOD.includes(key) ? 'lên' : 'xuống'}`;
}

export function needsSentence(total: PartySummary): string {
  if (verdictOf(total) === 'unclear') return 'Cả lô đang quanh mức hòa vốn. Cột “Cần đạt” là mức mỗi số phải giữ được để không lỗ.';
  return total.mean < 0
    ? 'Cả lô đang lỗ trung bình. Muốn hòa vốn mà chỉ sửa một số thì số đó phải tới cột “Cần đạt”.'
    : 'Cả lô đang lời trung bình. Cột “Cần đạt” là mức mỗi số phải giữ được để cả lô không quay sang lỗ.';
}

export function cushionSentence(cushion: number | null): string {
  if (cushion === null) return 'Nhà đầu tư đã lỗ trung bình ngay ở giá đang nhập, nên giá không còn khoảng nào để giảm.';
  const fall = cushion < 1 ? 'chỉ cần giảm chưa tới 1%' : `giảm khoảng ${formatNumber(cushion)}%`;
  return `Giá bán ${fall} là nhà đầu tư chỉ còn hòa vốn trung bình.`;
}

export const STRESS_NAME: Record<StressId, string> = {
  price: 'Giá bán giảm 20%',
  disease: 'Chết hàng loạt nhiều hơn',
  cost: 'Tiền thức ăn và điện nước tăng 30%',
  all: 'Cả ba cùng lúc',
};

/** What the bad cases do to the verdicts of the rules in force, and to the batch as a whole. */
export function stressSentences(cells: Record<StressId | 'base', StressCell>): string[] {
  const { base, all } = cells;
  const changes = (id: StressId) =>
    SIDES.filter((side) => cells[id].verdict[side] !== base.verdict[side]).map(
      (side) => `${nameOf(side)} từ ${verdictWord(base.verdict[side])} thành ${verdictWord(cells[id].verdict[side])}`,
    );
  const single = (['price', 'disease', 'cost'] as const).flatMap((id) => {
    const changed = changes(id);
    return changed.length ? [`${STRESS_NAME[id]}: ${changed.join(', ')}.`] : [];
  });
  const together = changes('all');
  const [before, after] = [base.totalLoss, all.totalLoss].map((share) => countInWords(share).replace(' trên 100 lô', ''));
  const lost = `${lower(lossSentence(all.totalLoss))} khi tính gộp mọi bên`;

  const sentences = [...single];
  if (single.length === 0 && together.length > 0) {
    sentences.push(`Từng chuyện xấu một thì chưa làm đổi kết luận. Gặp cả ba chuyện cùng lúc: ${together.join(', ')}.`);
  } else if (single.length === 0) {
    sentences.push(
      SIDES.every((side) => base.verdict[side] === 'bad')
        ? 'Chưa gặp chuyện xấu thì cả nhà đầu tư và người nuôi đã không ổn.'
        : 'Không tình huống nào ở đây làm đổi kết luận của hai bên.',
    );
  }
  sentences.push(`Gặp cả ba chuyện cùng lúc thì ${before === after ? `vẫn ${lost}` : `${lost}, lúc chưa gặp là ${before}`}.`);
  return sentences;
}

type WithDisease = Record<'base' | 'disease', StressCell>;

/** Why the farmer can gain from more deaths, or null when that does not happen. `b` is null without other rules to show. */
export function deathSentence(a: WithDisease, b: WithDisease | null): string | null {
  const better = [
    { cells: a, rules: 'quy tắc đang dùng' },
    { cells: b, rules: 'bộ chia đều hơn' },
  ].flatMap(({ cells, rules }) =>
    cells && cells.disease.mean.farmer > cells.base.mean.farmer
      ? [`từ ${roughly(cells.base.mean.farmer)} thành ${roughly(cells.disease.mean.farmer)} với ${rules}`]
      : [],
  );
  if (better.length === 0) return null;
  return (
    `Chết nhiều hơn mà người nuôi lại khá hơn: trung bình ${better.join(', ')}. ` +
    'Cua chết không ăn, trong khi tiền thức ăn vẫn được trả theo số cua lúc thả.'
  );
}

type NameOf = (key: FlipRow['key']) => string;

/** Why a number could not be moved, or null when it was: no effect is then no finding. */
export function stillWord(s: Scenario, key: FlipRow['key']): 'chưa nhập' | 'nhập cố định' | null {
  if (key === 'labourPerCrabDay' || key === 'equipmentPerCrabDay') return s[key] === null ? 'chưa nhập' : s[key] === 0 ? 'nhập cố định' : null;
  const { low, high } = s.inputs[key];
  return low === high ? 'nhập cố định' : null;
}

/** The numbers that the comparison leaves out, by the reason. */
export function stillSentences(s: Scenario, rows: FlipRow[], name: NameOf): string[] {
  const namesOf = (word: string) => {
    const names = rows.filter(({ key }) => stillWord(s, key) === word).map(({ key }) => lower(name(key)));
    return names.length > 3 ? `${names.length} số` : listed(names, 'và');
  };
  const [empty, fixed] = [namesOf('chưa nhập'), namesOf('nhập cố định')];
  return [...(empty ? [`Chưa xét được ${empty} vì chưa nhập.`] : []), ...(fixed ? [`Không dời được ${fixed} vì đang nhập cố định.`] : [])];
}

/** Whose verdict hangs on one number. CrabShare is only mentioned when its verdict changes. */
export function flipsSentences(rows: FlipRow[], name: NameOf): string[] {
  // Farther moves could still change a verdict, as the bad cases do.
  if (rows.every((row) => row.flips.length === 0)) return ['Với mức dời trong bảng, chưa số nào làm đổi kết luận của bên nào.'];
  return PARTIES.flatMap((party) => {
    const names = rows.filter((row) => row.flips.includes(party)).map((row) => lower(name(row.key)));
    if (names.length) return [`Kết luận của ${nameOf(party)} đổi khi dời ${listed(names, 'hoặc')}.`];
    return party === 'platform' ? [] : [`Với mức dời trong bảng, kết luận của ${nameOf(party)} chưa đổi.`];
  });
}

/** "Đổi kết luận của nhà đầu tư", beside a number that does. */
export const rowFlips = ({ flips }: FlipRow): string => `Đổi kết luận của ${listed(flips.map(nameOf), 'và')}`;

export function askFirstSentence(first: FlipRow | null, name: NameOf): string {
  if (!first) return 'Dời các số chưa có nguồn chắc không làm kết quả đổi, nên chưa có số nào cần hỏi trước.';
  return `Nên hỏi “${lower(name(first.key))}” trước: trong các số chưa có nguồn chắc, số này làm kết quả đổi nhiều nhất.`;
}

const width = (row: FlipRow) => Math.abs(row.meanHigh - row.meanLow);

/** The numbers with a source that move the result even more: a source for the range is not yet a deal of one's own. */
export function sourcedSentence(rows: FlipRow[], first: FlipRow | null, name: NameOf): string | null {
  const more = rows.filter((row) => row.provenance === 'source' && width(row) > (first ? width(first) : 0));
  if (more.length === 0) return null;
  const names = upper(listed(more.map((row) => lower(name(row.key))), 'và'));
  return `${names} làm kết quả đổi ${first ? 'nhiều hơn nữa, nhưng' : 'nhiều nhất, và'} đã có nguồn tham khảo. Khi có số thật của mình thì nên thay vào.`;
}

/** Signed money for tables; sentences say loss or gain in words. */
export const signedMoney = (amount: number): string => formatMoney(about(amount), { sign: true });
