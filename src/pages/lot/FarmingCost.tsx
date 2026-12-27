import type { Scenario } from '../../engine/types';
import { allowancePerCrabDay, averageOf } from '../../engine/viability';
import { formatMoney, Section, Stat } from '../../ui';
import { about } from './words';

/** What the rules pay the farmer for a crab and a day, beside what it costs. */
export function FarmingCost({ scenario }: { scenario: Scenario }) {
  const { inputs, shape, labourPerCrabDay: labour, equipmentPerCrabDay: equipment } = scenario;
  const paid = allowancePerCrabDay(scenario);
  const spent = averageOf(inputs.feedActual, shape) + averageOf(inputs.utilActual, shape);
  const extra = labour === null && equipment === null ? null : (labour ?? 0) + (equipment ?? 0);
  const amount = (value: number) => formatMoney(about(value));
  return (
    <Section
      title={`Hệ thống trả ${paid < spent ? 'không đủ' : 'đủ'} tiền thức ăn và điện nước`}
      note="Tính cho một con cua mỗi ngày. Tiền điện nước chưa có nguồn bên ngoài, cần đo tại trại."
    >
      <div className="grid gap-y-5 sm:grid-cols-3 sm:[&>*+*]:pl-[17px]">
        <Stat label="Hệ thống trả" value={amount(paid)} note="Thức ăn và điện nước" />
        <Stat label="Thực tế tốn trung bình" value={amount(spent)} note="Thức ăn và điện nước" />
        <Stat label="Tiền công và máy móc" value={extra === null ? 'chưa tính' : amount(extra)} note="Hệ thống không trả khoản này" />
      </div>
    </Section>
  );
}
