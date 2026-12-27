import type { ReactNode } from 'react';
import type { Shape } from '../../engine/dist';
import type { ProductId } from '../../engine/types';
import { allowancePerCrabDay, averageOf, verdicts } from '../../engine/viability';
import { formatMoney, formatNumber } from '../../ui';
import { lossSentence, PARTY_NAME, PRODUCT_NAME, uncountedNote } from '../shared/words';
import { SIDES } from '../viability/conclusions';
import { Bar, Rack, SpreadRack } from './pictures';
import { CHEAPEST_ROE, farmerPay, MOVED, nameOfNumber, numbersBySource, RUNS, SCENARIOS, THIN_BUY_PRICE, typicalBatch, type Results } from './results';
import {
  afterChange,
  average,
  beforeTitle,
  cashLine,
  changedCount,
  checkedTitle,
  csharpLine,
  divisionLine,
  divisionTitle,
  exactly,
  farmerNote,
  cheapestLine,
  leftOver,
  lotTitle,
  nextSteps,
  numberNote,
  payTitle,
  priceLine,
  pythonLine,
  rackMeaning,
  sourcesNote,
  sourcesTitle,
  SPREAD_NAME,
  spreadTitle,
  triedLine,
  type Step,
} from './sentences';
import { CHECKS, SAVED } from './useResults';

/** Results arrive one by one. Until then a title asks its question, boxes are empty and words keep their place. */
export interface ScreenProps {
  results: Partial<Results>;
}

const PRODUCTS: ProductId[] = ['meat', 'roe'];
const WAITING = 'Đang tính…';

/** An amount is never split from its unit, nor a range in two, at the end of a line. */
const tie = (text: string) => text.replace(/(\d) (đ|triệu|trên|lô|con|ca)/g, '$1\u00a0$2').replace(/(\d)–(?=\d)/g, '$1\u2060–\u2060');

const Title = ({ children }: { children: string }) => <h1 className="present__title">{tie(children)}</h1>;

const Two = ({ a, b }: { a: string; b: string }) => (
  <>
    <span>{a}</span>
    <strong>{b}</strong>
  </>
);

/** 1. The question, with the picture of the whole app while nothing is known. */
function Question() {
  return (
    <>
      <h1 className="present__question">Chưa có lô cua thật nào, làm sao biết cách chia tiền của CrabShare có ổn không?</h1>
      <Rack loss={null} />
      <p className="present__lead">{rackMeaning(RUNS)}</p>
    </>
  );
}

/** 2. From the capital to what is left to divide, all on one scale. */
function Flow() {
  const scenario = SCENARIOS.meat;
  const batch = typicalBatch(scenario);
  const left = leftOver(batch);
  const full = Math.max(batch.revenue, batch.capital);
  const returned = Math.min(batch.capital, batch.revenue - batch.fee);
  const feeEnd = (100 * (returned + batch.fee)) / full;
  const share = (amount: number) => `${formatNumber((100 * amount) / left.amount)}%`;
  return (
    <>
      <Title>Một lô cua ra tiền thế nào?</Title>
      <p className="present__lead">
        Ví dụ {scenario.crabs} con {PRODUCT_NAME[scenario.product].toLocaleLowerCase('vi')}, mọi số ở mức thường gặp
      </p>
      <div className="present__flow">
        <p className="present__head">
          <span>
            Lô dùng vốn của nhà đầu tư <strong>{exactly(batch.capital)}</strong>
          </span>
        </p>
        <Bar
          full={full}
          parts={[
            { key: 'crabs', size: batch.crabs, tone: 'capital', children: <Two a="Mua cua" b={exactly(batch.crabs)} /> },
            { key: 'running', size: batch.running, tone: 'running', children: <Two a="Thức ăn, điện nước" b={`${exactly(batch.running)} trả người nuôi`} /> },
          ]}
        />
        <p className="present__head">
          <span>
            Bán cua được <strong>{exactly(batch.revenue)}</strong>
          </span>
          <span className="present__fee" style={{ marginRight: `${100 - feeEnd}%` }}>
            Phí CrabShare {formatNumber(scenario.rules.platformFeePct, 1)}%: {exactly(batch.fee)}
          </span>
        </p>
        <Bar
          full={full}
          parts={[
            { key: 'capital', size: returned, tone: 'capital', children: <Two a="Trả lại vốn" b={exactly(returned)} /> },
            { key: 'fee', size: batch.fee, tone: 'fee' },
            ...(left.kind === 'gain' ? [{ key: 'gain', size: left.amount, tone: 'gain' as const }] : []),
          ]}
        />
        {left.kind === 'gain' && (
          <svg className="present__wedge" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden>
            <path d={`M${feeEnd} 0H100V10H21Z`} />
          </svg>
        )}
        <div className={left.kind === 'gain' ? 'present__left' : 'present__none'}>
          <p>{tie(left.text)}</p>
          {left.kind === 'gain' && (
            <Bar
              full={left.amount}
              parts={[
                { key: 'investor', size: batch.investor, tone: 'gain', children: <Two a={PARTY_NAME.investor} b={`${share(batch.investor)}: ${exactly(batch.investor)}`} /> },
                { key: 'farmer', size: batch.remuneration, tone: 'running', children: <Two a={PARTY_NAME.farmer} b={`${share(batch.remuneration)}: ${exactly(batch.remuneration)}`} /> },
              ]}
            />
          )}
        </div>
        <p className="present__farmer">{tie(farmerNote(batch.farmer))}</p>
      </div>
    </>
  );
}

