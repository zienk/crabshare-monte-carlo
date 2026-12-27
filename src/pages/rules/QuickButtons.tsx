import { ArrowCounterClockwise } from '@phosphor-icons/react';
import type { Scenario } from '../../engine/types';
import type { RuleSet } from '../../state/state';
import { Button } from '../../ui';
import { Choice } from './Choice';
import { QUICK_SETS, ruleSetOf, sameRuleSet } from './quickSets';

export interface QuickButtonsProps {
  /** Set A with the numbers of the crab type in view. */
  inForce: Scenario;
  ruleB: RuleSet;
  /** A field holds a mistake, which going back to A also clears. */
  mistaken: boolean;
  onChoose(next: RuleSet): void;
}

export function QuickButtons({ inForce, ruleB, mistaken, onChoose }: QuickButtonsProps) {
  const ruleA = ruleSetOf(inForce);
  const atA = !mistaken && sameRuleSet(ruleA, ruleB);
  return (
    <div className="mt-4 mb-3">
      <div className="flex min-h-8 items-center justify-between gap-2">
        <h2 className="font-semibold">Thử nhanh</h2>
        {/* Not `disabled`: that would take the focus away from the button that was just pressed. */}
        <Button kind="quiet" icon={ArrowCounterClockwise} className="-mr-2" aria-disabled={atA} onClick={() => !atA && onChoose(ruleA)}>
          Đưa B về giống A
        </Button>
      </div>
      <p className="text-small text-muted">Mỗi nút đổi đúng một điều so với bộ A đang dùng.</p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        {QUICK_SETS.map(({ id, label, of }) => {
          const set = of(inForce);
          const isA = sameRuleSet(set, ruleA);
          return (
            <Choice key={id} className="px-2.5 text-small" chosen={!isA && sameRuleSet(set, ruleB)} disabled={isA} title={isA ? 'Bộ A đã như vậy' : undefined} onClick={() => onChoose(set)}>
              {label}
            </Choice>
          );
        })}
      </div>
    </div>
  );
}
