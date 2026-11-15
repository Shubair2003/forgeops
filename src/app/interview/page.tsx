import Link from "next/link";
import { SessionForm } from "@/components/session-form";
import { Badge, Card, CardBody, CardHeader, LinkButton, PageHeader, ScoreTile } from "@/components/ui/primitives";
import { formatDate } from "@/lib/dates";
import { pct } from "@/lib/utils";
import { interviewReadiness, listAttempts, listWeakAreas } from "@/server/services/interview";

export const metadata = { title: "Interview prep" };

export default function InterviewPage() {
  const r = interviewReadiness();
  const weak = listWeakAreas();
  const attempts = listAttempts(12);
  return (
    <>
      <PageHeader
        crumbs={[{ label: "Command Centre", href: "/" }, { label: "Interview prep" }]}
        title="Interview prep"
        description="Scenario-led questions with model answers and marking rubrics. Readiness is counted from your latest answer to each question, and every question comes back on a spaced schedule."
        actions={
          <>
            <LinkButton href="/interview/questions">Question bank</LinkButton>
            {r.due ? (
              <LinkButton href="/interview/start?mode=review" variant="primary">
                Review {r.due} due
              </LinkButton>
            ) : null}
          </>
        }
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <ScoreTile label="Answered correctly" value={r.correct} max={r.total} caption={`${r.correct} of ${r.total} on the latest attempt`} />
        <ScoreTile label="Attempted" value={r.answered} max={r.total} display={`${r.answered}/${r.total}`} caption="Questions answered at least once" tone="info" />
        <ScoreTile label="Mastered" value={r.mastered} max={r.total} display={r.mastered} caption="Correct three times in a row" tone="ok" />
        <ScoreTile label="Due for review" value={r.due} max={Math.max(r.answered, 1)} display={r.due} caption="Wrong → 1 day · partly → 2 · correct → 7, 14, 30, 60" tone={r.due ? "warn" : "neutral"} />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader title="Start a session" />
            <CardBody>
              <SessionForm />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Readiness by category" description="Correct on the latest attempt, out of all questions in the category" />
            <CardBody className="overflow-x-auto p-0">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Category</th>
                    <th className="w-2/5">Correct</th>
                    <th className="text-right">Attempted</th>
                    <th className="text-right">Due</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {r.categories.map((c) => (
                    <tr key={c.category}>
                      <td className="font-medium text-fg">{c.label}</td>
                      <td>
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-3">
                            <div className="h-full rounded-full bg-accent" style={{ width: `${pct(c.correct, c.total)}%` }} />
                          </div>
                          <span className="num w-10 text-right text-[12px] text-fg-muted">
                            {c.correct}/{c.total}
                          </span>
                        </div>
                      </td>
                      <td className="num text-right text-fg-muted">{c.answered}</td>
                      <td className="num text-right">{c.due ? <Badge tone="warn">{c.due}</Badge> : <span className="text-fg-faint">0</span>}</td>
                      <td className="text-right">
                        <Link href={`/interview/start?mode=practice&category=${c.category}`} className="link text-[12.5px]">
                          Practise
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardBody>
          </Card>
        </div>
        <aside className="space-y-6">
          <Card>
            <CardHeader title="Weak areas" description="Below 60% on the latest answers, or a low lab self-rating" />
            <CardBody>
              {weak.length === 0 ? (
                <p className="text-[13px] text-fg-muted">None detected yet. They appear after you have answered at least three questions in a category.</p>
              ) : (
                <ul className="space-y-3">
                  {weak.map((w) => (
                    <li key={w.id}>
                      <div className="flex items-center justify-between gap-2">
                        {w.scope === "skill" && w.skillSlug ? (
                          <Link href={`/learning/${w.skillSlug}`} className="text-[13px] font-medium text-fg hover:text-accent">
                            {w.skillName}
                          </Link>
                        ) : (
                          <Link href={`/interview/start?mode=practice&category=${w.category}`} className="text-[13px] font-medium text-fg hover:text-accent">
                            {r.categories.find((c) => c.category === w.category)?.label ?? w.category}
                          </Link>
                        )}
                        <Badge tone="danger">{Math.round(w.accuracy * 100)}%</Badge>
                      </div>
                      <p className="text-[12px] text-fg-muted">{w.reason}</p>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Recent sessions" />
            <CardBody>
              {attempts.length === 0 ? <p className="text-[13px] text-fg-muted">No sessions yet. Start with ten practice questions in the area you are studying.</p> : null}
              <ul className="space-y-2.5">
                {attempts.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-2 text-[13px]">
                    <Link href={a.finishedAt ? `/interview/attempts/${a.id}` : `/interview/session/${a.id}`} className="min-w-0 truncate text-fg hover:text-accent">
                      {a.title}
                      <span className="block text-[11.5px] text-fg-faint">{formatDate(a.startedAt.slice(0, 10))}</span>
                    </Link>
                    {a.finishedAt ? <Badge tone={a.passed === false ? "danger" : a.passed ? "ok" : "neutral"}>{Math.round(((a.score ?? 0) / (a.maxScore || 1)) * 100)}%</Badge> : <Badge tone="accent">Resume</Badge>}
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>
        </aside>
      </div>
    </>
  );
}
