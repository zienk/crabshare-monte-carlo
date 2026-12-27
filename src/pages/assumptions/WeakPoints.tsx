import type { ReactNode } from 'react';
import { cheapestQuarter } from '../../data/prices';
import { defaultScenario } from '../../engine/defaults';
import type { ProductId } from '../../engine/types';
import { formatNumber, Section } from '../../ui';

const REVIEW = 'https://tepbac.com/tin-tuc/full/nuoi-cua-trong-hop-nhua-loi-hua-bac-ty-va-cai-bay-hoan-von-39177.html';

/** Mean result of a batch in millions, before and after all numbers were chosen again on 28/12/2026. A test holds the second to the fixture. */
export const CHANGE: Record<ProductId, Record<'investor' | 'farmer', [number, number]>> = {
  meat: { investor: [-0.29, -0.76], farmer: [-2.09, -2.66] },
  roe: { investor: [1.53, 2.27], farmer: [-1.6, -1.39] },
};

const result = (millions: number) => `${millions < 0 ? 'lỗ' : 'lời'} ${formatNumber(Math.abs(millions))}`;
const changed = ([before, after]: [number, number]) => `từ ${result(before)} thành ${result(after)} triệu`;

/** The average price, đ/kg, at which buying roe crabs eats up all that a batch earns. A test holds it to the engine. */
export const ROE_BUY_LIMIT = 265_000;

/** What is wrong with the default numbers, as far as the team knows. */
export function WeakPoints({ product, id }: { product: ProductId; id: string }) {
  const { survivalPct, sellPrice } = defaultScenario(product).inputs;
  const { quarter, range } = cheapestQuarter(product);
  const { investor, farmer } = CHANGE[product];
  return (
    <div id={id} tabIndex={-1} className="mt-10 scroll-mt-(--bar) border-t border-hairline outline-none">
      <Section title="Những chỗ còn yếu" note="Nói về bộ số mặc định. Các chỗ này cần hỏi hoặc đo thêm trước khi tin vào kết quả.">
        <dl className="divide-y divide-hairline border-t border-hairline">
          <Point name="Tiền điện nước">
            Đây là số yếu nhất. Chưa tìm được trại nuôi hộp nào công bố hóa đơn. Gắn công tơ đo một tuần là biết.
          </Point>
          <Point name="Tổng chi phí nuôi">
            Có thể còn thấp hơn thực tế. Cộng các khoản đang dùng thì mỗi con tốn khoảng 1.600 đ một ngày. Hai nguồn nêu chi phí trọn gói thì suy ra
            khoảng 1.700–3.400 đ. Nếu đúng vậy, người nuôi còn lỗ nặng hơn kết quả ở đây.
          </Point>
          <Point name="Tỷ lệ sống">
            Sáu nghiên cứu, dự án ở Việt Nam cho mức thường gặp {survivalPct.mode}%, nhưng cua ở đó được theo dõi kỹ hơn trại thường
            {product === 'meat' && ', và phần lớn không phải cua thịt'}. Năm trại kể trên báo từng mất từ nửa đến cả một đợt. Một{' '}
            <a className="link" href={REVIEW} target="_blank" rel="noreferrer">
              bài phân tích trên Tép Bạc
            </a>{' '}
            chỉ nêu 50–73%.
          </Point>
          <Point name="Cua chết vào lúc nào">
            Chưa có số liệu theo ngày ở Việt Nam. Mô phỏng cho cua chết nhiều ở đầu vụ, theo bốn nghiên cứu ở Trung Quốc, Indonesia và Campuchia.
          </Point>
          <Point name="Giá bán">
            Lên xuống mạnh theo mùa. Quý rẻ nhất trong hai năm, quý {quarter}, thường chỉ khoảng {formatNumber(range.mode)} đ/kg, thấp hơn mức
            thường gặp {formatNumber(sellPrice.mode)}. Giá lấy từ báo, mỗi báo gọi tên loại cua một kiểu. Cần chốt giá với người mua trước khi mở lô.
          </Point>
          <Point name="Giá mua cua">
            {product === 'meat'
              ? 'Chỉ có ba lần ghi nhận, không lần nào vào dịp Tết. Mức cao vì vậy bằng luôn mức thường gặp và có thể còn thấp. Nên hỏi thương lái.'
              : `Chỉ có hai lần ghi nhận, đều ở Cà Mau, mà kết quả cua gạch dựa nhiều vào số này. Mua trung bình từ khoảng ${formatNumber(ROE_BUY_LIMIT)} đ/kg thì cả lô hết lời, trong khi một bài đầu năm 2025 ghi 300.000. Nên hỏi thương lái trước khi mở lô.`}
          </Point>
          <Point name="Tăng trọng">
            Chỉ có hai nghiên cứu ở Việt Nam. Trong nghiên cứu ở Cà Mau có nhóm cua gần như không nặng thêm sau cả vụ.
          </Point>
          <Point name="Số lấy từ báo">
            Là lời chủ trại kể, chưa ai kiểm lại. Phần lớn trại nuôi hộp trên báo bán cua lột, cua cốm, không bán cua thịt hay cua gạch.
          </Point>
          <Point name="Tiền công">
            Mức mặc định chỉ đúng khi trại nuôi khoảng 1.000 hộp cùng lúc. Một lô 100 con không nuôi nổi một người làm cả ngày.
          </Point>
          <Point name="Đổi số ngày 28/12/2026">
            Nhóm viết quy tắc chọn số trước, sau đó mới tìm nguồn, nhập một lần rồi chạy lại. Với {product === 'meat' ? 'cua thịt' : 'cua gạch'},
            trung bình mỗi lô nhà đầu tư {changed(investor)}, người nuôi {changed(farmer)}.
          </Point>
        </dl>
      </Section>
    </div>
  );
}

function Point({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="gap-x-8 py-3 lg:grid lg:grid-cols-[200px_1fr]">
      <dt className="font-medium">{name}</dt>
      <dd className="max-w-[76ch] text-pretty">{children}</dd>
    </div>
  );
}
