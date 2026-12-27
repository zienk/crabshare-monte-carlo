import { store, useApp } from '../../state/store';
import { Segmented } from '../../ui';

/** Chooses the crab type of every page. `ScenarioPanel` already has it on top. */
export function ProductSwitch() {
  const { state } = useApp();
  return (
    <Segmented
      label="Loại cua"
      fill
      value={state.active}
      onChange={(active) => store.update((s) => ({ ...s, active }))}
      options={[
        { value: 'meat', label: 'Cua thịt' },
        { value: 'roe', label: 'Cua gạch' },
      ]}
    />
  );
}
