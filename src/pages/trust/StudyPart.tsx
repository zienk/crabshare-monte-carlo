import { studyCheck } from '../../engine/checks';
import { INPUT_META } from '../../engine/defaults';
import { DataTable, formatNumber } from '../../ui';
import { Compact, Part, Proof } from './Part';

const rows = studyCheck().map((row) => ({ ...row, difference: row.predicted - row.reported }));
export const studyGap = Math.max(...rows.map(({ difference }) => Math.abs(difference)));

const perKg = (value: number, sign = true) => `${formatNumber(value, 0, { sign })}\u00a0đ`;
const [study] = INPUT_META.roe.survivalPct.sources;

export function StudyPart() {
  return (
    <Part
      id="nghien-cuu"
      title="Đối chiếu một nghiên cứu ở Cà Mau"
      note="Nghiên cứu nuôi cua gạch ở bốn độ mặn và ghi lời lỗ của từng nhóm. Lấy tỷ lệ sống, khối lượng và chi phí của họ, tính lại lời lỗ rồi so."
    >
      <Compact>
        <DataTable
          caption="Lời lỗ trên mỗi kg cua thả"
          columns={[
            { key: 'salinity', label: 'Độ mặn' },
            { key: 'reported', label: 'Bài báo ghi', numeric: true, render: (row) => perKg(row.reported) },
            { key: 'predicted', label: 'Tính lại', numeric: true, render: (row) => perKg(row.predicted) },
            { key: 'difference', label: 'Lệch', numeric: true, render: (row) => perKg(row.difference) },
            { key: 'survivalPct', label: 'Tỷ lệ sống', numeric: true, render: (row) => `${formatNumber(row.survivalPct, 1)}%` },
            { key: 'costPerKg', label: 'Chi phí', numeric: true, render: (row) => perKg(row.costPerKg, false) },
          ]}
          rows={rows}
        />
      </Compact>
      <p className="mt-4 max-w-[88ch] text-pretty">
        <strong className="font-semibold">Giá 340.000 đ/kg do nhóm suy ra từ bảng, bài không nêu.</strong> Cách tính lại: tỷ lệ sống × khối lượng thu / khối
        lượng thả × giá bán − chi phí.
      </p>
      <p className="mt-1 max-w-[88ch] text-small text-pretty text-muted">
        Nguồn:{' '}
        <a className="link" href={study.url} target="_blank" rel="noreferrer">
          {study.title}
        </a>
        . Ở độ mặn 15‰, phần tóm tắt của bài ghi sống 64,8%, còn bảng ghi 66,8%. Ở đây lấy theo bảng.
      </p>
      <Proof
        shows="Với chung một giá bán, công thức tiền bán ra gần đúng lời lỗ bài báo ghi ở cả bốn nhóm, cả nhóm lỗ lẫn nhóm lời."
        not="Mô phỏng có sát thực tế không. Giá bán được suy ra từ chính bảng này, nên khớp một phần là nhờ chọn giá. Phép so chỉ dùng một công thức, không chạy phần đặt trước, bán xả và chia tiền của mô phỏng."
      />
    </Part>
  );
}
