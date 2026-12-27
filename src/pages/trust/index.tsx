import { useMemo, useState } from 'react';
import { useApp } from '../../state/store';
import { useSimulation } from '../../state/useSimulation';
import { Disclaimer, formatNumber, PageHeader } from '../../ui';
import { PRODUCT_NAME, ProductSwitch, RunError, TwoZone, uncountedNote } from '../shared';
import { changeCount, changeDetail, changesOf, conclude, variantsOf, type Rerun } from './conclusion';
import { ConclusionPart, type ConclusionData } from './ConclusionPart';
import { Convergence, marginOf } from './Convergence';
import { extremes } from './extremes';
import { ExtremePart, RealBatchPart, Simplifications } from './LastParts';
import { headline, Overview, type CheckLine } from './Overview';
import { runParity } from './parity';
import { ParityPart } from './ParityPart';
import { Part, Proof } from './Part';
import { checkRows, PYTHON_CASES, PYTHON_RUNS, PYTHON_SEED } from './python';
import { pythonCount, PythonPart, type PythonResult } from './PythonPart';
import { studyGap, StudyPart } from './StudyPart';
import { WorkedPart } from './WorkedPart';

export default function TrustPage() {
  const { validScenario, valid } = useApp();
  const { seed, runs } = valid;

  // The same run as on the page of one batch. It keeps its question, so what is shown together belongs together.
  const base = useSimulation(
    async (client, signal) => ({ scenario: validScenario, seed, lot: await client.lot(validScenario, seed, runs, signal) }),
    [validScenario, seed, runs],
  );
  const { data } = base;

  // One run after the other: seven at a time would hold all their batches in memory.
  const [partial, setPartial] = useState<Rerun[]>([]);
  const reruns = useSimulation(
    data &&
      (async (client, signal) => {
        const rows: Rerun[] = [];
        setPartial([]);
        for (const variant of variantsOf(data.scenario, data.seed)) {
          const lot = await client.lot(variant.scenario, variant.seed, data.lot.runs, signal);
          rows.push({ variant, ...conclude(variant.scenario, lot) });
          setPartial([...rows]);
        }
        return { of: data, rows };
      }),
    [data],
  );
  const conclusion = useMemo((): ConclusionData | null => {
    const of = reruns.data?.of ?? data;
    if (!of) return null;
    const rows = reruns.data?.rows ?? partial;
    return {
      product: of.scenario.product,
      base: conclude(of.scenario, of.lot),
      runs: formatNumber(of.lot.runs),
      seed: of.seed,
      reruns: rows,
      uncounted: uncountedNote(of.scenario),
      waiting: variantsOf(of.scenario, of.seed).slice(rows.length),
    };
  }, [data, reruns.data, partial]);

  const parity = useSimulation((_, signal) => runParity(signal), []);

  // The default scenarios of the Python file, once per visit, after everything that depends on the reader's numbers.
  const [free, setFree] = useState(false);
  if (!free && (reruns.data || reruns.error)) setFree(true);
  const [pythonRows, setPythonRows] = useState<PythonResult>({});
  const python = useSimulation(
    free
      ? async (client, signal) => {
          for (const { key, scenario } of PYTHON_CASES) {
            const rows = checkRows(key, await client.lot(scenario, PYTHON_SEED, PYTHON_RUNS, signal));
            setPythonRows((before) => ({ ...before, [key]: rows }));
          }
          return true;
        }
      : null,
    [],
  );

  const shown = data?.scenario ?? validScenario;
  const shownSeed = data?.seed ?? seed;
  const extremeCases = useMemo(() => extremes(shown), [shown]);

  const state = (run: { error: string | null }) => (run.error ? 'chưa tính được' : 'đang tính…');
  // The table keeps the runs of the numbers before until the new ones are complete, dimmed. The overview never does.
  const current = base.status === 'done';
  const upToDate = current && reruns.status === 'done' && reruns.data?.of === data;
  const finished = upToDate && conclusion ? changesOf(conclusion.base, conclusion.reruns) : null;
  const wrongExtremes = extremeCases.filter(({ ok }) => !ok).length;
  const pythonResult = Object.keys(pythonRows).length === PYTHON_CASES.length ? pythonCount(pythonRows) : null;
  // It waits for the runs above, so when those fail it has no result either.
  const pythonFailed = { error: python.error ?? (free ? null : (base.error ?? null)) };
  const differs = parity.data !== null && parity.data.mismatches + parity.data.batchMismatches > 0;
  const overLimit = Object.values(pythonRows).some((rows) => rows.some(({ ok }) => !ok));
  const checks: CheckLine[] = [
    { part: 'on-dinh', name: 'Chạy thêm lô thì kết quả có đứng yên không', result: current && data ? `sai số ${marginOf(data.lot)} lô trên 100` : state(base) },
    {
      part: 'ket-luan',
      name: 'Chạy lại theo cách khác thì kết luận có đổi không',
      result: finished ? changeCount(finished, conclusion!.reruns.length).replace(/^[KC]/, (first) => first.toLowerCase()) : state(reruns.error ? reruns : base),
      detail: `${PRODUCT_NAME[validScenario.product]}: ${finished ? changeDetail(finished) : 'chưa có kết quả'}`,
      alarm: finished !== null && finished.length > 0,
    },
    {
      part: 'ma-csharp',
      name: 'Chia tiền có giống code C# của CrabShare không',
      result: parity.data
        ? `${formatNumber(parity.data.cases)} ca, ${formatNumber(parity.data.mismatches)} ca lệch${parity.data.batchMismatches > 0 ? `; mô phỏng lệch ${formatNumber(parity.data.batchMismatches)} lô` : ''}`
        : state(parity),
      alarm: differs,
      passed: parity.data ? !differs : undefined,
    },
    {
      part: 'python',
      name: 'Một chương trình viết riêng có ra cùng số không',
      result: pythonResult ?? state(pythonFailed),
      alarm: overLimit,
      passed: overLimit ? false : pythonResult ? true : undefined,
    },
    { part: 'nghien-cuu', name: 'Công thức tiền bán có hợp với một nghiên cứu không', result: `lệch nhiều nhất ${formatNumber(studyGap)} đ/kg` },
    {
      part: 'cuc-doan',
      name: 'Các ca cực đoan có ra đúng không',
      result: `${extremeCases.length} ca, ${wrongExtremes} ca sai`,
      alarm: wrongExtremes > 0,
      passed: wrongExtremes === 0,
    },
  ];

  return (
    <TwoZone>
      <PageHeader
        title={headline(
          checks.filter((check) => 'passed' in check),
          parity.error !== null || pythonFailed.error !== null,
        )}
        lead="Dự báo chỉ kiểm được khi có lô cua thật để so, và hiện chưa có lô nào. Trang này cho thấy từng phép kiểm, và mỗi phép kiểm chưa nói lên điều gì."
        actions={
          <div className="w-56">
            <ProductSwitch />
          </div>
        }
      />
      <Overview checks={checks} />

      <div className="mt-10 border-t border-hairline">
        <Part
          id="on-dinh"
          title="Kết quả ổn định dần"
          note="Số lô lỗ của nhà đầu tư khi chạy thêm lô. Vùng mờ quanh đường là sai số do may rủi (khoảng tin cậy 95%)."
        >
          <RunError run={base} />
          {data ? (
            <Convergence product={data.scenario.product} lot={data.lot} busy={!current} />
          ) : (
            <div className="h-[360px] text-muted">{!base.error && 'Đang tính…'}</div>
          )}
          <Proof
            shows="Đã chạy đủ nhiều lô chưa. Vùng mờ hẹp dần thì chạy thêm cũng gần như không đổi kết quả."
            not="Giả định có đúng không. Giả định sai thì chạy bao nhiêu lô cũng vẫn ra kết quả sai."
          />
        </Part>
        <ConclusionPart data={conclusion} busy={!current || (reruns.data !== null && !upToDate)} />
        {reruns.error && (
          <div className="mt-6">
            <RunError run={reruns} />
          </div>
        )}
        <ParityPart run={parity} />
        <PythonPart results={pythonRows} run={python} failed={pythonFailed.error !== null} />
        <StudyPart />
        <WorkedPart scenario={shown} seed={shownSeed} runs={data?.lot.runs ?? runs} lot={data?.lot ?? null} />
        <ExtremePart cases={extremeCases} />
        {data && <RealBatchPart product={data.scenario.product} crabs={data.scenario.crabs} lot={data.lot} busy={!current} />}
        <Simplifications />
      </div>
      <div className="mt-10">
        <Disclaimer />
      </div>
    </TwoZone>
  );
}
