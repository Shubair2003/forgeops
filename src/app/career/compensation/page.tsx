import { X } from "lucide-react";
import Link from "next/link";
import { CtcEstimator } from "@/components/ctc-estimator";
import { ActionButton, ActionForm } from "@/components/ui/action-form";
import { TOOLS } from "@/lib/workbench/catalog";
import { Badge, Button, Card, CardBody, CardHeader, Field, Input, PageHeader, ScoreTile, Select } from "@/components/ui/primitives";
import { formatDate, today } from "@/lib/dates";
import { estimateInHand } from "@/lib/ctc";
import { APPLICATION_STATUS_LABEL } from "@/lib/labels";
import { formatLpa } from "@/lib/utils";
import { addCompensationAction, deleteCompensationAction } from "@/server/actions/career";
import { compensationOverview } from "@/server/services/career";

export const metadata = { title: "Compensation" };

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

export default function CompensationPage() {
  const c = compensationOverview();
  const current = c.current ? c.current.fixedLpa + c.current.variableLpa : null;
  const target = c.target?.fixedLpa ?? null;
  const best = c.offers.length ? Math.max(...c.offers.map((o) => o.fixedLpa)) : null;
  return (
    <>
      <PageHeader crumbs={[{ label: "Command Centre", href: "/" }, { label: "Career", href: "/career" }, { label: "Compensation" }]} title="Compensation" description="Current, target and offered pay in one place. Judge an offer by its fixed in-hand pay, not the headline CTC." />
      <nav aria-label="Job change calculators" className="-mt-3 mb-6 flex flex-wrap items-center gap-2 text-[12.5px] text-fg-muted" data-testid="career-calculators">
        Calculators:
        {TOOLS.filter((t) => t.group === "career").map((t) => (
          <Link key={t.slug} href={`/workbench/${t.slug}`} className="rounded-full border border-border bg-surface-2 px-3 py-1 text-fg hover:border-accent">
            {t.name}
          </Link>
        ))}
      </nav>
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <ScoreTile label="Current CTC" value={current ?? 0} max={target ?? Math.max(current ?? 1, 1)} display={current != null ? formatLpa(current) : "Not set"} caption={c.current ? `Since ${formatDate(c.current.effectiveDate)}` : "Add a record below"} tone="neutral" />
        <ScoreTile label="Target CTC" value={target ?? 0} max={Math.max(target ?? 1, 1)} display={target != null ? formatLpa(target) : "Not set"} caption={target != null && current ? `${(target / current).toFixed(1)}× current` : "Short-term target"} tone="accent" />
        <ScoreTile label="Best offer (fixed)" value={best ?? 0} max={target ?? Math.max(best ?? 1, 1)} display={best != null ? formatLpa(best) : "None yet"} caption={best != null && target != null ? (best >= target ? "At or above target" : `${formatLpa(target - best)} below target`) : "Record offers on the application"} tone={best != null && target != null && best >= target ? "ok" : "neutral"} />
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="In-hand estimator" description="What a fixed CTC is likely to pay each month" />
          <CardBody>
            <CtcEstimator initialFixed={target ?? 10} />
          </CardBody>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Offers" description="Taken from applications that have an offered figure" />
            <CardBody className="overflow-x-auto p-0">
              {c.offers.length === 0 ? (
                <p className="px-5 pb-5 text-[13px] text-fg-muted">
                  No offers recorded. When one arrives, enter the fixed and variable pay on the <Link href="/career/applications" className="link">application</Link>.
                </p>
              ) : (
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>Company</th>
                      <th className="text-right">Fixed</th>
                      <th className="text-right">Variable</th>
                      <th className="text-right">Est. in-hand / month</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {c.offers.map((o) => (
                      <tr key={o.id}>
                        <td>
                          <Link href={`/career/applications/${o.id}`} className="font-medium text-fg hover:text-accent">
                            {o.company}
                          </Link>
                          <span className="block text-[12px] text-fg-muted">{o.role}</span>
                        </td>
                        <td className="num text-right">{formatLpa(o.fixedLpa)}</td>
                        <td className="num text-right text-fg-muted">{o.variableLpa ? formatLpa(o.variableLpa) : "—"}</td>
                        <td className="num text-right">{inr(estimateInHand({ fixedLpa: o.fixedLpa }).inHandMonthly)}</td>
                        <td>
                          <Badge>{APPLICATION_STATUS_LABEL[o.status]}</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Pay history and expectations" />
            <CardBody>
              <ul className="space-y-2">
                {c.records.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-2 text-[13px]">
                    <span className="text-fg">
                      <Badge tone={r.kind === "current" ? "info" : r.kind === "target" ? "accent" : "neutral"}>{r.kind}</Badge> <span className="num ml-1">{formatLpa(r.fixedLpa)}</span>
                      {r.variableLpa ? <span className="text-fg-muted"> + {formatLpa(r.variableLpa)} variable</span> : null}
                      {r.label ? <span className="text-fg-muted"> · {r.label}</span> : null}
                    </span>
                    <span className="flex items-center gap-1 text-[12px] text-fg-faint">
                      {formatDate(r.effectiveDate)}
                      <ActionButton action={deleteCompensationAction} fields={{ id: r.id }} variant="ghost" className="h-5 px-1" confirm="Delete this record?" ariaLabel="Delete compensation record">
                        <X size={12} />
                      </ActionButton>
                    </span>
                  </li>
                ))}
                {c.records.length === 0 ? <li className="text-[13px] text-fg-muted">No records yet.</li> : null}
              </ul>
              <ActionForm action={addCompensationAction} resetOnSuccess className="mt-4 grid gap-2 sm:grid-cols-4">
                <Field label="Type">
                  <Select name="kind" defaultValue="current">
                    <option value="current">Current</option>
                    <option value="target">Target</option>
                    <option value="expectation">Expectation</option>
                  </Select>
                </Field>
                <Field label="Fixed" hint="LPA">
                  <Input name="fixedLpa" type="number" step="0.01" min={0} required />
                </Field>
                <Field label="Variable" hint="LPA">
                  <Input name="variableLpa" type="number" step="0.01" min={0} />
                </Field>
                <Field label="From">
                  <Input name="effectiveDate" type="date" defaultValue={today()} />
                </Field>
                <Field label="Label" className="sm:col-span-3">
                  <Input name="label" placeholder="Employer, or what this figure is for" />
                </Field>
                <div className="flex items-end">
                  <Button type="submit">Add record</Button>
                </div>
              </ActionForm>
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
