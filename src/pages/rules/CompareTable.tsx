import type { ReactNode } from 'react';
import type { CompareResult, PairedParty } from '../../engine/analysis';
import type { Party } from '../../engine/simulate';
import type { PartySummary } from '../../engine/stats';
import { formatMoney, formatPer100 } from '../../ui';
import { about, PARTY_NAME } from '../shared';
import { changeOf, countInText } from './summary';

const money = (value: number) => formatMoney(about(value), { sign: true });

const MEASURES: { label: string; term?: string; of(summary: PartySummary): string }[] = [
  { label: 'Mức giữa', term: 'nửa số lô cao hơn', of: (s) => money(s.p50) },
  { label: '5 lô xấu nhất trong 100', term: 'trung bình, CVaR 5%', of: (s) => money(s.cvar5) },
  { label: 'Số lô lỗ trên 100', of: (s) => formatPer100(s.loss) },
];

/** The mean difference, with gain or loss in words. */
function Difference({ party }: { party: PairedParty }) {
  const change = changeOf(party);
  const amount = Math.abs(party.meanDiff);
  const text = amount < 1 ? 'gần như bằng 0' : `${party.meanDiff < 0 ? 'mất' : 'được thêm'} ${formatMoney(about(amount))}`;
  if (change === 'same') return <span className="text-section font-semibold">không đổi</span>;
  if (change === 'unclear') {
    return (
      <>
        <span className="text-section">{text}</span>
        <span className="block text-small text-muted">quá nhỏ, có thể do may rủi</span>
      </>
    );
  }
  return (
    <span className="inline-flex items-baseline gap-2 text-section font-semibold">
      <span aria-hidden className={`size-3 flex-none rounded-box ${change === 'gain' ? 'bg-gain' : 'bg-loss'}`} />
      {text}
    </span>
  );
}

function Pairs({ party: { better, worse } }: { party: PairedParty }) {
  if (better === 0 && worse === 0) return 'Như nhau ở mọi lô';
  return (
    <>
      <span className="block">B tốt hơn ở {countInText(better)} lô</span>
      <span className="block">B kém hơn ở {countInText(worse)} lô</span>
    </>
  );
}

/** Set A beside set B, for the given parties next to each other. */
export function CompareTable({ parties, result }: { parties: Party[]; result: CompareResult }) {
  const single = parties.length === 1;
  const side = single ? '' : 'border-l border-hairline pl-4!';
  const name = 'static! text-body! font-semibold! text-ink!';
  const wide = (label: string, note: string | undefined, cell: (party: PairedParty) => ReactNode) => (
    <tr>
      <RowHead label={label} term={note} />
      {parties.map((party) => (
        <td key={party} colSpan={2} className={side}>
          {cell(result.parties[party])}
        </td>
      ))}
    </tr>
  );
  return (
    <table className="table table-fixed">
      <caption className="sr-only">Kết quả mỗi lô ở bộ A và bộ B: {parties.map((party) => PARTY_NAME[party]).join(', ')}</caption>
      <colgroup>
        <col className={single ? 'w-[40%]' : 'w-[20%]'} />
        {parties.flatMap((party) => [<col key={`${party}a`} />, <col key={`${party}b`} />])}
      </colgroup>
      <thead>
        <tr>
          {single ? (
            <th scope="colgroup" colSpan={3} className={name}>
              {PARTY_NAME[parties[0]!]}
            </th>
          ) : (
            <>
              <th scope="col" className="static!">
                <span className="sr-only">Số đo</span>
              </th>
              {parties.map((party) => (
                <th key={party} scope="colgroup" colSpan={2} className={`${side} ${name}`}>
                  {PARTY_NAME[party]}
                </th>
              ))}
            </>
          )}
        </tr>
      </thead>
      <tbody>
        {wide('Chênh lệch trung bình', 'khi đổi từ A sang B', (party) => (
          <Difference party={party} />
        ))}
        <tr className="text-small text-muted">
          <td />
          {parties.flatMap((party) => [
            <th key={`${party}a`} scope="col" className={`${side} is-number min-w-0! font-normal!`}>
              A, đang dùng
            </th>,
            <th key={`${party}b`} scope="col" className="is-number min-w-0! text-ink">
              B, đang thử
            </th>,
          ])}
        </tr>
        {MEASURES.map(({ label, term, of }) => (
          <tr key={label}>
            <RowHead label={label} term={term} />
            {parties.flatMap((party) => [
              <td key={`${party}a`} className={`${side} is-number text-muted`}>
                {of(result.parties[party].a)}
              </td>,
              <td key={`${party}b`} className="is-number font-medium">
                {of(result.parties[party].b)}
              </td>,
            ])}
          </tr>
        ))}
        {wide('So từng lô một', 'trong 100 lô', (party) => (
          <Pairs party={party} />
        ))}
      </tbody>
    </table>
  );
}

function RowHead({ label, term }: { label: string; term?: string }) {
  return (
    <th scope="row">
      {label}
      {term && <span className="block text-small font-normal text-muted">{term}</span>}
    </th>
  );
}
