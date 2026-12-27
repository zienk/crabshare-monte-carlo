import { useMemo, useState } from 'react';
import { ChartFrame, StudyChart } from '../../charts';
import { studiesOf, usedStudies, type Measure, type Study } from '../../data/studies';
import { median, studyLevels } from '../../engine/levels';
import type { Range3, Scenario } from '../../engine/types';
import { DataTable, formatNumber, Section, Segmented } from '../../ui';

type Topic = 'survival' | 'days' | 'startWeight' | 'gain' | 'cost';

const TOPICS: { value: Topic; label: string }[] = [
  { value: 'survival', label: 'Tỷ lệ sống' },
  { value: 'days', label: 'Ngày nuôi' },
  { value: 'startWeight', label: 'Cỡ cua thả' },
  { value: 'gain', label: 'Tăng trọng' },
  { value: 'cost', label: 'Chi phí' },
];

const MEASURE: Record<Measure, { name: string; unit: string }> = {
  survival: { name: 'Tỷ lệ sống', unit: '%' },
  deathTime: { name: 'Lúc cua chết, tính trung bình', unit: '% thời gian vụ' },
  daysMeat: { name: 'Số ngày nuôi cua thịt', unit: 'ngày' },
  daysRoe: { name: 'Số ngày nuôi cua gạch', unit: 'ngày' },
  startWeight: { name: 'Khối lượng cua lúc thả', unit: 'g' },
  gain: { name: 'Tăng trọng mỗi con', unit: 'g/ngày' },
  boxPrice: { name: 'Giá một hộp, gồm máy lọc', unit: 'đ' },
  feedCost: { name: 'Tiền thức ăn mỗi con', unit: 'đ/ngày' },
  ration: { name: 'Khẩu phần', unit: '% khối lượng/ngày' },
  feedPrice: { name: 'Giá cá tạp', unit: 'đ/kg' },
  labour: { name: 'Tiền công mỗi hộp', unit: 'đ/ngày' },
};

interface View {
  drawn: Measure;
  /** Also in the table. */
  listed: Measure[];
  levels: Range3;
  levelName?: string;
  note?: string;
}

function viewOf(topic: Topic, { product, inputs }: Scenario): View {
  switch (topic) {
    case 'survival':
      return { drawn: 'survival', listed: ['survival', 'deathTime'], levels: inputs.survivalPct };
    case 'days': {
      const drawn = product === 'meat' ? 'daysMeat' : 'daysRoe';
      return { drawn, listed: [drawn], levels: inputs.days };
    }
    case 'startWeight':
      return { drawn: 'startWeight', listed: ['startWeight'], levels: inputs.startWeightG };
    case 'gain':
      return { drawn: 'gain', listed: ['gain'], levels: inputs.gainPerDayG };
    case 'cost': {
      const middle = median(usedStudies('boxPrice').map(({ low, high }) => (low + high) / 2));
      return {
        drawn: 'boxPrice',
        listed: ['boxPrice', 'feedCost', 'ration', 'feedPrice', 'labour'],
        levels: studyLevels(usedStudies('boxPrice'), 1),
        levelName: 'của các trại',
        note: `Hình vẽ giá một hộp. Từ số đứng giữa, ${formatNumber(middle)} đ, ra tiền hao mòn mỗi ngày. Tiền thức ăn và tiền công nằm trong bảng số.`,
      };
    }
  }
}

/** The studies, guides and farms behind the numbers that are no prices. */
export function StudyList({ scenario }: { scenario: Scenario }) {
  const [topic, setTopic] = useState<Topic>('survival');
  const { drawn, listed, levels, levelName, note } = useMemo(() => viewOf(topic, scenario), [topic, scenario]);
  const { name, unit } = MEASURE[drawn];
  const studies = studiesOf(drawn);
  const rows = useMemo(() => studies.map((study) => ({ ...study, name: `${study.place}, ${study.year}`, used: !study.skip })), [studies]);

  return (
    <Section
      title="Từng nghiên cứu và trại nuôi"
      note={note ?? `${usedStudies(drawn).length} nguồn ở Việt Nam đặt ra khoảng đang dùng. Mỗi nghiên cứu hay trại chỉ tính một lần.`}
      action={<Segmented label="Số liệu" value={topic} onChange={setTopic} options={TOPICS} />}
    >
      <ChartFrame title={name} fileName={`nguon-${drawn}`} table={<StudyTable measures={listed} />}>
        <StudyChart rows={rows} levels={levels} levelName={levelName} xLabel={`${name}, ${unit}`} format={(value) => formatNumber(value, 2)} />
      </ChartFrame>
    </Section>
  );
}

const StudyTable = ({ measures }: { measures: Measure[] }) => (
  <DataTable
    caption={`${measures.map((measure) => MEASURE[measure].name).join('; ')}: mọi nguồn đã ghi, kể cả nguồn không dùng`}
    maxHeight={480}
    rows={measures.flatMap(studiesOf)}
    columns={[
      { key: 'measure', label: 'Số liệu', render: ({ measure }: Study) => `${MEASURE[measure].name}, ${MEASURE[measure].unit}` },
      { key: 'place', label: 'Nơi' },
      { key: 'year', label: 'Năm', render: ({ year }) => String(year) },
      { key: 'how', label: 'Cách làm' },
      { key: 'low', label: 'Thấp', numeric: true, render: ({ low }) => formatNumber(low, 2) },
      { key: 'high', label: 'Cao', numeric: true, render: ({ high }) => formatNumber(high, 2) },
      {
        key: 'url',
        label: 'Nguồn',
        render: ({ url, publisher }) => (
          <a className="link" href={url} target="_blank" rel="noreferrer">
            {publisher}
          </a>
        ),
      },
      { key: 'skip', label: 'Dùng để đặt mức', render: ({ skip }) => (skip ? `Không: ${skip.charAt(0).toLocaleLowerCase('vi')}${skip.slice(1)}` : 'Có') },
    ]}
  />
);
