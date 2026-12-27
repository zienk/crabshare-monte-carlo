// The numbers of the page as rows for a spreadsheet: results, drivers, and what they were calculated from.
import { DRIVER_RUNS, type LotResult } from '../../engine/analysis';
import { INPUT_META, PARAM_META, RULE_META, type FieldMeta } from '../../engine/defaults';
import { PARTIES } from '../../engine/simulate';
import type { PartySummary } from '../../engine/stats';
import { UNCERTAIN_KEYS, type Scenario } from '../../engine/types';
import { BADGE_TEXT } from '../../ui';
import { driverLabels, PARTY_NAME, PRODUCT_NAME } from '../shared';
import { ownCosts } from './words';

type Row = (string | number)[];

const per100 = (share: number) => Number((100 * share).toFixed(2));

const summaryRow = (name: string, s: PartySummary): Row => [
  name,
  per100(s.loss),
  per100(1.96 * s.se),
  ...[s.p50, s.mean, s.cvar5, s.p5, s.p25, s.p75, s.p95].map(Math.round),
];

export function lotRows(scenario: Scenario, lot: LotResult): Row[] {
  const { product, inputs, rules } = scenario;
  const labels = driverLabels(product);
  const { counted } = ownCosts(scenario);
  const single = (meta: FieldMeta, value: number | null): Row => [
    meta.label,
    meta.unit,
    '',
    value ?? 'chưa tính',
    '',
    BADGE_TEXT[meta.provenance],
  ];
  const keysOf = <K extends string>(metas: Record<K, FieldMeta>) => Object.keys(metas) as K[];

  return [
    [`Một lô ${PRODUCT_NAME[product].toLocaleLowerCase('vi')}`],
    ['Kết quả đúng theo giả định đã nhập, không phải dự báo.'],
    ['Số lô đã chạy', lot.runs],
    ['Số khởi đầu', lot.seed],
    [],
    ['Lời lỗ mỗi lô, đồng', 'Lô lỗ trên 100', 'Sai số ±', 'Mức giữa (P50)', 'Trung bình', '5 lô xấu nhất trong 100 (CVaR 5%)', 'P5', 'P25', 'P75', 'P95'],
    ...PARTIES.map((party) => summaryRow(PARTY_NAME[party], lot.parties[party])),
    ...(counted ? [summaryRow(`Người nuôi, chưa trừ ${counted}`, lot.beforeExtra.farmer)] : []),
    summaryRow('Cả ba bên cộng lại', lot.total),
    [],
    ['Vốn của một lô, mức giữa, đồng', Math.round(lot.medianCapital)],
    ['Giá bán để nhà đầu tư hòa vốn, đ/kg', lot.breakEven.sellPrice ?? 'không có'],
    ['Tỷ lệ sống để nhà đầu tư hòa vốn, %', lot.breakEven.survivalPct ?? 'không có'],
    ['Lô bị chết hàng loạt trên 100', per100(lot.per100.massDeath / 100)],
    ['Lô chết hết cua trên 100', per100(lot.per100.depleted / 100)],
    ['Lô dừng nuôi sớm trên 100', per100(lot.per100.liquidated / 100)],
    ['Lô thiếu cua cho người đặt trước trên 100', per100(lot.per100.shortage / 100)],
    ['Số cua thiếu trung bình ở lô bị thiếu, con', Number(lot.meanShortageWhenShort.toFixed(1))],
    [],
    [`Yếu tố ảnh hưởng: tính riêng trên ${DRIVER_RUNS.toLocaleString('vi')} lô, các số thay đổi độc lập`],
    ['Yếu tố ảnh hưởng', 'Bên', 'Lô lỗ trên 100 khi thấp nhất hoặc không xảy ra', 'Lô lỗ trên 100 khi cao nhất hoặc có xảy ra', 'Tương quan hạng (Spearman)'],
    ...PARTIES.flatMap((party) =>
      lot.drivers[party].map(({ key, lossLow, lossHigh, rho, constant }): Row =>
        constant
          ? [labels[key].name, PARTY_NAME[party], 'không đổi', 'không đổi', '']
          : [labels[key].name, PARTY_NAME[party], per100(lossLow), per100(lossHigh), Number(rho.toFixed(3))],
      ),
    ),
    [],
    ['Giả định', 'Đơn vị', 'Thấp', 'Thường gặp', 'Cao', 'Căn cứ của số mặc định'],
    ...UNCERTAIN_KEYS.map((key): Row => {
      const { label, unit, provenance } = INPUT_META[product][key];
      const { low, mode, high } = inputs[key];
      return [label, unit, low, mode, high, BADGE_TEXT[provenance]];
    }),
    ...keysOf(PARAM_META).map((key) => single(PARAM_META[key], scenario[key])),
    ['Cách rải số ngẫu nhiên', '', '', scenario.shape === 'pert' ? 'Dồn về giữa (PERT)' : 'Rải rộng hơn (tam giác)', '', BADGE_TEXT.assumption],
    ...keysOf(RULE_META).map((key) => single(RULE_META[key], rules[key])),
    ['Dừng khi cua sống chỉ còn', '%', '', rules.liquidateAtPct || 'không dừng', '', BADGE_TEXT.assumption],
  ];
}
