import { ChartFrame, DriverChart } from '../../charts';
import { formatNumber, formatPer100, DataTable } from '../../ui';
import { driverLabels, PARTY_NAME } from '../shared';
import { Fact, FactList } from './Fact';
import type { ResultsProps } from './Results';
import { direction, driverNote, sameForAll } from './words';

const SHOWN = 8;
const TITLE = 'Yếu tố nào quyết định lời lỗ?';

export function Drivers({ scenario, lot, party, busy }: ResultsProps) {
  const drivers = lot.drivers[party];
  const labels = driverLabels(scenario.product);
  const { loss } = lot.parties[party];
  const varied = drivers.filter(({ constant }) => !constant);
  const note = driverNote(drivers, scenario.massDeathPct);
  const same = sameForAll(drivers);

  return (
    <div>
      <h2 className="text-section font-semibold">{TITLE}</h2>
      {same ? (
        <>
          <p className="mt-2">{same}</p>
          <h3 className="mt-5 font-semibold">Ảnh hưởng nhiều nhất tới số tiền</h3>
          <div className="mt-1 max-w-[520px]">
            <FactList>
              {varied.slice(0, 5).map((row) => (
                <Fact key={row.key} name={labels[row.key].name} value={direction(row)} />
              ))}
            </FactList>
          </div>
        </>
      ) : (
        <>
          <p className="mt-0.5 mb-4 text-small text-muted">Xét từng yếu tố riêng, các số khác thay đổi độc lập.</p>
          <ChartFrame
            title={`${TITLE} (${PARTY_NAME[party]})`}
            titleHidden
            fileName={`yeu-to-${scenario.product}-${party}`}
            busy={busy}
            table={
              <DataTable
                caption="Số lô lỗ trên 100 lô theo từng yếu tố"
                columns={[
                  { key: 'name', label: 'Yếu tố', render: ({ key }) => labels[key].name },
                  { key: 'low', label: 'Khi thấp nhất', numeric: true, render: (row) => (row.constant ? 'không đổi' : formatPer100(row.lossLow)) },
                  { key: 'high', label: 'Khi cao nhất', numeric: true, render: (row) => (row.constant ? 'không đổi' : formatPer100(row.lossHigh)) },
                  { key: 'rho', label: 'Spearman', numeric: true, render: (row) => (row.constant ? '–' : formatNumber(row.rho, 2, { sign: true, fixed: true })) },
                ]}
                rows={drivers}
              />
            }
          >
            <DriverChart drivers={[...varied.slice(0, SHOWN), ...drivers.filter(({ constant }) => constant)]} labels={labels} overall={loss} />
          </ChartFrame>
          {varied.length > 0 && (
            <p className="mt-3 max-w-[68ch] text-small text-muted">
              Xếp theo mức ảnh hưởng tính trên mọi lô. {note}
              {varied.length > SHOWN && ` Hình có ${SHOWN} yếu tố mạnh nhất, bảng số có đủ ${drivers.length}.`}
            </p>
          )}
        </>
      )}
    </div>
  );
}
