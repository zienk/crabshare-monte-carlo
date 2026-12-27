import type { ReactNode } from 'react';
import { Segmented, SourceNote, type SegmentedOption, type SourceNoteProps } from '../../ui';

export interface ChoiceFieldProps<T extends string | number> {
  meta: SourceNoteProps['meta'];
  options: SegmentedOption<T>[];
  value: T;
  onChange(value: NoInfer<T>): void;
  edited?: boolean;
  /** Small text under the choice, e.g. "Đang dùng: không". */
  hint?: ReactNode;
}

/** A setting with a few fixed choices, headed like the number fields. */
export function ChoiceField<T extends string | number>({ meta, edited, hint, ...choice }: ChoiceFieldProps<T>) {
  return (
    <div>
      <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="font-medium">{meta.label}</span>
        <SourceNote meta={meta} edited={edited} />
      </div>
      <Segmented label={meta.label} fill {...choice} />
      {hint && <div className="mt-1.5 text-small text-muted">{hint}</div>}
    </div>
  );
}
