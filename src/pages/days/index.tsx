import { Pause, Play } from '@phosphor-icons/react';
import { useMemo, useState } from 'react';
import { BOX_LOOK, boxesOn, ChartFrame, CrabRack, TrackChart, type BoxState } from '../../charts';
import { TIMELINE_LOTS, VIEWS, type TimelineResult, type View } from '../../engine/timeline';
import type { Scenario } from '../../engine/types';
import { useApp } from '../../state/store';
import { useSimulation } from '../../state/useSimulation';
import { Button, DataTable, Disclaimer, formatMoney, formatNumber, PageHeader, Section, Segmented } from '../../ui';
import { about, countInWords, Fact, FactList, PRODUCT_NAME, roughly, RunError, ScenarioPanel, TwoZone } from '../shared';
import { usePlayer } from './usePlayer';
import { AXIS_NAME, chartNote, datesOf, dayStory, headline, VIEW_NAME } from './words';

export default function DaysPage() {
  const { validScenario, valid } = useApp();
  const { seed } = valid;
  const [view, setView] = useState<View>('total');
  const run = useSimulation(
    async (client, signal) => ({ scenario: validScenario, days: await client.timeline(validScenario, seed, signal) }),
    [validScenario, seed],
  );
  const { data, status, error } = run;
  const words = data && headline(view, data.days);

  return (
    <TwoZone panel={<ScenarioPanel />}>
      <RunError run={run} />
      <Segmented
        label="Tiền của"
        value={view}
        onChange={setView}
        options={VIEWS.map((id) => ({
          value: id,
          label: VIEW_NAME[id],
          figure: data ? formatMoney(about(data.days.views[id].bands.at(-1)!.p50), { sign: true }) : '–',
          note: (
            <>
              Mức giữa<span className="max-sm:hidden">{data && `, ${countInWords(data.days.views[id].loss)} lỗ`}</span>
            </>
          ),
        }))}
      />
      <div className="mt-8" aria-live="polite">
        <PageHeader title={words?.title ?? (error ? 'Chưa có kết quả' : 'Đang tính…')} lead={words?.lead} />
      </div>
      {data ? (
        // Another party or crab type starts with its own typical batch and the finished picture.
        <DayByDay key={`${data.scenario.product} ${view}`} scenario={data.scenario} days={data.days} view={view} busy={status === 'running'} />
      ) : (
        <div className="h-[150vh]" />
      )}
    </TwoZone>
  );
}

const CHOICES = [
  { value: 0, label: 'Tệ nhất' },
  { value: TIMELINE_LOTS / 2 - 1, label: 'Ở giữa' },
  { value: TIMELINE_LOTS - 1, label: 'Tốt nhất' },
];

const STATES: BoxState[] = ['growing', 'waiting', 'sold', 'dead'];

