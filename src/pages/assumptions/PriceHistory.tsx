import { useMemo, useState } from 'react';
import { ChartFrame, PriceChart } from '../../charts';
import { PRICE_WINDOW, pricesOf, pointsOf, type Price } from '../../data/prices';
import { quarterOf } from '../../engine/levels';
import type { Scenario } from '../../engine/types';
import { DataTable, formatNumber, Section, Segmented } from '../../ui';
import { PRODUCT_NAME } from '../shared';

const KIND_NAME: Record<Price['kind'], string> = { sell: 'Giá bán', buy: 'Giá mua về nuôi' };
const QUARTERS = 8; // from January 2025 to December 2026

const monthText = (month: string) => `${Number(month.slice(5))}/${month.slice(0, 4)}`;

/** The prices that were found, by month, behind the three levels in use. */
export function PriceHistory({ scenario: { product, inputs } }: { scenario: Scenario }) {
  const [kind, setKind] = useState<Price['kind']>('sell');
  const points = useMemo(() => pointsOf(product, kind), [product, kind]);
  const all = useMemo(() => pricesOf(product, kind), [product, kind]);
  const quarters = new Set(points.map(({ month }) => quarterOf(month))).size;
  const places = new Set(points.map(({ place }) => place)).size;
  const crab = PRODUCT_NAME[product].toLocaleLowerCase('vi');

  return (
    <Section
      title="Giá thật ghi được theo từng tháng"
      note={`${points.length} lần ghi nhận ở ${places} nơi, trong ${quarters} trên ${QUARTERS} quý. Tháng trống là chưa tìm được nguồn.`}
      action={<Segmented label="Loại giá" value={kind} onChange={setKind} options={(['sell', 'buy'] as const).map((value) => ({ value, label: KIND_NAME[value] }))} />}
    >
      <ChartFrame
        title={`${KIND_NAME[kind]} ${crab} theo từng tháng`}
        titleHidden
        fileName={`gia-${kind === 'sell' ? 'ban' : 'mua'}-${product === 'meat' ? 'cua-thit' : 'cua-gach'}`}
        table={<PriceTable prices={all} caption={`${KIND_NAME[kind]} ${crab}: mọi giá đã tìm được, kể cả giá không dùng`} />}
      >
        <PriceChart points={points} levels={kind === 'sell' ? inputs.sellPrice : inputs.buyPrice} {...PRICE_WINDOW} yLabel={`${KIND_NAME[kind]} mỗi kg`} />
      </ChartFrame>
    </Section>
  );
}

const PriceTable = ({ prices, caption }: { prices: Price[]; caption: string }) => (
  <DataTable
    caption={caption}
    maxHeight={480}
    rows={prices}
    columns={[
      { key: 'month', label: 'Tháng', render: ({ month }) => monthText(month) },
      { key: 'place', label: 'Nơi' },
      { key: 'type', label: 'Loại', render: ({ type, size }) => (size ? `${type}, ${size}` : type) },
      { key: 'low', label: 'Thấp', numeric: true, render: ({ low }) => formatNumber(low) },
      { key: 'high', label: 'Cao', numeric: true, render: ({ high }) => formatNumber(high) },
      {
        key: 'url',
        label: 'Nguồn',
        render: ({ url, publisher }) => (
          <a className="link" href={url} target="_blank" rel="noreferrer">
            {publisher}
          </a>
        ),
      },
      { key: 'skip', label: 'Dùng để đặt mức', render: ({ skip }) => (skip ? `Không: ${skip.charAt(0).toLocaleLowerCase('vi')}${skip.slice(1)}` : 'Có') },
    ]}
  />
);
