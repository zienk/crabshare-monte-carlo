import { ArrowSquareOut, Info } from '@phosphor-icons/react';
import { useEffect, useId, useRef, useState } from 'react';
import { BADGE_TEXT } from './Badge';
import { placeBeside } from './floating';
import type { FieldSpec } from './types';

const WIDTH = 288;

export interface SourceNoteProps {
  meta: Pick<FieldSpec, 'label' | 'help' | 'provenance' | 'note' | 'sources'>;
  /** Shows "Đã sửa" on the badge; the note then says the source is for the default value. */
  edited?: boolean;
}

/** The source badge as a button that opens the note and the links behind a number. */
export function SourceNote({ meta, edited = false }: SourceNoteProps) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (!panel.current?.contains(event.target as Node)) panel.current?.hidePopover();
    };
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  const kind = edited ? 'edited' : meta.provenance;
  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={`badge badge--${kind}`}
        popoverTarget={id}
        aria-label={`${BADGE_TEXT[kind]}, xem căn cứ của ${meta.label}`}
      >
        {BADGE_TEXT[kind]}
        <Info size={14} aria-hidden />
      </button>
      <div
        ref={panel}
        id={id}
        popover="auto"
        role="dialog"
        aria-label={`Căn cứ của ${meta.label}`}
        className="popover p-4"
        style={{ width: WIDTH }}
        onBeforeToggle={(event) => {
          if (event.newState === 'open') placeBeside(event.currentTarget, trigger.current!, WIDTH);
        }}
        onToggle={(event) => setOpen(event.newState === 'open')}
      >
        <p className="font-medium">{meta.help}</p>
        {meta.note && <p className="mt-2 text-muted">{meta.note}</p>}
        {edited && <p className="mt-2 text-muted">Bạn đã sửa số này. Căn cứ ở trên là của mức mặc định.</p>}
        {meta.sources.length > 0 && (
          <ul className="mt-3 space-y-1.5 border-t border-hairline pt-3">
            {meta.sources.map((source) => (
              <li key={source.url}>
                <a className="link" href={source.url} target="_blank" rel="noreferrer">
                  {source.title}
                  <ArrowSquareOut size={13} className="ml-1 inline align-[-1px]" aria-label="mở trong thẻ mới" />
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
