import { Fragment } from 'react';
import type { Async } from '../../state/useSimulation';
import { Disclosure, formatNumber } from '../../ui';
import { PARTY_NAME, RunError } from '../shared';
import { Part, Proof } from './Part';
import { closest, PYTHON_CASES, PYTHON_DATE, PYTHON_RUNS, type CheckRow, type PythonCase } from './python';

export type PythonResult = Partial<Record<PythonCase, CheckRow[]>>;

const GROUP_NAME = { ...PARTY_NAME, events: 'Sự cố' };
const GROUP_ORDER = ['investor', 'farmer', 'platform', 'events'] as const;

/** "84 số, 0 số vượt ngưỡng" */
export function pythonCount(results: PythonResult): string {
  const rows = Object.values(results).flat();
  return `${rows.length} số, ${rows.filter(({ ok }) => !ok).length} số vượt ngưỡng`;
}

export function PythonPart({ results, run, failed }: { results: PythonResult; run: Async<unknown>; failed: boolean }) {
  const death = results['meat-default']?.find(({ label }) => label === 'Lô chết hàng loạt');
  const zeros = Object.values(results).flat().filter(({ ours, python }) => ours === 0 && python === 0).length;
  return (
    <Part
      id="python"
      title="So với bản Python viết riêng"
      note={`Một chương trình khác, viết bằng Python từ bản mô tả mô hình mà không xem code của công cụ này. Kết quả của nó được lưu sẵn từ ngày ${PYTHON_DATE}, máy bạn chỉ chạy lại bên này rồi so. Mỗi bên chạy ${formatNumber(PYTHON_RUNS)} lô cho mỗi trường hợp, luôn với bộ số mặc định.`}
    >
      <RunError run={run} />
      <div className="divide-y divide-hairline border-y border-hairline">
        {PYTHON_CASES.map(({ key, name, term }, i) => {
          const rows = results[key];
          return (
            <Disclosure
              key={key}
              defaultOpen={i === 0}
              title={
                <span>
                  {name}
                  {term && <span className="ml-1.5 text-small font-normal text-muted">{term}</span>}
                </span>
              }
              note={rows ? <Summary rows={rows} /> : failed ? 'chưa tính được' : 'đang tính…'}
            >
              {rows ? <CheckTable name={name} rows={rows} /> : <div className="h-[900px]" />}
            </Disclosure>
          );
        })}
      </div>
      <p className="mt-3 max-w-[100ch] text-small text-pretty text-muted">
        Hai bên bốc số ngẫu nhiên khác nhau nên không thể trùng khít. Ngưỡng cho phép là 4 lần sai số do may rủi của hai bên gộp lại (sai số chuẩn).
        {zeros > 0 && ` Có ${zeros} số bằng 0 ở cả hai bên, như CrabShare lỗ khi chưa nhập chi phí, nên khớp là đương nhiên.`}
      </p>
      <Proof
        shows="Mô hình một lô có được viết đúng theo bản mô tả không. Hai chương trình viết riêng mà ra cùng kết quả thì khó cùng sai một chỗ."
        not={
          <>
            Bản mô tả có đúng với ngoài đời không: nó sai thì cả hai cùng sai. Lệch nhỏ hơn ngưỡng cũng không thấy được
            {death && <>, ví dụ số lô chết hàng loạt lệch dưới {formatNumber(death.limit, 2)} trên 100 lô</>}.
          </>
        }
      />
    </Part>
  );
}

function Summary({ rows }: { rows: CheckRow[] }) {
  const over = rows.filter(({ ok }) => !ok).length;
  if (over > 0) return `${over} trên ${rows.length} số vượt ngưỡng`;
  return (
    <>
      <span className="whitespace-nowrap">{rows.length} số đều trong ngưỡng</span>
      <span className="max-sm:hidden">, lệch nhiều nhất bằng {formatNumber(100 * closest(rows))}% ngưỡng</span>
    </>
  );
}

// On phones the name of a number stands above its four values.
const ROW = 'max-sm:grid max-sm:grid-cols-[1.1fr_1.1fr_0.9fr_0.9fr] max-sm:border-b max-sm:border-hairline max-sm:py-2 max-sm:[&>*]:border-0 max-sm:[&>*]:p-0 max-sm:[&>*]:shadow-none';

const text = (value: number, unit: CheckRow['unit'], sign = false) =>
  unit === 'đ' ? `${formatNumber(value, 0, { sign })}\u00a0đ` : formatNumber(value, 2, { sign, fixed: true });

function CheckTable({ name, rows }: { name: string; rows: CheckRow[] }) {
  const caption = `So công cụ này với bản Python: ${name}`;
  return (
    <div className="overflow-x-auto" role="region" aria-label={caption} tabIndex={0}>
      <table className="table max-sm:block max-sm:text-small max-sm:[&>*]:block">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className={ROW}>
            <th scope="col" className="max-sm:hidden">
              Số đem so
            </th>
            {['Công cụ này', 'Bản Python', 'Chênh lệch', 'Ngưỡng cho phép'].map((label) => (
              <th key={label} scope="col" className="is-number max-sm:pl-2! max-sm:whitespace-normal!">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {GROUP_ORDER.map((group) => (
            <Fragment key={group}>
              <tr className="max-sm:block max-sm:border-b max-sm:border-hairline">
                <th scope="colgroup" colSpan={5} className="pt-4 font-semibold! max-sm:block max-sm:border-0 max-sm:text-body">
                  {GROUP_NAME[group]}
                </th>
              </tr>
              {rows
                .filter((row) => row.group === group)
                .map(({ label, term, unit, ours, python, limit, ok }) => (
                  <tr key={label} className={ROW}>
                    <th scope="row" className="font-normal! max-sm:col-span-4">
                      {label}
                      {unit === 'per100' && ', trên 100'}
                      {term && <span className="ml-1.5 text-small whitespace-nowrap text-muted">{term}</span>}
                    </th>
                    <td className="is-number">{text(ours, unit)}</td>
                    <td className="is-number">{text(python, unit)}</td>
                    <td className={`is-number ${ok ? '' : 'font-semibold text-error'}`}>
                      {text(ours - python, unit, true)}
                      {!ok && ', vượt'}
                    </td>
                    <td className="is-number text-muted">{text(limit, unit)}</td>
                  </tr>
                ))}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
