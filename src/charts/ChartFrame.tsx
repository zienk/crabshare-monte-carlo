import { DownloadSimple, Table } from '@phosphor-icons/react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Button } from '../ui/Button';
import { chartToPng, savePng } from './exportPng';

export interface ChartFrameProps {
  title: string;
  /** Leave the title out of the page when a heading above already says it. It is still drawn into the picture. */
  titleHidden?: boolean;
  note?: string;
  /** Name of the picture, without ".png". */
  fileName: string;
  /** A DataTable with the numbers of the chart, behind "Xem bảng số". */
  table?: ReactNode;
  /** False when words stand in place of the chart, so there is no picture to save. */
  picture?: boolean;
  /** New results are on their way: the chart stays, at 55% opacity. */
  busy?: boolean;
  /** One chart. */
  children: ReactNode;
}

const chartIn = (element: HTMLElement | null) => element?.querySelector<SVGSVGElement>('svg[data-chart]') ?? null;

export function ChartFrame({ title, titleHidden = false, note, fileName, table, picture = true, busy = false, children }: ChartFrameProps) {
  const id = useId();
  const body = useRef<HTMLDivElement>(null);
  const [showsTable, setShowsTable] = useState(false);
  const [hasChart, setHasChart] = useState(false);
  const [saving, setSaving] = useState<'idle' | 'working' | 'failed'>('idle');

  useEffect(() => {
    // The chart draws itself once it knows its width, and may later give way to a sentence, without this frame rendering again.
    const look = () => setHasChart(chartIn(body.current) !== null);
    look();
    const observer = new MutationObserver(look);
    observer.observe(body.current!, { childList: true, subtree: true, attributeFilter: ['data-chart'] });
    return () => observer.disconnect();
  }, []);

  const save = async () => {
    const chart = chartIn(body.current);
    if (!chart) return;
    setSaving('working');
    try {
      savePng(await chartToPng(chart, title, note), fileName);
      setSaving('idle');
    } catch {
      setSaving('failed');
    }
  };

  const words = (
    <div className="min-w-0">
      {!titleHidden && (
        <h3 id={id} className="font-semibold">
          {title}
        </h3>
      )}
      {note && <p className="mt-0.5 max-w-[68ch] text-small text-muted">{note}</p>}
    </div>
  );
  return (
    <figure aria-labelledby={titleHidden ? undefined : id} aria-label={titleHidden ? title : undefined} aria-busy={busy}>
      {(!titleHidden || note) && <div className="mb-4">{words}</div>}
      <div ref={body} className="transition-opacity duration-150" style={{ opacity: busy ? 0.55 : 1 }}>
        {children}
      </div>
      <div className="-ml-2 mt-2 flex flex-wrap items-center gap-1">
        {table && (
          <Button kind="quiet" icon={Table} aria-expanded={showsTable} aria-controls={`${id}table`} onClick={() => setShowsTable(!showsTable)}>
            {showsTable ? 'Ẩn bảng số' : 'Xem bảng số'}
          </Button>
        )}
        {picture && (
          <Button kind="quiet" icon={DownloadSimple} disabled={!hasChart || saving === 'working'} onClick={save}>
            Tải hình
          </Button>
        )}
        {saving === 'failed' && (
          <span role="alert" className="text-small text-error">
            Chưa lưu được hình. Hãy bấm lại.
          </span>
        )}
      </div>
      {table && (
        <div id={`${id}table`} hidden={!showsTable} className="mt-3">
          {table}
        </div>
      )}
    </figure>
  );
}
