import type { Scenario } from '../../engine/types';
import { allowancePerCrabDay, averageOf } from '../../engine/viability';
import { formatMoney, Section, Stat } from '../../ui';
import { about, StatRow } from '../shared';
import { asSentence, ownCosts } from './words';

/** What the rules pay the farmer for a crab and a day, beside what it costs. */
export function FarmingCost({ scenario }: { scenario: Scenario }) {
  const { inputs, shape, labourPerCrabDay: labour, equipmentPerCrabDay: equipment } = scenario;
  const paid = allowancePerCrabDay(scenario);
  const spent = averageOf(inputs.feedActual, shape) + averageOf(inputs.utilActual, shape);
  const typical = inputs.feedActual.mode + inputs.utilActual.mode;
  const { counted, missing } = ownCosts(scenario);
  const amount = (value: number) => formatMoney(about(value));
  return (
    <Section
      title={`Mỗi con mỗi ngày, hệ thống trả ${Math.round(paid) < Math.round(spent) ? 'ít hơn' : 'đủ'} tiền thức ăn và điện nước`}
      note="Hệ thống trả theo số cua lúc thả, còn trại chỉ mua thức ăn cho cua còn sống. Tiền điện nước chưa có nguồn bên ngoài, cần đo tại trại."
    >
      <StatRow>
        <Stat label="Hệ thống trả" value={amount(paid)} note="Thức ăn và điện nước" />
        <Stat label="Thực tế tốn trung bình" value={amount(spent)} note={`Mức thường gặp là ${amount(typical)}`} />
        <Stat
          label={asSentence(counted ?? missing!)}
          value={counted ? amount((labour ?? 0) + (equipment ?? 0)) : 'chưa tính'}
          note={counted && missing ? `Chưa tính ${missing}` : 'Hệ thống không trả khoản này'}
        />
      </StatRow>
    </Section>
  );
}
