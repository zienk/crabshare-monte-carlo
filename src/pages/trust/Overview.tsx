import { goTo, type PartId } from './Part';

export interface CheckLine {
  part: PartId;
  name: string;
  /** What it gave just now, or how far it is. */
  result: string;
  /** A line of its own under the name, always there so nothing moves when it changes. */
  detail?: string;
  /** The check found something the reader must know. */
  alarm?: boolean;
  /** For the checks of the arithmetic itself: whether it passed. Undefined while it works or after it failed to run. */
  passed?: boolean;
}

/** What may be said about the arithmetic right now. */
export function headline(checks: Pick<CheckLine, 'passed'>[], failed: boolean): string {
  if (checks.some(({ passed }) => passed === false)) return 'Có phép kiểm không đạt, chưa nên tin kết quả';
  if (checks.every(({ passed }) => passed)) return 'Phép tính đã được kiểm, dự báo thì chưa';
  return failed ? 'Chưa kiểm xong phép tính, dự báo cũng chưa' : 'Đang kiểm phép tính, dự báo thì chưa';
}

/** The day the right column was last true: change it, and the two lines, once either is done. */
const TODAY = '28/12/2026';

/** All checks with their results, before the details of each. The names lead to them. */
export function Overview({ checks }: { checks: CheckLine[] }) {
  return (
    <div className="mt-8 grid gap-x-14 gap-y-8 border-t border-hairline pt-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div>
        <h2 className="text-section font-semibold">Đã kiểm</h2>
        <p className="mt-0.5 text-small text-muted">Máy bạn tính lại mỗi khi mở trang, rồi so với đáp án lưu sẵn của C# và Python. Bấm vào tên để xem kỹ.</p>
        <ul className="mt-2 divide-y divide-hairline">
          {checks.map(({ part, name, result, detail, alarm }) => (
            <li key={part} className="flex flex-wrap items-baseline justify-between gap-x-6 py-2">
              <button type="button" className="link text-left" onClick={() => goTo(part)}>
                {name}
              </button>
              <span className={`${alarm ? 'text-loss' : ''} font-semibold`}>{result}</span>
              {detail && <span className="basis-full text-muted">{detail}</span>}
            </li>
          ))}
        </ul>
        <p className="mt-3">
          Muốn tự bấm máy tính kiểm lại?{' '}
          <button type="button" className="link" onClick={() => goTo('mot-lo')}>
            Giải một lô từng bước
          </button>
        </p>
      </div>
      <div>
        <h2 className="text-section font-semibold">Chưa kiểm được</h2>
        <p className="mt-0.5 text-small text-muted">Máy không làm thay được hai việc này.</p>
        <ul className="mt-2 divide-y divide-hairline">
          <li className="py-2">
            <span className="font-medium">So với lô cua thật</span>
            <span className="block text-muted">
              Chưa có lô nào, tính tới {TODAY}.{' '}
              <button type="button" className="link" onClick={() => goTo('lo-that')}>
                Xem sẽ so thế nào
              </button>
            </span>
          </li>
          <li className="py-2">
            <span className="font-medium">Hỏi chủ trại</span>
            <span className="block text-muted">Chưa hỏi, tính tới {TODAY}. Cần 2–3 chủ trại xem kết quả có hợp lý không.</span>
          </li>
        </ul>
      </div>
    </div>
  );
}
