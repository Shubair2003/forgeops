import Link from "next/link";
import { ActionButton, ActionForm } from "@/components/ui/action-form";
import { Badge, Button, Card, CardBody, CardHeader, EmptyState, Field, Input, LinkButton, PageHeader, Select, Textarea } from "@/components/ui/primitives";
import { DIFFICULTIES, QUESTION_CATEGORIES, QUESTION_TYPES } from "@/db/schema";
import type { FormAction } from "@/lib/action";
import { formatDate, today } from "@/lib/dates";
import { DIFFICULTY_TONE, QUESTION_CATEGORY_LABEL } from "@/lib/labels";
import { isMastered } from "@/lib/srs";
import { titleCase } from "@/lib/utils";
import { createQuestionAction, deleteQuestionAction, updateQuestionAction } from "@/server/actions/interview";
import { listQuestions, skillOptionsByCategory, type QuestionWithProgress } from "@/server/services/interview";

export const metadata = { title: "Question bank" };

function QuestionFields({ q, skills }: { q?: QuestionWithProgress; skills: { id: number; name: string; category: string }[] }) {
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-4">
        <Field label="Category">
          <Select name="category" defaultValue={q?.category ?? "linux"}>
            {QUESTION_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {QUESTION_CATEGORY_LABEL[c]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Type">
          <Select name="type" defaultValue={q?.type ?? "scenario"}>
            {QUESTION_TYPES.map((t) => (
              <option key={t} value={t}>
                {t === "mcq" ? "Multiple choice" : titleCase(t)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Difficulty">
          <Select name="difficulty" defaultValue={q?.difficulty ?? "medium"}>
            {DIFFICULTIES.map((d) => (
              <option key={d} value={d}>
                {titleCase(d)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Linked skill">
          <Select name="skillId" defaultValue={q?.skillId ?? ""}>
            <option value="">None</option>
            {skills.map((s) => (
              <option key={s.id} value={s.id}>
                {s.category}: {s.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label="Question" hint="prefer a real situation over a definition">
        <Textarea name="prompt" defaultValue={q?.prompt} rows={3} required minLength={10} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-[1fr_9rem]">
        <Field label="Options" hint="multiple choice only, one per line">
          <Textarea name="options" defaultValue={q?.options?.join("\n")} rows={3} />
        </Field>
        <Field label="Correct option" hint="1 = first line">
          <Input name="correctOption" type="number" min={1} max={6} defaultValue={q?.correctIndex != null ? q.correctIndex + 1 : ""} />
        </Field>
      </div>
      <Field label="Model answer">
        <Textarea name="modelAnswer" defaultValue={q?.modelAnswer} rows={4} required minLength={10} />
      </Field>
      <Field label="Rubric" hint="written questions: key points, one per line">
        <Textarea name="rubric" defaultValue={q?.rubric.join("\n")} rows={3} />
      </Field>
    </>
  );
}

export default async function QuestionsPage({ searchParams }: { searchParams: Promise<{ category?: string; difficulty?: string; type?: string; q?: string; state?: string }> }) {
  const f = await searchParams;
  const questions = listQuestions({ ...f, state: (f.state ?? "") as "" });
  const skills = skillOptionsByCategory();
  const now = today();
  const filtered = Boolean(f.category || f.difficulty || f.type || f.q || f.state);

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Command Centre", href: "/" }, { label: "Interview prep", href: "/interview" }, { label: "Question bank" }]}
        title="Question bank"
        description={`${questions.length} ${questions.length === 1 ? "question" : "questions"}${filtered ? " match the filters" : ""}. Add the questions you are actually asked in interviews: they are the most valuable ones here.`}
        actions={
          <LinkButton href="/interview/start" variant="primary">
            Start a session
          </LinkButton>
        }
      />
      <form method="get" className="mb-5 flex flex-wrap items-end gap-2" role="search">
        <Field label="Search" className="min-w-48 flex-1">
          <Input name="q" defaultValue={f.q} placeholder="Words in the question or answer" />
        </Field>
        <Field label="Category">
          <Select name="category" defaultValue={f.category ?? ""}>
            <option value="">All</option>
            {QUESTION_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {QUESTION_CATEGORY_LABEL[c]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Type">
          <Select name="type" defaultValue={f.type ?? ""}>
            <option value="">All</option>
            {QUESTION_TYPES.map((t) => (
              <option key={t} value={t}>
                {t === "mcq" ? "Multiple choice" : titleCase(t)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Difficulty">
          <Select name="difficulty" defaultValue={f.difficulty ?? ""}>
            <option value="">All</option>
            {DIFFICULTIES.map((d) => (
              <option key={d} value={d}>
                {titleCase(d)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Progress">
          <Select name="state" defaultValue={f.state ?? ""}>
            <option value="">All</option>
            <option value="new">Never answered</option>
            <option value="due">Due for review</option>
            <option value="weak">Last answer not correct</option>
            <option value="mastered">Mastered</option>
          </Select>
        </Field>
        <Button type="submit">Filter</Button>
        {filtered ? (
          <Link href="/interview/questions" className="link pb-1.5 text-[12.5px]">
            Clear
          </Link>
        ) : null}
      </form>

      {questions.length === 0 ? (
        <EmptyState title="No questions match" action={<LinkButton href="/interview/questions">Clear filters</LinkButton>}>
          Try fewer filters, or add your own question below.
        </EmptyState>
      ) : (
        <div className="space-y-2.5">
          {questions.map((q) => (
            <details key={q.id} className="group rounded-xl border border-border bg-surface open:border-border-strong" data-question={q.id}>
              <summary className="flex cursor-pointer list-none flex-wrap items-start gap-x-3 gap-y-1.5 px-4 py-3">
                <span className="min-w-0 flex-1 basis-80 text-[13.5px] text-fg">{q.prompt}</span>
                <span className="flex flex-wrap items-center gap-1.5">
                  <Badge tone="info">{QUESTION_CATEGORY_LABEL[q.category]}</Badge>
                  <Badge tone={DIFFICULTY_TONE[q.difficulty]}>{titleCase(q.difficulty)}</Badge>
                  <Badge>{q.type === "mcq" ? "MCQ" : titleCase(q.type)}</Badge>
                  {q.isCustom ? <Badge tone="accent">Yours</Badge> : null}
                  {!q.progress ? <Badge>New</Badge> : isMastered(q.progress.streak) ? <Badge tone="ok">Mastered</Badge> : q.progress.dueAt <= now ? <Badge tone="warn">Due</Badge> : <Badge tone={q.progress.lastResult === "correct" ? "ok" : q.progress.lastResult === "partial" ? "warn" : "danger"}>Next {formatDate(q.progress.dueAt).replace(/ \d{4}$/, "")}</Badge>}
                </span>
              </summary>
              <div className="space-y-3 border-t border-border px-4 py-4">
                {q.options ? (
                  <ol className="list-decimal space-y-0.5 pl-5 text-[13px] text-fg-muted">
                    {q.options.map((o, i) => (
                      <li key={i} className={i === q.correctIndex ? "text-ok" : ""}>
                        {o}
                      </li>
                    ))}
                  </ol>
                ) : null}
                <div>
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-fg-faint">Model answer</p>
                  <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-fg-muted">{q.modelAnswer}</p>
                </div>
                {q.rubric.length ? (
                  <div>
                    <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-fg-faint">Rubric</p>
                    <ul className="list-disc space-y-0.5 pl-5 text-[13px] text-fg-muted">
                      {q.rubric.map((r) => (
                        <li key={r}>{r}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                <p className="text-[12px] text-fg-faint">
                  {q.skillSlug ? (
                    <>
                      Skill:{" "}
                      <Link href={`/learning/${q.skillSlug}`} className="link">
                        {q.skillName}
                      </Link>
                      {" · "}
                    </>
                  ) : null}
                  {q.progress ? `Answered ${q.progress.reps}×, streak ${q.progress.streak}, last ${q.progress.lastResult}` : "Not answered yet"}
                </p>
                <details>
                  <summary className="cursor-pointer text-[12.5px] text-accent">Edit question</summary>
                  <ActionForm action={updateQuestionAction as FormAction} className="mt-3 space-y-3">
                    <input type="hidden" name="id" value={q.id} />
                    <QuestionFields q={q} skills={skills} />
                    <Button type="submit">Save question</Button>
                  </ActionForm>
                  {q.isCustom ? (
                    <div className="mt-2">
                      <ActionButton action={deleteQuestionAction} fields={{ id: q.id }} variant="danger" confirm="Delete this question and its history?">
                        Delete question
                      </ActionButton>
                    </div>
                  ) : null}
                </details>
              </div>
            </details>
          ))}
        </div>
      )}

      <Card className="mt-8 max-w-4xl" id="add">
        <CardHeader title="Add a question" description="Written and scenario questions need a rubric of at least two points. Multiple-choice questions need options and the correct one." />
        <CardBody>
          <ActionForm action={createQuestionAction} resetOnSuccess className="space-y-3">
            <QuestionFields skills={skills} />
            <Button type="submit" variant="primary">
              Add question
            </Button>
          </ActionForm>
        </CardBody>
      </Card>
    </>
  );
}
