import { D, round2 } from '../../common/decimal';

export interface RepairAnalysisInput {
  estimatedRepairCost: number | string;
  replacementCost: number | string;
  purchaseDate?: Date | null;
  warrantyExpiry?: Date | null;
  now?: Date;
}

export interface RepairAnalysisResult {
  recommendation: 'WARRANTY_CLAIM' | 'REPAIR' | 'REPLACE';
  repairToReplaceRatio: string | null;
  ageYears: string | null;
  underWarranty: boolean;
  reasons: string[];
  disclaimer: string;
}

export function analyzeRepairVsReplace(input: RepairAnalysisInput): RepairAnalysisResult {
  const now = input.now ?? new Date();
  const repair = round2(input.estimatedRepairCost);
  const replace = round2(input.replacementCost);
  const underWarranty = Boolean(input.warrantyExpiry && input.warrantyExpiry > now);

  let ageYears: number | null = null;
  if (input.purchaseDate) {
    ageYears = (now.getTime() - input.purchaseDate.getTime()) / (365.25 * 24 * 3600 * 1000);
    if (ageYears < 0) ageYears = 0;
  }

  const reasons: string[] = [];
  if (underWarranty) {
    reasons.push('Equipment is currently within active warranty period.');
    return {
      recommendation: 'WARRANTY_CLAIM',
      repairToReplaceRatio: replace.gt(0) ? round2(repair.div(replace).mul(100)).toFixed(2) : null,
      ageYears: ageYears !== null ? round2(ageYears).toFixed(2) : null,
      underWarranty: true,
      reasons,
      disclaimer: 'Advisory recommendation only. Final decision requires authorized review.',
    };
  }

  if (replace.lte(0)) {
    reasons.push('Replacement cost unavailable; defaulting to repair evaluation.');
    return {
      recommendation: 'REPAIR',
      repairToReplaceRatio: null,
      ageYears: ageYears !== null ? round2(ageYears).toFixed(2) : null,
      underWarranty: false,
      reasons,
      disclaimer: 'Advisory recommendation only. Final decision requires authorized review.',
    };
  }

  const ratio = D(repair).div(replace);
  const ratioPct = round2(ratio.mul(100));

  if (ratio.gte(0.6)) {
    reasons.push(`Estimated repair cost is ${ratioPct.toFixed(1)}% of replacement cost (>= 60% threshold).`);
    return {
      recommendation: 'REPLACE',
      repairToReplaceRatio: ratioPct.toFixed(2),
      ageYears: ageYears !== null ? round2(ageYears).toFixed(2) : null,
      underWarranty: false,
      reasons,
      disclaimer: 'Advisory recommendation only. Final decision requires authorized review.',
    };
  }

  if (ageYears !== null && ageYears >= 5 && ratio.gte(0.45)) {
    reasons.push(
      `Asset is ${round2(ageYears).toFixed(1)} years old (>= 5 yrs) and repair exceeds 45% of replacement cost.`,
    );
    return {
      recommendation: 'REPLACE',
      repairToReplaceRatio: ratioPct.toFixed(2),
      ageYears: round2(ageYears).toFixed(2),
      underWarranty: false,
      reasons,
      disclaimer: 'Advisory recommendation only. Final decision requires authorized review.',
    };
  }

  reasons.push(`Repair cost is ${ratioPct.toFixed(1)}% of replacement cost, making repair economical.`);
  return {
    recommendation: 'REPAIR',
    repairToReplaceRatio: ratioPct.toFixed(2),
    ageYears: ageYears !== null ? round2(ageYears).toFixed(2) : null,
    underWarranty: false,
    reasons,
    disclaimer: 'Advisory recommendation only. Final decision requires authorized review.',
  };
}
