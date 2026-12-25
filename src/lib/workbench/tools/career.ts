import { need, plural, rupees as rs, type SimpleTool } from "./core";

/*
 * Indian pay and job-change calculators. CHECK EVERY YEAR: tax slabs, the PF
 * wage limit (PF_CAP), the PF interest rate and the gratuity rules. Values are
 * for tax year 2026-27, as used and tested in the Fernbox tools.
 */
export const PF_CAP = 25000; // monthly PF wage limit from 17 September 2026 (was 15,000)

const least = Math.min;

function newRegime(inc: number): number {
  const slabs: [number, number][] = [[4e5, 0], [8e5, 0.05], [12e5, 0.1], [16e5, 0.15], [20e5, 0.2], [24e5, 0.25], [Infinity, 0.3]];
  let t = 0;
  let lo = 0;
  for (const [hi, r] of slabs) {
    if (inc > lo) t += (Math.min(inc, hi) - lo) * r;
    lo = hi;
  }
  // Rebate up to ₹12 lakh, with marginal relief just above it.
  return inc <= 12e5 ? 0 : Math.min(t, inc - 12e5);
}

function oldRegime(inc: number, age: string): number {
  const free = age === "80 or over" ? 5e5 : age === "60 to 79" ? 3e5 : 2.5e5;
  if (inc <= 5e5) return 0; // rebate
  return Math.max(0, 5e5 - free) * 0.05 + (least(inc, 1e6) - 5e5) * 0.2 + Math.max(0, inc - 1e6) * 0.3;
}

/** Surcharge with marginal relief: crossing a threshold never costs more than the income above it. */
function withSurcharge(tax: (x: number) => number, inc: number, top: number): number {
  const bands: [number, number][] = [[5e6, 0.1], [1e7, 0.15], [2e7, 0.25], [5e7, top]];
  const at = bands.filter(([l]) => inc > l).pop();
  if (!at) return tax(inc);
  return least(tax(inc) * (1 + at[1]), withSurcharge(tax, at[0], top) + inc - at[0]);
}

export function taxOf(income: number, regime: "new" | "old", age = "Below 60"): number {
  return Math.round(withSurcharge(regime === "new" ? newRegime : (x) => oldRegime(x, age), income, regime === "new" ? 0.25 : 0.37) * 1.04);
}

export type RegimeInput = { salary: number; other: number; age: string; c80: number; hra: number; health: number; parents: number; parentSenior: boolean; nps: number; homeLoan: number; employerNps: number; profTax: number; otherDeductions: number };

