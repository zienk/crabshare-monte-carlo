import type { ReactNode } from 'react';
import { Disclosure } from '../../ui';

export interface FieldGroupProps {
  title: string;
  /** Number of fields that differ from the default. */
  edited: number;
  /** Number of fields with a mistake. */
  wrong: number;
  defaultOpen?: boolean;
  children: ReactNode;
}

/** A group of fields that also tells, when closed, that something inside was changed or is wrong. */
export function FieldGroup({ title, edited, wrong, defaultOpen = true, children }: FieldGroupProps) {
  let note: ReactNode;
  if (wrong > 0) note = <span className="text-error">{wrong} ô nhập sai</span>;
  else if (edited > 0) note = `${edited} số đã sửa`;
  return (
    <Disclosure title={title} note={note} defaultOpen={defaultOpen}>
      <div className="space-y-5">{children}</div>
    </Disclosure>
  );
}
