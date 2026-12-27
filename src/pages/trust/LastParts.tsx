import type { ReactNode } from 'react';
import type { LotResult } from '../../engine/analysis';
import { PARTIES } from '../../engine/simulate';
import { DataTable, formatMoney, formatNumber, Section } from '../../ui';
import { about, PARTY_NAME, PRODUCT_NAME } from '../shared';
import type { ProductId } from '../../engine/types';
import type { Extreme } from './extremes';
import { Compact, Fade, Part, Proof } from './Part';

const dong = (value: number) => `${formatNumber(value)}\u00a0đ`;

export function ExtremePart({ cases }: { cases: Extreme[] }) {
  return (
    <Part
      id="cuc-doan"
      title="Thử các ca cực đoan"
      note="Lấy lô thường gặp rồi đẩy một số tới mức tận cùng. Các ca này biết trước đáp án, nên sai là thấy ngay."
    >
      <Compact>
        <DataTable
          caption="Các ca cực đoan"
          captionHidden
          columns={[
            {
              key: 'name',
              label: 'Ca thử',
              render: ({ name, expected }) => (
                <>
                  {name}
                  <span className="block text-small font-normal text-muted max-sm:min-w-32">Phải ra: {expected}</span>
                </>
              ),
            },
            { key: 'ok', label: 'Kết quả', render: ({ ok }) => (ok ? 'Đúng' : <span className="font-semibold text-error">Sai</span>) },
            { key: 'revenue', label: 'Doanh thu', numeric: true, render: ({ outcome }) => dong(outcome.revenue) },
            { key: 'investor', label: 'Nhà đầu tư', numeric: true, render: ({ outcome }) => dong(outcome.investor) },
            { key: 'fee', label: 'Phí nền tảng', numeric: true, render: ({ outcome }) => dong(outcome.fee) },
          ]}
          rows={cases}
        />
      </Compact>
      <Proof
        shows={
          cases.every(({ ok }) => ok)
            ? 'Mô hình không gãy ở mức tận cùng. Ở cả bốn ca, tiền vào bằng tiền ra tới từng đồng, và nhà đầu tư không mất quá số vốn đã góp.'
            : 'Có ca ra sai, nên phép tính đang có lỗi. Chưa nên tin kết quả cho tới khi sửa xong.'
        }
        not="Các mức ở giữa có sát thực tế không."
      />
    </Part>
  );
}

/** What the model says real batches will do, written down before there is one. */
export function RealBatchPart({ product, crabs, lot, busy }: { product: ProductId; crabs: number; lot: LotResult; busy: boolean }) {
  const money = (value: number) => formatMoney(about(value), { sign: true });
  return (
    <Part
      id="lo-that"
      title="Khi có lô thật thì so thế nào?"
      note={`Nếu mô hình và giả định đúng, cứ 100 lô ${PRODUCT_NAME[product].toLocaleLowerCase('vi')} thật, mỗi lô ${formatNumber(crabs)} con, thì khoảng 90 lô có kết quả nằm giữa mức thấp và mức cao dưới đây.`}
    >
      <Fade busy={busy}>
        <div className="max-w-[640px]">
          <Compact>
            <DataTable
              caption="Khoảng kết quả mỗi lô để đối chiếu với lô thật"
              captionHidden
              columns={[
                { key: 'name', label: 'Bên' },
                { key: 'p5', label: <Term name="Mức thấp" term="P5" />, numeric: true },
                { key: 'p50', label: <Term name="Mức giữa" term="P50" />, numeric: true },
                { key: 'p95', label: <Term name="Mức cao" term="P95" />, numeric: true },
              ]}
              rows={PARTIES.map((party) => {
                const { p5, p50, p95 } = lot.parties[party];
                return { name: PARTY_NAME[party], p5: money(p5), p50: money(p50), p95: money(p95) };
              })}
            />
          </Compact>
        </div>
      </Fade>
      <ul className="mt-4 max-w-[88ch] list-disc space-y-1 pl-5 text-pretty">
        <li>Một lô nằm trong hay nằm ngoài khoảng đều chưa nói lên điều gì.</li>
        <li>
          Với 20 lô, khoảng 2 lô nằm ngoài là bình thường. Từ 6 lô trở lên thì phải xem lại giả định và mô hình: nếu mọi thứ đúng và các lô không ảnh
          hưởng nhau, chuyện đó chỉ xảy ra khoảng 1 trên 100 lần. Ít hơn 6 lô thì mới là chưa thấy sai, chưa phải là đã đúng.
        </li>
        <li>
          Khoảng này chỉ đúng với số con và các con số đang nhập. Lô thật có số con, giá mua hay giá chào khác thì nhập đúng số của lô đó rồi ghi lại khoảng
          mới, trước khi mở lô. Biết kết quả rồi thì không đổi nữa.
        </li>
        <li>Trong lúc chờ, nên nhờ 2–3 chủ trại xem kết quả có hợp lý không. Việc này máy không làm thay được.</li>
      </ul>
    </Part>
  );
}

const Term = ({ name, term }: { name: string; term: string }) => (
  <>
    {name}
    <span className="block font-normal">{term}</span>
  </>
);

/** Spec 3.8, and the tax, which CrabShare lets the farmer enter at settlement. */
export function Simplifications() {
  const items: [string, ReactNode][] = [
    ['Cua chết', 'Chết nhiều ở đầu vụ rồi ít dần, trừ khi có chết hàng loạt. Không tính cua chết trong 14 ngày bán, nên doanh thu thật có thể thấp hơn.'],
    ['Giá và khối lượng', 'Cả lô dùng một giá và một khối lượng trung bình, không tính từng con to nhỏ khác nhau.'],
    ['Giá chào', 'Khóa từ lúc duyệt lô, đúng như hợp đồng. Thị trường lên xuống thì thể hiện ở phần không bán hết và mức giảm khi bán xả.'],
    ['Dừng nuôi sớm', 'Mô phỏng quyết định chung của nhà đầu tư, không mô phỏng từng phiếu bầu. Quy tắc đang dùng là không dừng sớm.'],
    ['Quyết toán', 'Xong ngay sau ngày bán cuối. Ngoài đời còn phải chờ 7 đến 14 ngày cho người mua phản hồi, nên vốn nằm lại lâu hơn.'],
    ['Phí nền tảng', 'Phí của lô mở tháng này về CrabShare vào tháng sau, vì nuôi, bán và quyết toán mất hơn một tháng.'],
    ['Thuế', 'Chưa trừ thuế của nhà đầu tư. Trong CrabShare, người nuôi nhập mức thuế lúc quyết toán.'],
  ];
  return (
    <Section title="Mô hình đã đơn giản hóa những gì?" note="Ngoài đời phức tạp hơn ở các điểm sau.">
      <dl className="divide-y divide-hairline border-t border-hairline">
        {items.map(([name, text]) => (
          <div key={name} className="gap-x-8 py-3 lg:grid lg:grid-cols-[200px_1fr]">
            <dt className="font-medium">{name}</dt>
            <dd className="max-w-[76ch] text-pretty">{text}</dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}
