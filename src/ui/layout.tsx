import { CaretRight, Info, WarningCircle } from '@phosphor-icons/react';
import type { ReactNode } from 'react';

export interface PageHeaderProps {
  /** The one large line of the page: its name, or the main result ("16 trên 100 lô bị lỗ"). */
  title: ReactNode;
  lead?: ReactNode;
  actions?: ReactNode;
}

export function PageHeader({ title, lead, actions }: PageHeaderProps) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div className="min-w-0">
        <h1 className="text-headline font-semibold text-balance">{title}</h1>
        {lead && <p className="mt-1.5 max-w-[68ch] text-muted">{lead}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export interface SectionProps {
  title?: ReactNode;
  /** One or two plain sentences under the title. */
  note?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}

/** A part of a page. Sections that follow each other are parted by a hairline and 40 px on both sides. */
export function Section({ title, note, action, children }: SectionProps) {
  return (
    <section className="section">
      {(title || action) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
          <div className="min-w-0">
            {title && <h2 className="text-section font-semibold">{title}</h2>}
            {note && <p className="mt-0.5 max-w-[68ch] text-small text-muted">{note}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export interface StatProps {
  /** The everyday phrase, e.g. "5 lô xấu nhất trong 100". */
  label: ReactNode;
  value: ReactNode;
  /** Small text under the value; the place for terms like "CVaR 5%". */
  note?: ReactNode;
  /** Adds a small box in the loss or gain colour. Say loss or gain in words too. */
  tone?: 'loss' | 'gain';
}

export function Stat({ label, value, note, tone }: StatProps) {
  return (
    <div>
      <div className="text-muted">{label}</div>
      <div className="flex gap-2 text-section font-semibold">
        {/* On the first line, also when a long value wraps. */}
        {tone && <span aria-hidden className={`mt-[calc((1lh-12px)/2)] size-3 flex-none rounded-box ${tone === 'loss' ? 'bg-loss' : 'bg-gain'}`} />}
        <span>{value}</span>
      </div>
      {note && <div className="text-small text-muted">{note}</div>}
    </div>
  );
}

export interface DisclosureProps {
  title: ReactNode;
  /** Small text at the right of the title, e.g. "4 số". */
  note?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
}

export function Disclosure({ title, note, defaultOpen = false, children }: DisclosureProps) {
  return (
    <details className="disclosure" open={defaultOpen}>
      <summary>
        <CaretRight size={14} weight="bold" className="disclosure__caret" aria-hidden />
        {title}
        {note && <span className="ml-auto text-small font-normal text-muted">{note}</span>}
      </summary>
      <div className="pt-1 pb-5">{children}</div>
    </details>
  );
}

export interface NoticeProps {
  kind: 'info' | 'error';
  children: ReactNode;
  /** For example a "Thử lại" button. */
  action?: ReactNode;
}

export function Notice({ kind, children, action }: NoticeProps) {
  const Glyph = kind === 'error' ? WarningCircle : Info;
  return (
    <div
      role={kind === 'error' ? 'alert' : 'status'}
      className={`flex items-start gap-2.5 rounded-control border px-3.5 py-2.5 ${
        kind === 'error' ? 'border-transparent bg-error-soft text-error' : 'border-hairline bg-white'
      }`}
    >
      <Glyph size={20} className="mt-0.5 flex-none" aria-hidden />
      <div className="min-w-0 flex-1">{children}</div>
      {action && <div className="flex-none self-center">{action}</div>}
    </div>
  );
}

/** Stands on every page that shows results. */
export function Disclaimer() {
  return <p className="text-small text-muted">Kết quả đúng theo giả định đã nhập, không phải dự báo.</p>;
}
