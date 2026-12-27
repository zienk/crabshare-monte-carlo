const format = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 6 });

// 1234567.5 → "1.234.567,5", with a true minus sign.
export const vi = (x: number): string => format.format(x).replace('-', '−');