export function compareRegimes(o: RegimeInput): string {
  need(o.salary + o.other > 0, "Enter your salary or other income.");
  need(o.hra <= o.salary && o.employerNps <= o.salary, "HRA and employer NPS are part of your salary, so they can't be more than it.");
  const senior = o.age !== "Below 60";
  const oldList: [string, number][] = [
    ["Standard deduction", least(5e4, o.salary)], ["80C", least(o.c80, 1.5e5)],
    ["Health insurance", least(o.health, senior ? 5e4 : 25000) + least(o.parents, o.parentSenior ? 5e4 : 25000)],
    ["HRA", o.hra], ["Your own NPS (80CCD(1B))", least(o.nps, 5e4)], ["Home loan interest", least(o.homeLoan, 2e5)],
    ["Employer NPS", o.employerNps], ["Professional tax", o.profTax], ["Other", o.otherDeductions],
  ];
  const newList: [string, number][] = [["Standard deduction", least(75000, o.salary)], ["Employer NPS", o.employerNps]];
  const all = o.salary + o.other;
  const sum = (l: [string, number][]) => l.reduce((a, x) => a + x[1], 0);
  const taxable = (l: [string, number][]) => Math.max(0, all - sum(l));
  const tn = taxOf(taxable(newList), "new");
  const to = taxOf(taxable(oldList), "old", o.age);
  const show = (l: [string, number][]) => l.filter((x) => x[1]).map(([k, v]) => `  ${k}: ${rs(v)}`).join("\n") || "  None";
  // The deductions at which the old regime would cost the same as the new one.
  let lo = 0;
  let hi = all;
  for (let k = 0; k < 60; k++) {
    const m = (lo + hi) / 2;
    if (taxOf(all - m, "old", o.age) <= tn) hi = m;
    else lo = m;
  }
  return [
    tn === to ? "Both regimes cost the same." : `The ${tn < to ? "new" : "old"} regime saves you ${rs(Math.abs(tn - to))} a year.`,
    "",
    `New regime tax: ${rs(tn)} (about ${rs(tn / 12)} a month)`,
    `Old regime tax: ${rs(to)} (about ${rs(to / 12)} a month)`,
    "",
    "New regime",
    `  Taxed on: ${rs(taxable(newList))}`,
    show(newList),
    "",
    "Old regime",
    `  Taxed on: ${rs(taxable(oldList))}`,
    show(oldList),
    "",
    tn === 0 ? "You pay nothing under the new regime, so the old one can't beat it." : `The old regime only wins if its deductions come to more than ${rs(hi)}. Yours come to ${rs(sum(oldList))}.`,
    "",
    "Tax year 2026-27, for residents of India. Includes rebates, surcharge and 4% cess. Salary and interest only: capital gains have their own rates.",
  ].join("\n");
}

const amount = (key: string, label: string, value: number) => ({ key, label, type: "number" as const, default: value, min: 0, step: 1000 });

export const taxRegimeTool: SimpleTool = {
  input: "none",
  options: [
    amount("salary", "Salary a year, before tax (₹)", 1000000), amount("other", "Other income, such as interest (₹)", 0),
    { key: "age", label: "Your age", type: "select", default: "Below 60", choices: ["Below 60", "60 to 79", "80 or over"] },
    amount("c80", "80C: PF, ELSS, insurance, home loan principal (₹)", 150000), amount("hra", "HRA that is tax free (₹)", 0),
    amount("health", "Health insurance: you and family (₹)", 25000), amount("parents", "Health insurance: parents (₹)", 0),
    { key: "parentSenior", label: "A parent is 60 or over", type: "checkbox", default: false },
    amount("nps", "Your own extra NPS (₹)", 0), amount("homeLoan", "Home loan interest, home you live in (₹)", 0),
    amount("employerNps", "NPS paid by your employer (₹)", 0), amount("profTax", "Professional tax (₹)", 2500), amount("otherDeductions", "Other old-regime deductions (₹)", 0),
  ],
  note: "An estimate, not tax advice. Rules change every year: check the Income Tax Department's calculator before you decide.",
  run: (_s, o) =>
    compareRegimes({ salary: +o.salary, other: +o.other, age: String(o.age), c80: +o.c80, hra: +o.hra, health: +o.health, parents: +o.parents, parentSenior: Boolean(o.parentSenior), nps: +o.nps, homeLoan: +o.homeLoan, employerNps: +o.employerNps, profTax: +o.profTax, otherDeductions: +o.otherDeductions }),
};

