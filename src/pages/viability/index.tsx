import { PageHeader } from '../../ui';
import { ScenarioPanel, TwoZone } from '../shared';

export default function ViabilityPage() {
  return (
    <TwoZone panel={<ScenarioPanel />}>
      <PageHeader title="Có ổn không" />
    </TwoZone>
  );
}
