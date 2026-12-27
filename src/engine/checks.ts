// The weight and survival figures of one published study, priced at a single sale price (spec 5.5).
// Nguyễn Việt Bắc et al. (2024): docs/so-lieu-tham-khao.md, section 2.
import { roundHalfAway } from './settlement';

export interface StudyRow {
  salinity: string;
  survivalPct: number;
  costPerKg: number; // this and the two below are in đồng per kg of crab stocked
  reported: number;
  predicted: number;
}

const STUDY = [
  { salinity: '5‰', survivalPct: 54.3, startG: 306, harvestG: 306, costPerKg: 200_662, reported: -16_376 },
  { salinity: '15‰', survivalPct: 66.8, startG: 309, harvestG: 305, costPerKg: 203_129, reported: 20_116 },
  { salinity: '25‰', survivalPct: 95.8, startG: 305, harvestG: 319, costPerKg: 206_460, reported: 133_675 },
  { salinity: '35‰', survivalPct: 91.5, startG: 325, harvestG: 337, costPerKg: 206_526, reported: 115_735 },
];

// The study gives no sale price; 340,000 đ/kg is worked back from its own table.
export function studyCheck(pricePerKg = 340_000): StudyRow[] {
  return STUDY.map(({ salinity, survivalPct, startG, harvestG, costPerKg, reported }) => {
    const soldPerKg = (survivalPct / 100) * (harvestG / startG);
    return { salinity, survivalPct, costPerKg, reported, predicted: roundHalfAway(soldPerKg * pricePerKg - costPerKg) };
  });
}
