import { usedStudies, type Measure } from '../data/studies';
import type { ProductId, Range3, Rules, Scenario, UncertainKey } from './types';

export type Provenance = 'source' | 'partial' | 'assumption' | 'system';

export interface FieldMeta {
  key: string;
  label: string;
  unit: string;
  help: string;
  min: number;
  max: number;
  step: number;
  provenance: Provenance;
  note: string;
  sources: { title: string; url: string }[];
}

// CrabShare's rules in force, read from its code at commit 2a0dd2bf (spec 3.2).
export const DEFAULT_RULES: Rules = {
  platformFeePct: 2,
  baseSharePct: 20,
  survivalThresholdPct: 85,
  lowTierPct: 70,
  midTierFactorPct: 50,
  grade2DiscountPct: 15,
  depositPct: 20,
  feedPctPerDay: 4.5,
  feedPricePerKg: 35_000,
  utilPerCrabDay: 350,
  liquidateAtPct: 0,
};

const range = (low: number, mode: number, high: number): Range3 => ({ low, mode, high });

// Spec 3.1. The levels follow from the stored prices and studies by the rules of docs/cach-chon-so.md, and
// tests/engine/sources.test.ts holds them to that. Returns fresh objects, so callers may edit them.
export function defaultScenario(product: ProductId): Scenario {
  const meat = product === 'meat';
  return {
    product,
    inputs: {
      survivalPct: range(54, 84, 100),
      buyPrice: meat ? range(120_000, 150_000, 150_000) : range(180_000, 210_000, 250_000),
      sellPrice: meat ? range(160_000, 270_000, 550_000) : range(280_000, 550_000, 900_000),
      days: meat ? range(7, 30, 60) : range(10, 20, 35),
      startWeightG: range(150, 200, 250),
      gainPerDayG: range(0.38, 0.53, 0.61),
      feedActual: range(30, 250, 1_000),
      utilActual: range(350, 500, 1_000),
      grade2Pct: range(0, 10, 30),
      sellThroughPct: range(60, 85, 100),
      surplusDiscountPct: range(10, 25, 50),
    },
    rules: { ...DEFAULT_RULES },
    crabs: 100,
    preorderPct: 30,
    massDeathPct: 5,
    massDeathMaxSurvivalPct: 50,
    buyerDefaultPct: 5,
    corrBuySell: 0.6,
    corrMarketDiscount: -0.5,
    labourPerCrabDay: 400,
    equipmentPerCrabDay: 320,
    platformCostPerBatch: null,
    shape: 'pert',
  };
}

interface Source {
  title: string;
  url: string;
}

// The articles with the lowest, the highest and the latest price. Every other price is in the table of the same page.
const PRICE_ENDS = {
  lowest: { title: 'An Giang, 11/2025: Tuổi Trẻ', url: 'https://tuoitre.vn/gia-cua-bien-tai-mien-tay-noi-tang-noi-giam-trong-dip-noel-20251121114454732.htm' },
  latest: { title: 'An Giang, 12/2026: Báo An Giang', url: 'https://www.vietnam.vn/gia-cua-bien-tang-nguoi-nuoi-o-an-giang-them-ky-vong' },
};

// The studies, guides and farms that set a number, one link each.
function studied(...measures: Measure[]): Source[] {
  const pages = new Map(measures.flatMap(usedStudies).map(({ url, publisher, place, year }) => [url, { title: `${place}, ${year}: ${publisher}`, url }]));
  return [...pages.values()];
}

type Fields = Omit<FieldMeta, 'key' | 'sources'> & { from?: Source[] };

const withKeys = <K extends string>(fields: Record<K, Fields>) =>
  Object.fromEntries(Object.entries<Fields>(fields).map(([key, { from = [], ...field }]) => [key, { key, ...field, sources: from }])) as Record<K, FieldMeta>;

const PERCENT = { unit: '%', min: 0, max: 100, step: 1 };
const PRICE = { unit: 'đ/kg', min: 1_000, max: 5_000_000, step: 1_000 };
const PER_CRAB_DAY = { unit: 'đ/con/ngày', min: 0, max: 50_000, step: 10 };
const DAYS = { label: 'Thời gian nuôi', unit: 'ngày', min: 1, max: 120, step: 1 };
const ASSUMED = { provenance: 'assumption', note: 'Nhóm tự đặt, chưa tìm được nguồn.' } as const;

