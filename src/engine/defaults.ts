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

// Spec 3.1. Returns fresh objects, so callers may edit them.
export function defaultScenario(product: ProductId): Scenario {
  const meat = product === 'meat';
  return {
    product,
    inputs: {
      survivalPct: range(55, 85, 96),
      buyPrice: meat ? range(130_000, 180_000, 230_000) : range(250_000, 300_000, 350_000),
      sellPrice: meat ? range(230_000, 330_000, 500_000) : range(350_000, 600_000, 850_000),
      days: meat ? range(20, 25, 45) : range(15, 24, 33),
      startWeightG: range(200, 225, 250),
      gainPerDayG: range(0.5, 0.55, 0.6),
      feedActual: range(40, 350, 1_000),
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
    labourPerCrabDay: 330,
    equipmentPerCrabDay: 200,
    platformCostPerBatch: null,
    shape: 'pert',
  };
}

// The numbered sources of docs/so-lieu-tham-khao.md.
/** The latest price of roe crab the team found (source 3), far below the typical level it chose from a year of prices. */
export const LATEST_ROE_PRICE = { day: '3/11/2026', range: range(350_000, 375_000, 400_000) };

const SOURCES = {
  1: {
    title: 'Nguyễn Việt Bắc, Cao Bích Tuyền, Lê Hoàng Vũ (2024), Tạp chí Nông nghiệp và Phát triển 23(4)',
    url: 'https://jad.hcmuaf.edu.vn/index.php/jad/article/view/1100',
  },
  2: {
    title: 'Nông nghiệp và Môi trường, 15/9/2022',
    url: 'https://nongnghiepmoitruong.vn/nuoi-cua-bien-trong-hop-nhua-moi-thang-thu-ve-hang-tram-trieu-dong-i332331.html',
  },
  3: {
    title: 'Thương hiệu & Công luận, 3/11/2026',
    url: 'https://thuonghieucongluan.com.vn/ca-mau-cua-gach-giam-con-350-000-400-000-dong-kg-a340439.html',
  },
  4: {
    title: 'Dân trí, 19/10/2026',
    url: 'https://dantri.com.vn/kinh-doanh/xuat-khau-tang-manh-cua-ca-mau-hon-1-trieu-dong-moi-kg-van-lo-thieu-dau-ra-20261018165126784.htm',
  },
  5: {
    title: 'Thanh Niên, 31/12/2025',
    url: 'https://thanhnien.vn/gia-cua-ca-mau-tang-manh-cao-nhat-850000-dong-moi-ky-truoc-tet-duong-lich-185251231150236295.htm',
  },
  6: {
    title: 'VnExpress, 14/2/2026',
    url: 'https://vnexpress.net/gia-thu-mua-cua-gach-ca-mau-len-1-1-trieu-dong-moi-kg-5040796.html',
  },
  7: {
    title: 'Đại Đoàn Kết, 6/10/2026',
    url: 'https://daidoanket.vn/gia-cua-mien-tay-on-dinh-nguoi-nuoi-phan-khoi.html',
  },
  8: {
    title: 'Tuổi Trẻ, 13/7/2022',
    url: 'https://tuoitre.vn/ong-giao-nuoi-cua-bien-trong-thung-nhua-20220713095128999.htm',
  },
  9: {
    title: 'Dân Việt, 6/2/2025',
    url: 'https://danviet.vn/con-cua-vat-nuoi-dac-san-to-bu-nong-dan-ca-mau-nuoi-thanh-cong-truoc-tet-sau-tet-tang-gia-tot-20250205100327661-d1209068.html',
  },
  10: {
    title: 'Tép Bạc, 26/10/2022',
    url: 'https://tepbac.com/tin-tuc/full/ha-noi-them-mo-hinh-thanh-cong-nuoi-cua-bien-trong-hop-nhua-34279.html',
  },
  11: {
    title: 'Nông nghiệp và Môi trường, 29/8/2023',
    url: 'https://nongnghiepmoitruong.vn/dua-cua-bien-nuoi-tren-rung-d360283.html',
  },
  12: {
    title: 'Thanh Niên, 19/4/2024',
    url: 'https://thanhnien.vn/ky-su-co-khi-nuoi-cua-bien-trong-hop-nhua-185240419092405393.htm',
  },
  13: {
    title: 'Nông nghiệp và Môi trường, 15/6/2011',
    url: 'https://nongnghiepmoitruong.vn/nuoi-vo-cua-gach-d79861.html',
  },
  14: {
    title: 'Nông nghiệp và Môi trường, 16/7/2026',
    url: 'https://nongnghiepmoitruong.vn/video/nuoi-cua-trong-hop-ung-dung-cong-nghe-tuan-hoan-khep-kin-tv821629.html',
  },
  15: {
    title: 'Báo Hà Tĩnh, 20/3/2023',
    url: 'https://baohatinh.vn/doc-dao-mo-hinh-nuoi-cua-trong-hop-nhua-dau-tien-o-ha-tinh-post245930.html',
  },
  16: {
    title: 'Dân trí, 10/8/2023',
    url: 'https://dantri.com.vn/lao-dong-viec-lam/dua-nuoc-bien-len-nui-nuoi-cua-doc-than-kiem-50-trieu-dongthang-20230809163930383.htm',
  },
  17: {
    title: 'Nông nghiệp và Môi trường, 5/9/2024',
    url: 'https://nongnghiepmoitruong.vn/nuoi-cua-bien-lot-trong-hop-nhua-bang-he-thong-tuan-hoan-nuoc-o-do-thi-d396801.html',
  },
} as const;

type Fields = Omit<FieldMeta, 'key' | 'sources'> & { from?: (keyof typeof SOURCES)[] };

const withKeys = <K extends string>(fields: Record<K, Fields>) =>
  Object.fromEntries(
    Object.entries<Fields>(fields).map(([key, { from = [], ...field }]) => [
      key,
      { key, ...field, sources: from.map((n) => SOURCES[n]) },
    ]),
  ) as Record<K, FieldMeta>;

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
    note: 'Khuyến nông Cà Mau nêu cỡ 150–250 g. Mức thấp và mức thường gặp do nhóm chọn.',
    from: [14],
  },
  gainPerDayG: {
    label: 'Tăng trọng mỗi ngày',
    unit: 'g/ngày',
    min: 0,
    max: 10,
    step: 0.05,
    help: 'Mỗi con cua nặng thêm bao nhiêu sau một ngày nuôi.',
    provenance: 'source',
    note: 'Theo nghiên cứu nuôi cua gạch ở Cà Mau năm 2024.',
    from: [1],
  },
  feedActual: {
    ...PER_CRAB_DAY,
    label: 'Tiền thức ăn thực tế',
    help: 'Người nuôi thật sự chi bao nhiêu tiền thức ăn cho một con mỗi ngày.',
    provenance: 'partial',
    note: 'Mức thấp theo một trại ở Hà Tĩnh, bài báo không nói rõ số tiền này cho bao nhiêu con. Mức cao theo một trại ở Hà Nội. Mức thường gặp lấy định mức của CrabShare.',
    from: [15, 10],
  },
  utilActual: {
    ...PER_CRAB_DAY,
    label: 'Tiền điện nước thực tế',
    help: 'Người nuôi thật sự chi bao nhiêu tiền điện nước cho một hộp mỗi ngày.',
    provenance: 'assumption',
    note: 'Theo định mức CrabShare đang dùng và từng dùng, chưa có nguồn bên ngoài.',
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
const BUY = { ...PRICE, label: 'Giá mua cua', help: 'Giá mua cua về để nuôi.', provenance: 'partial' } as const;
const SELL = {
  ...PRICE,
  label: 'Giá bán chào',
  help: 'Giá bán ghi lúc mở lô, giữ nguyên tới khi bán.',
  provenance: 'source',
} as const;
const STUDY_RANGE = 'Nghiên cứu ở Cà Mau năm 2024 đo được từ 54,3% đến 95,8%. Mức thường gặp do nhóm chọn.';

export const INPUT_META: Record<ProductId, Record<UncertainKey, FieldMeta>> = {
  meat: withKeys<UncertainKey>({
    survivalPct: { ...SURVIVAL, note: `${STUDY_RANGE} Số đo trên cua gạch, tạm dùng cho cua thịt.`, from: [1] },
    buyPrice: {
      ...BUY,
      note: 'Mức thấp theo một trại ở Bến Tre năm 2022. Mức cao lấy bằng giá cua y. Mức thường gặp do nhóm chọn.',
      from: [8, 3],
    },
    sellPrice: {
      ...SELL,
      note: 'Báo đăng giá từ khoảng 230.000 đến 500.000 đ/kg. Mức thường gặp do nhóm chọn.',
      from: [3, 4, 5, 6],
    },
    days: {
      ...DAYS,
      help: 'Từ lúc thả cua tới lúc thu hoạch.',
      provenance: 'source',
      note: 'Một trại kể nuôi khoảng 20 ngày, một trại khoảng 45 ngày (trại này nuôi cua lột, cua cốm). Mức thường gặp do nhóm chọn.',
      from: [11, 12],
    },
    ...SAME_FOR_BOTH,
  }),
  roe: withKeys<UncertainKey>({
    survivalPct: { ...SURVIVAL, note: STUDY_RANGE, from: [1] },
    buyPrice: {
      ...BUY,
      note: 'Giá mua cua cái thiếu gạch. Mức thường gặp có nguồn, hai đầu do nhóm tự đặt.',
      from: [9],
    },
    sellPrice: {
      ...SELL,
      note: 'Báo đăng giá từ 350.000 đến 850.000 đ/kg trong một năm. Bài mới nhất, ngày 3/11/2026, chỉ ghi 350.000–400.000. Mức thường gặp do nhóm chọn.',
      from: [3, 5, 7],
    },
    days: {
      ...DAYS,
      help: 'Từ lúc thả cua tới lúc cua đầy gạch và thu hoạch.',
      provenance: 'source',
      note: 'Theo nghiên cứu ở Cà Mau năm 2024 và một bài báo năm 2011. Mức thường gặp do nhóm chọn.',
      from: [1, 13],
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
    note: 'Nhóm tự đặt. Có trại kể lứa đầu chết 90%.',
    from: [2],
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
    note: 'Tính từ một trại ở Thanh Hóa: gần 1.000 hộp, 2 người, lương mỗi người 5 triệu đồng một tháng. Để trống thì tính là 0 đồng.',
    from: [16],
    label: 'Tiền công chăm sóc',
    help: 'Tiền công của người nuôi cho một con mỗi ngày.',
  },
  equipmentPerCrabDay: {
    ...PER_CRAB_DAY,
    step: 10,
    provenance: 'partial',
    note: 'Tính từ hệ thống 560 hộp giá 150 triệu, dùng 5 năm, 75% số ngày có cua. Hai số chia này do nhóm đặt. Để trống thì tính là 0 đồng.',
    from: [17],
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
