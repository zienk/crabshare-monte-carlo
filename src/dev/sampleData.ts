import type { DriverLabel, DriverRow, FanPoint, HeatAxis, HeatCell, LineSeries } from '../charts';
import { normalQuantile } from '../engine/dist';
import { formatNumber, formatPer100, type FieldSpec } from '../ui';

/** Fixed numbers for the gallery, close to what the simulator gives for roe crabs. */
const million = (v: number) => Math.round(v * 1_000_000);

const LOSSES = [-8.4, -7.1, -5.9, -4.8, -3.6, -2.9, -2.3, -1.9, -1.55, -1.25, -1.0, -0.78, -0.58, -0.4, -0.24, -0.09];

/** 100 results from −8.4 to +5.5 million, 16 of them losses. */
export const INVESTOR = [
  ...LOSSES.map(million),
  ...Array.from({ length: 84 }, (_, i) => million(1.552 + 1.532 * normalQuantile((i + 16.5) / 100))),
];

export const FARMER = Array.from({ length: 100 }, (_, i) => million(-1.05 + 0.52 * normalQuantile((i + 0.5) / 100)));

export const PLATFORM = Array.from({ length: 100 }, (_, i) => 285_000 + Math.round(48_000 * normalQuantile((i + 0.5) / 100)));

export const ODD_RACKS: { name: string; values: number[] }[] = [
  { name: 'Mọi lô giống nhau', values: Array(100).fill(-1_050_000) },
  { name: 'Mọi lô đều lỗ', values: INVESTOR.map((v) => v - million(6)) },
  { name: 'Mọi lô đều lời', values: PLATFORM },
  { name: 'Vài lô vượt rất xa', values: [-900_000_000, ...INVESTOR.slice(1, 99), 700_000_000] },
  { name: 'Mọi lô đúng 0 đồng', values: Array(100).fill(0) },
  { name: 'Chưa có kết quả', values: [] },
];

const DAN_TRI = {
  title: 'Dân trí, 19/10/2026',
  url: 'https://dantri.com.vn/kinh-doanh/xuat-khau-tang-manh-cua-ca-mau-hon-1-trieu-dong-moi-kg-van-lo-thieu-dau-ra-20261018165126784.htm',
};

export const FIELDS: Record<'survivalPct' | 'sellPrice' | 'gainPerDayG' | 'feedActual' | 'preorderPct' | 'labour' | 'fee', FieldSpec> = {
  survivalPct: {
    key: 'survivalPct', label: 'Tỷ lệ sống', unit: '%', min: 0, max: 100, step: 1, provenance: 'source',
    help: 'Số cua còn sống khi thu hoạch nếu không có sự cố.',
    note: 'Hai đầu lấy từ nghiên cứu nuôi vỗ cua gạch ở Cà Mau: 54,3% ở độ mặn 5‰ và 95,8% ở 25‰. Mức thường gặp do nhóm chọn.',
    sources: [{ title: 'Nguyễn Việt Bắc và cộng sự (2024), Tạp chí Nông nghiệp và Phát triển', url: 'https://jad.hcmuaf.edu.vn/index.php/jad/article/view/1100' }],
  },
  sellPrice: {
    key: 'sellPrice', label: 'Giá bán', unit: 'đ/kg', min: 1_000, max: 5_000_000, step: 10_000, provenance: 'source',
    help: 'Giá chào khi mở lô, giữ nguyên tới lúc bán.',
    note: 'Giá cua gạch tại Cà Mau trong năm 2026.',
    sources: [DAN_TRI, { title: 'Đại Đoàn Kết, 6/10/2026', url: 'https://daidoanket.vn/gia-cua-mien-tay-on-dinh-nguoi-nuoi-phan-khoi.html' }],
  },
  gainPerDayG: {
    key: 'gainPerDayG', label: 'Tăng trọng', unit: 'g/ngày', min: 0, max: 10, step: 0.01, provenance: 'source',
    help: 'Mỗi con nặng thêm bao nhiêu gam một ngày.', note: 'Lấy từ nghiên cứu ở Cà Mau.', sources: [],
  },
  feedActual: {
    key: 'feedActual', label: 'Thức ăn thực tế', unit: 'đ/con/ngày', min: 0, max: 100_000, step: 50, provenance: 'partial',
    help: 'Tiền thức ăn người nuôi thật sự trả.',
    note: 'Đầu cao có nguồn. Đầu thấp tính từ định mức của hệ thống.',
    sources: [{ title: 'Tép Bạc, 26/10/2022', url: 'https://tepbac.com/tin-tuc/full/ha-noi-them-mo-hinh-thanh-cong-nuoi-cua-bien-trong-hop-nhua-34279.html' }],
  },
  preorderPct: {
    key: 'preorderPct', label: 'Phần đặt trước', unit: '% số con', min: 0, max: 50, step: 1, provenance: 'assumption',
    help: 'Số cua đã có người đặt mua trước khi thu hoạch.', note: 'Nhóm tự đặt. Hệ thống cho tối đa 50%.', sources: [],
  },
  labour: {
    key: 'labourPerCrabDay', label: 'Tiền công', unit: 'đ/con/ngày', min: 0, max: 100_000, step: 50, provenance: 'assumption',
    help: 'Công chăm sóc của người nuôi.', note: 'Chưa có số liệu, để trống thì tính là 0.', sources: [],
  },
  fee: {
    key: 'platformFeePct', label: 'Phí nền tảng', unit: '% doanh thu', min: 0, max: 20, step: 0.5, provenance: 'system',
    help: 'Phần doanh thu CrabShare giữ lại.', note: 'Quy tắc đang chạy trong CrabShare, đọc từ code tại commit 2a0dd2bf.', sources: [],
  },
};

