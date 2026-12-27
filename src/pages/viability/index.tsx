import { useRef } from 'react';
import { pointsOf } from '../../data/prices';
import { perParty } from '../../engine/analysis';
import { allowancePerCrabDay, GRID_ALLOWANCES, GRID_SHARES, verdicts, withRules } from '../../engine/viability';
import { priceByQuarter } from '../../engine/levels';
import type { Scenario } from '../../engine/types';
import { useApp } from '../../state/store';
import { useSimulation, type Async } from '../../state/useSimulation';
import { formatNumber, PageHeader, Section } from '../../ui';
import type { Client } from '../../worker/client';
import { PRODUCT_NAME, ScenarioPanel, TwoZone } from '../shared';
import { AskFirst } from './AskFirst';
import { asJudged, bothSidesSentences, cushionSentence, rulesText, sameRules, verdictLine } from './conclusions';
import { Needs } from './Needs';
import { Answer, Part, Topic, Words } from './Part';
import { Quarters } from './Quarters';
import { IncentiveLine, WholeBatch } from './Reasons';
import { RuleTrial } from './RuleTrial';
import { Stress } from './Stress';
import { Verdicts } from './Verdicts';

const QUARTER_RUNS = 20_000;

/** A result with the scenario it belongs to: an old one stays on screen while its successor is worked out. */
interface Answered<T> {
  scenario: Scenario;
  result: T;
}

