import { ActionButton, ActionForm } from "@/components/ui/action-form";
import { Button, Card, CardBody, CardHeader, Field, Input, PageHeader } from "@/components/ui/primitives";
import { today } from "@/lib/dates";
import { completeSetupAction, skipSetupAction } from "@/server/actions/setup";
import { listCertifications } from "@/server/services/certifications";
import { getProfile } from "@/server/services/profile";
import { isSetupDone } from "@/server/services/setup";

export const metadata = { title: "Welcome" };

const CERT_CHOICES = [
  { value: "planned", label: "Not yet" },
  { value: "preparing", label: "Studying for it" },
  { value: "passed", label: "Passed" },
] as const;

export default function SetupPage() {
  const p = getProfile();
  const certs = listCertifications();
  const again = isSetupDone();

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title={again ? "Your starting point" : "Welcome to ForgeOps"}
        description="A few questions so ForgeOps starts from where you are. Nothing here is assumed: anything you leave blank stays blank, and you can change all of it later in Settings."
      />

      <ActionForm action={completeSetupAction} className="space-y-6">
        <Card>
          <CardHeader title="About you" description="Shown on the Command Centre. It never leaves this computer." />
          <CardBody className="grid gap-4 sm:grid-cols-2">
            <Field label="Your name" hint="optional">
              <Input name="name" defaultValue={p.name} autoComplete="name" />
            </Field>
            <Field label="Current role" hint="optional">
              <Input name="currentRole" defaultValue={p.currentRole} placeholder="For example: Support Engineer, or Student" />
            </Field>
            <Field label="Role you are working towards" hint="optional">
              <Input name="targetRole" defaultValue={p.targetRole} placeholder="For example: DevOps Engineer" />
            </Field>
            <Field label="Study hours a week" hint="used to plan your days">
              <Input name="weeklyStudyHours" type="number" min={0} max={100} step={0.5} defaultValue={p.weeklyStudyHours} required />
            </Field>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Certifications" description="Mark one as passed only if you have actually passed it; ForgeOps asks for the date." />
          <CardBody>
            <ul className="divide-y divide-border">
              {certs.map((c) => {
                const current = c.status === "passed" ? "passed" : c.status === "preparing" || c.status === "scheduled" ? "preparing" : "planned";
                return (
                  <li key={c.id} className="py-3 first:pt-0 last:pb-0">
                    <fieldset>
                      <legend className="text-[13.5px] font-medium text-fg">
                        {c.code} <span className="font-normal text-fg-muted">· {c.name}</span>
                      </legend>
                      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
                        {CERT_CHOICES.map((o) => (
                          <label key={o.value} className="flex cursor-pointer items-center gap-1.5 text-[13px] text-fg-muted has-[:checked]:text-fg">
                            <input type="radio" name={`cert-${c.id}`} value={o.value} defaultChecked={current === o.value} className="accent-[var(--color-accent)]" />
                            {o.label}
                          </label>
                        ))}
                        <label className="flex items-center gap-1.5 text-[12.5px] text-fg-muted">
                          Date passed
                          <Input type="date" name={`cert-${c.id}-date`} defaultValue={c.passedDate ?? ""} max={today()} className="h-8 w-40" aria-label={`Date you passed ${c.code}`} />
                        </label>
                      </div>
                    </fieldset>
                  </li>
                );
              })}
            </ul>
            <p className="mt-3 text-[12px] text-fg-faint">Other certifications can be added on the Certifications page.</p>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Goal" description="Optional. If you set a salary, it becomes your target on the Compensation page." />
          <CardBody className="grid gap-4 sm:grid-cols-2">
            <Field label="Target salary" hint="LPA, optional">
              <Input name="targetLpa" type="number" min={0} step={0.5} placeholder="For example: 8" />
            </Field>
            <Field label="Aim to get there by" hint="optional">
              <Input name="targetDate" type="date" min={today()} />
            </Field>
          </CardBody>
        </Card>

        <Button type="submit" variant="primary">
          {again ? "Save" : "Start learning"}
        </Button>
      </ActionForm>
      {again ? null : (
        <div className="mt-3 flex items-center gap-2 text-[12.5px] text-fg-muted">
          Rather fill this in later?
          <ActionButton action={skipSetupAction} variant="ghost">
            Skip for now
          </ActionButton>
        </div>
      )}
    </div>
  );
}