const SAME_FOR_BOTH = {
  startWeightG: {
    label: 'Khối lượng cua thả',
    unit: 'g',
    min: 50,
    max: 1_000,
    step: 5,
    help: 'Mỗi con cua nặng bao nhiêu lúc mua về.',
    provenance: 'source',
    note: 'Theo hai văn bản của tỉnh Cà Mau và Gia Lai, một mô hình khuyến nông và ba nơi nuôi hộp, nuôi thùng.',
    from: studied('startWeight'),
  },
  gainPerDayG: {
    label: 'Tăng trọng mỗi ngày',
    unit: 'g/ngày',
    min: 0,
    max: 10,
    step: 0.01,
    help: 'Mỗi con cua nặng thêm bao nhiêu sau một ngày nuôi.',
    provenance: 'partial',
    note: 'Chỉ có hai nghiên cứu ở Việt Nam đo số này: nuôi bể ở Cà Mau và nuôi hộp ở Kiên Giang.',
    from: studied('gain'),
  },
  feedActual: {
    ...PER_CRAB_DAY,
    label: 'Tiền thức ăn thực tế',
    help: 'Người nuôi thật sự chi bao nhiêu tiền thức ăn cho một con mỗi ngày.',
    provenance: 'partial',
    note: 'Chỉ hai trại nêu số này, chênh nhau gần 30 lần. Mức thường gặp suy ra từ khẩu phần 7,5% khối lượng cua mỗi ngày và giá cá tạp khoảng 16.750 đ/kg.',
    from: studied('feedCost', 'ration', 'feedPrice'),
  },
  utilActual: {
    ...PER_CRAB_DAY,
    label: 'Tiền điện nước thực tế',
    help: 'Người nuôi thật sự chi bao nhiêu tiền điện nước cho một hộp mỗi ngày.',
    provenance: 'assumption',
    note: 'Theo định mức CrabShare đang dùng và từng dùng. Chưa trại nào công bố hóa đơn. Công suất do một người thiết kế nêu suy ra khoảng 100–180 đ, chưa gồm làm mát, men vi sinh và vật liệu lọc.',
    from: [{ title: 'Toàn quốc, 2021: VnExpress', url: 'https://vnexpress.net/nuoi-cua-bien-tren-can-cho-loi-nhuan-tang-hon-50-4354730.html' }],
  },
  grade2Pct: {
    ...PERCENT,
    ...ASSUMED,
    label: 'Cua loại 2',
    help: 'Trong 100 con còn sống, bao nhiêu con không đạt chuẩn và phải bán rẻ hơn.',
  },
  sellThroughPct: {
    ...PERCENT,
    ...ASSUMED,
    label: 'Bán hết trong 14 ngày',
    help: 'Trong 100 con chưa có người đặt, bao nhiêu con bán được trong 14 ngày theo giá chào.',
  },
  surplusDiscountPct: {
    ...PERCENT,
    ...ASSUMED,
    label: 'Giảm giá khi bán xả',
    help: 'Cua còn dư sau 14 ngày phải bán rẻ hơn bao nhiêu.',
  },
} satisfies Partial<Record<UncertainKey, Fields>>;

const SURVIVAL = {
  ...PERCENT,
  label: 'Tỷ lệ sống',
  help: 'Thả 100 con thì còn bao nhiêu con sống tới lúc thu hoạch, khi không có chết hàng loạt.',
  provenance: 'source',
} as const;
const BUY = { ...PRICE, label: 'Giá mua cua', help: 'Giá mua cua về để nuôi.' } as const;
const SELL = {
  ...PRICE,
  label: 'Giá bán chào',
  help: 'Giá bán ghi lúc mở lô, giữ nguyên tới khi bán.',
  provenance: 'source',
} as const;
const SIX_STUDIES = 'Sáu nghiên cứu và dự án ở Việt Nam ghi từ 54% đến 100%. Mức thường gặp là số đứng giữa.';
const BY_QUARTER = 'từ tháng 1/2025 đến tháng 12/2026. Mức thường gặp là số đứng giữa của các quý. Xem từng giá ở bảng bên dưới.';

