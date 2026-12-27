import { validateScenario } from '../../engine/validate';
import { useApp } from '../../state/store';
import { useSimulation } from '../../state/useSimulation';
import { Button, Disclaimer, Notice, PageHeader } from '../../ui';
import { TwoZone } from '../shared';
import { Panel } from './Panel';
import { dimmed, Results } from './Results';
import { neededLead, neededSentence } from './words';

export default function PlatformPage() {
  const { state, valid, planIssues, invalid } = useApp();
  const { scenarios, plan, seed } = valid;
  const { meat, roe } = scenarios;
  // The plan and scenarios travel with their result: while a new one is running, everything shown belongs to the old one.
  const { data, status, error, retry } = useSimulation(
    async (client, signal) => ({ plan, scenarios: { meat, roe }, result: await client.platform(meat, roe, plan, seed, signal) }),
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
      <div className={dimmed(busy)} aria-busy={busy}>
        <PageHeader
          title={data ? neededSentence(data.result) : error ? 'Chưa có kết quả' : 'Đang tính…'}
          lead={data ? neededLead(data.result, data.plan.fixedCostPerMonth) : 'CrabShare cần mở bao nhiêu lô mỗi tháng để đủ trả chi phí của mình?'}
        />
      </div>
      {data ? (
        <>
          <Results {...data} busy={busy} />
          <div className="mt-10">
            <Disclaimer />
          </div>
        </>
      ) : (
        // As tall as the results at least, so the scrollbar does not come in with them and narrow the page.
        <div className="h-[150vh]" />
      )}
    </TwoZone>
  );
}