function DayByDay({ scenario, days, view, busy }: { scenario: Scenario; days: TimelineResult; view: View; busy: boolean }) {
  const { lots, bands, worst } = days.views[view];
  const [selected, setSelected] = useState<number>(CHOICES[1].value);
  const { day, playing, go, toggle } = usePlayer(days.lastDay);
  const lines = useMemo(() => lots.map((lot) => lot.track[view]), [lots, view]);
  const { track, inputs } = lots[selected];
  const whole = Math.floor(day);
  const now = Math.min(whole, track.endDay);
  const boxes = useMemo(() => boxesOn(track, now), [track, now]);
  const crabs = `cua ${PRODUCT_NAME[scenario.product].slice(4)}`;
  const story = dayStory(track, inputs, whole);

  return (
    <div className="@container">
      <div className="mt-6">
        <ChartFrame
          title={`${headline(view, days).title} (${crabs})`}
          titleHidden
          note={chartNote(view, scenario)}
          fileName={`tung-ngay-${scenario.product}-${view}`}
          busy={busy}
          table={<BandTable days={days} view={view} />}
        >
          <TrackChart
            bands={bands}
            lines={lines}
            lineMeans={`${100 / TIMELINE_LOTS} trên 100 lô`}
            selected={selected}
            onSelect={setSelected}
            day={day}
            onDay={go}
            events={datesOf(track)}
            yLabel={AXIS_NAME[view]}
          />
          <div className="mt-4 flex items-center gap-4">
            <Button kind="primary" icon={playing ? Pause : Play} className="min-w-28" onClick={toggle}>
              {playing ? 'Dừng' : 'Chạy'}
            </Button>
            <input
              type="range"
              className="range"
              min={0}
              max={days.lastDay}
              step={1}
              value={whole}
              aria-label="Ngày"
              aria-valuetext={`Ngày ${whole}. ${story}`}
              onChange={(event) => go(Number(event.currentTarget.value))}
            />
            <span className="w-16 flex-none text-right font-semibold tabular-nums">Ngày {whole}</span>
          </div>
        </ChartFrame>
      </div>

      <Section
        title="Bên trong lô đang xem"
        note={`Bấm vào một đường trên hình để đổi lô. Đây là lô tệ nhất, ở giữa và tốt nhất trong ${TIMELINE_LOTS} lô được vẽ. Tệ nhất trong cả ${formatNumber(days.runs)} lô: ${roughly(worst)}.`}
        action={<Segmented label="Lô đang xem" value={selected} onChange={setSelected} options={CHOICES} />}
      >
        <p className="min-h-[2lh] text-section @min-[640px]:min-h-0 font-semibold text-balance">{story}</p>
        <div className="mt-4 grid gap-x-14 gap-y-8 @min-[840px]:grid-cols-[minmax(0,1fr)_280px]">
          <div>
            <CrabRack boxes={boxes} label={`${boxes.length} hộp nuôi vào ngày ${now}. ${STATES.map((state) => `${BOX_LOOK[state].name} ${track[state][now]} con`).join(', ')}.`} />
            <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2">
              {STATES.map((state) => (
                <li key={state} className="flex items-center gap-2">
                  <span aria-hidden className="size-3.5 rounded-box border" style={{ background: BOX_LOOK[state].fill, borderColor: BOX_LOOK[state].edge }} />
                  <span className="text-muted">{BOX_LOOK[state].name}</span>
                  <span className="min-w-[3ch] font-semibold tabular-nums">{formatNumber(track[state][now])}</span>
                </li>
              ))}
            </ul>
            {scenario.crabs > 100 && <p className="mt-2 text-small text-muted">Lô có {formatNumber(scenario.crabs)} con, vẽ gọn thành 100 hộp.</p>}
          </div>
          <FactList>
            <Fact name="Đã chi" value={formatMoney(track.spent[now])} />
            {scenario.platformCostPerBatch !== null && now === track.endDay && (
              <Fact name="CrabShare chi cho lô" value={formatMoney(scenario.platformCostPerBatch)} />
            )}
            <Fact name="Đã thu từ người mua" value={formatMoney(track.received[now])} />
            <Fact name="Tiền mặt của người nuôi" value={formatMoney(track.farmerCash[now], { sign: true })} />
            <Fact name="Giá mua mỗi kg" value={formatMoney(about(inputs.buyPrice))} />
            <Fact name="Giá bán mỗi kg" value={formatMoney(about(inputs.sellPrice))} />
            <Fact name="Số ngày nuôi" value={`${inputs.days} ngày`} />
          </FactList>
        </div>
      </Section>
      <div className="mt-10 max-w-[68ch] space-y-1 text-small text-muted">
        <p>
          Mỗi đường là một lô lấy ra từ {formatNumber(days.runs)} lô đã mô phỏng, chọn đều từ tệ tới tốt. Mỗi ô ở trên là một hộp nuôi. Cua chết nhiều ở đầu vụ rồi ít dần, trừ khi có chết hàng loạt.
          Phần bán lẻ bán đều trong 14 ngày sau thu hoạch, còn dư thì bán xả vào ngày cuối.
        </p>
        <Disclaimer />
      </div>
    </div>
  );
}

function BandTable({ days, view }: { days: TimelineResult; view: View }) {
  const { bands } = days.views[view];
  const rows = bands.map((band, day) => ({ day, ...band })).filter(({ day }) => day % 5 === 0 || day === days.lastDay);
  const money = (key: 'p5' | 'p25' | 'p50' | 'p75' | 'p95', label: string) => ({
    key,
    label,
    numeric: true,
    render: (row: (typeof rows)[number]) => formatMoney(about(row[key]), { sign: true }),
  });
  return (
    <DataTable
      caption={`${AXIS_NAME[view]} theo ngày, tính trên ${formatNumber(days.runs)} lô. Lô nào quyết toán rồi thì giữ nguyên kết quả.`}
      columns={[{ key: 'day', label: 'Ngày' }, money('p5', 'P5'), money('p25', 'P25'), money('p50', 'Mức giữa'), money('p75', 'P75'), money('p95', 'P95')]}
      rows={rows}
    />
  );
}