export function gratuity(o: { basic: number; total: number; years: number; months: number; kind: string }): string {
  need(o.basic > 0, "Enter your basic pay.");
  need(!o.total || o.total >= o.basic, "Total pay can't be less than basic pay.");
  const notCovered = o.kind.startsWith("Employer");
  const min = o.kind.startsWith("Fixed") ? 1 : 5;
  if (o.years < min) return `Nothing is due yet. A ${o.kind.startsWith("Fixed") ? "fixed-term worker needs one full year" : "worker usually needs five full years"} in the job.${notCovered ? "" : " The five-year rule doesn't apply after a death or a disabling injury."}`;
  const wage = notCovered ? o.basic : Math.max(o.basic, o.total / 2);
  const n = notCovered ? o.years : o.years + (o.months > 6 ? 1 : 0);
  const sum = notCovered ? (o.basic / 2) * n : ((wage * 15) / 26) * n;
  const pay = least(sum, 2e6);
  const free = least(pay, notCovered ? sum : ((o.basic * 15) / 26) * n);
  return [
    `Gratuity: ${rs(pay)}`,
    `Tax free: ${rs(free)}${pay - free > 0.5 ? `\nTaxed: ${rs(pay - free)}` : ""}`,
    "",
    notCovered ? `Half of ${rs(o.basic)} × ${plural(n, "full year")}` : `${rs(wage)} × 15 ÷ 26 × ${plural(n, "year")}`,
    ...(sum > 2e6 ? [`That comes to ${rs(sum)}, but the legal limit is ₹20 lakh. An employer can choose to pay more.`] : []),
    ...(!notCovered && o.months > 6 ? ["More than six extra months count as a full year."] : []),
    ...(wage > o.basic ? [`Basic pay is under half of your total pay, so half the total (${rs(wage)}) is used.`] : []),
  ].join("\n");
}

export const gratuityTool: SimpleTool = {
  input: "none",
  options: [
    amount("basic", "Last basic pay and DA each month (₹)", 40000), amount("total", "Total monthly pay (0 = skip)", 0),
    { key: "years", label: "Full years worked", type: "number", default: 5, min: 0, max: 60 },
    { key: "months", label: "Extra months", type: "number", default: 0, min: 0, max: 11 },
    { key: "kind", label: "Your job", type: "select", default: "Permanent", choices: ["Permanent", "Fixed-term contract", "Employer not covered by the law"] },
  ],
  note: "Follows the labour codes in force since 21 November 2025. The ₹20 lakh tax-free limit covers your whole working life. Government jobs have their own rules.",
  run: (_s, o) => gratuity({ basic: +o.basic, total: +o.total, years: +o.years, months: +o.months, kind: String(o.kind) }),
};

export function epf(o: { basic: number; onFull: boolean; age: number; until: number; balance: number; raise: number; rate: number; pension: boolean }): string {
  need(o.until > o.age, "The end age has to be after your age now.");
  need(o.basic >= 0 && o.rate >= 0 && o.rate <= 20 && o.raise >= 0 && o.raise <= 50, "Check the amounts: rates are percentages.");
  let bal = o.balance;
  let basic = o.basic;
  let mine = 0;
  let boss = 0;
  let pen = 0;
  let interest = 0;
  const rows: string[] = [];
  for (let y = 0; y < o.until - o.age; y++) {
    const w = o.onFull ? basic : least(basic, PF_CAP);
    const eps = o.pension ? least(w, PF_CAP) * 0.0833 : 0;
    const a = w * 0.12;
    const b = w * 0.12 - eps;
    let int = 0;
    for (let k = 0; k < 12; k++) {
      int += (bal * o.rate) / 1200;
      bal += a + b;
      mine += a;
      boss += b;
      pen += eps;
    }
    bal += int;
    interest += int;
    rows.push(`Age ${o.age + y + 1}: ${rs(bal)}`);
    basic *= 1 + o.raise / 100;
  }
  const w = o.onFull ? o.basic : least(o.basic, PF_CAP);
  const eps = o.pension ? least(w, PF_CAP) * 0.0833 : 0;
  return [
    `At ${o.until}: ${rs(bal)}`,
    "",
    `You put in: ${rs(mine)}`,
    `Your employer puts in: ${rs(boss)}`,
    `Interest: ${rs(interest)}`,
    ...(o.balance ? [`Already there: ${rs(o.balance)}`] : []),
    ...(o.pension ? [`Sent to the pension fund (EPS): ${rs(pen)}, not in the balance`] : []),
    "",
    "This year, each month",
    `  From your pay: ${rs(w * 0.12)}`,
    `  From your employer: ${rs(w * 0.12 - eps)}${o.pension ? `, plus ${rs(eps)} to the pension fund` : ""}`,
    "",
    ...rows,
  ].join("\n");
}

