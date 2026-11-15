import { ActionForm } from "@/components/ui/action-form";
import { Button, Field, Input, Select } from "@/components/ui/primitives";
import { DIFFICULTIES, QUESTION_CATEGORIES } from "@/db/schema";
import { QUESTION_CATEGORY_LABEL } from "@/lib/labels";
import { titleCase } from "@/lib/utils";
import { startAttemptAction } from "@/server/actions/interview";

export const MODES: { key: string; label: string; help: string }[] = [
  { key: "practice", label: "Practice", help: "Unseen questions first, then the ones you got wrong." },
  { key: "adaptive", label: "Adaptive", help: "Drawn from skills you are learning or practising, and from open weak areas." },
  { key: "review", label: "Due reviews", help: "Questions whose spaced-repetition date has arrived." },
  { key: "timed", label: "Timed assessment", help: "A random set against the clock. 90 seconds per question unless you set a limit." },
  { key: "mock", label: "Mock interview", help: "Behavioural opener, open technical questions weighted to weak areas, a troubleshooting scenario and a design question. No multiple choice." },
];

/** Start-session form. `mode` "adaptive" is practice with the adaptive flag. */
export function SessionForm({ defaults }: { defaults?: { mode?: string; category?: string; count?: number } }) {
  const mode = defaults?.mode ?? "practice";
  return (
    <ActionForm action={startAttemptAction} className="space-y-3" data-testid="session-form">
      <SessionFields mode={mode} category={defaults?.category} count={defaults?.count} />
      <Button type="submit" variant="primary">
        Start session
      </Button>
    </ActionForm>
  );
}

function SessionFields({ mode, category, count }: { mode: string; category?: string; count?: number }) {
  return (
    <>
      <fieldset>
        <legend className="mb-1.5 text-[12px] font-medium text-fg-muted">Mode</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {MODES.map((m) => (
            <label key={m.key} className="flex cursor-pointer items-start gap-2 rounded-lg border border-border bg-surface-2 px-3 py-2 has-[:checked]:border-accent has-[:checked]:bg-accent-soft">
              <input type="radio" name="modeChoice" value={m.key} defaultChecked={m.key === mode} className="mt-1 accent-[var(--accent)]" />
              <span>
                <span className="block text-[13px] font-medium text-fg">{m.label}</span>
                <span className="block text-[12px] leading-snug text-fg-muted">{m.help}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-4">
        <Field label="Category">
          <Select name="category" defaultValue={category ?? ""}>
            <option value="">All categories</option>
            {QUESTION_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {QUESTION_CATEGORY_LABEL[c]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Difficulty">
          <Select name="difficulty" defaultValue="">
            <option value="">Any</option>
            {DIFFICULTIES.map((d) => (
              <option key={d} value={d}>
                {titleCase(d)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Questions">
          <Input name="count" type="number" min={1} max={40} defaultValue={count ?? 10} />
        </Field>
        <Field label="Time limit" hint="min, optional">
          <Input name="timeLimitMin" type="number" min={1} max={180} />
        </Field>
      </div>
    </>
  );
}
