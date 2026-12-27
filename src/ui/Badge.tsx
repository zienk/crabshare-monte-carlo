import type { Provenance } from './types';

export type BadgeKind = Provenance | 'edited';

export const BADGE_TEXT: Record<BadgeKind, string> = {
  source: 'Có nguồn',
  partial: 'Có nguồn một phần',
  assumption: 'Giả định',
  system: 'Quy tắc CrabShare',
  edited: 'Đã sửa',
};

export interface BadgeProps {
  kind: BadgeKind;
}

export function Badge({ kind }: BadgeProps) {
  return <span className={`badge badge--${kind}`}>{BADGE_TEXT[kind]}</span>;
}
