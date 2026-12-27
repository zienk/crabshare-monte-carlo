import type { ProductId } from '../../engine/types';
import type { Verdict } from '../../engine/viability';
import { formatMoney, formatPer100 } from '../../ui';
import { about, amountInWords, PRODUCT_NAME, VERDICT_NAME } from '../shared';
import { changeCount, changesOf, JUDGED, JUDGED_NAME, meanRange, type Conclusion, type Judged, type Rerun, type Variant } from './conclusion';
import { Compact, Fade, Part, Proof } from './Part';

const lower = (text: string) => (text === 'CrabShare' ? text : text.replace(/^./, (first) => first.toLocaleLowerCase('vi')));

export interface ConclusionData {
  /** The crab type of these runs, which can be the one before while the new ones work. */
  product: ProductId;
  base: Conclusion;
  runs: string;
  seed: number;
  reruns: Rerun[];
  /** The costs these runs leave out. */
  uncounted: string | null;
  /** Runs still to come: their rows keep their place. */
  waiting: Variant[];
}

export function ConclusionPart({ data, busy }: { data: ConclusionData | null; busy: boolean }) {
  return (
    <Part
      id="ket-luan"
      title="Kết luận có đổi không?"
      note="Chạy lại với các loạt lô ngẫu nhiên khác và với cách bốc số khác, rồi so kết luận về từng bên với lần chạy đang dùng. Mỗi loại cua có kết luận riêng, nên xem cả hai."
    >
      {data ? <Reruns {...data} busy={busy} /> : <div className="h-[640px] text-muted">Đang tính…</div>}
    </Part>
  );
}

function Reruns({ product, base, runs, seed, reruns, uncounted, waiting, busy }: ConclusionData & { busy: boolean }) {
  const changes = changesOf(base, reruns);
  const done = waiting.length === 0;
  const noCost = base.verdict.platform === 'missing';
  const shown = JUDGED.filter((who) => who !== 'platform' || !noCost);
  const range = (who: Judged) => {
    const [low, high] = meanRange(who, [base, ...reruns]).map(about);
    return low === high ? `${lower(JUDGED_NAME[who])} vẫn ${amountInWords(low)}` : `${lower(JUDGED_NAME[who])} từ ${amountInWords(low)} đến ${amountInWords(high)}`;
  };
  return (
    <Fade busy={busy}>
      <div aria-live="polite" className="min-h-[2lh] max-w-[88ch] text-pretty">
        {!done && (
          <p className="text-section">
            Đã chạy lại {reruns.length} trên {reruns.length + waiting.length} lần…
          </p>
        )}
        {done && (
          <>
            <p className="text-section font-semibold">
              {PRODUCT_NAME[product]}: {lower(changeCount(changes, reruns.length))}.
            </p>
            {changes.map(({ variant, who, from, to }) => (
              <p key={variant.key + who} className="mt-1 text-section">
                Khi {lower(variant.label)}, kết luận về {lower(JUDGED_NAME[who])} đổi từ “{VERDICT_NAME[from]}” sang “{VERDICT_NAME[to]}”.
              </p>
            ))}
            <p className="mt-1">Con số thì có xê dịch. Trung bình mỗi lô: {shown.map(range).join('; ')}.</p>
          </>
        )}
      </div>
      <Compact>
        <table className="table mt-5 table-fixed">
          <caption className="sr-only">Kết luận về từng bên ở mỗi lần chạy</caption>
          <colgroup>
            <col className="w-[28%] lg:w-[34%]" />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">Lần chạy</th>
              {shown.map((who) => (
                <th key={who} scope="col">
                  {JUDGED_NAME[who]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <RunName label="Đang dùng" term={`${runs} lô ${PRODUCT_NAME[product].toLocaleLowerCase('vi')}, seed ${seed}`} />
              {shown.map((who) => (
                <Cell key={who} who={who} at={base} />
              ))}
            </tr>
            {reruns.map((run) => (
              <tr key={run.variant.key}>
                <RunName label={run.variant.label} term={run.variant.term} />
                {shown.map((who) => (
                  <Cell key={who} who={who} at={run} before={base.verdict[who]} />
                ))}
              </tr>
            ))}
            {waiting.map((variant) => (
              <tr key={variant.key}>
                <RunName label={variant.label} term={variant.term} />
                {shown.map((who) => (
                  <td key={who} className="text-muted">
                    –<span className="block text-small max-lg:min-h-[2lh]">{'\u00a0'}</span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Compact>
      <p className="mt-3 max-w-[100ch] text-small text-pretty text-muted">
        “Ổn”: trung bình có lời và dưới 50 trên 100 lô lỗ. “Không ổn”: trung bình lỗ và từ 50 trên 100 lô trở lên bị lỗ. “Bấp bênh”: chỉ đạt một
        trong hai. “Chưa đủ rõ”: trung bình quá gần 0 so với sai số.
        {uncounted && ` ${uncounted} Vì vậy “Cả ba bên cộng lại” thực tế sẽ thấp hơn${noCost ? ', và chưa có kết luận riêng về CrabShare' : ''}.`}
      </p>
      <Proof
        shows={
          !done
            ? 'Đang chờ các lần chạy lại.'
            : changes.length === 0
              ? 'Kết luận không do may rủi của một lần chạy, và vẫn vậy với những cách bốc số đã thử ở trên.'
              : 'Kết luận ở chỗ đã đổi phụ thuộc vào may rủi hoặc cách bốc số. Không nên dựa vào kết luận đó khi chưa có số liệu thật.'
        }
        not={
          <>
            Giá, tỷ lệ sống hay chi phí nhập sai thì kết luận có đổi không. Phần đó nằm ở trang{' '}
            <a className="link" href="#/on-khong">
              Có ổn không
            </a>
            .
          </>
        }
      />
    </Fade>
  );
}

function RunName({ label, term }: { label: string; term: string }) {
  return (
    <th scope="row" className="min-w-0!">
      {label}
      <span className="block text-small font-normal text-muted">{term}</span>
    </th>
  );
}

function Cell({ who, at: { verdict, summary }, before }: { who: Judged; at: Conclusion; before?: Verdict }) {
  const { mean, loss } = summary[who];
  const changed = before !== undefined && before !== verdict[who];
  return (
    <td>
      <span className={`whitespace-nowrap ${changed ? 'font-semibold' : ''}`}>{VERDICT_NAME[verdict[who]]}</span>
      {changed && (
        <span className="font-semibold max-lg:block">
          <span className="max-lg:hidden">, </span>đang dùng là {VERDICT_NAME[before]}
        </span>
      )}
      <span className="block text-small text-muted">
        <span className="whitespace-nowrap max-lg:block">
          {formatMoney(about(mean), { sign: true })}
          <span className="max-lg:hidden">, </span>
        </span>
        <span className="whitespace-nowrap">{formatPer100(loss)} lô lỗ</span>
      </span>
    </td>
  );
}
