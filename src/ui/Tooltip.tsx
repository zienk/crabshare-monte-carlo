import { cloneElement, useId, useRef, type ReactElement, type ReactNode } from 'react';
import { placeBeside } from './floating';

export interface TooltipProps {
  /** Short text. Never the only place where something is said. */
  text: ReactNode;
  /** One element that can take focus, usually a button. */
  children: ReactElement<{ 'aria-describedby'?: string }>;
}

export function Tooltip({ text, children }: TooltipProps) {
  const id = useId();
  const anchor = useRef<HTMLSpanElement>(null);
  const panel = useRef<HTMLSpanElement>(null);
  const show = () => {
    if (!panel.current || panel.current.matches(':popover-open')) return;
    panel.current.showPopover();
    placeBeside(panel.current, anchor.current!, panel.current.offsetWidth, 'left');
  };
  const hide = () => panel.current?.matches(':popover-open') && panel.current.hidePopover();
  return (
    <span
      ref={anchor}
      className="inline-flex"
      onPointerEnter={show}
      onPointerLeave={hide}
      onFocus={show}
      onBlur={hide}
      onKeyDown={(event) => event.key === 'Escape' && hide()}
    >
      {cloneElement(children, { 'aria-describedby': id })}
      <span ref={panel} id={id} role="tooltip" popover="manual" className="popover w-max max-w-60 px-3 py-2">
        {text}
      </span>
    </span>
  );
}
