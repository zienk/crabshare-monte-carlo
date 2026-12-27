import { formatNumber } from './format';

export interface NumberLimits {
  min: number;
  max: number;
  step: number;
}

const GROUPED = /^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/;
const PLAIN = /^\d+(,\d+)?$/;
const DOT_DECIMAL = /^\d+\.\d+$/;
/** Four digits or more, then a dot and exactly three digits: could mean either, so it is refused. */
const AMBIGUOUS = /^[1-9]\d{3,}\.\d{3}$/;

/**
 * Reads a number typed in Vietnamese notation: dots group thousands, a comma is
 * the decimal sign. A single dot that cannot be a thousands dot ("0.55", "12.5")
 * is read as a decimal. Returns null for anything else.
 */
export function parseNumber(text: string): number | null {
  const trimmed = text.trim();
  const negative = /^[-−]/.test(trimmed);
  const body = negative ? trimmed.slice(1) : trimmed;
  let plain: string;
  if (GROUPED.test(body) || PLAIN.test(body)) plain = body.replaceAll('.', '').replace(',', '.');
  else if (DOT_DECIMAL.test(body) && !AMBIGUOUS.test(body)) plain = body;
  else return null;
  const value = Number(plain);
  if (!Number.isFinite(value)) return null;
  return negative && value !== 0 ? -value : value;
}

/** The text a field shows for a value; `parseNumber` reads it back unchanged. */
export function formatInput(value: number | null): string {
  return value === null || !Number.isFinite(value) ? '' : formatNumber(value, 6);
}

function decimals(value: number): number {
  const text = String(value);
  const dot = text.indexOf('.');
  return dot < 0 ? 0 : text.length - dot - 1;
}

/** One press of an arrow key: a step up or down, kept inside the limits. */
export function stepNumber(value: number, direction: 1 | -1, { min, max, step }: NumberLimits): number {
  const digits = Math.min(6, Math.max(decimals(step), decimals(value)));
  return Math.min(max, Math.max(min, Number((value + direction * step).toFixed(digits))));
}

/** The message for text that is not a number, with an example that suits the field: its last good value where possible. */
export function notANumber(value: number | null, { min, max, step }: NumberLimits): string {
  const isUsable = value !== null && value !== 0 && value >= min && value <= max;
  return `Nhập một số, ví dụ ${formatInput(isUsable ? value : Math.min(max, Math.max(min, 10 * step)))}`;
}