/** Is the model sound, why, and what would help (spec section 10). */
export default function ViabilityPage() {
  const { validScenario: scenario, valid } = useApp();
  const { seed, runs } = valid;

  const ask = <T,>(question: (client: Client, signal: AbortSignal) => Promise<T>) =>
    async (client: Client, signal: AbortSignal): Promise<Answered<T>> => ({ scenario, result: await question(client, signal) });

  const lot = useSimulation(ask((client, signal) => client.lot(scenario, seed, runs, signal)), [scenario, seed, runs]);
  // Without any verdict the page has one thing to say, and one button to try again.
  const nothing = lot.data === null && lot.status === 'error';
  // Everything else waits until the verdict is there, which then has all processors to itself.
  const later = <T,>(question: (client: Client, signal: AbortSignal) => Promise<T>) =>
    lot.status === 'running' || nothing ? null : ask(question);
  const incentive = useSimulation(later((client, signal) => client.incentive(scenario, seed, signal)), [scenario, seed]);
  const grid = useSimulation(later((client, signal) => client.grid(scenario, seed, signal)), [scenario, seed]);
  const needs = useSimulation(later((client, signal) => client.needs(scenario, seed, signal)), [scenario, seed]);
  const quarters = useSimulation(
    later((client, signal) =>
      Promise.all(
        priceByQuarter(pointsOf(scenario.product, 'sell')).map(async (quarter) => {
          const s = { ...scenario, inputs: { ...scenario.inputs, sellPrice: quarter.range } };
          return { ...quarter, total: (await client.lot(s, seed, QUARTER_RUNS, signal)).total };
        }),
      ),
    ),
    [scenario, seed],
  );
  const flips = useSimulation(later((client, signal) => client.flips(scenario, seed, signal)), [scenario, seed]);

  // The bad cases are run for the fairest rules too, so they wait for the grid and fail with it.
  const tried = grid.status === 'done' ? grid.data : null;
  const stressed = useSimulation(
    tried &&
      (async (client: Client, signal: AbortSignal) => {
        const { current, fairest } = tried.result;
        const other = !sameRules(current, fairest);
        const b = other ? withRules(tried.scenario, fairest.allowance, fairest.sharePct)! : tried.scenario;
        return { scenario: tried.scenario, other, result: await client.stress(tried.scenario, b, seed, signal) };
      }),
    [tried, seed],
  );
  const stress: typeof stressed =
    grid.status === 'done' ? stressed : { ...stressed, status: grid.status, error: grid.error, retry: grid.retry };

  const lotAndGrid = usePair(lot, grid);
  const lotAndNeeds = usePair(lot, needs);

  const shown = lot.data?.scenario ?? scenario;
  return (
    <TwoZone panel={<ScenarioPanel />}>
      <div className="@container">
        <div className={`min-h-[150px] transition-opacity duration-150 sm:min-h-[104px] ${lot.data && lot.status !== 'done' ? 'opacity-55' : ''}`}>
          <PageHeader
            title={lot.data ? verdictLine(verdicts(shown, lot.data.result)) : 'Có ổn không?'}
            lead={
              `${formatNumber(lot.data?.result.runs ?? runs)} lô ${PRODUCT_NAME[shown.product].toLocaleLowerCase('vi')} theo quy tắc đang dùng: ` +
              `thu phí ${formatNumber(shown.rules.platformFeePct, 2)}% tiền bán, ` +
              `${rulesText({ allowance: allowancePerCrabDay(shown), sharePct: shown.rules.baseSharePct })}.`
            }
          />
        </div>
        <section className="mt-8">
          <h2 className="mb-4 text-section font-semibold">Từng bên hiện tại có ổn không?</h2>
          <Part run={lot} room="min-h-[943px] @min-[720px]:min-h-[365px]">
            {({ scenario, result }) => <Verdicts scenario={scenario} lot={result} />}
          </Part>
        </section>

        <div className="mt-10 border-t border-hairline" hidden={nothing}>
          <Section title="Vì sao ra kết quả này?">
            <Part run={lot} room="min-h-[536px] @min-[720px]:min-h-[265px]">
              {({ scenario, result }) => <WholeBatch scenario={scenario} lot={result} />}
            </Part>
            <Topic title="Quy tắc có khuyến khích nuôi tốt không?">
              <Part run={incentive} room="min-h-[617px] @min-[860px]:min-h-[448px]">
                {({ scenario, result }) => <IncentiveLine scenario={scenario} incentive={result} />}
              </Part>
            </Topic>
          </Section>

          <Section title="Cải thiện được gì?">
            <Part run={lotAndGrid} room="min-h-[101px] @min-[720px]:min-h-[50px]">
              {([{ scenario, result: lot }, { result: grid }]) => (
                <Answer
                  sentences={bothSidesSentences(
                    {
                      total: lot.total,
                      platform: lot.parties.platform.mean,
                      current: { ...asJudged(grid.current, scenario, lot), mean: perParty((party) => lot.parties[party].mean) },
                      cells: grid.cells,
                    },
                    scenario,
                  )}
                />
              )}
            </Part>
            <Topic
              title="Thử đổi quy tắc"
              note={
                `Đổi hai quy tắc: tiền trả người nuôi cho mỗi con mỗi ngày (thức ăn, điện nước) và phần lời chia cho người nuôi. ` +
                `Hai quy tắc này chỉ chuyển tiền giữa nhà đầu tư và người nuôi. ${triedText(grid.data?.result.cells.length)}`
              }
            >
              <Part run={lotAndGrid} room="min-h-[1637px] @min-[860px]:min-h-[1004px]">
                {([{ scenario, result: lot }, { result: grid }]) => (
                  <RuleTrial scenario={scenario} grid={{ ...grid, current: asJudged(grid.current, scenario, lot) }} />
                )}
              </Part>
            </Topic>
            <Topic title="Mỗi con số phải tới mức nào thì cả lô hòa vốn?">
              <Part run={lotAndNeeds} room="min-h-[857px] @min-[720px]:min-h-[441px]">
                {([{ result: lot }, { scenario, result }]) => <Needs scenario={scenario} needs={result.needs} total={lot.total} />}
              </Part>
            </Topic>
            <Topic title="Bán vào quý nào thì hơn?" note="Thử lại lô này với giá bán thật ghi được ở từng quý, thay cho giá đang nhập.">
              <Part run={quarters} room="min-h-[560px] @min-[720px]:min-h-[430px]">
                {({ result }) => <Quarters results={result} />}
              </Part>
            </Topic>
          </Section>

          <Section title="Gặp tình huống xấu thì sao?">
            <Part run={stress} room="min-h-[829px] @min-[720px]:min-h-[575px]">
              {({ scenario, other, result }) => <Stress scenario={scenario} stress={result} other={other} />}
            </Part>
            <Topic title="Giá bán giảm tới đâu thì nhà đầu tư hết lời?">
              <Part run={needs} room="min-h-[23px]">
                {({ result }) => <Words sentences={[cushionSentence(result.priceCushion)]} />}
              </Part>
            </Topic>
          </Section>

          <Section title="Nên đi hỏi con số nào trước?">
            <Part run={flips} room="min-h-[1260px] @min-[720px]:min-h-[763px]">
              {({ scenario, result }) => <AskFirst scenario={scenario} flips={result} />}
            </Part>
          </Section>
        </div>
      </div>
    </TwoZone>
  );
}

const ALL = GRID_ALLOWANCES.length * GRID_SHARES.length;

function triedText(count = ALL): string {
  if (count === 0) return '';
  const skipped = count < ALL ? ` Bỏ qua ${ALL - count} bộ có mức trả không đủ tiền thức ăn.` : '';
  return `Phần này thử ${count} bộ trên cùng các lô ngẫu nhiên. Mỗi bộ chạy 10.000 lô, nên số có thể lệch một chút so với phần trên.${skipped}`;
}

/** Two answers that are only shown together. While one is ahead of the other, the last pair about the same scenario stays. */
function usePair<A, B>(a: Async<Answered<A>>, b: Async<Answered<B>>): Async<[Answered<A>, Answered<B>]> {
  const last = useRef<[Answered<A>, Answered<B>] | null>(null);
  if (a.data && b.data && a.data.scenario === b.data.scenario) last.current = [a.data, b.data];
  const failed = [a, b].find((run) => run.status === 'error');
  return {
    data: last.current,
    status: failed ? 'error' : a.status === 'done' ? b.status : a.status,
    error: failed?.error ?? null,
    retry: () => [a, b].forEach((run) => run.status === 'error' && run.retry()),
  };
}
