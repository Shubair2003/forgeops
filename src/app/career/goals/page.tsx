import { X } from "lucide-react";
import { ActionButton, ActionForm } from "@/components/ui/action-form";
import { Badge, Button, Card, CardBody, CardHeader, Field, Input, PageHeader, Select, Textarea } from "@/components/ui/primitives";
import { GOAL_STATUSES } from "@/db/schema";
import { formatDate, relativeDay } from "@/lib/dates";
import { titleCase } from "@/lib/utils";
import { addGoalAction, deleteGoalAction, updateGoalAction } from "@/server/actions/career";
import { listGoals } from "@/server/services/career";

export const metadata = { title: "Goals" };

export default function GoalsPage() {
  const goals = listGoals();
  const active = goals.filter((g) => g.status === "active");
  const closed = goals.filter((g) => g.status !== "active");
  return (
    <>
      <PageHeader crumbs={[{ label: "Command Centre", href: "/" }, { label: "Career", href: "/career" }, { label: "Goals" }]} title="Goals and milestones" description="Goals are outcomes you are aiming for. Milestones are dated facts along the way: a certification passed, a project published, an offer accepted." />
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          {active.length === 0 ? <p className="text-[13px] text-fg-muted">No active goals. Add one on the right.</p> : null}
          {active.map((g) => (
            <Card key={g.id}>
              <CardHeader
                title={g.title}
                description={g.targetDate ? `Target ${formatDate(g.targetDate)} (${relativeDay(g.targetDate)})` : "No target date"}
                actions={
                  <>
                    <Badge tone={g.kind === "goal" ? "accent" : "info"}>{titleCase(g.kind)}</Badge>
                    <Badge>{titleCase(g.area)}</Badge>
                    <ActionButton action={deleteGoalAction} fields={{ id: g.id }} variant="ghost" confirm="Delete this goal?" ariaLabel={`Delete ${g.title}`}>
                      <X size={13} />
                    </ActionButton>
                  </>
                }
              />
              <CardBody>
                <ActionForm action={updateGoalAction} className="grid gap-2 sm:grid-cols-[9rem_10rem_10rem_1fr_auto]">
                  <input type="hidden" name="id" value={g.id} />
                  <Select name="status" defaultValue={g.status} aria-label="Status">
                    {GOAL_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {titleCase(s)}
                      </option>
                    ))}
                  </Select>
                  <Input name="targetDate" type="date" defaultValue={g.targetDate ?? ""} aria-label="Target date" />
                  <Input name="achievedDate" type="date" defaultValue={g.achievedDate ?? ""} aria-label="Achieved date" title="Date achieved" />
                  <Input name="notes" defaultValue={g.notes} placeholder="Notes" aria-label="Notes" />
                  <Button type="submit">Save</Button>
                </ActionForm>
              </CardBody>
            </Card>
          ))}
          {closed.length ? (
            <Card>
              <CardHeader title="Achieved and dropped" />
              <CardBody>
                <ul className="space-y-2">
                  {closed.map((g) => (
                    <li key={g.id} className="flex items-center justify-between gap-2 text-[13px]">
                      <span className="text-fg">{g.title}</span>
                      <span className="flex items-center gap-1.5">
                        <Badge tone={g.status === "achieved" ? "ok" : "neutral"}>{g.status === "achieved" ? `Achieved ${g.achievedDate ? formatDate(g.achievedDate) : ""}` : "Dropped"}</Badge>
                        <ActionButton action={updateGoalAction} fields={{ id: g.id, status: "active", notes: g.notes, targetDate: g.targetDate ?? "" }} variant="ghost">
                          Reopen
                        </ActionButton>
                      </span>
                    </li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          ) : null}
        </div>
        <Card>
          <CardHeader title="Add a goal or milestone" />
          <CardBody>
            <ActionForm action={addGoalAction} resetOnSuccess className="space-y-3">
              <Field label="Title">
                <Input name="title" required minLength={4} placeholder="Pass AZ-104" />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Type">
                  <Select name="kind" defaultValue="milestone">
                    <option value="goal">Goal</option>
                    <option value="milestone">Milestone</option>
                  </Select>
                </Field>
                <Field label="Area">
                  <Select name="area" defaultValue="career">
                    {["career", "role", "compensation", "certification", "skill"].map((a) => (
                      <option key={a} value={a}>
                        {titleCase(a)}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              <Field label="Target date">
                <Input name="targetDate" type="date" />
              </Field>
              <Field label="Notes">
                <Textarea name="notes" rows={2} />
              </Field>
              <Button type="submit" variant="primary">
                Add
              </Button>
            </ActionForm>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
