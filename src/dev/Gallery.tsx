import { ArrowCounterClockwise, FileCsv } from '@phosphor-icons/react';
import { useState } from 'react';
import { ChartFrame, DriverChart, FanChart, HeatGrid, LineChart, RackPlot, type HeatKey } from '../charts';
import {
  Badge,
  Button,
  DataTable,
  Disclaimer,
  Disclosure,
  FieldRevision,
  formatMoney,
  formatNumber,
  formatPer100,
  NumberField,
  Notice,
  PageHeader,
  Range3Field,
  Section,
  Segmented,
  Stat,
  Tooltip,
  type BadgeKind,
  type Issue,
  type Range3,
} from '../ui';
import { CONVERGENCE, DRIVER_LABELS, DRIVERS, FAN, FARMER, FIELDS, INVESTOR, ODD_RACKS, PAY, PLATFORM, PORTFOLIO, RULE_GRID, RULE_SETS, SHARE, SWEEP } from './sampleData';

type Party = 'investor' | 'farmer' | 'platform';
const PARTIES: Record<Party, { name: string; values: number[] }> = {
  investor: { name: 'Nhà đầu tư', values: INVESTOR },
  farmer: { name: 'Người nuôi', values: FARMER },
  platform: { name: 'CrabShare', values: PLATFORM },
};

const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;
/** Of 100 sorted values, with a straight line between neighbours. */
function level(values: number[], percent: number): number {
  const at = (percent / 100) * (values.length - 1);
  const [from, to] = [values[Math.floor(at)], values[Math.ceil(at)]];
  return from + (to - from) * (at % 1);
}
const losses = (values: number[]) => values.filter((v) => v < 0).length;

const DEFAULTS = {
  survivalPct: { low: 55, mode: 85, high: 96 },
  sellPrice: { low: 350_000, mode: 600_000, high: 850_000 },
  gainPerDayG: { low: 0.5, mode: 0.55, high: 0.6 },
  feedActual: { low: 350, mode: 700, high: 1_000 },
};

function orderIssues(path: string, { low, mode, high }: Range3): Issue[] {
  return low <= mode && mode <= high ? [] : [{ path: `${path}.mode`, message: 'Mức thường gặp phải nằm giữa mức thấp và mức cao.' }];
}

