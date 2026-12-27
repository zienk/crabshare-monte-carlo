import { ChartFrame, FanChart, LineChart, type FanPoint } from '../../charts';
import type { PlatformPlan, PlatformResult } from '../../engine/platform';
import type { ProductId, Scenario } from '../../engine/types';
import { DataTable, formatMoney, formatNumber, formatPer100, Section, Stat } from '../../ui';
import { about, roughly, StatRow, toneOf } from '../shared';
import { bandNote, costNote, isExampleCost, mixSentence, planSentence, spreadReasons, spreadSentence } from './words';

export interface ResultsProps {
  /** What the numbers were calculated from, which may be older than what the fields show. */
  plan: PlatformPlan;
  scenarios: Record<ProductId, Scenario>;
  result: PlatformResult;
  busy: boolean;
}

/** A run takes seconds, so the figures above the charts also show that new ones are on their way. */
export const dimmed = (busy: boolean) => `transition-opacity duration-150 ${busy ? 'opacity-55' : ''}`;

export function Results({ plan, scenarios, result, busy }: ResultsProps) {
  const { fan, portfolio, medianPerBatch, futures } = result;
  const yearEnd = fan[fan.length - 1].p50;
  return (
    <div className="@container">
      <StatRow className={`mt-8 ${dimmed(busy)}`}>
        <Stat
          label="CrabShare giữ lại từ mỗi lô"
          value={medianPerBatch < 0 ? roughly(medianPerBatch) : formatMoney(about(medianPerBatch))}
          tone={medianPerBatch < 0 ? 'loss' : undefined}
          note={costNote(scenarios.meat.platformCostPerBatch, scenarios.roe.platformCostPerBatch)}
        />
        <Stat
          label="Chi phí cố định mỗi tháng"
          value={formatMoney(plan.fixedCostPerMonth)}
          note={isExampleCost(plan.fixedCostPerMonth) ? 'Số ví dụ' : 'Số đã nhập'}
        />
        <Stat
          label={`Sau 12 tháng, mở ${plan.batchesPerMonth} lô mỗi tháng`}
          value={roughly(yearEnd)}
          tone={toneOf(yearEnd)}
          note={`Mức giữa của ${formatNumber(futures)} kịch bản`}
        />
      </StatRow>

      <div className="mt-10 border-t border-hairline">
        <Section
          title={planSentence(plan.batchesPerMonth, result.endsPositive)}
          note="Mỗi kịch bản là một năm với giá, tỷ lệ sống và sự cố ngẫu nhiên."
        >
          <ChartFrame title="Số dư của CrabShare qua 12 tháng" titleHidden fileName="so-du-crabshare" busy={busy} table={<FanTable fan={fan} />}>
            {/* The zero line is named in the axis title: beside the line, the name runs into the title or the curve. */}
            <FanChart points={fan} yLabel="Số dư của CrabShare (0 là hòa vốn)" zeroLabel="" />
            <div className="mt-3 max-w-[68ch] space-y-1 text-small text-pretty text-muted">
              <p>{bandNote(fan)}</p>
              <p>Tiền thu và chi phí của mỗi lô được tính vào tháng sau khi mở lô, nên các lô mở ở tháng 12 chưa có trong hình.</p>
              <p>Hình này coi các tháng không liên quan nhau. Ngoài thực tế, giá thấp có thể kéo dài nhiều tháng.</p>
            </div>
          </ChartFrame>
        </Section>

        <Section title={spreadSentence(portfolio)} note={mixSentence(plan.roeShare)}>
          <ChartFrame
            title="Khả năng lỗ của một nhà đầu tư khi chia vốn ra nhiều lô"
            titleHidden
            fileName="chia-von"
            busy={busy}
            table={<SpreadTable portfolio={portfolio} months={futures * fan.length} />}
          >
            <LineChart
              series={[{ key: 'loss', label: 'khả năng lỗ', points: portfolio.map(({ batches, loss }) => ({ x: String(batches), y: loss })) }]}
              xLabel="Số lô chia vốn vào"
              yLabel="Số lần lỗ trên 100"
              formatY={formatPer100}
              formatValue={(share) => `${formatPer100(share)} trên 100`}
              // From zero, and never closer than to 50: a small change must not look like a large one.
              yDomain={[0, portfolio.some(({ loss }) => loss > 0.5) ? 1 : 0.5]}
            />
            <div className="mt-3 max-w-[68ch] space-y-1 text-pretty">
              {spreadReasons(portfolio, plan.marketShare).map((reason) => (
                <p key={reason}>{reason}</p>
              ))}
            </div>
          </ChartFrame>
        </Section>
      </div>
    </div>
  );
}

function FanTable({ fan }: { fan: FanPoint[] }) {
  const money = (key: 'p5' | 'p25' | 'p50' | 'p75' | 'p95', label: string) => ({
    key,
    label,
    numeric: true,
    render: (row: FanPoint) => formatMoney(about(row[key]), { sign: true }),
  });
  return (
    <DataTable
      caption="Số dư của CrabShare cuối mỗi tháng. P5: 5 trên 100 kịch bản thấp hơn mức này. P95: 5 trên 100 kịch bản cao hơn."
      columns={[{ key: 'month', label: 'Tháng' }, money('p5', 'P5'), money('p25', 'P25'), money('p50', 'Mức giữa'), money('p75', 'P75'), money('p95', 'P95')]}
      rows={fan}
      rowKey={({ month }) => month}
    />
  );
}

function SpreadTable({ portfolio, months }: { portfolio: PlatformResult['portfolio']; months: number }) {
  // The engine gives the result for each đồng put in.
  const perHundred = (share: number) => `${formatNumber(100 * share, 1, { sign: true, fixed: true })} đ`;
  return (
    <DataTable
      caption={`Lời lỗ của một nhà đầu tư trên mỗi 100 đ góp vào, tính trên ${formatNumber(months)} tháng mô phỏng. P5: 5 trên 100 lần thấp hơn mức này.`}
      columns={[
        { key: 'batches', label: 'Số lô' },
        {
          key: 'loss',
          label: 'Lỗ trên 100 lần',
          numeric: true,
          render: ({ loss }) => (/[<>]/.test(formatPer100(loss)) ? formatPer100(loss) : formatNumber(100 * loss, 1, { fixed: true })),
        },
        { key: 'p50', label: 'Mức giữa', numeric: true, render: ({ p50 }) => perHundred(p50) },
        { key: 'p5', label: 'P5', numeric: true, render: ({ p5 }) => perHundred(p5) },
      ]}
      rows={portfolio}
      rowKey={({ batches }) => batches}
    />
  );
}
