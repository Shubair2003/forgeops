import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ActionButton } from "@/components/ui/action-form";
import { Badge, Card, CardBody, LinkButton, PageHeader, ScoreTile } from "@/components/ui/primitives";
import { formatDate } from "@/lib/dates";
import { QUESTION_CATEGORY_LABEL } from "@/lib/labels";
import { deleteAttemptAction } from "@/server/actions/interview";
import { getAttempt } from "@/server/services/interview";

export const metadata = { title: "Session results" };

const TONE = { correct: "ok", partial: "warn", wrong: "danger", skipped: "neutral" } as const;
const LABEL = { correct: "Correct", partial: "Partly right", wrong: "Not yet", skipped: "Skipped" } as const;

export default async function AttemptPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const loaded = Number.isInteger(id) ? getAttempt(id) : null;
  if (!loaded) notFound();
  const { attempt, questions, answers } = loaded;
  if (!attempt.finishedAt) redirect(`/interview/session/${id}`);
  const total = attempt.maxScore ?? questions.length;
  const count = (r: string) => answers.filter((a) => a.result === r).length;
  const minutes = Math.max(1, Math.round((attempt.durationSec ?? 0) / 60));

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Command Centre", href: "/" }, { label: "Interview prep", href: "/interview" }, { label: "Results" }]}
        title={attempt.title}
        description={`Finished ${formatDate(attempt.finishedAt.slice(0, 10))} in ${minutes} min`}
        actions={
          <>
            {attempt.passed != null ? <Badge tone={attempt.passed ? "ok" : "danger"}>{attempt.passed ? "Passed" : "Not passed"}</Badge> : null}
            <LinkButton href="/interview" variant="primary">
              Back to interview prep
            </LinkButton>
          </>
        }
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <ScoreTile label="Score" value={attempt.score ?? 0} max={total} caption={`${attempt.score ?? 0} of ${total} points (partly right counts half)`} />
        <ScoreTile label="Correct" value={count("correct")} max={questions.length} display={count("correct")} caption={`of ${questions.length} questions`} tone="ok" />
        <ScoreTile label="Partly right" value={count("partial")} max={questions.length} display={count("partial")} caption="Reviewed again in 2 days" tone="warn" />
        <ScoreTile label="Not yet" value={count("wrong")} max={questions.length} display={count("wrong")} caption={`Reviewed again tomorrow · ${count("skipped")} skipped`} tone="danger" />
      </div>
      <div className="space-y-4">
        {questions.map((q, i) => {
          const a = answers.find((x) => x.questionId === q.id);
          const result = a?.result ?? "skipped";
          return (
            <Card key={q.id} data-result={result}>
              <CardBody className="pt-5">
                <div className="mb-2 flex flex-wrap items-center gap-1.5">
                  <span className="num text-[12px] text-fg-faint">Q{i + 1}</span>
                  <Badge tone="info">{QUESTION_CATEGORY_LABEL[q.category]}</Badge>
                  <Badge tone={TONE[result]}>{LABEL[result]}</Badge>
                </div>
                <p className="whitespace-pre-wrap text-[14px] font-medium leading-relaxed text-fg">{q.prompt}</p>
                {q.type === "mcq" ? (
                  <ul className="mt-3 space-y-1 text-[13px]">
                    {q.options?.map((o, n) => (
                      <li key={n} className={n === q.correctIndex ? "text-ok" : n === a?.selectedIndex ? "text-danger" : "text-fg-muted"}>
                        {n === q.correctIndex ? "✓" : n === a?.selectedIndex ? "✗" : "·"} {o}
                      </li>
                    ))}
                  </ul>
                ) : a?.answerText ? (
                  <div className="mt-3 rounded-lg bg-surface-2 p-3">
                    <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-fg-faint">Your answer</p>
                    <p className="whitespace-pre-wrap text-[13px] text-fg-muted">{a.answerText}</p>
                  </div>
                ) : null}
                <div className="mt-3 rounded-lg border border-border bg-bg p-3">
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-fg-faint">Model answer</p>
                  <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-fg-muted">{q.modelAnswer}</p>
                </div>
                {q.rubric.length ? (
                  <ul className="mt-3 space-y-1 text-[13px]">
                    {q.rubric.map((point, n) => (
                      <li key={n} className={a?.rubricHits.includes(n) ? "text-fg" : "text-fg-faint"}>
                        {a?.rubricHits.includes(n) ? "✓" : "○"} {point}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </CardBody>
            </Card>
          );
        })}
      </div>
      <div className="mt-6 flex items-center justify-between">
        <Link href="/interview/questions" className="link text-[13px]">
          Open the question bank
        </Link>
        <ActionButton action={deleteAttemptAction} fields={{ attemptId: id }} variant="danger" confirm="Delete this session and its answers? Review schedules already updated are kept.">
          Delete session
        </ActionButton>
      </div>
    </>
  );
}
