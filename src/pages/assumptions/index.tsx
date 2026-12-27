import { FileCsv } from '@phosphor-icons/react';
import { useMemo, useState } from 'react';
import { download, toCsv } from '../../state/files';
import { useApp } from '../../state/store';
import { Button, PageHeader, Section } from '../../ui';
import { PRODUCT_NAME, ProductSwitch, TwoZone } from '../shared';
import { AssumptionTable } from './AssumptionTable';
import { KindFilter, type Shown } from './KindFilter';
import { assumptionCsv, assumptionGroups, countKinds } from './rows';
import { PriceHistory } from './PriceHistory';
import { StudyList } from './StudyList';
import { WeakPoints } from './WeakPoints';

const WEAK = 'cho-con-yeu';

export default function AssumptionsPage() {
  const { validScenario, valid } = useApp();
  const { plan, runs, seed } = valid;
  const { product } = validScenario;
  const [chosen, setChosen] = useState<Shown>('all');

  const groups = useMemo(() => assumptionGroups(validScenario, plan), [validScenario, plan]);
  const count = countKinds(groups);
  const total = groups.reduce((sum, { rows }) => sum + rows.length, 0);
  // Resetting the numbers in the menu can empty the kind in view.
  const shown = chosen !== 'all' && count[chosen] === 0 ? 'all' : chosen;
  const visible = groups
    .map((group) => ({ ...group, rows: group.rows.filter(({ kind }) => shown === 'all' || kind === shown) }))
    .filter(({ rows }) => rows.length > 0);

  const showWeak = () => {
    const place = document.getElementById(WEAK)!;
    place.scrollIntoView();
    place.focus({ preventScroll: true });
  };

  return (
    <TwoZone>
      <PageHeader
        title={`${count.assumption} trên ${total} số là giả định${count.edited > 0 ? `, ${count.edited} số bạn đã sửa` : ''}`}
        lead={
          <>
            Các số chỉnh được khi mô phỏng {PRODUCT_NAME[product].toLocaleLowerCase('vi')}, và mỗi số lấy từ đâu. Vài số cố định theo quy tắc
            CrabShare, như 3 ngày bỏ phiếu, không nằm trong bảng.{' '}
            <button type="button" className="link" onClick={showWeak}>
              Xem những chỗ còn yếu
            </button>
          </>
        }
        actions={
          <>
            <div className="w-56">
              <ProductSwitch />
            </div>
            <Button
              icon={FileCsv}
              onClick={() =>
                download(`gia-dinh-${product === 'meat' ? 'cua-thit' : 'cua-gach'}.csv`, toCsv(assumptionCsv(validScenario, groups, runs, seed)))
              }
            >
              Tải bảng số
            </Button>
          </>
        }
      />
      <div className="mt-8">
        <KindFilter count={count} total={total} value={shown} onChange={setChosen} />
      </div>
      <div className="[&>.section:first-child]:pt-8">
        {visible.map((group) => (
          <Section key={group.key} title={group.title} note={group.note}>
            <AssumptionTable group={group} />
          </Section>
        ))}
      </div>
      <div className="mt-10 border-t border-hairline">
        <PriceHistory key={product} scenario={validScenario} />
      </div>
      <div className="mt-10 border-t border-hairline">
        <StudyList scenario={validScenario} />
      </div>
      <WeakPoints product={product} id={WEAK} />
    </TwoZone>
  );
}
