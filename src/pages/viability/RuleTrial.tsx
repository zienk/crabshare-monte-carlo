import { ArrowsLeftRight } from '@phosphor-icons/react';
import { useState } from 'react';
import { ChartFrame, HeatGrid, type HeatKey } from '../../charts';
import type { Scenario } from '../../engine/types';
import { GRID_ALLOWANCES, GRID_SHARES, withRules, type GridCell, type GridRules } from '../../engine/viability';
import { say } from '../../shell/message';
import { openPage } from '../../shell/routes';
import { store } from '../../state/store';
import { Button, DataTable, formatNumber, formatPer100 } from '../../ui';
import type { GridResult } from '../../worker/client';
import { PARTY_NAME, VERDICT_NAME } from '../shared';
import { fairestSentences, movedMoneySentences, sameRules, SIDES, signedMoney } from './conclusions';
import { VerdictWord } from './marks';
import { TIGHT, Words } from './Part';

const keyOf = ({ allowance, sharePct }: GridRules): HeatKey => ({ row: String(allowance), column: String(sharePct) });
const money = (allowance: number) => `${formatNumber(allowance)}\u00a0đ`;
const percent = (share: number) => `${formatNumber(share, 2)}%`;
/** The values of the grid and the one in force, which is usually not among them. */
const withCurrent = (values: number[], current: number) => [...new Set([...values, current])].toSorted((a, b) => a - b);

/** Copies the rules into set B and opens the page that compares it with the rules in force. */
function compare(scenario: Scenario, { allowance, sharePct }: GridRules) {
  const { rules } = withRules(scenario, allowance, sharePct)!;
  const before = store.get().state.ruleB;
  store.replace((s) => ({ ...s, ruleB: { rules, preorderPct: scenario.preorderPct } }));
  openPage('#/quy-tac');
  say({ kind: 'info', text: 'Bộ vừa xem đã thay cho bộ B.', undo: () => store.replace((s) => ({ ...s, ruleB: before })) });
}

