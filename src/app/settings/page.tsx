import Link from "next/link";
import { cookies } from "next/headers";
import { ThemeSwitch } from "@/components/theme-switch";
import { parseThemePref, THEME_COOKIE } from "@/lib/theme";
import { Download } from "lucide-react";
import { DataToolsImport } from "@/components/data-tools-wrapper";
import { ActionButton, ActionForm } from "@/components/ui/action-form";
import { Badge, Button, Callout, Card, CardBody, CardHeader, Field, Input, LinkButton, PageHeader, Select, Textarea } from "@/components/ui/primitives";
import { formatDate } from "@/lib/dates";
import { backupAction, reseedAction, restoreBackupAction, updateAiSettingsAction, updateProfileAction } from "@/server/actions/settings";
import { getAiStatus, PROVIDERS } from "@/server/ai/service";
import { databaseInfo, listBackups } from "@/server/services/data";
import { listRoadmap } from "@/server/services/learning";
import { getProfile } from "@/server/services/profile";

export const metadata = { title: "Settings" };

const kb = (n: number) => (n > 1_048_576 ? `${(n / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export default async function SettingsPage() {
  const p = getProfile();
  const ai = getAiStatus();
  const info = databaseInfo();
  const backups = listBackups();
  const areas = listRoadmap();
  const rows = (t: string) => info.counts[t] ?? 0;
  const theme = parseThemePref((await cookies()).get(THEME_COOKIE)?.value);

  return (
    <>
      <PageHeader crumbs={[{ label: "Command Centre", href: "/" }, { label: "Settings" }]} title="Settings" description="Your profile, the optional AI assistant, and your data. Everything is stored in one SQLite file on this machine." />
      <Card id="appearance" className="mb-6">
        <CardBody className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[14px] font-semibold text-fg">Appearance</p>
            <p className="mt-0.5 text-[12.5px] text-fg-muted">System matches your computer's light or dark setting and switches with it. The same switch is at the bottom of the sidebar.</p>
          </div>
          <ThemeSwitch initial={theme} />
        </CardBody>
      </Card>
      <div className="grid gap-6 xl:grid-cols-2">
        <Card id="profile">
          <CardHeader title="Profile" description="Used to personalise priorities and the weekly study target. Change it whenever your situation changes." actions={<Link href="/setup" className="link text-[12.5px]">Open the welcome questions</Link>} />
          <CardBody>
            <ActionForm action={updateProfileAction} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Name">
                  <Input name="name" defaultValue={p.name} />
                </Field>
                <Field label="Location">
                  <Input name="location" defaultValue={p.location} />
                </Field>
                <Field label="Current role">
                  <Input name="currentRole" defaultValue={p.currentRole} />
                </Field>
                <Field label="Employer">
                  <Input name="employer" defaultValue={p.employer} />
                </Field>
                <Field label="Target role">
                  <Input name="targetRole" defaultValue={p.targetRole} />
                </Field>
                <Field label="Career start">
                  <Input name="careerStart" type="date" defaultValue={p.careerStart ?? ""} />
                </Field>
                <Field label="Primary cloud">
                  <Input name="primaryCloud" defaultValue={p.primaryCloud} required />
                </Field>
                <Field label="Secondary clouds" hint="comma separated">
                  <Input name="secondaryClouds" defaultValue={p.secondaryClouds.join(", ")} />
                </Field>
                <Field label="Study hours per week">
                  <Input name="weeklyStudyHours" type="number" step="0.5" min={0} max={100} defaultValue={p.weeklyStudyHours} required />
                </Field>
                <Field label="Notice period" hint="days">
                  <Input name="noticePeriodDays" type="number" min={0} max={365} defaultValue={p.noticePeriodDays ?? ""} />
                </Field>
              </div>
              <Field label="Current learning focus">
                <Select name="focusCategoryId" defaultValue={p.focusCategoryId ?? ""}>
                  <option value="">Follow the roadmap order</option>
                  {areas.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Long-term goal">
                <Textarea name="longTermGoal" defaultValue={p.longTermGoal} rows={2} />
              </Field>
              <Button type="submit" variant="primary">
                Save profile
              </Button>
              <p className="text-[12px] text-fg-faint">Proficiency is not set here. It is shown per skill and moves only through completion criteria, labs and quizzes. Pay is recorded under Career → Compensation.</p>
            </ActionForm>
          </CardBody>
        </Card>

        <Card id="ai">
          <CardHeader title="AI assistant" description="Optional. ForgeOps is fully functional with this off." actions={<Badge tone={ai.ready ? "ok" : ai.enabled ? "warn" : "neutral"}>{ai.ready ? "Ready" : ai.enabled ? "Not ready" : "Off"}</Badge>} />
          <CardBody>
            <ActionForm action={updateAiSettingsAction} className="space-y-3">
              <label className="flex items-center gap-2 text-[13px] text-fg">
                <input type="checkbox" name="enabled" defaultChecked={ai.enabled} className="h-4 w-4 accent-[var(--accent)]" /> Enable the assistant
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Provider">
                  <Select name="provider" defaultValue={ai.provider}>
                    {Object.values(PROVIDERS).map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Model" hint={`default ${ai.defaultModel}`}>
                  <Input name="model" defaultValue={ai.model} placeholder={ai.defaultModel} />
                </Field>
              </div>
              <Field label="Base URL" hint="only for OpenAI-compatible endpoints or a non-default Ollama address">
                <Input name="baseUrl" defaultValue={ai.baseUrl} placeholder={ai.defaultBaseUrl || "provider default"} />
              </Field>
              <Field label="API key" hint={ai.keyHint ? `stored: ${ai.keyHint}` : ai.keySource === "environment" ? "using a key from the environment" : "none stored"}>
                <Input name="apiKey" type="password" autoComplete="off" placeholder={ai.keyHint ? "Leave empty to keep the stored key" : "Paste a key, or set it as an environment variable"} />
              </Field>
              {ai.keyHint ? (
                <label className="flex items-center gap-2 text-[13px] text-fg">
                  <input type="checkbox" name="clearKey" className="h-4 w-4 accent-[var(--accent)]" /> Remove the stored key
                </label>
              ) : null}
              <Button type="submit" variant="primary">
                Save AI settings
              </Button>
            </ActionForm>
            {ai.problem ? (
              <div className="mt-3">
                <Callout tone="warn">{ai.problem}</Callout>
              </div>
            ) : null}
            <ul className="mt-4 list-disc space-y-1 pl-5 text-[12px] text-fg-faint">
              <li>A stored key is encrypted in the database (AES-256-GCM, key in data/secret.key or FORGEOPS_SECRET), never shown again, never sent to the browser and never included in exports.</li>
              <li>Alternatively set FORGEOPS_AI_API_KEY, ANTHROPIC_API_KEY or OPENAI_API_KEY in .env.local and leave the field empty.</li>
              <li>Cloud providers charge for use and receive the text you submit plus the context shown on the Assistant page. Ollama keeps everything on this machine.</li>
              <li>The provider code is tested against local stand-in servers. Calls to the real provider services have not been verified from this machine.</li>
            </ul>
          </CardBody>
        </Card>

        <Card id="data">
          <CardHeader title="Your data" description={info.file} figure={kb(info.size)} figureLabel="database size" />
          <CardBody className="space-y-4">
            <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-[13px] sm:grid-cols-3">
              {[
                ["Skills", rows("skills")],
                ["Labs", rows("labs")],
                ["Lab attempts", rows("lab_attempts")],
                ["Projects", rows("projects")],
                ["Questions", rows("questions")],
                ["Answers", rows("assessment_answers")],
                ["Applications", rows("applications")],
                ["Evidence items", rows("evidence")],
                ["Activity entries", rows("activity_log")],
              ].map(([k, v]) => (
                <div key={k as string} className="flex justify-between gap-2">
                  <dt className="text-fg-muted">{k}</dt>
                  <dd className="num text-fg">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="flex flex-wrap gap-2">
              <LinkButton href="/api/export">
                <Download size={13} /> Export everything (JSON)
              </LinkButton>
              <LinkButton href="/api/backup">
                <Download size={13} /> Download database backup
              </LinkButton>
              <LinkButton href="/api/applications/export">
                <Download size={13} /> Applications (CSV)
              </LinkButton>
            </div>
            <p className="text-[12px] text-fg-faint">The JSON export holds every table except the AI key. Uploaded evidence files live in data/uploads and are not inside either file: copy the whole data folder for a complete backup.</p>
            <div className="border-t border-border pt-4">
              <h3 className="mb-1 text-[13px] font-semibold text-fg">Import an export</h3>
              <p className="mb-2 text-[12.5px] text-fg-muted">Replaces everything with the contents of a ForgeOps JSON export. The current database is backed up first, and a rejected file changes nothing.</p>
              <DataToolsImport />
            </div>
            <div className="border-t border-border pt-4">
              <h3 className="mb-1 text-[13px] font-semibold text-fg">Starter content</h3>
              <p className="mb-2 text-[12.5px] text-fg-muted">Re-apply the built-in roadmap, labs, projects and questions after an update. Your status, notes, attempts and evidence are left alone.</p>
              <ActionButton action={reseedAction} variant="secondary" size="md">
                Refresh starter content
              </ActionButton>
            </div>
          </CardBody>
        </Card>

        <Card id="backups">
          <CardHeader title="Backups" description="Snapshots in data/backups. The 30 most recent are kept." actions={<ActionButton action={backupAction} variant="primary" size="md">Back up now</ActionButton>} />
          <CardBody>
            {backups.length === 0 ? <p className="text-[13px] text-fg-muted">No backups yet. One is created automatically before every import and restore.</p> : null}
            <ul className="space-y-2">
              {backups.slice(0, 12).map((b) => (
                <li key={b.file} className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                  <span className="min-w-0">
                    <span className="block truncate font-mono text-[12px] text-fg">{b.file}</span>
                    <span className="text-[11.5px] text-fg-faint">
                      {formatDate(b.createdAt.slice(0, 10))} {b.createdAt.slice(11, 16)} UTC · {kb(b.size)}
                    </span>
                  </span>
                  <ActionButton action={restoreBackupAction} fields={{ file: b.file }} variant="danger" confirm={`Restore ${b.file}?\n\nThis replaces the current database. The current state is backed up first.`}>
                    Restore
                  </ActionButton>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