export const INPUT_META: Record<ProductId, Record<UncertainKey, FieldMeta>> = {
  meat: withKeys<UncertainKey>({
    survivalPct: { ...SURVIVAL, note: `${SIX_STUDIES} Phần lớn nuôi cua gạch, cua lột, tạm dùng cho cua thịt.`, from: studied('survival') },
    buyPrice: {
      ...BUY,
      provenance: 'source',
      note: 'Ba lần ghi nhận giá cua dạt, cua von, cua xô ở Cà Mau và An Giang năm 2025–2026. Chưa có giá mua dịp Tết.',
      from: [
        { title: 'Cà Mau, 5/2025: Tuổi Trẻ', url: 'https://tuoitre.vn/that-gia-cua-ca-mau-duoc-bay-ban-nhieu-noi-o-mien-tay-voi-gia-50-000-dong-3-con-20250527133127034.htm' },
        { title: 'An Giang, 5/2026: Báo An Giang', url: 'https://baoangiang.com.vn/gia-cua-bien-tang-cao-tom-nuoi-giam-gia-trong-mua-vu-2026-a485198.html' },
        { title: 'An Giang, 7/2026: Báo An Giang', url: 'https://www.vietnam.vn/bi-quyet-nuoi-cua-mau-len-gach-cua-nong-dan-vung-u-minh-thuong' },
      ],
    },
    sellPrice: {
      ...SELL,
      note: `23 lần ghi nhận theo nơi và tháng ở 5 tỉnh, ${BY_QUARTER}`,
      from: [
        PRICE_ENDS.lowest,
        { title: 'Hà Tĩnh, 3/2025: Dân Việt', url: 'https://danviet.vn/cua-bien-trong-hop-nhua-ban-voi-gia-700000-dong-kg-ma-van-chay-hang-thu-ve-200-trieu-dong-thang-20250228220445334-d1213252.html' },
        PRICE_ENDS.latest,
      ],
    },
    days: {
      ...DAYS,
      help: 'Từ lúc thả cua tới lúc thu hoạch.',
      provenance: 'source',
      note: 'Năm nơi vỗ cua ốp, cua thịt kể từ 7 đến 60 ngày. Không tính trại nuôi cua lột và nuôi từ cua nhỏ.',
      from: studied('daysMeat'),
    },
    ...SAME_FOR_BOTH,
  }),
  roe: withKeys<UncertainKey>({
    survivalPct: { ...SURVIVAL, note: SIX_STUDIES, from: studied('survival') },
    buyPrice: {
      ...BUY,
      provenance: 'partial',
      note: 'Chỉ có hai lần ghi nhận giá cua cái chưa đủ gạch, đều ở Cà Mau: tháng 1/2025 và tháng 11/2026.',
      from: [
        { title: 'Cà Mau, 1/2025: Báo Cà Mau', url: 'https://baocamau.vn/ung-dung-ky-thuat-tang-gia-tri-cua-nuoi-a36693.html' },
        {
          title: 'Cà Mau, 1/2025: Dân Việt',
          url: 'https://danviet.vn/con-cua-vat-nuoi-dac-san-to-bu-nong-dan-ca-mau-nuoi-thanh-cong-truoc-tet-sau-tet-tang-gia-tot-20250205100327661-d1209068.html',
        },
        { title: 'Cà Mau, 11/2026: Dân trí', url: 'https://dantri.com.vn/doi-song/nguoi-ca-mau-chi-cach-chon-cua-bien-chac-thit-day-gach-20261129160152249.htm' },
      ],
    },
    sellPrice: {
      ...SELL,
      note: `23 lần ghi nhận theo nơi và tháng ở 6 tỉnh, ${BY_QUARTER}`,
      from: [
        PRICE_ENDS.lowest,
        { title: 'Cà Mau, 2/2026: Người Lao Động', url: 'https://nld.com.vn/nld/cua-gach-ca-mau-co-gia-13-trieu-dong-kg-196260214111538583.htm' },
        PRICE_ENDS.latest,
      ],
    },
    days: {
      ...DAYS,
      help: 'Từ lúc thả cua tới lúc cua đầy gạch và thu hoạch.',
      provenance: 'source',
      note: 'Hai sách và nghiên cứu, ba nơi nuôi ở Cà Mau, từ 10 đến 35 ngày.',
      from: studied('daysRoe'),
    },
    ...SAME_FOR_BOTH,
  }),
};

