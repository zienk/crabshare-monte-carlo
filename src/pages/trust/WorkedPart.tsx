import { CaretLeft, CaretRight } from '@phosphor-icons/react';
import { useId, useMemo, useState } from 'react';
import type { LotResult } from '../../engine/analysis';
import { evaluate, trace, type TraceStep } from '../../engine/batch';
import { INPUT_META } from '../../engine/defaults';
import { modeInputs } from '../../engine/draws';
import { vi } from '../../engine/format';
import { UNCERTAIN_KEYS, type BatchInputs, type Scenario } from '../../engine/types';
import { Button, DataTable, Disclosure, formatNumber, Segmented, useNumberText } from '../../ui';
import { Fact, FactList, PRODUCT_NAME, roughly } from '../shared';
import { Compact, Part } from './Part';
import { GROUPS, randomBatch, resultText, sampleInvestors, wordsOf } from './worked';

export interface WorkedPartProps {
  scenario: Scenario;
  seed: number;
  /** How many batches the run has: the largest number of a random batch. */
  runs: number;
  /** The result of that run, to set the typical batch beside the average. */
  lot: LotResult | null;
}

export function WorkedPart({ scenario, seed, runs, lot }: WorkedPartProps) {
  const [kind, setKind] = useState<'typical' | 'random'>('typical');
  const [wanted, setWanted] = useState(7);
  const number = Math.min(wanted, runs); // a later run may have fewer batches
  const inputs = useMemo(
    () => (kind === 'typical' ? modeInputs(scenario) : randomBatch(scenario, seed, number)),
    [scenario, seed, kind, number],
  );
  const outcome = useMemo(() => evaluate(scenario, inputs), [scenario, inputs]);
  const steps = useMemo(() => trace(scenario, inputs), [scenario, inputs]);
  const crab = PRODUCT_NAME[scenario.product].toLocaleLowerCase('vi');

  let before = 0;
  const groups = GROUPS.map((group) => {
    const own = steps.filter((step) => step.group === group.key);
    const start = before + 1;
    before += own.length;
    return { ...group, steps: own, start };
  });

  return (
    <Part
      id="mot-lo"
      title="Giải một lô từng bước"
      note={`Một lô ${crab}, từ vốn tới tiền của mỗi bên. Mỗi bước có cách tính, số thay vào và kết quả, để bấm máy tính kiểm lại. Số con và số tiền được làm tròn ngay ở từng bước.`}
    >
      <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
        <Segmented
          label="Chọn lô"
          value={kind}
          onChange={setKind}
          options={[
            { value: 'typical', label: 'Lô thường gặp' },
            { value: 'random', label: 'Lô ngẫu nhiên' },
          ]}
        />
        {kind === 'random' && <BatchNumber value={number} max={runs} onChange={setWanted} />}
      </div>
      <p className="mt-3 max-w-[88ch] text-pretty">
        {kind === 'typical' ? (
          <>
            Mọi số ở mức thường gặp và không có sự cố. Đây không phải kết quả trung bình
            {lot && (
              <>
                : nhà đầu tư ở lô này {roughly(outcome.investor)}, còn trung bình của {formatNumber(lot.runs)} lô là {roughly(lot.parties.investor.mean)}
              </>
            )}
            .
          </>
        ) : (
          <>
            Đây đúng là lô số {formatNumber(number)} trong {formatNumber(runs)} lô của lần chạy này (seed {seed}). Chọn lại số này sẽ ra đúng các số này. Số lẻ chỉ hiện 6
            chữ số sau dấu phẩy, nên bấm máy có thể lệch vài đồng trên mỗi triệu đồng.
          </>
        )}
      </p>

      <Drawn scenario={scenario} inputs={inputs} />

      <div className="mt-6 divide-y divide-hairline border-y border-hairline">
        {groups.map(({ key, title, result, steps: own, start }, i) => {
          const last = own.findLast(({ label }) => label === result)!;
          return (
            <Disclosure key={key} title={title} note={<GroupResult step={last} />} defaultOpen={i === 0}>
              <ol start={start} className="divide-y divide-hairline border-t border-hairline">
                {own.map((step, k) => (
                  <Step key={step.label} number={start + k} step={step} />
                ))}
              </ol>
            </Disclosure>
          );
        })}
      </div>

      <h3 className="mt-8 font-semibold">Chia cho ba nhà đầu tư mẫu</h3>
      <p className="mt-0.5 mb-3 max-w-[88ch] text-small text-pretty text-muted">
        Ba người góp 50%, 30% và 20% vốn. Lời lỗ chia theo vốn góp, bỏ phần lẻ, rồi vài đồng còn lại phát mỗi người một đồng, ai có phần lẻ lớn nhất nhận trước.
        {scenario.crabs % 10 !== 0 && ' Vốn góp tính theo số con cua, nên với lô này tỷ lệ chỉ gần đúng.'}
      </p>
      <Split investors={sampleInvestors(outcome, scenario.crabs)} capital={outcome.capital} investor={outcome.investor} />
    </Part>
  );
}

