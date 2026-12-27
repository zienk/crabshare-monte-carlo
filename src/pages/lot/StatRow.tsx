import type { ReactNode } from 'react';

/** Three figures on the lines of the three columns of the party switch above. Stands inside an `@container`. */
export function StatRow({ className = '', children }: { className?: string; children: ReactNode }) {
  return (
    <div className={`grid gap-x-6 gap-y-5 @min-[500px]:grid-cols-2 @min-[740px]:grid-cols-3 @min-[740px]:gap-x-0 @min-[740px]:[&>*+*]:pl-[17px] ${className}`}>
      {children}
    </div>
  );
}
