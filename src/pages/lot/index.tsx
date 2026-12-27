import { PageHeader } from '../../ui';
import { ScenarioPanel, TwoZone } from '../shared';

export default function LotPage() {
  return (
    <TwoZone panel={<ScenarioPanel />}>
      <PageHeader title="Một lô cua" />
    </TwoZone>
  );
}