const IN_FORCE = {
  provenance: 'system',
  note: 'Quy tắc đang chạy trong CrabShare, đọc từ code tại commit 2a0dd2bf.',
} as const;

export const RULE_META: Record<Exclude<keyof Rules, 'liquidateAtPct'>, FieldMeta> = withKeys({
  platformFeePct: {
    ...IN_FORCE,
    label: 'Phí nền tảng',
    unit: '%',
    min: 0,
    max: 20,
    step: 0.5,
    help: 'CrabShare giữ lại bao nhiêu trong 100 đồng doanh thu.',
  },
  baseSharePct: {
    ...IN_FORCE,
    label: 'Phần lời của người nuôi',
    unit: '%',
    min: 0,
    max: 50,
    step: 1,
    help: 'Lô có lời thì người nuôi được chia bao nhiêu phần trăm. Hệ thống cho chọn từ 10 đến 30%.',
  },
  survivalThresholdPct: {
    ...IN_FORCE,
    label: 'Mốc sống để nhận đủ',
    unit: '%',
    min: 70,
    max: 100,
    step: 1,
    help: 'Cua sống từ mốc này trở lên thì người nuôi nhận đủ phần lời. Hệ thống cho chọn từ 75 đến 95%.',
  },
  lowTierPct: {
    ...IN_FORCE,
    ...PERCENT,
    label: 'Mốc sống để có thù lao',
    help: 'Cua sống dưới mốc này thì người nuôi không được chia lời.',
  },
  midTierFactorPct: {
    ...IN_FORCE,
    ...PERCENT,
    step: 5,
    label: 'Mức hưởng giữa hai mốc',
    help: 'Tỷ lệ sống nằm giữa hai mốc thì người nuôi hưởng bao nhiêu phần trăm của phần lời đầy đủ.',
  },
  grade2DiscountPct: {
    ...IN_FORCE,
    label: 'Giảm giá cua loại 2',
    unit: '%',
    min: 0,
    max: 50,
    step: 1,
    help: 'Cua loại 2 bán rẻ hơn cua đạt chuẩn bao nhiêu.',
  },
  depositPct: {
    ...IN_FORCE,
    ...PERCENT,
    label: 'Tiền cọc đặt trước',
    help: 'Người đặt trước cọc bao nhiêu phần trăm tiền hàng. Bỏ cọc thì mất số tiền này.',
  },
  feedPctPerDay: {
    ...IN_FORCE,
    label: 'Lượng thức ăn dự toán',
    unit: '% khối lượng/ngày',
    min: 0,
    max: 15,
    step: 0.1,
    help: 'Mỗi ngày dự toán cho ăn bằng bao nhiêu phần trăm khối lượng cua lúc thả.',
  },
  feedPricePerKg: {
    ...IN_FORCE,
    label: 'Giá thức ăn dự toán',
    unit: 'đ/kg',
    min: 0,
    max: 200_000,
    step: 1_000,
    help: 'Giá một kg thức ăn dùng để tính vốn của lô.',
  },
  utilPerCrabDay: {
    ...IN_FORCE,
    label: 'Tiền điện nước dự toán',
    unit: 'đ/con/ngày',
    min: 0,
    max: 5_000,
    step: 50,
    help: 'Tiền điện nước cho một con mỗi ngày dùng để tính vốn của lô.',
  },
});

const CORRELATION = { unit: '', min: -0.95, max: 0.95, step: 0.05 };
const NOT_COUNTED = { provenance: 'assumption', note: 'Chưa có số liệu. Để trống thì tính là 0 đồng.' } as const;

export const PARAM_META: Record<
  | 'crabs'
  | 'preorderPct'
  | 'massDeathPct'
  | 'massDeathMaxSurvivalPct'
  | 'buyerDefaultPct'
  | 'corrBuySell'
  | 'corrMarketDiscount'
  | 'labourPerCrabDay'
  | 'equipmentPerCrabDay'
  | 'platformCostPerBatch',
  FieldMeta
