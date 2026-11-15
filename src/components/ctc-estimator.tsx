"use client";

import { useMemo, useState } from "react";
import { Field, Input, Select } from "@/components/ui/primitives";
import { estimateInHand, type PfMode } from "@/lib/ctc";

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

/** In-hand estimator. Runs in the browser from a pure function; nothing is stored. */
export function CtcEstimator({ initialFixed }: { initialFixed: number }) {
  const [fixed, setFixed] = useState(String(initialFixed));
  const [basic, setBasic] = useState("40");
  const [pf, setPf] = useState<PfMode>("capped");
  const [pfInCtc, setPfInCtc] = useState(true);
  const [gratuity, setGratuity] = useState(true);
  const e = useMemo(() => estimateInHand({ fixedLpa: Number(fixed) || 0, basicShare: (Number(basic) || 40) / 100, pfMode: pf, employerPfInCtc: pfInCtc, gratuityInCtc: gratuity }), [fixed, basic, pf, pfInCtc, gratuity]);
  return (
    <div data-testid="ctc-estimator">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Fixed CTC" hint="LPA">
          <Input type="number" step="0.1" min={0} value={fixed} onChange={(ev) => setFixed(ev.target.value)} />
        </Field>
        <Field label="Basic" hint="% of fixed">
          <Input type="number" min={20} max={70} value={basic} onChange={(ev) => setBasic(ev.target.value)} />
        </Field>
        <Field label="Provident fund">
          <Select value={pf} onChange={(ev) => setPf(ev.target.value as PfMode)}>
            <option value="capped">On ₹15,000 ceiling</option>
            <option value="full">12% of full basic</option>
            <option value="none">None</option>
          </Select>
        </Field>
      </div>
      <div className="mt-3 flex flex-wrap gap-4 text-[13px] text-fg">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={pfInCtc} onChange={(ev) => setPfInCtc(ev.target.checked)} className="h-4 w-4 accent-[var(--accent)]" /> Employer PF inside CTC
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={gratuity} onChange={(ev) => setGratuity(ev.target.checked)} className="h-4 w-4 accent-[var(--accent)]" /> Gratuity inside CTC
        </label>
      </div>
      <div className="mt-4 rounded-lg bg-surface-2 p-4">
        <div className="text-[11px] font-medium uppercase tracking-wider text-fg-faint">Estimated monthly in-hand</div>
        <div className="num mt-1 text-[26px] font-bold text-accent" data-testid="in-hand">
          {inr(e.inHandMonthly)}
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 text-[12.5px] sm:grid-cols-3">
          {[
            ["Gross salary / year", e.grossAnnual],
            ["Income tax / year", e.incomeTax],
            ["Employee PF / year", e.employeePf],
            ["Employer PF / year", e.employerPf],
            ["Gratuity / year", e.gratuity],
            ["Professional tax / year", e.professionalTax],
          ].map(([label, value]) => (
            <div key={label as string} className="flex justify-between gap-2">
              <dt className="text-fg-muted">{label}</dt>
              <dd className="num text-fg">{inr(value as number)}</dd>
            </div>
          ))}
        </dl>
      </div>
      <ul className="mt-3 list-disc space-y-0.5 pl-5 text-[12px] text-fg-faint">
        {e.assumptions.map((a) => (
          <li key={a}>{a}</li>
        ))}
        <li>An estimate for comparing offers, not tax advice. Tax rules change with each Budget: check the current slabs and ask the employer for the actual breakup.</li>
      </ul>
    </div>
  );
}
