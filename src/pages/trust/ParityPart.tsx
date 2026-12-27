import type { Async } from '../../state/useSimulation';
import { formatNumber, Notice, Stat } from '../../ui';
import { RunError, StatRow } from '../shared';
import type { ParityResult } from './parity';
import { Part, Proof } from './Part';

export function ParityPart({ run }: { run: Async<ParityResult> }) {
  const { data } = run;
  const wait = run.error ? 'chưa so được' : 'đang so…';
  return (
    <Part
      id="ma-csharp"
      title="So với code C# của CrabShare"
      note="Cho cùng một ca quyết toán, code C# của CrabShare và công cụ này phải ra cùng số, tới từng đồng. Đáp án của code C# được lưu sẵn, máy bạn vừa tính lại và so từng ca."
    >
      <RunError run={run} />
      <div className="@container">
        <StatRow>
          <Stat
            label="Số ca đem so"
            value={data ? formatNumber(data.cases) : wait}
            note={data ? `${formatNumber(data.losses)} ca lỗ, trong đó ${formatNumber(data.capped)} ca lỗ quá vốn` : '\u00a0'}
          />
          <Stat label="Số ca lệch" value={data ? formatNumber(data.mismatches) : wait} note={data ? `Đã so ${formatNumber(data.numbers)} con số` : '\u00a0'} />
          <Stat
            label="Phiên bản code CrabShare"
            value={data ? data.commit : wait}
            note={data ? `Mã commit, đáp án tạo ngày ${new Date(data.generatedAt).toLocaleDateString('vi-VN')}` : '\u00a0'}
          />
        </StatRow>
      </div>
      {data && (
        <p className="mt-5 max-w-[88ch] text-pretty">
          Khi chạy hàng trăm nghìn lô, mô phỏng dùng một bản rút gọn của phép chia này. So bản rút gọn với bản vừa đối chiếu:{' '}
          <strong className={`font-semibold ${data.batchMismatches > 0 ? 'text-loss' : ''}`}>
            {formatNumber(data.batches)} lô ngẫu nhiên, {formatNumber(data.batchMismatches)} lô lệch
          </strong>
          .
        </p>
      )}
      {data && data.mismatches > 0 && (
        <div className="mt-5 max-w-[720px]">
          <Notice kind="error">
            Có {formatNumber(data.mismatches)} ca ra khác code C#, đầu tiên là ca số {data.firstMismatches.map((k) => formatNumber(k)).join(', ')}. Chưa nên tin phần
            chia tiền cho tới khi sửa xong.
          </Notice>
        </div>
      )}
      <Proof
        shows="Bước chia tiền có giống code CrabShare không: trừ phí nền tảng, phần của người nuôi, mức lỗ tối đa của nhà đầu tư, và phần của từng nhà đầu tư."
        not="Các bước trước đó có đúng không: dự toán vốn, tiền mua cua còn dư, chuyển tiền hai đợt, tính phí ra bao nhiêu đồng, mốc tỷ lệ sống và bán cua. Các bước này được kiểm bằng các ca tính tay trong bộ kiểm thử, không chạy lại ở đây."
      />
    </Part>
  );
}
