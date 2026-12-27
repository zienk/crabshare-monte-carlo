import { useId, type ReactNode } from 'react';

export interface SegmentedOption<T extends string | number> {
  value: T;
  label: string;
  /** A figure under the label, e.g. "+1,78 triệu". With it the switch becomes a row of columns. */
  figure?: ReactNode;
  /** A small line under the figure. */
  note?: ReactNode;
}

export interface SegmentedProps<T extends string | number> {
  /** Names the choice for screen readers. */
  label: string;
  options: SegmentedOption<T>[];
  value: T;
  onChange(value: NoInfer<T>): void;
  /** Take the full width with equal parts. */
  fill?: boolean;
}

export function Segmented<T extends string | number>({ label, options, value, onChange, fill = false }: SegmentedProps<T>) {
  const name = useId();
  const columns = options.some((option) => option.figure !== undefined);
  return (
    <div role="radiogroup" aria-label={label} className={columns ? 'columns' : `segmented ${fill ? 'segmented--fill' : ''}`}>
      {options.map((option) => (
        <label key={option.value} className={columns ? 'columns__option' : 'segmented__option'}>
          <input
            type="radio"
            className="sr-only"
            name={name}
            checked={option.value === value}
            onChange={() => onChange(option.value)}
          />
          {columns ? (
            <>
              <span className={option.value === value ? 'font-medium' : 'text-muted'}>{option.label}</span>
              <span className="columns__figure">{option.figure}</span>
              {option.note && <span className="text-small text-muted">{option.note}</span>}
            </>
          ) : (
            option.label
          )}
        </label>
      ))}
    </div>
  );
}
