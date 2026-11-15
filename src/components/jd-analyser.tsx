"use client";

import { useState } from "react";
import { GapTable, type BulletView, type GapView } from "@/components/gap";
import { CopyButton } from "@/components/ui/copy";
import { Badge, Button, Card, CardBody, CardHeader, Textarea } from "@/components/ui/primitives";
import { analyseJobTextAction } from "@/server/actions/career";

export function JdAnalyser() {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ gap: GapView; bullets: BulletView[] } | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    const res = await analyseJobTextAction(text);
    setBusy(false);
    if (!res.ok) {
      setResult(null);
      return setError(res.error);
    }
    setResult({ gap: res.analysis, bullets: res.bullets });
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="Job description" description="Nothing is stored. To keep the analysis, save the job as an application." />
        <CardBody>
          <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={10} aria-label="Job description text" placeholder="Paste a job description" />
          <div className="mt-3 flex items-center gap-3">
            <Button variant="primary" onClick={run} disabled={busy}>
              {busy ? "Analysing…" : "Analyse"}
            </Button>
            {error ? (
              <p role="alert" className="text-[12.5px] text-danger">
                {error}
              </p>
            ) : null}
          </div>
        </CardBody>
      </Card>
      {result ? (
        <>
          <Card>
            <CardHeader title="Skills gap analysis" description="Recognised skills compared with your evidence" figure={`${result.gap.matchPercent}%`} figureLabel="evidence-backed match" />
            <CardBody>
              <GapTable gap={result.gap} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Relevant resume bullets" description="From verified project requirements only" />
            <CardBody>
              {result.bullets.length === 0 ? (
                <p className="text-[13px] text-fg-muted">No verified project work yet, so there is nothing to suggest. Bullets appear once project requirements are ticked with evidence.</p>
              ) : (
                <ul className="space-y-3">
                  {result.bullets.map((b) => (
                    <li key={b.requirementId} className="rounded-lg bg-surface-2 p-3">
                      <p className="text-[13px] text-fg">{b.text}</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <span className="text-[12px] text-fg-faint">{b.projectTitle}</span>
                        {b.matched.map((m) => (
                          <Badge key={m} tone="ok">
                            matches {m}
                          </Badge>
                        ))}
                        {b.needsNumbers ? <Badge tone="warn">Add your measured numbers</Badge> : null}
                        <CopyButton text={b.text} className="ml-auto" />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </>
      ) : null}
    </div>
  );
}
