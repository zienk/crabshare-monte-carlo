import { CaretRight } from '@phosphor-icons/react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useApp } from '../../state/store';
import { Button, Notice } from '../../ui';

export interface TwoZoneProps {
  /** The input zone. Leave it out on a page without inputs. */
  panel?: ReactNode;
  /** Name of the input zone. Default "Giả định". */
  panelTitle?: string;
  /**
   * Shows that the results still follow the last valid numbers. Default: `invalid` of `useApp()`. A page
   * whose results also use rule set B or the plan adds `ruleBIssues.length > 0` or `planIssues.length > 0`.
   */
  invalid?: boolean;
  /** The results. */
  children: ReactNode;
}

/** The frame of every page: paper on the left for what is typed, white for what was computed. */
export function TwoZone({ panel, panelTitle = 'Giả định', invalid, children }: TwoZoneProps) {
  const app = useApp();
  const id = useId();
  const paper = useRef<HTMLElement>(null);
  const white = useRef<HTMLElement>(null);
  // Only matters below 900 px; above, the input zone is always there.
  const [open, setOpen] = useState(false);
  const toggle = () => {
    setOpen(!open);
    // Closing from far down the list would otherwise land somewhere in the results.
    if (open) paper.current!.scrollIntoView();
  };
  return (
    <div className={panel ? 'zones' : undefined}>
      {panel && (
        <aside ref={paper} className="zones__paper" aria-label={panelTitle}>
          <Button className="zones__skip" onClick={() => white.current!.focus()}>
            Tới phần kết quả
          </Button>
          <button type="button" className="zones__toggle" aria-expanded={open} aria-controls={id} onClick={toggle}>
            <CaretRight size={14} weight="bold" aria-hidden />
            {panelTitle}
            <span className="ml-auto text-small font-normal text-muted">{open ? 'Thu gọn' : 'Mở để sửa số'}</span>
          </button>
          <div id={id} className="zones__fields" data-open={open}>
            {panel}
          </div>
        </aside>
      )}
      <main ref={white} tabIndex={-1} className="zones__white">
        <div className={panel ? 'zones__content' : 'zones__content zones__content--alone'}>{children}</div>
        <div className="zones__notice">{(invalid ?? app.invalid) && <InvalidNotice />}</div>
      </main>
    </div>
  );
}

/** Waits as long as the message of a field does, so a number on its way to being right does not flash it. */
function InvalidNotice() {
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(true), 400);
    return () => clearTimeout(timer);
  }, []);
  return settled && <Notice kind="info">Có ô nhập sai, nên kết quả vẫn theo bộ số hợp lệ gần nhất.</Notice>;
}
