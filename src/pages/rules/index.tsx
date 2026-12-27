import type { CompareResult } from '../../engine/analysis';
import { PARTIES } from '../../engine/simulate';
import type { Scenario } from '../../engine/types';
import { useApp } from '../../state/store';
import { useSimulation } from '../../state/useSimulation';
import { Disclaimer, formatNumber, PageHeader } from '../../ui';
import { PRODUCT_NAME, ProductSwitch, RulesPanel, TwoZone, uncountedNote } from '../shared';
import { CompareTable } from './CompareTable';
import { QuickButtons } from './QuickButtons';
import { withRuleSet } from './quickSets';
import { RunError } from './RunError';
import { compareSummary, unbroken } from './summary';
import { SweepSection } from './SweepSection';
import { useWide } from './useWide';

export default function RulesPage() {
  const { state, valid, validScenario, invalid, ruleBIssues, update, replace } = useApp();
  const { ruleB, seed, runs } = valid;
  // The answer keeps its question, so the old result keeps its own words while a new run works.
  const run = useSimulation(
    async (client, signal) => {
      const b = withRuleSet(validScenario, ruleB);
      return { a: validScenario, b, result: await client.compare(validScenario, b, seed, runs, signal) };
    },
    [validScenario, ruleB, seed, runs],
  );
  const mistaken = invalid || ruleBIssues.length > 0;
  return (
    <TwoZone
      panelTitle="Bộ quy tắc B"
      invalid={mistaken}
      panel={
        <>
          <ProductSwitch />
          <QuickButtons inForce={validScenario} ruleB={state.ruleB} mistaken={mistaken} onChoose={(next) => replace((s) => ({ ...s, ruleB: next }))} />
          <RulesPanel
            {...state.ruleB}
            compareWith={validScenario}
            issues={ruleBIssues}
            onChange={(next) => update((s) => ({ ...s, ruleB: next }))}
          />
        </>
      }
    >
      <section className="section pt-0">
        <RunError run={run} />
        {run.data ? (
          <Comparison {...run.data} busy={run.status === 'running'} />
        ) : (
          <PageHeader title="So sánh quy tắc" lead={run.status === 'running' && `Đang chạy ${formatNumber(runs)} lô cho mỗi bộ quy tắc.`} />
        )}
      </section>
      <SweepSection scenario={validScenario} seed={seed} />
    </TwoZone>
  );
}

function Comparison({ a, b, result, busy }: { a: Scenario; b: Scenario; result: CompareResult; busy: boolean }) {
  const wide = useWide();
  const { title, sentence, changes, notes } = compareSummary(a, b, result);
  return (
    <div aria-busy={busy} className="transition-opacity duration-150" style={{ opacity: busy ? 0.55 : 1 }}>
      <div aria-live="polite">
        <PageHeader title={unbroken(title)} />
        <p className="mt-2 max-w-[80ch] text-section text-pretty">{unbroken(sentence)}</p>
      </div>
      <p className="mt-2 max-w-[88ch] text-pretty text-muted">
        {unbroken(changes)} Hai bộ chạy trên cùng {formatNumber(result.runs)} lô {PRODUCT_NAME[a.product].toLocaleLowerCase('vi')} ngẫu nhiên.
      </p>
      <div className="mt-6 space-y-8">
        {(wide ? [PARTIES] : PARTIES.map((party) => [party])).map((parties) => (
          <CompareTable key={parties.join()} parties={[...parties]} result={result} />
        ))}
      </div>
      <div className="mt-4 max-w-[100ch] space-y-1 text-pretty">
        {[uncountedNote(a), ...notes].map((note) => note && <p key={note}>{unbroken(note)}</p>)}
        <Disclaimer />
      </div>
    </div>
  );
}
