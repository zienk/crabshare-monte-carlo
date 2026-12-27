import { useId, type ReactNode } from 'react';
import { SourceNote } from './SourceNote';
import type { FieldSpec, Issue, Range3 } from './types';
import { useNumberText } from './useNumberText';

interface CommonFieldProps {
  meta: FieldSpec;
  /** Where this value sits in the scenario, e.g. "inputs.sellPrice". Defaults to `meta.key`. */
  path?: string;
  /** All issues of the scenario; the field picks its own by `path`. */
  issues?: Issue[];
  /** The value differs from the default: the badge says "Đã sửa". */
  edited?: boolean;
  /** Small text with the field, e.g. "Đang dùng: 2%". */
  hint?: ReactNode;
  disabled?: boolean;
}

function FieldName({ meta }: { meta: FieldSpec }) {
  return (
    <>
      {meta.label}
      {meta.unit && <span className="ml-1.5 whitespace-nowrap text-small font-normal text-muted">{meta.unit}</span>}
    </>
  );
}

function FieldHead({ id, meta, edited }: { id: string; meta: FieldSpec; edited?: boolean }) {
  return (
    <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <span id={id} className="font-medium">
        <FieldName meta={meta} />
      </span>
      <SourceNote meta={meta} edited={edited} />
    </div>
  );
}

function FieldMessages({ id, messages }: { id: string; messages: (string | undefined)[] }) {
  const shown = [...new Set(messages.filter((message) => message !== undefined))];
  if (shown.length === 0) return null;
  return (
    <div id={id} role="alert" className="mt-1.5 text-small text-error">
      {shown.map((message) => (
        <p key={message}>{message}</p>
      ))}
    </div>
  );
}

const issueAt = (issues: Issue[] | undefined, path: string) => issues?.find((issue) => issue.path === path)?.message;

export type NumberFieldProps = CommonFieldProps &
  (
    | { optional?: false; value: number; onChange(value: number): void }
    | {
        /** An empty box is allowed and reported as null. */
        optional: true;
        value: number | null;
        onChange(value: number | null): void;
        /** Shown inside the empty box, e.g. "chưa tính". */
        emptyText?: string;
      }
  );

export function NumberField(props: NumberFieldProps) {
  const { meta, path = meta.key, issues, edited, hint, disabled } = props;
  const id = useId();
  const { message, inputProps } = useNumberText({
    value: props.value,
    optional: props.optional,
    limits: meta,
    issue: issueAt(issues, path),
    onChange: (value) => {
      if (props.optional) props.onChange(value);
      else if (value !== null) props.onChange(value);
    },
  });
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-medium">
        <FieldName meta={meta} />
      </label>
      <div className="field-boxes items-center">
        <input
          id={id}
          className="field-input"
          disabled={disabled}
          placeholder={props.optional ? props.emptyText : undefined}
          aria-describedby={message ? `${id}error` : undefined}
          {...inputProps}
        />
        <div className="col-span-2 flex items-center justify-between gap-2">
          <div className="min-w-0 text-small text-muted">{hint}</div>
          <SourceNote meta={meta} edited={edited} />
        </div>
      </div>
      <FieldMessages id={`${id}error`} messages={[message]} />
    </div>
  );
}

const LEVELS = [
  ['low', 'Thấp'],
  ['mode', 'Thường gặp'],
  ['high', 'Cao'],
] as const;

export interface Range3FieldProps extends CommonFieldProps {
  value: Range3;
  onChange(value: Range3): void;
}

/** Low, usual and high value of one uncertain number. */
export function Range3Field({ meta, value, onChange, path = meta.key, issues, edited, hint, disabled }: Range3FieldProps) {
  const id = useId();
  const whole = issueAt(issues, path);
  const optionsFor = (level: keyof Range3) => ({
    value: value[level],
    limits: meta,
    issue: issueAt(issues, `${path}.${level}`),
    onChange: (next: number | null) => next !== null && onChange({ ...value, [level]: next }),
  });
  const low = useNumberText(optionsFor('low'));
  const mode = useNumberText(optionsFor('mode'));
  const high = useNumberText(optionsFor('high'));
  const boxes = { low, mode, high };
  return (
    <div role="group" aria-labelledby={`${id}label`}>
      <FieldHead id={`${id}label`} meta={meta} edited={edited} />
      <div className="field-boxes">
        {LEVELS.map(([level, name]) => (
          <div key={level}>
            <label htmlFor={id + level} className="block text-small text-muted">
              {name}
            </label>
            <input
              id={id + level}
              className="field-input"
              disabled={disabled}
              aria-describedby={boxes[level].message || whole ? `${id}error` : undefined}
              {...boxes[level].inputProps}
            />
          </div>
        ))}
      </div>
      <RangeTrack value={value} />
      <FieldMessages id={`${id}error`} messages={[low.message, mode.message, high.message, whole]} />
      {hint && <div className="mt-1 text-small text-muted">{hint}</div>}
    </div>
  );
}

/** A thin line from the low to the high value with a dot where the usual value falls. */
function RangeTrack({ value: { low, mode, high } }: { value: Range3 }) {
  const ordered = low <= mode && mode <= high;
  const share = high > low ? (mode - low) / (high - low) : 0.5;
  return (
    <div className="relative mx-1 mt-2.5 h-2" aria-hidden>
      <div className="absolute inset-x-0 top-[3.5px] h-px bg-set-a" />
      {[0, 1].map((end) => (
        <div key={end} className="absolute top-px h-1.5 w-px bg-set-a" style={{ left: `calc(${end * 100}% - ${end}px)` }} />
      ))}
      {ordered && (
        <div className="absolute top-0 size-2 -translate-x-1/2 rounded-full bg-ink" style={{ left: `${share * 100}%` }} />
      )}
    </div>
  );
}
