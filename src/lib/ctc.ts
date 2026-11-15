/**
 * Rough monthly in-hand estimate for an Indian salary under the new tax regime.
 *
 * This is an ESTIMATE for comparing offers, not tax advice. It uses the
 * FY 2025-26 new-regime slabs, a ₹75,000 standard deduction and the section
 * 87A rebate (no tax up to ₹12 lakh of taxable income, with marginal relief).
 * Tax rules change every Budget: check the current rules and always ask the
 * employer for the real salary breakup.
 */
export type PfMode = "capped" | "full" | "none";

export type CtcInput = {
  fixedLpa: number;
  /** Variable pay is excluded from the monthly figure because it is not guaranteed. */
  variableLpa?: number;
  /** Basic salary as a share of fixed pay. 40% is common; 50% is becoming standard. */
  basicShare?: number;
  /** "capped": PF on ₹15,000 basic (₹1,800 a month). "full": 12% of actual basic. */
  pfMode?: PfMode;
  /** Whether employer PF is counted inside the CTC figure (it usually is). */
  employerPfInCtc?: boolean;
  /** Whether gratuity (4.81% of basic) is counted inside the CTC figure. */
  gratuityInCtc?: boolean;
  /** Professional tax per month. About ₹200 in Karnataka and Tamil Nadu. */
  professionalTaxMonthly?: number;
};

export type CtcEstimate = {
  grossAnnual: number;
  employerPf: number;
  employeePf: number;
  gratuity: number;
  taxableIncome: number;
  incomeTax: number;
  professionalTax: number;
  inHandAnnual: number;
  inHandMonthly: number;
  assumptions: string[];
};

const SLABS: [number, number][] = [
  [400_000, 0],
  [800_000, 0.05],
  [1_200_000, 0.1],
  [1_600_000, 0.15],
  [2_000_000, 0.2],
  [2_400_000, 0.25],
  [Infinity, 0.3],
];
export const STANDARD_DEDUCTION = 75_000;
export const REBATE_LIMIT = 1_200_000;

export function newRegimeTax(taxableIncome: number): number {
  const income = Math.max(0, taxableIncome);
  let tax = 0;
  let lower = 0;
  for (const [upper, rate] of SLABS) {
    if (income > lower) tax += (Math.min(income, upper) - lower) * rate;
    lower = upper;
  }
  // Section 87A: no tax up to the rebate limit; just above it, tax cannot exceed the income over the limit.
  if (income <= REBATE_LIMIT) tax = 0;
  else tax = Math.min(tax, income - REBATE_LIMIT);
  // Surcharge (new regime, capped at 25%).
  const surcharge = income > 20_000_000 ? 0.25 : income > 10_000_000 ? 0.15 : income > 5_000_000 ? 0.1 : 0;
  tax *= 1 + surcharge;
  return Math.round(tax * 1.04); // 4% health and education cess
}

export function estimateInHand(input: CtcInput): CtcEstimate {
  const fixed = Math.max(0, input.fixedLpa) * 100_000;
  const basicShare = input.basicShare ?? 0.4;
  const pfMode = input.pfMode ?? "capped";
  const basic = fixed * basicShare;
  const pfBase = pfMode === "none" ? 0 : pfMode === "capped" ? Math.min(basic, 180_000) : basic;
  const pf = Math.round(pfBase * 0.12);
  const employerPf = input.employerPfInCtc === false ? 0 : pf;
  const gratuity = input.gratuityInCtc === false ? 0 : Math.round(basic * 0.0481);
  const grossAnnual = Math.max(0, fixed - employerPf - gratuity);
  const taxableIncome = Math.max(0, grossAnnual - STANDARD_DEDUCTION);
  const incomeTax = newRegimeTax(taxableIncome);
  const professionalTax = Math.round((input.professionalTaxMonthly ?? 200) * 12);
  const inHandAnnual = Math.max(0, grossAnnual - pf - incomeTax - professionalTax);
  return {
    grossAnnual,
    employerPf,
    employeePf: pf,
    gratuity,
    taxableIncome,
    incomeTax,
    professionalTax,
    inHandAnnual,
    inHandMonthly: Math.round(inHandAnnual / 12),
    assumptions: [
      "New tax regime, FY 2025-26 slabs, ₹75,000 standard deduction, section 87A rebate, 4% cess.",
      `Basic salary is ${Math.round(basicShare * 100)}% of fixed pay.`,
      pfMode === "none" ? "No provident fund." : pfMode === "capped" ? "PF on the ₹15,000 statutory wage ceiling (₹1,800 a month each side)." : "PF at 12% of actual basic on both sides.",
      input.employerPfInCtc === false ? "Employer PF is paid on top of the CTC." : "Employer PF is counted inside the CTC.",
      input.gratuityInCtc === false ? "Gratuity is not counted inside the CTC." : "Gratuity (4.81% of basic) is counted inside the CTC.",
      "Variable pay, bonuses, insurance premiums and other deductions are not included.",
    ],
  };
}
