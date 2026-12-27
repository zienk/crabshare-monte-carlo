import type { ReactNode } from 'react';
import { defaultScenario, LATEST_ROE_PRICE } from '../../engine/defaults';
import type { ProductId } from '../../engine/types';
import { formatNumber, Section } from '../../ui';

// From sections 2, 3 and 5 of docs/so-lieu-tham-khao.md; the link is its source 18.
const REVIEW = 'https://tepbac.com/tin-tuc/full/nuoi-cua-trong-hop-nhua-loi-hua-bac-ty-va-cai-bay-hoan-von-39177.html';

// Mean loss of the farmer before and after commit f3604e7, from the two versions of fixtures/python-check.json.
export const FARMER_LOSS: Record<ProductId, [string, string]> = { meat: ['1,45', '2,09'], roe: ['1,06', '1,60'] };

/** What is wrong with the default numbers, as far as the team knows. */
export function WeakPoints({ product, id }: { product: ProductId; id: string }) {
  const { survivalPct, sellPrice } = defaultScenario(product).inputs;
  const usual = survivalPct.mode;
  const [before, after] = FARMER_LOSS[product];
  return (
    <div id={id} tabIndex={-1} className="mt-10 scroll-mt-(--bar) border-t border-hairline outline-none">
      <Section title="Những chỗ còn yếu" note="Nói về bộ số mặc định. Các chỗ này cần hỏi hoặc đo thêm trước khi tin vào kết quả.">
        <dl className="divide-y divide-hairline border-t border-hairline">
          <Point name="Tiền điện nước">
            Đây là số yếu nhất. Chưa tìm được trại nuôi hộp nào nêu con số này. Gắn công tơ đo một tuần là biết.
          </Point>
          <Point name="Tỷ lệ sống">
            Lấy từ một nghiên cứu nuôi cua gạch trong bể, không phải nuôi trong hộp
            {product === 'meat' && ', và cũng không phải cua thịt'}. Một{' '}
            <a className="link" href={REVIEW} target="_blank" rel="noreferrer">
              bài phân tích trên Tép Bạc
            </a>{' '}
            nêu 50–73% trong thực nghiệm có kiểm soát, thấp hơn mức thường gặp {usual}% mà nhóm chọn.
          </Point>
          {product === 'roe' && (
            <Point name="Giá bán">
              Báo mới nhất, ngày {LATEST_ROE_PRICE.day}, chỉ ghi {formatNumber(LATEST_ROE_PRICE.range.low)}–
              {formatNumber(LATEST_ROE_PRICE.range.high)} đ/kg, thấp hơn nhiều mức thường gặp {formatNumber(sellPrice.mode)} mà nhóm chọn từ giá trong
              một năm. Bán với giá đó thì gần như lô nào nhà đầu tư cũng lỗ. Cần chốt giá với người mua trước khi mở lô.
            </Point>
          )}
          <Point name="Giá mua cua">
            {product === 'meat'
              ? 'Không nguồn nào ghi thẳng giá cua ốp. Mức thấp là giá năm 2022, mức cao lấy tạm giá cua y. Nên hỏi thương lái.'
              : 'Chỉ mức thường gặp có nguồn, từ một bài báo. Hai đầu do nhóm đặt. Nên hỏi thương lái.'}
          </Point>
          <Point name="Số lấy từ báo">
            Là lời chủ trại kể, chưa ai kiểm lại. Phần lớn trại nuôi hộp trên báo bán cua lột, cua cốm, không bán cua thịt hay cua gạch.
          </Point>
          <Point name="Ba số sửa sau khi đã thấy kết quả">
            Tiền thức ăn, tiền công và hao mòn máy móc của người nuôi được sửa sau lần chạy đầu tiên, vì lúc đó mới tìm được nguồn. Có hai
            chiều: thức ăn thường gặp giảm từ 700 xuống 350 đ làm người nuôi đỡ lỗ, còn thêm tiền công và hao mòn thì lỗ nặng hơn. Gộp lại, mức lỗ
            trung bình từ {before} lên {after} triệu mỗi lô. Mức 350 đ lấy theo định mức của CrabShare, không phải số đo ở trại. Các số khác không đổi
            từ bản đầu tiên.
          </Point>
          <Point name="Tiền công">
            Mức mặc định chỉ đúng khi trại nuôi khoảng 1.000 hộp cùng lúc. Một lô 100 con không nuôi nổi một người làm cả ngày.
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
