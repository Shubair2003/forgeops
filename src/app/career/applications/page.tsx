import { Download } from "lucide-react";
import Link from "next/link";
import { ApplicationFields } from "@/components/application-form";
import { ActionForm, AutoSubmitSelect } from "@/components/ui/action-form";
import { Badge, Button, Card, CardBody, CardHeader, EmptyState, Field, Input, LinkButton, PageHeader, ScoreTile, Textarea } from "@/components/ui/primitives";
import { APPLICATION_STATUSES } from "@/db/schema";
import { formatDate, today } from "@/lib/dates";
import { APPLICATION_STATUS_LABEL, APPLICATION_STATUS_TONE } from "@/lib/labels";
import { pct } from "@/lib/utils";
import { createApplicationAction, importApplicationsAction, setApplicationStatusAction } from "@/server/actions/career";
import { applicationStats, listApplications, listResumeVersions } from "@/server/services/career";

export const metadata = { title: "Applications" };

export default async function ApplicationsPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) {
  const f = await searchParams;
  const apps = listApplications(f);
  const stats = applicationStats();
  const resumes = listResumeVersions();
  const now = today();
  const chip = (active: boolean) => `rounded-full border px-3 py-1 text-[12.5px] ${active ? "border-accent bg-accent-soft text-fg" : "border-border text-fg-muted hover:text-fg"}`;
  const link = (status?: string) => {
    const q = new URLSearchParams();
    if (status) q.set("status", status);
    if (f.q) q.set("q", f.q);
    const s = q.toString();
    return s ? `/career/applications?${s}` : "/career/applications";
  };

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Command Centre", href: "/" }, { label: "Career", href: "/career" }, { label: "Applications" }]}
        title="Job applications"
        description="Every application, its stage, the job description and what to do next."
        actions={
          <>
            <LinkButton href="/api/applications/export">
              <Download size={13} /> Export CSV
            </LinkButton>
            <LinkButton href="#add" variant="primary">
              Add application
            </LinkButton>
          </>
        }
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <ScoreTile label="Sent" value={stats.sent} max={Math.max(stats.total, 1)} display={stats.sent} caption={`${stats.total} tracked · ${stats.sentThisWeek} this week`} tone="info" />
        <ScoreTile label="Response rate" value={stats.responded} max={stats.sent} caption={`${stats.responded} of ${stats.sent} sent got a reply`} />
        <ScoreTile label="Interviews" value={stats.interviews} max={stats.sent} display={stats.interviews} caption={`${pct(stats.interviews, stats.sent)}% of sent reached interview`} tone="accent" />
        <ScoreTile label="Offers" value={stats.offers} max={Math.max(stats.interviews, 1)} display={stats.offers} caption={`${stats.followUps.length} follow-ups due · ${stats.stale.length} quiet for 14+ days`} tone={stats.offers ? "ok" : "neutral"} />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Link href={link()} className={chip(!f.status)}>
          All <span className="num text-fg-muted">{stats.total}</span>
        </Link>
        <Link href={link("active")} className={chip(f.status === "active")}>
          Active
        </Link>
        {APPLICATION_STATUSES.filter((s) => stats.byStatus[s] > 0).map((s) => (
          <Link key={s} href={link(s)} className={chip(f.status === s)}>
            {APPLICATION_STATUS_LABEL[s]} <span className="num text-fg-muted">{stats.byStatus[s]}</span>
          </Link>
        ))}
        <form method="get" className="ml-auto flex gap-2" role="search">
          {f.status ? <input type="hidden" name="status" value={f.status} /> : null}
          <Input name="q" defaultValue={f.q} placeholder="Search company, role, notes" aria-label="Search applications" className="w-56" />
          <Button type="submit">Search</Button>
        </form>
      </div>

      {apps.length === 0 ? (
        <EmptyState title={stats.total ? "No applications match" : "No applications yet"} action={stats.total ? <LinkButton href="/career/applications">Clear filters</LinkButton> : <LinkButton href="#add" variant="primary">Add your first application</LinkButton>}>
          {stats.total ? "Try a different status or search." : "Add one by hand below, or import a CSV such as an existing tracker."}
        </EmptyState>
      ) : (
        <Card className="overflow-x-auto">
          <table className="tbl" data-testid="applications-table">
            <thead>
              <tr>
                <th>Role</th>
                <th>Company</th>
                <th>Location</th>
                <th>Salary</th>
                <th>Applied</th>
                <th>Next step</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {apps.map((a) => (
                <tr key={a.id}>
                  <td className="max-w-72">
                    <Link href={`/career/applications/${a.id}`} className="font-medium text-fg hover:text-accent">
                      {a.role}
                    </Link>
                    {a.fit ? <span className="ml-2 text-[11.5px] text-fg-faint">fit {a.fit}/5</span> : null}
                  </td>
                  <td className="text-fg-muted">{a.company}</td>
                  <td className="text-fg-muted">{a.location}</td>
                  <td className="whitespace-nowrap text-fg-muted">{a.offeredFixedLpa != null ? <Badge tone="ok">Offer {a.offeredFixedLpa} LPA</Badge> : a.salaryListed}</td>
                  <td className="whitespace-nowrap text-fg-muted">{a.dateApplied ? formatDate(a.dateApplied).replace(/ \d{4}$/, "") : "—"}</td>
                  <td className="max-w-56 text-[12.5px] text-fg-muted">
                    {a.nextStep}
                    {a.nextActionDate ? <Badge tone={a.nextActionDate <= now ? "warn" : "neutral"} className="ml-1.5">{formatDate(a.nextActionDate).replace(/ \d{4}$/, "")}</Badge> : null}
                  </td>
                  <td>
                    <ActionForm action={setApplicationStatusAction}>
                      <input type="hidden" name="id" value={a.id} />
                      <AutoSubmitSelect name="status" defaultValue={a.status} aria-label={`Status of ${a.role} at ${a.company}`} className={`field h-7 w-auto py-0 pr-7 text-[12px] ${APPLICATION_STATUS_TONE[a.status] === "danger" ? "text-danger" : APPLICATION_STATUS_TONE[a.status] === "ok" ? "text-ok" : ""}`}>
                        {APPLICATION_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {APPLICATION_STATUS_LABEL[s]}
                          </option>
                        ))}
                      </AutoSubmitSelect>
                    </ActionForm>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <div className="mt-8 grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2" id="add">
          <CardHeader title="Add an application" />
          <CardBody>
            <ActionForm action={createApplicationAction} className="space-y-3">
              <ApplicationFields resumes={resumes} withJd />
              <Button type="submit" variant="primary">
                Save application
              </Button>
            </ActionForm>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Import from CSV" description="Needs “company” and “role” columns. Also reads location, salary_listed, fit, tier, source, url, status, next_step, notes, date_added and date_applied." />
          <CardBody>
            <ActionForm action={importApplicationsAction} resetOnSuccess className="space-y-3">
              <Field label="CSV file">
                <input type="file" name="file" accept=".csv,text/csv" className="w-full text-[12px] text-fg-muted file:mr-2 file:rounded-md file:border file:border-border file:bg-surface-2 file:px-2 file:py-1 file:text-fg" />
              </Field>
              <Field label="Or paste CSV text">
                <Textarea name="csv" rows={4} className="font-mono text-[12px]" placeholder={"company,role,status\nAcme,DevOps Engineer,applied"} />
              </Field>
              <Button type="submit">Import</Button>
            </ActionForm>
            <p className="mt-3 text-[12px] text-fg-faint">Rows are matched by job link, or by company and role. Importing the same file again updates rows without creating duplicates, and never overwrites notes you wrote here.</p>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
