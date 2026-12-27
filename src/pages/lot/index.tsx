import { FileCsv } from '@phosphor-icons/react';
import { useState } from 'react';
import { PARTIES, type Party } from '../../engine/simulate';
import { download, toCsv } from '../../state/files';
import { useApp } from '../../state/store';
import { useSimulation } from '../../state/useSimulation';
import { Button, Disclaimer, formatMoney, formatNumber, Notice, PageHeader, Segmented } from '../../ui';
import { lossSentence, PARTY_NAME, PRODUCT_NAME, ScenarioPanel, TwoZone } from '../shared';
import { lotRows } from './csv';
import { Results } from './Results';
import { about, countInWords } from './words';

export default function LotPage() {
  const { validScenario, valid } = useApp();
  const { seed, runs } = valid;
  const [party, setParty] = useState<Party>('investor');
  // The scenario travels with its result: while a new one is running, everything shown belongs to the old one.
  const { data, status, error, retry } = useSimulation(
    async (client, signal) => ({ scenario: validScenario, lot: await client.lot(validScenario, seed, runs, signal) }),
    [validScenario, seed, runs],
  );
  const shown = data?.scenario ?? validScenario;
  const crab = PRODUCT_NAME[shown.product].toLocaleLowerCase('vi');

  return (
    <TwoZone panel={<ScenarioPanel />}>
      {error && (
        <div className="mb-6">
          <Notice kind="error" action={<Button onClick={retry}>Thử lại</Button>}>
            {error} {data && 'Kết quả đang hiện là của lần chạy trước.'}
          </Notice>
        </div>
      )}
      <Segmented
        label="Kết quả của"
        value={party}
        onChange={setParty}
        options={PARTIES.map((id) => ({
          value: id,
          label: PARTY_NAME[id],
          figure: data ? formatMoney(about(data.lot.parties[id].p50), { sign: true }) : '–',
          note: (
            <>
              mức giữa<span className="max-sm:hidden">{data && `, ${countInWords(data.lot.parties[id].loss)} lỗ`}</span>
            </>
          ),
        }))}
      />
      <div className="mt-8">
        <PageHeader
          title={data ? lossSentence(data.lot.parties[party].loss) : error ? 'Chưa có kết quả' : 'Đang tính…'}
          lead={
            <>
              {PARTY_NAME[party]}, tính trên {formatNumber(data?.lot.runs ?? runs)} lô {crab} ngẫu nhiên.
              {party === 'platform' && shown.platformCostPerBatch === null && ' Chưa trừ chi phí vận hành vì chưa có số liệu.'}
            </>
          }
          actions={
            <Button
              kind="primary"
              icon={FileCsv}
              disabled={!data}
              onClick={() => data && download(`mot-lo-${shown.product === 'meat' ? 'cua-thit' : 'cua-gach'}.csv`, toCsv(lotRows(data.scenario, data.lot)))}
            >
              Tải số liệu
            </Button>
          }
        />
      </div>
      {data ? (
        <>
          <Results scenario={data.scenario} lot={data.lot} party={party} busy={status === 'running'} />
          <div className="mt-10">
            <Disclaimer />
          </div>
        </>
      ) : (
        // As tall as the results at least, so the scrollbar does not come in with them and narrow the page.
        <div className="h-[150vh]" />
      )}
    </TwoZone>
  );
}
