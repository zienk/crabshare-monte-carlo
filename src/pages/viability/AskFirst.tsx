import { INPUT_META, PARAM_META } from '../../engine/defaults';
import type { Scenario } from '../../engine/types';
import type { FlipRow } from '../../engine/viability';
import { Badge } from '../../ui';
import type { FlipsResult } from '../../worker/client';
import { askFirstSentence, flipsSentences, rowFlips, signedMoney, sourcedSentence, stillSentences, stillWord } from './conclusions';
import { lineOf } from './marks';
import { Answer, Words } from './Part';

/** Part 5: what the result hangs on, beside how well each number is known. */
export function AskFirst({ scenario, flips: { rows, first } }: { scenario: Scenario; flips: FlipsResult }) {
  const name = (key: FlipRow['key']) =>
    key === 'labourPerCrabDay' || key === 'equipmentPerCrabDay' ? PARAM_META[key].label : INPUT_META[scenario.product][key].label;
  const sourced = sourcedSentence(rows, first, name);
  const base = rows[0].meanBase;
  const at = lineOf([0, base, ...rows.flatMap((row) => [row.meanLow, row.meanHigh])]);
  return (
    <>
      <Answer sentences={[askFirstSentence(first, name)]} />
      <Words
        sentences={[...(sourced ? [sourced] : []), ...flipsSentences(rows, name), ...stillSentences(scenario, rows, name)]}
        className="mt-2 max-w-[68ch]"
      />
      <p className="mt-6 max-w-[92ch] text-small text-muted">
        Hai cột tiền là trung bình mỗi lô của nhà đầu tư và người nuôi cộng lại, khi dời mức thường gặp nửa đường về mức thấp, rồi nửa
        đường về mức cao. Tiền công và hao mòn thì giảm nửa, rồi tăng gấp rưỡi. Theo số đang nhập là {signedMoney(base)}.
      </p>
      <div className="mt-2 overflow-x-auto">
        <table className="table [&_tr>*]:align-baseline! @max-[720px]:[&_tr>*:not(:last-child)]:pr-1.5! @max-[720px]:[&_tr>*:not(:first-child)]:pl-1.5!">
          <caption className="sr-only">Kết quả khi dời từng con số</caption>
          <thead>
            <tr>
              <th scope="col">Con số</th>
              <th scope="col" className="hidden @min-[720px]:table-cell">
                Nguồn
              </th>
              <th scope="col" className="hidden w-[38%] @min-[720px]:table-cell">
                <span className="sr-only">Hình</span>
              </th>
              <th scope="col" className="is-number">
                <Dot hollow /> Khi thấp hơn
              </th>
              <th scope="col" className="is-number">
                <Dot /> Khi cao hơn
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const still = stillWord(scenario, row.key);
              return (
                <tr key={row.key}>
                  <th scope="row" className={row === first ? 'font-semibold!' : undefined}>
                    {name(row.key)}
                    {row === first && <span className="block text-small font-medium text-link">Nên hỏi trước</span>}
                    {row.flips.length > 0 && <span className="block text-small font-normal text-muted">{rowFlips(row)}</span>}
                    <span className="mt-0.5 block @min-[720px]:hidden">
                      <Badge kind={row.provenance} />
                    </span>
                  </th>
                  <td className="hidden @min-[720px]:table-cell">
                    <Badge kind={row.provenance} />
                  </td>
                  <td className="relative hidden p-0! @min-[720px]:table-cell">
                    <div className="absolute inset-0 mx-5" aria-hidden>
                      <div className="absolute inset-y-0 w-px bg-ink" style={{ left: `${at(0)}%` }} />
                      <div className="absolute inset-y-0 border-l border-dashed border-muted" style={{ left: `${at(base)}%` }} />
                      <div
                        className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-set-a"
                        style={{
                          left: `${Math.min(at(row.meanLow), at(row.meanHigh))}%`,
                          width: `${Math.abs(at(row.meanHigh) - at(row.meanLow))}%`,
                        }}
                      />
                      {!still && (
                        <>
                          <Dot hollow left={at(row.meanLow)} />
                          <Dot left={at(row.meanHigh)} />
                        </>
                      )}
                    </div>
                  </td>
                  {still ? (
                    <td className="is-number text-muted" colSpan={2}>
                      {still}
                    </td>
                  ) : (
                    <>
                      <td className="is-number">{signedMoney(row.meanLow)}</td>
                      <td className="is-number">{signedMoney(row.meanHigh)}</td>
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 hidden text-small text-muted @min-[720px]:block">Vạch liền là hòa vốn. Vạch đứt là theo số đang nhập.</p>
    </>
  );
}

/** The mark of one end: hollow for lower, filled for higher, as in the other charts. */
function Dot({ hollow = false, left }: { hollow?: boolean; left?: number }) {
  const placed = left !== undefined;
  return (
    <span
      aria-hidden
      className={`size-2.5 rounded-full border-2 border-ink ${hollow ? 'bg-white' : 'bg-ink'} ${
        placed ? 'absolute top-1/2 -translate-1/2' : 'mr-1 hidden @min-[720px]:inline-block'
      }`}
      style={placed ? { left: `${left}%` } : undefined}
    />
  );
}
