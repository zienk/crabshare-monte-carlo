import { ChartFrame, LineChart } from '../../charts';
import type { LotResult } from '../../engine/analysis';
import { PARTIES } from '../../engine/simulate';
import type { Scenario } from '../../engine/types';
import type { Incentive, IncentiveVerdict } from '../../engine/viability';
import { DataTable, formatMoney, formatNumber, Stat } from '../../ui';
import { about, lossSentence, PARTY_NAME, roughly, uncountedNote } from '../shared';
import { incentiveReasons, incentiveSentence, signedMoney, totalSentence } from './conclusions';
import { lineOf } from './marks';
import { Answer } from './Part';

/** Part 2, first half: the money of the whole batch before it is divided, and who ends up with it. */
export function WholeBatch({ scenario, lot }: { scenario: Scenario; lot: LotResult }) {
  const { total, beforeExtra, parties } = lot;
  const counted = scenario.labourPerCrabDay !== null || scenario.equipmentPerCrabDay !== null;
  const all = scenario.labourPerCrabDay !== null && scenario.equipmentPerCrabDay !== null;
  return (
    <>
      <Answer sentences={[totalSentence(total)]} />
      <div className="mt-6 grid gap-x-12 gap-y-8 @min-[720px]:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div className="space-y-4">
          <Stat
            label="Tiền bán cua trừ các chi phí đã nhập"
            value={lossSentence(total.loss)}
            note={[`Lô ở giữa ${roughly(total.p50)}.`, all && 'Đã trừ công và máy móc.', uncountedNote(scenario)].filter(Boolean).join(' ')}
          />
          {counted && (
            <Stat
              label="Nếu chưa trừ công và máy móc"
              value={lossSentence(beforeExtra.total.loss)}
              note={`Lô ở giữa ${roughly(beforeExtra.total.p50)}.`}
            />
          )}
          <p className="max-w-[52ch]">
            Đổi phí, phần chia, mốc sống hay định mức không làm số này đổi. Quy tắc chỉ quyết định ai nhận bao nhiêu.
          </p>
        </div>
        <Shares
          rows={[...PARTIES.map((party) => ({ name: PARTY_NAME[party], mean: parties[party].mean })), { name: 'Cả lô', mean: total.mean }]}
        />
      </div>
    </>
  );
}

/** Bars from the zero line; the last row is the sum of those above it. */
function Shares({ rows }: { rows: { name: string; mean: number }[] }) {
  const at = lineOf([0, ...rows.map((row) => row.mean)]);
  const zero = at(0);
  return (
    <table className="table self-start">
      <caption className="pb-2 text-left font-semibold">Mỗi lô trung bình, ai nhận bao nhiêu</caption>
      <thead className="sr-only">
        <tr>
          <th scope="col">Bên</th>
          <th scope="col">Trung bình mỗi lô</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ name, mean }, i) => {
          const isSum = i === rows.length - 1;
          return (
            <tr key={name} className={isSum ? 'font-semibold' : undefined}>
              <th scope="row" className={isSum ? 'font-semibold!' : undefined}>
                {name}
              </th>
              <td className="w-full">
                <div className="relative h-5" aria-hidden>
                  <div
                    className={`absolute inset-y-0.5 rounded-[2px] ${mean < 0 ? 'bg-loss' : 'bg-gain'}`}
                    style={{ left: `${Math.min(zero, at(mean))}%`, width: `${Math.abs(at(mean) - zero)}%` }}
                  />
                  <div className="absolute -inset-y-2 w-px bg-ink" style={{ left: `${zero}%` }} />
                </div>
              </td>
              <td className="is-number">{signedMoney(mean)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Part 2, second half: does the farmer gain from keeping more crabs alive. */
export function IncentiveLine({ scenario, incentive }: { scenario: Scenario; incentive: Incentive & { verdict: IncentiveVerdict } }) {
  const { points, verdict } = incentive;
  const line = (party: 'investor' | 'farmer') => ({
    key: party,
    label: PARTY_NAME[party],
    points: points.map((point) => ({ x: point.survivalPct, y: point[party] })),
    dash: party === 'farmer' ? ('long' as const) : ('solid' as const),
  });
  const [first, last] = [points[0], points.at(-1)!];
  return (
    <>
      <Answer sentences={[incentiveSentence(verdict, points)]} />
      <div className="mt-6 grid items-start gap-x-12 gap-y-6 @min-[860px]:grid-cols-[minmax(0,1fr)_300px]">
        <ChartFrame
          title="Trung bình mỗi lô khi cua sống nhiều hay ít"
          fileName="nuoi-tot-co-duoc-nhieu-hon"
          table={
            <DataTable
              caption="Trung bình mỗi lô theo tỷ lệ sống"
              columns={[
                { key: 'survivalPct', label: 'Cua sống', numeric: true, render: (point) => `${point.survivalPct}%` },
                { key: 'investor', label: PARTY_NAME.investor, numeric: true, render: (point) => signedMoney(point.investor) },
                { key: 'farmer', label: PARTY_NAME.farmer, numeric: true, render: (point) => signedMoney(point.farmer) },
              ]}
              rows={points}
              rowKey={(point) => point.survivalPct}
            />
          }
        >
          <LineChart
            series={[line('investor'), line('farmer')]}
            xLabel="Số cua sống trên 100 con thả"
            yLabel="Trung bình mỗi lô, triệu đồng"
            formatY={(y) => formatNumber(y / 1_000_000, 2)}
            formatValue={(amount) => formatMoney(about(amount))}
          />
        </ChartFrame>
        <div className="space-y-3">
          <p>
            Người nuôi {roughly(first.farmer)} khi cua sống {first.survivalPct}%, và {roughly(last.farmer)} khi cua sống{' '}
            {last.survivalPct}%.
          </p>
          {incentiveReasons(verdict, scenario.rules).map((reason) => (
            <p key={reason}>{reason}</p>
          ))}
          <p className="text-small text-muted">Mô hình không tính việc người nuôi đổi cách làm vì tiền.</p>
        </div>
      </div>
    </>
  );
}
