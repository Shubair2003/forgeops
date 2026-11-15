import { X } from "lucide-react";
import { BulletSuggestions } from "@/components/bullets";
import { ActionButton, ActionForm } from "@/components/ui/action-form";
import { CopyButton } from "@/components/ui/copy";
import { Badge, Button, Callout, Card, CardBody, CardHeader, Field, Input, PageHeader, Textarea } from "@/components/ui/primitives";
import { formatDate } from "@/lib/dates";
import { addResumeVersionAction, deleteBulletAction, deleteResumeVersionAction, saveBulletAction, setCurrentResumeAction } from "@/server/actions/career";
import { listBullets, listResumeVersions, suggestBullets } from "@/server/services/career";

export const metadata = { title: "Resume" };

export default function ResumePage() {
  const versions = listResumeVersions();
  const bank = listBullets();
  const saved = new Set(bank.map((b) => b.sourceId).filter(Boolean));
  const suggestions = suggestBullets().filter((s) => !saved.has(s.requirementId));
  return (
    <>
      <PageHeader crumbs={[{ label: "Command Centre", href: "/" }, { label: "Career", href: "/career" }, { label: "Resume" }]} title="Resume" description="Track which resume version went where, and build bullets from work you can back with evidence." />
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader title="Bullets from verified project work" description="Each comes from a project requirement that is ticked and, where needed, evidenced. Edit the wording and replace any placeholders with numbers you measured." figure={suggestions.length} figureLabel="available" />
            <CardBody>
              <BulletSuggestions bullets={suggestions} empty={bank.length ? "Every available bullet is already in your bank." : undefined} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Bullet bank" description="Bullets you have accepted. Copy them into the resume version you are tailoring." figure={bank.length} figureLabel="saved" />
            <CardBody>
              {bank.length === 0 ? <p className="text-[13px] text-fg-muted">Nothing saved yet.</p> : null}
              <ul className="space-y-2.5">
                {bank.map((b) => (
                  <li key={b.id} className="flex items-start gap-2 rounded-lg bg-surface-2 p-3">
                    <p className="min-w-0 flex-1 text-[13px] text-fg">{b.text}</p>
                    <Badge>{b.sourceType}</Badge>
                    <CopyButton text={b.text} />
                    <ActionButton action={deleteBulletAction} fields={{ id: b.id }} variant="ghost" className="h-6 px-1" ariaLabel="Delete bullet">
                      <X size={12} />
                    </ActionButton>
                  </li>
                ))}
              </ul>
              <details className="mt-4">
                <summary className="cursor-pointer text-[12.5px] text-accent">Add a bullet from your job or other work</summary>
                <ActionForm action={saveBulletAction} resetOnSuccess className="mt-2 space-y-2">
                  <Textarea name="text" rows={2} required minLength={15} aria-label="Bullet text" placeholder="Action verb, what you did, the tool, the measured result" />
                  <Button type="submit">Save bullet</Button>
                </ActionForm>
                <p className="mt-1 text-[12px] text-fg-faint">Only write what you did and can talk about in detail. Interviewers probe every line.</p>
              </details>
            </CardBody>
          </Card>
        </div>
        <aside className="space-y-6">
          <Callout tone="info" title="Nothing here is invented">
            ForgeOps never writes experience, certifications or numbers for you. Suggestions come from your own verified project checklist, and anything quantitative is left for you to fill in from measurements.
          </Callout>
          <Card>
            <CardHeader title="Resume versions" />
            <CardBody>
              {versions.length === 0 ? <p className="mb-3 text-[13px] text-fg-muted">No versions recorded. Add the one you are sending now.</p> : null}
              <ul className="space-y-3">
                {versions.map((v) => (
                  <li key={v.id} className="rounded-lg bg-surface-2 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13.5px] font-medium text-fg">{v.label}</span>
                      <span className="flex items-center gap-1">
                        {v.isCurrent ? <Badge tone="ok">Current</Badge> : <ActionButton action={setCurrentResumeAction} fields={{ id: v.id }} variant="ghost">Make current</ActionButton>}
                        <ActionButton action={deleteResumeVersionAction} fields={{ id: v.id }} variant="ghost" className="h-5 px-1" confirm="Delete this resume version record?" ariaLabel={`Delete ${v.label}`}>
                          <X size={12} />
                        </ActionButton>
                      </span>
                    </div>
                    <p className="mt-0.5 text-[12px] text-fg-muted">
                      {v.targetRole ? `${v.targetRole} · ` : ""}
                      {formatDate(v.createdAt.slice(0, 10))} · used in {v.usedIn} {v.usedIn === 1 ? "application" : "applications"}
                    </p>
                    {v.fileUrl ? <p className="mt-0.5 break-all font-mono text-[11.5px] text-fg-faint">{v.fileUrl}</p> : null}
                    {v.notes ? <p className="mt-1 text-[12.5px] text-fg-muted">{v.notes}</p> : null}
                  </li>
                ))}
              </ul>
              <ActionForm action={addResumeVersionAction} resetOnSuccess className="mt-4 space-y-2">
                <Field label="Label">
                  <Input name="label" required placeholder="v5.0 DevOps" />
                </Field>
                <Field label="Target role">
                  <Input name="targetRole" placeholder="DevOps Engineer" />
                </Field>
                <Field label="File path or link">
                  <Input name="fileUrl" placeholder="resume/Resume - v5.0.pdf" />
                </Field>
                <Field label="What changed">
                  <Textarea name="notes" rows={2} />
                </Field>
                <label className="flex items-center gap-2 text-[13px] text-fg">
                  <input type="checkbox" name="isCurrent" defaultChecked className="h-4 w-4 accent-[var(--accent)]" /> This is the version I am sending now
                </label>
                <Button type="submit">Add version</Button>
              </ActionForm>
            </CardBody>
          </Card>
        </aside>
      </div>
    </>
  );
}