export const epfTool: SimpleTool = {
  input: "none",
  options: [
    amount("basic", "Basic pay and DA each month (₹)", 30000),
    { key: "on", label: "PF is taken on", type: "select", default: "₹25,000 limit", choices: ["Full basic pay", "₹25,000 limit"] },
    { key: "age", label: "Your age", type: "number", default: 25, min: 15, max: 57 },
    { key: "until", label: "Until age", type: "number", default: 58, min: 16, max: 60 },
    amount("balance", "In your PF now (₹)", 0),
    { key: "raise", label: "Pay rise each year (%)", type: "number", default: 6, min: 0, max: 50, step: 0.5 },
    { key: "rate", label: "PF interest (%)", type: "number", default: 8.25, min: 0, max: 20, step: 0.05 },
    { key: "pension", label: "Part goes to the pension fund (EPS)", type: "checkbox", default: true },
  ],
  note: "Assumes 12% from you and 12% from your employer, and the same interest every year. 8.25% is the rate for 2025-26, set again each year. The ₹25,000 limit applies from 17 September 2026. Use this to compare offers where PF is on full basic or on the limit.",
  run: (_s, o) => epf({ basic: +o.basic, onFull: String(o.on).startsWith("Full"), age: +o.age, until: +o.until, balance: +o.balance, raise: +o.raise, rate: +o.rate, pension: Boolean(o.pension) }),
};

const DAY = 864e5;
const utcDay = (s: string) => {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s);
  need(m, "Pick the date you resign.");
  return Date.UTC(+m[1], +m[2] - 1, +m[3]);
};
const plusMonths = (t: number, n: number) => {
  const d = new Date(t);
  const r = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
  const last = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() + 1, 0)).getUTCDate();
  r.setUTCDate(Math.min(d.getUTCDate(), last));
  return r.getTime();
};
const long = (t: number) => new Date(t).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export function noticePeriod(o: { resign: string; notice: number; unit: string; bought: number; leave: number; gap: number }): string {
  need(o.notice >= 0 && o.bought >= 0 && o.leave >= 0 && o.gap >= 0, "Use zero or more days.");
  const start = utcDay(o.resign);
  const full = o.unit === "Months" ? plusMonths(start, o.notice) : start + o.notice * (o.unit === "Weeks" ? 7 : 1) * DAY;
  const end = full - (o.bought + o.leave) * DAY;
  need(end >= start, "The days bought out or taken as leave are more than the notice period.");
  let join = end + (1 + o.gap) * DAY;
  while (new Date(join).getUTCDay() % 6 === 0) join += DAY; // first weekday
  return [
    `Last working day: ${long(end)}`,
    `Earliest joining day: ${long(join)}`,
    `Days from resigning to joining: ${Math.round((join - start) / DAY)}`,
    "",
    "Check your contract: some count notice in working days, and buyout or leave set-off needs your manager's approval. Get the last day confirmed in writing.",
  ].join("\n");
}

export const noticeTool: SimpleTool = {
  input: "none",
  options: [
    { key: "resign", label: "Resign on", type: "date", default: "today" },
    { key: "notice", label: "Notice", type: "number", default: 60, min: 0, max: 730 },
    { key: "unit", label: "Counted in", type: "select", default: "Days", choices: ["Days", "Weeks", "Months"] },
    { key: "bought", label: "Days bought out or waived", type: "number", default: 0, min: 0, max: 730 },
    { key: "leave", label: "Leave days set off against notice", type: "number", default: 0, min: 0, max: 365 },
    { key: "gap", label: "Break before joining (days)", type: "number", default: 0, min: 0, max: 365 },
  ],
  run: (_s, o) => noticePeriod({ resign: String(o.resign), notice: +o.notice, unit: String(o.unit), bought: +o.bought, leave: +o.leave, gap: +o.gap }),
};