function BatchNumber({ value, max, onChange }: { value: number; max: number; onChange(value: number): void }) {
  const id = useId();
  const [typed, setTyped] = useState(value);
  const inRange = (n: number) => Number.isInteger(n) && n >= 1 && n <= max;
  const accept = (next: number | null) => {
    if (next === null) return;
    setTyped(next);
    if (inRange(next)) onChange(next);
  };
  const { message, inputProps } = useNumberText({
    value: typed,
    onChange: accept,
    limits: { min: 1, max, step: 1 },
    issue: inRange(typed) ? undefined : `Nhập số nguyên từ 1 đến ${formatNumber(max)}. Bên dưới vẫn là lô số ${formatNumber(value)}.`,
  });
  return (
    <div>
      <div className="flex items-center gap-2">
        <label htmlFor={id} className="font-medium whitespace-nowrap">
          Lô số
        </label>
        <div className="w-28">
          <input id={id} className="field-input" aria-describedby={message ? `${id}error` : undefined} {...inputProps} />
        </div>
        <Button className="px-2!" aria-label="Lô trước" disabled={value <= 1} onClick={() => accept(value - 1)} icon={CaretLeft} />
        <Button className="px-2!" aria-label="Lô sau" disabled={value >= max} onClick={() => accept(value + 1)} icon={CaretRight} />
      </div>
      {message && (
        <p id={`${id}error`} role="alert" className="mt-1.5 text-small text-error">
          {message}
        </p>
      )}
    </div>
  );
}

/** The numbers this batch starts from. */
function Drawn({ scenario, inputs }: { scenario: Scenario; inputs: BatchInputs }) {
  const meta = INPUT_META[scenario.product];
  const unitOf = (unit: string) => (unit === '%' ? '%' : `\u00a0${unit}`);
  const facts = [
    ...UNCERTAIN_KEYS.map((key) => ({ name: meta[key].label, value: `${vi(inputs[key])}${unitOf(meta[key].unit)}` })),
    { name: 'Chết hàng loạt', value: inputs.massDeath ? 'có' : 'không' },
    { name: 'Người đặt trước bỏ cọc', value: inputs.buyerDefaults ? 'có' : 'không' },
  ];
  const columns = [facts.slice(0, 5), facts.slice(5, 9), facts.slice(9)];
  return (
    <div className="mt-5">
      <h3 className="mb-1 font-semibold">Số của lô này</h3>
      <div className="grid gap-x-10 text-small sm:grid-cols-2 lg:grid-cols-3">
        {columns.map((own, i) => (
          <div key={i} className="max-sm:not-first:border-t max-sm:not-first:border-hairline">
            <FactList>
              {own.map((fact) => (
                <Fact key={fact.name} {...fact} />
              ))}
            </FactList>
          </div>
        ))}
      </div>
    </div>
  );
}

const SHORT: Record<string, string> = { 'Tiền lời của lô, âm là lỗ': 'Tiền lời của lô' };

function GroupResult({ step }: { step: TraceStep }) {
  return (
    <span className="text-body whitespace-nowrap text-ink">
      <span className="text-muted max-sm:hidden">{SHORT[step.label] ?? step.label}: </span>
      <span className="font-semibold">{resultText(step)}</span>
    </span>
  );
}

/** Keeps a number with its unit, and a sign with what follows it, so a long sum breaks before a sign. */
const tidy = (sum: string) => sum.replace(/ (con|kg|g|đ|ngày)(?![\p{L}])/gu, '\u00a0$1').replace(/([×−+/]) /g, '$1\u00a0');

function Step({ number, step }: { number: number; step: TraceStep }) {
  const words = wordsOf(step);
  return (
    <li className="grid gap-x-6 gap-y-1 py-2.5 pl-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_170px]">
      <div className="relative">
        <span className="absolute -left-8 text-small leading-[1.8] text-muted tabular-nums">{number}</span>
        <span className="font-medium">{step.label}</span>
        {words && <span className="block text-small text-pretty text-muted">{words}</span>}
      </div>
      <div className="tabular-nums">{tidy(step.formula)}</div>
      <div className="font-semibold tabular-nums lg:text-right">
        <span className="lg:hidden">= </span>
        {resultText(step)}
      </div>
    </li>
  );
}

interface SplitProps {
  investors: ReturnType<typeof sampleInvestors>;
  capital: number;
  investor: number;
}

function Split({ investors, capital, investor }: SplitProps) {
  const dong = (value: number, sign = false) => `${formatNumber(value, 0, { sign })}\u00a0đ`;
  const rows = [
    ...investors.map((line) => ({ name: `Người góp ${formatNumber(line.sharePct, 2)}%`, capital: line.capital, profit: line.profitShare, payout: line.netPayout })),
    { name: 'Cộng lại', capital, profit: investor, payout: capital + investor },
  ];
  return (
    <Compact>
      <DataTable
        caption="Tiền của ba nhà đầu tư mẫu"
        captionHidden
        columns={[
          { key: 'name', label: 'Người góp' },
          { key: 'capital', label: 'Vốn góp', numeric: true, render: (row) => dong(row.capital) },
          { key: 'profit', label: 'Lời hoặc lỗ', numeric: true, render: (row) => <span className="font-semibold">{dong(row.profit, true)}</span> },
          { key: 'payout', label: 'Nhận về', numeric: true, render: (row) => dong(row.payout) },
        ]}
        rows={rows}
      />
    </Compact>
  );
}
