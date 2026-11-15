import { ExternalLink, X } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SkillStatusBadge } from "@/components/common";
import { ActionButton, ActionForm } from "@/components/ui/action-form";
import { Badge, Button, Callout, Card, CardBody, CardHeader, Field, Input, PageHeader, ProgressBar, ScoreTile, Select, Textarea } from "@/components/ui/primitives";
import { CERT_STATUSES } from "@/db/schema";
import { formatDate, relativeDay } from "@/lib/dates";
import { CERT_STATUS_LABEL, CERT_STATUS_TONE } from "@/lib/labels";
import { addDomainAction, deleteDomainAction, linkDomainSkillAction, startAttemptAction, unlinkDomainSkillAction, updateCertificationAction } from "@/server/actions/interview";
import { getCertification } from "@/server/services/certifications";
import { allSkillOptions } from "@/server/services/learning";

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }) {
  return { title: getCertification((await params).code)?.code ?? "Certification" };
}

export default async function CertificationPage({ params }: { params: Promise<{ code: string }> }) {
  const c = getCertification((await params).code);
  if (!c) notFound();
  const skills = allSkillOptions();

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Command Centre", href: "/" }, { label: "Certifications", href: "/certifications" }, { label: c.code }]}
        title={`${c.code}: ${c.name}`}
        description={`${c.provider} certification`}
        context={c.examDate && c.status !== "passed" ? `Exam ${formatDate(c.examDate)} (${relativeDay(c.examDate)})` : undefined}
        actions={
          <>
            <Badge tone={CERT_STATUS_TONE[c.status]}>{CERT_STATUS_LABEL[c.status]}</Badge>
            {c.studyGuideUrl ? (
              <a href={c.studyGuideUrl} target="_blank" rel="noreferrer noopener" className="link inline-flex items-center gap-1 text-[13px]">
                Official study guide <ExternalLink size={12} />
              </a>
            ) : null}
          </>
        }
      />

      {c.domains.length ? (
        <div className="mb-6 grid gap-4 sm:grid-cols-3">
          <ScoreTile label="Weighted coverage" value={c.coverage ?? 0} max={100} caption="Competent share of each domain, weighted by exam weight" />
          <ScoreTile label="Mapped skills" value={c.skillsCompetent} max={c.skillsTotal} display={`${c.skillsCompetent}/${c.skillsTotal}`} caption="Competent through the gate" />
          <ScoreTile label="Last practice" value={c.lastPractice?.percent ?? 0} max={100} display={c.lastPractice ? `${c.lastPractice.percent}%` : "—"} caption={c.lastPractice ? `${formatDate(c.lastPractice.finishedAt.slice(0, 10))} · pass mark 80%` : `${c.questionCount} questions available`} tone={c.lastPractice ? undefined : "neutral"} />
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-5 xl:col-span-2">
          {c.notes ? <Callout tone="info">{c.notes}</Callout> : null}
          {c.domains.length === 0 ? <Callout tone="neutral">No exam domains are defined for {c.code}. Add them from the official study guide, then map roadmap skills to each.</Callout> : null}
          {c.domains.map((d) => (
            <Card key={d.id}>
              <CardHeader
                title={d.name}
                description={d.weightMin != null ? `${d.weightMin}–${d.weightMax}% of the exam` : "Weight not set"}
                actions={
                  <ActionButton action={deleteDomainAction} fields={{ id: d.id }} variant="ghost" confirm={`Delete the domain “${d.name}”?`} ariaLabel={`Delete domain ${d.name}`}>
                    <X size={13} />
                  </ActionButton>
                }
              />
              <CardBody>
                <ProgressBar value={d.competent} max={d.total} label={`${d.inProgress} in progress`} tone="ok" className="mb-3" />
                <ul className="space-y-2">
                  {d.skills.map((s) => (
                    <li key={s.id} className="flex items-center justify-between gap-2">
                      <Link href={`/learning/${s.slug}`} className="min-w-0 truncate text-[13px] text-fg hover:text-accent">
                        {s.name}
                      </Link>
                      <span className="flex items-center gap-1">
                        <SkillStatusBadge status={s.status} />
                        <ActionButton action={unlinkDomainSkillAction} fields={{ domainId: d.id, skillId: s.id }} variant="ghost" className="h-5 px-1" ariaLabel={`Unmap ${s.name}`}>
                          <X size={12} />
                        </ActionButton>
                      </span>
                    </li>
                  ))}
                </ul>
                <ActionForm action={linkDomainSkillAction} className="mt-3 flex gap-2">
                  <input type="hidden" name="domainId" value={d.id} />
                  <Select name="skillId" required defaultValue="" aria-label={`Map a skill to ${d.name}`}>
                    <option value="" disabled>
                      Map a roadmap skill…
                    </option>
                    {skills
                      .filter((s) => !d.skills.some((x) => x.id === s.id))
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.category}: {s.name}
                        </option>
                      ))}
                  </Select>
                  <Button type="submit">Map</Button>
                </ActionForm>
              </CardBody>
            </Card>
          ))}
          <Card>
            <CardHeader title="Add a domain" description="Copy the name and weight range from the official exam outline." />
            <CardBody>
              <ActionForm action={addDomainAction} resetOnSuccess className="grid gap-2 sm:grid-cols-[1fr_6rem_6rem_auto]">
                <input type="hidden" name="certificationId" value={c.id} />
                <Input name="name" required placeholder="Domain name" aria-label="Domain name" />
                <Input name="weightMin" type="number" min={0} max={100} placeholder="Min %" aria-label="Minimum weight" />
                <Input name="weightMax" type="number" min={0} max={100} placeholder="Max %" aria-label="Maximum weight" />
                <Button type="submit">Add</Button>
              </ActionForm>
            </CardBody>
          </Card>
        </div>

        <aside className="space-y-5">
          <Card>
            <CardHeader title="Practice assessment" description={`${c.questionCount} questions linked through mapped skills`} />
            <CardBody>
              <ActionForm action={startAttemptAction} className="flex items-end gap-2">
                <input type="hidden" name="mode" value="cert_practice" />
                <input type="hidden" name="certificationId" value={c.id} />
                <Field label="Questions">
                  <Input name="count" type="number" min={1} max={40} defaultValue={Math.min(15, Math.max(1, c.questionCount))} className="w-24" />
                </Field>
                <Button type="submit" variant="primary" disabled={c.questionCount === 0}>
                  Start practice
                </Button>
              </ActionForm>
              <p className="mt-2 text-[12px] text-fg-faint">These are concept and scenario questions from your own bank. They are not exam questions, and a good score here does not predict the exam result.</p>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Status and dates" />
            <CardBody>
              <ActionForm action={updateCertificationAction} className="space-y-3">
                <input type="hidden" name="id" value={c.id} />
                <Field label="Status">
                  <Select name="status" defaultValue={c.status}>
                    {CERT_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {CERT_STATUS_LABEL[s]}
                      </option>
                    ))}
                  </Select>
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Exam date">
                    <Input name="examDate" type="date" defaultValue={c.examDate ?? ""} />
                  </Field>
                  <Field label="Date passed">
                    <Input name="passedDate" type="date" defaultValue={c.passedDate ?? ""} />
                  </Field>
                  <Field label="Expires">
                    <Input name="expiresDate" type="date" defaultValue={c.expiresDate ?? ""} />
                  </Field>
                  <Field label="Score">
                    <Input name="score" type="number" min={0} max={1000} defaultValue={c.score ?? ""} />
                  </Field>
                </div>
                <Field label="Credential link">
                  <Input name="credentialUrl" type="url" defaultValue={c.credentialUrl} placeholder="https://learn.microsoft.com/…" />
                </Field>
                <Field label="Study guide link">
                  <Input name="studyGuideUrl" type="url" defaultValue={c.studyGuideUrl} />
                </Field>
                <Field label="Notes">
                  <Textarea name="notes" defaultValue={c.notes} rows={4} />
                </Field>
                <Button type="submit" variant="primary">
                  Save
                </Button>
              </ActionForm>
            </CardBody>
          </Card>
        </aside>
      </div>
    </>
  );
}
