import { validateScenario } from '../../engine/validate';
import { useApp } from '../../state/store';
import { useSimulation } from '../../state/useSimulation';
import { Button, Disclaimer, Notice, PageHeader } from '../../ui';
import { TwoZone } from '../shared';
import { Panel } from './Panel';
import { Results } from './Results';
import { missingCosts, neededLead, neededSentence } from './words';

export default function PlatformPage() {
  const { state, valid, planIssues, invalid } = useApp();
  const { scenarios, plan, seed } = valid;
  const { meat, roe } = scenarios;
  // The plan and what it leaves out travel with their result: while a new one is running, everything shown belongs to the old one.
  const { data, status, error, retry } = useSimulation(
    async (client, signal) => ({
      plan,
      missing: missingCosts(plan.roeShare, meat.platformCostPerBatch, roe.platformCostPerBatch),
      result: await client.platform(meat, roe, plan, seed, signal),
    }),
    [meat, roe, plan, seed],
  );
  // `issues` of the app are those of the crab type in view on the other pages; this one uses both.
  const issues = { meat: validateScenario(state.scenarios.meat), roe: validateScenario(state.scenarios.roe) };
  const busy = data !== null && status === 'running';

  return (
    <TwoZone panel={<Panel issues={issues} />} invalid={invalid || [planIssues, issues.meat, issues.roe].some((list) => list.length > 0)}>
      {error && (
        <div className="mb-6">
          <Notice kind="error" action={<Button onClick={retry}>Thử lại</Button>}>
            {error} {data && 'Kết quả đang hiện là của lần chạy trước.'}
          </Notice>
        </div>
      )}
      {/* A run takes seconds, so everything that belongs to the old one is dimmed, not only the charts. */}
      <div className={`text-pretty transition-opacity duration-150 ${busy ? 'opacity-55' : ''}`} aria-busy={busy}>
        <PageHeader
          title={data ? neededSentence(data.result) : error ? 'Chưa có kết quả' : 'Đang tính…'}
          lead={data ? neededLead(data.result, data.plan.fixedCostPerMonth, data.missing) : 'CrabShare cần mở bao nhiêu lô mỗi tháng để đủ trả chi phí của mình?'}
        />
        {data ? (
          <>
            <Results {...data} />
            <div className="mt-10">
              <Disclaimer />
            </div>
          </>
        ) : (
          // As tall as the results at least, so the scrollbar does not come in with them and narrow the page.
          <div className="h-[150vh]" />
        )}
      </div>
    </TwoZone>
  );
}
