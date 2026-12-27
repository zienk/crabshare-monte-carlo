// What studies, official guides and farms report about raising crabs, used or not, with where it was read.
// One study or one farm is one line per measure. The rules are in docs/cach-chon-so.md.
import { median, studyLevels } from '../engine/levels';
import type { Range3 } from '../engine/types';
import all from './studies.json' with { type: 'json' };

export type Measure =
  | 'survival' // %
  | 'daysMeat'
  | 'daysRoe'
  | 'startWeight' // g
  | 'gain' // g a day
  | 'ration' // % of body weight a day
  | 'feedPrice' // đ a kilo of trash fish
  | 'feedCost' // đ a crab a day
  | 'labour' // đ a box a day
  | 'boxPrice' // đ a box, filters and pumps included
  | 'deathTime'; // the average moment of death, % of the season

export interface Study {
  measure: Measure;
  place: string;
  year: number;
  how: string;
  low: number;
  high: number;
  class: string;
  publisher: string;
  url: string;
  /** Why the rules leave it out. */
  skip?: string;
}

export const STUDIES = all as Study[];

export const studiesOf = (measure: Measure): Study[] => STUDIES.filter((study) => study.measure === measure);

export const usedStudies = (measure: Measure): Study[] => studiesOf(measure).filter(({ skip }) => !skip);

const levelsOf = (measure: Measure, step: number): Range3 => studyLevels(usedStudies(measure), step);

/** How long a set of boxes, pumps and filters is used, and how much of that time a crab is in the box. */
export const EQUIPMENT_YEARS = 5;
export const OCCUPIED = 0.75;

/** The levels that follow from the studies by the rules. A test holds the defaults to them. */
export function levelsFromStudies() {
  const startWeightG = levelsOf('startWeight', 5);
  const ration = levelsOf('ration', 0.1);
  const price = levelsOf('feedPrice', 1);
  // Grams a day times đ a gram. The typical levels are multiplied with each other, and so are the ends.
  const fed = (end: keyof Range3) => ((ration[end] / 100) * startWeightG[end] * price[end]) / 1000;
  const farms = usedStudies('feedCost');
  const middles = [...farms.map(({ low, high }) => (low + high) / 2), fed('mode')];
  const tens = (value: number) => Math.round(value / 10) * 10;
  return {
    survivalPct: levelsOf('survival', 1),
    daysMeat: levelsOf('daysMeat', 1),
    daysRoe: levelsOf('daysRoe', 1),
    startWeightG,
    gainPerDayG: levelsOf('gain', 0.01),
    feedActual: {
      low: tens(Math.min(fed('low'), ...farms.map(({ low }) => low))),
      mode: tens(median(middles)),
      high: tens(Math.max(fed('high'), ...farms.map(({ high }) => high))),
    },
    labourPerCrabDay: levelsOf('labour', 10).mode,
    equipmentPerCrabDay: tens(levelsOf('boxPrice', 1).mode / (EQUIPMENT_YEARS * 365 * OCCUPIED)),
  };
}
