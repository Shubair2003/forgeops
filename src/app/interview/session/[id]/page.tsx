import { notFound, redirect } from "next/navigation";
import { SessionRunner, type RunnerQuestion } from "@/components/session-runner";
import { PageHeader } from "@/components/ui/primitives";
import { QUESTION_CATEGORY_LABEL } from "@/lib/labels";
import { getAttempt } from "@/server/services/interview";

export const metadata = { title: "Session" };

/** Deterministic shuffle so the option order is stable across reloads of the same session. */
function shuffled(n: number, seed: number): number[] {
  const order = Array.from({ length: n }, (_, i) => i);
  let s = seed >>> 0 || 1;
  for (let i = n - 1; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

export default async function SessionPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const loaded = Number.isInteger(id) ? getAttempt(id) : null;
  if (!loaded) notFound();
  if (loaded.attempt.finishedAt) redirect(`/interview/attempts/${id}`);
  const questions: RunnerQuestion[] = loaded.questions.map((q) => ({
    id: q.id,
    categoryLabel: QUESTION_CATEGORY_LABEL[q.category],
    difficulty: q.difficulty,
    type: q.type,
    prompt: q.prompt,
    options: q.options,
    order: shuffled(q.options?.length ?? 0, id * 7919 + q.id),
    correctIndex: q.correctIndex,
    modelAnswer: q.modelAnswer,
    rubric: q.rubric,
  }));
  const initial = Object.fromEntries(loaded.answers.map((a) => [a.questionId, { result: a.result, selectedIndex: a.selectedIndex, answerText: a.answerText, rubricHits: a.rubricHits }]));
  return (
    <>
      <PageHeader crumbs={[{ label: "Command Centre", href: "/" }, { label: "Interview prep", href: "/interview" }, { label: loaded.attempt.title }]} title={loaded.attempt.title} description="Answer first, then check. Every answer reschedules the question for review." />
      <SessionRunner attemptId={id} mode={loaded.attempt.mode} timeLimitSec={loaded.attempt.timeLimitSec} startedAt={loaded.attempt.startedAt} questions={questions} initial={initial} />
    </>
  );
}
