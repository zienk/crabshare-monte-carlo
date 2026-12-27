import { ArrowSquareOut } from '@phosphor-icons/react';
import { Badge, BADGE_TEXT } from '../../ui';
import { levelsOf, levelText, RULES_COMMIT, valueText, type AssumptionGroup, type AssumptionRow } from './rows';

const LEVELS = [
  ['low', 'Thấp'],
  ['mode', 'Thường gặp'],
  ['high', 'Cao'],
] as const;

/**
 * The numbers of one group. All groups share the same column widths, so their columns stand under each other.
 * Below 900 px every row becomes a block, because six columns do not fit.
 */
export function AssumptionTable({ group }: { group: AssumptionGroup }) {
  const ranges = group.rows.some(({ value }) => levelsOf(value));
  return (
    <table className="table table-fixed max-lg:block">
      <caption className="sr-only">{group.title}</caption>
      <colgroup className="max-lg:hidden">
        <col className="w-[24%]" />
        <col className="w-[8.5%]" />
        <col className="w-[10%]" />
        <col className="w-[8.5%]" />
        <col className="w-[18.5%]" />
        <col />
      </colgroup>
      <thead className="max-lg:sr-only">
        <tr>
          <th scope="col">Số</th>
          {ranges ? (
            LEVELS.map(([level, name]) => (
              <th key={level} scope="col" className="is-number">
                {name}
              </th>
            ))
          ) : (
            <th scope="col" colSpan={3} className="is-number">
              Mức dùng
            </th>
          )}
          <th scope="col" className="lg:pl-8">
            Loại
          </th>
          <th scope="col">Căn cứ</th>
        </tr>
      </thead>
      <tbody className="max-lg:block">
        {group.rows.map((row) => (
          <Row key={row.key} row={row} />
        ))}
      </tbody>
    </table>
  );
}

const CELL = 'max-lg:block max-lg:border-0 max-lg:p-0';

function Row({ row: { meta, value, usual, kind } }: { row: AssumptionRow }) {
  const levels = levelsOf(value);
  const unit = value === null || typeof value === 'string' ? '' : meta.unit;
  return (
    <tr
      className={`${levels ? 'max-lg:grid max-lg:grid-cols-3' : 'max-lg:flex max-lg:flex-wrap max-lg:items-center max-lg:gap-x-3'} max-lg:gap-y-2 max-lg:border-b max-lg:border-hairline max-lg:py-4 max-lg:last:border-b-0 lg:last:[&>*]:border-b-0`}
    >
      <th scope="row" className={`${CELL} max-lg:col-span-3 max-lg:basis-full`}>
        {meta.label}
        {levels && <span className="ml-1.5 text-small font-normal whitespace-nowrap text-muted">{meta.unit}</span>}
        <span className="mt-0.5 block text-small font-normal text-pretty text-muted">{meta.help}</span>
      </th>
      {levels ? (
        LEVELS.map(([level, name]) => (
          <td key={level} className={`${CELL} is-number max-lg:text-left ${level === 'mode' ? 'font-semibold' : ''}`}>
            <span className="block text-small font-normal text-muted lg:hidden">{name}</span>
            {levelText(levels[level])}
          </td>
        ))
      ) : (
        <td colSpan={3} className={`${CELL} is-number font-semibold max-lg:text-left`}>
          {valueText(value)}
          {unit && <span className="font-normal">{unit.startsWith('%') ? unit : ` ${unit}`}</span>}
        </td>
      )}
      <td className={`${CELL} max-lg:col-span-3 lg:pl-8`}>
        <Badge kind={kind} />
      </td>
      <td className={`${CELL} text-pretty max-lg:col-span-3 max-lg:basis-full`}>
        {kind === 'edited' && (
          <p className="mb-1">
            Mặc định: <span className="font-medium">{valueText(usual)}</span> ({BADGE_TEXT[meta.provenance].replace(/^[CG]/, (c) => c.toLowerCase())}).
          </p>
        )}
        <p>{meta.provenance === 'system' ? `Code CrabShare, commit ${RULES_COMMIT}` : meta.note}</p>
        {meta.sources.length > 0 && (
          <ul className="mt-1 text-small">
            {meta.sources.map(({ title, url }) => (
              <li key={url}>
                <a className="link" href={url} target="_blank" rel="noreferrer">
                  {title}
                  <ArrowSquareOut size={13} className="ml-1 inline align-[-1px]" aria-label="mở trong thẻ mới" />
                </a>
              </li>
            ))}
          </ul>
        )}
      </td>
    </tr>
  );
}
