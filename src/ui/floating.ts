const EDGE = 8;

/**
 * Places a `position: fixed` element beside its trigger, inside the window:
 * below the trigger, or above it when there is more room there.
 */
export function placeBeside(panel: HTMLElement, trigger: Element, width: number, align: 'left' | 'right' = 'right') {
  const box = trigger.getBoundingClientRect();
  const wanted = align === 'right' ? box.right - width : box.left;
  const left = Math.max(EDGE, Math.min(wanted, window.innerWidth - width - EDGE));
  const below = window.innerHeight - box.bottom;
  const above = box.top;
  const goesUp = below < 240 && above > below;
  panel.style.left = `${left}px`;
  panel.style.top = goesUp ? 'auto' : `${box.bottom + 6}px`;
  panel.style.bottom = goesUp ? `${window.innerHeight - box.top + 6}px` : 'auto';
  panel.style.maxHeight = `${(goesUp ? above : below) - 6 - EDGE}px`;
}
