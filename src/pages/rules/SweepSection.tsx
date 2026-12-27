import { useId, useState, type ReactNode } from 'react';
import { ChartFrame, LineChart, type LineChartProps } from '../../charts';
import type { SweepKey, SweepPoint } from '../../engine/analysis';
import type { Party } from '../../engine/simulate';
import type { Scenario } from '../../engine/types';
import { useSimulation } from '../../state/useSimulation';
import { DataTable, formatMoney, formatNumber, formatPer100, Section, type DataColumn } from '../../ui';
import { about, PARTY_NAME } from '../shared';
import { Choice } from './Choice';
import { unbroken } from './summary';
import { RunError } from './RunError';
import { currentLevel, isInput, levelText, metaOf, SWEEP_GROUPS, sweepText } from './sweepText';

const money = (value: number) => formatMoney(about(value), { sign: true });

export function SweepSection({ scenario, seed }: { scenario: Scenario; seed: number }) {
  const [chosen, setChosen] = useState<SweepKey>('platformFeePct');
  // The answer keeps its question, so the old charts keep their own names while a new run works.
  const run = useSimulation(
    async (client, signal) => ({ scenario, of: chosen, points: await client.sweep(scenario, chosen, seed, signal) }),
    [scenario, chosen, seed],
  );
  return (
    <Section title="Thử từng mức" note="Đổi một số qua 11 mức, các số khác giữ như bộ A. Mỗi mức chạy 20.000 lô.">
      <div className="mb-6 space-y-3 sm:space-y-2">
        {SWEEP_GROUPS.map(({ title, keys }) => (
          <KeyRow key={title} title={title}>
            {keys.map((key) => (
              <Choice key={key} chosen={key === chosen} onClick={() => setChosen(key)}>
                {metaOf(scenario, key).label}
              </Choice>
            ))}
          </KeyRow>
        ))}
      </div>
      <RunError run={run} />
      {run.data && <Sweep {...run.data} busy={run.status === 'running'} />}
    </Section>
  );
}

function KeyRow({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="grid gap-x-4 gap-y-1.5 sm:grid-cols-[76px_1fr]">
      <span id={id} className="text-small text-muted sm:pt-2">
        {title}
      </span>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

interface SweepProps {
  scenario: Scenario;
  of: SweepKey;
  points: SweepPoint[];
  busy: boolean;
}

function Sweep({ scenario, of, points, busy }: SweepProps) {
  const { fixed, text } = sweepText(scenario, of, points);
  const { label, unit } = metaOf(scenario, of);
  const current = currentLevel(scenario, of);
  const inRange = points[0].x <= current && current <= points[points.length - 1].x;
  const currentName = isInput(of) ? 'Thường gặp' : 'Đang dùng';
  const level = (x: number) => levelText(scenario, of, x);

  const perKg = unit === 'đ/kg';
  const axis: Pick<LineChartProps, 'xLabel' | 'formatX' | 'reference'> = {
    xLabel: `${label}, ${perKg ? 'nghìn đồng/kg' : unit}`,
    formatX: (x) => formatNumber(perKg ? Number(x) / 1_000 : Number(x), 1),
    reference: inRange ? { axis: 'x', value: current, label: currentName, valueText: level(current) } : undefined,
  };
  const levels: DataColumn<SweepPoint> = {
    key: 'x',
    label,
    render: ({ x }) => (x === current ? `${level(x)} (${currentName.toLocaleLowerCase('vi')})` : level(x)),
  };
  const median = (party: Party): DataColumn<SweepPoint> => ({
    key: party,
    label: PARTY_NAME[party],
    numeric: true,
    render: (point) => money(point.median[party]),
  });

  return (
    <div>
      {/* Two lines are kept free, so the charts stay in place when the sentence gets shorter. */}
      <p aria-live="polite" className="max-w-[88ch] min-h-[2lh] text-pretty transition-opacity duration-150" style={{ opacity: busy ? 0.55 : 1 }}>
        {unbroken(text)}{' '}
        {fixed && (
          <>
            Muốn thử, hãy nhập mức thấp và mức cao khác nhau ở trang{' '}
            <a className="link" href="#/lo">
              Một lô cua
            </a>
            .
          </>
        )}
        {!fixed && !inRange && `Mức ${currentName.toLocaleLowerCase('vi')} là ${level(current)}, nằm ngoài khoảng thử này.`}
      </p>
      {!fixed && (
        <div className="mt-5 grid gap-x-10 gap-y-8 min-[1280px]:grid-cols-2">
          <ChartFrame
            title="Số lô lỗ của nhà đầu tư"
            fileName={`tung-muc-lo-lo-${of}`}
            busy={busy}
            table={
              <DataTable
                caption={`Số lô lỗ của nhà đầu tư trên 100 lô, theo ${label.toLocaleLowerCase('vi')}`}
                columns={[levels, { key: 'loss', label: 'Số lô lỗ', numeric: true, render: (point) => formatPer100(point.loss.investor) }]}
                rows={points}
              />
            }
          >
            <LineChart
              {...axis}
              series={[{ key: 'loss', label: 'Số lô lỗ', points: points.map(({ x, loss }) => ({ x, y: loss.investor * 100 })) }]}
              yLabel="Số lô lỗ trên 100 lô"
              yDomain={[0, 100]}
              formatValue={(y) => formatPer100(y / 100)}
            />
          </ChartFrame>
          <ChartFrame
            title="Mức giữa mỗi lô của nhà đầu tư và người nuôi"
            fileName={`tung-muc-muc-giua-${of}`}
            busy={busy}
            table={<DataTable caption={`Mức giữa mỗi lô, theo ${label.toLocaleLowerCase('vi')}`} columns={[levels, median('investor'), median('farmer')]} rows={points} />}
          >
            <LineChart
              {...axis}
              series={(['investor', 'farmer'] as const).map((party) => ({
                key: party,
                label: PARTY_NAME[party],
                points: points.map((point) => ({ x: point.x, y: point.median[party] })),
              }))}
              yLabel="Mức giữa, triệu đồng"
              formatY={(y) => formatNumber(y / 1_000_000, 2)}
              formatValue={money}
            />
          </ChartFrame>
        </div>
      )}
    </div>
  );
}