> = withKeys({
  crabs: {
    label: 'Số cua mỗi lô',
    unit: 'con',
    min: 1,
    max: 10_000,
    step: 10,
    help: 'Một lô thả bao nhiêu con cua.',
    provenance: 'assumption',
    note: 'Nhóm chọn 100 con cho dễ hình dung.',
  },
  preorderPct: {
    ...PERCENT,
    step: 5,
    label: 'Phần đặt trước',
    help: 'Bao nhiêu phần trăm số cua thả đã có người đặt mua khi mở lô.',
    provenance: 'assumption',
    note: 'Nhóm tự đặt 30%. Hệ thống cho tối đa 50%.',
  },
  massDeathPct: {
    ...PERCENT,
    label: 'Lô bị chết hàng loạt',
    help: 'Trong 100 lô, bao nhiêu lô gặp đợt chết hàng loạt.',
    provenance: 'assumption',
    note: 'Nhóm tự đặt. Dự án ở Nghệ An nuôi 18 đợt liền, không đợt nào chết quá nửa. Năm trại trên báo kể mất từ nửa đến cả một đợt, phần lớn là đợt đầu.',
    from: [
      { title: 'Nghệ An, 2026: Tạp chí Khoa học và Công nghệ Việt Nam', url: 'https://vjst.vn/nghe-an-ung-dung-cong-nghe-tuan-hoan-khep-kin-trong-nuoi-cua-bien-thuong-pham-105197.html' },
      { title: 'Hà Nội, 2022: Nông nghiệp và Môi trường', url: 'https://nongnghiepmoitruong.vn/nuoi-cua-bien-trong-hop-nhua-moi-thang-thu-ve-hang-tram-trieu-dong-i332331.html' },
    ],
  },
  massDeathMaxSurvivalPct: {
    ...PERCENT,
    ...ASSUMED,
    step: 5,
    label: 'Còn sống nhiều nhất sau đợt chết',
    help: 'Sau đợt chết hàng loạt, số cua còn lại là một mức ngẫu nhiên từ 0 tới mức này.',
  },
  buyerDefaultPct: {
    ...PERCENT,
    ...ASSUMED,
    label: 'Người đặt trước bỏ cọc',
    help: 'Trong 100 lô, bao nhiêu lô có người đặt trước không lấy hàng.',
  },
  corrBuySell: {
    ...CORRELATION,
    ...ASSUMED,
    label: 'Giá mua đi theo giá bán',
    help: 'Gần 1 là giá mua cao thì giá bán thường cũng cao. Bằng 0 là hai giá không liên quan.',
  },
  corrMarketDiscount: {
    ...CORRELATION,
    ...ASSUMED,
    label: 'Bán chậm thì giảm giá nhiều',
    help: 'Gần −1 là bán được ít thì thường phải giảm giá nhiều. Bằng 0 là hai việc không liên quan.',
  },
  labourPerCrabDay: {
    ...PER_CRAB_DAY,
    step: 10,
    provenance: 'partial',
    note: 'Tính từ một trại ở Thanh Hóa: gần 1.000 hộp, 2 người, hai bài báo ghi lương 5 đến 7 triệu đồng một tháng. Để trống thì tính là 0 đồng.',
    from: studied('labour'),
    label: 'Tiền công chăm sóc',
    help: 'Tiền công của người nuôi cho một con mỗi ngày.',
  },
  equipmentPerCrabDay: {
    ...PER_CRAB_DAY,
    step: 10,
    provenance: 'partial',
    note: 'Giá một hộp lấy số đứng giữa của 10 trại ở 7 tỉnh, khoảng 431.000 đ. Dùng 5 năm như một nghiên cứu nuôi tôm tuần hoàn, 75% số ngày có cua do nhóm đặt. Để trống thì tính là 0 đồng.',
    from: studied('boxPrice'),
    label: 'Hao mòn máy móc',
    help: 'Tiền hao mòn hộp nuôi, máy bơm, trạm cân, camera cho một con mỗi ngày.',
  },
  platformCostPerBatch: {
    ...NOT_COUNTED,
    label: 'Chi phí CrabShare cho mỗi lô',
    unit: 'đ/lô',
    min: 0,
    max: 100_000_000,
    step: 10_000,
    help: 'CrabShare tốn bao nhiêu tiền để vận hành một lô.',
  },
});
