import type { FieldMeta } from '../engine/defaults';
import { vi } from '../engine/format';
import type { PlatformPlan } from '../engine/platform';
import type { Issue } from '../engine/validate';

const ASSUMED: Pick<FieldMeta, 'provenance' | 'sources'> = { provenance: 'assumption', sources: [] };
const SHARE = { ...ASSUMED, unit: '%', min: 0, max: 100, step: 5 };

/**
 * The fields of the platform plan. The three shares run from 0 to 1 in the state and from 0 to 100
 * on screen: show `toPercent(plan.roeShare)`, store `typed / 100`.
 */
export const PLAN_META: Record<keyof PlatformPlan, FieldMeta> = {
  batchesPerMonth: {
    ...ASSUMED,
    key: 'batchesPerMonth',
    label: 'Số lô mỗi tháng',
    unit: 'lô',
    min: 1,
    max: 100,
    step: 1,
    help: 'Mỗi tháng CrabShare mở bao nhiêu lô.',
    note: 'Số ví dụ, hãy thay bằng kế hoạch thật.',
  },
  roeShare: {
    ...SHARE,
    key: 'roeShare',
    label: 'Phần lô cua gạch',
    help: 'Trong 100 lô mở ra, bao nhiêu lô nuôi cua gạch. Các lô còn lại nuôi cua thịt.',
    note: 'Số ví dụ, hãy thay bằng kế hoạch thật.',
  },
  fixedCostPerMonth: {
    ...ASSUMED,
    key: 'fixedCostPerMonth',
    label: 'Chi phí cố định mỗi tháng',
    unit: 'đ/tháng',
    min: 0,
    max: 10_000_000_000,
    step: 500_000,
    help: 'Tiền CrabShare phải trả mỗi tháng dù mở bao nhiêu lô, như máy chủ và lương.',
    note: 'Số ví dụ, hãy thay bằng chi phí thật.',
  },
  marketShare: {
    ...SHARE,
    key: 'marketShare',
    label: 'Giá bán lên xuống cùng nhau',
    help: 'Các lô mở cùng tháng chịu chung giá thị trường tới mức nào. Bằng 0 là mỗi lô một giá riêng, bằng 100 là mọi lô lên xuống như nhau.',
    note: 'Nhóm tự đặt, chưa tìm được nguồn.',
  },
  diseaseShare: {
    ...SHARE,
    key: 'diseaseShare',
    label: 'Dịch bệnh đến cùng lúc',
    help: 'Các lô mở cùng tháng dễ bị chết hàng loạt cùng nhau tới mức nào. Bằng 0 là không liên quan, bằng 100 là cùng bị hoặc cùng không.',
    note: 'Nhóm tự đặt, chưa tìm được nguồn.',
  },
};

/** 0.55 → 55, without the tail of digits that 0.55 × 100 has. */
export const toPercent = (share: number): number => Number((share * 100).toFixed(6));

/** Paths look like "plan.batchesPerMonth". */
export function validatePlan(plan: PlatformPlan): Issue[] {
  const shown: PlatformPlan = {
    ...plan,
    roeShare: toPercent(plan.roeShare),
    marketShare: toPercent(plan.marketShare),
    diseaseShare: toPercent(plan.diseaseShare),
  };
  return (Object.keys(PLAN_META) as (keyof PlatformPlan)[]).flatMap((key) => {
    const { min, max } = PLAN_META[key];
    const whole = key === 'batchesPerMonth';
    const value = shown[key];
    if (value >= min && value <= max && (!whole || Number.isInteger(value))) return [];
    return [{ path: `plan.${key}`, message: `Hãy nhập số${whole ? ' nguyên' : ''} từ ${vi(min)} đến ${vi(max)}.` }];
  });
}