/** Development page at #/mau: every control and chart with fixed numbers. Not part of the built app. */
export function Gallery() {
  const [product, setProduct] = useState<'meat' | 'roe'>('roe');
  const [party, setParty] = useState<Party>('investor');
  const [marker, setMarker] = useState(-2_000_000);
  const [busy, setBusy] = useState(false);
  const [rule, setRule] = useState<HeatKey | null>({ row: '25', column: '1100' });
  const [revision, setRevision] = useState(0);
  const [inputs, setInputs] = useState<Record<keyof typeof DEFAULTS, Range3>>(DEFAULTS);
  const [preorder, setPreorder] = useState(30);
  const [labour, setLabour] = useState<number | null>(null);
  const [fee, setFee] = useState(2);
  const values = PARTIES[party].values;
  const below = values.filter((v) => v < marker).length;
  const worst = mean(values.slice(0, 5));

  const issues = (Object.keys(inputs) as (keyof typeof DEFAULTS)[]).flatMap((key) => orderIssues(`inputs.${key}`, inputs[key]));
  const range = (key: keyof typeof DEFAULTS) => (
    <Range3Field
      meta={FIELDS[key]}
      path={`inputs.${key}`}
      value={inputs[key]}
      onChange={(value) => setInputs({ ...inputs, [key]: value })}
      issues={issues}
      edited={JSON.stringify(inputs[key]) !== JSON.stringify(DEFAULTS[key])}
    />
  );
  const reset = () => {
    setInputs(DEFAULTS);
    setPreorder(30);
    setLabour(null);
    setFee(2);
    setRevision(revision + 1);
  };

  return (
    <FieldRevision value={revision}>
      <div className="flex h-14 items-center bg-forest px-6 text-forest-ink">
        <span className="font-semibold">Mẫu giao diện</span>
      </div>
      <div className="lg:grid lg:grid-cols-[344px_minmax(0,1fr)]">
        <aside className="bg-paper p-4" aria-label="Giả định">
          <Segmented label="Loại cua" fill value={product} onChange={setProduct} options={[{ value: 'meat', label: 'Cua thịt' }, { value: 'roe', label: 'Cua gạch' }]} />
          <div className="mt-3 divide-y divide-hairline">
            <Disclosure title="Nuôi" defaultOpen>
              <div className="space-y-5">
                {range('survivalPct')}
                {range('gainPerDayG')}
              </div>
            </Disclosure>
            <Disclosure title="Giá và chi phí" defaultOpen>
              <div className="space-y-5">
                {range('sellPrice')}
                {range('feedActual')}
              </div>
            </Disclosure>
            <Disclosure title="Bán hàng và quy tắc" defaultOpen>
              <div className="space-y-5">
                <NumberField meta={FIELDS.preorderPct} value={preorder} onChange={setPreorder} edited={preorder !== 30} />
                <NumberField meta={FIELDS.labour} optional value={labour} onChange={setLabour} emptyText="chưa tính" />
                <NumberField meta={FIELDS.fee} value={fee} onChange={setFee} hint={fee === 2 ? 'Đang dùng' : 'Đang dùng: 2%'} edited={fee !== 2} />
              </div>
            </Disclosure>
            <Disclosure title="Nâng cao" note="4 số">
              <p>Nhóm ít dùng nằm ở đây.</p>
            </Disclosure>
            <Disclosure title="Khi nhập sai" defaultOpen>
              <Range3Field
                meta={FIELDS.sellPrice}
                path="wrong"
                value={{ low: 700_000, mode: 600_000, high: 850_000 }}
                onChange={() => {}}
                issues={orderIssues('wrong', { low: 700_000, mode: 600_000, high: 850_000 })}
              />
            </Disclosure>
          </div>
          <div className="mt-4">
            <Button icon={ArrowCounterClockwise} onClick={reset}>
              Đặt lại mặc định
            </Button>
          </div>
        </aside>

        <main className="max-w-[1104px] min-w-0 px-4 pt-6 pb-20 sm:px-8">
          <Segmented
            label="Kết quả của"
            value={party}
            onChange={setParty}
            options={(Object.keys(PARTIES) as Party[]).map((key) => ({
              value: key,
              label: PARTIES[key].name,
              figure: formatMoney(level(PARTIES[key].values, 50), { sign: true }),
              note: 'mức giữa',
            }))}
          />
          <div className="mt-8">
            <PageHeader
              title={`${losses(values)} trên 100 lô bị lỗ`}
              lead={`${PARTIES[party].name}, tính trên 100.000 lô ngẫu nhiên.`}
              actions={<Button kind="primary" icon={FileCsv}>Tải số liệu</Button>}
            />
          </div>
          <div className="mt-6">
            <ChartFrame
              title={`${losses(values)} trên 100 lô bị lỗ (${PARTIES[party].name.toLocaleLowerCase('vi')})`}
              titleHidden
              fileName="loi-lo-mot-lo"
              busy={busy}
              table={
                <DataTable
                  caption="Các mức của 100 lô, từ thấp nhất tới cao nhất"
                  columns={[
                    { key: 'level', label: 'Mức' },
                    { key: 'below', label: 'Số lô thấp hơn', numeric: true },
                    { key: 'value', label: 'Lời lỗ', numeric: true, render: (row) => formatMoney(row.value, { sign: true }) },
                  ]}
                  rows={[
                    { level: 'Thấp nhất', below: 0, value: values[0] },
                    ...[5, 25, 50, 75, 95].map((p) => ({ level: `P${p}`, below: p, value: level(values, p) })),
                    { level: 'Cao nhất', below: 99, value: values[99] },
                  ]}
                />
              }
            >
              <RackPlot values={values} marker={marker} onMarker={setMarker} />
            </ChartFrame>
          </div>
          <p className="mt-4 text-section">
            Khả năng {marker < 0 ? 'mất hơn' : 'nhận dưới'} {formatMoney(Math.abs(marker))}: <span className="font-semibold">{below} trên 100 lô</span>
          </p>
          <div className="mt-6 grid grid-cols-2 gap-x-6 gap-y-5 lg:grid-cols-[1fr_1fr_auto_1fr]">
            <Stat label="Mức giữa" value={formatMoney(level(values, 50), { sign: true })} tone={level(values, 50) < 0 ? 'loss' : 'gain'} note="P50" />
            <Stat label="Trung bình" value={formatMoney(mean(values), { sign: true })} tone={mean(values) < 0 ? 'loss' : 'gain'} />
            <Stat
              label="5 lô xấu nhất trong 100"
              value={`trung bình ${worst < 0 ? 'lỗ' : 'lời'} ${formatMoney(Math.abs(worst))}`}
              tone={worst < 0 ? 'loss' : 'gain'}
              note="CVaR 5%"
            />
            <Stat label="Số lô lỗ" value={`${formatPer100(losses(values) / 100)} trên 100`} note="sai số ±0,2" />
          </div>
          <div className="mt-4 flex gap-2">
            <Button kind="quiet" onClick={() => setBusy(!busy)}>
              {busy ? 'Chạy xong' : 'Giả làm đang chạy'}
            </Button>
          </div>

          <Section title="Yếu tố nào quyết định lời lỗ?" note="Xét từng yếu tố riêng, các số khác thay đổi độc lập.">
            <ChartFrame title="Yếu tố nào quyết định lời lỗ?" titleHidden fileName="yeu-to">
              <DriverChart drivers={DRIVERS} labels={DRIVER_LABELS} overall={0.16} />
            </ChartFrame>
          </Section>

          <Section title="Thử từng mức" note="Mỗi mức chạy 20.000 lô, dùng cùng những lô ngẫu nhiên.">
            <div className="space-y-10">
              <ChartFrame
                title="Lời lỗ mỗi lô khi đổi phí nền tảng"
                fileName="phi-nen-tang"
                table={
                  <DataTable
                    caption="Mức giữa mỗi lô theo phí nền tảng"
                    columns={[
                      { key: 'x', label: 'Phí', render: (row) => `${formatNumber(Number(row.x), 1)}%` },
                      { key: 'investor', label: 'Nhà đầu tư', numeric: true, render: (row) => formatMoney(row.investor, { sign: true }) },
                      { key: 'farmer', label: 'Người nuôi', numeric: true, render: (row) => formatMoney(row.farmer, { sign: true }) },
                    ]}
                    rows={SWEEP[0].points.map((point, i) => ({ x: point.x, investor: point.y, farmer: SWEEP[1].points[i].y }))}
                  />
                }
              >
                <LineChart
                  series={SWEEP}
                  xLabel="Phí nền tảng, %"
                  yLabel="Mức giữa mỗi lô, triệu đồng"
                  formatY={(y) => formatNumber(y / 1_000_000, 2)}
                  formatValue={(y) => formatMoney(y, { sign: true })}
                  reference={{ axis: 'x', value: 2, label: 'Đang dùng', valueText: '2%' }}
                />
              </ChartFrame>
              <ChartFrame title="Số lô lỗ của nhà đầu tư theo giá bán" note="Bộ A là quy tắc đang dùng, bộ B là bộ đang sửa." fileName="gia-ban">
                <LineChart series={RULE_SETS} xLabel="Giá bán, nghìn đồng/kg" yLabel="Số lô lỗ trên 100 lô" yDomain={[0, 100]} />
              </ChartFrame>
            </div>
          </Section>

          <Section title="Cả nền tảng">
            <div className="space-y-10">
              <ChartFrame title="Số dư của CrabShare qua 12 tháng" fileName="so-du">
                <FanChart points={FAN} />
              </ChartFrame>
              <div className="grid gap-10 lg:grid-cols-2">
                <ChartFrame title="Chia vốn ra nhiều lô" fileName="chia-von">
                  <LineChart series={PORTFOLIO} xLabel="Số lô góp vốn" yLabel="Khả năng lỗ trên 100" yDomain={[0, 20]} />
                </ChartFrame>
                <ChartFrame title="Kết quả ổn định dần khi chạy nhiều lô" fileName="hoi-tu">
                  <LineChart
                    series={CONVERGENCE}
                    xLabel="Số lô đã chạy"
                    yLabel="Số lô lỗ trên 100 lô"
                    reference={{ axis: 'y', value: 15.6, label: 'Kết quả cuối' }}
                  />
                </ChartFrame>
              </div>
            </div>
          </Section>

          <Section title="Lưới quy tắc">
            <ChartFrame
              title="Số lô lỗ khi đổi mức trả và phần người nuôi"
              fileName="luoi-quy-tac"
              table={
                <DataTable
                  caption="Số lô lỗ trên 100 lô của từng bộ quy tắc"
                  maxHeight={320}
                  columns={[
                    { key: 'row', label: 'Phần người nuôi', render: (cell) => `${cell.row}%` },
                    { key: 'column', label: 'Trả mỗi con mỗi ngày', numeric: true, render: (cell) => `${formatNumber(Number(cell.column))} đ` },
                    { key: 'investor', label: 'Nhà đầu tư', numeric: true, render: (cell) => cell.numbers[0] },
                    { key: 'farmer', label: 'Người nuôi', numeric: true, render: (cell) => cell.numbers[1] },
                  ]}
                  rows={RULE_GRID}
                />
              }
            >
              <HeatGrid
                rows={SHARE}
                columns={PAY}
                cells={RULE_GRID}
                numberNames={['nhà đầu tư', 'người nuôi']}
                valueName="Số lô lỗ trên 100 lô của bên thiệt hơn"
                domain={[0, 1]}
                current={{ row: '20', column: '700' }}
                selected={rule}
                onSelect={setRule}
              />
            </ChartFrame>
          </Section>

          <Section title="Cỡ trình chiếu" note="Chữ 24 px với scale 1,85. Chỉ hiện trên màn hình rộng.">
            <div className="hidden space-y-10 lg:block">
              <RackPlot scale={1.85} values={INVESTOR} marker={marker} onMarker={setMarker} />
              <DriverChart scale={1.85} drivers={DRIVERS.slice(0, 5)} labels={DRIVER_LABELS} overall={0.16} />
              <LineChart
                scale={1.85}
                series={SWEEP}
                xLabel="Phí nền tảng, %"
                yLabel="Mức giữa mỗi lô, triệu đồng"
                formatY={(y) => formatNumber(y / 1_000_000, 2)}
                reference={{ axis: 'x', value: 2, label: 'Đang dùng', valueText: '2%' }}
              />
              <FanChart scale={1.85} points={FAN} />
              <HeatGrid
                scale={1.85}
                rows={SHARE}
                columns={{ ...PAY, items: PAY.items.filter((_, i) => i % 3 === 2) }}
                cells={RULE_GRID}
                numberNames={['nhà đầu tư', 'người nuôi']}
                valueName="Số lô lỗ trên 100 lô của bên thiệt hơn"
                domain={[0, 1]}
                current={{ row: '20', column: '700' }}
              />
            </div>
          </Section>

          <Section title="Trường hợp lạ của biểu đồ kệ">
            <div className="grid gap-10 lg:grid-cols-2">
              {ODD_RACKS.map(({ name, values: odd }) => (
                <ChartFrame key={name} title={name} fileName="le">
                  <RackPlot values={odd} />
                </ChartFrame>
              ))}
            </div>
            <div className="mt-10 w-80 max-w-full">
              <ChartFrame title="Rộng 320 px" fileName="hep">
                <RackPlot values={INVESTOR} marker={marker} onMarker={setMarker} />
              </ChartFrame>
            </div>
          </Section>

          <Section title="Nút, nhãn và thông báo" action={<Button icon={FileCsv}>Tải bảng</Button>}>
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-2">
                <Button kind="primary">Tải số liệu</Button>
                <Button>Mở kịch bản</Button>
                <Button kind="quiet">Xem bảng số</Button>
                <Button disabled>Chưa dùng được</Button>
                <Tooltip text="Dãy số khởi đầu. Cùng dãy thì ra cùng kết quả.">
                  <Button>Hạt giống 1</Button>
                </Tooltip>
              </div>
              <div className="flex flex-wrap gap-2">
                {(['source', 'partial', 'assumption', 'system', 'edited'] as BadgeKind[]).map((kind) => (
                  <Badge key={kind} kind={kind} />
                ))}
              </div>
              <Segmented label="Số lô chạy" value={100_000} onChange={() => {}} options={[10_000, 100_000, 1_000_000].map((value) => ({ value, label: formatNumber(value) }))} />
              <Notice kind="info">Có ô nhập sai, nên kết quả vẫn theo bộ số hợp lệ gần nhất.</Notice>
              <Notice kind="error" action={<Button>Thử lại</Button>}>
                Máy tính dừng giữa chừng. Kết quả đang hiện là của lần chạy trước.
              </Notice>
            </div>
          </Section>

          <Section title="Bảng">
            <DataTable
              caption="So sánh hai bộ quy tắc trên cùng 100.000 lô"
              columns={[
                { key: 'name', label: 'Bên' },
                { key: 'a', label: 'Lô lỗ, bộ A', numeric: true },
                { key: 'b', label: 'Lô lỗ, bộ B', numeric: true },
                { key: 'medianA', label: 'Mức giữa, bộ A', numeric: true },
                { key: 'medianB', label: 'Mức giữa, bộ B', numeric: true },
                { key: 'diff', label: 'Chênh lệch trung bình', numeric: true },
              ]}
              rows={[
                { name: 'Nhà đầu tư', a: '16', b: '20', medianA: '+1,78 triệu', medianB: '+1,31 triệu', diff: '−470.000 đ' },
                { name: 'Người nuôi', a: '96', b: '88', medianA: '−1,05 triệu', medianB: '−580.000 đ', diff: '+470.000 đ' },
                { name: 'CrabShare', a: '0', b: '0', medianA: '+285.000 đ', medianB: '+285.000 đ', diff: '0 đ' },
              ]}
            />
            <div className="mt-6">
              <Disclaimer />
            </div>
          </Section>
        </main>
      </div>
    </FieldRevision>
  );
}
