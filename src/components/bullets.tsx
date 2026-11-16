import Link from "next/link";
import type { BulletView } from "@/components/gap";
import { ActionForm } from "@/components/ui/action-form";
import { CopyButton } from "@/components/ui/copy";
import { Badge, Button, Textarea } from "@/components/ui/primitives";
import { saveBulletAction } from "@/server/actions/career";

/** Resume bullets backed by verified project requirements. */
export function BulletSuggestions({ bullets, empty, savedIds }: { bullets: BulletView[]; empty?: string; /** Requirement ids already in the bullet bank. */ savedIds?: Set<number> }) {
  if (!bullets.length) {
    return (
      <p className="text-[13px] text-fg-muted">
        {empty ?? "No bullets available yet."} Bullets appear only for project requirements that are verified: ticked, with evidence attached where it is needed. Nothing is suggested for work that has not been done. <Link href="/projects" className="link">Go to projects</Link>.
      </p>
    );
  }
  return (
    <ul className="space-y-4" data-testid="bullet-suggestions">
      {bullets.map((b) => (
        <li key={b.requirementId} className="rounded-lg bg-surface-2 p-3">
          <ActionForm action={saveBulletAction} className="space-y-2">
            <input type="hidden" name="sourceId" value={b.requirementId} />
            <input type="hidden" name="tags" value={b.tags.join(",")} />
            <Textarea name="text" defaultValue={b.text} rows={2} aria-label="Bullet text" />
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[12px] text-fg-faint">
                From{" "}
                <Link href={`/projects/${b.projectSlug}?tab=checklist`} className="link">
                  {b.projectTitle}
                </Link>
                : {b.requirementText}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {b.matched.map((m) => (
                <Badge key={m} tone="ok">
                  matches {m}
                </Badge>
              ))}
              {b.needsNumbers ? <Badge tone="warn">Replace [placeholders] with numbers you measured</Badge> : null}
              <span className="ml-auto flex gap-2">
                <CopyButton text={b.text} />
                {savedIds?.has(b.requirementId) ? (
                  <Badge tone="ok">In your bank</Badge>
                ) : (
                  <Button type="submit" size="sm">
                    Save to bank
                  </Button>
                )}
              </span>
            </div>
          </ActionForm>
        </li>
      ))}
    </ul>
  );
}