const event = (name: string): DriverLabel => ({ name, low: 'không xảy ra', high: 'có xảy ra' });

export const DRIVER_LABELS: Record<string, DriverLabel> = {
  sellPrice: { name: 'Giá bán' },
  massDeath: event('Chết hàng loạt'),
  survivalPct: { name: 'Tỷ lệ sống' },
  buyPrice: { name: 'Giá mua cua' },
  sellThroughPct: { name: 'Bán hết trong 14 ngày' },
  surplusDiscountPct: { name: 'Mức giảm khi bán xả' },
  days: { name: 'Thời gian nuôi' },
  buyerDefault: event('Người đặt trước bỏ cọc'),
  gainPerDayG: { name: 'Tăng trọng' },
  grade2Pct: { name: 'Cua loại 2' },
};

export const DRIVERS: DriverRow[] = [
  { key: 'sellPrice', lossLow: 0.71, lossHigh: 0.004, constant: false },
  { key: 'massDeath', lossLow: 0.118, lossHigh: 0.96, constant: false },
  { key: 'survivalPct', lossLow: 0.39, lossHigh: 0.07, constant: false },
  { key: 'buyPrice', lossLow: 0.09, lossHigh: 0.25, constant: false },
  { key: 'sellThroughPct', lossLow: 0.21, lossHigh: 0.13, constant: false },
  { key: 'surplusDiscountPct', lossLow: 0.15, lossHigh: 0.18, constant: false },
  { key: 'days', lossLow: 0.16, lossHigh: 0.16, constant: false },
  { key: 'buyerDefault', lossLow: 0.159, lossHigh: 0.143, constant: false },
  { key: 'gainPerDayG', lossLow: 0.16, lossHigh: 0.16, constant: true },
  { key: 'grade2Pct', lossLow: 0.16, lossHigh: 0.16, constant: true },
];

const FEES = Array.from({ length: 11 }, (_, i) => i);

export const SWEEP: LineSeries[] = [
  { key: 'investor', label: 'Nhà đầu tư', points: FEES.map((x) => ({ x, y: million(1.78 - 0.112 * x) })) },
  { key: 'farmer', label: 'Người nuôi', points: FEES.map((x) => ({ x, y: million(-1.02 - 0.028 * x) })) },
];

export const RULE_SETS: LineSeries[] = [
  { key: 'a', label: 'Bộ A', tone: 'grey', points: [350, 400, 450, 500, 550, 600, 650, 700, 750, 800, 850].map((x, i) => ({ x, y: [94, 81, 60, 39, 23, 13, 8, 6, 5, 5, 5][i] })) },
  { key: 'b', label: 'Bộ B', tone: 'ink', points: [350, 400, 450, 500, 550, 600, 650, 700, 750, 800, 850].map((x, i) => ({ x, y: [97, 88, 71, 51, 33, 20, 12, 8, 6, 5, 5][i] })) },
];

const RUNS = Array.from({ length: 40 }, (_, i) => 2_500 * (i + 1));

export const CONVERGENCE: LineSeries[] = [
  {
    key: 'loss',
    label: 'Số lô lỗ',
    points: RUNS.map((x, i) => {
      const y = 15.62 + (Math.sin(i * 1.7) + Math.cos(i * 0.6)) * (28 / Math.sqrt(x));
      const margin = (1.96 * Math.sqrt(0.156 * 0.844) * 100) / Math.sqrt(x);
      return { x, y, low: y - margin, high: y + margin };
    }),
  },
];

export const PORTFOLIO: LineSeries[] = [
  { key: 'loss', label: 'Khả năng lỗ', points: [1, 2, 3, 5, 10, 20, 50].map((n, i) => ({ x: `${n} lô`, y: [15.6, 12.1, 10.4, 8.2, 6.1, 4.9, 4.2][i] })) },
];

export const FAN: FanPoint[] = Array.from({ length: 12 }, (_, i) => {
  const middle = -10 + i * 1.65;
  const spread = Math.sqrt(i) * 2.1;
  return {
    month: i + 1,
    p5: million(middle - 1.645 * spread),
    p25: million(middle - 0.674 * spread),
    p50: million(middle),
    p75: million(middle + 0.674 * spread),
    p95: million(middle + 1.645 * spread),
  };
});

export const PAY: HeatAxis = {
  name: 'Hệ thống trả mỗi con mỗi ngày, đ',
  items: Array.from({ length: 13 }, (_, i) => ({ key: String(500 + 100 * i), label: formatNumber(500 + 100 * i) })),
};
export const SHARE: HeatAxis = { name: 'Phần người nuôi', items: [10, 15, 20, 25, 30].map((v) => ({ key: String(v), label: `${v}%` })) };

/** Loss shares of both parties for each rule set; two sets are missing. */
export const RULE_GRID: HeatCell[] = SHARE.items.flatMap(({ key: share }) =>
  PAY.items.flatMap(({ key: pay }) => {
    if (share === '10' && Number(pay) <= 600) return [];
    const investor = 0.1 + 0.0004 * (Number(pay) - 500) + 0.0022 * Number(share);
    const farmer = 1 / (1 + Math.exp((Number(pay) - 1_150 + 9 * (Number(share) - 20)) / 130));
    return [
      {
        row: share,
        column: pay,
        value: Math.max(investor, farmer),
        numbers: [formatPer100(investor), formatPer100(farmer)] as [string, string],
        lead: investor > farmer ? (0 as const) : (1 as const),
      },
    ];
  }),
);
