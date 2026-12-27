import { BADGE_TEXT, type BadgeKind } from '../../ui';
import { KINDS, RULES_COMMIT } from './rows';

export type Shown = BadgeKind | 'all';

const MEANING: Record<Shown, string> = {
  all: 'Bấm vào một loại để chỉ xem các số loại đó.',
  source: 'Từ ba lần ghi nhận độc lập trở lên, đã mở trang gốc để kiểm. Mức thường gặp là số đứng giữa của các lần đó.',
  partial: 'Chỉ có một hoặc hai lần ghi nhận, hoặc phải suy ra từ số khác. Cách suy ra ghi ở từng dòng.',
  assumption: 'Nhóm tự đặt vì chưa tìm được nguồn, hoặc vì đây là lựa chọn của nhóm.',
  system: `Đọc từ code CrabShare tại commit ${RULES_COMMIT}. Code đổi sau đó thì phải đọc lại. Đây là quy tắc, không phải số đo ngoài đời.`,
  edited: 'Bạn đã sửa các số này. Căn cứ ghi trong bảng là của mức mặc định.',
};

interface KindFilterProps {
  count: Record<BadgeKind, number>;
  total: number;
  value: Shown;
  onChange(value: Shown): void;
}

/** How many numbers there are of each kind; also the filter for the tables below. */
export function KindFilter({ count, total, value, onChange }: KindFilterProps) {
  const options: { kind: Shown; name: string; number: number }[] = [
    { kind: 'all', name: 'Tất cả', number: total },
    ...KINDS.map((kind) => ({ kind, name: BADGE_TEXT[kind], number: count[kind] })),
  ];
  return (
    <div>
      <div role="group" aria-label="Loại căn cứ" className="grid grid-cols-3 border-b border-hairline lg:grid-cols-6">
        {options.map(({ kind, name, number }) => {
          const chosen = kind === value;
          return (
            <button
              key={kind}
              type="button"
              aria-pressed={chosen}
              disabled={number === 0 && !chosen}
              onClick={() => onChange(chosen ? 'all' : kind)}
              className={`-mb-px flex flex-col items-start border-b-3 px-3 pt-2 pb-2.5 text-left max-lg:nth-[3n+1]:pl-0 disabled:text-muted lg:border-l lg:border-l-hairline lg:px-4 lg:first:border-l-0 lg:first:pl-0 ${
                chosen ? 'border-b-ink' : 'border-b-transparent enabled:hover:border-b-hairline'
              }`}
            >
              <span className="text-section font-semibold">{number}</span>
              <span className={chosen ? 'font-medium' : 'text-muted'}>{name}</span>
            </button>
          );
        })}
      </div>
      <p aria-live="polite" className="mt-3 max-w-[88ch] text-pretty">
        {MEANING[value]}
      </p>
    </div>
  );
}
