import type { ReactNode } from 'react';
import { Section, type SectionProps } from '../../ui';

export type PartId = 'on-dinh' | 'ket-luan' | 'ma-csharp' | 'python' | 'nghien-cuu' | 'mot-lo' | 'cuc-doan' | 'lo-that';

/** A section that `goTo` can bring into view. The address stays as it is, because it names the tab. */
export function Part({ id, title, ...rest }: Omit<SectionProps, 'title'> & { id: PartId; title: string }) {
  return (
    <Section
      {...rest}
      title={
        <span id={id} tabIndex={-1} className="scroll-mt-[calc(var(--bar)+24px)] outline-none">
          {title}
        </span>
      }
    />
  );
}

export function goTo(id: PartId): void {
  const heading = document.getElementById(id)!;
  heading.scrollIntoView();
  heading.focus({ preventScroll: true });
}

/** What a check shows, always beside what it does not show. */
export function Proof({ shows, not }: { shows: ReactNode; not: ReactNode }) {
  return (
    <dl className="mt-6 grid gap-x-14 gap-y-4 sm:grid-cols-2">
      <div>
        <dt className="font-medium">Cho biết</dt>
        <dd className="text-pretty">{shows}</dd>
      </div>
      <div>
        <dt className="font-medium">Chưa cho biết</dt>
        <dd className="text-pretty">{not}</dd>
      </div>
    </dl>
  );
}

/** Smaller type and spacing on phones, so a table keeps its main columns in sight. */
export function Compact({ children }: { children: ReactNode }) {
  return <div className="max-sm:text-small max-sm:[&_tbody_th]:min-w-0 max-sm:[&_td]:pl-3 max-sm:[&_td]:pr-0 max-sm:[&_th]:pr-0 max-sm:[&_th:not(:first-child)]:pl-3">{children}</div>;
}

/** Dims what belongs to the run before while a new one works. */
export function Fade({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <div aria-busy={busy} className="transition-opacity duration-150" style={{ opacity: busy ? 0.55 : 1 }}>
      {children}
    </div>
  );
}
