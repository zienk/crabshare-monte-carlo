import type { ReactNode } from 'react';
import type { Async } from '../../state/useSimulation';
import { Button, Notice } from '../../ui';

export interface PartProps<T> {
  run: Async<T>;
  /** Least height while there is nothing to show yet, close to that of the result, so nothing below jumps. */
  room: string;
  children(data: T): ReactNode;
}

/** One question of the page: waits, shows its result, dims it while a newer one is on its way, or offers to try again. */
export function Part<T>({ run: { data, status, error, retry }, room, children }: PartProps<T>) {
  const failed = status === 'error';
  return (
    <div aria-busy={!failed && status !== 'done'} className={data === null ? room : undefined}>
      {failed && (
        <div className={data === null ? undefined : 'mb-6'}>
          <Notice kind="error" action={<Button onClick={retry}>Thử lại</Button>}>
            Chưa tính được phần này. {data !== null && 'Số bên dưới là của lần tính trước. '}
            {error}
          </Notice>
        </div>
      )}
      {data === null && !failed && <p className="text-muted">Đang tính…</p>}
      {data !== null && <div className={`transition-opacity duration-150 ${status === 'done' ? '' : 'opacity-55'}`}>{children(data)}</div>}
    </div>
  );
}

/** For a table in a narrow place: less room between the columns, and none kept for the names. */
export const TIGHT =
  '[&_tr>*]:px-1.5! [&_tr>*:first-child]:pl-0! [&_tr>*:last-child]:pr-0! [&_tbody_th]:min-w-0!';

/** Sentences as one paragraph. An amount is never split from its unit at the end of a line. */
export function Words({ sentences, className = 'max-w-[68ch]' }: { sentences: string[]; className?: string }) {
  return <p className={`text-pretty ${className}`}>{sentences.join(' ').replace(/(\d) (đ|triệu|trên)/g, '$1\u00a0$2')}</p>;
}

/** The short answer under the question of a section. */
export const Answer = ({ sentences }: { sentences: string[] }) => <Words sentences={sentences} className="max-w-[60ch] text-section" />;

/** A smaller question inside a section. */
export function Topic({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <section className="mt-10">
      <h3 className="font-semibold">{title}</h3>
      {note && <p className="mt-0.5 max-w-[68ch] text-small text-pretty text-muted">{note}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}
