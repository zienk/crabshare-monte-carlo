import type { ReactNode } from 'react';
import type { LotResult } from '../../engine/analysis';
import type { Scenario } from '../../engine/types';
import { formatNumber } from '../../ui';
import { Fact, FactList } from './Fact';
import { about, countInWords } from './words';

/** The same for every party: when the investor breaks even, and what goes wrong, also for those who ordered ahead. */
export function Facts({ scenario, lot }: { scenario: Scenario; lot: LotResult }) {
  const { breakEven, per100, meanShortageWhenShort } = lot;
  const { sellPrice, survivalPct } = scenario.inputs;
  const lots = (count: number) => countInWords(count / 100).replace(' trên 100', '');
  return (
    <div className="space-y-8">
      <Group title="Nhà đầu tư hòa vốn khi" note="Chỉ đổi một số, các số khác ở mức thường gặp và không có sự cố.">
        <Fact
          name="Giá bán từ"
          value={breakEven.sellPrice === null ? 'không mức nào đủ' : `${formatNumber(about(breakEven.sellPrice))} đ/kg`}
          note={`đang nhập ${formatNumber(sellPrice.mode)} đ/kg`}
        />
        <Fact
          name="Tỷ lệ sống từ"
          value={breakEven.survivalPct === null ? 'không mức nào đủ' : `${formatNumber(breakEven.survivalPct, 1)}%`}
          note={`đang nhập ${formatNumber(survivalPct.mode, 1)}%`}
        />
      </Group>
      <Group title="Sự cố trong 100 lô">
        <Fact name="Chết hàng loạt" value={lots(per100.massDeath)} />
        <Fact name="Chết hết cua" value={lots(per100.depleted)} />
        {scenario.rules.liquidateAtPct > 0 && <Fact name="Dừng nuôi sớm" value={lots(per100.liquidated)} />}
        <Fact
          name="Thiếu cua cho người đặt trước"
          value={lots(per100.shortage)}
          note={per100.shortage > 0 ? `mỗi lô thiếu trung bình ${formatNumber(meanShortageWhenShort)} con` : undefined}
        />
      </Group>
    </div>
  );
}

function Group({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <div>
      <h2 className="mb-1 font-semibold">{title}</h2>
      <FactList>{children}</FactList>
      {note && <p className="mt-1 text-small text-muted">{note}</p>}
    </div>
  );
}
