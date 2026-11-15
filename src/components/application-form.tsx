import { Field, Input, Select, Textarea } from "@/components/ui/primitives";
import { APPLICATION_STATUSES } from "@/db/schema";
import { APPLICATION_STATUS_LABEL } from "@/lib/labels";

type Values = Partial<{
  company: string;
  role: string;
  status: string;
  location: string;
  workMode: string;
  source: string;
  url: string;
  salaryListed: string;
  expectedCtcLpa: number | null;
  offeredFixedLpa: number | null;
  offeredVariableLpa: number | null;
  fit: number | null;
  tier: string;
  dateApplied: string | null;
  nextStep: string;
  nextActionDate: string | null;
  notes: string;
  resumeVersionId: number | null;
}>;

export function ApplicationFields({ v = {}, resumes, withJd }: { v?: Values; resumes: { id: number; label: string }[]; withJd?: boolean }) {
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Company">
          <Input name="company" defaultValue={v.company} required />
        </Field>
        <Field label="Role">
          <Input name="role" defaultValue={v.role} required minLength={2} />
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <Field label="Status">
          <Select name="status" defaultValue={v.status ?? "applied"}>
            {APPLICATION_STATUSES.map((s) => (
              <option key={s} value={s}>
                {APPLICATION_STATUS_LABEL[s]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Location">
          <Input name="location" defaultValue={v.location} />
        </Field>
        <Field label="Work mode">
          <Select name="workMode" defaultValue={v.workMode ?? ""}>
            <option value="">Not stated</option>
            <option value="onsite">On-site</option>
            <option value="hybrid">Hybrid</option>
            <option value="remote">Remote</option>
          </Select>
        </Field>
        <Field label="Source">
          <Input name="source" defaultValue={v.source} placeholder="naukri, linkedin, referral" />
        </Field>
      </div>
      <Field label="Job link">
        <Input name="url" type="url" defaultValue={v.url} placeholder="https://…" />
      </Field>
      <div className="grid gap-3 sm:grid-cols-4">
        <Field label="Salary listed">
          <Input name="salaryListed" defaultValue={v.salaryListed} placeholder="10-16 LPA" />
        </Field>
        <Field label="Expected CTC" hint="LPA">
          <Input name="expectedCtcLpa" type="number" step="0.01" min={0} defaultValue={v.expectedCtcLpa ?? ""} />
        </Field>
        <Field label="Offered fixed" hint="LPA">
          <Input name="offeredFixedLpa" type="number" step="0.01" min={0} defaultValue={v.offeredFixedLpa ?? ""} />
        </Field>
        <Field label="Offered variable" hint="LPA">
          <Input name="offeredVariableLpa" type="number" step="0.01" min={0} defaultValue={v.offeredVariableLpa ?? ""} />
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <Field label="Fit" hint="1 to 5">
          <Input name="fit" type="number" min={1} max={5} defaultValue={v.fit ?? ""} />
        </Field>
        <Field label="Tier">
          <Input name="tier" defaultValue={v.tier} maxLength={10} />
        </Field>
        <Field label="Date applied">
          <Input name="dateApplied" type="date" defaultValue={v.dateApplied ?? ""} />
        </Field>
        <Field label="Resume used">
          <Select name="resumeVersionId" defaultValue={v.resumeVersionId ?? ""}>
            <option value="">Not recorded</option>
            {resumes.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_11rem]">
        <Field label="Next step">
          <Input name="nextStep" defaultValue={v.nextStep} placeholder="Follow up with recruiter" />
        </Field>
        <Field label="Next action date">
          <Input name="nextActionDate" type="date" defaultValue={v.nextActionDate ?? ""} />
        </Field>
      </div>
      <Field label="Notes">
        <Textarea name="notes" defaultValue={v.notes} rows={3} />
      </Field>
      {withJd ? (
        <Field label="Job description" hint="optional: paste it to get a skills gap analysis">
          <Textarea name="jobDescription" rows={5} />
        </Field>
      ) : null}
    </>
  );
}
