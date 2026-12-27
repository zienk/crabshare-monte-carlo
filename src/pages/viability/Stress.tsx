import { Fragment } from 'react';
import type { Scenario } from '../../engine/types';
import type { StressCell, StressId } from '../../engine/viability';
import { formatPer100 } from '../../ui';
import type { StressResult } from '../../worker/client';
import { PARTY_NAME } from '../shared';
import { deathSentence, SIDES, STRESS_NAME, stressSentences } from './conclusions';
import { VerdictWord } from './marks';
import { Answer, Words } from './Part';

const CASES: (StressId | 'base')[] = ['base', 'price', 'disease', 'cost', 'all'];

/** Part 4: the same batches with something going wrong. `other` says that `b` holds other rules than those in force. */
export function Stress({ scenario, stress, other }: { scenario: Scenario; stress: StressResult; other: boolean }) {
  const ofRules = (rules: 'a' | 'b') =>
    Object.fromEntries(CASES.map((id) => [id, stress[id][rules]])) as Record<StressId | 'base', StressCell>;
  const deaths = deathSentence(ofRules('a'), other ? ofRules('b') : null);
  const names: Record<StressId | 'base', string> = {
    ...STRESS_NAME,
    base: 'Như đang nhập',
    disease:
      scenario.massDeathPct > 20
        ? `Chết hàng loạt ở ${scenario.massDeathPct} trên 100 lô, như đang nhập`
        : 'Chết hàng loạt ở 20 trên 100 lô',
  };
  const sets = [
    { key: 'a' as const, name: 'Quy tắc đang dùng' },
    ...(other ? [{ key: 'b' as const, name: 'Bộ chia đều rủi ro nhất' }] : []),
  ];
  // The rules only divide the money, so one column tells the total of both. On a narrow screen the
  // verdicts leave the table, which then fits; the sentences above still say which of them change.
  return (
    <>
      <Answer sentences={stressSentences(ofRules('a'))} />
      <div className="mt-6 overflow-x-auto" role="region" aria-label="Số lô lỗ trên 100 trong từng tình huống" tabIndex={0}>
        <table className="table [&_tbody_th]:min-w-0! @max-[720px]:[&_tr>*]:px-1! [&_tr>*:last-child]:pr-0! @max-[720px]:[&_tbody_tr>*:first-child]:pl-0! @max-[720px]:[&_thead_tr:first-child>*:first-child]:pl-0!">
          <caption className="pb-3 text-left text-small text-muted">Số lô bị lỗ trên 100 lô</caption>
          <thead>
            <tr>
              <th scope="col" rowSpan={2}>
                Tình huống
              </th>
              {sets.map(({ key, name }) => (
                <th key={key} scope="colgroup" colSpan={2} className="shadow-none! text-ink!">
                  {name}
                </th>
              ))}
              <th scope="col" rowSpan={2} className="is-number">
                Cả lô
              </th>
            </tr>
            <tr>
              {sets.flatMap(({ key }) =>
                SIDES.map((side) => (
                  <th key={key + side} scope="col" className="@min-[720px]:pl-3!">
                    {PARTY_NAME[side]}
                  </th>
                )),
              )}
            </tr>
          </thead>
          <tbody>
            {CASES.map((id) => (
              <Fragment key={id}>
                <tr className={id === 'disease' && deaths ? '[&>*]:border-b-0!' : undefined}>
                  <th scope="row">{names[id]}</th>
                  {sets.flatMap(({ key }) =>
                    SIDES.map((side) => (
                      <td key={key + side}>
                        <span className="font-medium">{formatPer100(stress[id][key].loss[side])}</span>
                        <span className="hidden text-small whitespace-nowrap @min-[720px]:block">
                          <VerdictWord verdict={stress[id][key].verdict[side]} />
                        </span>
                      </td>
                    )),
                  )}
                  <td className="is-number font-medium">{formatPer100(stress[id].a.totalLoss)}</td>
                </tr>
                {id === 'disease' && deaths && (
                  <tr>
                    <td colSpan={2 + 2 * sets.length} className="pt-0! text-small">
                      <Words sentences={[deaths]} className="max-w-[92ch]" />
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 max-w-[68ch] text-small text-muted">
        Các mức này là ví dụ đặt sẵn, không phải dự báo. Cột “Cả lô” gộp cả ba bên, nên hai bộ quy tắc có chung một số.
      </p>
    </>
  );
}
