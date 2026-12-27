import { createContext, useContext, useEffect, useState, type InputHTMLAttributes } from 'react';
import { formatInput, parseNumber, stepNumber } from './number';

export const NOT_A_NUMBER = 'Nhập một số, ví dụ 350.000';

/** How long typing has to pause before a new message appears, so "0," on the way to "0,55" does not flash one. */
const SETTLE_MS = 400;

/**
 * Change this value to make every field below drop what is typed in it and show its
 * value again. Needed for "Đặt lại mặc định", opening a file and switching product:
 * a field holding "abc" cannot tell that the scenario was replaced when its own number stays the same.
 */
export const FieldRevision = createContext<string | number>(0);

/** Called with 1 when a field starts to hold text that is not a number, and with -1 when that ends. */
export const UnreadableFields = createContext<(change: 1 | -1) => void>(() => {});

interface NumberTextOptions {
  value: number | null;
  onChange(value: number | null): void;
  limits: { min: number; max: number; step: number };
  /** Empty text means null instead of a mistake. */
  optional?: boolean;
  /** A message from validation, shown once the text itself is readable. */
  issue?: string;
}

/** Text state of one number box. Emits only readable numbers and keeps whatever else was typed. */
export function useNumberText({ value, onChange, limits, optional = false, issue }: NumberTextOptions): {
  /** Shown under the field; undefined when all is well or the person is still typing. */
  message: string | undefined;
  inputProps: InputHTMLAttributes<HTMLInputElement>;
} {
  const revision = useContext(FieldRevision);
  const read = (raw: string) => (optional && raw.trim() === '' ? { value: null } : { value: parseNumber(raw), required: true });
  const isReadable = (raw: string) => {
    const result = read(raw);
    return result.value !== null || !result.required;
  };

  const [text, setText] = useState(() => formatInput(value));
  const [seen, setSeen] = useState({ value, revision });
  if (seen.revision !== revision || !Object.is(seen.value, value)) {
    setSeen({ value, revision });
    if (seen.revision !== revision || !isReadable(text) || read(text).value !== value) setText(formatInput(value));
  }

  const [focused, setFocused] = useState(false);
  const [settled, setSettled] = useState(true);
  const problem = isReadable(text) ? issue : NOT_A_NUMBER;
  useEffect(() => {
    if (!problem) setSettled(false);
    else if (!focused) setSettled(true);
    else {
      const timer = setTimeout(() => setSettled(true), SETTLE_MS);
      return () => clearTimeout(timer);
    }
  }, [problem, focused, text]);
  const message = settled ? problem : undefined;

  const report = useContext(UnreadableFields);
  const unreadable = !isReadable(text);
  useEffect(() => {
    if (!unreadable) return;
    report(1);
    return () => report(-1);
  }, [unreadable, report]);

  const accept = (raw: string) => {
    setText(raw);
    if (isReadable(raw)) onChange(read(raw).value);
  };

  return {
    message,
    inputProps: {
      type: 'text',
      // The number keys of an iPhone have no minus sign.
      inputMode: limits.min < 0 ? 'text' : 'decimal',
      autoComplete: 'off',
      spellCheck: false,
      value: text,
      'aria-invalid': message !== undefined,
      onChange: (event) => accept(event.currentTarget.value),
      onFocus: () => setFocused(true),
      onBlur: () => {
        setFocused(false);
        if (isReadable(text)) setText(formatInput(read(text).value));
      },
      onKeyDown: (event) => {
        if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
        event.preventDefault();
        const from = read(text).value ?? value ?? limits.min;
        accept(formatInput(stepNumber(from, event.key === 'ArrowUp' ? 1 : -1, limits)));
      },
    },
  };
}
