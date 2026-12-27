import type { ReactNode } from 'react';

/** Names on the left, their values on the right, parted by hairlines. */
export function FactList({ children }: { children: ReactNode }) {
  return <dl className="divide-y divide-hairline">{children}</dl>;
}

export function Fact({ name, value, note }: { name: string; value: string; note?: string }) {
  return (
    <div className="py-2">
      <div className="flex items-baseline justify-between gap-4">
        <dt className="text-muted">{name}</dt>
        <dd className="text-right font-semibold whitespace-nowrap">{value}</dd>
      </div>
      {note && <dd className="text-right text-small text-muted">{note}</dd>}
    </div>
  );
}
