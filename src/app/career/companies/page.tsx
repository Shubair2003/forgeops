import { ActionButton, ActionForm } from "@/components/ui/action-form";
import { Badge, Button, Card, CardBody, CardHeader, EmptyState, Field, Input, PageHeader, Select, Textarea } from "@/components/ui/primitives";
import { COMPANY_TYPES } from "@/db/schema";
import { titleCase } from "@/lib/utils";
import { createCompanyAction, deleteCompanyAction, updateCompanyAction } from "@/server/actions/career";
import { listCompanies } from "@/server/services/career";

export const metadata = { title: "Companies" };

const TYPE_LABEL: Record<string, string> = { product: "Product", gcc: "GCC / captive", service: "Service", consulting: "Consulting", startup: "Startup", other: "Other" };

function Fields({ c }: { c?: { name: string; type: string; website: string; location: string; notes: string } }) {
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name">
          <Input name="name" defaultValue={c?.name} required />
        </Field>
        <Field label="Type">
          <Select name="type" defaultValue={c?.type ?? "other"}>
            {COMPANY_TYPES.map((t) => (
              <option key={t} value={t}>
                {TYPE_LABEL[t] ?? titleCase(t)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Website">
          <Input name="website" type="url" defaultValue={c?.website} placeholder="https://…" />
        </Field>
        <Field label="Location">
          <Input name="location" defaultValue={c?.location} />
        </Field>
      </div>
      <Field label="Notes" hint="tech stack, interview process, contacts, pay bands">
        <Textarea name="notes" defaultValue={c?.notes} rows={3} />
      </Field>
    </>
  );
}

export default async function CompaniesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = (await searchParams).q?.trim().toLowerCase() ?? "";
  const all = listCompanies();
  const companies = q ? all.filter((c) => `${c.name} ${c.notes} ${c.location}`.toLowerCase().includes(q)) : all;
  return (
    <>
      <PageHeader crumbs={[{ label: "Command Centre", href: "/" }, { label: "Career", href: "/career" }, { label: "Companies" }]} title="Companies" description="Companies are created automatically when you add an application. Keep research notes here so they are ready before a call." />
      <form method="get" className="mb-4 flex max-w-md gap-2" role="search">
        <Input name="q" defaultValue={q} placeholder="Search companies" aria-label="Search companies" />
        <Button type="submit">Search</Button>
      </form>
      {companies.length === 0 ? (
        <EmptyState title={all.length ? "No companies match" : "No companies yet"}>{all.length ? "Try a different search." : "Add one below, or add an application and the company is created for you."}</EmptyState>
      ) : (
        <div className="space-y-2.5">
          {companies.map((c) => (
            <details key={c.id} className="rounded-xl border border-border bg-surface open:border-border-strong">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 px-4 py-3">
                <span className="min-w-0 flex-1 text-[13.5px] font-medium text-fg">{c.name}</span>
                {c.location ? <span className="text-[12px] text-fg-muted">{c.location}</span> : null}
                <Badge>{TYPE_LABEL[c.type]}</Badge>
                <Badge tone={c.active ? "accent" : "neutral"}>
                  {c.applications} {c.applications === 1 ? "application" : "applications"}
                </Badge>
              </summary>
              <div className="border-t border-border px-4 py-4">
                <ActionForm action={updateCompanyAction} className="space-y-3">
                  <input type="hidden" name="id" value={c.id} />
                  <Fields c={c} />
                  <Button type="submit">Save company</Button>
                </ActionForm>
                {c.applications === 0 ? (
                  <div className="mt-2">
                    <ActionButton action={deleteCompanyAction} fields={{ id: c.id }} variant="danger" confirm={`Delete ${c.name}?`}>
                      Delete company
                    </ActionButton>
                  </div>
                ) : null}
              </div>
            </details>
          ))}
        </div>
      )}
      <Card className="mt-8 max-w-2xl">
        <CardHeader title="Add a company" />
        <CardBody>
          <ActionForm action={createCompanyAction} resetOnSuccess className="space-y-3">
            <Fields />
            <Button type="submit" variant="primary">
              Add company
            </Button>
          </ActionForm>
        </CardBody>
      </Card>
    </>
  );
}