const SOURCE_NAME = { source: 'Có nguồn', partial: 'Có nguồn một phần', assumption: 'Giả định' } as const;

/** 3. Where the numbers come from. The lengths of the lists are the message. */
function Sources({ results: { ask } }: ScreenProps) {
  const lists = numbersBySource();
  return (
    <>
      <Title>{sourcesTitle({ source: lists.source.length, partial: lists.partial.length, assumption: lists.assumption.length })}</Title>
      <div className="present__sources">
        {(['source', 'partial', 'assumption'] as const).map((from) => (
          <section key={from}>
            <h2 className={`present__source badge--${from}`}>{SOURCE_NAME[from]}</h2>
            <ul>
              {lists[from].map(({ key, label }) => {
                const note = numberNote(key, ask ?? SAVED.ask);
                return (
                  <li key={key} className={note && ask ? 'is-noted' : undefined}>
                    {label}
                    {note && <span className={ask ? undefined : 'is-to-come'}>{note}</span>}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        <p className="present__small present__sourced">{sourcesNote(MOVED)}</p>
      </div>
    </>
  );
}

/** 4 and 5. One kind of crab under the rules in force: two parties, 100 boxes each. */
function Now({ results: { lots, cheapest }, product, filling }: ScreenProps & { product: ProductId; filling?: boolean }) {
  const lot = lots?.[product];
  return (
    <>
      <Title>{lot ? lotTitle(product, verdicts(SCENARIOS[product], lot)) : `${PRODUCT_NAME[product]} có ổn không?`}</Title>
      {SIDES.map((side) => {
        const party = lot?.parties[side];
        return (
          <section key={side} className="present__party" aria-label={PARTY_NAME[side]}>
            <div>
              <h2>{PARTY_NAME[side]}</h2>
              <p className="present__count">{party ? tie(lossSentence(party.loss)) : WAITING}</p>
              <p>{party ? tie(average(party)) : '\u00a0'}</p>
              {side === 'farmer' && (
                <p className="present__small">
                  Đã trừ công và máy móc
                  <br />
                  {lot ? tie(cashLine(lot.cash)) : '\u00a0'}
                </p>
              )}
            </div>
            <Rack loss={party?.loss ?? null} filling={filling} />
          </section>
        );
      })}
      <p className="present__key">
        Mỗi ô là 1 lô
        <span className="is-loss">lỗ</span>
        <span className="is-gain">lời</span>
      </p>
      {product === 'roe' && (
        <p className="present__cheapest">
          {cheapest ? tie(cheapestLine(averageOf(SCENARIOS.roe.inputs.sellPrice, SCENARIOS.roe.shape), cheapest, CHEAPEST_ROE)) : WAITING}
        </p>
      )}
    </>
  );
}

/** What the farmer is paid above what it costs, on one scale. `named` writes the amounts beside and in the bars. */
function Pay({ pay, named = false }: { pay: ReturnType<typeof farmerPay>; named?: boolean }) {
  const full = Math.max(pay.paid, pay.spent);
  const short = Math.round(pay.spent) - Math.round(pay.paid);
  return (
    <>
      {named && (
        <p>
          Được trả <strong>{tie(formatMoney(pay.paid))}</strong>
        </p>
      )}
      <Bar
        full={full}
        parts={[
          { key: 'paid', size: pay.paid, tone: 'paid', children: named && <span>thức ăn, điện nước</span> },
          ...(short > 0 ? [{ key: 'short', size: short, tone: 'loss' as const, children: named && <strong>thiếu {formatMoney(short)}</strong> }] : []),
        ]}
      />
      {named && (
        <p>
          Tốn khoảng <strong>{tie(formatMoney(pay.spent))}</strong>
        </p>
      )}
      <Bar full={full} parts={pay.costs.map(({ name, amount }) => ({ key: name, size: amount, tone: 'cost', children: named && <Two a={name} b={formatMoney(amount)} /> }))} />
    </>
  );
}

/** 6. The batch before anybody divides it, and what the farmer is paid beside what it costs. */
function Why({ results: { lots } }: ScreenProps) {
  const pay = farmerPay(SCENARIOS.meat);
  return (
    <>
      <Title>{lots ? beforeTitle(lots) : 'Trước khi chia tiền, cả lô lời hay lỗ?'}</Title>
      <div className="present__pair">
        {PRODUCTS.map((product) => {
          const total = lots?.[product].total;
          return (
            <section key={product}>
              <Rack loss={total?.loss ?? null} />
              <h2>
                {PRODUCT_NAME[product]}: {total ? tie(lossSentence(total.loss)) : WAITING}
              </h2>
              <p>{total ? tie(average(total)) : '\u00a0'}</p>
            </section>
          );
        })}
      </div>
      <p className="present__small">Gộp cả ba bên. {uncountedNote(SCENARIOS.meat)}</p>
      <section className="present__pay">
        <header>
          <h2>{payTitle(pay)}</h2>
          <p className="present__small">mỗi con cua, mỗi ngày</p>
        </header>
        <div>
          <Pay pay={pay} named />
        </div>
      </section>
    </>
  );
}

/** 7. The fairest of the rules tried, beside the ones in force, and how far the price alone would have to go. */
function Better({ results: { lots, division, price } }: ScreenProps) {
  return (
    <>
      <Title>{lots && division ? divisionTitle(lots, division) : 'Đổi cách chia có giúp được không?'}</Title>
      <p className="present__lead">{division ? triedLine(division) : WAITING}</p>
      <div className="present__matrix">
        <span />
        {SIDES.map((side) => (
          <h2 key={side}>{PARTY_NAME[side]}</h2>
        ))}
        {PRODUCTS.map((product) => {
          const scenario = SCENARIOS[product];
          const [now, best] = [lots?.[product], division?.[product]];
          const before = now && verdicts(scenario, now);
          return [
            <div key={product}>
              <h2>{PRODUCT_NAME[product]}</h2>
              <p className="present__rules">{best ? tie(divisionLine(best, { allowance: allowancePerCrabDay(scenario), sharePct: scenario.rules.baseSharePct })) : WAITING}</p>
            </div>,
            ...SIDES.map((side) => (
              <div key={`${product}-${side}`}>
                <Rack loss={now && best ? best.loss[side] : null} before={now?.parties[side].loss} />
                <p>{now && best ? tie(changedCount(now.parties[side].loss, best.loss[side])) : '\u00a0'}</p>
                <p className="present__small">{before && best ? tie(afterChange(before[side], best.verdict[side], best.mean[side])) : '\u00a0'}</p>
              </div>
            )),
          ];
        })}
      </div>
      <div className="present__price">
        <h2>Giá bán để cả lô hòa vốn</h2>
        <div>
          {PRODUCTS.map((product) => (
            <p key={product}>
              {PRODUCT_NAME[product]}: {lots && price ? tie(priceLine(lots[product].total, price[product])) : WAITING}
            </p>
          ))}
        </div>
      </div>
    </>
  );
}

const SHAPES: Shape[] = ['pert', 'triangular'];
/** A number whose typical level is far from the middle, so the two ways of drawing it differ to the eye. */
const DRAWN = SCENARIOS.roe.inputs.feedActual;
const DRAWN_NAME = 'tiền thức ăn';

/** 8. What is checked, and what nobody can check yet. */
function Trust({ results: { spread } }: ScreenProps) {
  return (
    <>
      <Title>{checkedTitle(CHECKS)}</Title>
      <div className="present__trust">
        <section>
          <h2>Đã kiểm</h2>
          <div>
            <p>{tie(csharpLine(CHECKS.csharp))}</p>
            <p>{pythonLine(CHECKS.python)}</p>
          </div>
        </section>
        <section>
          <div>
            <h2>Chưa biết</h2>
            <p>Chưa có lô thật nào để so</p>
            <p>{spread ? spreadTitle(spread) : 'Đổi cách bốc số thì cả lô cua gạch ra sao?'}</p>
            <p className="present__small">Hình bên: 100 lần thử {DRAWN_NAME}</p>
          </div>
          <div>
            {SHAPES.map((shape) => (
              <figure key={shape}>
                <SpreadRack range={DRAWN} shape={shape} />
                <p className="present__levels">
                  <span>thấp</span>
                  <span style={{ left: `${(100 * (DRAWN.mode - DRAWN.low)) / (DRAWN.high - DRAWN.low)}%` }}>thường gặp</span>
                  <span>cao</span>
                </p>
                <figcaption>
                  {SPREAD_NAME[shape]}
                  <strong>{spread ? tie(average(spread[shape])) : '\u00a0'}</strong>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}

/** 9. Three things to discuss, each beside the picture it follows from. */
function Next({ results: { lots, ask, price, cheapest } }: ScreenProps) {
  const pay = farmerPay(SCENARIOS.meat);
  const known = lots && ask && price && cheapest ? { lots, ask, price } : null;
  const steps = nextSteps({ ...(known ?? SAVED), pay, cheapest: CHEAPEST_ROE, thinBuyPrice: THIN_BUY_PRICE, nameOf: nameOfNumber });
  const pictures: Record<Step['from'], (product: ProductId) => ReactNode> = {
    total: (product) => <Rack loss={lots?.[product].total.loss ?? null} />,
    pay: () => (
      <div className="present__mini">
        <Pay pay={pay} />
      </div>
    ),
    // The whole batch at the assumed price, and at that of the cheapest quarter.
    price: (product) => (
      <div className="present__prices">
        <Rack loss={lots?.[product].total.loss ?? null} />
        {product === 'roe' && <Rack loss={cheapest?.total.loss ?? null} />}
      </div>
    ),
  };
  return (
    <>
      <Title>CrabShare nên làm gì tiếp?</Title>
      <p className="present__lead">{known ? 'Đây là hướng để bàn, chưa phải điều đã chứng minh.' : WAITING}</p>
      <ol className={`present__steps ${known ? '' : 'is-to-come'}`}>
        {steps.map(({ from, product, action, because }) => (
          <li key={from}>
            {pictures[from](product)}
            <div>
              <h2>{action}</h2>
              <p>{tie(because)}</p>
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}

export interface Screen {
  name: string;
  /** Shows results of the calculation, so the foot says what they are worth. */
  hasResults: boolean;
  tone?: 'forest' | 'paper';
  Body(props: ScreenProps): ReactNode;
}

const MeatNow = (props: ScreenProps) => <Now {...props} product="meat" filling />;
const RoeNow = (props: ScreenProps) => <Now {...props} product="roe" />;

/** Paper is what goes in and white is what was worked out, as on the other pages. */
export const SCREENS: Screen[] = [
  { name: 'Câu hỏi', hasResults: false, tone: 'forest', Body: Question },
  { name: 'Một lô ra tiền thế nào', hasResults: true, Body: Flow },
  { name: 'Số nào có nguồn', hasResults: false, tone: 'paper', Body: Sources },
  { name: 'Kết quả cua thịt', hasResults: true, Body: MeatNow },
  { name: 'Kết quả cua gạch', hasResults: true, Body: RoeNow },
  { name: 'Vì sao', hasResults: true, Body: Why },
  { name: 'Cải thiện được gì', hasResults: true, Body: Better },
  { name: 'Đã kiểm gì, chưa biết gì', hasResults: true, Body: Trust },
  { name: 'Làm gì tiếp', hasResults: true, Body: Next },
];
