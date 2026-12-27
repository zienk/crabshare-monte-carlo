import { ChartFrame, DriverChart, type DriverLabel } from '../../charts';
import type { Driver } from '../../engine/analysis';
import { formatNumber, formatPer100, DataTable } from '../../ui';
import { driverLabels, Fact, FactList, PARTY_NAME } from '../shared';
import type { ResultsProps } from './Results';
import { direction, driverNote, sameForAll } from './words';

const SHOWN = 8;
const TITLE = 'Yếu tố nào quyết định lời lỗ?';

export function Drivers({ scenario, lot, party, busy }: ResultsProps) {
  const drivers = lot.drivers[party];
  const labels = driverLabels(scenario.product);
  const who = PARTY_NAME[party];
  const [loss, own] = [lot.parties[party].loss, lot.driverLoss[party]].map(formatPer100);
  const varied = drivers.filter(({ constant }) => !constant);
  // Below this the direction of an effect is chance.
  const strongest = varied.filter(({ rho }) => Math.abs(rho) >= 0.05).slice(0, 5);
  // With an early stop the second half of the allowance is not paid out, so the explanation would be wrong.
  const gainsFromDeath = party === 'farmer' && scenario.rules.liquidateAtPct === 0;
  const shown = varied.slice(0, SHOWN);
  const note = driverNote(shown, scenario.massDeathPct);
  const same = sameForAll(drivers);

  return (
    <div>
      <h2 className="text-section font-semibold">{TITLE}</h2>
      {!same && (
        <p className="mt-0.5 mb-4 text-small text-pretty text-muted">
          Xét từng yếu tố riêng, các số khác thay đổi độc lập.
          {own !== loss && ` Vì vậy mức tính chung trong hình là ${own}, còn kết quả chính ở trên là ${loss}.`}
        </p>
      )}
      <ChartFrame
        title={`${TITLE} (${who})`}
        titleHidden
        fileName={`yeu-to-${scenario.product}-${party}`}
        busy={busy}
        picture={!same}
        table={<DriverTable drivers={drivers} labels={labels} />}
      >
        {same ? (
          <>
            <p className="mt-2">{same}</p>
            {strongest.length > 0 && (
              <h3 className="mt-5 mb-1 font-semibold">Ảnh hưởng nhiều nhất tới tiền của {party === 'platform' ? who : who.toLocaleLowerCase('vi')}</h3>
            )}
            <FactList>
              {strongest.map((row) => (
                <Fact
                  key={row.key}
                  name={labels[row.key].name}
                  value={direction(row)}
                  note={
                    gainsFromDeath && row.key === 'massDeath' && row.rho > 0
                      ? 'cua chết thì bớt tiền thức ăn, tiền hệ thống trả vẫn vậy'
                      : undefined
                  }
                />
              ))}
            </FactList>
          </>
        ) : (
          <DriverChart drivers={[...shown, ...drivers.filter(({ constant }) => constant)]} labels={labels} overall={lot.driverLoss[party]} />
        )}
      </ChartFrame>
      {!same && varied.length > 0 && (
        <p className="mt-3 max-w-[68ch] text-small text-muted">
          Xếp theo mức ảnh hưởng tính trên mọi lô. {note}
          {varied.length > SHOWN && ` Hình có ${SHOWN} yếu tố mạnh nhất, bảng số có đủ ${drivers.length}.`}
        </p>
      )}
    </div>
  );
}

function DriverTable({ drivers, labels }: { drivers: Driver[]; labels: Record<string, DriverLabel> }) {
  return (
    <DataTable
      caption="Số lô lỗ trên 100 lô theo từng yếu tố"
      columns={[
        { key: 'name', label: 'Yếu tố', render: ({ key }) => labels[key].name },
        { key: 'low', label: 'Khi thấp nhất, hoặc không xảy ra', numeric: true, render: (row) => (row.constant ? 'không đổi' : formatPer100(row.lossLow)) },
        { key: 'high', label: 'Khi cao nhất, hoặc có xảy ra', numeric: true, render: (row) => (row.constant ? 'không đổi' : formatPer100(row.lossHigh)) },
        { key: 'rho', label: 'Spearman', numeric: true, render: (row) => (row.constant ? '–' : formatNumber(row.rho, 2, { sign: true, fixed: true })) },
      ]}
      rows={drivers}
    />
  );
}