/** Part 3: the grid of rules tried, with the opened rules beside the ones in force. */
export function RuleTrial({ scenario, grid }: { scenario: Scenario; grid: GridResult }) {
  const [picked, setPicked] = useState<HeatKey | null>(null); // null: the fairest
  const { current, cells, fairest, recheck } = grid;
  const tried = [current, ...cells.filter((cell) => !sameRules(cell, current))];
  const isPicked = (cell: GridCell) => picked?.row === keyOf(cell).row && picked.column === keyOf(cell).column;
  const opened = tried.find(isPicked) ?? fairest;
  const other = sameRules(opened, current) ? null : opened;
  const canTry = cells.length > 0;

  return (
    <>
      <Words sentences={fairestSentences(grid)} />
      {canTry && (
        <div className="mt-6 grid grid-cols-[minmax(0,1fr)] items-start gap-x-10 gap-y-8 @min-[860px]:grid-cols-[minmax(0,1fr)_372px]">
          <ChartFrame
            title="Bao nhiêu lô bị lỗ trên 100, theo từng bộ quy tắc"
            fileName="thu-doi-quy-tac"
            table={<TriedTable tried={tried} />}
          >
            <HeatGrid
              rows={{
                name: 'Trả mỗi con mỗi ngày',
                items: withCurrent(GRID_ALLOWANCES, current.allowance).map((value) => ({ key: String(value), label: money(value) })),
              }}
              columns={{
                name: 'Phần lời của người nuôi',
                items: withCurrent(GRID_SHARES, current.sharePct).map((value) => ({ key: String(value), label: percent(value) })),
              }}
              cells={tried.map((cell) => ({
                ...keyOf(cell),
                value: cell.worst,
                numbers: [formatPer100(cell.loss.investor), formatPer100(cell.loss.farmer)],
                lead: cell.loss.investor >= cell.loss.farmer ? 0 : 1,
              }))}
              gapName="bộ không thử"
              numberNames={['nhà đầu tư', 'người nuôi']}
              valueName="Số lô lỗ trên 100 lô của bên thiệt hơn"
              domain={[0, 1]}
              current={keyOf(current)}
              selected={other && keyOf(other)}
              onSelect={setPicked}
            />
          </ChartFrame>
          <div className="@min-[860px]:sticky @min-[860px]:top-[calc(var(--bar)+24px)]">
            <SideBySide current={current} other={other} recheck={other && sameRules(other, fairest) ? recheck : null} />
            {other && (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Button kind="primary" icon={ArrowsLeftRight} onClick={() => compare(scenario, other)}>
                  So sánh với quy tắc đang dùng
                </Button>
                {!sameRules(other, fairest) && (
                  <Button onClick={() => setPicked(null)}>
                    {sameRules(fairest, current) ? 'Bỏ chọn' : 'Về bộ chia đều nhất'}
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

interface Shown {
  name: string;
  cell: GridCell;
}

/** The rules in force always stay in view beside the ones the reader opened. */
function SideBySide({ current, other, recheck }: { current: GridCell; other: GridCell | null; recheck: GridCell | null }) {
  const columns: Shown[] = [
    { name: 'Đang dùng', cell: current },
    ...(other ? [{ name: 'Đang xem', cell: other }] : []),
    ...(recheck ? [{ name: 'Kiểm lại', cell: recheck }] : []),
  ];
  return (
    <>
      <h4 className="font-semibold">
        {other ? `Đang xem: trả ${money(other.allowance)}, chia ${percent(other.sharePct)}` : `Đang dùng: trả ${money(current.allowance)}, chia ${percent(current.sharePct)}`}
      </h4>
      <p className="mt-0.5 text-small text-muted">
        {!other
          ? 'Bấm một ô trong lưới để đặt bộ đó cạnh quy tắc đang dùng.'
          : recheck
            ? 'Bộ chia đều rủi ro nhất. Kiểm lại bằng 100.000 lô ngẫu nhiên khác.'
            : 'Quy tắc đang dùng nằm ở cột đầu.'}
      </p>
      <table className={`table mt-3 ${TIGHT} [&_tr>*]:align-baseline!`}>
        <caption className="sr-only">Quy tắc đang dùng bên cạnh bộ đang xem</caption>
        <thead>
          <tr>
            <th scope="col">
              <span className="sr-only">Kết quả</span>
            </th>
            {columns.map(({ name }) => (
              <th key={name} scope="col" className="is-number">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        {SIDES.map((side) => (
          <tbody key={side}>
            <tr>
              <th scope="rowgroup" colSpan={columns.length + 1} className="border-b-0! pb-0! font-semibold!">
                {PARTY_NAME[side]}
              </th>
            </tr>
            <Row name="Lô lỗ/100" columns={columns} text={(cell) => formatPer100(cell.loss[side])} />
            <Row name="Trung bình" columns={columns} text={(cell) => signedMoney(cell.mean[side])} />
            <tr className="text-small">
              <th scope="row" className="font-normal! text-muted">
                Kết luận
              </th>
              {columns.map(({ name, cell }) => (
                <td key={name} className="is-number">
                  <VerdictWord verdict={cell.verdict[side]} />
                </td>
              ))}
            </tr>
          </tbody>
        ))}
      </table>
      {other && (
        <div className="mt-4 space-y-1" aria-live="polite">
          {movedMoneySentences(current.mean, other.mean).map((sentence) => (
            <Words key={sentence} sentences={[sentence]} />
          ))}
        </div>
      )}
    </>
  );
}

function Row({ name, columns, text }: { name: string; columns: Shown[]; text(cell: GridCell): string }) {
  return (
    <tr>
      <th scope="row" className="border-b-0! pb-0! text-small font-normal! text-muted">
        {name}
      </th>
      {columns.map(({ name: column, cell }) => (
        <td key={column} className="is-number border-b-0! pb-0!">
          {text(cell)}
        </td>
      ))}
    </tr>
  );
}

function TriedTable({ tried }: { tried: GridCell[] }) {
  const [current] = tried;
  return (
    <DataTable
      caption="Mọi bộ quy tắc đã chạy, kể cả quy tắc đang dùng"
      maxHeight={360}
      rows={tried.toSorted((a, b) => a.allowance - b.allowance || a.sharePct - b.sharePct)}
      rowKey={(cell) => `${cell.allowance} ${cell.sharePct}`}
      columns={[
        { key: 'allowance', label: 'Trả mỗi con mỗi ngày', render: (cell) => `${money(cell.allowance)}${cell === current ? ' (đang dùng)' : ''}` },
        { key: 'sharePct', label: 'Người nuôi', numeric: true, render: (cell) => percent(cell.sharePct) },
        ...SIDES.flatMap((side) => [
          { key: `${side}Loss`, label: `${PARTY_NAME[side]}, lô lỗ trên 100`, numeric: true, render: (cell: GridCell) => formatPer100(cell.loss[side]) },
          { key: `${side}Mean`, label: 'Trung bình', numeric: true, render: (cell: GridCell) => signedMoney(cell.mean[side]) },
          { key: `${side}Verdict`, label: 'Kết luận', render: (cell: GridCell) => VERDICT_NAME[cell.verdict[side]] },
        ]),
      ]}
    />
  );
}
