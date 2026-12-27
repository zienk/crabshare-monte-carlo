import type { ReactNode } from 'react';

export interface DataColumn<Row> {
  key: string;
  label: ReactNode;
  /** Right aligned, digits in line, never wrapped. */
  numeric?: boolean;
  /** The cell. Without it, `row[key]` is shown as it is. */
  render?(row: Row): ReactNode;
}

export interface DataTableProps<Row> {
  columns: DataColumn<Row>[];
  rows: Row[];
  /** Says what the table holds; also names the scroll area. */
  caption: string;
  /** Keep the caption for screen readers only, when a heading above already says it. */
  captionHidden?: boolean;
  rowKey?(row: Row, index: number): string | number;
  /** Scroll inside this height, in pixels, with the header in place. */
  maxHeight?: number;
}

/** The first column names the row. On narrow screens the table scrolls sideways by itself. */
export function DataTable<Row extends object>({ columns, rows, caption, captionHidden, rowKey, maxHeight }: DataTableProps<Row>) {
  return (
    <div className="overflow-auto" style={{ maxHeight }} role="region" aria-label={caption}>
      <table className="table">
        <caption className={captionHidden ? 'sr-only' : 'pb-2 text-left text-small text-muted'}>{caption}</caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key} scope="col" className={column.numeric ? 'is-number' : undefined}>
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={rowKey ? rowKey(row, index) : index}>
              {columns.map((column, place) => {
                const Cell = place === 0 ? 'th' : 'td';
                const content = column.render ? column.render(row) : (row as Record<string, ReactNode>)[column.key];
                return (
                  <Cell key={column.key} scope={place === 0 ? 'row' : undefined} className={column.numeric ? 'is-number' : undefined}>
                    {content}
                  </Cell>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
