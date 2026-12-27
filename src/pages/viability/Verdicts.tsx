import type { ReactNode } from 'react';
import type { LotResult } from '../../engine/analysis';
import type { Scenario } from '../../engine/types';
import { verdicts, type Verdict } from '../../engine/viability';
import { Disclaimer, formatMoney } from '../../ui';
import { about, lossSentence, PARTY_NAME } from '../shared';
import { averageSentence, costsNote } from './conclusions';
import { HundredBoxes, VerdictWord } from './marks';

/** Part 1: every party with its verdict and the two numbers that lead to it. */
export function Verdicts({ scenario, lot }: { scenario: Scenario; lot: LotResult }) {
  const verdict = verdicts(scenario, lot);
  const { investor, farmer, platform } = lot.parties;
  const missing = costsNote(scenario);
  const noCosts = scenario.labourPerCrabDay === null && scenario.equipmentPerCrabDay === null;
  const cash = lot.beforeExtra.farmer;
  return (
    <>
      <div className="grid divide-y divide-hairline border-b border-hairline @min-[720px]:grid-cols-3 @min-[720px]:divide-x @min-[720px]:divide-y-0">
        <Column name={PARTY_NAME.investor} verdict={verdict.investor} loss={investor.loss}>
          <Figures>
            {lossSentence(investor.loss)}
            {averageSentence(investor)}
          </Figures>
        </Column>
        <Column name={PARTY_NAME.farmer} verdict={verdict.farmer} loss={farmer.loss}>
          <Figures>
            {lossSentence(farmer.loss)}
            {averageSentence(farmer)}
          </Figures>
          <p className="mt-1 text-small text-muted">{missing ?? 'Đã trừ công và máy móc'}</p>
          {!noCosts && (
            <p className="mt-3 text-small">
              Chỉ trừ tiền mặt phải chi: {lossSentence(cash.loss)}, {averageSentence(cash).replace('Trung', 'trung')}.
            </p>
          )}
        </Column>
        <Column name={PARTY_NAME.platform} verdict={verdict.platform} loss={verdict.platform === 'missing' ? null : platform.loss}>
          {verdict.platform === 'missing' ? (
            <>
              <p>Thu phí trung bình {formatMoney(about(platform.mean))} mỗi lô, chưa trừ chi phí vận hành</p>
              <p className="mt-1 text-small text-muted">Nhập “Chi phí CrabShare cho mỗi lô” ở nhóm Nâng cao để có kết luận.</p>
            </>
          ) : (
            <Figures>
              {lossSentence(platform.loss)}
              {averageSentence(platform)}
            </Figures>
          )}
        </Column>
      </div>
      <p className="mt-4 max-w-[92ch] text-small text-muted">
        “Ổn” là trung bình có lời và dưới 50 trên 100 lô bị lỗ. “Không ổn” là trung bình lỗ và từ 50 lô trở lên bị lỗ. “Bấp bênh” là
        chỉ được một trong hai. “Chưa đủ rõ” là trung bình quá gần 0.
      </p>
      <div className="mt-1">
        <Disclaimer />
      </div>
    </>
  );
}

function Column({ name, verdict, loss, children }: { name: string; verdict: Verdict; loss: number | null; children: ReactNode }) {
  return (
    <section className="py-6 @min-[720px]:px-4 @min-[720px]:pt-0 @min-[720px]:first:pl-0 @min-[720px]:last:pr-0">
      <h3 className="text-muted">{name}</h3>
      <p className="text-section font-semibold">
        <VerdictWord verdict={verdict} />
      </p>
      <div className="mt-3 mb-3">
        <HundredBoxes loss={loss} />
      </div>
      {children}
    </section>
  );
}

const Figures = ({ children }: { children: string[] }) => (
  <>
    <p className="font-medium">{children[0]}</p>
    <p>{children[1]}</p>
  </>
);
