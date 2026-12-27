import { useApp } from '../../state/store';
import { PageHeader } from '../../ui';
import { ProductSwitch, RulesPanel, TwoZone } from '../shared';

export default function RulesPage() {
  const { state, scenario, invalid, ruleBIssues, update } = useApp();
  return (
    <TwoZone
      panelTitle="Bộ quy tắc B"
      invalid={invalid || ruleBIssues.length > 0}
      panel={
        <>
          <ProductSwitch />
          <div className="mt-2">
            <RulesPanel {...state.ruleB} compareWith={scenario} issues={ruleBIssues} onChange={(ruleB) => update((s) => ({ ...s, ruleB }))} />
          </div>
        </>
      }
    >
      <PageHeader title="So sánh quy tắc" />
    </TwoZone>
  );
}
