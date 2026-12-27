const MINUS = '−';
const MISSING = '–';

const formatters = new Map<string, Intl.NumberFormat>();

function digitsFormat(digits: number, fixed: boolean): Intl.NumberFormat {
  const key = `${digits}${fixed}`;
  let format = formatters.get(key);
  if (!format) {
    format = new Intl.NumberFormat('vi-VN', {
      minimumFractionDigits: fixed ? digits : 0,
      maximumFractionDigits: digits,
    });
    formatters.set(key, format);
  }
  return format;
}

export interface NumberOptions {
  /** Put "+" before positive numbers. */
  sign?: boolean;
  /** Keep trailing zeros, so a column of numbers lines up. */
  fixed?: boolean;
}

/** `digits` is the largest number of decimals: 0.55 → "0,55", 350000 → "350.000". */
export function formatNumber(value: number, digits = 0, { sign = false, fixed = false }: NumberOptions = {}): string {
  if (!Number.isFinite(value)) return MISSING;
  const text = digitsFormat(digits, fixed).format(Math.abs(value));
  if (!/[1-9]/.test(text)) return text;
  return (value < 0 ? MINUS : sign ? '+' : '') + text;
}

/** "1,25 triệu" from one million up (three meaningful digits), "12.300 đ" below. */
export function formatMoney(value: number, { sign = false }: { sign?: boolean } = {}): string {
  if (!Number.isFinite(value)) return MISSING;
  const size = Math.round(Math.abs(value));
  if (size < 1_000_000) return `${formatNumber(Math.sign(value) * size, 0, { sign })} đ`;
  const millions = size / 1_000_000;
  const digits = millions < 10 ? 2 : millions < 100 ? 1 : 0;
  return `${formatNumber(Math.sign(value) * millions, digits, { sign })} triệu`;
}

/** A share between 0 and 1 as a count out of 100. Never rounds a possible event to 0 or 100. */
export function formatPer100(share: number): string {
  if (!Number.isFinite(share)) return MISSING;
  // The tiny addition undoes binary error, so 0.145 counts as 14.5 and rounds up.
  const count = Math.round(share * 100 + 1e-9);
  if (count === 0 && share > 0) return '<1';
  if (count === 100 && share < 1) return '>99';
  return String(count);
}
