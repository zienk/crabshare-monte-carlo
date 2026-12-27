import { useMemo, useState, type ReactNode } from 'react';
import { ChartFrame, RackPlot } from '../../charts';
import type { LotResult } from '../../engine/analysis';
import type { Party } from '../../engine/simulate';
import { quantileDots, shareBelow, type PartySummary } from '../../engine/stats';
import type { Scenario } from '../../engine/types';
import { DataTable, formatMoney, formatNumber, formatPer100, Section, Stat } from '../../ui';
import { about, countInWords, lossSentence, PARTY_NAME, PRODUCT_NAME, roughly, StatRow, toneOf } from '../shared';
import { Drivers } from './Drivers';
import { Facts } from './Facts';
import { FarmingCost } from './FarmingCost';
import { asSentence, defaultMarker, markerSentence, ownCosts } from './words';

export interface ResultsProps {
  /** What the numbers were calculated from, which may be older than what the fields show. */
  scenario: Scenario;
  lot: LotResult;
  party: Party;
  busy: boolean;
}

const lower = (text: string) => text.toLocaleLowerCase('vi');

export function Results({ scenario, lot, party, busy }: ResultsProps) {
  const summary = lot.parties[party];
  const values = useMemo(() => quantileDots(lot.sorted[party], 100), [lot, party]);
  // A marker belongs to one party and crab type; amounts of another may lie far outside its axis.
  const place = `${scenario.product} ${party}`;
  const [moved, setMoved] = useState<{ place: string; value: number } | null>(null);
  const marker = moved?.place === place ? moved.value : defaultMarker(values);
  const who = PARTY_NAME[party];
  const crab = PRODUCT_NAME[scenario.product];

  return (
    <div className="@container">
      <div className="mt-6">
        <ChartFrame
          title={`${lossSentence(summary.loss)} (${party === 'platform' ? who : lower(who)}, ${lower(crab)})`}
          titleHidden
          fileName={`loi-lo-${scenario.product}-${party}`}
          busy={busy}
          table={<PartyTable scenario={scenario} lot={lot} />}
        >
          <RackPlot values={values} marker={marker} onMarker={(value) => setMoved({ place, value })} />
          <p className="mt-3 text-section">
            {markerSentence(marker)}: <span className="font-semibold whitespace-nowrap">{countInWords(shareBelow(lot.sorted[party], marker))}</span>
          </p>
        </ChartFrame>
      </div>

      <StatRow className="mt-8">
        <Stat label="Trung bình mỗi lô" value={roughly(summary.mean)} tone={toneOf(summary.mean)} />
        <Stat
          label="5 lô xấu nhất trong 100"
          value={`trung bình ${roughly(summary.cvar5)}`}
          tone={toneOf(summary.cvar5)}
          note="CVaR 5%"
        />
        <OwnStat scenario={scenario} lot={lot} party={party} />
      </StatRow>

      <div className="mt-10 border-t border-hairline">
        {party === 'farmer' && <FarmingCost scenario={scenario} />}
        <Section>
          <div className="grid gap-x-14 gap-y-10 @min-[840px]:grid-cols-[minmax(0,1fr)_280px]">
            <Drivers scenario={scenario} lot={lot} party={party} busy={busy} />
            <Facts scenario={scenario} lot={lot} />
          </div>
        </Section>
      </div>
    </div>
  );
}

/** The one number that matters to this party only. */
function OwnStat({ scenario, lot, party }: Omit<ResultsProps, 'busy'>): ReactNode {
  if (party === 'investor') return <Stat label="Vốn góp vào một lô" value={formatMoney(about(lot.medianCapital))} note="Mức giữa" />;
  if (party === 'platform') {
    const cost = scenario.platformCostPerBatch;
    return (
      <Stat
        label="Chi phí vận hành mỗi lô"
        value={cost === null ? 'chưa tính' : formatMoney(cost)}
        note={cost === null ? 'Nhập ở nhóm Nâng cao' : 'Đã trừ trong kết quả'}
      />
    );
  }
  const { counted, missing } = ownCosts(scenario);
  if (!counted)
    return <Stat label="Tiền công và máy móc" value="chưa tính" note="Nhập ở nhóm Giá và chi phí" />;
  const { mean, loss } = lot.beforeExtra.farmer;
  return (
    <Stat
      label={`Nếu chưa trừ ${counted}`}
      value={`trung bình ${roughly(mean)}`}
      tone={toneOf(mean)}
      note={asSentence(`${countInWords(loss)} bị lỗ${missing ? `. Chưa tính ${missing}` : ''}`)}
    />
  );
}

const twoLines = (label: string, term: string) => (
  <>
    {label}
    <br />
    <span className="text-small font-normal text-muted">{term}</span>
  </>
);

function PartyTable({ scenario, lot }: { scenario: Scenario; lot: LotResult }) {
  const { counted } = ownCosts(scenario);
  const rows: ({ name: ReactNode } & PartySummary)[] = [
    { name: PARTY_NAME.investor, ...lot.parties.investor },
    { name: PARTY_NAME.farmer, ...lot.parties.farmer },
    ...(counted ? [{ name: twoLines(PARTY_NAME.farmer, `chưa trừ ${counted}`), ...lot.beforeExtra.farmer }] : []),
    { name: PARTY_NAME.platform, ...lot.parties.platform },
  ];
  const money = (key: 'p50' | 'mean' | 'cvar5' | 'p5' | 'p95', label: ReactNode) => ({
    key,
    label,
    numeric: true,
    render: (row: PartySummary) => formatMoney(about(row[key]), { sign: true }),
  });
  return (
    <DataTable
      caption={`Lời lỗ mỗi lô của từng bên, tính trên ${formatNumber(lot.runs)} lô. Mức giữa: một nửa số lô cao hơn, một nửa thấp hơn.`}
      columns={[
        { key: 'name', label: 'Bên' },
        {
          key: 'loss',
          label: 'Lô lỗ trên 100',
          numeric: true,
          // A share that only rounds to 0 or 100 is written as in the headline.
          render: ({ loss, se }) =>
            /[<>]/.test(formatPer100(loss)) ? formatPer100(loss) : `${formatNumber(100 * loss, 1, { fixed: true })} ±${formatNumber(196 * se, 1, { fixed: true })}`,
        },
        money('p50', twoLines('Mức giữa', 'P50')),
        money('mean', 'Trung bình'),
        money('cvar5', twoLines('5 lô xấu nhất trong 100', 'CVaR 5%')),
        money('p5', 'P5'),
        money('p95', 'P95'),
      ]}
      rows={rows}
    />
  );
}
