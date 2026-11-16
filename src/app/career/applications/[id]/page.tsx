import { ExternalLink, X } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ApplicationFields } from "@/components/application-form";
import { BulletSuggestions } from "@/components/bullets";
import { GapTable } from "@/components/gap";
import { ActionButton, ActionForm } from "@/components/ui/action-form";
import { Badge, Button, Card, CardBody, CardHeader, Field, Input, LinkButton, PageHeader, Select, Textarea } from "@/components/ui/primitives";
import { formatDate } from "@/lib/dates";
import { APPLICATION_STATUS_LABEL, APPLICATION_STATUS_TONE } from "@/lib/labels";
import { titleCase } from "@/lib/utils";
import { addStageAction, deleteApplicationAction, deleteStageAction, saveJobDescriptionAction, updateApplicationAction, updateStageAction } from "@/server/actions/career";
import { analyseGap, getApplication, listBullets, listResumeVersions, suggestBullets } from "@/server/services/career";

export const metadata = { title: "Application" };

export default async function ApplicationPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const d = Number.isInteger(id) ? getApplication(id) : null;
  if (!d) notFound();
  const { application: a, jd, stages } = d;
  const gap = jd ? analyseGap(jd.extractedSkills, jd.minYears) : null;
  const bullets = jd ? suggestBullets(jd.extractedSkills.map((s) => s.key)) : [];

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Command Centre", href: "/" }, { label: "Applications", href: "/career/applications" }, { label: a.company }]}
        title={a.role}
        description={`${a.company}${a.location ? ` · ${a.location}` : ""}${a.salaryListed ? ` · ${a.salaryListed}` : ""}`}
        context={a.dateApplied ? `Applied ${formatDate(a.dateApplied)}${a.source ? ` via ${a.source}` : ""}` : undefined}
        actions={
          <>
            <Badge tone={APPLICATION_STATUS_TONE[a.status]}>{APPLICATION_STATUS_LABEL[a.status]}</Badge>
            {a.url ? (
              <LinkButton href={a.url} external>
                Job advert <ExternalLink size={12} />
              </LinkButton>
            ) : null}
          </>
        }
      />
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader title="Skills gap analysis" description={jd ? "The job's skills compared with what you can prove" : "Paste the job description below to compare it with your evidence"} />
            <CardBody>{gap ? <GapTable gap={gap} /> : <p className="text-[13px] text-fg-muted">No job description saved for this application.</p>}</CardBody>
          </Card>
          {jd ? (
            <Card>
              <CardHeader title="Tailored resume bullets" description="From verified project work, most relevant to this job first" />
              <CardBody>
                <BulletSuggestions bullets={bullets} savedIds={new Set(listBullets().map((b) => b.sourceId).filter((id): id is number => id != null))} />
              </CardBody>
            </Card>
          ) : null}
          <Card>
            <CardHeader title="Job description" />
            <CardBody>
              <ActionForm action={saveJobDescriptionAction} className="space-y-2">
                <input type="hidden" name="applicationId" value={a.id} />
                <Textarea name="rawText" defaultValue={jd?.rawText} rows={jd ? 8 : 6} required minLength={40} aria-label="Job description text" placeholder="Paste the full job description here" />
                <Button type="submit">{jd ? "Save and re-analyse" : "Save and analyse"}</Button>
              </ActionForm>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Application details" />
            <CardBody>
              <ActionForm action={updateApplicationAction} className="space-y-3">
                <input type="hidden" name="id" value={a.id} />
                <ApplicationFields v={a} resumes={listResumeVersions()} />
                <Button type="submit" variant="primary">
                  Save changes
                </Button>
              </ActionForm>
            </CardBody>
          </Card>
        </div>
        <aside className="space-y-6">
          <Card>
            <CardHeader title="Interview stages" description="Adding a stage moves the application to Interview." />
            <CardBody>
              {stages.length === 0 ? <p className="mb-3 text-[13px] text-fg-muted">No interview stages yet.</p> : null}
              <ul className="space-y-4">
                {stages.map((s) => (
                  <li key={s.id} className="rounded-lg bg-surface-2 p-3">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="text-[13.5px] font-medium text-fg">{s.name}</span>
                      <span className="flex items-center gap-1">
                        <Badge tone={s.outcome === "passed" ? "ok" : s.outcome === "failed" ? "danger" : "neutral"}>{titleCase(s.status === "scheduled" ? "scheduled" : s.outcome)}</Badge>
                        <ActionButton action={deleteStageAction} fields={{ id: s.id }} variant="ghost" className="h-5 px-1" confirm="Delete this stage?" ariaLabel={`Delete stage ${s.name}`}>
                          <X size={12} />
                        </ActionButton>
                      </span>
                    </div>
                    <ActionForm action={updateStageAction} className="space-y-2">
                      <input type="hidden" name="id" value={s.id} />
                      <div className="grid grid-cols-3 gap-2">
                        <Input name="scheduledAt" type="date" defaultValue={s.scheduledAt?.slice(0, 10) ?? ""} aria-label="Interview date" />
                        <Select name="status" defaultValue={s.status} aria-label="Stage status">
                          <option value="scheduled">Scheduled</option>
                          <option value="completed">Completed</option>
                          <option value="cancelled">Cancelled</option>
                        </Select>
                        <Select name="outcome" defaultValue={s.outcome} aria-label="Stage outcome">
                          <option value="pending">Pending</option>
                          <option value="passed">Passed</option>
                          <option value="failed">Failed</option>
                        </Select>
                      </div>
                      <Textarea name="questionsAsked" defaultValue={s.questionsAsked} rows={2} placeholder="Questions they asked (add the good ones to your question bank)" aria-label="Questions asked" />
                      <Textarea name="notes" defaultValue={s.notes} rows={2} placeholder="Notes: interviewer, what went well, what to fix" aria-label="Stage notes" />
                      <Button type="submit" size="sm">
                        Save stage
                      </Button>
                    </ActionForm>
                  </li>
                ))}
              </ul>
              <ActionForm action={addStageAction} resetOnSuccess className="mt-4 space-y-2">
                <input type="hidden" name="applicationId" value={a.id} />
                <Field label="New stage">
                  <Input name="name" required placeholder="Recruiter screen, Technical round 1, HR" />
                </Field>
                <div className="flex gap-2">
                  <Input name="scheduledAt" type="date" aria-label="Interview date" />
                  <Button type="submit">Add stage</Button>
                </div>
              </ActionForm>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Prepare" />
            <CardBody className="space-y-2 text-[13px]">
              <Link href="/interview/start?mode=mock" className="link block">
                Run a mock interview
              </Link>
              <Link href="/interview/start?mode=adaptive" className="link block">
                Adaptive practice from your skill profile
              </Link>
              <Link href="/career/resume" className="link block">
                Resume versions and bullet bank
              </Link>
            </CardBody>
          </Card>
          <ActionButton action={deleteApplicationAction} fields={{ id: a.id }} variant="danger" confirm={`Delete the application for ${a.role} at ${a.company}, with its job description and interview stages? This cannot be undone.`}>
            Delete application
          </ActionButton>
        </aside>
      </div>
    </>
  );
}
