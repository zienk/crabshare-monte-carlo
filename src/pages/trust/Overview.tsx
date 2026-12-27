import { goTo, type PartId } from './Part';

export interface CheckLine {
  part: PartId;
  name: string;
  /** What it gave just now, or how far it is. */
  result: string;
  /** The check found something the reader must know. */
  alarm?: boolean;
}

/** All checks with their results, before the details of each. The names lead to them. */
export function Overview({ checks }: { checks: CheckLine[] }) {
  return (
    <div className="mt-8 grid gap-x-14 gap-y-8 border-t border-hairline pt-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div>
        <h2 className="text-section font-semibold">Đã kiểm</h2>
        <p className="mt-0.5 text-small text-muted">Máy bạn làm lại các phép kiểm này mỗi khi mở trang. Bấm vào tên để xem kỹ.</p>
        <ul className="mt-2 divide-y divide-hairline">
          {checks.map(({ part, name, result, alarm }) => (
            <li key={part} className="flex flex-wrap items-baseline justify-between gap-x-6 py-2">
              <button type="button" className="link text-left" onClick={() => goTo(part)}>
                {name}
              </button>
              <span className={`${alarm ? 'text-loss' : ''} font-semibold`}>{result}</span>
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
              Chưa có lô nào.{' '}
              <button type="button" className="link" onClick={() => goTo('lo-that')}>
                Xem sẽ so thế nào
              </button>
            </span>
          </li>
          <li className="py-2">
            <span className="font-medium">Hỏi chủ trại</span>
            <span className="block text-muted">Chưa hỏi. Cần 2–3 chủ trại xem kết quả có hợp lý không.</span>
          </li>
        </ul>
      </div>
    </div>
  );
}
